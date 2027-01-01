import { cn } from "@/lib/utils";

const OLD_MAP: Record<string, string> = {
  new: "inquiry",
  contacted: "discovery",
  qualified: "proposal",
  won: "completed",
};

/** Text colour, and whether the dot is hollow (nothing is happening yet, or it is over). */
type Tone = { text: string; hollow?: boolean };

const TONES: Record<"neutral" | "accent" | "amber" | "emerald" | "red", Tone> =
  {
    neutral: { text: "text-a-text-muted", hollow: true },
    accent: { text: "text-a-text" },
    amber: { text: "text-a-amber-text" },
    emerald: { text: "text-a-emerald-text" },
    red: { text: "text-a-red-text" },
  };

const colors: Record<string, Tone> = {
  inquiry: TONES.neutral,
  discovery: TONES.accent,
  proposal: TONES.amber,
  in_progress: TONES.accent,
  completed: TONES.emerald,
  lost: TONES.red,
  onboarding: TONES.amber,
  active: TONES.emerald,
  at_risk: TONES.amber,
  inactive: TONES.neutral,
  churned: TONES.red,
  draft: TONES.neutral,
  sent: TONES.amber,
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
  in_progress: "In progress",
  completed: "Completed",
  lost: "Lost",
  onboarding: "Onboarding",
  active: "Active",
  at_risk: "At risk",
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
  on_hold: "On hold",
  pending: "Pending",
  approved: "Approved",
};

function label(status: string) {
  return labels[OLD_MAP[status] || status] || status;
}

function Badge({
  tone,
  children,
  className,
}: {
  tone: Tone;
  children: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 text-sm font-medium whitespace-nowrap",
        tone.text,
        className,
      )}
    >
      <span
        className={cn(
          "h-[7px] w-[7px] shrink-0 rounded-full",
          tone.hollow ? "ring-[1.5px] ring-current ring-inset" : "bg-current",
        )}
      />
      {children}
    </span>
  );
}

export function StatusBadge({
  status,
  className,
}: {
  status?: string | null;
  className?: string;
}) {
  return (
    <Badge tone={resolve(status as string)} className={className}>
      {label(status as string)}
    </Badge>
  );
}

export function BookingStatusBadge({
  status,
  className,
}: {
  status?: string | null;
  className?: string;
}) {
  const s = (status || "PENDING").toUpperCase();
  const tone =
    s === "ACCEPTED"
      ? TONES.emerald
      : s === "CANCELLED"
        ? TONES.red
        : TONES.amber;
  return (
    <Badge tone={tone} className={className}>
      {s[0] + s.slice(1).toLowerCase()}
    </Badge>
  );
}
