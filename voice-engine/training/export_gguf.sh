#!/usr/bin/env bash
# Merge the LoRA adapter into the base model, convert to GGUF with llama.cpp, quantise to Q4_K_M, and register with Ollama.
#   ./export_gguf.sh runs/qwen15-lora-v1 /path/to/llama.cpp
set -euo pipefail
RUN="${1:?run dir}"; LLAMA="${2:?llama.cpp checkout}"
python - "$RUN" <<'PY'
import json, sys, pathlib, torch
from peft import AutoPeftModelForCausalLM
run = pathlib.Path(sys.argv[1]); meta = json.loads((run / "run.json").read_text())
m = AutoPeftModelForCausalLM.from_pretrained(run / "adapter", torch_dtype=torch.float16).merge_and_unload()
m.save_pretrained(run / "merged"); 
from transformers import AutoTokenizer; AutoTokenizer.from_pretrained(run / "adapter").save_pretrained(run / "merged")
PY
python "$LLAMA/convert_hf_to_gguf.py" "$RUN/merged" --outfile "$RUN/medoro-f16.gguf" --outtype f16
"$LLAMA/build/bin/llama-quantize" "$RUN/medoro-f16.gguf" "$RUN/medoro-q4_k_m.gguf" Q4_K_M
cat > "$RUN/Modelfile" <<MF
FROM ./medoro-q4_k_m.gguf
PARAMETER temperature 0.3
PARAMETER num_ctx 2048
PARAMETER num_predict 160
MF
echo "Created $RUN/medoro-q4_k_m.gguf. Register:  (cd $RUN && ollama create medoro-voice -f Modelfile)   then RT_BRAIN=ollama RT_LLM_MODEL=medoro-voice"
