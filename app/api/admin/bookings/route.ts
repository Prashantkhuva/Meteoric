import { authGuard, denyUnless, fail } from "../_lib/helpers";
import { updateBookingStatus, createLeadFromBooking } from "../../../admin/actions";
import { jsonToFormData } from "../_lib/helpers";
import { detectNewBookings } from "@/lib/notifications";
import { fetchCalBookings } from "@/lib/cal-bookings";
import type { NextRequest } from "next/server";

export async function GET(request: NextRequest): Promise<Response> {
  const auth = await authGuard(request);
  if (!auth) return fail("Unauthorized", 401);
  const denied = await denyUnless(auth, "view");
  if (denied) return denied;

  const key = process.env.CALCOM_API_KEY;
  if (!key) return fail("CALCOM_API_KEY not set", 500);

  try {
    const result = await fetchCalBookings(key);

    if (!result.ok) {
      return fail(`Cal.com API error: ${result.status}`, result.status);
    }

    const bookings = result.bookings;

    // Fire-and-forget: record unseen bookings as notifications.
    detectNewBookings(bookings).catch(() => {});

    return Response.json({ bookings });
  } catch (err) {
    return fail((err as Error).message, 500);
  }
}

export async function POST(request: NextRequest): Promise<Response> {
  const auth = await authGuard(request);
  if (!auth) return fail("Unauthorized", 401);

  let body;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid JSON body");
  }

  const { action, ...payload } = body || {};

  const ACTION_PERMS: Record<string, string> = { status: "write", "create-lead": "write" };
  const deniedPost = await denyUnless(auth, ACTION_PERMS[action] || "write");
  if (deniedPost) return deniedPost;

  try {
    switch (action) {
      case "status":
        return Response.json(await updateBookingStatus(payload.bookingId, payload.status));
      case "create-lead":
        return Response.json(await createLeadFromBooking(jsonToFormData(payload)));
      default:
        return fail(`Unknown action: ${action}`);
    }
  } catch (err) {
    return fail((err as Error).message || "Failed to process booking action", 500);
  }
}