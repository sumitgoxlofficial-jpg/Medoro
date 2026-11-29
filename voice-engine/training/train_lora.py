"""Supervised fine-tuning (LoRA / QLoRA) of the conversational model on the Medoro dialogue dataset.

WHAT THIS IS: a complete, runnable pipeline. WHAT IT IS NOT: it has not been run in this repository's CI or on the 8 GB CPU
target, and no trained weights are shipped. See TRAINING.md for the hardware you need and for what is honestly claimed.

  python -m training.train_lora --data data/medoro-voice/v1 --base Qwen/Qwen2.5-1.5B-Instruct --out runs/qwen15-lora-v1 \
         [--qlora] [--max-train 200000] [--epochs 1] [--batch 4] [--grad-accum 8] [--max-len 1024] [--lr 2e-4]

Loss is computed only on assistant turns that the dataset marks `train: true` (interrupted/cut-off assistant turns, the
system prompt, employee turns and tool results are context only). The evaluation split is never read here.
Requires: torch, transformers, peft, (bitsandbytes for --qlora, CUDA only), datasets-free: plain gzip/jsonl streaming.
"""
from __future__ import annotations

import argparse
import gzip
import json
import math
import pathlib
import random
import time

from .prepare_sft import to_chat


def iter_train(root: pathlib.Path, limit: int | None, seed: int):
    files = sorted((root / "train").glob("*.jsonl.gz"))
    rng = random.Random(seed)
    rng.shuffle(files)
    n = 0
    for p in files:
        with gzip.open(p, "rt", encoding="utf-8") as f:
            for line in f:
                yield to_chat(json.loads(line))
                n += 1
                if limit and n >= limit:
                    return


def encode(tok, chat: dict, max_len: int):
    """Tokenise with the model's chat template; label only the assistant turns marked trainable."""
    ids: list[int] = []
    labels: list[int] = []
    for i, m in enumerate(chat["messages"]):
        role = "tool" if m["role"] == "tool" else m["role"]
        piece = tok.apply_chat_template(chat["messages"][: i + 1], tokenize=False, add_generation_prompt=False)
        prev = tok.apply_chat_template(chat["messages"][:i], tokenize=False, add_generation_prompt=False) if i else ""
        text = piece[len(prev):] if piece.startswith(prev) else piece
        t = tok(text, add_special_tokens=False)["input_ids"]
        ids += t
        labels += t if (role == "assistant" and m.get("train")) else [-100] * len(t)
    return ids[:max_len], labels[:max_len]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True); ap.add_argument("--base", default="Qwen/Qwen2.5-1.5B-Instruct"); ap.add_argument("--out", required=True)
    ap.add_argument("--qlora", action="store_true"); ap.add_argument("--max-train", type=int, default=0); ap.add_argument("--epochs", type=float, default=1.0)
    ap.add_argument("--batch", type=int, default=4); ap.add_argument("--grad-accum", type=int, default=8); ap.add_argument("--max-len", type=int, default=1024)
    ap.add_argument("--lr", type=float, default=2e-4); ap.add_argument("--rank", type=int, default=16); ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--val-every", type=int, default=200); ap.add_argument("--val-n", type=int, default=256)
    a = ap.parse_args()

    import torch  # noqa: PLC0415
    from peft import LoraConfig, get_peft_model, prepare_model_for_kbit_training  # noqa: PLC0415
    from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig, get_cosine_schedule_with_warmup  # noqa: PLC0415

    torch.manual_seed(a.seed)
    root = pathlib.Path(a.data)
    out = pathlib.Path(a.out); out.mkdir(parents=True, exist_ok=True)
    tok = AutoTokenizer.from_pretrained(a.base)
    kw: dict = {"torch_dtype": torch.bfloat16 if torch.cuda.is_available() else torch.float32}
    if a.qlora:
        assert torch.cuda.is_available(), "QLoRA needs a CUDA GPU (bitsandbytes 4-bit). On CPU use plain LoRA with a small --max-train."
        kw["quantization_config"] = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_compute_dtype=torch.bfloat16)
    model = AutoModelForCausalLM.from_pretrained(a.base, **kw)
    if a.qlora:
        model = prepare_model_for_kbit_training(model)
    model = get_peft_model(model, LoraConfig(r=a.rank, lora_alpha=2 * a.rank, lora_dropout=0.05, task_type="CAUSAL_LM",
                                              target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"]))
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    model.to(dev) if not a.qlora else None
    model.print_trainable_parameters()

    data = list(iter_train(root, a.max_train or None, a.seed))
    n_val = min(a.val_n, max(1, len(data) // 50))
    val, train = data[:n_val], data[n_val:]            # a held-out slice of TRAIN for loss tracking; the eval split is untouched
    steps = math.ceil(len(train) * a.epochs / (a.batch * a.grad_accum))
    opt = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=a.lr, weight_decay=0.0)
    sch = get_cosine_schedule_with_warmup(opt, max(1, steps // 20), steps)

    def batchify(items):
        enc = [encode(tok, c, a.max_len) for c in items]
        L = max(len(i) for i, _ in enc)
        pad = tok.pad_token_id or 0
        ids = torch.tensor([i + [pad] * (L - len(i)) for i, _ in enc]); lab = torch.tensor([l + [-100] * (L - len(l)) for _, l in enc])
        return ids.to(dev), lab.to(dev), (ids != pad).long().to(dev)

    def val_loss():
        model.eval(); tot = n = 0
        with torch.no_grad():
            for i in range(0, len(val), a.batch):
                ids, lab, att = batchify(val[i:i + a.batch])
                tot += model(input_ids=ids, attention_mask=att, labels=lab).loss.item() * len(ids); n += len(ids)
        model.train(); return tot / max(1, n)

    log = open(out / "train_log.jsonl", "a")
    model.train(); t0 = time.time(); rng = random.Random(a.seed)
    for step in range(1, steps + 1):
        loss_acc = 0.0
        for _ in range(a.grad_accum):
            ids, lab, att = batchify(rng.sample(train, a.batch))
            loss = model(input_ids=ids, attention_mask=att, labels=lab).loss / a.grad_accum
            loss.backward(); loss_acc += loss.item()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        opt.step(); sch.step(); opt.zero_grad(set_to_none=True)
        rec = {"step": step, "of": steps, "train_loss": round(loss_acc, 4), "lr": sch.get_last_lr()[0], "elapsed_s": int(time.time() - t0)}
        if step % a.val_every == 0 or step == steps:
            rec["val_loss"] = round(val_loss(), 4)
        log.write(json.dumps(rec) + "\n"); log.flush(); print(rec, flush=True)
    model.save_pretrained(out / "adapter"); tok.save_pretrained(out / "adapter")
    (out / "run.json").write_text(json.dumps({"base": a.base, "examples_used": len(train), "val_examples": len(val), "steps": steps, "qlora": a.qlora, "args": vars(a), "dataset": str(root)}, indent=1))
    print("adapter saved to", out / "adapter")


if __name__ == "__main__":
    main()
