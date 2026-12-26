"use client";

import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

interface KPICardProps {
  label?: string;
  value?: ReactNode;
  accent?: boolean;
  subtext?: ReactNode;
  trend?: number;
}

export function KPICard({ label, value, accent, subtext, trend }: KPICardProps) {
  return (
    <div className={cn("group relative border border-a-border bg-a-card p-5 transition-all duration-300 hover:border-a-border")}>
      <p className="text-xs font-medium tracking-wider text-a-text-muted uppercase">{label}</p>
      <p className={cn("mt-1.5 text-3xl font-bold tracking-tight tabular-nums", accent ? "text-a-accent" : "text-a-text")}>
        {value}
      </p>
      {subtext && (
        <p className="mt-1 text-xs text-a-text-muted">{subtext}</p>
      )}
      {trend !== undefined && (
        <div className="mt-2 flex items-center gap-1.5">
          <span className={cn("text-xs font-medium tabular-nums", trend >= 0 ? "text-a-emerald-text" : "text-a-red-text")}>
            {trend >= 0 ? "+" : ""}{trend}%
          </span>
          <span className="text-xs text-a-text-muted">vs last period</span>
        </div>
      )}
      <div className="mt-3 h-px w-10 bg-a-pressed-fill" />
    </div>
  );
}

interface StatCardProps {
  label?: string;
  value?: ReactNode;
  sublabel?: ReactNode;
}

export function StatCard({ label, value, sublabel }: StatCardProps) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-a-border bg-a-card px-4 py-3">
      <div>
        <p className="text-sm text-a-text-muted">{label}</p>
        {sublabel && <p className="text-xs text-a-text-muted mt-0.5">{sublabel}</p>}
      </div>
      <p className="text-lg font-semibold text-a-text tabular-nums">{value}</p>
    </div>
  );
}
