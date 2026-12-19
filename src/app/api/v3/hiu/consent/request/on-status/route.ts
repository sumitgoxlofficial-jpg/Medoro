import { receiveHiu } from "@/server/abdm/hiu";
export function POST(request: Request) {
  return receiveHiu(request, "status");
}
