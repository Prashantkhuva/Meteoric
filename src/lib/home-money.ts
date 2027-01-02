// Totals behind the money arc on the admin Home. Days are IST dates (YYYY-MM-DD), so they compare as text.

export interface Payment {
  day: string;
  amount: number;
}
export interface DayRange {
  from: string;
  to: string;
}

const iso = (y: number, m: number, d: number) =>
  new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

/** `n` months before `day`, kept inside the target month: 31 May less 3 months is 28 February. */
function monthsBefore(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - n, 0)).getUTCDate();
  return iso(y, m - 1 - n, Math.min(d, last));
}

/** The one-click choices in the custom range dialog. */
export function rangeShortcuts(
  today: string,
): (DayRange & { label: string })[] {
  const [y, m, d] = today.split("-").map(Number);
  return [
    { label: "Last month", from: iso(y, m - 2, 1), to: iso(y, m - 1, 0) },
    { label: "Last 3 months", from: monthsBefore(today, 3), to: today },
    { label: "Last 6 months", from: monthsBefore(today, 6), to: today },
    { label: "Last 365 days", from: iso(y, m - 1, d - 364), to: today },
  ];
}

export function collected(payments: Payment[], { from, to }: DayRange): number {
  return payments.reduce(
    (sum, p) => (p.day >= from && p.day <= to ? sum + p.amount : sum),
    0,
  );
}

/**
 * How far a rolling digit column turns, in digits. A big change is cut to one turn and a bit but still
 * lands on the right digit. No change, or the first show, is one full turn.
 */
export function rollBy(from: number | null, to: number): number {
  if (from === null || from === to) return 10;
  const d = to - from;
  return Math.abs(d) < 20 ? d : Math.sign(d) * (10 + (Math.abs(d) % 10));
}

/** Money collected in each of the last 12 months, oldest first. */
export function byMonth(
  payments: Payment[],
  today: string,
): { month: string; amount: number }[] {
  const [y, m] = today.split("-").map(Number);
  return Array.from({ length: 12 }, (_, i) => {
    const month = iso(y, m - 12 + i, 1).slice(0, 7);
    return {
      month,
      amount: payments.reduce(
        (sum, p) => (p.day.startsWith(month) ? sum + p.amount : sum),
        0,
      ),
    };
  });
}
