import type { Metadata } from "next";
import { GlobalCareEnterpriseWorkbench } from "@/components/globalcare/enterprise-workbench";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  path: "/globalcare/portal",
  title: "MEDORO GlobalCare AI | Enterprise Operating Portal",
  description:
    "Multi-tenant medical tourism operating portal for operators, verified partner hospitals, international referral agents, patients, and MEDORO Super Admin governance.",
  noindex: true,
});

type ViewKind = "patient" | "operator" | "hospital" | "agent" | "admin";

export default async function GlobalCarePortalPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const sp = await searchParams;
  const v = sp.view;
  const initialView: ViewKind =
    v === "patient" || v === "hospital" || v === "agent" || v === "admin" ? v : "operator";

  return <GlobalCareEnterpriseWorkbench key={initialView} initialView={initialView} />;
}
