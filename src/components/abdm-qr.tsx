"use client";

import { useState } from "react";
import { decodeAbhaQr, type readAbhaQr } from "@/lib/abha-qr";
import { Button } from "./ui/button";

type Draft = ReturnType<typeof readAbhaQr>;

async function read(file: File) {
  if (!["image/jpeg", "image/png"].includes(file.type) || file.size > 5 * 1024 * 1024) throw new Error("Invalid image");
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await decodeAbhaQr(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  } finally { image.close(); }
}

export function AbdmQr({ apply }: { apply: (draft: Draft) => void }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  return <details className="mb-3 rounded-xl border border-line p-3 text-[13px]">
    <summary className="cursor-pointer font-medium">Read test ABHA QR · Optional</summary>
    <p className="my-2 text-muted">Use only an authorized sandbox image. The image stays on this device. QR details are unverified.</p>
    <input type="file" accept="image/png,image/jpeg" aria-label="Test ABHA QR image" disabled={busy}
      onChange={async event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        setBusy(true);
        setDraft(null);
        setMessage("");
        try { setDraft(await read(file)); }
        catch { setMessage("Could not read a sandbox profile. Try a clear PNG or JPEG up to 5 MB, or enter the details manually."); }
        finally { setBusy(false); }
      }} />
    <div role="status">{busy ? "Reading image…" : message}</div>
    {draft && <div className="mt-2 grid gap-2">
      <p>{draft.firstName} {draft.lastName} · ABHA ending {draft.abhaNumber.slice(-4)} {draft.dob && " · " + draft.dob}</p>
      <p>Confirm the participant agrees. This replaces the registration fields for the selected hospital.</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => { apply(draft); setDraft(null); setMessage("Review these details and check for duplicates before registering."); }}>Use with consent</Button>
        <Button size="sm" onClick={() => setDraft(null)}>Discard</Button>
      </div>
    </div>}
  </details>;
}
