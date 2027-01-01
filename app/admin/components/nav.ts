import { House, Layers, Mail, Users, Wallet } from "lucide-react";

/** The five places, the same as in the phone app. The first page of each is where the place opens. */
export const PLACES = [
  {
    label: "Home",
    icon: House,
    pages: [{ href: "/admin", label: "Home" }],
  },
  {
    label: "Leads",
    icon: Users,
    pages: [
      { href: "/admin/leads", label: "Leads" },
      { href: "/admin/follow-ups", label: "Follow-ups" },
      { href: "/admin/cal-bookings", label: "Calls" },
      { href: "/admin/search", label: "Find leads" },
      { href: "/admin/funnel", label: "Found leads" },
      { href: "/admin/decisions", label: "AI decisions" },
    ],
  },
  {
    label: "Clients",
    icon: Layers,
    pages: [
      { href: "/admin/clients", label: "Clients" },
      { href: "/admin/projects", label: "Projects" },
      { href: "/admin/reviews", label: "Reviews" },
    ],
  },
  {
    label: "Money",
    icon: Wallet,
    pages: [
      { href: "/admin/invoices", label: "Invoices" },
      { href: "/admin/proposals", label: "Proposals" },
      { href: "/admin/bank-accounts", label: "Bank accounts" },
    ],
  },
  {
    label: "Email",
    icon: Mail,
    pages: [
      { href: "/admin/compose", label: "Write" },
      { href: "/admin/sent-emails", label: "Sent" },
    ],
  },
];

export const ACCOUNT_PAGES = [
  { href: "/admin/settings", label: "Settings" },
  { href: "/admin/users", label: "Team", superadmin: true },
];

export interface NavCounts {
  /** Invoices past their due date. */
  late: number;
  /** Projects where Meteoric has the next move. */
  move: number;
}

export function placeOf(pathname: string) {
  return PLACES.find((p) => p.pages.some((page) => page.href === pathname));
}
