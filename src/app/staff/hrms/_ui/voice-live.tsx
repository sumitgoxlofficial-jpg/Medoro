"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { FRAME_SAMPLES, Framer, GenGate, MIC_RATE, STATE_LABEL, parseAudioFrame, resample, rms, type CallState } from "./speech/live-protocol";
import { cx } from "./kit";

/**
 * A live, hands-free call with Medoro AI inside the HRMS. No push-to-talk: the microphone stays open, the server listens
 * for you to finish, and you can talk over it at any time. The screen is a conversation, not a control panel: who is
 * speaking, what was said, and one button to hang up (plus mute).
 *
 * Audio in: microphone -> AudioWorklet -> 16 kHz PCM16 -> WebSocket. Audio out: WebSocket -> sentence-sized PCM16 chunks
 * scheduled back to back; `clear_audio` (and the browser's own barge-in detection) drops everything not yet played.
 * HRMS tools asked for by the assistant run here, with your own session, through /staff/hrms/voice/tool.
 */
type Line = { who: "ai" | "me"; text: string; cut?: boolean };
const OUT_RATE = 24_000;

export function VoiceLiveCall({ onClose, lang = "hinglish" }: { onClose: () => void; lang?: "hinglish" | "hindi" | "english" | "roman_hindi" }) {
  const [state, setState] = useState<CallState>("connecting");
  const [lines, setLines] = useState<Line[]>([]);
  const [partial, setPartial] = useState("");
  const [err, setErr] = useState("");
  const [muted, setMuted] = useState(false);
  const [secs, setSecs] = useState(0);
  const ws = useRef<WebSocket | null>(null), ctx = useRef<AudioContext | null>(null), stream = useRef<MediaStream | null>(null);
  const gate = useRef(new GenGate()), mutedRef = useRef(false), ending = useRef(false), tries = useRef(0), startedAt = useRef(0);
  const playing = useRef<AudioBufferSourceNode[]>([]), nextAt = useRef(0), playStart = useRef(0), curGen = useRef(0), loud = useRef(0);
  const logRef = useRef<HTMLDivElement | null>(null), connectRef = useRef<() => Promise<void>>(async () => {});

  const stopPlayback = useCallback(() => {
    for (const s of playing.current) { try { s.onended = null; s.stop(); } catch { /* already stopped */ } }
    playing.current = []; nextAt.current = 0; playStart.current = 0;
  }, []);

  const playChunk = useCallback((pcm: Int16Array, gen: number) => {
    const c = ctx.current;
    if (!c || !gate.current.accept(gen)) return;
    curGen.current = gen;
    const buf = c.createBuffer(1, pcm.length, OUT_RATE), ch = buf.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
    const src = c.createBufferSource();
    src.buffer = buf; src.connect(c.destination);
    const t = Math.max(c.currentTime + 0.03, nextAt.current);
    if (!playStart.current) playStart.current = t;
    src.start(t); nextAt.current = t + buf.duration;
    playing.current.push(src);
    src.onended = () => {
      playing.current = playing.current.filter((x) => x !== src);
      if (!playing.current.length && ws.current?.readyState === WebSocket.OPEN) { playStart.current = 0; ws.current.send(JSON.stringify({ type: "playback", state: "ended", gen })); }
    };
  }, []);

  const runTool = useCallback(async (m: { id: string; name: string; args: Record<string, unknown> }) => {
    let out: { ok: boolean; data?: unknown; error?: string };
    try {
      const r = await fetch("/staff/hrms/voice/tool", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: m.name, args: m.args }), cache: "no-store" });
      out = r.ok ? await r.json() : { ok: false, error: "failed" };
    } catch { out = { ok: false, error: "offline" }; }
    ws.current?.send(JSON.stringify({ type: "tool_result", id: m.id, ok: out.ok, data: out.data, error: out.error }));
  }, []);

  const onMessage = useCallback((ev: MessageEvent) => {
    if (ev.data instanceof ArrayBuffer) {
      const f = parseAudioFrame(ev.data);
      if (f) playChunk(f.pcm, f.gen);
      return;
    }
    let m: Record<string, unknown>;
    try { m = JSON.parse(String(ev.data)); } catch { return; }
    switch (m.type) {
      case "ready": startedAt.current = Date.now(); tries.current = 0; setErr(""); break;
      case "state": setState(m.state as CallState); break;
      case "transcript":
        if (m.partial) setPartial(String(m.text)); else { setPartial(""); setLines((l) => [...l, { who: "me", text: String(m.text) }]); }
        break;
      case "assistant_text": if (gate.current.accept(Number(m.gen))) setLines((l) => [...l, { who: "ai", text: String(m.text) }]); break;
      case "clear_audio":
        gate.current.clear(Number(m.gen)); stopPlayback();
        setLines((l) => (l.length && l[l.length - 1].who === "ai" ? [...l.slice(0, -1), { ...l[l.length - 1], cut: true }] : l));
        break;
      case "tool_request": void runTool(m as unknown as { id: string; name: string; args: Record<string, unknown> }); break;
      case "error": if (m.code === "busy") setErr("Voice is busy right now. Please try again in a moment."); else if (m.code === "unauthorised") setErr("The call couldn’t be verified. Please start again."); break;
      case "notice": setErr(m.code === "max_duration" ? "This call reached its time limit." : ""); break;
      case "end": ending.current = true; setState("ended"); break;
    }
  }, [playChunk, runTool, stopPlayback]);

  const connect = useCallback(async () => {
    setState(tries.current ? "reconnecting" : "connecting");
    const r = await fetch("/staff/hrms/voice/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang }), cache: "no-store" }).catch(() => null);
    if (!r || !r.ok) {
      const j = r ? await r.json().catch(() => ({})) : {};
      setErr(j.error ?? "Couldn’t reach the server. Check your connection."); setState("error"); return;
    }
    const { wsUrl, ticket } = await r.json();
    const sock = new WebSocket(wsUrl);
    sock.binaryType = "arraybuffer";
    ws.current = sock;
    sock.onopen = () => sock.send(JSON.stringify({ type: "hello", ticket }));
    sock.onmessage = onMessage;
    sock.onclose = () => {
      if (ending.current || ws.current !== sock) return;
      stopPlayback();
      if (tries.current < 3) { tries.current += 1; setTimeout(() => { if (!ending.current) void connectRef.current(); }, 600 * tries.current); }
      else { setErr("The connection was lost."); setState("error"); }
    };
  }, [lang, onMessage, stopPlayback]);
  useEffect(() => { connectRef.current = connect; }, [connect]);

  const start = useCallback(async () => {
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    } catch (e) {
      const denied = e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError");
      setErr(denied ? "Medoro AI needs your microphone. Allow it in the browser’s address bar, then try again." : "No working microphone was found. Plug one in or check your device settings, then try again.");
      setState("error"); return;
    }
    // A headset unplugged or a device taken over by another app ends the track: say so instead of staying silently "Listening".
    stream.current.getAudioTracks().forEach((t) => { t.onended = () => { if (!ending.current) { stopPlayback(); setErr("The microphone stopped working. Check it, then try again."); setState("error"); } }; });
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const c = new AC({ latencyHint: "interactive" });
    ctx.current = c;
    await c.resume();
    // ScriptProcessorNode, not an AudioWorklet: the page's CSP (script-src with strict-dynamic, no blob:) forbids loading a worklet module.
    const src = c.createMediaStreamSource(stream.current), framer = new Framer();
    const node = c.createScriptProcessor(2048, 1, 1);
    const mute = c.createGain(); mute.gain.value = 0;
    src.connect(node); node.connect(mute); mute.connect(c.destination);
    node.onaudioprocess = (e: AudioProcessingEvent) => {
      const sock = ws.current;
      if (!sock || sock.readyState !== WebSocket.OPEN || mutedRef.current) return;
      const x = resample(new Float32Array(e.inputBuffer.getChannelData(0)), c.sampleRate, MIC_RATE);
      // The browser's own barge-in: sustained loud input while we are playing audio stops playback at once, then tells the server.
      if (playing.current.length) {
        loud.current = rms(x) > 0.06 ? loud.current + x.length : 0;
        if (loud.current > MIC_RATE * 0.16) {
          loud.current = 0;
          const played = playStart.current ? Math.max(0, (c.currentTime - playStart.current) * 1000) : 0;
          gate.current.clear(curGen.current + 1); stopPlayback();
          sock.send(JSON.stringify({ type: "barge_in", played_ms: Math.round(played), gen: curGen.current }));
        }
      }
      for (const f of framer.push(x)) { if (f.length === FRAME_SAMPLES) sock.send(f.buffer); }
    };
    await connect();
  }, [connect, stopPlayback]);

  useEffect(() => {
    ending.current = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the call starts when the screen opens: it is an external system (microphone, socket)
    void start();
    const t = setInterval(() => { if (startedAt.current && !ending.current) setSecs(Math.floor((Date.now() - startedAt.current) / 1000)); }, 500);
    return () => {
      ending.current = true; clearInterval(t); stopPlayback();
      try { ws.current?.send(JSON.stringify({ type: "end" })); ws.current?.close(); } catch { /* closed */ }
      stream.current?.getTracks().forEach((x) => x.stop());
      void ctx.current?.close().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }); }, [lines, partial]);
  useEffect(() => { if (state === "ended") { const t = setTimeout(onClose, 1500); return () => clearTimeout(t); } }, [state, onClose]);

  const toggleMute = () => { mutedRef.current = !mutedRef.current; setMuted(mutedRef.current); stream.current?.getAudioTracks().forEach((t) => (t.enabled = !mutedRef.current)); };
  const hangUp = () => { ending.current = true; try { ws.current?.send(JSON.stringify({ type: "end" })); } catch { /* closed */ } setState("ended"); };
  const retry = () => { tries.current = 0; setErr(""); ending.current = false; const micLive = stream.current?.getAudioTracks().some((t) => t.readyState === "live");
    if (micLive && ctx.current) void connect();
    else { stream.current?.getTracks().forEach((t) => t.stop()); void ctx.current?.close().catch(() => {}); void start(); }
  };
  const mmss = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
  const speaking = state === "speaking", hearing = state === "hearing";

  return (
    <div role="dialog" aria-modal="true" aria-label="Live voice call with Medoro AI" className="fixed inset-0 z-[80] flex flex-col bg-gradient-to-b from-[#0B3B3A] to-[#0B5E5B] text-white">
      <div className="flex-none pt-[max(1.5rem,env(safe-area-inset-top))] pb-3 text-center px-4">
        <div className="mx-auto relative size-[104px] max-[420px]:size-[84px]">
          <span aria-hidden className={cx("absolute inset-0 rounded-full bg-white/15 transition-transform duration-300", speaking && "scale-125 animate-pulse", hearing && "scale-110")} />
          <span aria-hidden className="relative flex size-full items-center justify-center rounded-full bg-gradient-to-br from-[#F9A8D4] via-[#C4B5FD] to-[#5EEAD4] text-[46px]">👩🏻‍💼</span>
        </div>
        <h2 className="mt-3 text-[20px] font-semibold">Medoro AI</h2>
        <p className="text-[13px] text-white/75">AI assistant · your HR data only</p>
        <p role="status" aria-live="polite" className="mt-1 text-[14px] font-medium">{STATE_LABEL[state]}{secs > 0 && state !== "ended" && state !== "error" ? ` · ${mmss}` : ""}</p>
      </div>
      <div ref={logRef} className="flex-1 min-h-0 overflow-y-auto px-4 pb-3 max-w-[640px] w-full mx-auto flex flex-col gap-2 [scrollbar-width:thin]" aria-live="polite" aria-label="Conversation transcript">
        {!lines.length && !partial && state === "listening" ? <p className="m-auto text-center text-white/70 text-[14px]">Just talk, as you would on a phone call.<br />Try “mera leave balance batao”, then “aur sick leave?”.</p> : null}
        {lines.map((l, i) => (
          <div key={i} className={cx("max-w-[85%] rounded-2xl px-3.5 py-2 text-[15px] leading-snug", l.who === "ai" ? "self-start bg-white/15" : "self-end bg-white text-[#0B3B3A]")}>
            {l.text}{l.cut ? <span className="opacity-60"> …</span> : null}
          </div>
        ))}
        {partial ? <div className="self-end max-w-[85%] rounded-2xl px-3.5 py-2 text-[15px] bg-white/70 text-[#0B3B3A] italic">{partial}…</div> : null}
      </div>
      {err ? (
        <div role="alert" className="mx-auto mb-2 max-w-[560px] rounded-xl bg-[#FDECEA] text-[#7A1A12] px-4 py-2 text-[13.5px] flex items-center gap-3">
          <span className="flex-1">{err}</span>
          {state === "error" ? <button className="font-semibold underline bg-transparent border-0 cursor-pointer text-inherit" onClick={retry}>Try again</button> : null}
        </div>
      ) : null}
      <div className="flex-none flex items-center justify-center gap-6 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <button onClick={toggleMute} aria-pressed={muted} aria-label={muted ? "Unmute microphone" : "Mute microphone"} className={cx("size-14 rounded-full border-0 cursor-pointer text-[22px] flex items-center justify-center", muted ? "bg-white text-[#0B3B3A]" : "bg-white/20 text-white")}>{muted ? "🔇" : "🎙️"}</button>
        <button onClick={hangUp} aria-label="End call" className="size-16 rounded-full border-0 cursor-pointer bg-[#E5484D] text-white text-[26px] flex items-center justify-center">⏻</button>
      </div>
      <p className="sr-only">Hands-free call. Speak any time; talking over the assistant interrupts it.</p>
    </div>
  );
}
