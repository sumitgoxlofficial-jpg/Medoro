import { describe, expect, it } from "vitest";
import { demoScript } from "./pharmaflow-whatsapp-demo";
import { DEFAULT_TEMPLATES } from "@/domain/pharmaflow/templates";

describe("PharmaFlow WhatsApp demo", () => {
  it("stops at the booking choice until the visitor picks", () => {
    const s = demoScript(null);
    expect(s.map((x) => x.kind)).toEqual(["pill", "in", "sheet"]);
  });
  it.each(["now", "later", "tomorrow"] as const)("%s branch ends with dispensing and renders only real templates", (choice) => {
    const s = demoScript(choice);
    const ins = s.filter((x): x is Extract<typeof x, { kind: "in" }> => x.kind === "in");
    expect(ins.map((x) => x.event)).toEqual([
      "prescription_received", "booking_confirmed", ...(choice === "now" ? [] : ["booking_reminder"]), "preparation_started", "order_ready", "payment_received", "counter_assigned", "collection_confirmed",
    ]);
    for (const m of ins) {
      for (const lang of ["en", "hi"] as const) {
        const head = DEFAULT_TEMPLATES[lang][m.event].split("{")[0];
        expect(m.text[lang].startsWith(head.replace("{hospital}", "City General Hospital"))).toBe(true);
        expect(m.text[lang]).not.toMatch(/\{\w+\}/);
      }
    }
    expect(s.filter((x) => x.kind === "sheet").length).toBe(2);
    expect(s[s.length - 1].kind).toBe("out");
  });
});
