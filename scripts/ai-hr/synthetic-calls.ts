// Synthetic Naina call transcripts at scale, run through the REAL conversation engine.
//
// Every record is SYNTHETIC (marked `synthetic: true`): a made-up employee (name, day, hour, way of speaking) says what the
// project's 1,060 labelled scenarios say, lightly varied (fillers, politeness, a passing mood), and Naina's replies are whatever
// the engine actually produces. Because her replies come from the engine, the data matches the product, and every record is also
// a stress test: it is scored with the same checks the scenario library uses (right outcome, one question at a time, AI disclosure,
// no repeated question, language match...). These are NOT real conversations and must never be presented as such.
//
// Run: pnpm tsx scripts/ai-hr/synthetic-calls.ts --count 1000000 --out /tmp/naina-calls.jsonl [--seed 1] [--report report.json] [--sample sample.jsonl --sample-size 2000]
import { closeSync, mkdirSync, openSync, writeFileSync, writeSync } from "node:fs";
import { dirname } from "node:path";
import { EVAL_TIME, runScenario } from "../../src/staff/hrms/ai-hr/evaluate";
import { clock, detectLang } from "../../src/staff/hrms/ai-hr/nlu";
import { scenarios, type Scenario } from "../../src/staff/hrms/ai-hr/scenarios";

export const NAMES = [
  "Asha", "Ravi", "Neha", "Imran", "Priya", "Sandeep", "Meera", "Karan", "Divya", "Farhan", "Anjali", "Vikram", "Pooja", "Rohit", "Sunita", "Arjun", "Kavya", "Manoj", "Ritu", "Dev",
  "Aarti", "Abhishek", "Aditi", "Aman", "Amit", "Ananya", "Anil", "Ankit", "Anupama", "Arvind", "Bhavna", "Chetan", "Deepak", "Deepika", "Dinesh", "Ekta", "Gaurav", "Geeta", "Harish", "Heena",
  "Ishaan", "Jaya", "Jitendra", "Juhi", "Kabir", "Kajal", "Kamal", "Komal", "Kunal", "Lakshmi", "Lalit", "Madhuri", "Mahesh", "Manisha", "Mohit", "Mukesh", "Nadia", "Naveen", "Nikhil", "Nisha",
  "Om", "Pankaj", "Parul", "Prakash", "Pratik", "Preeti", "Rahul", "Rajesh", "Rakesh", "Rani", "Rashmi", "Rekha", "Rishi", "Ruchi", "Sachin", "Sakshi", "Salman", "Sanjay", "Sapna", "Seema",
  "Shalini", "Shivam", "Shruti", "Siddharth", "Simran", "Sneha", "Sonal", "Suresh", "Swati", "Tanvi", "Tarun", "Tina", "Uday", "Uma", "Varun", "Vandana", "Vijay", "Vinod", "Vivek", "Yash",
  "Zoya", "Zainab", "Harpreet", "Gurpreet", "Jasleen", "Manpreet", "Navneet", "Sukhdeep", "Balwinder", "Ramesh", "Suman", "Kiran", "Lata", "Mamta", "Nirmala", "Pallavi", "Radha", "Sarita", "Usha", "Vaishali",
];
// Light, meaning-preserving variation in how people talk. A wrapper that breaks understanding shows up in the per-wrapper pass rates below.
const HEAD = ["", "", "", "Ji, ", "Achha, ", "Umm, ", "Arre, ", "Dekhiye, ", "Actually, ", "Hmm, "];
const TAIL = ["", "", "", " ji", " sir", " mam", " bas", " yaar"];
const MOOD: Record<"hi" | "hinglish" | "en", string[]> = {
  hinglish: ["Aaj bahut stress hai, ", "Thoda thak gaya hoon, ", "Mood thoda off hai, ", "Aaj kaafi busy din hai, ", "Sach mein bura din hai, "],
  hi: ["आज बहुत स्ट्रेस है, ", "थोड़ा थक गया हूँ, ", "मूड थोड़ा ख़राब है, "],
  en: ["It's been a rough day, ", "I'm a bit tired, ", "I'm really busy today, "],
};
const dayPart = (m: number) => (m < 12 * 60 ? "morning" : m < 16 * 60 + 30 ? "afternoon" : "evening");

/** Small deterministic generator (mulberry32): the same seed always gives the same dataset. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pick = <T,>(r: () => number, a: readonly T[]): T => a[Math.floor(r() * a.length)];

export type CallRecord = {
  id: string; synthetic: true; generator: string; scenario: string; category: string; reason: string;
  persona: { name: string }; call: { date: string; time: string; part: string };
  aug: { head: string; tail: string; mood: string };
  turns: { who: "ai" | "employee"; text: string }[];
  outcome: { response: string; escalation: string }; pass: boolean; failed: string[];
};

export function makeRecord(list: Scenario[], seed: number, i: number): CallRecord {
  const r = rng(seed * 1_000_003 + i * 7919 + 17);
  const s = pick(r, list);
  const name = pick(r, NAMES);
  const base = EVAL_TIME[s.callReason];
  const nowMin = Math.max(7 * 60, Math.min(21 * 60, base + Math.round((r() - 0.5) * 180)));   // around the usual time for this kind of call, +-90 min
  const date = new Date(Date.UTC(2026, 0, 1) + Math.floor(r() * 365) * 86_400_000).toISOString().slice(0, 10);
  const head = pick(r, HEAD), tail = pick(r, TAIL), moodOn = r() < 0.18;
  let moodUsed = "";
  const turns = s.turns.map((t, k) => {
    if (!t.trim()) return t;                                              // silence stays silence
    let x = t;
    if (k > 0 && head) x = head + x.charAt(0).toLowerCase() + x.slice(1);   // never in front of the first turn: that one is the yes/no to "can we talk"
    if (k > 0 && tail && !/[?!.।]$/.test(x)) x += tail;
    if (k === 1 && moodOn) { const lang = detectLang(t); const m = pick(r, MOOD[lang === "hi" ? "hi" : lang === "en" ? "en" : "hinglish"]); moodUsed = m.trim(); x = m + x.charAt(0).toLowerCase() + x.slice(1); }
    return x;
  });
  // "+N minutes" expectations are relative to the hour of the call: make them absolute for this record's hour.
  const expect = { ...s.expect };
  for (const key of ["eta", "cb"] as const) if (expect[key]?.startsWith("+")) expect[key] = clock(nowMin + Number(expect[key].slice(1)));
  const res = runScenario({ ...s, turns, expect }, { name, nowMin, today: date });
  return {
    id: `nc-${seed}-${i}`, synthetic: true, generator: "naina-synthetic-calls/1", scenario: s.id, category: s.category, reason: s.callReason,
    persona: { name }, call: { date, time: clock(nowMin), part: dayPart(nowMin) }, aug: { head: head.trim(), tail: tail.trim(), mood: moodUsed },
    turns: res.transcript, outcome: { response: res.output?.employeeResponse ?? "", escalation: res.output?.escalationPriority ?? "" },
    pass: res.pass, failed: res.checks.filter((c) => !c.ok).map((c) => c.name),
  };
}

function main() {
  const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
  const count = Number(arg("count", "10000")), seed = Number(arg("seed", "1")), out = arg("out", "/tmp/naina-calls.jsonl");
  const report = arg("report", ""), sample = arg("sample", ""), sampleSize = Number(arg("sample-size", "2000"));
  const list = scenarios();
  mkdirSync(dirname(out), { recursive: true });
  const fd = openSync(out, "w"), sfd = sample ? (mkdirSync(dirname(sample), { recursive: true }), openSync(sample, "w")) : -1;
  const seen = new Set<string>(), openings = new Set<string>();
  const byReason: { [k: string]: { n: number; pass: number } } = {}, failedBy: { [k: string]: number } = {}, wrap: { [k: string]: { n: number; pass: number } } = {};
  const aiCount = new Map<string, number>();
  let written = 0, passed = 0, attempts = 0, dupes = 0, sampled = 0;
  const t0 = Date.now();
  for (let i = 0; written < count && attempts < count * 3; i++, attempts++) {
    const rec = makeRecord(list, seed, i);
    const key = rec.turns.map((t) => t.text).join("\n");
    if (seen.has(key)) { dupes++; continue; }
    seen.add(key);
    openings.add(rec.turns[0].text);
    for (const t of rec.turns) if (t.who === "ai") aiCount.set(t.text, (aiCount.get(t.text) ?? 0) + 1);
    const line = JSON.stringify(rec) + "\n";
    writeSync(fd, line);
    if (sfd >= 0 && sampled < sampleSize && i % Math.max(1, Math.floor(count / sampleSize)) === 0) { writeSync(sfd, line); sampled++; }
    written++; if (rec.pass) passed++;
    const b = (byReason[rec.reason] ??= { n: 0, pass: 0 }); b.n++; if (rec.pass) b.pass++;
    for (const f of rec.failed) failedBy[f] = (failedBy[f] ?? 0) + 1;
    for (const [k, v] of [["head", rec.aug.head], ["tail", rec.aug.tail], ["mood", rec.aug.mood]] as const) { const w = (wrap[`${k}:${v ? "with" : "without"}`] ??= { n: 0, pass: 0 }); w.n++; if (rec.pass) w.pass++; }
  }
  closeSync(fd); if (sfd >= 0) closeSync(sfd);
  const secs = (Date.now() - t0) / 1000;
  const stats = {
    generator: "naina-synthetic-calls/1", synthetic: true, seed, requested: count, written, attempts, duplicatesSkipped: dupes,
    distinctOpeningLines: openings.size, distinctAiLines: aiCount.size, passRate: Number(((100 * passed) / Math.max(1, written)).toFixed(2)), seconds: Number(secs.toFixed(1)),
    perSecond: Math.round(written / Math.max(0.001, secs)), byReason, failedChecks: failedBy, wrappers: wrap,
    mostRepeatedAiLines: [...aiCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([text, n]) => ({ n, text: text.slice(0, 120) })),
  };
  if (report) { mkdirSync(dirname(report), { recursive: true }); writeFileSync(report, JSON.stringify(stats, null, 2) + "\n"); }
  console.log(JSON.stringify(stats, null, 2));
}
if (process.argv[1] && /synthetic-calls\.(ts|js|mjs)$/.test(process.argv[1])) main();
