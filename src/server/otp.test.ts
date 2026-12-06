import { describe, expect, it } from "vitest";
import { hashCode, newCode, sameHash } from "./otp";

describe("Email OTP code helpers", () => {
  it("generates zero-padded 6-digit numeric codes", () => {
    for (let i = 0; i < 20; i++) {
      expect(newCode()).toMatch(/^\d{6}$/);
    }
  });

  it("hashes OTP codes scoped to target and compares in constant time", () => {
    const h1 = hashCode("email:owner@hospital.in", "123456");
    const h2 = hashCode("email:other@hospital.in", "123456");
    const h3 = hashCode("email:owner@hospital.in", "654321");
    expect(h1).not.toBe("123456");
    expect(h1).not.toBe(h2);
    expect(h1).not.toBe(h3);
    expect(sameHash(h1, hashCode("email:owner@hospital.in", "123456"))).toBe(true);
    expect(sameHash(h1, h3)).toBe(false);
  });
});
