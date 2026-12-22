import { receiveContextUpdate } from "@/server/abdm/context-update";

export function POST(request: Request) {
  return receiveContextUpdate(request);
}
