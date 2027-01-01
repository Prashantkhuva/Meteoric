"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Link2 } from "lucide-react";
import { getSiteUrl } from "@/config/site-url";
import { useFilters } from "@/hooks/useFilters";
import { useShortcuts } from "@/hooks/useShortcuts";
import { downloadCSV } from "@/lib/csv-export";
import { initials } from "@/lib/client-color";
import { istTime } from "@/lib/ist";
import { formatDate, formatShort } from "@/lib/supabase/admin";
import { updateBookingStatus } from "../actions";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState } from "../components/EmptyState";
import { PageHeader } from "../components/PageHeader";
import { Mark } from "../components/Row";
import { Seg } from "../components/Seg";
import { ListSkeleton } from "../components/Skeleton";
import { BookingStatusBadge } from "../components/StatusBadge";
import { useToast } from "../components/ToastContext";
import {
  ClearFiltersButton,
  FilterChip,
  SortDropdown,
  Toolbar,
} from "../components/Toolbar";
import { BookingDialog } from "./BookingDialog";
import { WeekCalendar } from "./WeekCalendar";
import {
  isOff,
  shortTitle,
  statusOf,
  weekDates,
  whoOf,
  type BookingRow,
} from "./types";

const CSV_COLUMNS = [
  { label: "Title", accessor: (b: BookingRow) => b.title || "" },
  {
    label: "Attendee Name",
    accessor: (b: BookingRow) => b.attendees?.[0]?.name || "",
  },
  {
    label: "Attendee Email",
    accessor: (b: BookingRow) => b.attendees?.[0]?.email || "",
  },
  { label: "Status", accessor: (b: BookingRow) => b.status || "" },
  { label: "Date", accessor: (b: BookingRow) => formatDate(b.start) },
  { label: "Duration (min)", accessor: (b: BookingRow) => b.duration || "" },
  { label: "Description", accessor: (b: BookingRow) => b.description || "" },
];

async function fetchBookings() {
  try {
    const res = await fetch("/api/cal-bookings", { cache: "no-store" });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return { error: err.error || `API error: ${res.status}` };
    }
    return await res.json();
  } catch (err) {
    return { error: (err as Error).message };
  }
}

const time = (b: BookingRow) => new Date(b.start).getTime();

const SORTS: Record<string, (a: BookingRow, b: BookingRow) => number> = {
  oldest: (a, b) => time(a) - time(b),
  name: (a, b) => whoOf(a).localeCompare(whoOf(b)),
  newest: (a, b) => time(b) - time(a),
};

const dayMonth = (date: string) =>
  new Date(date).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

export default function CalBookingsPage() {
  const [data, setData] = useState<{
    bookings?: BookingRow[];
    error?: string;
  } | null>(null);
  const [view, setView] = useState<"Week" | "List">("Week");
  const [week, setWeek] = useState(0);
  const [selected, setSelected] = useState<BookingRow | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [statusLoading, setStatusLoading] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<string | null>(null);
  const { filters, setFilters } = useFilters();
  const { search, status: statusFilter, sort } = filters;
  const addToast = useToast();
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetchBookings().then(setData);
  }, [refreshKey]);

  const bookings = useMemo(() => data?.bookings ?? [], [data]);
  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return bookings
      .filter(
        (b) =>
          (statusFilter === "all" || statusOf(b) === statusFilter) &&
          [b.title, ...(b.attendees ?? []).flatMap((a) => [a.name, a.email])]
            .join(" ")
            .toLowerCase()
            .includes(q),
      )
      .sort(SORTS[sort] ?? SORTS.newest);
  }, [bookings, search, statusFilter, sort]);

  useShortcuts(useMemo(() => ({ "/": () => searchRef.current?.focus() }), []));

  async function applyBookingStatus(bookingId: string, status: string) {
    setStatusLoading(true);
    const result = await updateBookingStatus(bookingId, status);
    setStatusLoading(false);
    if (result.error) {
      addToast(result.error, "error");
    } else {
      setSelected(null);
      setRefreshKey((k) => k + 1);
      addToast(`Booking ${status}`, "success");
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${getSiteUrl()}/booking`);
      addToast("Booking link copied", "success");
    } catch {
      addToast("The browser did not allow copying.", "error");
    }
  }

  if (!data) return <ListSkeleton />;

  const days = weekDates(week);
  const hasFilters = search || statusFilter !== "all";

  return (
    <div className="p-5 lg:px-11 lg:py-8">
      <PageHeader
        title="Calls"
        actions={
          <>
            {view === "Week" && (
              <div className="flex items-center gap-1.5">
                <WeekButton
                  label="Week before"
                  icon={ChevronLeft}
                  onClick={() => setWeek(week - 1)}
                />
                <button
                  type="button"
                  onClick={() => setWeek(0)}
                  title="Back to this week"
                  className="h-11 min-w-[132px] rounded-full px-2 text-a-text-muted hover:text-a-text"
                >
                  {dayMonth(days[0])} to {dayMonth(days[6])}
                </button>
                <WeekButton
                  label="Week after"
                  icon={ChevronRight}
                  onClick={() => setWeek(week + 1)}
                />
              </div>
            )}
            <Seg
              label="View"
              options={["Week", "List"] as const}
              value={view}
              onChange={setView}
            />
            <Button variant="secondary" icon={Link2} onClick={copyLink}>
              Copy booking link
            </Button>
          </>
        }
      />

      {data.error ? (
        <EmptyState
          title="The calls could not load"
          hint={data.error}
          action={
            <Button
              onClick={() => {
                setData(null);
                setRefreshKey((k) => k + 1);
              }}
            >
              Try again
            </Button>
          }
        />
      ) : view === "Week" ? (
        <WeekCalendar
          days={days}
          bookings={bookings.filter((b) => !isOff(b))}
          onOpen={setSelected}
        />
      ) : (
        <div className="space-y-5">
          <Toolbar
            search={search}
            onSearchChange={(v) => setFilters({ search: v, page: 1 })}
            searchRef={searchRef}
          >
            {["all", "accepted", "pending", "cancelled"].map((s) => (
              <FilterChip
                key={s}
                active={statusFilter === s}
                onClick={() => setFilters({ status: s, page: 1 })}
              >
                {s[0].toUpperCase() + s.slice(1)}
              </FilterChip>
            ))}
            <SortDropdown
              value={sort}
              onChange={(v) => setFilters({ sort: v })}
              label="Sort calls"
              options={[
                { value: "newest", label: "Newest" },
                { value: "oldest", label: "Oldest" },
                { value: "name", label: "Name" },
              ]}
            />
            <Button
              size="sm"
              variant="secondary"
              icon={Download}
              onClick={() => downloadCSV(filtered, CSV_COLUMNS, "bookings")}
            >
              Export
            </Button>
            <ClearFiltersButton
              onClick={() => setFilters({ search: "", status: "all" })}
              visible={!!hasFilters}
            />
          </Toolbar>
          {filtered.length === 0 ? (
            <EmptyState
              title={hasFilters ? "No calls match" : "No calls yet"}
              hint={
                hasFilters
                  ? "Try another search, or clear the filters."
                  : "Send someone the booking link and their call shows up here."
              }
            />
          ) : (
            <ul>
              {filtered.map((b) => (
                <li
                  key={b.id}
                  className="relative flex min-h-[68px] items-center gap-3.5 border-b border-a-border px-2 py-3 transition-colors last:border-0 hover:bg-a-card"
                >
                  <Mark>{initials(whoOf(b))}</Mark>
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setSelected(b)}
                      className="block max-w-full truncate text-left font-medium before:absolute before:inset-0"
                    >
                      {whoOf(b)}
                    </button>
                    <p className="truncate text-sm text-a-text-muted">
                      {shortTitle(b)}
                      {b.duration ? `, ${b.duration} min` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-x-6 max-sm:flex-col max-sm:items-end">
                    <span className="sm:w-[110px]">
                      <BookingStatusBadge status={b.status} />
                    </span>
                    <span className="text-right text-sm sm:min-w-[150px]">
                      {formatShort(b.start)}, {istTime(new Date(b.start))}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <BookingDialog
        key={selected?.uid}
        booking={selected}
        onClose={() => setSelected(null)}
        onAccept={(uid) => applyBookingStatus(uid, "accepted")}
        onReject={setRejectTarget}
        busy={statusLoading}
      />

      <ConfirmDialog
        open={!!rejectTarget}
        title="Reject booking"
        message="Rejecting will cancel this booking and notify the attendee. Continue?"
        confirmLabel="Reject"
        destructive
        loading={statusLoading}
        onConfirm={async () => {
          const id = rejectTarget;
          setRejectTarget(null);
          await applyBookingStatus(id!, "rejected");
        }}
        onCancel={() => {
          if (!statusLoading) setRejectTarget(null);
        }}
      />
    </div>
  );
}

function WeekButton({
  label,
  icon: Icon,
  onClick,
}: {
  label: string;
  icon: typeof ChevronLeft;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="grid h-11 w-11 place-items-center rounded-full bg-a-card text-a-text transition-colors hover:bg-a-overlay"
    >
      <Icon size={18} />
    </button>
  );
}
