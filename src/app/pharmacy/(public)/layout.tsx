import { ToastProvider } from "@/components/ui/toast";

export const metadata = { title: "Pharmacy · MEDORO PharmaFlow", robots: { index: false, follow: false } };

/** Lightweight shell for patient pages (booking, tracking) and the waiting-area display. No session, no PII in the chrome. */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return <ToastProvider><div className="min-h-dvh bg-page">{children}</div></ToastProvider>;
}
