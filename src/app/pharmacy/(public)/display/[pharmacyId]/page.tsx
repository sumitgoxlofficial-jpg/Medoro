import { DisplayBoard } from "./board";
export const dynamic = "force-dynamic";
export default async function DisplayPage({ params, searchParams }: { params: Promise<{ pharmacyId: string }>; searchParams: Promise<{ key?: string }> }) {
  const { pharmacyId } = await params;
  const { key } = await searchParams;
  return <DisplayBoard pharmacyId={pharmacyId} displayKey={key ?? null} />;
}
