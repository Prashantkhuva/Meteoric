import { cn } from "@/lib/utils";

const OLD_MAP: Record<string, string> = {
  new: "inquiry",
  contacted: "discovery",
  qualified: "proposal",
  won: "completed",
};

type Tone = { bg: string; text: string; dot: string };

const TONES: Record<"neutral" | "accent" | "sky" | "amber" | "emerald" | "red" | "violet", Tone> = {
  neutral: { bg: "bg-a-overlay", text: "text-a-text-muted", dot: "bg-a-text-faint" },
  accent: { bg: "bg-a-info-tint", text: "text-a-accent", dot: "bg-a-accent" },
  sky: { bg: "bg-a-sky-tint", text: "text-[color-mix(in_oklab,var(--a-sky),black_30%)]", dot: "bg-a-sky" },
  amber: { bg: "bg-a-amber-tint", text: "text-[color-mix(in_oklab,var(--a-amber),black_30%)]", dot: "bg-a-amber" },
  emerald: { bg: "bg-a-success-tint", text: "text-[color-mix(in_oklab,var(--a-emerald),black_30%)]", dot: "bg-a-emerald" },
  red: { bg: "bg-a-error-tint", text: "text-[color-mix(in_oklab,var(--a-red),black_30%)]", dot: "bg-a-red" },
  violet: { bg: "bg-a-violet-tint", text: "text-[color-mix(in_oklab,var(--a-violet),black_30%)]", dot: "bg-a-violet" },
};

const colors: Record<string, Tone> = {
  inquiry: TONES.accent,
  discovery: TONES.sky,
  proposal: TONES.amber,
  in_progress: TONES.accent,
  completed: TONES.accent,
  lost: TONES.red,
  onboarding: TONES.sky,
  active: TONES.accent,
  at_risk: TONES.amber,
  inactive: TONES.neutral,
  churned: TONES.red,
  draft: TONES.neutral,
  sent: TONES.sky,
  viewed: TONES.amber,
  accepted: TONES.emerald,
  rejected: TONES.red,
  partial: TONES.amber,
  paid: TONES.emerald,
  overdue: TONES.red,
  cancelled: TONES.neutral,
  planning: TONES.neutral,
  review: TONES.amber,
  on_hold: TONES.amber,
  pending: TONES.amber,
  approved: TONES.emerald,
};

function resolve(status: string) {
  return colors[OLD_MAP[status] || status] || TONES.neutral;
}

const labels: Record<string, string> = {
  inquiry: "Inquiry",
  discovery: "Discovery",
  proposal: "Proposal",
  in_progress: "In Progress",
  completed: "Completed",
  lost: "Lost",
  onboarding: "Onboarding",
  active: "Active",
  at_risk: "At Risk",
  inactive: "Inactive",
  churned: "Churned",
  draft: "Draft",
  sent: "Sent",
  viewed: "Viewed",
  accepted: "Accepted",
  rejected: "Rejected",
  partial: "Partly paid",
  paid: "Paid",
  overdue: "Overdue",
  cancelled: "Cancelled",
  planning: "Planning",
  review: "Review",
  on_hold: "On Hold",
  pending: "Pending",
  approved: "Approved",
};

function label(status: string) {
  return labels[OLD_MAP[status] || status] || status;
}

export function StatusBadge({ status, className }: { status?: string | null; className?: string }) {
  const s = resolve(status as string);
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium", s.bg, s.text, className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", s.dot)} />
      <span>{label(status as string)}</span>
    </span>
  );
}

export function BookingStatusBadge({ status, className }: { status?: string | null; className?: string }) {
  const s = (status || "PENDING").toUpperCase();
  const tone = s === "ACCEPTED" ? TONES.emerald : s === "CANCELLED" ? TONES.red : TONES.amber;
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium", tone.bg, tone.text, className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", tone.dot)} />
      {s}
    </span>
  );
}
