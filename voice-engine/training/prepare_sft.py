"""Dataset -> chat-format SFT examples (Qwen2.5 style tool calls).

One dataset dialogue becomes one training example: [system, employee, assistant(+tool_call), tool, assistant, ...].
 - Assistant turns that were cut short by an interruption are kept as context but excluded from the loss (`train: false`).
 - Tool results are placeholders ({"casual_left": "{{casual_left}}"}): the model learns to refer to a field, never to a number.
   At run time the real tool result is in the tool message and the runtime fills each {{field}} in the reply
   (ai-service/app/realtime/render.py), so figures always come from the authorised result.
 - The system prompt is short on purpose (a 1.5B model on a CPU pays for every prompt token).
"""
from __future__ import annotations

import json
import pathlib

TOOLS = json.loads((pathlib.Path(__file__).resolve().parent.parent / "schema" / "tools.json").read_text("utf-8"))["tools"]


def tool_signatures() -> str:
    lines = []
    for name, t in TOOLS.items():
        ps = []
        for k, p in t["params"].items():
            ty = "|".join(p["values"]) if p["type"] == "enum" else p["type"]
            ps.append(f"{k}{'' if p.get('required') else '?'}:{ty}")
        star = "*" if t["consequential"] else ""
        lines.append(f"{name}{star}({', '.join(ps)})")
    return "\n".join(lines)


SYSTEM = (
    "You are Medoro AI, a female AI HR assistant on a voice call with an Indian employee. Speak like a friendly Indian colleague, in the employee's own "
    "language (Hindi, Hinglish, Roman Hindi or Indian English) and switch when they do. Keep spoken replies short. Never say you are human.\n"
    "You can only see the signed-in employee's own data, through these tools (* = changes data: confirm with the employee first, act only after a clear yes):\n"
    "{tools}\n"
    "Call a tool as <tool_call>{{\"name\":...,\"arguments\":{{...}}}}</tool_call>. Dates are symbolic (today, tomorrow, mon, next_mon, d:DAY:MONTH). "
    "Mention results only as {{{{field}}}} placeholders, never invent a number, policy or date. "
    "If a detail is missing, ask one short question. Refuse other people's data. Don't approve or decide anything: HR and managers decide."
)


def system_prompt() -> str:
    return SYSTEM.format(tools=tool_signatures())


def _tool_call_text(calls: list[dict]) -> str:
    return "\n".join("<tool_call>\n" + json.dumps({"name": c["name"], "arguments": c["args"]}, ensure_ascii=False) + "\n</tool_call>" for c in calls)


def to_chat(rec: dict) -> dict:
    msgs = [{"role": "system", "content": system_prompt(), "train": False}]
    for t in rec["turns"]:
        sp = t["speaker"]
        if sp == "employee":
            msgs.append({"role": "user", "content": t["text"] if t["text"] else "[silence]", "train": False})
        elif sp == "assistant":
            content = t.get("text", "")
            if t.get("tool_calls"):
                content = (content + "\n" if content else "") + _tool_call_text(t["tool_calls"])
            msgs.append({"role": "assistant", "content": content, "train": not t.get("truncated", False)})
        else:
            msgs.append({"role": "tool", "content": json.dumps({f: "{{" + f + "}}" for f in t["result_fields"]}), "train": False})
    return {"id": rec["id"], "language_profile": rec["language_profile"], "category": rec["category"], "messages": msgs}
