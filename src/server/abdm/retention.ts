import "server-only";
import { clearHiu } from "./hiu";
import { db } from "@/server/db";

// Keep the verified identity and its validity separate from the HIP link token.
export function clearExpiredAbdmSecrets(now: Date) {
  return db.$transaction([
    db.abdmSession.updateMany({
      where: { status: { in: ["pending", "sending", "verifying"] }, expiresAt: { lte: now } },
      data: { status: "expired", sealed: null, binding: null },
    }),
    db.abdmSession.updateMany({
      where: { linkRequest: { not: null }, linkExpires: { lte: now } },
      data: { linkSecret: null, linkRequest: null, linkReceipt: null, linkResult: "expired" },
    }),
    db.abdmScan.deleteMany({ where: { expiresAt: { lte: new Date(now.getTime() - 300000) } } }),
    db.abdmSession.updateMany({ where: { hiuErase: { lte: now } }, data: clearHiu }),
    db.abdmNotification.deleteMany({ where: { OR: [{ expiresAt: { lte: now } }, { session: { hiuErase: null } }] } }),
    db.abdmWallet.deleteMany({ where: { expiresAt: { lte: now } } }),
    db.abdmSession.updateMany({ where: { careStatus: "wallet", careUntil: { lte: now } },
      data: { careStatus: null, careUntil: null } }),
  ]);
}
