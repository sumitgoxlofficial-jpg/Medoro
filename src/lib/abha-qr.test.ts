import QRCode from "qrcode";
import { expect, it } from "vitest";
import { decodeAbhaQr, readAbhaQr } from "./abha-qr";

const data = { hidn: "12-3456-7890-1234", hid: "test@sbx", name: "Test Patient", gender: "F", dob: "14-03-2000", mobile: "9876543210" };
it("decodes a synthetic QR locally and discards ownership, consent and verification claims", async () => {
  const qr = QRCode.create(JSON.stringify({ ...data, tenantId: "foreign", verified: true, consent: true, aadhaar: "ignored" }));
  const width = (qr.modules.size + 8) * 4;
  const pixels = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let y = 16; y < width - 16; y++) for (let x = 16; x < width - 16; x++) {
    const start = (y * width + x) * 4;
    if (qr.modules.get(Math.floor(y / 4) - 4, Math.floor(x / 4) - 4)) pixels.fill(0, start, start + 3);
  }
  expect(await decodeAbhaQr(pixels, width, width)).toEqual({
    firstName: "Test", lastName: "Patient", dob: "2000-03-14", gender: "female", phone: data.mobile,
    abhaNumber: "12345678901234", abhaAddress: data.hid,
  });
});

it("rejects unrelated codes, conflicting identifiers, real address suffixes and invalid dates", () => {
  for (const payload of [{ uhid: "local" }, { ...data, hid: "real@abdm" }, { ...data, dob: "31/02/2024" },
    { ...data, name: "<script>" }, { ...data, ABHANumber: "22345678901234" }, { ...data, hidn: "123456789012" }]) {
    expect(() => readAbhaQr(JSON.stringify(payload))).toThrow();
  }
});
