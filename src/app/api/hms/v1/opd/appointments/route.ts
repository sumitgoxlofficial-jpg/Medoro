import {
  bookAppointment,
  cancelAppointment,
  checkInAppointment,
  getDoctorAvailableSlots,
  listOpdQueue,
  rescheduleAppointment,
} from "@/domain/hms/opd/service";
import { hmsApi } from "../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const hospitalId = url.searchParams.get("hospitalId") ?? undefined;
  const doctorId = url.searchParams.get("doctorId") ?? undefined;
  const dateIso = url.searchParams.get("date") ?? undefined;

  if (url.searchParams.get("slots") === "1" && hospitalId && doctorId && dateIso) {
    return hmsApi(req, (ctx) => getDoctorAvailableSlots(ctx, hospitalId, doctorId, dateIso));
  }

  return hmsApi(req, (ctx) =>
    listOpdQueue(ctx, {
      hospitalId,
      departmentId: url.searchParams.get("departmentId") ?? undefined,
      doctorId,
      dateIso,
    }),
  );
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  return hmsApi(req, (ctx) => bookAppointment(ctx, body), { mutate: true, created: true });
}

export async function PATCH(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const action = String(body?.action ?? "");
  return hmsApi(
    req,
    (ctx) => {
      if (action === "check_in") {
        return checkInAppointment(ctx, String(body?.appointmentId ?? ""), String(body?.hospitalId ?? ""));
      }
      if (action === "reschedule") {
        return rescheduleAppointment(ctx, body);
      }
      if (action === "cancel") {
        return cancelAppointment(ctx, body);
      }
      throw new Error("Unsupported appointment action.");
    },
    { mutate: true },
  );
}
