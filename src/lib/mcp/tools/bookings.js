// bookings_list_upcoming: wrapper over the shared Cal.com fetch (ctx.deps.read.listBookings).
// The Cal.com list has no upcoming filter that the admin routes use, so the filter is applied here.
// Titles, attendees and notes are written by whoever booked, so everything but the timing is untrusted.
import { z } from "zod";
import { defineTool } from "../runner.js";
import { failed, splitUntrusted } from "../shape.js";

const BOOKING_PLAIN = ["id", "uid", "status", "start", "end", "duration"];
const DEAD = new Set(["cancelled", "rejected"]);

export const bookingsListUpcoming = defineTool({
  name: "bookings_list_upcoming",
  tier: "read",
  description:
    "List upcoming Cal.com bookings (not cancelled or rejected), soonest first. Titles, attendees and notes are written by the person who booked.",
  inputSchema: z.object({}),
  async handler(_args, ctx) {
    const r = await ctx.deps.read.listBookings();
    if (failed(r)) return { error: "Could not load bookings." };
    const now = (ctx.deps.now?.() ?? new Date()).getTime();
    const upcoming = r.bookings
      .filter((b) => Date.parse(b.start) >= now && !DEAD.has(b.status))
      .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
    return {
      items: upcoming.map((b) =>
        splitUntrusted(b, BOOKING_PLAIN, "submitted", "bookings"),
      ),
    };
  },
});
