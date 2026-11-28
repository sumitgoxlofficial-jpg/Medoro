import { describe, expect, it } from "vitest";
import { converse, type Ctx } from "./engine";
import { buildOutput } from "./output";
import { kbFrom, productIndex } from "./knowledge";

// Naina asks why someone is late, calls people who are offline in the HRMS, and takes work updates.
const ctx = (over: Partial<Ctx> = {}): Ctx => ({ name: "Ravi", nowMin: 620, shiftStart: "10:00", shiftEnd: "19:00", kb: kbFrom(productIndex()), ...over });
const out = (r: ReturnType<typeof converse>, reason: Parameters<typeof converse>[0]) => buildOutput(r.state, { organisationId: "medoro", employeeId: "e1", reason, transcript: r.turns, status: "completed" });

describe("late: Naina asks why", () => {
  it("asks the reason once after the arrival time, and records it", () => {
    const r = converse("late", ctx(), ["haan", "aa raha hoon, 11 baje tak", "bus chhoot gayi thi"]);
    expect(r.turns[4].text).toMatch(/wajah/);
    expect(r.state).toMatchObject({ ended: true, endReason: "resolved", slots: { status: "coming", eta: "11:00" } });
    expect(r.state.slots.reason).toBeTruthy();
    expect(r.state.asked.filter((q) => q === "ask_late_reason")).toHaveLength(1);
  });
  it("keeps the employee's own words when the reason has no category", () => {
    const r = converse("late", ctx(), ["yes", "I'll be there by 11", "the lift in my building got stuck"]);
    expect(r.state.ended).toBe(true);
    const o = out(r, "late");
    expect(o.employeeResponse).toBe("coming");
    expect(o.conversationSummary).toMatch(/lift in my building|reason:/);
  });
  it("doesn't ask again when the reason came with the answer", () => {
    const r = converse("late", ctx(), ["traffic mein phansa hoon, 11 baje tak aa jaunga"]);
    expect(r.state).toMatchObject({ ended: true, slots: { reason: "traffic", eta: "11:00" } });
    expect(r.state.asked).not.toContain("ask_late_reason");
  });
  it("'I was busy' answering why is the reason, not a callback request", () => {
    const r = converse("late", ctx(), ["haan", "11 baje tak", "ghar pe kuch kaam tha, busy tha"]);
    expect(r.state.flags.callback).toBe(false);
    expect(r.state.ended).toBe(true);
  });
});

describe("work update and offline calls", () => {
  it("records the update, asks about blockers, and ends when there are none", () => {
    const r = converse("work_update", ctx({ nowMin: 960 }), ["haan boliye", "aaj 3 invoices banaye aur abhi stock report bana raha hoon", "nahi sab theek hai"]);
    expect(r.state).toMatchObject({ ended: true, endReason: "resolved" });
    expect(r.state.slots.update).toMatch(/stock report/);
    expect(r.state.slots.blocker).toBeUndefined();
    const o = out(r, "work_update");
    expect(o.employeeResponse).toBe("work_update");
    expect(o.recommended.map((x) => x.kind)).toEqual(["work_update"]);
    expect(o.escalationPriority).toBe("none");
  });
  it("a blocker becomes a follow-up for the manager and HR", () => {
    const o = out(converse("work_update", ctx(), ["yes", "I finished payroll and now I'm on vendor calls", "the printer is not working"]), "work_update");
    expect(o.recommended.find((x) => x.kind === "work_blocker")?.detail).toMatch(/printer/);
    expect(o.inferred.blocker).toMatch(/printer/);
  });
  it("an update given straight away skips the permission question; Hindi works", () => {
    const r = converse("work_update", ctx(), ["आज मैंने रिपोर्ट पूरी की और अभी मीटिंग में हूँ", "कोई दिक्कत नहीं"]);
    expect(r.state.flags.callback).toBe(false);
    expect(r.state.slots.update).toMatch(/रिपोर्ट/);
    expect(r.turns.at(-1)!.text).toMatch(/[ऀ-ॿ]/);
  });
  it("busy now means call back later", () => {
    const r = converse("work_update", ctx(), ["abhi busy hoon, 4 baje call karna"]);
    expect(r.state).toMatchObject({ endReason: "callback", slots: { callback: "16:00" } });
  });
  it("offline: the explanation is the update; a network problem is passed on as a blocker", () => {
    const a = converse("offline", ctx({ nowMin: 840 }), ["haan", "client visit par tha, abhi wapas aa raha hoon", "nahi"]);
    expect(a.turns[0].text).toMatch(/online nahi/);
    expect(a.state.slots.update).toMatch(/client visit/);
    const b = converse("offline", ctx({ nowMin: 840 }), ["internet chala gaya tha"]);
    expect(b.state.slots.blocker).toMatch(/internet/);
    expect(out(b, "offline").recommended.map((x) => x.kind)).toContain("work_blocker");
  });
  it("stop and human requests still win", () => {
    expect(converse("work_update", ctx(), ["mujhe AI calls mat karo"]).state.flags.stop).toBe(true);
    expect(converse("offline", ctx(), ["mujhe HR se baat karni hai"]).state.endReason).toBe("human_requested");
  });
});
