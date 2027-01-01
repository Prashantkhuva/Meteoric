import { istDate } from "@/lib/ist";

export interface BookingRow {
  id: number | string;
  uid: string;
  title: string | null;
  status: string;
  start: string;
  end: string | null;
  duration: number | null;
  description: string | null;
  location: { type?: string } | string | null;
  attendees: { name?: string; email?: string; phone?: string }[] | null;
}

export const statusOf = (b: BookingRow) =>
  (b.status || "pending").toLowerCase();

export const whoOf = (b: BookingRow) =>
  b.attendees?.[0]?.name || b.attendees?.[0]?.email || "No name";

export const isOff = (b: BookingRow) =>
  ["cancelled", "rejected"].includes(statusOf(b));

/** "Discovery call between Meteoric and Kabir" is long; the first part says enough. */
export const shortTitle = (b: BookingRow) =>
  (b.title || "").split(" between ")[0] || "Call";

const DAY = 86_400_000;

/** The seven dates (YYYY-MM-DD, Monday first, in India) of the week `offset` weeks from now. */
export function weekDates(offset: number, now = new Date()): string[] {
  const today = new Date(`${istDate(now)}T00:00:00Z`).getTime();
  const sinceMonday = (new Date(today).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) =>
    new Date(today + (i - sinceMonday + offset * 7) * DAY)
      .toISOString()
      .slice(0, 10),
  );
}
