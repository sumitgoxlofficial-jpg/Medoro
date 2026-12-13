export type AutomationScenarioId =
  | "booking"
  | "queue"
  | "reminders"
  | "lab"
  | "imaging"
  | "reports";

export interface AutomationScenario {
  id: AutomationScenarioId;
  badge: string;
  label: string;
  shortTitle: string;
  summary: string;
  patientOpener: string;
  hmsEndpoint: string;
}

export interface DoctorCatalogEntry {
  id: string;
  name: string;
  qualification: string;
  department: string;
  experienceYears: number;
  scheduleDays: string;
  roomNo: string;
  consultationMinutes: number;
  feeInr: number;
  slots: string[];
}

export interface DiagnosticSlotItem {
  id: string;
  name: string;
  department: string;
  centre: string;
  tat: string;
  capacityPerSlot: number;
  slots: { time: string; booked: number; capacity: number }[];
  prepNote: string;
}

export const AUTOMATION_SCENARIOS: AutomationScenario[] = [
  {
    id: "booking",
    badge: "01",
    label: "Doctor Booking",
    shortTitle: "Doctor Appointment Booking",
    summary: "Department discovery, doctor selection, live date & slot locking, and instant Queue Token.",
    patientOpener: "Hi",
    hmsEndpoint: "POST /api/hms/v1/opd/appointments",
  },
  {
    id: "queue",
    badge: "02",
    label: "Live Queue",
    shortTitle: "Live Booking Number & Queue",
    summary: "Patient enters Booking ID MED-20261215-001 to inspect token A-012, ahead count & ETA.",
    patientOpener: "Check my booking.",
    hmsEndpoint: "GET /api/hms/v1/opd/appointments?queue=1",
  },
  {
    id: "reminders",
    badge: "03",
    label: "Appointment Reminder",
    shortTitle: "Automated Reminders",
    summary: "Configurable 24h / 2h / custom template notifications with Confirm, Reschedule & Cancel.",
    patientOpener: "Template · 24h Pre-Visit",
    hmsEndpoint: "PATCH /api/hms/v1/opd/appointments",
  },
  {
    id: "lab",
    badge: "04",
    label: "Blood Test Booking",
    shortTitle: "Pathology & Blood Test Booking",
    summary: "Category selection, CBC / Thyroid / HbA1c catalog, calendar dates, and LAB confirmation.",
    patientOpener: "I want to book a medical test.",
    hmsEndpoint: "POST /api/hms/v1/lis/orders",
  },
  {
    id: "imaging",
    badge: "05",
    label: "X-Ray / MRI Booking",
    shortTitle: "MRI, CT, X-Ray & Ultrasound",
    summary: "Modality, body region, diagnostic centre selection & hospital-approved prep guidance.",
    patientOpener: "I need an MRI / X-Ray scan.",
    hmsEndpoint: "POST /api/hms/v1/ris/orders",
  },
  {
    id: "reports",
    badge: "06",
    label: "Report Delivery",
    shortTitle: "Secure Digital Report Delivery",
    summary: "WhatsApp alert with zero PHI in preview + expiring OTP-verified portal access & audit log.",
    patientOpener: "LAB-20261215-024 · Ready",
    hmsEndpoint: "GET /api/hms/v1/lis/reports/signed",
  },
];

export const AUTOMATION_FLOW_STEPS = {
  booking: ["department", "clinician", "date", "time", "confirmation"],
  lab: ["test category", "ordered test", "collection date", "collection time", "confirmation"],
  imaging: ["exam type", "body area", "centre", "date", "time", "confirmation"],
  reports: ["open viewer", "access requirements", "placeholder report"],
} as const;

export interface SampleDay {
  id: string;
  weekday: string;
  dayNumber: string;
  month: string;
  isoDate: string;
  label: string;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/**
 * Generates an upcoming 5-day hospital booking calendar starting at referenceDate
 * (defaulting deterministically to 15 December 2026 for scenario fidelity).
 */
export function buildSampleWeek(referenceDate: Date = new Date("2026-12-15T09:00:00Z")): SampleDay[] {
  const base = new Date(referenceDate.getTime());
  base.setHours(12, 0, 0, 0);
  const days: SampleDay[] = [];
  for (let i = 0; i < 5; i++) {
    const d = new Date(base.getTime());
    d.setDate(base.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    days.push({
      id: `${yyyy}-${mm}-${dd}`,
      weekday: WEEKDAYS[d.getDay()],
      dayNumber: dd,
      month: MONTHS[d.getMonth()],
      isoDate: `${yyyy}-${mm}-${dd}`,
      label: `${d.getDate()} ${FULL_MONTHS[d.getMonth()]} ${yyyy}`,
    });
  }
  return days;
}

export const DEFAULT_BOOKING_WEEK: SampleDay[] = buildSampleWeek();

export const DEPARTMENTS: string[] = [
  "Cardiology",
  "General Medicine",
  "Orthopaedics",
  "Neurology",
  "Dermatology",
  "Paediatrics",
  "Gynaecology",
];

export const DOCTOR_CATALOG: DoctorCatalogEntry[] = [
  {
    id: "doc-ananya",
    name: "Dr. Ananya Sharma",
    qualification: "MBBS, MD, DM Cardiology",
    department: "Cardiology",
    experienceYears: 14,
    scheduleDays: "Mon–Sat",
    roomNo: "OPD 204",
    consultationMinutes: 15,
    feeInr: 900,
    slots: ["10:00 AM", "10:30 AM", "11:00 AM", "11:30 AM", "12:00 PM"],
  },
  {
    id: "doc-rajeshwar",
    name: "Dr. Rajeshwar Nair",
    qualification: "MBBS, DM Interventional Cardiology",
    department: "Cardiology",
    experienceYears: 18,
    scheduleDays: "Mon–Fri",
    roomNo: "OPD 206",
    consultationMinutes: 20,
    feeInr: 1100,
    slots: ["09:30 AM", "10:30 AM", "04:00 PM", "04:30 PM", "05:00 PM"],
  },
  {
    id: "doc-arjun",
    name: "Dr. Arjun Kulkarni",
    qualification: "MBBS, MD Internal Medicine",
    department: "General Medicine",
    experienceYears: 11,
    scheduleDays: "Mon–Sat",
    roomNo: "OPD 102",
    consultationMinutes: 15,
    feeInr: 600,
    slots: ["09:00 AM", "10:00 AM", "10:30 AM", "11:30 AM", "05:30 PM"],
  },
  {
    id: "doc-meera",
    name: "Dr. Meera Iyer",
    qualification: "MBBS, MS Orthopaedics",
    department: "Orthopaedics",
    experienceYears: 13,
    scheduleDays: "Mon–Sat",
    roomNo: "OPD 301",
    consultationMinutes: 15,
    feeInr: 800,
    slots: ["10:00 AM", "10:30 AM", "11:00 AM", "04:00 PM", "04:30 PM"],
  },
  {
    id: "doc-siddharth",
    name: "Dr. Siddharth Verma",
    qualification: "MBBS, DM Neurology",
    department: "Neurology",
    experienceYears: 16,
    scheduleDays: "Tue–Sat",
    roomNo: "OPD 405",
    consultationMinutes: 20,
    feeInr: 1200,
    slots: ["10:30 AM", "11:00 AM", "11:30 AM", "03:30 PM", "04:00 PM"],
  },
  {
    id: "doc-kavita",
    name: "Dr. Kavita Rao",
    qualification: "MBBS, MD Dermatology",
    department: "Dermatology",
    experienceYears: 9,
    scheduleDays: "Mon–Sat",
    roomNo: "OPD 112",
    consultationMinutes: 15,
    feeInr: 700,
    slots: ["10:00 AM", "10:30 AM", "11:00 AM", "12:00 PM", "05:00 PM"],
  },
  {
    id: "doc-rohit",
    name: "Dr. Rohit Deshmukh",
    qualification: "MBBS, MD Paediatrics",
    department: "Paediatrics",
    experienceYears: 12,
    scheduleDays: "Mon–Sat",
    roomNo: "OPD 108",
    consultationMinutes: 15,
    feeInr: 650,
    slots: ["09:30 AM", "10:00 AM", "10:30 AM", "04:30 PM", "05:30 PM"],
  },
  {
    id: "doc-priya",
    name: "Dr. Priya Chatterjee",
    qualification: "MBBS, MS OB-GYN",
    department: "Gynaecology",
    experienceYears: 15,
    scheduleDays: "Mon–Sat",
    roomNo: "OPD 308",
    consultationMinutes: 20,
    feeInr: 850,
    slots: ["10:00 AM", "10:30 AM", "11:30 AM", "04:00 PM", "05:00 PM"],
  },
];

export const TEST_CATEGORIES: string[] = [
  "Blood Tests",
  "X-Ray",
  "MRI Scan",
  "CT Scan",
  "Ultrasound",
  "ECG",
  "Other Tests",
];

export const TESTS_BY_CATEGORY: Record<string, { code: string; name: string; tat: string; prepNote: string }[]> = {
  "Blood Tests": [
    { code: "CBC", name: "Complete Blood Count (CBC)", tat: "4 hours", prepNote: "No fasting required. Arrive 10 minutes before your collection slot." },
    { code: "FBS", name: "Blood Sugar (Fasting / PP)", tat: "3 hours", prepNote: "Requires 8–10 hours overnight fasting as prescribed by your physician." },
    { code: "HBA1C", name: "HbA1c (Glycated Haemoglobin)", tat: "6 hours", prepNote: "No fasting required." },
    { code: "LIPID", name: "Lipid Profile", tat: "6 hours", prepNote: "Requires 10–12 hours fasting if advised by ordering clinician." },
    { code: "TFT", name: "Thyroid Profile (T3, T4, TSH)", tat: "6 hours", prepNote: "Morning sample preferred prior to thyroid tablet if advised." },
    { code: "LFT", name: "Liver Function Test (LFT)", tat: "6 hours", prepNote: "Routine venous draw; follow physician fasting instructions if ordered with lipids." },
    { code: "KFT", name: "Kidney Function Test (KFT)", tat: "6 hours", prepNote: "Maintain normal hydration prior to sample collection." },
  ],
  "X-Ray": [
    { code: "CXR", name: "Chest X-Ray (PA View)", tat: "2 hours", prepNote: "Remove chest/neck metallic items; inform technician if pregnant." },
    { code: "DXR", name: "Digital X-Ray (Knee / Spine / Limb)", tat: "2 hours", prepNote: "Wear comfortable clothing without metal zippers or buttons." },
  ],
  "MRI Scan": [
    { code: "MRIB", name: "MRI Brain (1.5T)", tat: "12 hours", prepNote: "Hospital safety checklist required: remove all metal/jewellery and report pacemakers or implants." },
    { code: "MRIS", name: "MRI Spine (Cervical / Lumbar)", tat: "12 hours", prepNote: "Hospital safety checklist required: remove all metal/jewellery and report surgical implants." },
  ],
  "CT Scan": [
    { code: "CT", name: "CT Scan (Chest / Abdomen / Head)", tat: "8 hours", prepNote: "Carry prior Serum Creatinine report if contrast study was prescribed." },
  ],
  Ultrasound: [
    { code: "USG", name: "Ultrasound (Whole Abdomen / Pelvis)", tat: "3 hours", prepNote: "Drink 3–4 glasses of water 45 minutes prior if full bladder protocol was ordered." },
  ],
  ECG: [
    { code: "ECG", name: "12-Lead Resting ECG", tat: "30 mins", prepNote: "Avoid heavy caffeine or vigorous exercise 30 minutes prior." },
  ],
  "Other Tests": [
    { code: "UFR", name: "Complete Urine Examination", tat: "3 hours", prepNote: "Collect mid-stream first morning sample using sterile container." },
  ],
};

export const LAB_TIME_SLOTS = ["08:00 AM", "08:30 AM", "09:00 AM", "09:30 AM", "10:00 AM"];

export interface ImagingPreset {
  id: string;
  label: string;
  regions: string[];
  centres: string[];
  slots: string[];
  prepInstruction: string;
}

export const IMAGING_PRESETS: ImagingPreset[] = [
  {
    id: "mri-brain",
    label: "MRI Brain",
    regions: ["Brain & Circle of Willis", "Pituitary & Skull Base"],
    centres: ["Medoro Diagnostics — Main Campus", "Medoro City Hospital — Neuro Imaging Wing"],
    slots: ["09:00 AM", "10:30 AM", "12:00 PM", "03:00 PM"],
    prepInstruction: "Hospital MRI Zone III Protocol: Remove watches, hairpins, keys and metallic jewellery. Inform technologist of cardiac pacemakers, aneurysm clips or pregnancy.",
  },
  {
    id: "mri-spine",
    label: "MRI Spine",
    regions: ["Cervical Spine", "Lumbar Spine", "Dorsal / Thoracic Spine"],
    centres: ["Medoro Diagnostics — Main Campus", "Medoro City Hospital — Neuro Imaging Wing"],
    slots: ["09:30 AM", "11:00 AM", "02:30 PM", "04:00 PM"],
    prepInstruction: "Hospital MRI Zone III Protocol: Carry previous spine X-ray or ortho prescription. Remove all ferromagnetic accessories before screening.",
  },
  {
    id: "chest-xray",
    label: "Chest X-Ray",
    regions: ["Thorax — PA View", "Thorax — AP / Lateral"],
    centres: ["Medoro Diagnostics — Main Campus", "Medoro Outpatient Radiology — Block B"],
    slots: ["08:00 AM", "08:30 AM", "09:30 AM", "11:00 AM"],
    prepInstruction: "Hospital X-Ray Guideline: Remove necklaces or metal buttons above the waist. Inform radiographer if there is any possibility of pregnancy.",
  },
  {
    id: "digital-xray",
    label: "Digital X-Ray",
    regions: ["Knee / Shoulder Joint", "Cervical / Lumbar View", "Wrist / Ankle"],
    centres: ["Medoro Outpatient Radiology — Block B", "Medoro Diagnostics — Main Campus"],
    slots: ["08:30 AM", "09:00 AM", "10:30 AM", "04:30 PM"],
    prepInstruction: "Hospital X-Ray Guideline: Bring clinician prescription specifying laterality (left/right/bilateral). No fasting required.",
  },
  {
    id: "ct-scan",
    label: "CT Scan",
    regions: ["Head (NCCT)", "HRCT Thorax", "Abdomen & Pelvis"],
    centres: ["Medoro City Hospital — CT Suite 1", "Medoro Diagnostics — Main Campus"],
    slots: ["09:00 AM", "11:00 AM", "01:30 PM", "03:30 PM"],
    prepInstruction: "Hospital CT Guideline: For contrast CT only, maintain 4 hours fasting and bring a recent Serum Creatinine report per clinician order.",
  },
  {
    id: "ultrasound",
    label: "Ultrasound",
    regions: ["Abdomen & Pelvis", "KUB Screening", "Obstetric / Targeted"],
    centres: ["Medoro Outpatient Radiology — Block B", "Medoro Diagnostics — Main Campus"],
    slots: ["08:00 AM", "09:00 AM", "10:00 AM", "05:00 PM"],
    prepInstruction: "Hospital USG Guideline: Drink 3–4 glasses of water 45 minutes prior for pelvic/KUB scans; avoid urinating until completion unless instructed otherwise.",
  },
];

export const DIAGNOSTIC_AVAILABILITY: DiagnosticSlotItem[] = [
  {
    id: "diag-cbc",
    name: "Complete Blood Count (CBC)",
    department: "Pathology & Haematology",
    centre: "Medoro Diagnostics — Main Campus",
    tat: "Same day · 4 hrs",
    capacityPerSlot: 6,
    slots: [
      { time: "08:00 AM", booked: 4, capacity: 6 },
      { time: "08:30 AM", booked: 5, capacity: 6 },
      { time: "09:00 AM", booked: 2, capacity: 6 },
      { time: "09:30 AM", booked: 3, capacity: 6 },
      { time: "10:00 AM", booked: 1, capacity: 6 },
    ],
    prepNote: "Routine venous phlebotomy · Barcode sample tracking enabled.",
  },
  {
    id: "diag-mri",
    name: "MRI Brain / Spine (1.5T)",
    department: "Radiology & Imaging",
    centre: "Medoro City Hospital — Neuro Imaging Wing",
    tat: "Same day · 12 hrs",
    capacityPerSlot: 2,
    slots: [
      { time: "09:00 AM", booked: 2, capacity: 2 },
      { time: "10:30 AM", booked: 1, capacity: 2 },
      { time: "12:00 PM", booked: 0, capacity: 2 },
      { time: "03:00 PM", booked: 1, capacity: 2 },
    ],
    prepNote: "Requires metallic screening checklist before entry.",
  },
  {
    id: "diag-ct",
    name: "CT Scan & Digital X-Ray",
    department: "Radiology & CT Suite",
    centre: "Medoro Diagnostics — CT Suite 1",
    tat: "2–8 hrs",
    capacityPerSlot: 4,
    slots: [
      { time: "08:30 AM", booked: 2, capacity: 4 },
      { time: "09:30 AM", booked: 3, capacity: 4 },
      { time: "11:00 AM", booked: 1, capacity: 4 },
      { time: "01:30 PM", booked: 2, capacity: 4 },
    ],
    prepNote: "Physician prescription required for all ionising radiation studies.",
  },
];

export const REMINDER_INTERVALS = [
  { id: "24h", label: "24 hours before appointment", triggerWindow: "D-1 · 10:30 AM IST", templateName: "hms_apt_reminder_24h" },
  { id: "2h", label: "2 hours before appointment", triggerWindow: "15 Dec · 08:30 AM IST", templateName: "hms_apt_reminder_2h" },
  { id: "custom", label: "Custom hospital window (6h)", triggerWindow: "15 Dec · 04:30 AM IST", templateName: "hms_apt_reminder_custom" },
] as const;

export const AUTOMATION_FEATURES_SHOWCASE = [
  { num: "01", title: "WhatsApp Doctor Booking", desc: "Patients search specialists, inspect schedules and confirm OPD bookings without calling reception." },
  { num: "02", title: "Smart Doctor Scheduling", desc: "Respects hospital rosters, room assignments, consultation durations and atomic slot capacity." },
  { num: "03", title: "Live Queue Management", desc: "Delivers digital OPD tokens (such as A-012), active counter progress and wait-time estimates." },
  { num: "04", title: "Automated Appointment Reminders", desc: "Dispatches consent-verified 24h, 2h and custom reminders with instant confirm or reschedule actions." },
  { num: "05", title: "Diagnostic Test Booking", desc: "Handles CBC, HbA1c, Thyroid, Lipid, KFT and LFT test bookings synchronized directly with LIS." },
  { num: "06", title: "X-Ray, MRI & CT Booking", desc: "Schedules body-region radiology modalities, diagnostic centres and hospital-approved safety prep notes." },
  { num: "07", title: "Digital Report Delivery", desc: "Sends private, expiring authentication links with zero clinical details exposed inside WhatsApp chat previews." },
  { num: "08", title: "Patient Self-Service", desc: "Lets patients check booking status, download reports, confirm attendance, reschedule or cancel 24/7." },
  { num: "09", title: "Hospital Reception Automation", desc: "Absorbs repetitive telephone enquiries and walk-in registration bottlenecks at the front desk." },
  { num: "10", title: "Direct HMS Integration", desc: "Writes every booking, token and cancellation transactionally into Medoro HMS — never a disconnected bot." },
] as const;

export const ADMIN_DASHBOARD_SAMPLE = {
  appointments: {
    total: 142,
    today: 68,
    confirmed: 54,
    pending: 9,
    cancelled: 5,
    byDoctor: [
      { doctor: "Dr. Ananya Sharma", dept: "Cardiology", booked: 18, checkedIn: 14, nextSlot: "10:30 AM" },
      { doctor: "Dr. Arjun Kulkarni", dept: "General Medicine", booked: 22, checkedIn: 19, nextSlot: "11:00 AM" },
      { doctor: "Dr. Meera Iyer", dept: "Orthopaedics", booked: 14, checkedIn: 11, nextSlot: "10:30 AM" },
      { doctor: "Dr. Priya Chatterjee", dept: "Gynaecology", booked: 14, checkedIn: 10, nextSlot: "11:30 AM" },
    ],
  },
  diagnostics: {
    total: 96,
    bloodTests: 58,
    radiology: 38,
    pending: 21,
    completed: 75,
    reportsPending: 14,
    reportsDelivered: 61,
  },
  whatsapp: {
    sent: 418,
    delivered: 412,
    aptConfirmations: 68,
    remindersSent: 184,
    diagnosticConfirmations: 96,
    reportsDelivered: 61,
    failedAlerts: 3,
  },
  queue: [
    { dept: "Cardiology", doctor: "Dr. Ananya Sharma", currentToken: "A-009", waiting: 3, avgWaitMin: 25 },
    { dept: "General Medicine", doctor: "Dr. Arjun Kulkarni", currentToken: "G-014", waiting: 5, avgWaitMin: 20 },
    { dept: "Orthopaedics", doctor: "Dr. Meera Iyer", currentToken: "O-006", waiting: 2, avgWaitMin: 15 },
    { dept: "Radiology / MRI", doctor: "Neuro Wing Suite", currentToken: "R-004", waiting: 2, avgWaitMin: 18 },
  ],
} as const;

export const SAMPLE_CBC_REPORT = {
  reportId: "RPT-20261215-8842",
  bookingId: "LAB-20261215-024",
  patientName: "Rahul Sharma",
  uhid: "MED-PT-40219",
  ageGender: "32 Y / Male",
  collectedAt: "15 Dec 2026 · 09:05 AM",
  verifiedAt: "15 Dec 2026 · 01:12 PM",
  verifiedBy: "Dr. Vikram Sethi, MD (Pathology)",
  expiresIn: "14m 42s remaining",
  auditId: "AUD-84210",
  parameters: [
    { name: "Haemoglobin (Hb)", value: "14.4", unit: "g/dL", ref: "13.0 – 17.0", status: "Normal" },
    { name: "Total WBC Count", value: "7,100", unit: "/µL", ref: "4,000 – 11,000", status: "Normal" },
    { name: "Platelet Count", value: "2.48", unit: "Lakh/µL", ref: "1.50 – 4.10", status: "Normal" },
    { name: "RBC Count", value: "4.95", unit: "Million/µL", ref: "4.50 – 5.90", status: "Normal" },
    { name: "Haematocrit (PCV)", value: "43.1", unit: "%", ref: "40.0 – 50.0", status: "Normal" },
  ],
} as const;
