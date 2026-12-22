/**
 * Solution pages (/solutions/[niche]) for each kind of pharmacy business. Same rule as the feature pages: only what
 * the product does today. Plan limits follow src/lib/plans.ts.
 */
import type { ToolSlug } from "./tools";

export type Solution = {
  slug: string;
  name: string;
  title: string;
  description: string;
  keywords: string[];
  eyebrow: string;
  h1: string;
  intro: string;
  /** The plan that usually fits, and why. */
  plan: [name: string, why: string];
  /** The day of this business, in a few lines. */
  dayInLife: { time: string; task: string; how: string }[];
  outcomes: { h: string; p: string }[];
  features: string[];
  tools: ToolSlug[];
  faq: [q: string, a: string][];
};

export const SOLUTIONS: Solution[] = [
  {
    slug: "retail-pharmacy",
    name: "Retail pharmacy & chemist shop",
    title: "Software for Retail Pharmacy & Chemist Shops in India",
    description: "Pharmacy software for single medical stores: fast GST billing, batch and expiry control, distributor purchases, customer credit and WhatsApp bills. From ₹999/month.",
    keywords: ["retail pharmacy software", "chemist shop software", "medical shop billing software", "single store pharmacy software"],
    eyebrow: "For retail pharmacies",
    h1: "Everything a single medical store needs, nothing it doesn't.",
    intro: "Most chemist shops run on one or two counters, a godown and the owner's memory. Medoro takes the counter, the stock and the books off your mind, so you can spend the day with customers instead of registers.",
    plan: ["Starter or Professional", "Starter (₹999/month) covers billing, stock, purchases and WhatsApp bills for 2 counters. Professional adds accounts, customer credit, the invoice scanner and offline billing."],
    dayInLife: [
      { time: "9:00 am", task: "Open the shop", how: "The dashboard shows yesterday's sales, today's expiring batches and low stock." },
      { time: "11:30 am", task: "Distributor's bill arrives", how: "Import the e-bill; batches, expiry, PTR and free quantity land in stock once the total matches." },
      { time: "6:00 pm", task: "Evening rush", how: "Bill in three keys with the earliest-expiring batch picked; send bills on WhatsApp." },
      { time: "9:30 pm", task: "Close the shift", how: "Cash difference is posted, and the day's numbers are on your phone." },
    ],
    outcomes: [
      { h: "Shorter queues", p: "Brand, salt and barcode search with FEFO batches and held carts keeps the counter moving." },
      { h: "Less expiry loss", p: "A 90-day list with the rupee loss at stake, early enough to return stock to the distributor." },
      { h: "Dues under control", p: "Customer credit with limits and supplier dues with due dates, both visible on your phone." },
    ],
    features: ["gst-billing", "expiry-management", "inventory-management", "ai-invoice-scanner"],
    tools: ["pharma-margin-calculator", "free-pharmacy-invoice-generator"],
    faq: [
      ["Is Medoro too complex for a small chemist shop?", "No. The counter screen is three keys: F2 to search, Enter to add, F9 to complete. Most staff are billing on their own within the first day."],
      ["What do I need to run it?", "A PC, laptop or tablet with Chrome, or the desktop app for Windows, macOS or Linux. A USB barcode scanner and 80 mm thermal printer are optional but recommended."],
      ["How much does it cost?", "Starter is ₹999 a month for one store, and Professional is ₹2,499. Both include GST, and there's a 7-day free trial with every feature."],
    ],
  },
  {
    slug: "pharmacy-chains",
    name: "Pharmacy chains & multi-branch",
    title: "Pharmacy Chain Software: Multi-Branch Billing & Stock",
    description: "Multi-branch pharmacy software: one view of every branch, approved stock transfers, central buying, consolidated reports and owner's phone view. Up to 5 branches.",
    keywords: ["pharmacy chain software", "multi branch pharmacy software", "pharmacy chain management system", "multi store medical software"],
    eyebrow: "For pharmacy chains",
    h1: "Run every branch like you're standing in it.",
    intro: "When a pharmacy grows to three, four or five branches, the owner can't be at every counter. Medoro gives you one live view of sales, cash, stock and expiry across branches, with transfers and central buying so stock sits where it sells.",
    plan: ["Multi-branch", "Up to 5 branches, 15 counters and 25 users (₹4,499/month), with extra branches as an add-on. Includes transfers, central purchasing, consolidated reports and anomaly review."],
    dayInLife: [
      { time: "8:30 am", task: "Owner's check from home", how: "Today vs yesterday by branch, cash in each drawer, approvals waiting, all on the phone." },
      { time: "12:00 pm", task: "Weekly buying", how: "Central buying shows each branch's needs per supplier and drafts POs for every branch in one go." },
      { time: "3:00 pm", task: "Rebalance stock", how: "Move slow batches to the branch that sells them before they expire, with approval on both ends." },
      { time: "Night", task: "Report email", how: "Daily sales, GST, low stock, expiring and dues for every branch arrive in your inbox." },
    ],
    outcomes: [
      { h: "One set of numbers", p: "Branch and consolidated reports, with margins on landed cost by item, category and supplier." },
      { h: "Stock where it sells", p: "Approved transfers batch by batch, and expiry suggestions that point to the branch that will sell it in time." },
      { h: "Control without micromanaging", p: "Roles and permissions per user, discount caps, an audit trail and anomaly review for owners." },
    ],
    features: ["inventory-management", "expiry-management", "gst-billing", "ai-invoice-scanner"],
    tools: ["pharma-margin-calculator", "medicine-hsn-code-finder"],
    faq: [
      ["How many branches can Medoro handle?", "The Multi-branch plan covers up to 5 branches, 15 counters and 25 users. Extra branches can be added as an add-on."],
      ["Do branches with different GSTINs work?", "Yes. GST returns are prepared per GSTIN and month, with a GSTIN- and branch-wise roll-up, and branch transfers can carry e-way bills when e-invoicing is switched on."],
      ["Can I restrict what branch staff can see?", "Yes. Roles control what each person can do, with per-user overrides, and customer phone numbers can be masked below manager level."],
    ],
  },
  {
    slug: "hospital-pharmacy",
    name: "Hospital & clinic pharmacy",
    title: "Hospital Pharmacy Software for Clinics & Nursing Homes",
    description: "Pharmacy software for hospital and clinic pharmacies: prescriber on every bill, Schedule H1 register, B2B tax invoices, credit accounts and sales by doctor reports.",
    keywords: ["hospital pharmacy software", "clinic pharmacy software", "nursing home pharmacy billing", "in-house pharmacy software india"],
    eyebrow: "For hospital & clinic pharmacies",
    h1: "A pharmacy counter that keeps up with the OPD.",
    intro: "Pharmacies inside or next to a hospital, clinic or nursing home see long prescriptions, many prescription-only medicines and a mix of walk-in, credit and institutional sales. Medoro handles all three at one counter.",
    plan: ["Professional", "Adds customer credit and statements, accounts and offline billing on up to 5 counters (₹2,499/month). Chains of hospital pharmacies move to Multi-branch."],
    dayInLife: [
      { time: "10:00 am", task: "OPD rush", how: "Long prescriptions billed with salt and brand search; the doctor is picked from the list once per bill." },
      { time: "1:00 pm", task: "Ward and institutional supply", how: "B2B tax invoices with the buyer's GSTIN, on credit with a limit and a running statement." },
      { time: "5:00 pm", task: "Inspection-ready", how: "The Schedule H1 register for any date range, printed or as CSV." },
      { time: "Month-end", task: "Doctor-wise review", how: "Sales by doctor for any period and branch, on screen or as CSV." },
    ],
    outcomes: [
      { h: "Prescription records kept", p: "Prescriber captured on every Schedule H and H1 sale, and the H1 register built from bills." },
      { h: "Credit that's tracked", p: "Credit limits per customer or institution, ledger statements for any period and collections." },
      { h: "Short-dated stock handled", p: "Expensive, slow-moving injectables are flagged early with the loss at stake and the supplier's return window." },
    ],
    features: ["schedule-h1-compliance", "gst-billing", "expiry-management", "inventory-management"],
    tools: ["free-pharmacy-invoice-generator", "medicine-hsn-code-finder"],
    faq: [
      ["Does Medoro integrate with our hospital management system (HMS)?", "Not directly today. Medoro runs the pharmacy (billing, stock, GST and accounts) on its own. Doctors can be kept in Medoro's doctor master with registration numbers, and reports export as CSV."],
      ["Can we bill patients on credit and settle on discharge?", "Yes. Customer credit with limits keeps a running balance, and you can take payments against it and print a statement for any period."],
      ["Can we see which doctor's prescriptions we fill?", "Yes. The prescriber is linked to the doctor master, and the sales-by-doctor report shows totals for any period and branch."],
    ],
  },
  {
    slug: "hospitals",
    name: "Hospitals & nursing homes",
    title: "Hospital Management System Software (HMS) India",
    description: "End-to-end HMS software for Indian hospitals: UHID, OPD queues, IPD/ICU beds, LIS lab barcoding, RIS/PACS, OT, hospital pharmacy, TPA billing & on-prem sync.",
    keywords: ["hospital management software india", "hms software", "multi specialty hospital software", "nursing home erp india", "cloud hospital software"],
    eyebrow: "For hospitals & multi-specialty nursing homes",
    h1: "Run OPD, labs, wards, pharmacy and billing in one hospital system.",
    intro: "Medoro HMS unifies front-desk registration, Doctor Desk EHR, laboratory barcoding, radiology worklists, ICU/ward beds, PharmaFlow pharmacy queues and TPA insurance billing on cloud or your hospital's own server.",
    plan: ["Medoro HMS Cloud or On-Premise", "Multi-hospital architecture with 14 clinical and operational modules, 49 RBAC + ABAC permissions and local Docker sync."],
    dayInLife: [
      { time: "8:30 am", task: "OPD clinics open", how: "Patients pre-registered via reception or WhatsApp receive doctor queue tokens and UHID lookups." },
      { time: "11:00 am", task: "Lab & pharmacy sync", how: "Doctor Desk orders flow directly to LIS specimen labels, radiology worklists and PharmaFlow counters." },
      { time: "3:00 pm", task: "Ward & ICU rounds", how: "Nurses chart vitals and ward consumables straight onto each patient's live IPD running bill." },
      { time: "6:00 pm", task: "TPA & cash settlement", how: "Consolidated discharge summary, itemized TPA sheet and audited GST/advance reconciliation close smoothly." },
    ],
    outcomes: [
      { h: "Connected departments", p: "OPD, IPD, LIS, RIS, Blood Bank, OT and pharmacy share one patient UHID and order bus." },
      { h: "Zero revenue leakage", p: "Ward consumables, investigations and pharmacy issues post straight to the running IPD ledger." },
      { h: "Cloud or hospital LAN", p: "Run hosted cloud or self-hosted on your own hospital Docker server with PostgreSQL." },
    ],
    features: ["opd-ipd-management", "hospital-billing-tpa", "pharmaflow-queue-management", "whatsapp-appointment-automation"],
    tools: ["free-pharmacy-invoice-generator", "medicine-hsn-code-finder"],
    faq: [
      ["Does Medoro HMS support both OPD and IPD workflows?", "Yes. It covers UHID, OPD scheduling and Doctor Desk as well as IPD bed allocation, ICU charts, OT and TPA discharge billing."],
      ["Can we link our laboratory analyzers and radiology PACS?", "Yes. Medoro HMS supports HL7/ASTM analyzer integrations and RIS/PACS imaging workflows."],
      ["How are multi-hospital permissions controlled?", "49 granular permissions combine role-based access with hospital-unit ABAC scoping and immutable audit logs."],
    ],
  },
  {
    slug: "clinics",
    name: "Clinics & doctor chambers",
    title: "Clinic Management & WhatsApp Appointment Software",
    description: "Clinic software for doctors and polyclinics in India: WhatsApp appointment booking, live OPD queues, e-prescriptions, diagnostic requests & billing.",
    keywords: ["clinic management software india", "doctor clinic software", "opd clinic software", "whatsapp appointment software for doctors", "polyclinic software"],
    eyebrow: "For clinics, polyclinics & doctor practices",
    h1: "Faster OPD queues and WhatsApp booking for busy clinics.",
    intro: "Give patients an effortless way to book appointments and check queue wait times on WhatsApp while doctors write clean e-prescriptions and clinics bill consultations, diagnostics and dispensing without paper clutter.",
    plan: ["Medoro HMS + Hospital Automation", "Combines Doctor Desk e-prescriptions, OPD queue tokens and official WhatsApp Cloud API appointment reminders."],
    dayInLife: [
      { time: "Morning", task: "Automated bookings", how: "Patients pick specialist slots on WhatsApp and receive reminders automatically before clinic hours." },
      { time: "OPD Hours", task: "Clean Doctor Desk", how: "Clinicians review vitals, write structured prescriptions and send orders to diagnostics or the clinic pharmacy." },
      { time: "Afternoon", task: "Lab & pharmacy link", how: "Patients book blood tests or medicine collection slots without blocking the front desk." },
      { time: "Evening", task: "OTP report delivery", how: "Verified lab reports go out via private WhatsApp links unlocked only with OTP and UHID." },
    ],
    outcomes: [
      { h: "Fewer missed visits", p: "Automated appointment confirmations and pre-visit WhatsApp reminders cut clinic no-shows." },
      { h: "Calm reception desk", p: "Patients view live token wait times on their phones instead of calling reception repeatedly." },
      { h: "Clinic pharmacy sync", p: "Every e-prescription flows cleanly into the attached dispensary for quick FEFO billing." },
    ],
    features: ["whatsapp-appointment-automation", "opd-ipd-management", "pharmaflow-queue-management", "schedule-h1-compliance"],
    tools: ["free-pharmacy-invoice-generator", "medicine-hsn-code-finder"],
    faq: [
      ["Do clinics need an app for patients to book appointments?", "No. Booking, reminders and live token updates work through standard WhatsApp and mobile web links."],
      ["Can our clinic connect an in-house dispensary?", "Yes. Doctor prescriptions flow directly into PharmaFlow or Medoro Pharmacy with prescriber details captured."],
      ["Can multi-doctor polyclinics manage separate schedules?", "Yes. Each consultant has configurable days, consultation slots, durations and queue tokens."],
    ],
  },
  {
    slug: "diagnostic-centres",
    name: "Diagnostic labs & radiology",
    title: "Diagnostic Lab & Radiology Booking Software India",
    description: "Software for pathology labs & imaging centres: WhatsApp test booking (CBC, MRI, CT, X-Ray), barcoded LIS specimens, report sign-off & OTP delivery.",
    keywords: ["diagnostic centre software india", "pathology lab management software", "lis laboratory information system", "whatsapp lab report delivery", "radiology booking software"],
    eyebrow: "For pathology labs & diagnostic imaging centres",
    h1: "Barcode every sample, validate every report, deliver safely.",
    intro: "Manage walk-in and WhatsApp test scheduling across blood tests, X-Ray, ultrasound, CT and MRI, barcode pathology samples from collection to analyzer, and send patients OTP-protected digital report links the moment clinicians verify results.",
    plan: ["Medoro HMS Diagnostics + Automation", "Covers LIS sample barcoding, RIS imaging queues, clinical result sign-off and WhatsApp patient delivery."],
    dayInLife: [
      { time: "7:30 am", task: "Sample scheduling", how: "Patients schedule morning fasting tests on WhatsApp or walk in for barcode specimen printing." },
      { time: "10:30 am", task: "Analyzer & RIS worklist", how: "Barcoded vials move through pathology analyzers and radiology machines with technician tracking." },
      { time: "2:00 pm", task: "Pathologist sign-off", how: "Abnormal flags and critical values require clinician verification before release." },
      { time: "3:00 pm", task: "Protected link sent", how: "Patients receive a private notification link on WhatsApp and unlock their PDF after OTP verification." },
    ],
    outcomes: [
      { h: "Fewer sample mix-ups", p: "Barcode specimen labels tie every vial from phlebotomy directly to the patient's UHID." },
      { h: "Zero raw PHI in chat", p: "Report files never sit inside unencrypted WhatsApp messages — only expiring OTP links." },
      { h: "Hospital or standalone", p: "Run inside a hospital LIS/RIS workflow or serve standalone outpatient diagnostic traffic." },
    ],
    features: ["whatsapp-appointment-automation", "hospital-billing-tpa", "opd-ipd-management", "abdm-abha-integration"],
    tools: ["free-pharmacy-invoice-generator", "medicine-hsn-code-finder"],
    faq: [
      ["Which diagnostic modalities are supported?", "Pathology (blood, urine, culture tests) as well as radiology bookings (X-Ray, Ultrasound, CT Scan and MRI)."],
      ["How are lab reports protected when notified on WhatsApp?", "WhatsApp sends a secure notification link; the patient must complete OTP and UHID verification to view or download the PDF."],
      ["Does LIS support sample barcodes and instrument connections?", "Yes. Specimen barcode labels and HL7/ASTM analyzer workflows are built into the LIS module."],
    ],
  },
  {
    slug: "pharma-distributors",
    name: "Pharma distributors & stockists",
    title: "Pharma Distribution & Stockist ERP Software India",
    description: "Wholesale ERP for pharma distributors, stockists & C&F agents: credit-checked orders, multi-godown batch stock, schemes, GST invoices, dispatch & chemist portal.",
    keywords: ["pharma distribution software india", "pharma stockist software", "medicine wholesale erp", "c&f agent software", "chemist ordering portal"],
    eyebrow: "For pharmaceutical distributors, stockists & C&F agents",
    h1: "Wholesale credit, godown batches, schemes and dispatch under control.",
    intro: "Medoro Distribution is purpose-built for wholesale pharmaceutical trade: enforce chemist credit limits before confirming orders, track batches across up to 20 godowns, automate 10+2 schemes, run mobile picking & delivery and give retailers an online ordering portal.",
    plan: ["Medoro Distribution (Standard, Professional, Enterprise)", "Scales from 1 godown up to 20 godowns, multi-territory field teams, chemist ordering portal and 14 MIS reports."],
    dayInLife: [
      { time: "9:00 am", task: "Chemists order online", how: "Retailers place orders from your free chemist portal or salesman app; credit limits auto-verify." },
      { time: "11:30 am", task: "Godown pick & pack", how: "Godown pickers reserve exact batches on mobile phones with automatic 10+2 scheme rules." },
      { time: "2:00 pm", task: "GST wholesale dispatch", how: "A4 GST invoices, e-way details and delivery beats go out with proof-of-delivery capture." },
      { time: "6:00 pm", task: "Claims & collections", how: "Track cash, UPI and cheque collections alongside expiry credit-note claims to companies." },
    ],
    outcomes: [
      { h: "Stop overdue leakage", p: "Orders automatically check chemist overdue bills, credit limits and hold status before allocation." },
      { h: "Claim short expiry", p: "Track near-expiry stock across godowns and reconcile credit notes with pharma companies." },
      { h: "Self-serve chemist portal", p: "Chemists view their own rates, schemes, invoices and dues without calling the office." },
    ],
    features: ["inventory-management", "expiry-management", "gst-billing", "ai-invoice-scanner"],
    tools: ["pharma-margin-calculator", "medicine-hsn-code-finder"],
    faq: [
      ["How is Medoro Distribution different from Medoro Pharmacy?", "Medoro Distribution is a separate wholesale ERP for distributors, stockists and C&F agents covering credit control, godowns, schemes, picking/dispatch and claims."],
      ["Do chemists pay extra to use the ordering portal?", "No. The chemist ordering portal is free for your connected retail customers from the Professional plan."],
      ["How many godowns can we manage?", "Standard covers 1 godown, Professional up to 3 and Enterprise up to 20 godowns with batch transfers."],
    ],
  },
  {
    slug: "medical-tourism-facilitators",
    name: "International patient & MVT",
    title: "Medical Tourism & Global Patient OS | GlobalCare AI",
    description: "Multi-tenant medical value travel software for India: multi-currency cost estimator, verified NABH/JCI hospital matching, visa tracking & recovery follow-ups.",
    keywords: ["medical tourism software india", "international patient portal software", "medical value travel os", "treatment cost estimator india", "medoro globalcare ai"],
    eyebrow: "MEDORO GlobalCare AI · Medical Value Travel OS",
    h1: "One operating system for international patients and MVT teams.",
    intro: "Serve both direct hospital international desks and third-party medical tourism facilitators on strict tenant-isolated infrastructure: offer transparent medical + travel cost estimation before login, consent-gated AI report structuring, 21-stage coordination and recovery check-ins.",
    plan: ["MEDORO GlobalCare AI (Direct & Multi-Tenant SaaS)", "Includes public multi-currency cost estimator + PDF, verified hospital registry, partner agent portal and 14 non-clinical AI agents."],
    dayInLife: [
      { time: "Enquiry", task: "Transparent budget estimate", how: "Patients calculate medical and travel budgets in USD/INR/EUR/KES/BDT and download PDF estimates." },
      { time: "Triage", task: "Consent-gated routing", how: "Explicit DPDP consent unlocks AI report extraction (marked unverified until clinician sign-off)." },
      { time: "Quotation", task: "Verified hospital quotes", how: "Only NABH/JCI-verified hospitals submit itemized clinical plans; operators assemble proposals cleanly." },
      { time: "Arrival & Care", task: "Visa, pickup & recovery", how: "Track e-Medical visa invites, airport transfers, segregated hospital/fee ledgers and home recovery alerts." },
    ],
    outcomes: [
      { h: "Strict tenant isolation", p: "Facilitator SaaS tenants and hospital partners never cross data boundaries." },
      { h: "Verified hospital guard", p: "Unverified hospitals remain automatically blocked from automated patient matching and routing." },
      { h: "Safe AI boundaries", p: "AI structures uploaded files and translates updates without ever diagnosing or prescribing." },
    ],
    features: ["opd-ipd-management", "hospital-billing-tpa", "whatsapp-appointment-automation", "abdm-abha-integration"],
    tools: ["free-pharmacy-invoice-generator", "medicine-hsn-code-finder"],
    faq: [
      ["Does GlobalCare AI give medical diagnoses to international patients?", "No. AI only classifies uploaded documents, flags missing records and translates updates; clinical decisions stay strictly with verified hospital doctors."],
      ["Can multiple medical tourism companies run on the same platform safely?", "Yes. Multi-tenant SaaS isolation separates each operator's patients, hospitals, billing and referral partners."],
      ["Can visitors test the treatment cost estimator without creating an account?", "Yes. Anyone can estimate medical and non-medical travel expenses and export a PDF freely on /globalcare."],
    ],
  },
  {
    slug: "ayurvedic-stores",
    name: "Ayurvedic & AYUSH stores",
    title: "Ayurvedic Store Billing Software with GST & Stock",
    description: "Billing and stock software for Ayurvedic, homoeopathic and AYUSH stores: batch and expiry, correct HSN and GST, loose sale, WhatsApp bills and Hindi screens.",
    keywords: ["ayurvedic store billing software", "ayurvedic medical store software", "homeopathic pharmacy software", "ayush store software"],
    eyebrow: "For Ayurvedic & AYUSH stores",
    h1: "Billing and stock for Ayurvedic and homoeopathic stores.",
    intro: "Ayurvedic, Unani, Siddha and homoeopathic stores carry hundreds of small SKUs from many manufacturers, often alongside allopathic medicines and personal care. Medoro keeps each one's HSN, GST, batch and expiry straight.",
    plan: ["Starter", "Billing, batch stock, purchases and WhatsApp bills for 1 store and 2 counters (₹999/month). Add Professional for accounts and customer credit."],
    dayInLife: [
      { time: "Morning", task: "Receive stock", how: "Import the distributor's bill or enter it with batch, expiry and MRP for each item." },
      { time: "Afternoon", task: "Counter sales", how: "Search by product or ingredient, sell by bottle or loose by unit, and print or WhatsApp the bill." },
      { time: "Evening", task: "Reorder", how: "Low-stock list from sales, with draft purchase orders by manufacturer or distributor." },
    ],
    outcomes: [
      { h: "Right HSN and GST", p: "HSN per item (3004 90 11 for Ayurvedic, 3004 90 14 for homoeopathic) and GST worked out from MRP on every line." },
      { h: "Expiry on small SKUs", p: "Batch-wise expiry for every bottle and pack, so slow lines don't quietly go past date." },
      { h: "Repeat customers", p: "Refill reminders and offers on WhatsApp for regular customers who have opted in." },
    ],
    features: ["gst-billing", "expiry-management", "inventory-management"],
    tools: ["medicine-hsn-code-finder", "free-pharmacy-invoice-generator"],
    faq: [
      ["What GST rate applies to Ayurvedic medicines?", "Ayurvedic, Unani, Siddha and homoeopathic medicines are taxed at 5% since 22 September 2025 (12% before). Personal care items such as soap, hair oil and toothpaste moved from 18% to 5%. Use the HSN code finder for specific items."],
      ["Can I sell allopathic and Ayurvedic products in the same bill?", "Yes. Each item carries its own HSN and GST rate, and the bill shows the tax by slab."],
      ["Can my staff use it in Hindi?", "Yes. Every screen is available in English and हिंदी, switchable per person."],
    ],
  },
];

export const solutionBySlug = (slug: string) => SOLUTIONS.find((s) => s.slug === slug);
