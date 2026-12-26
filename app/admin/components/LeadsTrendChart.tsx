"use client";

import { Area, AreaChart, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, Line } from "recharts"
import { useMemo } from "react"
import { TrendingUp } from "lucide-react"
import { Card } from "./Card"
import { EmptyState } from "./EmptyState"

interface TooltipPayloadItem {
  dataKey?: string;
  value?: number;
  name?: string;
  color?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string | number;
}

interface LeadTrendPoint {
  month: string;
  leads: number;
  won: number;
}

function CustomTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload?.length) return null;

  const leadsItem = payload.find((p) => p.dataKey === "leads");
  const wonItem = payload.find((p) => p.dataKey === "won");
  const leads = leadsItem?.value ?? 0;
  const won = wonItem?.value ?? 0;
  const convRate = leads > 0 ? ((won / leads) * 100).toFixed(0) : "—";

  return (
    <div className="border border-a-border bg-a-card px-3.5 py-2.5 text-xs shadow-a-float backdrop-blur min-w-[130px] rounded-a-md">
      <p className="mb-2 font-medium text-a-text">{label}</p>
      {payload.map((entry, i) => (
        <p key={i} className="tabular-nums text-a-text-muted leading-5">
          <span className="inline-block mr-1.5 w-1.5 h-1.5 rounded-full align-middle" style={{ backgroundColor: entry.color }} />
          {entry.name}: <span className="text-a-text">{entry.value}</span>
        </p>
      ))}
      <div className="mt-1.5 pt-1.5 border-t border-a-border text-a-text-muted">
        Conversion: <span className="text-a-text">{convRate}%</span>
      </div>
    </div>
  );
}

export function LeadsTrendChart({ data }: { data?: LeadTrendPoint[] }) {
  const stats = useMemo(() => {
    if (!data || data.length === 0) return null;
    const totalLeads = data.reduce((s, d) => s + d.leads, 0);
    const totalWon = data.reduce((s, d) => s + d.won, 0);
    const avgConv = totalLeads > 0 ? ((totalWon / totalLeads) * 100).toFixed(0) : "0";
    const bestMonth = data.reduce((best, d) => d.leads > (best?.leads || 0) ? d : best, data[0]);
    const lastIdx = data.length - 1;
    const momChange = lastIdx > 0 && data[lastIdx - 1].leads > 0
      ? ((data[lastIdx].leads - data[lastIdx - 1].leads) / data[lastIdx - 1].leads) * 100
      : null;
    return { totalLeads, totalWon, avgConv, bestMonth, momChange };
  }, [data]);

  if (!data || data.length === 0 || !stats) {
    return (
      <Card className="p-6">
        <h2 className="text-sm font-semibold text-a-text">Lead Trends</h2>
        <p className="mt-1 text-xs text-a-text-muted">Monthly lead volume</p>
        <EmptyState icon={TrendingUp} title="No lead data yet" hint="Leads will chart here once you add some." />
      </Card>
    )
  }

  const momUp = (stats.momChange ?? 0) >= 0;

  return (
    <Card className="p-6">
      <div className="flex items-start justify-between mb-1">
        <div>
          <h2 className="text-sm font-semibold text-a-text">Lead Trends</h2>
          <p className="text-xs text-a-text-muted">Monthly lead volume &amp; conversions</p>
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
              <linearGradient id="leadsGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--a-accent)" stopOpacity={0.15} />
                <stop offset="100%" stopColor="var(--a-accent)" stopOpacity={0} />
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
              width={24}
              allowDecimals={false}
            />
            <Tooltip
              cursor={{ stroke: "var(--a-border)", strokeWidth: 1 }}
              content={<CustomTooltip />}
            />
            <Area
              dataKey="leads"
              type="monotone"
              fill="url(#leadsGradient)"
              stroke="var(--a-accent)"
              strokeWidth={2}
              dot={{ fill: "var(--a-accent)", strokeWidth: 0, r: 3 }}
              activeDot={{ fill: "var(--a-accent)", strokeWidth: 0, r: 5 }}
              name="Leads"
            />
            <Line
              dataKey="won"
              type="monotone"
              stroke="var(--a-emerald)"
              strokeWidth={2}
              dot={{ fill: "var(--a-emerald)", strokeWidth: 0, r: 3 }}
              activeDot={{ fill: "var(--a-emerald)", strokeWidth: 0, r: 5 }}
              name="Won"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-a-text-muted">
        <span>
          Total leads: <span className="text-a-text font-medium tabular-nums">{stats.totalLeads}</span>
        </span>
        <span>
          Won: <span className="text-a-emerald-text font-medium tabular-nums">{stats.totalWon}</span>
        </span>
        <span>
          Avg conv: <span className="text-a-text font-medium tabular-nums">{stats.avgConv}%</span>
        </span>
        <span>
          Best month: <span className="text-a-text font-medium">{stats.bestMonth.month}</span>
          <span className="text-a-text-muted tabular-nums ml-1">({stats.bestMonth.leads})</span>
        </span>
      </div>
    </Card>
  )
}
