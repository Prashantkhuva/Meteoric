"use client"

import { useState, useEffect, useMemo, useRef, useCallback } from "react"
import { Calendar as CalendarIcon, List, CalendarDays, UserPlus, X, Download, ChevronUp, ChevronDown } from "lucide-react"
import { CalendarCustom } from "@/components/ui/calendar-custom"
import { createLeadFromBooking, updateBookingStatus } from "../actions"
import { formatDate, formatShort, formatTime, formatDateLong } from "@/lib/supabase/admin"
import { cn } from "@/lib/utils"
import { useToast } from "../components/ToastContext"
import { BookingStatusBadge } from "../components/StatusBadge"
import { StatusSelect } from "../components/StatusSelect"
import { Toolbar, FilterChip, ClearFiltersButton, SortDropdown } from "../components/Toolbar"
import { useFilters } from "@/hooks/useFilters"
import { useFocusTrap } from "@/hooks/useFocusTrap"
import { useShortcuts } from "@/hooks/useShortcuts"
import { downloadCSV } from "@/lib/csv-export"
import { ConfirmDialog } from "../components/ConfirmDialog"

const EM = "\u2014"

interface BookingRow {
  id: number | string
  uid: string
  title: string | null
  status: string
  start: string
  end: string | null
  duration: number | null
  description: string | null
  location: { type?: string } | string | null
  attendees: { name?: string; email?: string; phone?: string }[] | null
}

function shortTitle(title: string | null | undefined) {
  if (!title) return "";
  const idx = title.indexOf(" between ");
  return idx > -1 ? title.slice(0, idx) : title;
}

const bookingStatusOptions = [
  { value: "accepted", label: "Accepted" },
  { value: "rejected", label: "Rejected" },
];

const CSV_COLUMNS = [
  { label: "Title", accessor: (b: BookingRow) => b.title || "" },
  { label: "Attendee Name", accessor: (b: BookingRow) => b.attendees?.[0]?.name || "" },
  { label: "Attendee Email", accessor: (b: BookingRow) => b.attendees?.[0]?.email || "" },
  { label: "Status", accessor: (b: BookingRow) => b.status || "" },
  { label: "Date", accessor: (b: BookingRow) => formatDate(b.start) },
  { label: "Duration (min)", accessor: (b: BookingRow) => b.duration || "" },
  { label: "Description", accessor: (b: BookingRow) => b.description || "" },
]

function localDateStr(d: Date | string | null | undefined) {
  if (!d) return ""
  try {
    const date = new Date(d)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
  } catch {
    return ""
  }
}

async function fetchBookings() {
  try {
    const res = await fetch("/api/cal-bookings", { cache: "no-store" })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      return { error: err.error || `API error: ${res.status}` }
    }
    return await res.json()
  } catch (err) {
    return { error: (err as Error).message }
  }
}

function getLocationLabel(booking: BookingRow) {
  const loc = booking.location
  if (!loc) return null
  if (typeof loc === "string") return loc
  return loc.type || "Meeting"
}

function SortIcon({ column, col, dir }: { column: string; col: string; dir: string }) {
  if (col !== column) return null;
  return dir === "asc" ? (
    <ChevronUp size={11} className="inline ml-0.5 text-a-accent" />
  ) : (
    <ChevronDown size={11} className="inline ml-0.5 text-a-accent" />
  );
}

export default function CalBookingsPage() {
  const [data, setData] = useState<{ bookings?: BookingRow[]; error?: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState("table")
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined)
  const [selectedBooking, setSelectedBooking] = useState<BookingRow | null>(null)
  const [showConvertForm, setShowConvertForm] = useState(false)
  const [formResetKey, setFormResetKey] = useState(0)
  const [converting, setConverting] = useState(false)
  const [convertMsg, setConvertMsg] = useState<{ type: string; text: string } | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [editingStatus, setEditingStatus] = useState<string | null>(null)
  const [statusLoading, setStatusLoading] = useState(false)
  const [rejectTarget, setRejectTarget] = useState<string | null>(null)
  const { filters, setFilters, toggleColSort } = useFilters();
  const { search, status: statusFilter, sort, col, dir } = filters;
  const addToast = useToast()
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetchBookings().then((res) => {
      setData(res)
      setLoading(false)
    })
  }, [refreshKey])

  const bookings = useMemo(() => data?.bookings || [], [data?.bookings])
  const error = data?.error

  const sortedBookings = useMemo(() => {
    let result = [...bookings]
    if (sort === "oldest") {
      result.sort((a, b) => (new Date(a.start) as unknown as number) - (new Date(b.start) as unknown as number))
    } else if (sort === "name") {
      result.sort((a, b) => (a.title || "").localeCompare(b.title || ""))
    } else if (sort === "status") {
      result.sort((a, b) => (a.status || "").localeCompare(b.status || ""))
    } else {
      result.sort((a, b) => (new Date(b.start) as unknown as number) - (new Date(a.start) as unknown as number))
    }
    if (col && dir) {
      result.sort((a, b) => {
        let va, vb;
        switch (col) {
          case "title":
            va = (a.title || "").toLowerCase(); vb = (b.title || "").toLowerCase();
            return dir === "asc" ? va.localeCompare(vb) : vb.localeCompare(va);
          case "attendee":
            va = (a.attendees?.[0]?.name || "").toLowerCase();
            vb = (b.attendees?.[0]?.name || "").toLowerCase();
            return dir === "asc" ? va.localeCompare(vb) : vb.localeCompare(va);
          case "status":
            va = (a.status || "").toLowerCase(); vb = (b.status || "").toLowerCase();
            return dir === "asc" ? va.localeCompare(vb) : vb.localeCompare(va);
          case "date":
            va = new Date(a.start).getTime(); vb = new Date(b.start).getTime();
            return dir === "asc" ? va - vb : vb - va;
          case "duration":
            va = a.duration || 0; vb = b.duration || 0;
            return dir === "asc" ? va - vb : vb - va;
          default:
            return 0;
        }
      });
    }
    return result
  }, [bookings, sort, col, dir])

  const filteredBookings = useMemo(() => {
    let result = sortedBookings
    if (search) {
      const q = search.toLowerCase()
      result = result.filter((b) =>
        (b.title?.toLowerCase() || "").includes(q) ||
        b.attendees?.some((a) =>
          (a.name?.toLowerCase() || "").includes(q) || (a.email?.toLowerCase() || "").includes(q)
        )
      )
    }
    if (statusFilter !== "all") {
      result = result.filter((b) => (b.status || "PENDING").toUpperCase() === statusFilter)
    }
    return result
  }, [sortedBookings, search, statusFilter])

  const bookingsByDate = useMemo(() => {
    const map: Record<string, BookingRow[]> = {}
    sortedBookings.forEach((b) => {
      const d = localDateStr(b.start)
      if (!map[d]) map[d] = []
      map[d].push(b)
    })
    return map
  }, [sortedBookings])

  const bookingCountByDate = useMemo(() => {
    const map: Record<string, number> = {}
    sortedBookings.forEach((b) => {
      const d = localDateStr(b.start)
      map[d] = (map[d] || 0) + 1
    })
    return map
  }, [sortedBookings])

  const selectedKey = selectedDate ? localDateStr(selectedDate) : ""
  const selectedDayBookings = selectedKey ? (bookingsByDate[selectedKey] || []) : []

  useShortcuts(
    useMemo(() => ({
      "/": () => searchRef.current?.focus(),
      "Escape": () => { if (selectedBooking) setSelectedBooking(null); },
    }), [selectedBooking])
  );

  const handleExportCSV = useCallback(() => {
    downloadCSV(filteredBookings, CSV_COLUMNS, "bookings");
  }, [filteredBookings]);

  async function applyBookingStatus(bookingId: string, status: string) {
    setStatusLoading(true)
    const result = await updateBookingStatus(bookingId, status);
    setStatusLoading(false)
    setEditingStatus(null)
    if (result.error) {
      addToast(result.error, "error");
    } else {
      setSelectedBooking(null);
      setRefreshKey(k => k + 1);
      addToast(`Booking ${status}`, "success");
    }
  }

  function handleBookingStatusUpdate(bookingId: string, status: string) {
    if (status === "rejected") {
      setRejectTarget(bookingId)
      return
    }
    applyBookingStatus(bookingId, status)
  }

  function handleInlineStatusChange(bookingId: string, value: string) {
    setEditingStatus(bookingId)
    handleBookingStatusUpdate(bookingId, value)
  }

  async function handleConvertToLead(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setConverting(true)
    setConvertMsg(null)
    const result = await createLeadFromBooking(new FormData(e.target as HTMLFormElement))
    if (result?.error) {
      setConvertMsg({ type: "error", text: result.error })
      addToast(result.error, "error")
    } else {
      setConvertMsg({ type: "success", text: "Lead added successfully." })
      addToast("Lead created from booking", "success")
      setTimeout(() => { setShowConvertForm(false); setConvertMsg(null) }, 1500)
    }
    setConverting(false)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 p-6 lg:p-8">
        <div className="flex items-center gap-3 text-a-text-muted">
          <div className="h-4 w-4 animate-spin rounded-full border border-a-border border-t-a-accent" />
          <span className="text-sm">Loading bookings...</span>
        </div>
      </div>
    )
  }

  const hasFilters = search || statusFilter !== "all";

  return (
    <div className="p-5 lg:p-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-semibold tracking-tight text-a-text leading-tight">Bookings</h1>
          <p className="mt-1 text-sm text-a-text-muted tabular-nums">
            {bookings.length
              ? `${bookings.length} booking${bookings.length !== 1 ? "s" : ""}`
              : "Cal.com integration"}
          </p>
        </div>
        {bookings.length > 0 && (
          <div className="flex items-center border border-a-border bg-a-card p-0.5 rounded-a-md" role="radiogroup" aria-label="View mode">
            <button
              onClick={() => setView("table")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-all",
                view === "table" ? "bg-a-accent-soft text-a-accent" : "text-a-text-faint hover:text-a-text"
              )}
              role="radio"
              aria-checked={view === "table"}
            >
              <List size={14} />
              List
            </button>
            <button
              onClick={() => setView("calendar")}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-all",
                view === "calendar" ? "bg-a-accent-soft text-a-accent" : "text-a-text-faint hover:text-a-text"
              )}
              role="radio"
              aria-checked={view === "calendar"}
            >
              <CalendarDays size={14} />
              Calendar
            </button>
          </div>
        )}
      </div>

      {!data && !loading && (
        <div className="border border-a-border bg-a-card p-8 text-center rounded-a-md">
          <p className="text-sm text-a-text-muted">
            Set <code className="text-a-accent">CALCOM_API_KEY</code> in Vercel env vars to fetch bookings.
          </p>
        </div>
      )}

      {error && (
        <div className="border border-a-red/30 bg-a-error-tint p-6 text-center">
          <p className="text-sm text-a-red-text">{error}</p>
        </div>
      )}

      {!error && bookings.length === 0 && data && (
        <div className="border border-a-border bg-a-card p-12 text-center rounded-a-md">
          <p className="text-sm text-a-text-muted">No bookings yet \u2014 bookings will appear here once clients schedule through your Cal.com booking page.</p>
        </div>
      )}

      {view === "table" && bookings.length > 0 && (
        <>
          <Toolbar
            search={search}
            onSearchChange={(v) => setFilters({ search: v, page: 1 })}
            resultCount={filteredBookings.length}
            searchRef={searchRef}
          >
            <button
              onClick={handleExportCSV}
              className="rounded-full border border-a-border bg-transparent px-3 py-1 text-xs text-a-text-faint hover:text-a-text-muted transition-colors"
              aria-label="Export CSV"
            >
              <Download size={12} className="inline mr-1" />
              CSV
            </button>
            <ClearFiltersButton onClick={() => setFilters({ search: "", status: "all" })} visible={hasFilters} />
            <FilterChip active={statusFilter === "all"} onClick={() => setFilters({ status: "all", page: 1 })}>All</FilterChip>
            {["ACCEPTED", "PENDING", "CANCELLED"].map((s) => (
              <FilterChip key={s} active={statusFilter === s} onClick={() => setFilters({ status: s, page: 1 })}>
                {s.charAt(0) + s.slice(1).toLowerCase()}
              </FilterChip>
            ))}
            <SortDropdown
              value={sort}
              onChange={(v) => setFilters({ sort: v })}
              label="Sort bookings"
              options={[
                { value: "newest", label: "Newest" },
                { value: "oldest", label: "Oldest" },
                { value: "name", label: "Title" },
                { value: "status", label: "Status" },
              ]}
            />
          </Toolbar>
          <BookingsTable
            bookings={filteredBookings}
            onSelect={setSelectedBooking}
            onInlineStatusChange={handleInlineStatusChange}
            editingStatus={editingStatus}
            col={col}
            dir={dir}
            onColSort={toggleColSort}
          />
        </>
      )}

      {view === "calendar" && bookings.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
          <div className="border border-a-border bg-a-card p-4 rounded-a-md">
            <CalendarCustom
              selected={selectedDate}
              onSelect={setSelectedDate}
              bookingCountByDate={bookingCountByDate}
            />
            <div className="mt-3 border-t border-a-border pt-3 text-xs text-a-text-muted text-center">
              {selectedDate
                ? `${selectedDayBookings.length} booking${selectedDayBookings.length !== 1 ? "s" : ""} on this day`
                : "Select a day to view bookings"}
            </div>
          </div>

          <div className="space-y-3">
            {!selectedDate && (
              <div className="border border-a-border bg-a-card p-12 text-center rounded-a-md">
                <CalendarDays size={32} className="mx-auto text-a-text-muted mb-2" />
                <p className="text-sm text-a-text-muted">Select a date on the calendar</p>
              </div>
            )}

            {selectedDate && selectedDayBookings.length === 0 && (
              <div className="border border-a-border bg-a-card p-12 text-center rounded-a-md">
                <p className="text-sm text-a-text-muted">No bookings for {formatShort(selectedDate as unknown as string)}</p>
              </div>
            )}

            {selectedDayBookings.map((b) => {
              const attendee = b.attendees?.[0]
              return (
                <div
                  key={b.id}
                  onClick={() => setSelectedBooking(b)}
                  className="group cursor-pointer border border-a-border bg-a-card p-5 md:p-6 transition-all hover:border-a-border rounded-a-md"
                >
                  <div className="flex items-start justify-between gap-3 md:gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-2">
                        <BookingStatusBadge status={b.status} />
                        <span className="text-a-text-muted text-xs tabular-nums">
                          {b.duration ? `${b.duration} min` : EM}
                        </span>
                      </div>
                      <h3 className="text-sm text-a-text font-medium">{shortTitle(b.title) || "Untitled Booking"}</h3>
                      {attendee && (
                        <p className="text-xs text-a-text-muted mt-1">
                          {attendee.name}{attendee.email ? ` \u00b7 ${attendee.email}` : ""}
                        </p>
                      )}
                    </div>
                    <div className="text-right whitespace-nowrap">
                      <p className="text-sm text-a-text-muted font-medium tabular-nums">{formatTime(b.start)}</p>
                      <p className="text-xs text-a-text-muted tabular-nums">{formatTime(b.end)}</p>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {selectedBooking && (
        <BookingDetailDialog
          key={formResetKey}
          booking={selectedBooking}
          onClose={() => { setSelectedBooking(null); setFormResetKey(k => k + 1); setConvertMsg(null); setShowConvertForm(false) }}
          showConvertForm={showConvertForm}
          setShowConvertForm={setShowConvertForm}
          handleConvertToLead={handleConvertToLead}
          converting={converting}
          convertMsg={convertMsg}
          setConvertMsg={setConvertMsg}
          onStatusUpdate={handleBookingStatusUpdate}
          statusLoading={statusLoading}
        />
      )}

      <ConfirmDialog
        open={!!rejectTarget}
        title="Reject booking"
        message="Rejecting will cancel this booking and notify the attendee. Continue?"
        confirmLabel="Reject"
        destructive
        loading={statusLoading}
        onConfirm={async () => {
          const id = rejectTarget
          setRejectTarget(null)
          await applyBookingStatus(id!, "rejected")
        }}
        onCancel={() => { if (!statusLoading) { setRejectTarget(null); setEditingStatus(null) } }}
      />
    </div>
  )
}

function BookingsTable({ bookings, onSelect, onInlineStatusChange, editingStatus, col, dir, onColSort }: {
  bookings: BookingRow[]
  onSelect: (booking: BookingRow) => void
  onInlineStatusChange: (bookingId: string, value: string) => void
  editingStatus: string | null
  col: string
  dir: string
  onColSort: (column: string) => void
}) {
  const isTerminal = (s: string) => { const u = (s || "").toUpperCase(); return u === "CANCELLED" || u === "ACCEPTED"; };

  function statusValue(status: string) {
    return (status || "").toLowerCase();
  }

  return (
    <div className="border border-a-border bg-a-card overflow-hidden rounded-a-md">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm min-w-[640px]">
          <thead>
            <tr className="border-b border-a-border">
              <th className="px-5 py-3.5 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase cursor-pointer select-none hover:text-a-text-muted transition-colors" onClick={() => onColSort("title")}>
                Title<SortIcon column="title" col={col} dir={dir} />
              </th>
              <th className="px-5 py-3.5 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase cursor-pointer select-none hover:text-a-text-muted transition-colors" onClick={() => onColSort("attendee")}>
                Attendee<SortIcon column="attendee" col={col} dir={dir} />
              </th>
              <th className="px-5 py-3.5 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase cursor-pointer select-none hover:text-a-text-muted transition-colors" onClick={() => onColSort("status")}>
                Status<SortIcon column="status" col={col} dir={dir} />
              </th>
              <th className="px-5 py-3.5 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase cursor-pointer select-none hover:text-a-text-muted transition-colors" onClick={() => onColSort("date")}>
                Date<SortIcon column="date" col={col} dir={dir} />
              </th>
              <th className="px-5 py-3.5 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase cursor-pointer select-none hover:text-a-text-muted transition-colors" onClick={() => onColSort("duration")}>
                Duration<SortIcon column="duration" col={col} dir={dir} />
              </th>
            </tr>
          </thead>
          <tbody>
            {bookings.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-5 py-12 text-center text-sm text-a-text-muted">
                  No bookings match your filters
                </td>
              </tr>
            ) : (
              bookings.map((b) => {
                const attendee = b.attendees?.[0]
                const terminal = isTerminal(b.status);
                return (
                  <tr
                    key={b.id}
                    onClick={() => onSelect(b)}
                    className="cursor-pointer border-b border-a-border transition-colors hover:bg-a-pressed-fill last:border-0"
                  >
                    <td className="px-5 py-3.5">
                      <span className="text-sm text-a-text font-medium">{shortTitle(b.title) || EM}</span>
                      {b.description && (
                        <span className="block text-xs text-a-text-muted mt-0.5 line-clamp-1">{b.description}</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      {attendee ? (
                        <div className="flex flex-col">
                          <span className="text-xs text-a-text-muted">{attendee.name || EM}</span>
                          <span className="text-xs text-a-text-muted">{attendee.email || ""}</span>
                        </div>
                      ) : (
                        <span className="text-xs text-a-text-muted">{EM}</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5" onClick={(e) => e.stopPropagation()}>
                      {terminal ? (
                        <BookingStatusBadge status={b.status} />
                      ) : (
                        <StatusSelect
                          value={statusValue(b.status)}
                          onChange={(val) => onInlineStatusChange(b.uid, val)}
                          disabled={editingStatus === b.uid}
                          options={bookingStatusOptions}
                        />
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-a-text-muted tabular-nums whitespace-nowrap">
                      <span className="flex items-center gap-1.5">
                        <CalendarIcon size={11} className="text-a-text-muted" />
                        {formatDate(b.start)}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-a-text-muted tabular-nums whitespace-nowrap">
                      {b.duration ? `${b.duration} min` : b.start && b.end
                        ? `${Math.round(((new Date(b.end) as unknown as number) - (new Date(b.start) as unknown as number)) / 60000)} min`
                        : EM}
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function BookingDetailDialog({ booking, onClose, showConvertForm, setShowConvertForm, handleConvertToLead, converting, convertMsg, setConvertMsg }: {
  booking: BookingRow
  onClose: () => void
  showConvertForm: boolean
  setShowConvertForm: (v: boolean) => void
  handleConvertToLead: (e: React.FormEvent<HTMLFormElement>) => void | Promise<void>
  converting: boolean
  convertMsg: { type: string; text: string } | null
  setConvertMsg: (v: { type: string; text: string } | null) => void
  onStatusUpdate: (bookingId: string, status: string) => void
  statusLoading: boolean
}) {
  const attendee = booking.attendees?.[0]
  const trapRef = useFocusTrap(!!booking)

  useEffect(() => {
    if (!booking) return;
    function handleKey(e: KeyboardEvent) { if (e.key === "Escape") onClose(); }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [booking, onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-a-overlay-scrim" onClick={onClose} />
      <div
        ref={trapRef}
        className="relative w-full max-w-lg border border-a-border bg-a-card shadow-a-float max-h-[90vh] overflow-y-auto rounded-a-md"
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-detail-title"
      >
        <div className="sticky top-0 flex items-center justify-between border-b border-a-border bg-a-card px-6 py-4 z-10">
          <h2 id="booking-detail-title" className="text-base font-semibold text-a-text truncate pr-4">
            {shortTitle(booking.title) || "Booking Details"}
          </h2>
          <button
            onClick={onClose}
            className="shrink-0 p-1.5 text-a-text-muted transition-all hover:bg-a-pressed-fill hover:text-a-text-muted"
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-6 py-5 space-y-5">
          <div className="flex items-center gap-3">
            <BookingStatusBadge status={booking.status} />
            <span className="text-xs text-a-text-muted tabular-nums">
              {booking.duration ? `${booking.duration} min` : EM}
            </span>
          </div>

          {attendee && (
            <div className="border border-a-border bg-a-card shadow-a-card p-4 rounded-a-lg">
              <p className="text-[10px] font-semibold tracking-wider text-a-text-muted uppercase mb-2">Attendee</p>
              <p className="text-sm text-a-text font-medium">{attendee.name || "Unknown"}</p>
              <p className="text-xs text-a-text-muted mt-0.5">{attendee.email || ""}</p>
              {attendee.phone && <p className="text-xs text-a-text-muted mt-1">{attendee.phone}</p>}
            </div>
          )}

          <div>
            <p className="text-[10px] font-semibold tracking-wider text-a-text-muted uppercase mb-2">Date &amp; Time</p>
            <p className="text-sm text-a-text font-medium">{formatDateLong(booking.start)}</p>
            <p className="text-xs text-a-text-muted mt-1">
              {formatTime(booking.start)} <span className="text-a-text-muted">&ndash;</span> {formatTime(booking.end)}
            </p>
          </div>

          {booking.description && (
            <div>
              <p className="text-[10px] font-semibold tracking-wider text-a-text-muted uppercase mb-2">Notes</p>
              <p className="text-sm text-a-text-muted leading-relaxed">{booking.description}</p>
            </div>
          )}

          {booking.location && (
            <div className="border border-a-border bg-a-card shadow-a-card p-4 rounded-a-lg">
              <p className="text-[10px] font-semibold tracking-wider text-a-text-muted uppercase mb-2">Location</p>
              <p className="text-sm text-a-text-muted">
                {getLocationLabel(booking)}
              </p>
            </div>
          )}

          <div className="flex flex-col gap-3 pt-3 border-t border-a-border">
            {attendee?.email && !showConvertForm && (
              <button
                onClick={() => setShowConvertForm(true)}
                className="inline-flex items-center justify-center gap-2 bg-a-accent px-4 py-2.5 text-sm font-semibold text-a-on-accent transition-all hover:bg-a-navy-deep active:scale-[0.97]"
              >
                <UserPlus size={16} />
                Convert to Lead
              </button>
            )}
          </div>

          {showConvertForm && (
            <form onSubmit={handleConvertToLead} className="space-y-4 pt-2 border-t border-a-border">
              <p className="text-xs font-semibold tracking-wider text-a-text-muted uppercase">New Lead</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="conv-name" className="block text-[10px] font-medium text-a-text-muted uppercase mb-1">Name *</label>
                  <input
                    id="conv-name"
                    name="name"
                    defaultValue={attendee?.name || ""}
                    required
                    className="w-full border border-a-border bg-a-input-fill px-3 py-2 text-sm text-a-text placeholder-a-text-faint outline-none transition-all focus:border-a-accent/30 rounded-a-md"
                  />
                </div>
                <div>
                  <label htmlFor="conv-email" className="block text-[10px] font-medium text-a-text-muted uppercase mb-1">Email *</label>
                  <input
                    id="conv-email"
                    name="email"
                    type="email"
                    defaultValue={attendee?.email || ""}
                    required
                    className="w-full border border-a-border bg-a-input-fill px-3 py-2 text-sm text-a-text placeholder-a-text-faint outline-none transition-all focus:border-a-accent/30 rounded-a-md"
                  />
                </div>
                <div>
                  <label htmlFor="conv-phone" className="block text-[10px] font-medium text-a-text-muted uppercase mb-1">Phone</label>
                  <input
                    id="conv-phone"
                    name="phone"
                    defaultValue={attendee?.phone || ""}
                    className="w-full border border-a-border bg-a-input-fill px-3 py-2 text-sm text-a-text placeholder-a-text-faint outline-none transition-all focus:border-a-accent/30 rounded-a-md"
                  />
                </div>
                <div>
                  <label htmlFor="conv-company" className="block text-[10px] font-medium text-a-text-muted uppercase mb-1">Company</label>
                  <input
                    id="conv-company"
                    name="company"
                    className="w-full border border-a-border bg-a-input-fill px-3 py-2 text-sm text-a-text placeholder-a-text-faint outline-none transition-all focus:border-a-accent/30 rounded-a-md"
                    placeholder="e.g. Acme Inc"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="conv-services" className="block text-[10px] font-medium text-a-text-muted uppercase mb-1">Services</label>
                <input
                  id="conv-services"
                  name="services"
                  className="w-full border border-a-border bg-a-input-fill px-3 py-2 text-sm text-a-text placeholder-a-text-faint outline-none transition-all focus:border-a-accent/30 rounded-a-md"
                  placeholder="e.g. Web Design, SEO"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="conv-budget" className="block text-[10px] font-medium text-a-text-muted uppercase mb-1">Budget</label>
                  <input
                    id="conv-budget"
                    name="budget"
                    className="w-full border border-a-border bg-a-input-fill px-3 py-2 text-sm text-a-text placeholder-a-text-faint outline-none transition-all focus:border-a-accent/30 rounded-a-md"
                    placeholder="e.g. $5k-$10k"
                  />
                </div>
                <div className="flex items-end gap-2">
                  <button
                    type="button"
                    onClick={() => { setShowConvertForm(false); setConvertMsg(null) }}
                    className="flex-1 border border-a-border px-4 py-2.5 text-sm text-a-text-muted transition-all hover:bg-a-pressed-fill rounded-a-md"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={converting}
                    className="flex-1 bg-a-accent px-4 py-2.5 text-sm font-semibold text-a-on-accent transition-all hover:bg-a-navy-deep active:scale-[0.97] disabled:opacity-50"
                  >
                    {converting ? "Saving..." : "Save Lead"}
                  </button>
                </div>
              </div>
              {convertMsg && (
                <div
                  className={cn(
                    "border px-4 py-3 text-sm",
                    convertMsg.type === "success"
                      ? "border-a-emerald/30 bg-a-success-tint text-a-emerald-text"
                      : "border-a-red/30 bg-a-error-tint text-a-red-text"
                  )}
                >
                  {convertMsg.text}
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
