"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bell,
  CalendarDays,
  Check,
  Clock3,
  FlaskConical,
  LockKeyhole,
  MessageCircle,
  Pause,
  Play,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  SkipForward,
  Stethoscope,
  type LucideIcon,
} from "lucide-react";
import {
  AUTOMATION_FLOW_STEPS,
  AUTOMATION_SCENARIOS,
  buildSampleWeek,
  type AutomationScenarioId,
  type SampleDay,
} from "./automation-demo-data";

const SCENARIO_ICONS: Record<AutomationScenarioId, LucideIcon> = {
  booking: Stethoscope,
  queue: Clock3,
  reminders: Bell,
  lab: FlaskConical,
  imaging: ScanLine,
  reports: ShieldCheck,
};

const SAMPLE_SLOTS = ["09:30 AM", "10:30 AM", "11:15 AM", "02:00 PM"];
const DEPARTMENTS = ["General medicine", "Orthopaedics", "Pediatrics"];
const CLINICIANS: Record<string, string[]> = {
  "General medicine": ["Clinician A"],
  Orthopaedics: ["Clinician B"],
  Pediatrics: ["Clinician C"],
};
const TEST_CATEGORIES = ["Blood tests", "Thyroid tests", "Diabetes tests"];
const TESTS_BY_CATEGORY: Record<string, string[]> = {
  "Blood tests": ["Complete blood count", "Lipid profile", "Vitamin D"],
  "Thyroid tests": ["TSH", "Thyroid profile"],
  "Diabetes tests": ["Fasting glucose", "HbA1c"],
};
const IMAGING_TYPES = ["X-ray", "Ultrasound", "MRI"];
const BODY_REGIONS = ["Chest", "Abdomen", "Knee"];
const IMAGING_CENTRES = ["Sample centre North", "Sample centre South"];

const QUEUE_STATES = [
  { title: "Token issued", detail: "Sample position 5 of 5", response: "A fictional queue token is shown for this preview." },
  { title: "Queue moving", detail: "Sample position 3 of 5", response: "The sample queue has moved forward by two positions." },
  { title: "Almost ready", detail: "Sample position 1 of 5", response: "This fictional token is next in the sample sequence." },
  { title: "Sample turn reached", detail: "Preview complete", response: "The sample sequence is complete. No live queue was checked." },
];

type StepKind =
  | "department"
  | "clinician"
  | "bookingDate"
  | "bookingTime"
  | "bookingConfirm"
  | "testCategory"
  | "test"
  | "labDate"
  | "labTime"
  | "labConfirm"
  | "examType"
  | "bodyRegion"
  | "centre"
  | "imagingDate"
  | "imagingTime"
  | "imagingConfirm";

type FlowStep = { kind: StepKind; prompt: string };
type QuestionKind = StepKind | "queue" | "reminder" | "report";
type Question = { kind: QuestionKind; prompt: string; options: string[] };
type ChatMessage = { id: number; sender: "clinic" | "visitor"; text: string; time: string };

const SCENARIO_STEPS: Partial<Record<AutomationScenarioId, FlowStep[]>> = {
  booking: [
    { kind: "department", prompt: "Which sample department would you like to explore?" },
    { kind: "clinician", prompt: "Choose a fictional clinician." },
    { kind: "bookingDate", prompt: "Choose a preferred sample appointment date." },
    { kind: "bookingTime", prompt: "Choose a preferred sample appointment time." },
    { kind: "bookingConfirm", prompt: "Review the sample details. Nothing will be booked." },
  ],
  lab: [
    { kind: "testCategory", prompt: "Choose a sample test category. This is not medical advice or an order." },
    { kind: "test", prompt: "Choose a fictional test for this request preview." },
    { kind: "labDate", prompt: "Choose a preferred sample collection date." },
    { kind: "labTime", prompt: "Choose a preferred sample collection time." },
    { kind: "labConfirm", prompt: "Review the sample request. No test will be ordered." },
  ],
  imaging: [
    { kind: "examType", prompt: "Choose a sample imaging examination type." },
    { kind: "bodyRegion", prompt: "Choose a sample body area for this preview." },
    { kind: "centre", prompt: "Choose a fictional imaging centre." },
    { kind: "imagingDate", prompt: "Choose a preferred sample examination date." },
    { kind: "imagingTime", prompt: "Choose a preferred sample examination time." },
    { kind: "imagingConfirm", prompt: "Review the sample request. No imaging will be scheduled." },
  ],
};

const ACCESS_REQUIREMENTS = [
  "Verify the person's identity before access.",
  "Use an expiring link and re-authenticate when required.",
  "Restrict the record to the authorized patient and care team.",
  "Log access and avoid sharing report results in ordinary chat.",
];

function formatDay(day: SampleDay) {
  return `${day.label} ${day.month}`;
}

function nowLabel() {
  return new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(new Date());
}

export function HmsAutomationDemo() {
  const [activeScenario, setActiveScenario] = useState<AutomationScenarioId>("booking");
  const [days, setDays] = useState<SampleDay[]>([]);
  const [selectedDay, setSelectedDay] = useState("");
  const [selectedSlot, setSelectedSlot] = useState(SAMPLE_SLOTS[1]);
  const [department, setDepartment] = useState(DEPARTMENTS[0]);
  const [clinician, setClinician] = useState(CLINICIANS[DEPARTMENTS[0]][0]);
  const [testCategory, setTestCategory] = useState(TEST_CATEGORIES[0]);
  const [test, setTest] = useState(TESTS_BY_CATEGORY[TEST_CATEGORIES[0]][0]);
  const [imagingType, setImagingType] = useState(IMAGING_TYPES[0]);
  const [bodyRegion, setBodyRegion] = useState(BODY_REGIONS[0]);
  const [centre, setCentre] = useState(IMAGING_CENTRES[0]);
  const [flowStep, setFlowStep] = useState(0);
  const [queueIndex, setQueueIndex] = useState(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [automatic, setAutomatic] = useState(false);
  const messageId = useRef(0);
  const advanceRef = useRef<() => void>(() => {});

  useEffect(() => {
    const sampleDays = buildSampleWeek(new Date());
    setDays(sampleDays);
    setSelectedDay(sampleDays[0].id);
  }, []);

  const scenario = AUTOMATION_SCENARIOS.find((item) => item.id === activeScenario) ?? AUTOMATION_SCENARIOS[0];
  const selectedSampleDay = days.find((day) => day.id === selectedDay);
  const flow = SCENARIO_STEPS[activeScenario] ?? [];
  const currentStep = flow[flowStep];
  const isComplete = activeScenario === "queue"
    ? queueIndex >= QUEUE_STATES.length - 1
    : flowStep >= AUTOMATION_FLOW_STEPS[activeScenario].length;

  function getQuestion(): Question | null {
    if (activeScenario === "queue") {
      if (queueIndex >= QUEUE_STATES.length - 1) return null;
      return {
        kind: "queue",
        prompt: `${QUEUE_STATES[queueIndex].title}: ${QUEUE_STATES[queueIndex].detail}. Choose to advance this fictional sequence.`,
        options: ["Check sample status"],
      };
    }

    if (activeScenario === "reminders") {
      if (flowStep === 0) {
        return {
          kind: "reminder",
          prompt: "A fictional visit reminder is ready. Choose how you would respond.",
          options: ["Confirm visit", "Request a different time", "Decline reminder"],
        };
      }
      if (flowStep === 1) {
        return {
          kind: "reminder",
          prompt: "Choose whether to use the preferred date and time selected in this local preview.",
          options: ["Use selected date and time", "Keep current time"],
        };
      }
      return null;
    }

    if (activeScenario === "reports") {
      if (flowStep === 0) {
        return {
          kind: "report",
          prompt: "A report is marked ready in this fictional scenario. Would you like to preview the protected-viewer requirements?",
          options: ["Preview sample access", "Keep report out of chat"],
        };
      }
      if (flowStep === 1) {
        return {
          kind: "report",
          prompt: "Review the access safeguards before opening the placeholder viewer.",
          options: ["Open placeholder viewer", "Close sample viewer"],
        };
      }
      if (flowStep === 2) {
        return {
          kind: "report",
          prompt: "The fictional placeholder viewer is open. It contains no report or patient information.",
          options: ["Close sample viewer"],
        };
      }
      return null;
    }

    if (!currentStep) return null;
    let options: string[] = [];
    switch (currentStep.kind) {
      case "department":
        options = DEPARTMENTS;
        break;
      case "clinician":
        options = CLINICIANS[department];
        break;
      case "bookingDate":
      case "labDate":
      case "imagingDate":
        options = days.map(formatDay);
        break;
      case "bookingTime":
      case "labTime":
      case "imagingTime":
        options = SAMPLE_SLOTS;
        break;
      case "bookingConfirm":
      case "labConfirm":
      case "imagingConfirm":
        options = ["Generate sample reference", "Review selections"];
        break;
      case "testCategory":
        options = TEST_CATEGORIES;
        break;
      case "test":
        options = TESTS_BY_CATEGORY[testCategory];
        break;
      case "examType":
        options = IMAGING_TYPES;
        break;
      case "bodyRegion":
        options = BODY_REGIONS;
        break;
      case "centre":
        options = IMAGING_CENTRES;
        break;
    }
    return { kind: currentStep.kind, prompt: currentStep.prompt, options };
  }

  function appendExchange(reply: string, response: string) {
    const time = nowLabel();
    const visitorMessage = { id: ++messageId.current, sender: "visitor" as const, text: reply, time };
    const clinicMessage = { id: ++messageId.current, sender: "clinic" as const, text: response, time };
    setMessages((current) => [...current, visitorMessage, clinicMessage]);
  }

  function resetScenario(id = activeScenario) {
    setActiveScenario(id);
    setFlowStep(0);
    setQueueIndex(0);
    setMessages([]);
    setAutomatic(false);
    setSelectedDay(days[0]?.id ?? selectedDay);
    setSelectedSlot(SAMPLE_SLOTS[1]);
    setDepartment(DEPARTMENTS[0]);
    setClinician(CLINICIANS[DEPARTMENTS[0]][0]);
    setTestCategory(TEST_CATEGORIES[0]);
    setTest(TESTS_BY_CATEGORY[TEST_CATEGORIES[0]][0]);
    setImagingType(IMAGING_TYPES[0]);
    setBodyRegion(BODY_REGIONS[0]);
    setCentre(IMAGING_CENTRES[0]);
    messageId.current = 0;
  }

  function chooseScenario(id: AutomationScenarioId) {
    resetScenario(id);
  }

  function findDayByLabel(label: string) {
    return days.find((day) => formatDay(day) === label);
  }

  function handleReply(reply: string) {
    const question = getQuestion();
    if (!question || !question.options.includes(reply)) return;

    if (question.kind === "queue") {
      const nextIndex = Math.min(queueIndex + 1, QUEUE_STATES.length - 1);
      setQueueIndex(nextIndex);
      appendExchange(reply, QUEUE_STATES[nextIndex].response);
      if (nextIndex === QUEUE_STATES.length - 1) setAutomatic(false);
      return;
    }

    if (question.kind === "reminder") {
      if (flowStep === 0 && reply === "Confirm visit") {
        appendExchange(reply, "Sample reminder marked confirmed in this preview only. No clinic system was updated.");
        setFlowStep(2);
      } else if (flowStep === 0 && reply === "Decline reminder") {
        appendExchange(reply, "Sample reminder response shown locally. No appointment was changed.");
        setFlowStep(2);
      } else if (flowStep === 0) {
        appendExchange(reply, "Choose a preferred date and time, then preview your reschedule request.");
        setFlowStep(1);
      } else {
        const dayText = selectedSampleDay ? formatDay(selectedSampleDay) : "a sample date";
        const response = reply === "Use selected date and time"
          ? `Preference preview: ${dayText} at ${selectedSlot}. This did not reschedule an appointment.`
          : "The fictional current time was kept in this preview. No appointment was changed.";
        appendExchange(reply, response);
        setFlowStep(2);
      }
      if ((flowStep === 0 && reply !== "Request a different time") || flowStep === 1) setAutomatic(false);
      return;
    }

    if (question.kind === "report") {
      if (flowStep === 0 && reply === "Keep report out of chat") {
        appendExchange(reply, "No report or results were shared. This sample flow has ended.");
        setFlowStep(3);
      } else if (flowStep === 0) {
        appendExchange(reply, "Before any real report access, identity, authorization and expiry controls must be enforced.");
        setFlowStep(1);
      } else if (flowStep === 1 && reply === "Open placeholder viewer") {
        appendExchange(reply, "Placeholder viewer opened locally. No identity check ran and no report was loaded.");
        setFlowStep(2);
      } else if (reply === "Close sample viewer") {
        appendExchange(reply, "Placeholder closed. No report was accessed or delivered.");
        setFlowStep(3);
      }
      if (reply === "Keep report out of chat" || reply === "Close sample viewer") setAutomatic(false);
      return;
    }

    const kind = question.kind;
    let response = "Selection added to this sample preview only.";
    switch (kind) {
      case "department":
        setDepartment(reply);
        setClinician(CLINICIANS[reply][0]);
        response = `${reply} selected as a fictional department.`;
        break;
      case "clinician":
        setClinician(reply);
        response = `${reply} selected as a fictional clinician.`;
        break;
      case "bookingDate":
      case "labDate":
      case "imagingDate": {
        const day = findDayByLabel(reply);
        if (day) setSelectedDay(day.id);
        response = `${reply} selected as a preferred sample date.`;
        break;
      }
      case "bookingTime":
      case "labTime":
      case "imagingTime":
        setSelectedSlot(reply);
        response = `${reply} selected as a preferred sample time.`;
        break;
      case "bookingConfirm":
        if (reply === "Review selections") {
          appendExchange(reply, "Returning to the first step so you can change the sample booking details.");
          setFlowStep(0);
          return;
        }
        response = "Sample booking ID: DEMO-BOOK-001. This is a local preview reference only; no appointment is booked or reserved.";
        break;
      case "testCategory":
        setTestCategory(reply);
        setTest(TESTS_BY_CATEGORY[reply][0]);
        response = `${reply} selected for the fictional request preview. No test was ordered.`;
        break;
      case "test":
        setTest(reply);
        response = `${reply} added to the sample request preview. No clinical order was created.`;
        break;
      case "labConfirm":
        if (reply === "Review selections") {
          appendExchange(reply, "Returning to the first step so you can change the sample request details.");
          setFlowStep(0);
          return;
        }
        response = "Sample reference DEMO-LAB-001 generated locally. No lab test or collection was ordered.";
        break;
      case "examType":
        setImagingType(reply);
        response = `${reply} selected for the fictional imaging preview.`;
        break;
      case "bodyRegion":
        setBodyRegion(reply);
        response = `${reply} selected as the sample body area. This is not a clinical recommendation.`;
        break;
      case "centre":
        setCentre(reply);
        response = `${reply} selected as a fictional imaging centre.`;
        break;
      case "imagingConfirm":
        if (reply === "Review selections") {
          appendExchange(reply, "Returning to the first step so you can change the sample examination details.");
          setFlowStep(0);
          return;
        }
        response = "Sample reference DEMO-IMG-001 generated locally. No examination was scheduled.";
        break;
    }

    appendExchange(reply, response);
    setFlowStep((step) => step + 1);
    if (kind === "bookingConfirm" || kind === "labConfirm" || kind === "imagingConfirm") setAutomatic(false);
  }

  function advance() {
    if (isComplete) {
      setAutomatic(false);
      return;
    }
    const question = getQuestion();
    const nextReply = question?.options[0];
    if (nextReply) handleReply(nextReply);
  }

  advanceRef.current = advance;

  useEffect(() => {
    if (!automatic) return;
    const timer = window.setInterval(() => advanceRef.current(), 1400);
    return () => window.clearInterval(timer);
  }, [automatic, activeScenario, flowStep, queueIndex]);

  const question = getQuestion();
  const showCalendar = ["booking", "lab", "imaging"].includes(activeScenario)
    || (activeScenario === "reminders" && flowStep === 1);

  function getSelectionSummary() {
    const day = selectedSampleDay ? formatDay(selectedSampleDay) : "Choose a sample date";
    if (activeScenario === "booking") {
      return [`Department: ${department}`, `Clinician: ${clinician}`, `Date: ${day}`, `Time: ${selectedSlot}`];
    }
    if (activeScenario === "lab") {
      return [`Category: ${testCategory}`, `Test: ${test}`, `Date: ${day}`, `Time: ${selectedSlot}`];
    }
    if (activeScenario === "imaging") {
      return [`Exam: ${imagingType} · ${bodyRegion}`, `Centre: ${centre}`, `Date: ${day}`, `Time: ${selectedSlot}`];
    }
    return [`Preferred date: ${day}`, `Preferred time: ${selectedSlot}`];
  }

  return (
    <div className="grid gap-4 min-[980px]:grid-cols-[230px_minmax(0,1.1fr)_minmax(260px,.9fr)]">
      <nav aria-label="Sample WhatsApp scenarios" className="rounded-2xl border border-[var(--s-line)] bg-white p-3">
        <p className="m-0 px-2 pb-2 text-[12px] font-semibold uppercase tracking-[.08em] text-[var(--s-muted)]">Choose a scenario</p>
        <ul className="m-0 list-none p-0">
          {AUTOMATION_SCENARIOS.map((item) => {
            const Icon = SCENARIO_ICONS[item.id];
            const active = item.id === activeScenario;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => chooseScenario(item.id)}
                  className={`mb-1 flex w-full cursor-pointer items-start gap-3 rounded-xl px-3 py-3 text-left transition-colors ${active ? "bg-[#E7F2F0] text-[var(--s-brand)]" : "text-[var(--s-ink)] hover:bg-[var(--s-soft)]"}`}
                >
                  <Icon size={18} aria-hidden className="mt-0.5 flex-none" />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-[14px] font-semibold">{item.label}</span>
                    <span className="text-[12px] leading-[1.4] text-[var(--s-muted)]">{item.description}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <section aria-label={`Sample conversation: ${scenario.label}`} className="overflow-hidden rounded-2xl border border-[#C7D9D3] bg-[#EAF3EE] shadow-[0_20px_50px_-36px_rgba(14,22,20,.55)]">
        <header className="flex items-center gap-3 bg-[#075E54] px-4 py-3 text-white">
          <span className="flex size-9 items-center justify-center rounded-full bg-white/15"><MessageCircle size={18} aria-hidden /></span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-[14px] font-semibold">Sample Care Clinic</span>
            <span className="text-[12px] text-white/75">WhatsApp-style preview · sample data only</span>
          </span>
          <span className="ml-auto rounded-full border border-white/25 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#B8F2D5]">Demo</span>
        </header>

        <div aria-live="polite" className="min-h-[330px] space-y-3 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,.62),transparent_40%),linear-gradient(135deg,#eaf3ee,#e2eee8)] p-4">
          {messages.map((message) => {
            const fromClinic = message.sender === "clinic";
            return (
              <div key={message.id} className={`flex ${fromClinic ? "justify-start" : "justify-end"}`}>
                <p className={`m-0 max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-[1.55] shadow-sm ${fromClinic ? "rounded-tl-sm bg-white text-[#1E302C]" : "rounded-tr-sm bg-[#D9FDD3] text-[#17392C]"}`}>
                  {message.text}
                  <span className="mt-1 block text-right text-[10px] text-[#63756D]">{message.time} · local preview</span>
                </p>
              </div>
            );
          })}

          {question ? (
            <div className="flex justify-start">
              <p className="m-0 max-w-[92%] rounded-2xl rounded-tl-sm bg-white px-3.5 py-2.5 text-[13px] leading-[1.55] text-[#1E302C] shadow-sm">
                {question.prompt}
                <span className="mt-1 block text-right text-[10px] text-[#63756D]">sample · local preview</span>
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-[#B8D5C9] bg-white/80 p-3 text-[12px] leading-[1.5] text-[#31564A]">
              This sample flow is complete. Restart it to explore the choices again.
            </div>
          )}

          {activeScenario === "queue" ? (
            <div className="flex justify-start">
              <div className="w-full max-w-[92%] rounded-2xl rounded-tl-sm bg-white p-3 text-[12px] text-[#1E302C] shadow-sm">
                <p className="m-0 font-semibold">{QUEUE_STATES[queueIndex].title}</p>
                <p className="mb-2 mt-1 text-[#63756D]">{QUEUE_STATES[queueIndex].detail} · fictional sample status</p>
                <div
                  role="group"
                  aria-label={`Sample queue progress: ${queueIndex + 1} of ${QUEUE_STATES.length}`}
                  className="h-2 overflow-hidden rounded-full bg-[#E4ECE8]"
                >
                  <div className="h-full rounded-full bg-[var(--s-brand)] transition-[width]" style={{ width: `${((queueIndex + 1) / QUEUE_STATES.length) * 100}%` }} />
                </div>
                <ol className="mb-0 mt-2 grid grid-cols-4 gap-1 p-0 text-[9px] text-[#63756D]">
                  {QUEUE_STATES.map((state, index) => (
                    <li key={state.title} className={`list-none ${index <= queueIndex ? "font-semibold text-[var(--s-brand)]" : ""}`}>
                      {index + 1}. {state.title}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          ) : null}

          {question?.options.length ? (
            <div aria-label="Sample reply choices" className="flex flex-wrap justify-end gap-2 pt-1">
              {question.options.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => handleReply(option)}
                  className="min-h-9 cursor-pointer rounded-full border border-[#9ABFB0] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#14584A] shadow-sm transition-colors hover:bg-[#E7F2F0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#075E54]"
                >
                  {option}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[#C7D9D3] bg-white px-3 py-2.5">
          <button type="button" onClick={() => resetScenario()} className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--s-line)] px-2.5 text-[11px] font-semibold text-[var(--s-ink-2)] hover:bg-[var(--s-soft)]">
            <RotateCcw size={14} aria-hidden />Restart
          </button>
          <button type="button" onClick={() => setAutomatic((enabled) => !enabled)} disabled={isComplete} aria-pressed={automatic} className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--s-line)] px-2.5 text-[11px] font-semibold text-[var(--s-ink-2)] hover:bg-[var(--s-soft)] disabled:cursor-not-allowed disabled:opacity-50">
            {automatic ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
            {automatic ? "Pause automatic" : "Automatic"}
          </button>
          <button type="button" onClick={advance} disabled={isComplete || !question?.options.length} className="ml-auto inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--s-brand)] px-3 text-[11px] font-semibold text-white hover:bg-[var(--s-brand-ink)] disabled:cursor-not-allowed disabled:opacity-50">
            Next <SkipForward size={14} aria-hidden />
          </button>
        </div>
        <div className="border-t border-[#C7D9D3] bg-white px-4 py-2.5 text-[11px] leading-[1.45] text-[var(--s-muted)]">
          Sample-only simulation. No messages are sent, appointments or tests are reserved, or live queue/report data accessed.
        </div>
      </section>

      <aside className="rounded-2xl border border-[var(--s-line)] bg-white p-4">
        {activeScenario === "queue" ? (
          <div>
            <div className="flex items-center gap-2">
              <Clock3 size={18} aria-hidden className="text-[var(--s-brand)]" />
              <h3 className="m-0 text-[15px] font-semibold text-[var(--s-ink)]">Fictional queue status</h3>
            </div>
            <p className="mb-4 mt-2 text-[12px] leading-[1.5] text-[var(--s-muted)]">The token and positions are invented for this preview. No hospital queue is connected.</p>
            <div className="rounded-xl bg-[var(--s-soft)] p-4">
              <p className="m-0 text-[11px] font-semibold uppercase tracking-wide text-[var(--s-muted)]">Sample token</p>
              <p className="mb-1 mt-1 text-2xl font-bold text-[var(--s-ink)]">Q-014</p>
              <p className="m-0 text-[12px] text-[var(--s-muted)]">{QUEUE_STATES[queueIndex].detail}</p>
            </div>
            <p aria-live="polite" className="mb-0 mt-3 text-[12px] font-medium text-[var(--s-brand)]">{QUEUE_STATES[queueIndex].title}</p>
          </div>
        ) : activeScenario === "reports" ? (
          <div>
            <div className="flex items-center gap-2">
              <LockKeyhole size={18} aria-hidden className="text-[var(--s-brand)]" />
              <h3 className="m-0 text-[15px] font-semibold text-[var(--s-ink)]">Protected-viewer preview</h3>
            </div>
            <p className="mb-3 mt-2 text-[12px] leading-[1.5] text-[var(--s-muted)]">Illustrative requirements only. This demo has no report, patient identity, secure link or access-control service.</p>
            <ul className="m-0 grid list-none gap-2 p-0">
              {ACCESS_REQUIREMENTS.map((requirement) => (
                <li key={requirement} className="flex gap-2 rounded-lg bg-[var(--s-soft)] p-2.5 text-[11px] leading-[1.45] text-[var(--s-ink-2)]">
                  <Check size={14} aria-hidden className="mt-0.5 flex-none text-[var(--s-brand)]" />{requirement}
                </li>
              ))}
            </ul>
            {flowStep === 2 ? (
              <div className="mt-4 rounded-xl border border-dashed border-[var(--s-line)] bg-[#F8FAF9] p-3">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-[var(--s-brand)]">
                  <ShieldCheck size={15} aria-hidden /> Placeholder only · not verified
                </div>
                <p className="mb-0 mt-2 text-[12px] leading-[1.5] text-[var(--s-ink-2)]">No report content or results exist here. A real service must verify identity and authorization, enforce expiry, and audit access before showing a record.</p>
              </div>
            ) : null}
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-2">
              <CalendarDays size={18} aria-hidden className="text-[var(--s-brand)]" />
              <h3 className="m-0 text-[15px] font-semibold text-[var(--s-ink)]">Sample preferences</h3>
            </div>
            <p className="mb-3 mt-1 text-[12px] leading-[1.5] text-[var(--s-muted)]">
              {showCalendar
                ? "Choose sample dates and times. They are not connected to a clinic calendar or live availability."
                : "This fictional reminder can be confirmed, declined or previewed with a different preferred time."}
            </p>

            {showCalendar ? (
              <>
                <fieldset className="m-0 mb-4 border-0 p-0">
                  <legend className="mb-2 text-[12px] font-semibold text-[var(--s-ink-2)]">Choose a date</legend>
                  <div className="grid grid-cols-4 gap-1.5">
                    {days.length ? days.map((day) => (
                      <button
                        key={day.id}
                        type="button"
                        aria-pressed={selectedDay === day.id}
                        onClick={() => setSelectedDay(day.id)}
                        className={`min-h-12 cursor-pointer rounded-lg border px-1 text-center text-[11px] font-semibold transition-colors ${selectedDay === day.id ? "border-[var(--s-brand)] bg-[#E7F2F0] text-[var(--s-brand)]" : "border-[var(--s-line)] text-[var(--s-ink-2)] hover:border-[var(--s-brand)]"}`}
                      >
                        {day.label}
                      </button>
                    )) : <span className="col-span-4 rounded-lg bg-[var(--s-soft)] px-3 py-2 text-[12px] text-[var(--s-muted)]">Preparing sample dates…</span>}
                  </div>
                </fieldset>
                <fieldset className="m-0 border-0 p-0">
                  <legend className="mb-2 text-[12px] font-semibold text-[var(--s-ink-2)]">Choose a time</legend>
                  <div className="grid grid-cols-2 gap-2">
                    {SAMPLE_SLOTS.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        aria-pressed={selectedSlot === slot}
                        onClick={() => setSelectedSlot(slot)}
                        className={`inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border text-[12px] font-semibold transition-colors ${selectedSlot === slot ? "border-[var(--s-brand)] bg-[#E7F2F0] text-[var(--s-brand)]" : "border-[var(--s-line)] text-[var(--s-ink-2)] hover:border-[var(--s-brand)]"}`}
                      >
                        <Clock3 size={13} aria-hidden />{slot}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </>
            ) : null}

            <div className="mt-4 rounded-xl bg-[var(--s-soft)] p-3">
              <p className="m-0 text-[11px] font-semibold uppercase tracking-wide text-[var(--s-muted)]">Current sample selections</p>
              <dl className="mb-0 mt-2 grid gap-1.5">
                {getSelectionSummary().map((entry) => {
                  const [label, value] = entry.split(": ");
                  return (
                    <div key={label} className="flex justify-between gap-3 text-[11px]">
                      <dt className="text-[var(--s-muted)]">{label}</dt>
                      <dd className="m-0 text-right font-semibold text-[var(--s-ink-2)]">{value}</dd>
                    </div>
                  );
                })}
              </dl>
              {activeScenario === "booking" && flowStep >= AUTOMATION_FLOW_STEPS.booking.length ? (
                <p className="mb-0 mt-3 rounded-lg bg-white p-2 text-[11px] font-semibold text-[var(--s-brand)]">Sample booking ID: DEMO-BOOK-001 · preview only, not a booking</p>
              ) : null}
              {activeScenario === "lab" && flowStep >= AUTOMATION_FLOW_STEPS.lab.length ? (
                <p className="mb-0 mt-3 rounded-lg bg-white p-2 text-[11px] font-semibold text-[var(--s-brand)]">DEMO-LAB-001 · preview reference only, not an order</p>
              ) : null}
              {activeScenario === "imaging" && flowStep >= AUTOMATION_FLOW_STEPS.imaging.length ? (
                <p className="mb-0 mt-3 rounded-lg bg-white p-2 text-[11px] font-semibold text-[var(--s-brand)]">DEMO-IMG-001 · preview reference only, not a schedule</p>
              ) : null}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
