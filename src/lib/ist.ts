// IST (Asia/Kolkata, fixed +05:30, no DST) calendar date helpers for follow-up dates (stored as date).

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

// The calendar date (YYYY-MM-DD) in IST for an instant.
export function istDate(instant: Date): string {
  return new Date(instant.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

// The clock time (HH:MM) in IST for an instant.
export function istTime(instant: Date): string {
  const d = new Date(instant.getTime() + IST_OFFSET_MS);
  return d.toISOString().slice(11, 16);
}

// Classify a follow-up date against today in IST: "overdue" | "today" | "upcoming" | "none".
export function followUpBucket(followUpAt: string | null | undefined, now: Date): "overdue" | "today" | "upcoming" | "none" {
  if (!followUpAt) return "none";
  const today = istDate(now);
  if (followUpAt < today) return "overdue";
  if (followUpAt === today) return "today";
  return "upcoming";
}
