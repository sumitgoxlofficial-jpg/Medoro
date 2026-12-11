import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { heroVideoSources } from "./hero-video";

describe("HeroVideo source resolution and static assets", () => {
  it("resolves /site sources locally when no video CDN host is set", () => {
    expect(heroVideoSources("hero-loop", true, "")).toEqual([
      { src: "/site/hero-loop.mp4", type: "video/mp4" },
      { src: "/site/hero-loop.webm", type: "video/webm" },
    ]);
    expect(heroVideoSources("hospital-hero-loop", false, "")).toEqual([
      { src: "/site/hospital-hero-loop.mp4", type: "video/mp4" },
    ]);
  });

  it("prepends remote host sources and keeps /site fallback when video host is set", () => {
    expect(heroVideoSources("hospital-hero-loop", false, "https://cdn.example.com/")).toEqual([
      { src: "https://cdn.example.com/site/hospital-hero-loop.mp4", type: "video/mp4" },
      { src: "/site/hospital-hero-loop.mp4", type: "video/mp4" },
    ]);
  });

  it("includes both hospital hero video and WebP poster under public/site", () => {
    const mp4 = path.resolve(process.cwd(), "public/site/hospital-hero-loop.mp4");
    const webp = path.resolve(process.cwd(), "public/site/hospital-hero-poster.webp");
    expect(existsSync(mp4)).toBe(true);
    expect(existsSync(webp)).toBe(true);
    expect(statSync(mp4).size).toBeGreaterThan(100_000);
    expect(statSync(webp).size).toBeGreaterThan(10_000);
  });
});
