import { describe, expect, it } from "vitest";
import { defaultHomeForProduct, safeAuthNext } from "./auth-next";

describe("auth next routing", () => {
  it("allows internal workspace routes only and rejects open redirects", () => {
    expect(safeAuthNext("/hms")).toBe("/hms");
    expect(safeAuthNext("/hms/command-centre?tab=ops")).toBe("/hms/command-centre?tab=ops");
    expect(safeAuthNext("/dist/orders")).toBe("/dist/orders");
    expect(safeAuthNext("/app/pos")).toBe("/app/pos");

    expect(safeAuthNext(null)).toBeNull();
    expect(safeAuthNext("")).toBeNull();
    expect(safeAuthNext("//evil.com")).toBeNull();
    expect(safeAuthNext("https://evil.com/hms")).toBeNull();
    expect(safeAuthNext("/hms@evil.com")).toBeNull();
    expect(safeAuthNext("/hmsfoo")).toBeNull();
    expect(safeAuthNext("/signin")).toBeNull();
    expect(safeAuthNext("/hms\\evil")).toBeNull();
  });

  it("maps each product to its default workspace route", () => {
    expect(defaultHomeForProduct("hospital")).toBe("/hms");
    expect(defaultHomeForProduct("distribution")).toBe("/dist");
    expect(defaultHomeForProduct("pharmacy")).toBe("/app");
    expect(defaultHomeForProduct(null)).toBe("/app");
  });
});
