// Follow-up rules for the Today view and the outcome form. Pure functions, used by the UI and by tests.
// "todayIst" is always the IST calendar date (YYYY-MM-DD, from istDate in ist.ts), never the browser's or
// the server's local date. Passing it in keeps these functions pure and testable at any clock time.

export type FollowUpState = {
  date: string | null;   // YYYY-MM-DD (IST calendar date)
  time: string | null;   // HH:MM (IST) or null
  status: string | null; // pending | rescheduled | completed | skipped | null
};

export type FollowUpChoice =
  | { mode: "keep" }
  | { mode: "set"; date: string; time?: string | null }
  | { mode: "clear" };

export type Bucket = "overdue" | "today" | "upcoming" | "none" | "closed";

const ACTIVE = new Set(["pending", "rescheduled"]);

// Overdue = active follow-up dated before IST today. Due today = dated IST today. Closed = completed or skipped.
// nowIstTime (HH:MM, optional): a follow-up dated today whose time has already passed is overdue.
export function bucketFor(state: FollowUpState, todayIst: string, nowIstTime?: string): Bucket {
  if (!state.date) return "none";
  if (state.status && !ACTIVE.has(state.status)) return "closed";
  if (state.date < todayIst) return "overdue";
  if (state.date === todayIst) {
    if (state.time && nowIstTime && state.time < nowIstTime) return "overdue";
    return "today";
  }
  return "upcoming";
}

// What the save will do, shown to the user BEFORE they confirm.
export function planFollowUp(current: FollowUpState, choice: FollowUpChoice): { after: FollowUpState; summary: string } {
  if (choice.mode === "keep") {
    return {
      after: current,
      summary: current.date
        ? `Follow-up stays ${current.date}${current.time ? " " + current.time : ""} (${current.status ?? "no status"}).`
        : "No follow-up date is set, and none will be added.",
    };
  }
  if (choice.mode === "clear") {
    return {
      after: { date: null, time: null, status: null },
      summary: "The follow-up date, time and status will be removed.",
    };
  }
  const status = current.date ? "rescheduled" : "pending";
  const time = choice.time ?? current.time;
  return {
    after: { date: choice.date, time, status },
    summary:
      `Follow-up moves to ${choice.date}${time ? " " + time : ""} and becomes ${status}.` +
      (choice.time ? "" : current.time ? ` Time stays ${current.time}.` : ""),
  };
}

export function validFollowUpTime(value: string): boolean {
  return /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(value);
}

// Calendar date (YYYY-MM-DD) `days` after `date`. UTC arithmetic on a date-only value, so no timezone drift.
export function addDaysIst(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
