import { BookView } from "./view";
export const dynamic = "force-dynamic";
export default async function BookPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <BookView token={token} />;
}
