"use client";

import { useState } from "react";
import { Button } from "./ui/button";

export function AbdmConnection({ facilityId, retryOnly = false }: { facilityId: string; retryOnly?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function check(action: "check" | "inspect" | "activate" | "retry-scan") {
    if (action === "activate" && !window.confirm("Register this sandbox as the callback destination for this dedicated HIP bridge? All callbacks will go here. Verify the enabled test workflows before continuing.")) return;
    if (action === "retry-scan" && !window.confirm("Resend the oldest pending sandbox token for this facility?")) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/abdm/connection", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ facilityId, action, confirmed: action === "activate" || action === "retry-scan" ? true : undefined }), cache: "no-store",
      });
      const data = await response.json();
      const messages = new Map([
        ["delivered", "Gateway accepted the token reply. Refresh the counter list to see the updated status."],
        ["idle", "No unexpired token replies are waiting for retry."],
        ["mismatch", "The test profile changed. Restore the original profile or scan again after expiry."],
        ["registered", "ABDM confirms this sandbox URL. A signed link-token callback is still required for end-to-end verification."],
        ["empty", "ABDM confirmed the active HIP and bridge. Configure callback authentication in Render before registering the URL."],
        ["conflict", "Existing URL or shared bridge detected. No changes made."],
        ["ineligible", "Check that the facility is active and linked as a HIP to this bridge in the sandbox registry."],
        ["unconfigured", "Check the gateway signing settings, receiver and HIP mapping in Render."],
        ["unconfirmed", "Update accepted. Check bridge again before retrying."],
        ["blocked", "ABDM's firewall refused this server before checking the credentials. Check that the server is hosted in India."],
      ]);
      if (retryOnly && data.result === "unconfigured") setMessage("Check the scan profile, counter and facility mapping.");
      else if (retryOnly && data.result === "failed") setMessage("Delivery unconfirmed. Refresh the counter list before retrying.");
      else if (messages.has(data.result)) setMessage(messages.get(data.result)!);
      else if (response.ok && data.result === "connected") setMessage("Gateway login and ABHA encryption certificate verified.");
      else if (response.status === 429) setMessage("Check limit reached. Retry in five minutes.");
      else if (response.status === 403) setMessage("Administrator access required.");
      else setMessage("Connection unconfirmed. Check the sandbox credentials and facility settings.");
    } catch {
      setMessage("Connection unconfirmed. Check your internet connection and retry.");
    } finally {
      setBusy(false);
    }
  }
  return <div className="flex flex-wrap items-center gap-2">
    {!retryOnly && <><Button size="sm" disabled={busy} type="button" onClick={() => check("check")}>{busy ? "Checking…" : "Test sandbox connection"}</Button>
    <Button type="button" size="sm" disabled={busy} onClick={() => check("inspect")}>Check facility and bridge</Button>
    <Button type="button" size="sm" disabled={busy} onClick={() => check("activate")}>Register callback</Button></>}
    {retryOnly && <Button type="button" size="sm" disabled={busy} onClick={() => check("retry-scan")}>{busy ? "Retrying…" : "Retry pending scan"}</Button>}
    <span role="status">{message}</span>
  </div>;
}
