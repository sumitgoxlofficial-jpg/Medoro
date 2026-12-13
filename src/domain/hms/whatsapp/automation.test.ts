import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  normalizePhone10,
  parseHmsWhatsAppWebhookPayload,
  routeHmsPatientCommand,
  verifyHmsWebhookSignature,
} from "./automation";

describe("HMS WhatsApp automation helpers", () => {
  it("verifies Meta X-Hub-Signature-256 strictly and fails closed", () => {
    const secret = "test-hospital-app-secret-1234";
    const body = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
    const sig = "sha256=" + createHmac("sha256", secret).update(body).digest("hex");

    expect(verifyHmsWebhookSignature(body, sig, secret)).toBe(true);
    expect(verifyHmsWebhookSignature(body, sig, "wrong-secret")).toBe(false);
    expect(verifyHmsWebhookSignature(body, null, secret)).toBe(false);
    expect(verifyHmsWebhookSignature(body, "sha256=deadbeef", secret)).toBe(false);
    expect(verifyHmsWebhookSignature(body, sig, "")).toBe(false);
  });

  it("normalizes Indian 10-digit mobile numbers cleanly", () => {
    expect(normalizePhone10("+91 98765 43210")).toBe("9876543210");
    expect(normalizePhone10("917320001062")).toBe("7320001062");
  });

  it("parses inbound text messages, interactive replies and delivery statuses from Meta webhooks", () => {
    const payload = {
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: "1234567890" },
                messages: [
                  { id: "wamid.1", from: "919876543210", text: { body: "Hi" } },
                  {
                    id: "wamid.2",
                    from: "919876543210",
                    interactive: { button_reply: { id: "confirm_visit", title: "Confirm Attendance" } },
                  },
                ],
                statuses: [{ id: "wamid.out.1", status: "delivered" }],
              },
            },
          ],
        },
      ],
    };

    const parsed = parseHmsWhatsAppWebhookPayload(payload);
    expect(parsed.inbound).toHaveLength(2);
    expect(parsed.inbound[0]).toMatchObject({ phoneNumberId: "1234567890", from: "919876543210", text: "Hi" });
    expect(parsed.inbound[1]).toMatchObject({ buttonId: "confirm_visit", text: "Confirm Attendance" });
    expect(parsed.statuses).toEqual([{ phoneNumberId: "1234567890", messageId: "wamid.out.1", status: "delivered" }]);
  });

  it("routes patient commands across booking, queue, diagnostics, reminders, reports and STOP opt-outs", () => {
    expect(routeHmsPatientCommand("STOP")).toEqual({ intent: "opt_out" });
    expect(routeHmsPatientCommand("start")).toEqual({ intent: "opt_in" });
    expect(routeHmsPatientCommand("Check MED-20261215-001")).toEqual({
      intent: "queue_lookup",
      bookingRef: "MED-20261215-001",
    });
    expect(routeHmsPatientCommand("Book doctor appointment")).toEqual({ intent: "book_doctor" });
    expect(routeHmsPatientCommand("Need CBC blood test")).toEqual({ intent: "book_lab" });
    expect(routeHmsPatientCommand("Schedule MRI Brain")).toEqual({ intent: "book_imaging" });
    expect(routeHmsPatientCommand("Download my report")).toEqual({ intent: "report_access" });
    expect(routeHmsPatientCommand("Confirm Attendance", "confirm_visit")).toEqual({ intent: "confirm_visit" });
    expect(routeHmsPatientCommand("Hello")).toEqual({ intent: "menu" });
  });
});
