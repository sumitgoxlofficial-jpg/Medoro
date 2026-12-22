import { redirect } from "next/navigation";
import { isSetupDone } from "@/domain/identity/service";
import { readSession } from "@/server/auth";
import { googleLoginConfigured, readPendingLink } from "@/server/google-oidc";
import { recoveryChannels } from "@/domain/identity/recovery";
import { defaultHomeForUser, safeAuthNext } from "@/lib/auth-next";
import { db } from "@/server/db";
import { signupOpen } from "@/server/setup-gate";
import { getT } from "@/server/lang";
import { SignIn } from "./sign-in";

export async function generateMetadata() { return { title: (await getT())("Sign in"), robots: { index: false, follow: false } }; }
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ view?: string; restored?: string; google?: string; next?: string }> }) {
  if (!(await isSetupDone())) redirect(signupOpen() ? "/signup" : "/setup");
  const { view, restored, google, next: rawNext } = await searchParams;
  const safeNext = safeAuthNext(rawNext);
  const existing = await readSession();
  if (existing) {
    if (safeNext) redirect(safeNext);
    const tenant = await db.tenant.findUnique({ where: { id: existing.user.tenantId }, select: { product: true } });
    redirect(defaultHomeForUser(tenant?.product, existing.user.role?.name));
  }
  const link = google === "link" ? await readPendingLink() : null;
  const t = await getT();
  return (
    <>
      {restored ? <div role="status" className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-ok text-white rounded-lg px-4 py-2.5 text-[14px] font-medium shadow-pop max-w-[90vw]">{t("Backup restored. Everyone has been signed out; sign in again.")}</div> : null}
      <SignIn
        google={googleLoginConfigured()}
        recovery={recoveryChannels()}
        notice={google ?? null}
        linkEmail={link?.email ?? null}
        nextPath={safeNext}
        initialView={view === "employee" ? "employee" : view === "join" ? "join" : "signin"}
      />
    </>
  );
}
