import type { Metadata } from "next";
import { ApplyForm } from "./form";

export const metadata: Metadata = { title: "Apply to become a Medoro operating partner", description: "Organisations that can recruit, train and manage a sales team apply here. Medoro reviews every application and contacts you.", alternates: { canonical: "/operating-partner/apply" } };

/** Public: an organisation applies to become an operating partner. */
export default function Page() {
  return <ApplyForm />;
}
