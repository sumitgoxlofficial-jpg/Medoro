export type AutomationScenarioId =
  | "booking"
  | "queue"
  | "reminders"
  | "lab"
  | "imaging"
  | "reports";

export type AutomationScenario = {
  id: AutomationScenarioId;
  label: string;
  description: string;
};

export type SampleDay = { id: string; label: string; month: string };

export const AUTOMATION_SCENARIOS: AutomationScenario[] = [
  { id: "booking", label: "Doctor booking", description: "Department, clinician and preferred slot" },
  { id: "queue", label: "Queue update", description: "Visual sample token progression" },
  { id: "reminders", label: "Visit reminders", description: "Confirm, reschedule or decline" },
  { id: "lab", label: "Blood tests", description: "Choose an ordered test and collection slot" },
  { id: "imaging", label: "Imaging", description: "Choose an exam, centre and preferred slot" },
  { id: "reports", label: "Secure report delivery", description: "Preview a fictional protected viewer" },
];

export const AUTOMATION_FLOW_STEPS: Record<AutomationScenarioId, readonly string[]> = {
  booking: ["department", "clinician", "date", "time", "confirmation"],
  queue: ["sample status"],
  reminders: ["reminder action", "reschedule preview"],
  lab: ["test category", "ordered test", "collection date", "collection time", "confirmation"],
  imaging: ["exam type", "body area", "centre", "date", "time", "confirmation"],
  reports: ["open viewer", "access requirements", "placeholder report"],
};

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
