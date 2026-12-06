"use client";

import { useRef, useState, useTransition } from "react";
import { Mic, MicOff, Search, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/field";
import { useActionToast } from "@/components/ui/toast";
import { searchClinicalTerminology, type ClinicalTerm } from "@/domain/hms/terminology";
import { runHmsAiAssistAction } from "@/app/hms/actions";

export type SoapFieldKey = "subjective" | "objective" | "assessment" | "plan";

interface SpeechRecLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function VoiceDictationBar({
  onAppendTranscript,
}: {
  onAppendTranscript: (field: SoapFieldKey, text: string) => void;
}) {
  const [targetField, setTargetField] = useState<SoapFieldKey>("subjective");
  const [lang, setLang] = useState<"en-IN" | "hi-IN">("en-IN");
  const [listening, setListening] = useState(false);
  const [status, setStatus] = useState<string>("");
  const recRef = useRef<SpeechRecLike | null>(null);

  const toggleMic = () => {
    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecLike;
      webkitSpeechRecognition?: new () => SpeechRecLike;
    };
    const Ctor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!Ctor) {
      setStatus("Web Speech API not supported in this browser; type notes directly.");
      return;
    }

    const rec = new Ctor();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (evt) => {
      const chunks: string[] = [];
      for (let i = 0; i < evt.results.length; i++) {
        const res = evt.results[i];
        if (res.isFinal && res[0]?.transcript) chunks.push(res[0].transcript.trim());
      }
      if (chunks.length > 0) {
        onAppendTranscript(targetField, chunks[chunks.length - 1]);
      }
    };
    rec.onerror = (e) => {
      setStatus(e.error ? `Voice mic error: ${e.error}` : "Microphone interrupted.");
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
    };
    recRef.current = rec;
    setStatus("");
    setListening(true);
    rec.start();
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-subtle px-3 py-2 text-[12.5px]">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-ink">Voice Dictation:</span>
        <Select value={targetField} onChange={(e) => setTargetField(e.target.value as SoapFieldKey)} className="h-8 text-[12px] w-32">
          <option value="subjective">Subjective</option>
          <option value="objective">Objective</option>
          <option value="assessment">Assessment</option>
          <option value="plan">Plan</option>
        </Select>
        <Select value={lang} onChange={(e) => setLang(e.target.value as "en-IN" | "hi-IN")} className="h-8 text-[12px] w-28">
          <option value="en-IN">English (IN)</option>
          <option value="hi-IN">हिंदी (hi-IN)</option>
        </Select>
        <Button size="sm" variant={listening ? "danger-outline" : "soft"} onClick={toggleMic}>
          {listening ? <MicOff size={13} /> : <Mic size={13} />}
          {listening ? "Stop Mic" : "Start Dictation"}
        </Button>
      </div>
      {status ? <span className="text-[11.5px] text-amber-800">{status}</span> : null}
    </div>
  );
}

export function TerminologyPicker({
  onSelect,
}: {
  onSelect: (entry: ClinicalTerm) => void;
}) {
  const [query, setQuery] = useState("");
  const [system, setSystem] = useState<"ICD-10" | "SNOMED-CT" | "all">("all");
  const matches = query.trim().length >= 1 ? searchClinicalTerminology(query, system, 8) : [];

  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-line-soft bg-subtle/60 p-2.5">
      <div className="flex items-center gap-1.5">
        <Search size={13} className="text-muted shrink-0" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search ICD-10 / SNOMED-CT (e.g. fever, J06.9, diabetes)..."
          className="h-8 text-[12.5px]"
        />
        <Select
          value={system}
          onChange={(e) => setSystem(e.target.value as typeof system)}
          className="h-8 text-[12px] w-28 shrink-0"
        >
          <option value="all">All Codes</option>
          <option value="ICD-10">ICD-10</option>
          <option value="SNOMED-CT">SNOMED-CT</option>
        </Select>
      </div>
      {matches.length > 0 && (
        <div className="max-h-36 overflow-y-auto divide-y divide-line-soft rounded border border-line bg-white">
          {matches.map((m) => (
            <button
              key={`${m.system}-${m.code}`}
              type="button"
              onClick={() => {
                onSelect(m);
                setQuery("");
              }}
              className="w-full text-left px-2.5 py-1.5 text-[12px] hover:bg-teal-tint/40 flex items-center justify-between gap-2"
            >
              <span>
                <span className="font-mono font-semibold text-teal mr-1.5">{m.code}</span>
                {m.display}
              </span>
              <Badge tone="gray">{m.system}</Badge>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function DoctorAiDraftPanel({
  hospitalId,
  patientId,
  noteSummary,
  onApplyDraft,
}: {
  hospitalId: string;
  patientId: string;
  noteSummary: string;
  onApplyDraft: (draft: string) => void;
}) {
  const toastR = useActionToast();
  const [pending, start] = useTransition();
  const [draft, setDraft] = useState<{ text: string; provider: string; modelName: string } | null>(null);

  return (
    <div className="rounded-lg border border-teal-line bg-teal-tint/30 p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 text-[12.5px] font-semibold text-teal">
          <Sparkles size={14} /> AI Clinical SOAP Draft (Clinician Review Mandatory)
        </div>
        <Button
          size="sm"
          variant="soft"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await runHmsAiAssistAction({
                hospitalId,
                patientId,
                capability: "soap_draft",
                inputText: noteSummary || "Generate structured clinical assessment and follow-up plan draft.",
              });
              if (toastR(r) && r.ok) {
                setDraft({ text: r.data.draftText, provider: r.data.provider, modelName: r.data.modelName });
              }
            })
          }
        >
          <Sparkles size={13} /> Generate SOAP Draft
        </Button>
      </div>
      {draft && (
        <div className="rounded border border-teal-line bg-white p-2.5 text-[12.5px] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Badge tone="amber">DRAFT ONLY · {draft.provider} ({draft.modelName})</Badge>
            <Button size="sm" onClick={() => onApplyDraft(draft.text)}>
              Insert into Assessment
            </Button>
          </div>
          <div className="whitespace-pre-wrap text-ink-2">{draft.text}</div>
        </div>
      )}
    </div>
  );
}
