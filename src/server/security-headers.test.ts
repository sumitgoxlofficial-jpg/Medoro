import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "./security-headers";

describe("security headers", () => {
  it("builds a nonce-based CSP that refuses framing", () => {
    const csp = contentSecurityPolicy({ nonce: "abc", https: false, path: "/app" });
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  it("lets our own pages frame document previews only", () => {
    expect(contentSecurityPolicy({ nonce: "n", https: false, path: "/api/documents/x" })).toContain("frame-ancestors 'self'");
    expect(securityHeaders({ nonce: "n", https: false, path: "/api/documents/x" })["X-Frame-Options"]).toBe("SAMEORIGIN");
  });

  it("adds HSTS only over HTTPS", () => {
    expect(securityHeaders({ nonce: "n", https: false, path: "/" })["Strict-Transport-Security"]).toBeUndefined();
    const h = securityHeaders({ nonce: "n", https: true, path: "/" });
    expect(h["Strict-Transport-Security"]).toMatch(/max-age=\d+/);
    expect(h["Content-Security-Policy"]).toContain("upgrade-insecure-requests");
    expect(h).toMatchObject({ "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin", "X-Frame-Options": "DENY" });
  });

  it("allows Razorpay Checkout inside the signed-in app only", () => {
    const app = securityHeaders({ nonce: "n", https: true, path: "/app/plan" });
    expect(app["Content-Security-Policy"]).toContain("frame-src 'self' https://checkout.razorpay.com https://api.razorpay.com");
    expect(app["Cross-Origin-Opener-Policy"]).toBe("same-origin-allow-popups");
    const site = securityHeaders({ nonce: "n", https: true, path: "/signin" });
    expect(site["Content-Security-Policy"]).not.toContain("razorpay");
    expect(site["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(contentSecurityPolicy({ nonce: "n", https: false, path: "/application" })).not.toContain("razorpay");
  });

  it("lets only the DriveDB worker run WebAssembly and reach Google Drive", () => {
    const w = contentSecurityPolicy({ nonce: "n", https: true, path: "/drivedb/bench-worker.mjs" });
    expect(w).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(w).toContain("connect-src 'self' https://www.googleapis.com");
    for (const path of ["/app", "/app/lab", "/"]) {
      const p = contentSecurityPolicy({ nonce: "n", https: true, path });
      expect(p).not.toContain("wasm-unsafe-eval");
      expect(p).not.toContain("googleapis");
    }
  });

  it("sandboxes the product tour and lets only our own pages frame it", () => {
    const h = securityHeaders({ nonce: "n", https: true, path: "/tour/index.html" });
    const csp = h["Content-Security-Policy"];
    expect(csp).toContain("sandbox allow-scripts allow-downloads");
    expect(csp).not.toContain("allow-same-origin");
    expect(csp).toContain("script-src 'self' 'unsafe-eval'");
    expect(csp).toContain("frame-ancestors 'self'");
    expect(h["X-Frame-Options"]).toBe("SAMEORIGIN");
    for (const path of ["/", "/app", "/tourism", "/signin"]) {
      const o = securityHeaders({ nonce: "n", https: true, path });
      expect(o["Content-Security-Policy"]).not.toContain("unsafe-eval");
      expect(o["Access-Control-Allow-Origin"]).toBeUndefined();
    }
  });
});

describe("Live voice call", () => {
  it("lets HRMS pages open the WebSocket to the configured AI host, and nothing else", async () => {
    const { securityHeaders, liveVoiceOrigin } = await import("./security-headers");
    const old = process.env.AI_HR_PUBLIC_WS_URL;
    try {
      process.env.AI_HR_PUBLIC_WS_URL = "wss://sumit.example.ts.net:8443/realtime";
      expect(liveVoiceOrigin()).toBe("wss://sumit.example.ts.net:8443");
      const hr = securityHeaders({ nonce: "n", https: true, path: "/staff/hrms/chat", dev: false })["Content-Security-Policy"];
      expect(hr).toMatch(/connect-src[^;]*wss:\/\/sumit\.example\.ts\.net:8443/);
      const app = securityHeaders({ nonce: "n", https: true, path: "/app/billing", dev: false })["Content-Security-Policy"];
      expect(app).not.toContain("ts.net");
      process.env.AI_HR_PUBLIC_WS_URL = "https://not-a-websocket.example.com";
      expect(liveVoiceOrigin()).toBe("");
      process.env.AI_HR_PUBLIC_WS_URL = "";
      expect(securityHeaders({ nonce: "n", https: true, path: "/staff/hrms/chat", dev: false })["Content-Security-Policy"]).not.toContain("wss:");
    } finally {
      if (old === undefined) delete process.env.AI_HR_PUBLIC_WS_URL; else process.env.AI_HR_PUBLIC_WS_URL = old;
    }
  });
});

describe("AI HR Assistant voice", () => {
  it("allows the microphone and in-browser speech models only on HRMS pages", async () => {
    const { securityHeaders } = await import("./security-headers");
    const hr = securityHeaders({ nonce: "n", https: true, path: "/staff/hrms/aicall", dev: false });
    expect(hr["Permissions-Policy"]).toContain("microphone=(self)");
    expect(hr["Content-Security-Policy"]).toMatch(/connect-src[^;]*https:\/\/huggingface\.co/);
    expect(hr["Content-Security-Policy"]).toMatch(/script-src[^;]*'wasm-unsafe-eval'/);
    const login = securityHeaders({ nonce: "n", https: true, path: "/staff/employee", dev: false });
    expect(login["Permissions-Policy"]).toContain("microphone=(self)");
    const app = securityHeaders({ nonce: "n", https: true, path: "/app/billing", dev: false });
    expect(app["Permissions-Policy"]).toContain("microphone=()");
    expect(app["Content-Security-Policy"]).not.toContain("huggingface");
  });
});
