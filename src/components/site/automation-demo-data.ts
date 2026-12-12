export type AutomationScenarioId =
  | "booking"
  | "queue"
  | "reminders"
  | "lab"
  | "imaging"
  | "reports";

type DemoMessage = {
  sender: "visitor" | "clinic";
  text: string;
  time: string;
};

export type AutomationScenario = {
  id: AutomationScenarioId;
  label: string;
  description: string;
  messages: DemoMessage[];
};

export type SampleDay = { id: string; label: string; month: string };

function toLocalDateId(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function buildSampleWeek(startDate: Date): SampleDay[] {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(startDate);
    date.setDate(startDate.getDate() + index);
    return {
      id: toLocalDateId(date),
      label: new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric" }).format(date),
      month: new Intl.DateTimeFormat("en-IN", { month: "short" }).format(date),
    };
  });
}

export const AUTOMATION_SCENARIOS: AutomationScenario[] = [
  {
    id: "booking",
    label: "Doctor booking",
    description: "Choose a sample date and time",
    messages: [
      { sender: "visitor", text: "Hello, I would like to request a clinic visit.", time: "09:41" },
      { sender: "clinic", text: "Choose a sample clinician, day and preferred time. The clinic checks its schedule before confirming.", time: "09:42" },
    ],
  },
  {
    id: "queue",
    label: "Queue update",
    description: "A sample token-status message",
    messages: [
      { sender: "visitor", text: "Can I check the waiting queue?", time: "10:14" },
      { sender: "clinic", text: "Sample update: token D-008, with two sample entries ahead. Please follow the clinic's reception display.", time: "10:15" },
    ],
  },
  {
    id: "reminders",
    label: "Visit reminders",
    description: "A sample appointment reminder",
    messages: [
      { sender: "clinic", text: "Example reminder: a visit is listed for tomorrow at 10:30 AM. Reply C to confirm or R to request another time.", time: "08:30" },
      { sender: "visitor", text: "C", time: "08:32" },
      { sender: "clinic", text: "Sample reply received. The clinic would verify the appointment status before updating it.", time: "08:32" },
    ],
  },
  {
    id: "lab",
    label: "Blood tests",
    description: "A sample lab-request journey",
    messages: [
      { sender: "visitor", text: "I have a lab request from my care team.", time: "11:06" },
      { sender: "clinic", text: "Sample flow: choose a collection window for the request. The lab confirms the actual collection details.", time: "11:07" },
    ],
  },
  {
    id: "imaging",
    label: "Imaging",
    description: "A sample imaging appointment flow",
    messages: [
      { sender: "visitor", text: "I would like to ask about an imaging appointment.", time: "12:20" },
      { sender: "clinic", text: "Sample flow: share a preferred date. The imaging department confirms the actual appointment and preparation details.", time: "12:21" },
    ],
  },
  {
    id: "reports",
    label: "Secure report delivery",
    description: "Keep report results out of chat",
    messages: [
      { sender: "clinic", text: "Your sample report is ready. Sign in to your clinic's secure patient portal to access it. Results are not sent in this chat.", time: "14:02" },
      { sender: "visitor", text: "Thank you.", time: "14:03" },
    ],
  },
];
