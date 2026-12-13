import { TrackView } from "./view";
export const dynamic = "force-dynamic";
export default async function TrackPage({ params }: { params: Promise<{ secureId: string }> }) {
  const { secureId } = await params;
  return <TrackView token={secureId} />;
}
