import { istDate, istTime } from "@/lib/ist";
import { cn } from "@/lib/utils";
import { statusOf, whoOf, type BookingRow } from "./types";

const HOUR = 66;

const dayName = (date: string, weekday: "short" | "long") =>
  new Date(date).toLocaleDateString("en-GB", { weekday, timeZone: "UTC" });

const hoursOf = (b: BookingRow) => {
  const [h, m] = istTime(new Date(b.start)).split(":").map(Number);
  return h + m / 60;
};

/** A week of calls in India time: hours on wide screens, a list of days on phones. */
export function WeekCalendar({
  days,
  bookings,
  onOpen,
}: {
  days: string[];
  bookings: BookingRow[];
  onOpen: (b: BookingRow) => void;
}) {
  const today = istDate(new Date());
  const inWeek = bookings
    .filter((b) => days.includes(istDate(new Date(b.start))))
    .sort((a, b) => a.start.localeCompare(b.start));
  const on = (day: string) =>
    inWeek.filter((b) => istDate(new Date(b.start)) === day);
  // Office hours, stretched when a call falls outside them.
  const from = Math.floor(Math.min(9, ...inWeek.map(hoursOf)));
  const to = Math.ceil(Math.max(18, ...inWeek.map((b) => hoursOf(b) + 1)));
  const hours = Array.from({ length: to - from - 1 }, (_, i) => from + i + 1);

  return (
    <>
      <div className="hidden grid-cols-[54px_repeat(7,minmax(0,1fr))] md:grid">
        <span />
        {days.map((d) => (
          <div key={d} className="pb-3.5 text-center text-a-text-muted">
            {dayName(d, "short")}
            <b
              aria-current={d === today ? "date" : undefined}
              className={cn(
                "mx-auto mt-1 grid h-[46px] w-[46px] place-items-center rounded-full text-[22px] font-light text-a-text",
                d === today && "bg-a-accent text-a-on-accent",
              )}
            >
              {Number(d.slice(8))}
            </b>
          </div>
        ))}
        <div className="relative" aria-hidden="true">
          {hours.map((h) => (
            <span
              key={h}
              className="absolute right-2.5 -translate-y-1/2 text-[13px] text-a-text-faint"
              style={{ top: (h - from) * HOUR }}
            >
              {h}:00
            </span>
          ))}
        </div>
        {days.map((d) => (
          <ul
            key={d}
            aria-label={dayName(d, "long")}
            className="ad-hours relative border-l border-a-border"
            style={{ height: (to - from) * HOUR }}
          >
            {/* shortcut: two calls at the same time overlap, split the column if Cal.com ever allows it */}
            {on(d).map((b) => (
              <li
                key={b.id}
                className="absolute inset-x-[5px]"
                style={{
                  top: (hoursOf(b) - from) * HOUR,
                  height: Math.max(52, ((b.duration || 30) / 60) * HOUR),
                }}
              >
                <button
                  type="button"
                  onClick={() => onOpen(b)}
                  data-pending={statusOf(b) === "pending" || undefined}
                  className="ad-call h-full w-full overflow-hidden rounded-[14px] px-2.5 py-1.5 text-left text-[13px] leading-tight"
                >
                  <span className="block truncate font-medium">{whoOf(b)}</span>
                  <span className="block truncate">{when(b)}</span>
                </button>
              </li>
            ))}
          </ul>
        ))}
      </div>

      <div className="space-y-7 md:hidden">
        {days
          .filter((d) => d === today || on(d).length)
          .map((d) => (
            <section key={d}>
              <h2 className="text-[22px] font-light tracking-[-0.03em]">
                {d === today ? "Today" : dayName(d, "long")}{" "}
                <span className="text-a-text-faint">{Number(d.slice(8))}</span>
              </h2>
              {on(d).length === 0 && (
                <p className="mt-1 text-a-text-muted">No calls.</p>
              )}
              <ul className="mt-3 space-y-2">
                {on(d).map((b) => (
                  <li key={b.id}>
                    <button
                      type="button"
                      onClick={() => onOpen(b)}
                      data-pending={statusOf(b) === "pending" || undefined}
                      className="ad-call flex min-h-[60px] w-full items-center justify-between gap-4 rounded-[20px] px-5 text-left"
                    >
                      <span className="truncate font-medium">{whoOf(b)}</span>
                      <span className="shrink-0">{when(b)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </div>
      {inWeek.length === 0 && (
        <p className="mt-6 text-a-text-muted">No calls in this week.</p>
      )}
    </>
  );
}

const when = (b: BookingRow) =>
  istTime(new Date(b.start)) + (statusOf(b) === "pending" ? ", pending" : "");
