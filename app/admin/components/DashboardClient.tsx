"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Plus, AlertTriangle } from "lucide-react";
import { KPICard } from "./KPICard";
import { PageHeader } from "./PageHeader";
import { Button } from "./Button";
import { StatusBadge } from "./StatusBadge";
import { LeadsTrendChart } from "./LeadsTrendChart";
import { RevenueTrendChart } from "./RevenueTrendChart";
import { LeadFormModal } from "./LeadFormModal";
import { useToast } from "./ToastContext";
import { addLead } from "../actions";
import { formatShort } from "@/lib/supabase/admin";
import { getCurrencySymbol } from "@/lib/utils";
import type { NeedsMoveItem } from "@/lib/journey";

const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

interface LeadTrendPoint {
  month: string;
  leads: number;
  won: number;
}

interface RevenueTrendPoint {
  month: string;
  paid: number;
  outstanding: number;
}

interface FunnelStats {
  inquiryLeads?: number;
  discoveryLeads?: number;
  proposalLeads?: number;
  inProgressLeads?: number;
  completedLeads?: number;
}

interface RecentLeadRow {
  id: number | string;
  name?: string | null;
  email?: string | null;
  status?: string | null;
  created_at?: string | null;
}

interface RecentClientRow {
  id: number | string;
  name?: string | null;
  email?: string | null;
  company?: string | null;
  created_at?: string | null;
}

interface RecentInvoiceRow {
  id: number | string;
  invoice_number?: string | null;
  status?: string | null;
  currency?: string | null;
  total?: number | string | null;
  due_date?: string | null;
  client?: { name?: string | null } | null;
}

interface DashboardStats extends FunnelStats {
  totalLeads: number;
  totalClients: number;
  recentLeads: RecentLeadRow[];
}

interface ProjectStats {
  total?: number;
  planning?: number;
  active?: number;
  review?: number;
  completed?: number;
  onHold?: number;
  cancelled?: number;
}

interface DashboardClientProps {
  stats: DashboardStats;
  conversionRate: number | string;
  monthlyLeadData: LeadTrendPoint[];
  monthlyRevenue: RevenueTrendPoint[];
  userName?: string;
  invoiceOutstanding: number;
  invoiceRevenue: number;
  overdueCount: number;
  invoiceCount: number;
  leadsMomChange?: number | null;
  revenueMomChange?: number | null;
  clientsMom?: number | null;
  recentClients: RecentClientRow[];
  overdueInvoices: RecentInvoiceRow[];
  recentInvoices: RecentInvoiceRow[];
  projectStats?: ProjectStats | null;
  needsMove?: { items: NeedsMoveItem[]; you: number; waiting: number } | null;
}

export default function DashboardClient({ stats, conversionRate, monthlyLeadData, monthlyRevenue, userName, invoiceOutstanding, invoiceRevenue, overdueCount, invoiceCount, leadsMomChange, revenueMomChange, clientsMom, recentClients, overdueInvoices, recentInvoices, projectStats, needsMove }: DashboardClientProps) {
  const now = new Date();
  const hour = now.getHours();
  const [greeting] = useState(hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");
  const [dateStr] = useState(`${monthNames[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()}`);
  const [showAddLead, setShowAddLead] = useState(false);
  const addToast = useToast();

  async function handleAddLead(formData: FormData) {
    const result = await addLead(formData);
    if (result?.error) {
      addToast(result.error, "error");
      return;
    }
    setShowAddLead(false);
    addToast("Lead added", "success");
  }

  return (
    <div>
      <PageHeader
        title={`${greeting}, ${userName || "Admin"}`}
        subtitle={dateStr}
        actions={
          <Button icon={Plus} onClick={() => setShowAddLead(true)}>
            Add Lead
          </Button>
        }
      />

      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KPICard label="Total Leads" value={stats.totalLeads} subtext="All time" trend={leadsMomChange != null ? Math.round(leadsMomChange * 10) / 10 : undefined} />
        <KPICard label="Clients" value={stats.totalClients} subtext={clientsMom != null && clientsMom !== 0 ? `${clientsMom >= 0 ? "+" : ""}${clientsMom} this month` : "Active accounts"} />
        <KPICard label="Revenue" value={`$${invoiceRevenue.toFixed(0)}`} subtext="Paid invoices" accent trend={revenueMomChange != null ? Math.round(revenueMomChange * 10) / 10 : undefined} />
        <KPICard label="Outstanding" value={`$${invoiceOutstanding.toFixed(0)}`} subtext={`${overdueCount} overdue of ${invoiceCount} invoices`} />
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KPICard label="Total Projects" value={projectStats?.total || 0} subtext="All time" />
        <KPICard label="Active" value={projectStats?.active || 0} subtext="In progress" />
        <KPICard label="Completed" value={projectStats?.completed || 0} subtext="Done" />
        <KPICard label="On Hold" value={projectStats?.onHold || 0} subtext="Paused" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <LeadsTrendChart data={monthlyLeadData} />
          <RevenueTrendChart data={monthlyRevenue} />
        </div>
        <div className="space-y-6">
          <ConversionCard total={stats.totalClients} conversionRate={conversionRate} funnel={stats} />
          <NeedsMoveCard data={needsMove} />
          <OverdueCard invoices={overdueInvoices} count={overdueCount} />
          <QuickLinksCard onAddLead={() => setShowAddLead(true)} />
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <RecentLeadsTable leads={stats.recentLeads} />
        <RecentClientsTable clients={recentClients} />
      </div>

      <div className="mt-6">
        <RecentInvoicesTable invoices={recentInvoices} />
      </div>

      <LeadFormModal open={showAddLead} lead={null} onClose={() => setShowAddLead(false)} onSubmit={handleAddLead} />
    </div>
  );
}

function ConversionCard({ total, conversionRate, funnel }: { total: number; conversionRate: number | string; funnel?: FunnelStats }) {
  const stages = [
    { key: "inquiry", label: "Inquiry", value: funnel?.inquiryLeads || 0 },
    { key: "discovery", label: "Discovery", value: funnel?.discoveryLeads || 0 },
    { key: "proposal", label: "Proposal", value: funnel?.proposalLeads || 0 },
    { key: "in_progress", label: "In Progress", value: funnel?.inProgressLeads || 0 },
    { key: "completed", label: "Completed", value: funnel?.completedLeads || 0 },
  ];
  const max = Math.max(...stages.map((s) => s.value), 1);

  return (
    <div className="border border-a-border bg-a-card p-5 transition-all duration-300 hover:border-a-border rounded-a-md">
      <p className="text-[11px] font-semibold tracking-wider text-a-text-muted uppercase mb-3">Conversion</p>
      <div className="flex items-baseline gap-1.5">
        <span className="text-[30px] font-bold tracking-tight text-a-accent tabular-nums">{conversionRate}%</span>
        <span className="text-xs text-a-text-muted">rate</span>
      </div>
      <p className="mt-2 text-xs text-a-text-muted">{total} client{total !== 1 ? "s" : ""}</p>
      <div className="mt-4 space-y-2.5">
        {stages.map((s) => (
          <div key={s.key}>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="text-a-text-muted">{s.label}</span>
              <span className="text-a-text tabular-nums">{s.value}</span>
            </div>
            <div className="h-1.5 bg-a-pressed-fill">
              <div
                className="h-full bg-a-accent-soft transition-all duration-500"
                style={{ width: `${(s.value / max) * 100}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function NeedsMoveCard({ data }: { data?: DashboardClientProps["needsMove"] }) {
  if (!data) return null;
  const mine = data.items.filter((i) => i.turn === "you");
  if (mine.length === 0) {
    return (
      <div className="border border-a-border bg-a-card p-5 rounded-a-md">
        <p className="text-[11px] font-semibold tracking-wider text-a-text-muted uppercase mb-3">Needs your move</p>
        <p className="text-sm text-a-text-muted">
          Nothing to do right now{data.waiting ? ` · ${data.waiting} waiting on clients` : ""}
        </p>
      </div>
    );
  }
  return (
    <div className="border border-a-accent/30 bg-a-card p-5 rounded-a-md">
      <div className="flex items-center justify-between mb-3">
        <p className="text-[11px] font-semibold tracking-wider text-a-accent uppercase">Needs your move</p>
        <span className="text-[11px] font-semibold text-a-accent tabular-nums">{mine.length}</span>
      </div>
      <div className="space-y-2.5">
        {mine.slice(0, 5).map((m) => (
          <Link
            key={`${m.project_id}`}
            href={`/admin/clients?id=${m.client_id}`}
            className="flex items-center justify-between gap-2 border border-a-border bg-a-pressed-fill px-3 py-2.5 transition-all hover:border-a-accent/30 rounded-a-md"
          >
            <div className="min-w-0">
              <p className="text-xs font-medium text-a-text truncate">{m.client_name === m.project ? m.client_name : `${m.client_name} · ${m.project}`}</p>
              <p className="text-[10px] text-a-text-muted mt-0.5 truncate">{m.label}</p>
            </div>
            <ArrowRight size={12} className="text-a-accent shrink-0" />
          </Link>
        ))}
      </div>
      <p className="text-[10px] text-a-text-muted mt-3">
        {mine.length > 5 ? `+${mine.length - 5} more · ` : ""}
        {data.waiting} waiting on clients
      </p>
    </div>
  );
}

function OverdueCard({ invoices, count }: { invoices?: RecentInvoiceRow[]; count?: number }) {
  if (!invoices || invoices.length === 0) {
    return (
      <div className="border border-a-border bg-a-card p-5 transition-all duration-300 hover:border-a-border rounded-a-md">
        <p className="text-[11px] font-semibold tracking-wider text-a-text-muted uppercase mb-3">Overdue Invoices</p>
        <p className="text-sm text-a-text-muted">No overdue invoices — all clear</p>
      </div>
    );
  }
  return (
    <div className="border border-a-red/30 bg-a-card p-5 transition-all duration-300 hover:border-a-red/30">
      <div className="flex items-center justify-between mb-3">
        <p className="text-[11px] font-semibold tracking-wider text-a-red-text uppercase">Overdue Invoices</p>
        <span className="flex items-center gap-1 text-[11px] font-semibold text-a-red-text tabular-nums">
          <AlertTriangle size={11} />
          {count}
        </span>
      </div>
      <div className="space-y-2.5">
        {invoices.map((inv) => (
          <Link
            key={inv.id}
            href="/admin/invoices"
            className="group flex items-center justify-between gap-2 border border-a-border bg-a-pressed-fill px-3 py-2.5 transition-all hover:border-a-red/30 hover:bg-a-error-tint rounded-a-md"
          >
            <div className="min-w-0">
              <p className="text-xs font-medium text-a-text truncate">{inv.client?.name || "Unknown client"}</p>
              <p className="text-[10px] text-a-text-muted tabular-nums mt-0.5">
                {inv.invoice_number} · due {formatShort(inv.due_date)}
              </p>
            </div>
            <span className="text-xs font-semibold text-a-red-text tabular-nums shrink-0">
              {getCurrencySymbol(inv.currency)}{Number(inv.total).toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}

function QuickLinksCard({ onAddLead }: { onAddLead: () => void }) {
  return (
    <div className="border border-a-border bg-a-card p-5 transition-all duration-300 hover:border-a-border rounded-a-md">
      <p className="text-[11px] font-semibold tracking-wider text-a-text-muted uppercase mb-3">Quick Actions</p>
      <div className="space-y-2">
        <button
          onClick={onAddLead}
          className="group flex w-full items-center justify-between border border-a-accent/30 bg-a-accent-soft px-3.5 py-2.5 text-xs text-a-accent transition-all hover:border-a-accent/30 hover:text-a-accent"
        >
          Add new lead
          <Plus size={12} className="text-a-accent group-hover:text-a-accent transition-colors" />
        </button>
        <Link
          href="/admin/leads"
          className="group flex items-center justify-between border border-a-border bg-a-pressed-fill px-3.5 py-2.5 text-xs text-a-text-muted transition-all hover:border-a-border hover:text-a-text rounded-a-md"
        >
          View all leads
          <ArrowRight size={12} className="text-a-text-muted group-hover:text-a-text-faint transition-colors" />
        </Link>
        <Link
          href="/admin/clients"
          className="group flex items-center justify-between border border-a-border bg-a-pressed-fill px-3.5 py-2.5 text-xs text-a-text-muted transition-all hover:border-a-border hover:text-a-text rounded-a-md"
        >
          Manage clients
          <ArrowRight size={12} className="text-a-text-muted group-hover:text-a-text-faint transition-colors" />
        </Link>
        <Link
          href="/admin/invoices"
          className="group flex items-center justify-between border border-a-border bg-a-pressed-fill px-3.5 py-2.5 text-xs text-a-text-muted transition-all hover:border-a-border hover:text-a-text rounded-a-md"
        >
          View invoices
          <ArrowRight size={12} className="text-a-text-muted group-hover:text-a-text-faint transition-colors" />
        </Link>
        <Link
          href="/admin/projects"
          className="group flex items-center justify-between border border-a-border bg-a-pressed-fill px-3.5 py-2.5 text-xs text-a-text-muted transition-all hover:border-a-border hover:text-a-text rounded-a-md"
        >
          View projects
          <ArrowRight size={12} className="text-a-text-muted group-hover:text-a-text-faint transition-colors" />
        </Link>
      </div>
    </div>
  );
}

function RecentLeadsTable({ leads }: { leads?: RecentLeadRow[] }) {
  if (!leads || leads.length === 0) {
    return (
      <div className="border border-a-border bg-a-card rounded-a-md">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-a-border">
          <h3 className="text-xs font-semibold tracking-tight text-a-text">Recent Leads</h3>
          <Link href="/admin/leads" className="text-[11px] text-a-text-faint hover:text-a-text-muted transition-colors">
            View all
          </Link>
        </div>
        <div className="px-5 py-10 text-center text-sm text-a-text-muted">No leads yet</div>
      </div>
    );
  }

  return (
    <div className="border border-a-border bg-a-card rounded-a-md">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-a-border">
        <h3 className="text-xs font-semibold tracking-tight text-a-text">Recent Leads</h3>
        <Link href="/admin/leads" className="text-[11px] text-a-text-faint hover:text-a-text-muted transition-colors">
          View all
        </Link>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-a-border">
              <th className="px-5 py-3 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase">Name</th>
              <th className="px-5 py-3 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase">Status</th>
              <th className="px-5 py-3 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase">Date</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((lead) => (
              <tr key={lead.id} className="border-b border-a-border transition-colors hover:bg-a-pressed-fill last:border-0">
                <td className="px-5 py-3">
                  <span className="text-xs text-a-text-muted">{lead.name || lead.email || "\u2014"}</span>
                </td>
                <td className="px-5 py-3">
                  <StatusBadge status={lead.status} />
                </td>
                <td className="px-5 py-3 text-[10px] text-a-text-muted tabular-nums">
                  {lead.created_at
                    ? new Date(lead.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
                    : "\u2014"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RecentClientsTable({ clients }: { clients?: RecentClientRow[] }) {
  if (!clients || clients.length === 0) {
    return (
      <div className="border border-a-border bg-a-card rounded-a-md">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-a-border">
          <h3 className="text-xs font-semibold tracking-tight text-a-text">Recent Clients</h3>
          <Link href="/admin/clients" className="text-[11px] text-a-text-faint hover:text-a-text-muted transition-colors">
            View all
          </Link>
        </div>
        <div className="px-5 py-10 text-center text-sm text-a-text-muted">No clients yet</div>
      </div>
    );
  }

  return (
    <div className="border border-a-border bg-a-card rounded-a-md">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-a-border">
        <h3 className="text-xs font-semibold tracking-tight text-a-text">Recent Clients</h3>
        <Link href="/admin/clients" className="text-[11px] text-a-text-faint hover:text-a-text-muted transition-colors">
          View all
        </Link>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-a-border">
              <th className="px-5 py-3 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase">Name</th>
              <th className="px-5 py-3 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase">Company</th>
              <th className="px-5 py-3 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase">Date</th>
            </tr>
          </thead>
          <tbody>
            {clients.map((client) => (
              <tr key={client.id} className="border-b border-a-border transition-colors hover:bg-a-pressed-fill last:border-0">
                <td className="px-5 py-3">
                  <span className="text-xs text-a-text-muted">{client.name || client.email || "\u2014"}</span>
                </td>
                <td className="px-5 py-3 text-xs text-a-text-muted">{client.company || "\u2014"}</td>
                <td className="px-5 py-3 text-[10px] text-a-text-muted tabular-nums">
                  {client.created_at
                    ? new Date(client.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
                    : "\u2014"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RecentInvoicesTable({ invoices }: { invoices?: RecentInvoiceRow[] }) {
  if (!invoices || invoices.length === 0) {
    return (
      <div className="border border-a-border bg-a-card rounded-a-md">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-a-border">
          <h3 className="text-xs font-semibold tracking-tight text-a-text">Recent Invoices</h3>
          <Link href="/admin/invoices" className="text-[11px] text-a-text-faint hover:text-a-text-muted transition-colors">
            View all
          </Link>
        </div>
        <div className="px-5 py-10 text-center text-sm text-a-text-muted">No invoices yet</div>
      </div>
    );
  }

  return (
    <div className="border border-a-border bg-a-card rounded-a-md">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-a-border">
        <h3 className="text-xs font-semibold tracking-tight text-a-text">Recent Invoices</h3>
        <Link href="/admin/invoices" className="text-[11px] text-a-text-faint hover:text-a-text-muted transition-colors">
          View all
        </Link>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-a-border">
              <th className="px-5 py-3 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase">Invoice</th>
              <th className="px-5 py-3 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase">Client</th>
              <th className="px-5 py-3 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase">Amount</th>
              <th className="px-5 py-3 text-[10px] font-semibold tracking-wider text-a-text-muted uppercase">Status</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <tr key={inv.id} className="border-b border-a-border transition-colors hover:bg-a-pressed-fill last:border-0">
                <td className="px-5 py-3 text-xs text-a-text-muted tabular-nums">{inv.invoice_number}</td>
                <td className="px-5 py-3 text-xs text-a-text-muted">{inv.client?.name || "\u2014"}</td>
                <td className="px-5 py-3 text-xs text-a-text-muted tabular-nums">
                  {getCurrencySymbol(inv.currency)}{Number(inv.total).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </td>
                <td className="px-5 py-3">
                  <StatusBadge status={inv.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}