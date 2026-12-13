"use client";

import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Bell,
  Calendar,
  Camera,
  Check,
  CheckCheck,
  Clock,
  FileCheck2,
  FlaskConical,
  ListChecks,
  Lock,
  Mic,
  MoreVertical,
  Paperclip,
  Pause,
  Phone,
  Play,
  RefreshCw,
  Reply,
  RotateCcw,
  Scan,
  Send,
  ShieldCheck,
  Smile,
  Sparkles,
  Stethoscope,
  UserCheck,
  Video,
  X,
} from "lucide-react";
import {
  AUTOMATION_SCENARIOS,
  DEFAULT_BOOKING_WEEK,
  DEPARTMENTS,
  DOCTOR_CATALOG,
  IMAGING_PRESETS,
  LAB_TIME_SLOTS,
  REMINDER_INTERVALS,
  SAMPLE_CBC_REPORT,
  TEST_CATEGORIES,
  TESTS_BY_CATEGORY,
  type AutomationScenarioId,
  type SampleDay,
} from "./automation-demo-data";

type Sender = "patient" | "hospital" | "system";

interface RichCard {
  kind: "confirmation" | "queue" | "reminder" | "lab" | "imaging" | "report" | "optout" | "reception";
  bookingId?: string;
  title: string;
  subtitle?: string;
  rows: [string, string][];
  badge?: string;
  note?: string;
  queueCurrent?: string;
  queueMine?: string;
  patientsAhead?: number;
  etaMinutes?: number;
}

interface ChatMessage {
  id: number;
  sender: Sender;
  text: string;
  time: string;
  card?: RichCard;
}

interface QueueState {
  current: string;
  mine: string;
  ahead: number;
  eta: number;
  status: string;
}

interface SyncEvent {
  id: number;
  endpoint: string;
  summary: string;
  status: string;
}

const INITIAL_QUEUE: QueueState = {
  current: "A-009",
  mine: "A-012",
  ahead: 3,
  eta: 25,
  status: "Waiting",
};

function clockNow() {
  const d = new Date();
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
}

function initialThreadForScenario(id: AutomationScenarioId): {
  messages: ChatMessage[];
  step: number;
  queue: QueueState;
  sync: SyncEvent[];
} {
  switch (id) {
    case "booking":
      return {
        messages: [
          { id: 1, sender: "patient", text: "Hi", time: "10:14 AM" },
          {
            id: 2,
            sender: "hospital",
            text: "Welcome to Medoro City Hospital! How can we help you today?",
            time: "10:14 AM",
          },
        ],
        step: 0,
        queue: INITIAL_QUEUE,
        sync: [
          { id: 1, endpoint: "POST /api/hms/v1/whatsapp/webhook", summary: "Inbound text 'Hi' verified (X-Hub-Signature-256)", status: "200 OK" },
          { id: 2, endpoint: "Meta Graph v26.0 /messages", summary: "Interactive main menu dispatched", status: "Delivered ✓✓" },
        ],
      };
    case "queue":
      return {
        messages: [
          { id: 1, sender: "patient", text: "Check my booking.", time: "10:18 AM" },
          {
            id: 2,
            sender: "hospital",
            text: "Please enter your Booking ID (for example: MED-20261215-001).",
            time: "10:18 AM",
          },
        ],
        step: 0,
        queue: INITIAL_QUEUE,
        sync: [
          { id: 1, endpoint: "POST /api/hms/v1/whatsapp/webhook", summary: "Queue enquiry intent matched", status: "200 OK" },
        ],
      };
    case "reminders":
      return {
        messages: [
          {
            id: 1,
            sender: "hospital",
            text: "Appointment Reminder! Hello Rahul, this is a reminder for your upcoming visit. Please arrive 15 minutes before your appointment.",
            time: "08:30 AM",
            card: {
              kind: "reminder",
              bookingId: "MED-20261215-001",
              title: "Upcoming Visit Reminder",
              subtitle: "Medoro City Hospital",
              badge: "24h Automated Template",
              rows: [
                ["Doctor", "Dr. Ananya Sharma"],
                ["Department", "Cardiology"],
                ["Date", "15 December 2026"],
                ["Time", "10:30 AM"],
              ],
            },
          },
        ],
        step: 0,
        queue: INITIAL_QUEUE,
        sync: [
          { id: 1, endpoint: "Worker · hms_apt_reminder_24h", summary: "Patient WhatsApp opt-in confirmed", status: "Queued" },
          { id: 2, endpoint: "Meta Graph v26.0 /messages", summary: "Approved reminder template delivered", status: "Read ✓✓" },
        ],
      };
    case "lab":
      return {
        messages: [
          { id: 1, sender: "patient", text: "I want to book a medical test.", time: "10:22 AM" },
          {
            id: 2,
            sender: "hospital",
            text: "Welcome to Medoro Diagnostics! Please select your diagnostic test category.",
            time: "10:22 AM",
          },
        ],
        step: 0,
        queue: INITIAL_QUEUE,
        sync: [
          { id: 1, endpoint: "GET /api/hms/v1/lis/catalog", summary: "Fetched active pathology & radiology categories", status: "200 OK" },
        ],
      };
    case "imaging":
      return {
        messages: [
          { id: 1, sender: "patient", text: "I need to schedule an imaging scan.", time: "10:25 AM" },
          {
            id: 2,
            sender: "hospital",
            text: "Welcome to Medoro Radiology & Imaging. Which scan would you like to book?",
            time: "10:25 AM",
          },
        ],
        step: 0,
        queue: INITIAL_QUEUE,
        sync: [
          { id: 1, endpoint: "GET /api/hms/v1/ris/modalities", summary: "Loaded MRI, CT, X-Ray & Ultrasound suites", status: "200 OK" },
        ],
      };
    case "reports":
      return {
        messages: [
          {
            id: 1,
            sender: "hospital",
            text: "Hello Rahul! Your diagnostic report is ready for secure viewing.",
            time: "01:15 PM",
            card: {
              kind: "report",
              bookingId: "LAB-20261215-024",
              title: "Complete Blood Count (CBC)",
              subtitle: "Medoro Diagnostics · Central Lab",
              badge: "Report Ready",
              rows: [
                ["Booking ID", "LAB-20261215-024"],
                ["Verified By", "Pathology Desk"],
                ["Access Mode", "Expiring OTP Link"],
              ],
              note: "For patient privacy, test values are omitted from WhatsApp previews.",
            },
          },
        ],
        step: 0,
        queue: INITIAL_QUEUE,
        sync: [
          { id: 1, endpoint: "LIS Sign-Off Trigger", summary: "Pathologist verified LAB-20261215-024", status: "Signed" },
          { id: 2, endpoint: "Tokenized Link Mint", summary: "15-minute patient verification token issued", status: "Encrypted" },
        ],
      };
  }
}

export function HmsAutomationDemo({
  onSlotLocked,
  externalBookedKeys = [],
}: {
  onSlotLocked?: (slotKey: string, label: string) => void;
  externalBookedKeys?: string[];
}) {
  const days = DEFAULT_BOOKING_WEEK;
  const [scenario, setScenario] = useState<AutomationScenarioId>("booking");
  const init0 = initialThreadForScenario("booking");
  const [messages, setMessages] = useState<ChatMessage[]>(init0.messages);
  const [step, setStep] = useState<number>(init0.step);
  const [syncFeed, setSyncFeed] = useState<SyncEvent[]>(init0.sync);
  const [typing, setTyping] = useState(false);
  const [automatic, setAutomatic] = useState(false);
  const [inputText, setInputText] = useState("");
  const [listDrawerOpen, setListDrawerOpen] = useState(false);

  // Interactive selections across journeys
  const [department, setDepartment] = useState<string>("Cardiology");
  const [doctorId, setDoctorId] = useState<string>("doc-ananya");
  const [selectedDay, setSelectedDay] = useState<SampleDay>(days[0]);
  const [selectedSlot, setSelectedSlot] = useState<string>("10:30 AM");
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [queueState, setQueueState] = useState<QueueState>(init0.queue);
  const [reminderWindow, setReminderWindow] = useState<string>("24h");
  const [reminderStatus, setReminderStatus] = useState<"Scheduled" | "Confirmed" | "Rescheduled" | "Cancelled">("Scheduled");

  const [testCategory, setTestCategory] = useState<string>("Blood Tests");
  const [testCode, setTestCode] = useState<string>("CBC");
  const [labDay, setLabDay] = useState<SampleDay>(days[0]);
  const [labSlot, setLabSlot] = useState<string>("09:00 AM");

  const [imagingId, setImagingId] = useState<string>("mri-brain");
  const [imagingRegion, setImagingRegion] = useState<string>(IMAGING_PRESETS[0].regions[0]);
  const [imagingCentre, setImagingCentre] = useState<string>(IMAGING_PRESETS[0].centres[0]);
  const [imagingDay, setImagingDay] = useState<SampleDay>(days[0]);
  const [imagingSlot, setImagingSlot] = useState<string>("10:30 AM");

  // Secure Report Portal Modal State
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportVerified, setReportVerified] = useState(false);
  const [otpDigits, setOtpDigits] = useState("4829");

  const nextId = useRef(20);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const autoStepRef = useRef<(() => void) | null>(null);

  const selectedDoctor = DOCTOR_CATALOG.find((d) => d.id === doctorId) ?? DOCTOR_CATALOG[0];
  const doctorsInDept = DOCTOR_CATALOG.filter((d) => d.department === department);
  const selectedImaging = IMAGING_PRESETS.find((p) => p.id === imagingId) ?? IMAGING_PRESETS[0];
  const testsInCat = TESTS_BY_CATEGORY[testCategory] ?? TESTS_BY_CATEGORY["Blood Tests"];
  const selectedTestObj = testsInCat.find((t) => t.code === testCode) ?? testsInCat[0];

  const allLockedSlots = new Set([...bookedSlots, ...externalBookedKeys]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, typing]);

  function pushExchange(
    patientText: string | null,
    hospitalText: string,
    card?: RichCard,
    newSync?: Omit<SyncEvent, "id">,
  ) {
    const time = clockNow();
    if (patientText) {
      const pId = ++nextId.current;
      setMessages((prev) => [...prev, { id: pId, sender: "patient", text: patientText, time }]);
    }
    setTyping(true);
    window.setTimeout(() => {
      const hId = ++nextId.current;
      setTyping(false);
      setMessages((prev) => [...prev, { id: hId, sender: "hospital", text: hospitalText, time, card }]);
      if (newSync) {
        const sId = ++nextId.current;
        setSyncFeed((prev) => [{ id: sId, ...newSync }, ...prev].slice(0, 6));
      }
    }, 320);
  }

  function switchScenario(nextScenario: AutomationScenarioId) {
    const init = initialThreadForScenario(nextScenario);
    setScenario(nextScenario);
    setMessages(init.messages);
    setStep(init.step);
    setQueueState(init.queue);
    setSyncFeed(init.sync);
    setTyping(false);
    setAutomatic(false);
    setListDrawerOpen(false);
    setReminderStatus("Scheduled");
    if (nextScenario === "reports") {
      setReportVerified(false);
    }
  }

  function currentReplyOptions(): string[] {
    if (typing) return [];
    if (scenario === "booking") {
      if (step === 0) return ["Book Doctor Appointment", "Book Diagnostic Test", "Check My Booking", "Download My Reports", "Contact Reception"];
      if (step === 1) return DEPARTMENTS;
      if (step === 2) return doctorsInDept.map((d) => d.name);
      if (step === 3) return days.map((d) => d.label);
      if (step === 4) {
        return selectedDoctor.slots.map((slot) =>
          allLockedSlots.has(`${selectedDoctor.id}:${selectedDay.isoDate}:${slot}`) ? `${slot} (Booked)` : slot,
        );
      }
      if (step === 5) return ["Confirm Booking", "Change Slot"];
      return ["Check Live Queue", "Restart Doctor Booking"];
    }
    if (scenario === "queue") {
      if (step === 0) return ["MED-20261215-001", "MED-20261215-002"];
      if (step === 1) return queueState.ahead > 0 ? ["Refresh Queue Status", "Advance Token (Live Sim)"] : ["Restart Queue Demo"];
      return ["Restart Queue Demo"];
    }
    if (scenario === "reminders") {
      if (step === 0) return ["Confirm Attendance", "Reschedule", "Cancel Appointment"];
      if (step === 1) return ["10:00 AM · Tomorrow", "11:30 AM · Tomorrow", "Keep Current Time"];
      return ["Restart Reminder Demo"];
    }
    if (scenario === "lab") {
      if (step === 0) return TEST_CATEGORIES;
      if (step === 1) return testsInCat.map((t) => t.name);
      if (step === 2) return days.map((d) => d.label);
      if (step === 3) return LAB_TIME_SLOTS;
      if (step === 4) return ["Confirm Booking", "Change Date", "Change Time"];
      return ["Open Report Delivery Demo", "Restart Diagnostic Demo"];
    }
    if (scenario === "imaging") {
      if (step === 0) return IMAGING_PRESETS.map((p) => p.label);
      if (step === 1) return selectedImaging.regions;
      if (step === 2) return selectedImaging.centres;
      if (step === 3) return days.map((d) => d.label);
      if (step === 4) return selectedImaging.slots;
      if (step === 5) return ["Confirm Scan Booking", "Change Scan Slot"];
      return ["Restart Imaging Demo"];
    }
    if (scenario === "reports") {
      if (step === 0) return ["View Report", "Contact Hospital"];
      return ["View Report", "Restart Report Demo"];
    }
    return [];
  }

  function handleOptionClick(option: string) {
    if (typing) return;
    if (option.endsWith("(Booked)")) return;

    // Cross-scenario menu shortcuts from "Hi" greeting
    if (scenario === "booking" && step === 0) {
      if (option === "Book Doctor Appointment") {
        setStep(1);
        pushExchange(option, "Please select a hospital department.", undefined, {
          endpoint: "GET /api/hms/v1/departments",
          summary: "Fetched 7 active OPD departments",
          status: "200 OK",
        });
        return;
      }
      if (option === "Book Diagnostic Test") {
        switchScenario("lab");
        return;
      }
      if (option === "Check My Booking") {
        switchScenario("queue");
        return;
      }
      if (option === "Download My Reports") {
        switchScenario("reports");
        return;
      }
      if (option === "Contact Reception") {
        setStep(6);
        pushExchange(option, "Medoro City Hospital Front Desk is available 24/7.", {
          kind: "reception",
          title: "Medoro City Hospital Reception",
          subtitle: "Direct Callback & OPD Helpdesk",
          badge: "Desk Online",
          rows: [
            ["Reception Desk", "+91 73200 01062"],
            ["Emergency / ER", "Direct Casualty Gate 1"],
            ["OPD Timings", "Mon–Sat · 08:00 AM – 08:00 PM"],
          ],
          note: "Staff replies directly inside WhatsApp Team Inbox within HMS.",
        }, {
          endpoint: "POST /api/hms/v1/inbox/handoff",
          summary: "Routed thread to Reception Desk queue",
          status: "Assigned",
        });
        return;
      }
    }

    if (scenario === "booking") {
      if (step === 1) {
        const deptDocs = DOCTOR_CATALOG.filter((d) => d.department === option);
        const firstDoc = deptDocs[0] ?? DOCTOR_CATALOG[0];
        setDepartment(option);
        setDoctorId(firstDoc.id);
        setStep(2);
        pushExchange(
          option,
          `Here are the available ${option} specialists at Medoro City Hospital:`,
          undefined,
          { endpoint: "GET /api/hms/v1/doctors?dept=" + encodeURIComponent(option), summary: `${deptDocs.length} active roster doctor(s) loaded`, status: "200 OK" },
        );
      } else if (step === 2) {
        const doc = DOCTOR_CATALOG.find((d) => d.name === option) ?? selectedDoctor;
        setDoctorId(doc.id);
        setStep(3);
        pushExchange(
          option,
          `${doc.name} (${doc.qualification} · ${doc.scheduleDays}). Select your preferred appointment date:`,
          undefined,
          { endpoint: "GET /api/hms/v1/opd/schedules", summary: `Checking open dates for ${doc.name}`, status: "200 OK" },
        );
      } else if (step === 3) {
        const foundDay = days.find((d) => d.label === option) ?? selectedDay;
        setSelectedDay(foundDay);
        setStep(4);
        pushExchange(
          option,
          `Available consultation slots for ${selectedDoctor.name} on ${foundDay.label}:`,
          undefined,
          { endpoint: "GET /api/hms/v1/opd/appointments?slots=1", summary: `Checked real-time slot locks for ${foundDay.isoDate}`, status: "200 OK" },
        );
      } else if (step === 4) {
        setSelectedSlot(option);
        setStep(5);
        pushExchange(
          option,
          `Please confirm your appointment details:\nDoctor: ${selectedDoctor.name}\nDepartment: ${department}\nDate: ${selectedDay.label}\nTime: ${option}`,
          undefined,
          { endpoint: "POST /api/hms/v1/opd/hold-slot", summary: `Temporary 120s slot hold created (${option})`, status: "Held" },
        );
      } else if (step === 5) {
        if (option === "Change Slot") {
          setStep(4);
          pushExchange(option, `Choose another available slot for ${selectedDoctor.name} on ${selectedDay.label}:`);
          return;
        }
        const slotKey = `${selectedDoctor.id}:${selectedDay.isoDate}:${selectedSlot}`;
        setBookedSlots((prev) => (prev.includes(slotKey) ? prev : [...prev, slotKey]));
        onSlotLocked?.(slotKey, `MED-20261215-001 · ${selectedDoctor.name} (${selectedSlot})`);
        setStep(6);
        setAutomatic(false);
        pushExchange(
          option,
          "Your appointment has been successfully booked! We look forward to seeing you.",
          {
            kind: "confirmation",
            bookingId: "MED-20261215-001",
            title: "Appointment Confirmed",
            subtitle: "Medoro City Hospital",
            badge: "Queue A-012",
            rows: [
              ["Booking ID", "MED-20261215-001"],
              ["Doctor", selectedDoctor.name],
              ["Department", department],
              ["Date", selectedDay.label],
              ["Time", selectedSlot],
              ["Queue Number", "A-012 (" + selectedDoctor.roomNo + ")"],
            ],
            note: "Automated WhatsApp reminder scheduled 24h & 2h before your visit.",
          },
          { endpoint: "POST /api/hms/v1/opd/appointments", summary: "Committed MED-20261215-001 + Token A-012 locked", status: "201 Created" },
        );
      } else {
        if (option === "Check Live Queue") switchScenario("queue");
        else switchScenario("booking");
      }
      return;
    }

    if (scenario === "queue") {
      if (step === 0) {
        setStep(1);
        setQueueState(INITIAL_QUEUE);
        pushExchange(
          option,
          "Here is your live queue status from Medoro OPD Desk:",
          {
            kind: "queue",
            bookingId: option,
            title: "Live OPD Queue Status",
            subtitle: "Dr. Ananya Sharma · Cardiology (OPD 204)",
            badge: "Waiting",
            queueCurrent: "A-009",
            queueMine: "A-012",
            patientsAhead: 3,
            etaMinutes: 25,
            rows: [
              ["Booking ID", option],
              ["Queue Number", "A-012"],
              ["Current Token", "A-009"],
              ["Patients Ahead", "3"],
              ["Est. Wait Time", "25 minutes"],
            ],
            note: "Your queue status updates automatically when OPD counters advance tokens.",
          },
          { endpoint: "GET /api/hms/v1/opd/appointments?queue=1", summary: `Fetched live queue for ${option} (A-009 active)`, status: "200 OK" },
        );
      } else if (option === "Advance Token (Live Sim)" || option === "Refresh Queue Status") {
        const nextAhead = Math.max(0, queueState.ahead - 1);
        const tokenNum = 12 - nextAhead;
        const nextCurrent = `A-${String(tokenNum).padStart(3, "0")}`;
        const nextEta = nextAhead === 0 ? 0 : nextAhead * 8 + 1;
        const nextStatus = nextAhead === 0 ? "Now Called — OPD 204" : "Waiting";
        setQueueState({ current: nextCurrent, mine: "A-012", ahead: nextAhead, eta: nextEta, status: nextStatus });
        if (nextAhead === 0) setAutomatic(false);
        pushExchange(
          option,
          nextAhead === 0
            ? "Token A-012 is now called! Please proceed to OPD Room 204."
            : `Queue updated: ${nextCurrent} is in consultation (${nextAhead} patient${nextAhead === 1 ? "" : "s"} ahead).`,
          {
            kind: "queue",
            bookingId: "MED-20261215-001",
            title: nextAhead === 0 ? "Your Turn — Please Proceed" : "Queue Update",
            subtitle: "Dr. Ananya Sharma · OPD 204",
            badge: nextAhead === 0 ? "Now Called" : "Updated",
            queueCurrent: nextCurrent,
            queueMine: "A-012",
            patientsAhead: nextAhead,
            etaMinutes: nextEta,
            rows: [
              ["Queue Number", "A-012"],
              ["Current Token", nextCurrent],
              ["Patients Ahead", String(nextAhead)],
              ["Est. Wait Time", nextEta === 0 ? "Proceed now" : `${nextEta} minutes`],
            ],
          },
          { endpoint: "PATCH /api/hms/v1/opd/queue", summary: `OPD counter called ${nextCurrent} → pushed WA update`, status: "Pushed ✓✓" },
        );
      } else {
        switchScenario("queue");
      }
      return;
    }

    if (scenario === "reminders") {
      if (step === 0) {
        if (option === "Confirm Attendance") {
          setReminderStatus("Confirmed");
          setStep(2);
          setAutomatic(false);
          pushExchange(option, "Thank you, Rahul! Your 10:30 AM appointment with Dr. Ananya Sharma is confirmed. Your live queue token is A-012.", undefined, {
            endpoint: "PATCH /api/hms/v1/opd/appointments",
            summary: "Marked MED-20261215-001 attendance CONFIRMED",
            status: "200 OK",
          });
        } else if (option === "Cancel Appointment") {
          setReminderStatus("Cancelled");
          setStep(2);
          setAutomatic(false);
          pushExchange(option, "Your appointment MED-20261215-001 has been cancelled and the 10:30 AM slot has been released.", undefined, {
            endpoint: "PATCH /api/hms/v1/opd/appointments (cancel)",
            summary: "Cancelled appointment & unlocked 10:30 AM slot",
            status: "Released",
          });
        } else {
          setStep(1);
          pushExchange(option, "Please pick a new preferred slot for Dr. Ananya Sharma:");
        }
      } else if (step === 1) {
        setReminderStatus(option === "Keep Current Time" ? "Confirmed" : "Rescheduled");
        setStep(2);
        setAutomatic(false);
        pushExchange(
          option,
          option === "Keep Current Time"
            ? "Your original appointment on 15 Dec 2026 at 10:30 AM remains confirmed."
            : `Rescheduled successfully! Updated slot: ${option} with Dr. Ananya Sharma (Ref: MED-20261215-001).`,
          undefined,
          { endpoint: "PATCH /api/hms/v1/opd/appointments (reschedule)", summary: `Updated booking timing to ${option}`, status: "200 OK" },
        );
      } else {
        switchScenario("reminders");
      }
      return;
    }

    if (scenario === "lab") {
      if (step === 0) {
        const list = TESTS_BY_CATEGORY[option] ?? TESTS_BY_CATEGORY["Blood Tests"];
        setTestCategory(option);
        setTestCode(list[0].code);
        setStep(1);
        pushExchange(option, `Please select your required ${option} investigation:`, undefined, {
          endpoint: "GET /api/hms/v1/lis/catalog?category=" + encodeURIComponent(option),
          summary: `Loaded ${list.length} accredited lab tests`,
          status: "200 OK",
        });
      } else if (step === 1) {
        const found = testsInCat.find((t) => t.name === option) ?? testsInCat[0];
        setTestCode(found.code);
        setStep(2);
        pushExchange(option, `Selected ${found.name} (Report TAT: ${found.tat}). Choose your preferred collection date:`, undefined, {
          endpoint: "GET /api/hms/v1/lis/slots",
          summary: `Checking phlebotomy bays for ${found.code}`,
          status: "200 OK",
        });
      } else if (step === 2) {
        const d = days.find((day) => day.label === option) ?? labDay;
        setLabDay(d);
        setStep(3);
        pushExchange(option, `Available collection time slots on ${d.label}:`);
      } else if (step === 3) {
        setLabSlot(option);
        setStep(4);
        pushExchange(option, `Please confirm your diagnostic booking:\nTest: ${selectedTestObj.name}\nDate: ${labDay.label}\nTime: ${option}\nLocation: Medoro Diagnostics`);
      } else if (step === 4) {
        if (option === "Change Date") {
          setStep(2);
          pushExchange(option, "Choose a new collection date:");
          return;
        }
        if (option === "Change Time") {
          setStep(3);
          pushExchange(option, `Choose another slot on ${labDay.label}:`);
          return;
        }
        setStep(5);
        setAutomatic(false);
        pushExchange(
          option,
          "Your diagnostic test has been booked successfully! Please arrive at the diagnostic centre 10 minutes before your appointment.",
          {
            kind: "lab",
            bookingId: "LAB-20261215-024",
            title: "Diagnostic Booking Confirmed",
            subtitle: "Medoro Diagnostics · Sample Bay 3",
            badge: "LAB-20261215-024",
            rows: [
              ["Booking ID", "LAB-20261215-024"],
              ["Test", selectedTestObj.name],
              ["Date", labDay.label],
              ["Time", labSlot],
              ["Turnaround", selectedTestObj.tat],
            ],
            note: selectedTestObj.prepNote,
          },
          { endpoint: "POST /api/hms/v1/lis/orders", summary: "Created barcoded LIS order LAB-20261215-024", status: "201 Created" },
        );
      } else {
        if (option === "Open Report Delivery Demo") switchScenario("reports");
        else switchScenario("lab");
      }
      return;
    }

    if (scenario === "imaging") {
      if (step === 0) {
        const preset = IMAGING_PRESETS.find((p) => p.label === option) ?? IMAGING_PRESETS[0];
        setImagingId(preset.id);
        setImagingRegion(preset.regions[0]);
        setImagingCentre(preset.centres[0]);
        setImagingSlot(preset.slots[0]);
        setStep(1);
        pushExchange(option, `Please specify the body region for ${preset.label}:`, undefined, {
          endpoint: "GET /api/hms/v1/ris/protocols?modality=" + preset.id,
          summary: `Loaded approved hospital protocol & body regions`,
          status: "200 OK",
        });
      } else if (step === 1) {
        setImagingRegion(option);
        setStep(2);
        pushExchange(option, "Select your preferred Medoro diagnostic centre:");
      } else if (step === 2) {
        setImagingCentre(option);
        setStep(3);
        pushExchange(option, `Select an available appointment date at ${option}:`);
      } else if (step === 3) {
        const d = days.find((day) => day.label === option) ?? imagingDay;
        setImagingDay(d);
        setStep(4);
        pushExchange(option, `Available imaging slots for ${selectedImaging.label} on ${d.label}:`);
      } else if (step === 4) {
        setImagingSlot(option);
        setStep(5);
        pushExchange(option, `Confirm scan slot:\nScan: ${selectedImaging.label} (${imagingRegion})\nCentre: ${imagingCentre}\nDate & Time: ${imagingDay.label} · ${option}`);
      } else if (step === 5) {
        if (option === "Change Scan Slot") {
          setStep(4);
          pushExchange(option, "Select an alternate imaging time slot:");
          return;
        }
        setStep(6);
        setAutomatic(false);
        pushExchange(
          option,
          "Your imaging appointment is confirmed. Please review the hospital-approved preparation instructions below:",
          {
            kind: "imaging",
            bookingId: "RIS-20261215-108",
            title: `${selectedImaging.label} Confirmed`,
            subtitle: imagingCentre,
            badge: "RIS-20261215-108",
            rows: [
              ["Reference", "RIS-20261215-108"],
              ["Examination", `${selectedImaging.label} — ${imagingRegion}`],
              ["Date & Time", `${imagingDay.label} · ${imagingSlot}`],
              ["Centre", imagingCentre],
            ],
            note: selectedImaging.prepInstruction,
          },
          { endpoint: "POST /api/hms/v1/ris/orders", summary: "Scheduled modality slot + sent hospital prep template", status: "201 Created" },
        );
      } else {
        switchScenario("imaging");
      }
      return;
    }

    if (scenario === "reports") {
      if (option === "View Report") {
        setReportModalOpen(true);
        setStep(1);
        pushExchange(
          "View Report",
          "Opening your encrypted report portal link (requires 4-digit OTP patient verification).",
          undefined,
          { endpoint: "GET /api/hms/v1/lis/reports/signed?id=LAB-20261215-024", summary: "Audited report link opened — awaiting OTP check", status: "Auth Gate" },
        );
      } else if (option === "Contact Hospital") {
        setStep(1);
        pushExchange(option, "Medoro Diagnostics Helpdesk (+91 73200 01062) has been notified to assist with your report.");
      } else {
        switchScenario("reports");
      }
    }
  }

  useEffect(() => {
    autoStepRef.current = () => {
      if (typing) return;
      const opts = currentReplyOptions();
      if (!opts.length) return;
      const preferred =
        opts.find((o) => o === "Book Doctor Appointment" || o === "Cardiology" || o === "Dr. Ananya Sharma" || o === "10:30 AM" || o === "Confirm Booking" || o === "MED-20261215-001" || o === "Advance Token (Live Sim)" || o === "Confirm Attendance" || o === "Blood Tests" || o === "Complete Blood Count (CBC)" || o === "09:00 AM" || o === "MRI Brain" || o === "Confirm Scan Booking" || o === "View Report")
        ?? opts.find((o) => !o.endsWith("(Booked)"));
      if (preferred) handleOptionClick(preferred);
    };
  });

  useEffect(() => {
    if (!automatic || typing) return;
    const timer = window.setTimeout(() => {
      autoStepRef.current?.();
    }, 1150);
    return () => window.clearTimeout(timer);
  }, [automatic, typing, messages.length, step, scenario]);

  function handleTextSubmit(e: React.FormEvent) {
    e.preventDefault();
    const raw = inputText.trim();
    if (!raw || typing) return;
    setInputText("");
    const low = raw.toLowerCase();

    if (low === "stop" || low === "unsubscribe") {
      pushExchange(raw, "You have opted out of non-essential Medoro City Hospital WhatsApp updates (DPDP preference saved). Critical care links can still be requested at reception. Reply START anytime to re-enable.", {
        kind: "optout",
        title: "WhatsApp Opt-Out Recorded",
        subtitle: "DPDP Patient Consent Registry",
        badge: "STOP Honoured",
        rows: [
          ["Promotional / Reminders", "Paused immediately"],
          ["Consent Registry", "Updated with timestamp"],
          ["Re-enable", "Send START to hospital number"],
        ],
      }, { endpoint: "POST /api/hms/v1/whatsapp/optout", summary: "Hashed STOP opt-out stored in WaOptOut", status: "Opted Out" });
      return;
    }

    if (low.includes("med-2026")) {
      switchScenario("queue");
      window.setTimeout(() => handleOptionClick("MED-20261215-001"), 120);
      return;
    }
    if (low === "hi" || low === "hello" || low.includes("book") || low.includes("doctor")) {
      switchScenario("booking");
      return;
    }
    if (low.includes("test") || low.includes("cbc") || low.includes("blood") || low.includes("lab")) {
      switchScenario("lab");
      return;
    }
    if (low.includes("mri") || low.includes("x-ray") || low.includes("xray") || low.includes("ct") || low.includes("scan")) {
      switchScenario("imaging");
      return;
    }
    if (low.includes("report") || low.includes("download")) {
      switchScenario("reports");
      return;
    }
    if (low.includes("queue") || low.includes("token") || low.includes("status")) {
      switchScenario("queue");
      return;
    }

    pushExchange(raw, "Reply with a quick option below, or type: Book, Queue, Blood Test, MRI, Report, or STOP.");
  }

  const options = currentReplyOptions();
  const activeScenarioObj = AUTOMATION_SCENARIOS.find((s) => s.id === scenario) ?? AUTOMATION_SCENARIOS[0];

  return (
    <div id="demo" className="scroll-mt-24">
      {/* Top Scenario Switcher Pills (smooth horizontal snap rail on phone Chrome, wrapped on tablet/laptop) */}
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-4">
        <div
          className="no-scrollbar flex snap-x gap-2 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible md:pb-0"
          role="tablist"
          aria-label="WhatsApp hospital scenarios"
        >
          {AUTOMATION_SCENARIOS.map((s) => {
            const active = s.id === scenario;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => switchScenario(s.id)}
                className={`inline-flex shrink-0 snap-start items-center gap-2 rounded-full px-3.5 py-2 text-[13px] font-semibold transition-all sm:px-4 sm:text-[13.5px] ${
                  active
                    ? "bg-[#0B5E5B] text-white shadow-[0_8px_20px_-6px_rgba(11,94,91,0.5)]"
                    : "border border-[#D5DEDB] bg-white text-[#36403E] hover:border-[#0B5E5B] hover:text-[#0B5E5B]"
                }`}
              >
                <span className={`font-mono text-[11px] ${active ? "text-[#9EE8DC]" : "text-[#556260]"}`}>{s.badge}</span>
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutomatic((a) => !a)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-semibold transition-colors ${
              automatic
                ? "border-[#0B5E5B] bg-[#E7F2F0] text-[#084744]"
                : "border-[#D5DEDB] bg-white text-[#36403E] hover:bg-[#F5F7F6]"
            }`}
          >
            {automatic ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
            {automatic ? "Pause Auto" : "Auto Play"}
          </button>
          <button
            type="button"
            onClick={() => {
              const firstOpt = options.find((o) => !o.endsWith("(Booked)"));
              if (firstOpt) handleOptionClick(firstOpt);
            }}
            disabled={!options.length || typing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5DEDB] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#36403E] hover:bg-[#F5F7F6] disabled:opacity-45"
          >
            Next Step
          </button>
          <button
            type="button"
            onClick={() => switchScenario(scenario)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5DEDB] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#36403E] hover:bg-[#F5F7F6]"
          >
            <RotateCcw size={14} aria-hidden />
            Restart
          </button>
        </div>
      </div>

      {/* Main Split: Authentic Smartphone WhatsApp Screen + Live HMS Connected Console */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:items-start">
        {/* LEFT COLUMN: Realistic Smartphone Device with WhatsApp App UI */}
        <div className="flex min-w-0 flex-col items-center">
          <div className="w-full max-w-[392px] rounded-[28px] bg-[#111917] p-[7px] shadow-[0_32px_80px_-20px_rgba(14,22,20,0.48)] ring-1 ring-white/15 sm:rounded-[38px] sm:p-[10px]">
            {/* Inner Phone Display — adapts height smoothly on mobile Chrome (dvh) & laptop Chrome */}
            <div className="relative flex h-[min(74dvh,640px)] min-h-[450px] flex-col overflow-hidden rounded-[22px] bg-[#EFEAE2] sm:h-[660px] sm:rounded-[30px]">
              {/* Top Phone Status Bar */}
              <div className="flex items-center justify-between bg-[#054D44] px-4 pt-2 pb-1 text-[10.5px] font-medium text-white/95 sm:px-5 sm:text-[11px]">
                <span>9:41</span>
                <div className="h-3 w-16 rounded-full bg-black/55 sm:h-3.5 sm:w-20" aria-hidden />
                <span className="flex items-center gap-1.5 font-mono text-[10px] sm:text-[10.5px]">5G · 94%</span>
              </div>

              {/* Authentic WhatsApp Business App Top Bar */}
              <div className="flex items-center justify-between bg-[#075E54] px-2.5 py-2.5 text-white shadow-sm sm:px-3">
                <div className="flex min-w-0 items-center gap-2">
                  <ArrowLeft size={18} aria-hidden className="shrink-0 opacity-95" />
                  <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[14px] font-bold text-[#075E54] shadow-inner">
                    M
                    <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border border-[#075E54] bg-[#25D366]" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="truncate text-[14.5px] font-semibold leading-tight">Medoro City Hospital</span>
                      <span
                        title="Official WhatsApp Business Account"
                        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-white"
                      >
                        <Check size={10} strokeWidth={3} aria-hidden />
                      </span>
                    </div>
                    <p className="m-0 truncate text-[11px] text-[#CBEFE8]">
                      {typing ? "typing…" : "Official Business Account"}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3 pr-0.5 text-white/95">
                  <Video size={17} aria-hidden />
                  <Phone size={15} aria-hidden />
                  <MoreVertical size={16} aria-hidden />
                </div>
              </div>

              {/* WhatsApp Chat Wallpaper & Scrollable Messages */}
              <div
                ref={chatScrollRef}
                className="relative flex-1 space-y-2 overflow-y-auto px-2.5 py-2.5 sm:px-3"
                style={{
                  backgroundColor: "#EFEAE2",
                  backgroundImage:
                    "url(\"data:image/svg+xml,%3Csvg width='88' height='88' viewBox='0 0 88 88' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' stroke='%230B5E5B' stroke-opacity='0.065' stroke-width='1.3'%3E%3Cpath d='M18 14v8M14 18h8M64 20a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM22 64h10l-3 5h-4zM66 56v10M61 61h10M44 38c3 0 5 2 5 5 0 4-5 8-5 8s-5-4-5-8c0-3 2-5 5-5z'/%3E%3C/g%3E%3C/svg%3E\")",
                }}
              >
                <div className="mx-auto w-fit rounded-lg bg-white/95 px-2.5 py-0.5 text-[10px] font-medium text-[#54656F] shadow-2xs sm:text-[10.5px]">
                  TODAY
                </div>

                {/* Authentic WhatsApp System Encryption Notice inside chat */}
                <div className="mx-auto max-w-[92%] rounded-lg bg-[#FFEECD]/95 px-2.5 py-1.5 text-center text-[10px] leading-snug text-[#54656F] shadow-2xs">
                  <Lock size={9} className="mr-1 -mt-0.5 inline" aria-hidden />
                  Messages are end-to-end encrypted. Medoro City Hospital is an official WhatsApp Business account.
                </div>

                {messages.map((m, msgIdx) => {
                  const isPatient = m.sender === "patient";
                  const isLatestBotWithOptions =
                    !isPatient &&
                    msgIdx === messages.length - 1 &&
                    !typing &&
                    options.length > 0;

                  return (
                    <div key={m.id} className="wa-bubble-in space-y-1.5">
                      <div className={`flex ${isPatient ? "justify-end" : "justify-start"}`}>
                        <div
                          className={`relative max-w-[90%] rounded-xl px-3 py-2 text-[12.5px] leading-[1.45] shadow-xs sm:max-w-[88%] sm:text-[13px] ${
                            isPatient
                              ? "rounded-tr-none bg-[#D9FDD3] text-[#111B21]"
                              : "rounded-tl-none bg-white text-[#111B21]"
                          }`}
                        >
                          {/* Authentic WhatsApp Bubble Corner Tail */}
                          <span
                            aria-hidden
                            className={`absolute top-0 h-2.5 w-2.5 ${
                              isPatient
                                ? "-right-1.5 bg-[#D9FDD3] [clip-path:polygon(0_0,0_100%,100%_0)]"
                                : "-left-1.5 bg-white [clip-path:polygon(0_0,100%_0,100%_100%)]"
                            }`}
                          />
                          <p className="m-0 whitespace-pre-line">{m.text}</p>

                        {/* Embedded Rich Interactive WhatsApp Card */}
                        {m.card && (
                          <div className="mt-2.5 overflow-hidden rounded-lg border border-[#D8E5E2] bg-[#F8FBFA]">
                            <div className="flex items-center justify-between gap-2 bg-[#0B5E5B] px-3 py-2 text-white">
                              <div className="min-w-0">
                                <p className="m-0 truncate text-[12.5px] font-semibold">{m.card.title}</p>
                                {m.card.subtitle && (
                                  <p className="m-0 truncate text-[10.5px] text-[#BEE6DF]">{m.card.subtitle}</p>
                                )}
                              </div>
                              {m.card.badge && (
                                <span className="shrink-0 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold">
                                  {m.card.badge}
                                </span>
                              )}
                            </div>

                            {m.card.kind === "queue" && m.card.queueMine && (
                              <div className="border-b border-[#E2ECE9] bg-white px-3 py-2.5">
                                <div className="flex items-center justify-between text-[11px] font-semibold text-[#556260]">
                                  <span>Active: <strong className="text-[#0B5E5B]">{m.card.queueCurrent}</strong></span>
                                  <span>Yours: <strong className="text-[#0E1614]">{m.card.queueMine}</strong></span>
                                </div>
                                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E3EBE9]">
                                  <div
                                    className="h-full rounded-full bg-[#0B5E5B] transition-all duration-500"
                                    style={{
                                      width: `${Math.min(100, Math.max(25, 100 - (m.card.patientsAhead ?? 0) * 22))}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            )}

                            <div className="divide-y divide-[#E7EFED] px-3 py-1.5 text-[11.5px]">
                              {m.card.rows.map(([k, v]) => (
                                <div key={k} className="flex items-baseline justify-between gap-2 py-1">
                                  <span className="text-[#556260]">{k}</span>
                                  <span className="text-right font-semibold text-[#0E1614]">{v}</span>
                                </div>
                              ))}
                            </div>

                            {m.card.note && (
                              <div className="border-t border-[#E2ECE9] bg-[#F1F8F7] px-3 py-1.5 text-[11px] leading-snug text-[#27514D]">
                                {m.card.note}
                              </div>
                            )}

                            {m.card.kind === "confirmation" && (
                              <div className="flex items-center justify-between gap-2 border-t border-[#D8E5E2] bg-white px-3 py-2">
                                <div className="text-[10.5px] text-[#36403E]">
                                  <div className="font-semibold text-[#0B5E5B]">OPD Fast Check-In QR</div>
                                  <div>Scan at Medoro Kiosk on arrival</div>
                                </div>
                                <svg viewBox="0 0 36 36" className="h-9 w-9 shrink-0 rounded border border-[#D8E5E2] p-0.5" aria-hidden>
                                  <rect x="2" y="2" width="10" height="10" fill="#0E1614" />
                                  <rect x="4" y="4" width="6" height="6" fill="#fff" />
                                  <rect x="5" y="5" width="4" height="4" fill="#0B5E5B" />
                                  <rect x="24" y="2" width="10" height="10" fill="#0E1614" />
                                  <rect x="26" y="4" width="6" height="6" fill="#fff" />
                                  <rect x="27" y="5" width="4" height="4" fill="#0B5E5B" />
                                  <rect x="2" y="24" width="10" height="10" fill="#0E1614" />
                                  <rect x="4" y="26" width="6" height="6" fill="#fff" />
                                  <rect x="5" y="27" width="4" height="4" fill="#0B5E5B" />
                                  <path d="M16 4h4v4h-4zM14 14h8v4h-4v4h-4zM24 16h10v4h-4v6h-4zM16 26h6v8h-6z" fill="#0E1614" />
                                </svg>
                              </div>
                            )}

                            {m.card.kind === "report" && (
                              <div className="border-t border-[#D8E5E2] bg-white p-2">
                                <button
                                  type="button"
                                  onClick={() => handleOptionClick("View Report")}
                                  className="flex w-full items-center justify-center gap-1.5 rounded-md bg-[#0B5E5B] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#084744]"
                                >
                                  <ShieldCheck size={14} aria-hidden />
                                  Open Encrypted Report Portal
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-[#667781]">
                          <span>{m.time}</span>
                          {isPatient && <CheckCheck size={13} className="text-[#53BDEB]" aria-hidden />}
                        </div>
                      </div>
                    </div>

                    {/* Real WhatsApp Business Inline Reply Buttons directly attached under the active bot bubble */}
                    {isLatestBotWithOptions && (
                      <div className="ml-0.5 max-w-[90%] space-y-1 sm:max-w-[88%]">
                        {options.length >= 4 && (
                          <button
                            type="button"
                            onClick={() => setListDrawerOpen(true)}
                            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2 text-[12px] font-semibold text-[#008069] shadow-xs transition-colors hover:bg-[#F3FAF8]"
                          >
                            <ListChecks size={14} aria-hidden /> Select from WhatsApp List
                          </button>
                        )}
                        <div className="overflow-hidden rounded-xl bg-white shadow-xs divide-y divide-[#EEF2F1]">
                          {options.map((opt) => {
                            const booked = opt.endsWith("(Booked)");
                            return (
                              <button
                                key={opt}
                                type="button"
                                disabled={booked}
                                onClick={() => handleOptionClick(opt)}
                                className={`flex w-full items-center justify-center gap-1.5 px-3 py-2 text-[12px] font-semibold transition-colors ${
                                  booked
                                    ? "cursor-not-allowed bg-[#F6F8F7] text-[#8E9B98] line-through"
                                    : "text-[#008069] hover:bg-[#F2FAF8] active:bg-[#E7F2F0]"
                                }`}
                              >
                                <Reply size={13} className="shrink-0 opacity-75" aria-hidden />
                                <span className="truncate">{opt}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    </div>
                  );
                })}

                {typing && (
                  <div className="flex justify-start">
                    <div className="inline-flex items-center gap-1 rounded-xl rounded-tl-xs bg-white px-3.5 py-2.5 shadow-xs">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#075E54]/70" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#075E54]/70 [animation-delay:120ms]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#075E54]/70 [animation-delay:240ms]" />
                    </div>
                  </div>
                )}
              </div>

              {/* Native WhatsApp Interactive List Bottom Sheet inside Phone */}
              {listDrawerOpen && options.length > 0 && (
                <div className="absolute inset-0 z-20 flex flex-col justify-end bg-black/45">
                  <div className="wa-sheet-up max-h-[76%] overflow-hidden rounded-t-2xl bg-white shadow-2xl">
                    <div className="flex items-center justify-between border-b border-[#E5EAE8] px-4 py-3">
                      <span className="text-[13.5px] font-semibold text-[#111B21]">Select an option</span>
                      <button
                        type="button"
                        onClick={() => setListDrawerOpen(false)}
                        aria-label="Close WhatsApp list menu"
                        className="rounded-md p-1 text-[#54656F] hover:bg-[#F5F7F6]"
                      >
                        <X size={16} />
                      </button>
                    </div>
                    <div className="max-h-[270px] divide-y divide-[#EEF2F1] overflow-y-auto px-2 py-1">
                      {options.map((opt) => {
                        const booked = opt.endsWith("(Booked)");
                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={booked}
                            onClick={() => {
                              setListDrawerOpen(false);
                              handleOptionClick(opt);
                            }}
                            className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-[#F2FAF8] disabled:opacity-45"
                          >
                            <span className="text-[13px] font-medium text-[#111B21]">{opt}</span>
                            <span className="h-4 w-4 shrink-0 rounded-full border-2 border-[#008069]" aria-hidden />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Native WhatsApp Mobile App Composer Bar */}
              <form
                onSubmit={handleTextSubmit}
                className="flex items-center gap-1.5 px-2 pt-1.5 pb-1"
                style={{ backgroundColor: "#EFEAE2" }}
              >
                <div className="flex h-10 min-w-0 flex-1 items-center gap-1.5 rounded-full bg-white px-3 shadow-xs">
                  <Smile size={18} className="shrink-0 text-[#54656F]" aria-hidden />
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="Message"
                    aria-label="Send a WhatsApp message"
                    className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-[#111B21] outline-none placeholder:text-[#667781]"
                  />
                  <Paperclip size={16} className="shrink-0 -rotate-45 text-[#54656F]" aria-hidden />
                  <Camera size={17} className="shrink-0 text-[#54656F]" aria-hidden />
                </div>
                {inputText.trim() ? (
                  <button
                    type="submit"
                    aria-label="Send message"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#00A884] text-white shadow-md hover:bg-[#008F6F]"
                  >
                    <Send size={16} aria-hidden />
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label="Quick greeting Hi"
                    onClick={() => {
                      if (options[0] && !options[0].endsWith("(Booked)")) {
                        handleOptionClick(options[0]);
                      } else {
                        switchScenario(scenario);
                      }
                    }}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#00A884] text-white shadow-md hover:bg-[#008F6F]"
                  >
                    <Mic size={17} aria-hidden />
                  </button>
                )}
              </form>
              <div className="flex justify-center pb-1.5 pt-0.5" style={{ backgroundColor: "#EFEAE2" }} aria-hidden>
                <div className="h-1 w-24 rounded-full bg-black/20" />
              </div>
            </div>
          </div>

          <p className="mt-3 text-center text-[12px] text-[#556260]">
            Interactive simulation · Sample patient records &amp; realistic HMS state — no live patient messages sent.
          </p>
        </div>

        {/* RIGHT COLUMN: Live Medoro HMS Backend & Operational State Monitor */}
        <div className="flex min-w-0 flex-col gap-5">
          {/* Scenario Context Card */}
          <div className="rounded-2xl border border-[#DCE5E2] bg-white p-4 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E7F2F0] px-3 py-1 text-[11.5px] font-semibold text-[#084744]">
                  <Sparkles size={12} aria-hidden />
                  Scenario {activeScenarioObj.badge} · Connected HMS Automation
                </span>
                <h3 className="mt-2.5 mb-1 text-[19px] font-semibold tracking-tight text-[#0E1614] sm:text-[21px]">
                  {activeScenarioObj.shortTitle}
                </h3>
                <p className="m-0 text-[14px] leading-relaxed text-[#556260] sm:text-[14.5px]">{activeScenarioObj.summary}</p>
              </div>
              <code className="max-w-full break-all rounded-lg border border-[#E2E6E5] bg-[#F5F7F6] px-2.5 py-1.5 text-[11px] font-medium text-[#084744] sm:break-normal sm:px-3 sm:text-[11.5px]">
                {activeScenarioObj.hmsEndpoint}
              </code>
            </div>

            {/* Scenario-specific interactive context widgets */}
            {scenario === "booking" && (
              <div className="mt-5 grid grid-cols-1 gap-4 rounded-xl border border-[#E2ECE9] bg-[#F9FBFA] p-4 sm:grid-cols-2">
                <div>
                  <p className="m-0 flex items-center gap-1.5 text-[12px] font-semibold text-[#084744]">
                    <Stethoscope size={14} aria-hidden /> Active Roster Doctor
                  </p>
                  <p className="mt-1 mb-0 text-[15px] font-semibold text-[#0E1614]">{selectedDoctor.name}</p>
                  <p className="m-0 text-[12.5px] text-[#556260]">
                    {selectedDoctor.qualification} · {selectedDoctor.roomNo} · ₹{selectedDoctor.feeInr} OPD
                  </p>
                </div>
                <div>
                  <p className="m-0 flex items-center gap-1.5 text-[12px] font-semibold text-[#084744]">
                    <Calendar size={14} aria-hidden /> Synchronized Slot State ({selectedDay.label})
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {selectedDoctor.slots.map((s) => {
                      const locked = allLockedSlots.has(`${selectedDoctor.id}:${selectedDay.isoDate}:${s}`);
                      return (
                        <span
                          key={s}
                          className={`rounded-md px-2 py-0.5 text-[11.5px] font-semibold ${
                            locked ? "bg-[#FEE4E2] text-[#B42318]" : "bg-[#E7F2F0] text-[#084744]"
                          }`}
                        >
                          {s} {locked ? "· Booked" : "· Open"}
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {scenario === "queue" && (
              <div className="mt-5 rounded-xl border border-[#E2ECE9] bg-[#F9FBFA] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold text-[#0E1614]">
                    <Activity size={15} className="text-[#0B5E5B]" aria-hidden />
                    Cardiology OPD Token Board · Dr. Ananya Sharma
                  </span>
                  <span className="rounded-full bg-[#E7F2F0] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#084744]">
                    {queueState.status}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border border-[#E2E6E5] bg-white p-3">
                    <div className="text-[11px] text-[#556260]">Current Token</div>
                    <div className="site-num mt-0.5 text-[22px] font-bold text-[#0B5E5B]">{queueState.current}</div>
                  </div>
                  <div className="rounded-lg border border-[#E2E6E5] bg-white p-3">
                    <div className="text-[11px] text-[#556260]">Patient Booking</div>
                    <div className="site-num mt-0.5 text-[22px] font-bold text-[#0E1614]">{queueState.mine}</div>
                  </div>
                  <div className="rounded-lg border border-[#E2E6E5] bg-white p-3">
                    <div className="text-[11px] text-[#556260]">Patients Ahead</div>
                    <div className="site-num mt-0.5 text-[22px] font-bold text-[#0E1614]">{queueState.ahead}</div>
                  </div>
                  <div className="rounded-lg border border-[#E2E6E5] bg-white p-3">
                    <div className="text-[11px] text-[#556260]">Est. Wait Time</div>
                    <div className="site-num mt-0.5 text-[22px] font-bold text-[#0E1614]">
                      {queueState.eta === 0 ? "Now" : `${queueState.eta}m`}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {scenario === "reminders" && (
              <div className="mt-5 rounded-xl border border-[#E2ECE9] bg-[#F9FBFA] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold text-[#0E1614]">
                    <Bell size={15} className="text-[#0B5E5B]" aria-hidden />
                    Hospital Configurable Reminder Intervals
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11.5px] font-semibold text-[#084744] ring-1 ring-[#D5E4E0]">
                    Status: {reminderStatus}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {REMINDER_INTERVALS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setReminderWindow(r.id)}
                      className={`rounded-lg border p-2.5 text-left transition-all ${
                        reminderWindow === r.id
                          ? "border-[#0B5E5B] bg-white ring-1 ring-[#0B5E5B]"
                          : "border-[#E2E6E5] bg-white/60 hover:bg-white"
                      }`}
                    >
                      <div className="text-[12px] font-semibold text-[#0E1614]">{r.label}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-[#556260]">{r.templateName}</div>
                      <div className="mt-1 text-[11px] font-medium text-[#0B5E5B]">{r.triggerWindow}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {scenario === "lab" && (
              <div className="mt-5 rounded-xl border border-[#E2ECE9] bg-[#F9FBFA] p-4">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0E1614]">
                  <FlaskConical size={15} className="text-[#0B5E5B]" aria-hidden />
                  LIS Sample Collection &amp; Barcoding Rules
                </div>
                <p className="mt-1.5 mb-0 text-[13px] leading-relaxed text-[#556260]">
                  Selected: <strong>{selectedTestObj.name}</strong> ({testCategory}) · TAT{" "}
                  <strong>{selectedTestObj.tat}</strong>. {selectedTestObj.prepNote}
                </p>
              </div>
            )}

            {scenario === "imaging" && (
              <div className="mt-5 rounded-xl border border-[#E2ECE9] bg-[#F9FBFA] p-4">
                <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0E1614]">
                  <Scan size={15} className="text-[#0B5E5B]" aria-hidden />
                  RIS Protocol &amp; Hospital-Approved Safety Prep
                </div>
                <p className="mt-1.5 mb-0 text-[13px] leading-relaxed text-[#556260]">
                  {selectedImaging.prepInstruction}
                </p>
              </div>
            )}

            {scenario === "reports" && (
              <div className="mt-5 rounded-xl border border-[#E2ECE9] bg-[#F9FBFA] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold text-[#0E1614]">
                    <ShieldCheck size={15} className="text-[#0B5E5B]" aria-hidden />
                    DPDP Report Security &amp; Access Controls
                  </span>
                  <button
                    type="button"
                    onClick={() => setReportModalOpen(true)}
                    className="rounded-lg bg-[#0B5E5B] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#084744]"
                  >
                    Launch Protected Viewer
                  </button>
                </div>
                <ul className="mt-2.5 mb-0 grid list-none gap-1.5 p-0 text-[12.5px] text-[#36403E] sm:grid-cols-2">
                  <li className="flex items-center gap-1.5">
                    <Check size={13} className="text-[#0B5E5B]" aria-hidden /> No medical PDFs stored in public URLs
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check size={13} className="text-[#0B5E5B]" aria-hidden /> Expiring tokenized link + OTP check
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check size={13} className="text-[#0B5E5B]" aria-hidden /> Patient UHID ownership enforcement
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check size={13} className="text-[#0B5E5B]" aria-hidden /> Every view logged in PatientAccessLog
                  </li>
                </ul>
              </div>
            )}
          </div>

          {/* Live HMS Webhook & API Execution Trace */}
          <div className="rounded-2xl border border-[#DCE5E2] bg-[#0A1D1C] p-6 text-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3.5">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#25D366]" />
                <h4 className="m-0 text-[14.5px] font-semibold tracking-tight">
                  Live HMS Webhook &amp; Cloud API Execution Feed
                </h4>
              </div>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-[11px] text-[#9EE8DC]">
                Meta Cloud API v26.0 · Strict Tenant Isolation
              </span>
            </div>

            <div className="mt-4 space-y-2.5">
              {syncFeed.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-[12.5px]"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[11.5px] text-[#8FD3C6]">{ev.endpoint}</div>
                    <div className="mt-0.5 text-white/90">{ev.summary}</div>
                  </div>
                  <span className="shrink-0 rounded-md bg-[#123E3B] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#7CE5D5]">
                    {ev.status}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3.5 text-[12px] text-[#B8CCC8]">
              <span className="flex items-center gap-1.5">
                <UserCheck size={14} className="text-[#8FD3C6]" aria-hidden />
                Official Meta Cloud API only — zero unofficial WhatsApp Web automation
              </span>
              <span className="flex items-center gap-1.5">
                <RefreshCw size={13} className="text-[#8FD3C6]" aria-hidden />
                Try typing <code className="rounded bg-white/10 px-1.5 py-0.5 text-white">STOP</code> to test opt-out
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Secure Medical Report Portal Modal */}
      {reportModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-portal-title"
        >
          <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#D4E2DF] bg-white shadow-2xl">
            <div className="flex items-center justify-between bg-[#0B5E5B] px-5 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <FileCheck2 size={20} aria-hidden />
                <div>
                  <h3 id="report-portal-title" className="m-0 text-[16px] font-semibold">
                    Medoro Encrypted Patient Report Portal
                  </h3>
                  <p className="m-0 text-[12px] text-[#BEE6DF]">
                    {SAMPLE_CBC_REPORT.bookingId} · Link expires in {SAMPLE_CBC_REPORT.expiresIn}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close report portal"
                onClick={() => setReportModalOpen(false)}
                className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5">
              {!reportVerified ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-[#CFE2DF] bg-[#F3FAF8] p-4">
                    <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#084744]">
                      <Lock size={15} aria-hidden /> Patient Identity Verification Required
                    </div>
                    <p className="mt-1.5 mb-0 text-[13px] leading-relaxed text-[#36403E]">
                      Diagnostic reports are never posted directly inside WhatsApp threads. Confirm your one-time verification code sent to mobile{" "}
                      <strong>+91 ••••••1062</strong> linked to UHID <strong>{SAMPLE_CBC_REPORT.uhid}</strong>.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-end gap-3">
                    <div className="min-w-[180px] flex-1">
                      <label htmlFor="demo-otp-input" className="block text-[12px] font-semibold text-[#36403E]">
                        Verification OTP (sample preview code pre-filled)
                      </label>
                      <input
                        id="demo-otp-input"
                        type="text"
                        value={otpDigits}
                        onChange={(e) => setOtpDigits(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#C9D6D3] px-3 py-2 font-mono text-[14px] tracking-widest text-[#0E1614]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setReportVerified(true)}
                      className="rounded-lg bg-[#0B5E5B] px-5 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#084744]"
                    >
                      Verify &amp; Unlock Report
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE6E3] bg-[#F7FAF9] p-3.5 text-[12.5px]">
                    <div>
                      <div className="font-semibold text-[#0E1614]">{SAMPLE_CBC_REPORT.patientName}</div>
                      <div className="text-[#556260]">
                        UHID {SAMPLE_CBC_REPORT.uhid} · {SAMPLE_CBC_REPORT.ageGender}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold text-[#0B5E5B]">{SAMPLE_CBC_REPORT.verifiedBy}</div>
                      <div className="text-[#556260]">Audit Log: {SAMPLE_CBC_REPORT.auditId}</div>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-[#E2E6E5]">
                    <table className="w-full border-collapse text-left text-[12.5px]">
                      <thead>
                        <tr className="bg-[#F5F7F6] text-[#556260]">
                          <th className="px-3 py-2 font-semibold">Parameter</th>
                          <th className="px-3 py-2 font-semibold">Observed</th>
                          <th className="px-3 py-2 font-semibold">Reference Interval</th>
                          <th className="px-3 py-2 font-semibold">Flag</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF2F1]">
                        {SAMPLE_CBC_REPORT.parameters.map((p) => (
                          <tr key={p.name}>
                            <td className="px-3 py-2 font-medium text-[#0E1614]">{p.name}</td>
                            <td className="px-3 py-2 font-semibold text-[#0B5E5B]">
                              {p.value} <span className="font-normal text-[#556260]">{p.unit}</span>
                            </td>
                            <td className="px-3 py-2 text-[#556260]">{p.ref}</td>
                            <td className="px-3 py-2">
                              <span className="rounded-full bg-[#E7F2F0] px-2 py-0.5 text-[11px] font-semibold text-[#084744]">
                                {p.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#556260]">
                    <span className="flex items-center gap-1">
                      <Clock size={12} aria-hidden /> Collected {SAMPLE_CBC_REPORT.collectedAt} · Sample Educational Record
                    </span>
                    <button
                      type="button"
                      onClick={() => setReportModalOpen(false)}
                      className="rounded-lg border border-[#D4DFDC] px-3 py-1.5 text-[12.5px] font-semibold text-[#0E1614] hover:bg-[#F5F7F6]"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
