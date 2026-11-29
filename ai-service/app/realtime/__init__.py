"""Medoro realtime voice engine: continuous listening, streaming ASR, true barge-in, sentence-streamed speech.

    browser mic -> WebSocket -> VAD/endpointing -> streaming ASR -> NLU/dialogue policy (+ optional local LLM)
        -> HRMS tools (executed by the browser with the employee's own session) -> sentence segmentation
        -> TTS -> WebSocket -> speaker

See docs: voice-engine/docs/REALTIME.md. Everything is local: no cloud model, no paid API.
"""
