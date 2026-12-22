import { receiveHipNotice } from "@/server/abdm/hip-notice";

export function POST(request: Request) {
  return receiveHipNotice(request);
}
