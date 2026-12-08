import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OP_BASE, getOpPartner } from "@/oppartner/auth";
import { OpLogin } from "./form";

export const metadata: Metadata = { title: "Operating partner sign in", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Operating partners (organisations that manage Medoro employees under a services agreement) sign in here. */
export default async function Page() {
  if (await getOpPartner()) redirect(OP_BASE);
  return <OpLogin />;
}
