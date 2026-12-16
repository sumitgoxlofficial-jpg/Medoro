import { randomUUID } from "node:crypto";
import { z } from "zod";
import { inspectExternalAdapters } from "@/domain/globalcare/adapters";
import { calculateRevenueScenario } from "@/domain/globalcare/finance";
import { checkPostgresConnectivity, getStore, writeGcAudit } from "@/domain/globalcare/store";
import { assertGcPermission } from "@/domain/globalcare/tenant-guard";
import { GC_AI_AGENTS } from "@/domain/globalcare/types";
import { jsonGc, withGcApi } from "../_lib";

export async function GET(req: Request) {
  return withGcApi(
    req,
    async (ctx) => {
      if (!ctx) return jsonGc({ error: "Sign in required" }, 401);
      assertGcPermission(ctx, "analytics:read");

      const store = getStore();
      const dbMode = await checkPostgresConnectivity();
      const adapters = inspectExternalAdapters();

      // Super Admin sees cross-tenant SaaS operational counts WITHOUT exposing raw clinical records
      const isSuper = ctx.role === "SUPER_ADMIN";
      const visibleTenants = isSuper ? store.tenants : store.tenants.filter((t) => t.id === ctx.tenantId);

      const tenantSummaries = visibleTenants.map((t) => ({
        ...t,
        hospitalCount: store.hospitals.filter((h) => h.tenantId === t.id).length,
        verifiedHospitalCount: store.hospitals.filter(
          (h) => h.tenantId === t.id && h.verificationStatus === "verified",
        ).length,
        caseCount: store.cases.filter((c) => c.tenantId === t.id).length,
        totalCollectedMinor: store.invoices
          .filter((i) => i.tenantId === t.id)
          .reduce((s, i) => s + i.paidMinor - i.refundedMinor, 0),
        aiTokensUsed: store.aiLogs
          .filter((l) => l.tenantId === t.id)
          .reduce((s, l) => s + l.tokensEstimated, 0),
      }));

      const agentStates = GC_AI_AGENTS.map((def) => ({
        ...def,
        enabled: store.aiConfigEnabled.get(`${ctx.tenantId}:${def.key}`) ?? true,
      }));

      const scenarioDefault = calculateRevenueScenario({
        monthlyQualifiedEnquiries: 120,
        conversionRatePct: 12,
        assumedAvgHospitalBillUsd: 5800,
        assumedCoordinationMarginPct: 8,
        assumedAgentSharePct: 15,
        assumedPaidAcquisitionCacUsd: 210,
        saasTenantsActive: visibleTenants.length,
        avgSaasMrrUsd: 799,
      });

      return jsonGc({
        dbMode,
        adapters,
        tenants: tenantSummaries,
        agents: agentStates,
        scenarioDefault,
        auditLogs: store.auditLogs.filter((a) => (isSuper ? true : a.tenantId === ctx.tenantId)).slice(0, 40),
      });
    },
    { requireAuth: true },
  );
}

export async function POST(req: Request) {
  return withGcApi(
    req,
    async (ctx) => {
      if (!ctx) return jsonGc({ error: "Sign in required" }, 401);
      const body = (await req.json()) as Record<string, unknown>;
      const action = String(body.action ?? "");
      const store = getStore();

      if (action === "provision_tenant") {
        assertGcPermission(ctx, "tenant:manage");
        const schema = z.object({
          name: z.string().min(3),
          slug: z.string().min(3).regex(/^[a-z0-9-]+$/),
          planTier: z.enum(["starter", "growth", "enterprise"]).default("growth"),
          operatingMode: z.enum(["medoro_direct", "saas_operator"]).default("saas_operator"),
        });
        const data = schema.parse(body);
        if (store.tenants.some((t) => t.slug === data.slug)) {
          return jsonGc({ error: "Tenant slug already provisioned" }, 400);
        }
        const newTenantId = `tenant-${data.slug}-${randomUUID().slice(0, 6)}`;
        const tenant = {
          id: newTenantId,
          slug: data.slug,
          name: data.name,
          operatingMode: data.operatingMode,
          planTier: data.planTier,
          primaryCurrency: "USD",
          active: true,
          monthlyBudgetTokens: data.planTier === "enterprise" ? 2000000 : 500000,
          createdAt: new Date().toISOString(),
        };
        store.tenants.push(tenant);
        for (const agent of GC_AI_AGENTS) {
          store.aiConfigEnabled.set(`${tenant.id}:${agent.key}`, true);
        }
        writeGcAudit(store, {
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: "SAAS_TENANT_PROVISIONED",
          entity: "GcTenant",
          entityId: tenant.id,
          detail: { slug: tenant.slug, planTier: tenant.planTier },
        });
        return jsonGc({ ok: true, tenant }, 201);
      }

      if (action === "toggle_ai_agent") {
        assertGcPermission(ctx, "ai:configure");
        const schema = z.object({
          agentKey: z.string().min(2),
          enabled: z.boolean(),
        });
        const data = schema.parse(body);
        store.aiConfigEnabled.set(`${ctx.tenantId}:${data.agentKey}`, data.enabled);
        writeGcAudit(store, {
          tenantId: ctx.tenantId,
          actorId: ctx.userId,
          actorRole: ctx.role,
          action: "AI_AGENT_TOGGLED",
          entity: "GcAiAgentConfig",
          entityId: data.agentKey,
          detail: { enabled: data.enabled },
        });
        return jsonGc({ ok: true, agentKey: data.agentKey, enabled: data.enabled });
      }

      if (action === "compute_scenario") {
        assertGcPermission(ctx, "analytics:read");
        const schema = z.object({
          monthlyQualifiedEnquiries: z.number().min(1).max(10000),
          conversionRatePct: z.number().min(0).max(100),
          assumedAvgHospitalBillUsd: z.number().min(200).max(100000),
          assumedCoordinationMarginPct: z.number().min(0).max(40),
          assumedAgentSharePct: z.number().min(0).max(60),
          assumedPaidAcquisitionCacUsd: z.number().min(0).max(5000),
          saasTenantsActive: z.number().int().min(0).max(5000),
          avgSaasMrrUsd: z.number().min(0).max(20000),
        });
        const projection = calculateRevenueScenario(schema.parse(body));
        return jsonGc({ ok: true, projection });
      }

      return jsonGc({ error: "Unsupported admin action" }, 400);
    },
    { mutate: true, requireAuth: true },
  );
}
