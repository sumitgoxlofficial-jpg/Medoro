import { receiveWallet } from "@/server/abdm/wallet";

export function POST(request: Request) {
  return receiveWallet(request, "discover");
}
