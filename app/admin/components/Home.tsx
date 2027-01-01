"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Phone, Receipt } from "lucide-react";
import { clientColor, initials } from "@/lib/client-color";
import {
  byMonth,
  collected,
  rangeShortcuts,
  type DayRange,
  type Payment,
} from "@/lib/home-money";
import { istDate, istTime } from "@/lib/ist";
import type { NeedsMoveItem } from "@/lib/journey";
import { formatShort } from "@/lib/supabase/admin";
import { Button } from "./Button";
import { inputClass } from "./FormField";
import { Modal } from "./Modal";
import { ClientMark, Mark, RowLink } from "./Row";
import { Seg } from "./Seg";
import { Skeleton } from "./Skeleton";

export interface HomeData {
  today: string;
  hour: number;
  currency: "INR" | "USD";
  late: number;
  due: number;
  payments: Payment[];
  stages: number[];
  moves: { items: NeedsMoveItem[]; you: number; waiting: number } | null;
  followUps: {
    id: number;
    name: string | null;
    company: string | null;
    follow_up_at: string | null;
    follow_up_time: string | null;
  }[];
  overdue: {
    id: number;
    invoice_number: string;
    total: number | string;
    currency: string | null;
    due_date: string | null;
    client: string;
  }[];
  latest: (
    | { kind: "lead"; id: number; name: string; at: string }
    | {
        kind: "paid";
        id: number;
        clientId: number | null;
        name: string;
        number: string;
        total: number;
        currency: string | null;
        at: string;
      }
  )[];
}

const money = (value: number, currency: string | null | undefined) =>
  new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency: currency || "USD",
    maximumFractionDigits: 0,
  }).format(value);

const monthName = (month: string, style: "short" | "long") =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", {
    month: style,
    timeZone: "UTC",
  });

const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** "20 minutes ago", "yesterday", "3 days ago" */
function timeAgo(at: string) {
  const minutes = Math.round((Date.parse(at) - Date.now()) / 60_000);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (minutes > -60) return rtf.format(Math.min(minutes, 0), "minute");
  if (minutes > -60 * 24) return rtf.format(Math.round(minutes / 60), "hour");
  return rtf.format(Math.round(minutes / 1440), "day");
}

const STAGE_LABELS = ["Inquiry", "Discovery", "Proposal", "In progress"];

export function Home({ data }: { data: HomeData }) {
  const greeting =
    data.hour < 12
      ? "Good morning"
      : data.hour < 17
        ? "Good afternoon"
        : "Good evening";
  const date = new Date(`${data.today}T00:00:00Z`).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

  return (
    <div className="p-5 lg:px-11 lg:py-8">
      <header className="mb-6 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="text-[38px] lg:text-[46px]">{greeting}</h1>
        <p className="text-a-text-muted">{date}</p>
      </header>
      <div className="grid gap-12 lg:grid-cols-[1.22fr_.78fr] lg:gap-16">
        <Money data={data} />
        <Moves moves={data.moves} />
      </div>
      <div className="mt-12 grid gap-x-12 gap-y-10 lg:grid-cols-3">
        <Today data={data} />
        <Pipeline stages={data.stages} />
        <Latest data={data} />
      </div>
      <Months data={data} />
    </div>
  );
}

function Money({ data }: { data: HomeData }) {
  const [period, setPeriod] = useState<"Month" | "Year" | "Custom">("Month");
  const [range, setRange] = useState<DayRange | null>(null);
  const [asking, setAsking] = useState(false);

  const month = data.today.slice(0, 7);
  const year = data.today.slice(0, 4);
  const paid = collected(
    data.payments,
    period === "Custom" && range
      ? range
      : {
          from: period === "Year" ? `${year}-01-01` : `${month}-01`,
          to: data.today,
        },
  );
  const [lastMonth] = rangeShortcuts(data.today);
  const before = collected(data.payments, lastMonth);
  const change = before && paid ? Math.round((paid / before - 1) * 100) : null;
  const label =
    period === "Custom" && range
      ? `collected ${formatShort(range.from)} to ${formatShort(range.to)}`
      : `collected in ${period === "Year" ? year : monthName(month, "long")}`;

  const parts = [
    { value: paid, color: "var(--a-accent)" },
    { value: data.due, color: "#5f5f5b" },
    { value: data.late, color: "var(--a-red)" },
  ];
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  let offset = 0;

  return (
    <section aria-label="Money" className="flex flex-col items-center">
      <div className="ad-arc">
        <svg
          viewBox="8 0 334 176"
          role="img"
          aria-label={`${money(paid, data.currency)} ${label}, ${money(data.due, data.currency)} due, ${money(data.late, data.currency)} late`}
          className="block w-full"
        >
          {total === 0 && (
            <path d="M17 168A158 158 0 0 1 333 168" stroke="var(--a-overlay)" />
          )}
          {parts.map((p, i) => {
            const size = total ? (p.value / total) * 100 : 0;
            const at = offset;
            offset += size;
            return size > 0 ? (
              <path
                key={i}
                d="M17 168A158 158 0 0 1 333 168"
                pathLength={100}
                strokeDasharray={`${Math.max(0.4, size - 0.8)} 300`}
                strokeDashoffset={-at}
                style={{ stroke: p.color, animationDelay: `${i * 0.16}s` }}
              />
            ) : null;
          })}
        </svg>
        <div className="absolute inset-x-0 bottom-0 text-center">
          <p className="ad-big">
            <CountUp value={paid} currency={data.currency} />
          </p>
          <p className="mt-2 text-[17px] text-a-text-muted">{label}</p>
          <p
            className={`min-h-[22px] text-[15px] ${change !== null && change >= 0 ? "text-a-emerald-text" : "text-a-text-muted"}`}
          >
            {period === "Month" && change !== null
              ? `${Math.abs(change)}% ${change < 0 ? "less" : "more"} than ${monthName(lastMonth.from.slice(0, 7), "long")}`
              : ""}
          </p>
        </div>
      </div>
      <div className="mt-7 flex w-full max-w-[600px] flex-wrap items-center justify-evenly gap-x-4 gap-y-5">
        <Link href="/admin/invoices" className="order-1">
          <span className="text-sm text-a-text-muted">Due</span>
          <span className="block text-[22px] leading-tight tracking-[-0.03em]">
            {money(data.due, data.currency)}
          </span>
        </Link>
        <div className="order-3 sm:order-2">
          <Seg
            label="Period"
            options={["Month", "Year", "Custom"] as const}
            value={period}
            onChange={(p) => (p === "Custom" ? setAsking(true) : setPeriod(p))}
          />
        </div>
        <Link href="/admin/invoices" className="order-2 sm:order-3">
          <span className="text-sm text-a-red-text">Late</span>
          <span className="block text-[22px] leading-tight tracking-[-0.03em]">
            {money(data.late, data.currency)}
          </span>
        </Link>
      </div>
      <RangeDialog
        open={asking}
        today={data.today}
        range={range}
        onClose={() => setAsking(false)}
        onPick={(r) => {
          setRange(r);
          setPeriod("Custom");
          setAsking(false);
        }}
      />
    </section>
  );
}

function CountUp({ value, currency }: { value: number; currency: string }) {
  const [shown, setShown] = useState(value);
  const at = useRef(value);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown((at.current = value));
      return;
    }
    let frame = 0;
    let start: number | null = null;
    const first = at.current;
    const step = (t: number) => {
      start ??= t;
      const k = Math.min((t - start) / 700, 1);
      at.current = first + (value - first) * (1 - (1 - k) ** 4);
      setShown(at.current);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{money(shown, currency)}</>;
}

function RangeDialog({
  open,
  today,
  range,
  onClose,
  onPick,
}: {
  open: boolean;
  today: string;
  range: DayRange | null;
  onClose: () => void;
  onPick: (range: DayRange) => void;
}) {
  const [from, setFrom] = useState(range?.from ?? `${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(range?.to ?? today);
  const valid = !!from && !!to && from <= to;
  return (
    <Modal open={open} onClose={onClose} title="Choose dates">
      <div className="mb-6 grid grid-cols-2 gap-2">
        {rangeShortcuts(today).map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => {
              setFrom(s.from);
              setTo(s.to);
              onPick({ from: s.from, to: s.to });
            }}
            className="h-12 rounded-full bg-a-overlay px-4 text-sm font-medium transition-colors hover:bg-a-accent hover:text-a-on-accent"
          >
            {s.label}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onPick({ from, to });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm text-a-text-muted">
            From
            <input
              type="date"
              value={from}
              max={today}
              onChange={(e) => setFrom(e.target.value)}
              className={`${inputClass} mt-1.5`}
            />
          </label>
          <label className="text-sm text-a-text-muted">
            To
            <input
              type="date"
              value={to}
              max={today}
              onChange={(e) => setTo(e.target.value)}
              className={`${inputClass} mt-1.5`}
            />
          </label>
        </div>
        {from && to && from > to && (
          <p role="alert" className="mt-3 text-sm text-a-red-text">
            The first date is after the last one.
          </p>
        )}
        <Button type="submit" disabled={!valid} className="mt-6">
          Show these dates
        </Button>
      </form>
    </Modal>
  );
}

function Moves({ moves }: { moves: HomeData["moves"] }) {
  const mine = moves?.items.filter((i) => i.turn === "you") ?? [];
  const shown = mine.slice(0, 4);
  return (
    <section className="flex flex-col">
      <div className="mb-3.5 flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-medium">Your move</h2>
        <p className="text-sm text-a-text-muted">
          {mine.length > shown.length ? (
            <Link href="/admin/clients" className="hover:text-a-text">
              See all {mine.length}
            </Link>
          ) : (
            !!moves?.waiting && `${moves.waiting} waiting on clients`
          )}
        </p>
      </div>
      {!moves ? (
        <p className="text-a-text-muted">
          Could not load this. Reload the page to try again.
        </p>
      ) : shown.length === 0 ? (
        <div className="grid flex-1 place-items-center rounded-[26px] bg-a-card p-10 text-center">
          <div>
            <p className="text-[22px] tracking-[-0.03em]">
              You are all caught up
            </p>
            <p className="mt-1 text-sm text-a-text-muted">
              Nothing is waiting on you.
            </p>
          </div>
        </div>
      ) : (
        <div className="ad-wall flex flex-1 flex-col">
          {shown.map((m) => (
            <Link
              key={m.project_id}
              href={`/admin/clients?id=${m.client_id}`}
              style={clientColor(m.client_id)}
              className="flex items-start justify-between gap-3 px-[22px] pt-4 pb-12"
            >
              <span className="min-w-0">
                <span className="block text-[22px] leading-tight tracking-[-0.03em]">
                  {m.label}
                </span>
                <span className="mt-1 block truncate font-medium">
                  {m.client_name === m.project
                    ? m.client_name
                    : `${m.client_name}, ${m.project}`}
                </span>
              </span>
              <ArrowUpRight size={20} className="mt-1 shrink-0" />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

interface Booking {
  id: number | string;
  status: string;
  start: string;
  duration: number | null;
  attendees: { name?: string }[] | null;
}

function Today({ data }: { data: HomeData }) {
  // Cal.com is slow, so the page does not wait for it.
  const [calls, setCalls] = useState<Booking[] | null>(null);
  useEffect(() => {
    let stale = false;
    fetch("/api/cal-bookings", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { bookings: [] }))
      .catch(() => ({ bookings: [] }))
      .then((r: { bookings?: Booking[] }) => {
        if (stale) return;
        setCalls(
          (r.bookings ?? [])
            .filter(
              (b) =>
                b.status?.toLowerCase() === "accepted" &&
                istDate(new Date(b.start)) === data.today,
            )
            .sort((a, b) => a.start.localeCompare(b.start)),
        );
      });
    return () => {
      stale = true;
    };
  }, [data.today]);

  const empty =
    calls?.length === 0 && !data.followUps.length && !data.overdue.length;
  return (
    <section>
      <h2 className="mb-1 text-lg font-medium">Today</h2>
      {empty ? (
        <p className="flex items-center gap-2 py-5 text-a-text-muted">
          <Check size={18} /> Nothing planned today
        </p>
      ) : (
        <ul>
          {calls === null && (
            <li className="flex items-center gap-3.5 border-b border-a-border py-3.5">
              <Skeleton className="h-10 w-10 rounded-full" />
              <Skeleton className="h-5 w-40" />
            </li>
          )}
          {calls?.map((b) => (
            <RowLink
              key={b.id}
              href="/admin/cal-bookings"
              mark={
                <Mark className="text-[13px]">
                  {istTime(new Date(b.start))}
                </Mark>
              }
              title={`Call with ${b.attendees?.[0]?.name || "a guest"}`}
              note={b.duration ? `${b.duration} min` : undefined}
            />
          ))}
          {data.followUps.map((l) => (
            <RowLink
              key={l.id}
              href={`/admin/leads?id=${l.id}`}
              mark={
                <Mark>
                  <Phone size={17} />
                </Mark>
              }
              title={`Follow up with ${l.name || "a lead"}`}
              note={
                [
                  l.company,
                  l.follow_up_at && l.follow_up_at < data.today
                    ? `${daysBetween(l.follow_up_at, data.today)} days late`
                    : l.follow_up_time?.slice(0, 5),
                ]
                  .filter(Boolean)
                  .join(", ") || "Due today"
              }
            />
          ))}
          {data.overdue.map((i) => (
            <RowLink
              key={i.id}
              href={`/admin/invoices?id=${i.id}`}
              mark={
                <Mark className="text-a-red-text">
                  <Receipt size={17} />
                </Mark>
              }
              title={`${i.client} is ${i.due_date ? `${Math.max(1, daysBetween(i.due_date.slice(0, 10), data.today))} days late` : "late"}`}
              note={`${i.invoice_number}, ${money(Number(i.total) || 0, i.currency)}`}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function Pipeline({ stages }: { stages: number[] }) {
  const max = Math.max(...stages, 1);
  return (
    <section>
      <div className="mb-3.5 flex items-baseline justify-between">
        <h2 className="text-lg font-medium">Lead pipeline</h2>
        <Link
          href="/admin/leads"
          className="text-sm text-a-text-muted hover:text-a-text"
        >
          See all
        </Link>
      </div>
      <div className="ad-domes">
        {stages.map((n, i) => (
          <Link
            key={STAGE_LABELS[i]}
            href="/admin/leads"
            data-hot={i === 0}
            className="text-center text-sm text-a-text-muted"
          >
            <span
              className="ad-dome pb-3 text-[22px] text-a-text"
              style={
                {
                  "--h": `${48 + (n / max) * 78}px`,
                  animationDelay: `${i * 60}ms`,
                } as React.CSSProperties
              }
            >
              {n}
            </span>
            <span className="-mx-1 mt-2 block whitespace-nowrap text-[13px]">
              {STAGE_LABELS[i]}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function Latest({ data }: { data: HomeData }) {
  return (
    <section>
      <h2 className="mb-1 text-lg font-medium">Latest</h2>
      {data.latest.length === 0 && (
        <p className="py-5 text-a-text-muted">
          New leads and payments show up here.
        </p>
      )}
      <ul>
        {data.latest.map((x) =>
          x.kind === "lead" ? (
            <RowLink
              key={`l${x.id}`}
              href={`/admin/leads?id=${x.id}`}
              mark={<Mark>{initials(x.name)}</Mark>}
              title={x.name}
              note={`New lead, ${timeAgo(x.at)}`}
            />
          ) : (
            <RowLink
              key={`p${x.id}`}
              href={`/admin/invoices?id=${x.id}`}
              mark={<ClientMark id={x.clientId} name={x.name} />}
              title={`${x.name} paid ${money(x.total, x.currency)}`}
              note={`${x.number}, ${timeAgo(x.at)}`}
            />
          ),
        )}
      </ul>
    </section>
  );
}

function Months({ data }: { data: HomeData }) {
  const months = byMonth(data.payments, data.today);
  const max = Math.max(...months.map((m) => m.amount), 1);
  const compact = new Intl.NumberFormat("en-IN", {
    notation: "compact",
    maximumFractionDigits: 1,
  });
  return (
    <section className="mt-12">
      <div className="mb-3.5 flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-medium">Collected each month</h2>
        <p className="text-sm text-a-text-muted">
          {money(
            months.reduce((sum, m) => sum + m.amount, 0),
            data.currency,
          )}{" "}
          in 12 months
        </p>
      </div>
      <ul className="ad-domes ad-months hide-scrollbar">
        {months.map((m, i) => (
          <li
            key={m.month}
            data-hot={i === months.length - 1}
            title={`${monthName(m.month, "long")}: ${money(m.amount, data.currency)}`}
            className="text-center text-sm text-a-text-muted"
          >
            <span
              className="ad-dome pb-2.5 text-sm font-medium text-a-text"
              style={
                {
                  "--h": `${40 + (m.amount / max) * 140}px`,
                  animationDelay: `${i * 35}ms`,
                } as React.CSSProperties
              }
            >
              {m.amount ? compact.format(m.amount) : "0"}
            </span>
            <span className="mt-2 block">{monthName(m.month, "short")}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
