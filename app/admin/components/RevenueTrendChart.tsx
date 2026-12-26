"use client";

import { Area, AreaChart, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, Line } from "recharts"
import { useMemo } from "react"
import { Wallet } from "lucide-react"
import { Card } from "./Card"
import { EmptyState } from "./EmptyState"

function formatMoney(v: number) {
  if (v >= 1000) return `$${(v / 1000).toFixed(1)}k`;
  return `$${Math.round(v)}`;
}

interface TooltipPayloadItem {
  value: number;
  name?: string;
  color?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string | number;
}

interface RevenueTrendPoint {
  month: string;
  paid: number;
  outstanding: number;
}

function CustomTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload?.length) return null;

  return (
    <div className="border border-a-border bg-a-card px-3.5 py-2.5 text-xs shadow-a-float backdrop-blur min-w-[140px] rounded-a-md">
      <p className="mb-2 font-medium text-a-text">{label}</p>
      {payload.map((entry, i) => (
        <p key={i} className="tabular-nums text-a-text-muted leading-5">
          <span className="inline-block mr-1.5 w-1.5 h-1.5 rounded-full align-middle" style={{ backgroundColor: entry.color }} />
          {entry.name}: <span className="text-a-text">{formatMoney(entry.value)}</span>
        </p>
      ))}
    </div>
  );
}

export function RevenueTrendChart({ data }: { data?: RevenueTrendPoint[] }) {
  const stats = useMemo(() => {
    if (!data || data.length === 0) return null;
    const totalPaid = data.reduce((s, d) => s + d.paid, 0);
    const totalOutstanding = data.reduce((s, d) => s + d.outstanding, 0);
    const lastIdx = data.length - 1;
    const momChange = lastIdx > 0 && data[lastIdx - 1].paid > 0
      ? ((data[lastIdx].paid - data[lastIdx - 1].paid) / data[lastIdx - 1].paid) * 100
      : null;
    return { totalPaid, totalOutstanding, momChange };
  }, [data]);

  if (!data || data.length === 0 || !stats) {
    return (
      <Card className="p-6">
        <h2 className="text-sm font-semibold text-a-text">Revenue Trends</h2>
        <p className="mt-1 text-xs text-a-text-muted">Monthly paid vs outstanding (USD)</p>
        <EmptyState icon={Wallet} title="No invoice data yet" hint="Paid and outstanding totals appear once you create invoices." />
      </Card>
    )
  }

  const momUp = (stats.momChange ?? 0) >= 0;

  return (
    <Card className="p-6">
      <div className="flex items-start justify-between mb-1">
        <div>
          <h2 className="text-sm font-semibold text-a-text">Revenue Trends</h2>
          <p className="text-xs text-a-text-muted">Monthly paid vs outstanding (USD)</p>
        </div>
        {stats.momChange !== null && (
          <div className={`flex items-center gap-1 text-xs font-medium tabular-nums ${momUp ? "text-a-emerald-text" : "text-a-red-text"}`}>
            <span>{momUp ? "+" : ""}{stats.momChange.toFixed(1)}%</span>
            <span>{momUp ? "\u25B2" : "\u25BC"}</span>
          </div>
        )}
      </div>

      <div className="mt-4 w-full overflow-hidden" style={{ height: 260 }}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <AreaChart
            data={data}
            margin={{ left: 0, right: 4, top: 8, bottom: 0 }}
          >
            <defs>
              <linearGradient id="paidGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--a-emerald)" stopOpacity={0.18} />
                <stop offset="100%" stopColor="var(--a-emerald)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="var(--a-border-soft)"
              strokeDasharray="3 3"
            />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              tick={{ fill: "var(--a-text-muted)", fontSize: 11, fontWeight: 500 }}
              interval="equidistantPreserveStart"
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              tick={{ fill: "var(--a-text-faint)", fontSize: 10, fontWeight: 400 }}
              width={44}
              tickFormatter={formatMoney}
            />
            <Tooltip
              cursor={{ stroke: "var(--a-border)", strokeWidth: 1 }}
              content={<CustomTooltip />}
            />
            <Area
              dataKey="paid"
              type="monotone"
              fill="url(#paidGradient)"
              stroke="var(--a-emerald)"
              strokeWidth={2}
              dot={{ fill: "var(--a-emerald)", strokeWidth: 0, r: 3 }}
              activeDot={{ fill: "var(--a-emerald)", strokeWidth: 0, r: 5 }}
              name="Paid"
            />
            <Line
              dataKey="outstanding"
              type="monotone"
              stroke="var(--a-amber)"
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={{ fill: "var(--a-amber)", strokeWidth: 0, r: 3 }}
              activeDot={{ fill: "var(--a-amber)", strokeWidth: 0, r: 5 }}
              name="Outstanding"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-a-text-muted">
        <span>
          Paid (6 mo): <span className="text-a-emerald-text font-medium tabular-nums">{formatMoney(stats.totalPaid)}</span>
        </span>
        <span>
          Outstanding (6 mo): <span className="text-a-amber-text font-medium tabular-nums">{formatMoney(stats.totalOutstanding)}</span>
        </span>
      </div>
    </Card>
  )
}