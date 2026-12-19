import { after } from "next/server";
import { receiveScan } from "@/server/abdm/share";

export function POST(request: Request) {
  return receiveScan(request, after);
}
