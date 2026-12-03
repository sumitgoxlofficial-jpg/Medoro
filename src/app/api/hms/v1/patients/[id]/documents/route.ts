import { getHmsCtx } from "@/domain/hms/next-context";
import { authorizeHospitalScope, logPatientAccess } from "@/domain/hms/context";
import { attachPatientDocumentRecord } from "@/domain/hms/patient/service";
import { db } from "@/server/db";
import { rejectCrossSite } from "@/server/csrf";
import { ALLOWED, MAX_BYTES, MAX_LABEL, readDocument, saveDocument, sniff } from "@/server/storage";
import { hmsApi } from "../../../_lib";

export const dynamic = "force-dynamic";

const DOC_CATEGORIES = new Set(["photo", "id_proof", "consent_form", "external_record", "referral_letter", "medical_report"]);

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getHmsCtx();
  if (!ctx) return Response.json({ error: "Authentication required." }, { status: 401 });
  const docId = new URL(req.url).searchParams.get("docId") ?? "";
  const doc = await db.patientDocument.findFirst({
    where: { id: docId, patientId: id, tenantId: ctx.tenantId, deletedAt: null },
  });
  if (!doc) return Response.json({ error: "Document not found." }, { status: 404 });

  try {
    const scope = await authorizeHospitalScope(db, ctx, {
      perm: "hms.patient.view",
      hospitalId: doc.hospitalId,
      patientId: id,
    });
    const bytes = await readDocument(doc.fileKey);
    await logPatientAccess(db, {
      tenantId: ctx.tenantId,
      hospitalId: doc.hospitalId,
      patientId: id,
      userId: ctx.userId,
      userName: ctx.userName,
      accessType: "view",
      resource: "document",
      resourceId: doc.id,
      breakGlassId: scope.breakGlassId ?? null,
      ip: ctx.ip ?? null,
    });
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": doc.mimeType,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `inline; filename="${doc.title.replace(/[^A-Za-z0-9._-]/g, "_")}"`,
      },
    });
  } catch (e) {
    const status = e instanceof Error && "status" in e && typeof (e as { status: unknown }).status === "number" ? (e as { status: number }).status : 500;
    return Response.json({ error: e instanceof Error ? e.message : "Failed to load document." }, { status });
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const blocked = rejectCrossSite(req);
  if (blocked) return blocked;
  const { id } = await params;
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "Attach a PDF, JPG, PNG, or WebP file." }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_BYTES) {
    return Response.json({ error: `File must be under ${MAX_LABEL}.` }, { status: 400 });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const mime = sniff(bytes);
  if (!mime || !(mime in ALLOWED)) {
    return Response.json({ error: "Only valid PDF, JPG, PNG, or WebP files are accepted." }, { status: 400 });
  }

  const hospitalId = String(form?.get("hospitalId") ?? "");
  const categoryRaw = String(form?.get("category") ?? "external_record");
  const category = (DOC_CATEGORIES.has(categoryRaw) ? categoryRaw : "external_record") as
    | "photo"
    | "id_proof"
    | "consent_form"
    | "external_record"
    | "referral_letter"
    | "medical_report";
  const title = String(form?.get("title") ?? file.name).trim().slice(0, 120) || file.name.slice(0, 120);

  return hmsApi(
    req,
    async (ctx) => {
      const saved = await saveDocument(ctx.tenantId, bytes, mime);
      return attachPatientDocumentRecord(ctx, {
        patientId: id,
        hospitalId,
        category,
        title,
        fileKey: saved.rel,
        mimeType: mime,
        sizeBytes: bytes.length,
      });
    },
    { mutate: true, created: true },
  );
}
