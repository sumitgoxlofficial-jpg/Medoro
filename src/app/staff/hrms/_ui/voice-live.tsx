"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { FRAME_SAMPLES, Framer, GenGate, MIC_RATE, STATE_LABEL, parseAudioFrame, resample, rms, type CallState } from "./speech/live-protocol";
import { cx } from "./kit";
import { CallScreen, Icon, TrayBtn } from "./naina-call";
import { EMOTIONS, type AvatarState, type Emotion } from "./naina-avatar";
import { NainaPoseAvatar as NainaAvatar } from "./naina-poses";
import { connectedTone, endTone, ringback, unlockTones } from "./speech/call-tones";
import { useLocalStorage } from "@/lib/react-state";

/**
 * A live, hands-free call with Naina inside the HRMS, styled like a WhatsApp voice call: her photo, "Calling…" with a ringback
 * tone, a running timer once she picks up, a control tray (captions, mute, red end button). No push-to-talk: the microphone
 * stays open, the server listens for you to finish, and you can talk over it at any time. Captions are a tap away.
 *
 * Audio in: microphone -> AudioWorklet -> 16 kHz PCM16 -> WebSocket. Audio out: WebSocket -> sentence-sized PCM16 chunks
 * scheduled back to back; `clear_audio` (and the browser's own barge-in detection) drops everything not yet played.
 * HRMS tools asked for by the assistant run here, with your own session, through /staff/hrms/voice/tool.
 */
type Line = { who: "ai" | "me"; text: string; cut?: boolean };
const OUT_RATE = 24_000;
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

export function VoiceLiveCall({ onClose, lang = "hinglish" }: { onClose: () => void; lang?: "hinglish" | "hindi" | "english" | "roman_hindi" }) {
  const [state, setState] = useState<CallState>("connecting");
  const [lines, setLines] = useState<Line[]>([]);
  const [partial, setPartial] = useState("");
  const [err, setErr] = useState("");
  const [muted, setMuted] = useState(false);
  const [secs, setSecs] = useState(0), [answered, setAnswered] = useState(false);
  const [capsPref, setCapsPref] = useLocalStorage("hrms.naina.captions"), caps = capsPref === "on";
  const [speakerOn, setSpeakerOn] = useState(true), [feeling, setFeeling] = useState<Emotion>("neutral"), feelingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const analyser = useRef<AnalyserNode | null>(null), outBus = useRef<GainNode | null>(null), levelBuf = useRef<Float32Array<ArrayBuffer> | null>(null), micLevel = useRef(0), brightRef = useRef(0.5), speakerRef = useRef(true);
  const stopRing = useRef<() => void>(() => {});
  const ws = useRef<WebSocket | null>(null), ctx = useRef<AudioContext | null>(null), stream = useRef<MediaStream | null>(null);
  const answeredRef = useRef(false), gate = useRef(new GenGate()), mutedRef = useRef(false), ending = useRef(false), tries = useRef(0), startedAt = useRef(0);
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
    src.buffer = buf; src.connect(analyser.current ?? c.destination);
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
      case "ready": startedAt.current = Date.now(); tries.current = 0; setErr(""); stopRing.current(); if (!answeredRef.current) { answeredRef.current = true; setAnswered(true); connectedTone(); } break;
      case "state": setState(m.state as CallState); break;
      case "transcript":
        if (m.partial) setPartial(String(m.text)); else { setPartial(""); setLines((l) => [...l, { who: "me", text: String(m.text) }]); }
        break;
      case "emotion": {   // the service tells us how she feels about what she is about to say: dance, laugh, comfort...
        const e = EMOTIONS.find((x) => x === m.emotion);
        if (e) { setFeeling(e); if (feelingTimer.current) clearTimeout(feelingTimer.current); feelingTimer.current = setTimeout(() => setFeeling("neutral"), Math.min(8000, Math.max(1200, Number(m.ms) || 3500))); }
        break;
      }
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
    // Her voice goes through an analyser (the avatar's lips follow its loudness) and then a gain that the speaker button switches.
    const an = c.createAnalyser(), bus = c.createGain();
    an.fftSize = 512; bus.gain.value = speakerRef.current ? 1 : 0;
    an.connect(bus); bus.connect(c.destination);
    analyser.current = an; outBus.current = bus;
    // ScriptProcessorNode, not an AudioWorklet: the page's CSP (script-src with strict-dynamic, no blob:) forbids loading a worklet module.
    const src = c.createMediaStreamSource(stream.current), framer = new Framer();
    const node = c.createScriptProcessor(2048, 1, 1);
    const mute = c.createGain(); mute.gain.value = 0;
    src.connect(node); node.connect(mute); mute.connect(c.destination);
    node.onaudioprocess = (e: AudioProcessingEvent) => {
      const sock = ws.current;
      if (!sock || sock.readyState !== WebSocket.OPEN || mutedRef.current) return;
      const x = resample(new Float32Array(e.inputBuffer.getChannelData(0)), c.sampleRate, MIC_RATE);
      micLevel.current = mutedRef.current ? 0 : rms(x);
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
    unlockTones(); stopRing.current = ringback();   // "Calling…" until she picks up (the server says "ready")
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the call starts when the screen opens: it is an external system (microphone, socket)
    void start();
    const t = setInterval(() => { if (startedAt.current && !ending.current) setSecs(Math.floor((Date.now() - startedAt.current) / 1000)); }, 500);
    return () => {
      ending.current = true; clearInterval(t); stopPlayback(); stopRing.current(); if (feelingTimer.current) clearTimeout(feelingTimer.current);
      try { ws.current?.send(JSON.stringify({ type: "end" })); ws.current?.close(); } catch { /* closed */ }
      stream.current?.getTracks().forEach((x) => x.stop());
      void ctx.current?.close().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }); }, [lines, partial]);
  useEffect(() => { if (state === "error" || state === "ended") stopRing.current(); }, [state]);
  useEffect(() => { if (state === "ended") { const t = setTimeout(onClose, 1500); return () => clearTimeout(t); } }, [state, onClose]);

  const toggleMute = () => { mutedRef.current = !mutedRef.current; setMuted(mutedRef.current); stream.current?.getAudioTracks().forEach((t) => (t.enabled = !mutedRef.current)); };
  const hangUp = () => { ending.current = true; stopRing.current(); endTone(); try { ws.current?.send(JSON.stringify({ type: "end" })); } catch { /* closed */ } setState("ended"); };
  const retry = () => { tries.current = 0; setErr(""); ending.current = false; const micLive = stream.current?.getAudioTracks().some((t) => t.readyState === "live");
    if (micLive && ctx.current) void connect();
    else { stream.current?.getTracks().forEach((t) => t.stop()); void ctx.current?.close().catch(() => {}); void start(); }
  };
  useEffect(() => { speakerRef.current = speakerOn; if (outBus.current) outBus.current.gain.value = speakerOn ? 1 : 0; }, [speakerOn]);
  const getLevel = useCallback(() => {
    const an = analyser.current;
    if (!an) return 0;
    const b = (levelBuf.current ??= new Float32Array(an.fftSize));
    an.getFloatTimeDomainData(b);
    let sum = 0, cross = 0;
    for (let i = 0; i < b.length; i++) { sum += b[i] * b[i]; if (i && (b[i] >= 0) !== (b[i - 1] >= 0)) cross++; }
    brightRef.current = clamp01((cross / b.length - 0.01) / 0.08);   // how often the sound crosses zero: low for round "oo"/"aa", high for hissy "ee"/"s"
    return Math.sqrt(sum / b.length);
  }, []);
  const getBright = useCallback(() => brightRef.current, []);
  const getMic = useCallback(() => micLevel.current, []);
  const mmss = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
  const speaking = state === "speaking", hearing = state === "hearing";
  // WhatsApp-style: "Calling…" until she picks up, then the running timer; what she is doing sits under her photo.
  const status = state === "error" ? STATE_LABEL.error : state === "ended" ? STATE_LABEL.ended : !answered ? (state === "reconnecting" ? STATE_LABEL.reconnecting : "Calling…") : state === "reconnecting" ? `${STATE_LABEL.reconnecting} · ${mmss}` : mmss;
  const activity = answered && state !== "ended" && state !== "error" && state !== "reconnecting" ? (STATE_LABEL[state] ?? "") : "";
  const ended = state === "ended";
  const emotion: Emotion = feeling !== "neutral" ? feeling : ended ? "bye" : answered && secs < 3 ? "namaste" : "neutral";   // a Namaste when she picks up, a bye-bye wave when it ends
  const avState: AvatarState = ended || state === "error" ? "ended" : !answered ? "calling" : speaking ? "speaking" : hearing ? "hearing" : state === "thinking" ? "thinking" : "listening";

  return (
    <CallScreen label="Live voice call with Naina" role="dialog">
      <div className="flex flex-col items-center pt-[max(20px,env(safe-area-inset-top))] px-5 gap-1 text-center">
        <div className="flex items-center gap-1.5 text-[12px] text-[#0B141A]/55"><Icon.Lock /> Medoro · in-app voice call</div>
        <div className="mt-3 text-[26px] font-semibold leading-tight tracking-[-.01em]">Naina</div>
        <div className="text-[15px] text-[#0B141A]/70 tabular-nums" role="status" aria-live="polite">{status}</div>
      </div>

      <div className={cx("flex-1 min-h-0 flex flex-col items-center px-4", caps ? "justify-start pt-4 gap-3" : "justify-center gap-3")}>
        <div className={cx("relative flex-none transition-all duration-300", caps ? "w-[190px]" : "w-[min(330px,86vw)]")}>
          {speaking ? <span aria-hidden className="absolute inset-x-6 bottom-0 h-5 rounded-[50%] bg-[#25D366]/30 blur-md motion-safe:animate-pulse" /> : null}
          {!answered && state !== "error" && !ended ? <span aria-hidden className="absolute inset-x-4 -bottom-1 h-6 rounded-[50%] border border-[#0B141A]/15 motion-safe:animate-ping [animation-duration:2s]" /> : null}
          {hearing ? <span aria-hidden className="absolute inset-x-8 bottom-0 h-5 rounded-[50%] bg-[#0B141A]/10 blur-md motion-safe:animate-pulse" /> : null}
          <NainaAvatar state={avState} emotion={emotion} getLevel={getLevel} getBright={getBright} getMic={getMic} className="w-full" />
          <span className="absolute left-0 top-0 rounded-full bg-[#0B141A]/[.07] px-2 py-0.5 text-[10.5px] font-medium tracking-wide text-[#0B141A]/70">AI assistant</span>
        </div>
        {activity ? <div className="text-[13px] text-[#0B141A]/60 text-center min-h-[18px]" aria-live="polite">{activity}</div> : null}

        {caps ? (
          <div ref={logRef} className="w-full flex-1 min-h-[96px] overflow-y-auto rounded-2xl bg-[#0B141A]/[.045] px-3 py-2.5 flex flex-col gap-1.5 text-[14px] leading-[1.45] [scrollbar-width:thin]" aria-label="Captions">
            {!lines.length && !partial ? <div className="m-auto text-[12.5px] text-[#0B141A]/45">Captions appear here</div> : null}
            {lines.map((l, i) => (
              <div key={i} className={cx("max-w-[86%] rounded-[10px] px-3 py-1.5", l.who === "ai" ? "self-start bg-[#F0F2F5] text-[#0B141A] rounded-tl-[3px]" : "self-end bg-[#D9FDD3] text-[#0B141A] rounded-tr-[3px]")}>
                {l.text}{l.cut ? <span className="opacity-60"> …</span> : null}
              </div>
            ))}
            {partial ? <div className="self-end max-w-[86%] rounded-[10px] rounded-tr-[3px] px-3 py-1.5 bg-[#D9FDD3]/70 text-[#0B141A] italic">{partial}…</div> : null}
          </div>
        ) : null}
      </div>

      {err ? (
        <div role="alert" className="mx-4 mt-3 text-[12.5px] bg-[#FDECEA] text-[#7A1A12] rounded-xl px-3 py-2 flex items-center gap-3">
          <span className="flex-1">{err}</span>
          {state === "error" ? <button className="font-semibold underline bg-transparent border-0 cursor-pointer text-inherit" onClick={retry}>Try again</button> : null}
        </div>
      ) : null}

      <div className="mt-3 mx-3 mb-[max(12px,env(safe-area-inset-bottom))] rounded-[28px] bg-[#F0F2F5] px-3 py-3.5 flex items-center justify-around">
        <TrayBtn label="Live captions" on={caps} onClick={() => setCapsPref(caps ? "off" : "on")} disabled={ended}><Icon.Captions /></TrayBtn>
        <TrayBtn label={speakerOn ? "Speaker on" : "Speaker off"} on={!speakerOn} onClick={() => setSpeakerOn((v) => !v)} disabled={ended}>{speakerOn ? <Icon.Speaker /> : <Icon.SpeakerOff />}</TrayBtn>
        <TrayBtn label={muted ? "Unmute microphone" : "Mute microphone"} on={muted} onClick={toggleMute} disabled={ended}>{muted ? <Icon.MicOff /> : <Icon.Mic />}</TrayBtn>
        <button type="button" onClick={ended ? onClose : hangUp} aria-label={ended ? "Close" : "End call"} title={ended ? "Close" : "End call"} className="size-[58px] rounded-full bg-[#EA0038] hover:bg-[#C8002F] text-white border-0 cursor-pointer flex items-center justify-center shadow-lg"><Icon.HangUp /></button>
      </div>
      <div className="px-5 pb-[max(10px,env(safe-area-inset-bottom))] text-center text-[10.5px] text-[#0B141A]/45">Naina is an AI assistant · your HR data only. Just talk: speak any time, and talking over her interrupts.</div>
    </CallScreen>
  );
}
