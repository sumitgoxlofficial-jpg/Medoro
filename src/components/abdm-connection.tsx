"use client";

import { useState } from "react";
import { Button } from "./ui/button";

export function AbdmConnection({ facilityId }: { facilityId: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function check() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/abdm/connection", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ facilityId }), cache: "no-store",
      });
      const data = await response.json();
      if (response.ok && data.result === "connected") setMessage("Gateway login and ABHA encryption certificate verified.");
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
    <Button size="sm" disabled={busy} onClick={check}>{busy ? "Checking…" : "Test sandbox connection"}</Button>
    <span role="status">{message}</span>
  </div>;
}
