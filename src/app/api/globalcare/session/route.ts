import { cookies } from "next/headers";
import { z } from "zod";
import {
  GC_SESSION_COOKIE,
  readGcCookieSession,
  signGcSession,
  type GcSessionContext,
} from "@/domain/globalcare/tenant-guard";
import { checkPostgresConnectivity, getStore, writeGcAudit } from "@/domain/globalcare/store";
import { jsonGc, withGcApi } from "../_lib";

const PRESET_PERSONAS: Record<string, GcSessionContext> = {
  medoro_operator: {
    userId: "usr-medoro-ops",
    tenantId: "tenant-medoro-direct",
    tenantSlug: "medoro-direct",
    role: "OPS_MANAGER",
    name: "Ananya Verma (MEDORO Direct)",
    email: "ops@globalcare.medoro.in",
  },
  medoro_hospital: {
    userId: "usr-hosp-del01",
    tenantId: "tenant-medoro-direct",
    tenantSlug: "medoro-direct",
    role: "CLINICAL_REVIEWER",
    name: "Dr. R. Subramanian (Indraprastha Heart)",
    email: "intl.desk@indraprastha.example.org",
    hospitalId: "hosp-indraprastha-heart",
  },
  medoro_agent: {
    userId: "usr-agent-bd01",
    tenantId: "tenant-medoro-direct",
    tenantSlug: "medoro-direct",
    role: "AGENT_PARTNER",
    name: "Nadia Chowdhury (Dhaka Partner)",
    email: "nadia@bengalcare.example.org",
    agentId: "agent-dhaka-medconnect",
  },
  medoro_patient: {
    userId: "usr-pat-dhaka01",
    tenantId: "tenant-medoro-direct",
    tenantSlug: "medoro-direct",
    role: "PATIENT",
    name: "Tariq Mahmud Rahman",
    email: "tariq.rahman@example.org",
    patientId: "pat-dhaka-01",
  },
  medoro_super_admin: {
    userId: "usr-super-admin",
    tenantId: "tenant-medoro-direct",
    tenantSlug: "medoro-direct",
    role: "SUPER_ADMIN",
    name: "MEDORO Platform Control",
    email: "platform@medoro.in",
  },
  novamed_operator: {
    userId: "usr-novamed-ops",
    tenantId: "tenant-novamed-saas",
    tenantSlug: "novamed-saas",
    role: "ORG_ADMIN",
    name: "Sara K. (NovaMed SaaS Tenant)",
    email: "ops@novamed.example.org",
  },
};

const SessionPostSchema = z.object({
  personaKey: z.string().min(2),
});

export async function GET(req: Request) {
  return withGcApi(req, async (ctx) => {
    const dbMode = await checkPostgresConnectivity();
    return jsonGc({
      authenticated: Boolean(ctx),
      session: ctx,
      dbMode,
      availableDemoPersonas:
        process.env.NODE_ENV !== "production" || dbMode === "sandbox_memory"
          ? Object.entries(PRESET_PERSONAS).map(([key, p]) => ({
              key,
              name: p.name,
              role: p.role,
              tenantSlug: p.tenantSlug,
            }))
          : [],
    });
  });
}

export async function POST(req: Request) {
  return withGcApi(
    req,
    async () => {
      const body = SessionPostSchema.parse(await req.json());
      const persona = PRESET_PERSONAS[body.personaKey];
      if (!persona) {
        return jsonGc({ error: "Invalid portal role selection" }, 400);
      }
      const token = signGcSession(persona);
      const cookieStore = await cookies();
      cookieStore.set(GC_SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 43200,
      });

      const store = getStore();
      writeGcAudit(store, {
        tenantId: persona.tenantId,
        actorId: persona.userId,
        actorRole: persona.role,
        action: "GLOBALCARE_SESSION_STARTED",
        entity: "GcSession",
        detail: { tenantSlug: persona.tenantSlug },
      });

      return jsonGc({ ok: true, session: persona });
    },
    { mutate: true },
  );
}

export async function DELETE(req: Request) {
  return withGcApi(
    req,
    async () => {
      const cur = await readGcCookieSession();
      const cookieStore = await cookies();
      cookieStore.delete(GC_SESSION_COOKIE);
      return jsonGc({ ok: true, signedOutUser: cur?.userId ?? null });
    },
    { mutate: true },
  );
}
