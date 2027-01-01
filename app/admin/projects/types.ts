export interface ProjectRow {
  id: number;
  name: string;
  status: string;
  client_id: number | null;
  description: string | null;
  budget: number | string | null;
  currency: string | null;
  deadline: string | null;
  start_date: string | null;
  services: any;
  notes: string | null;
  created_at: string;
  client?: {
    name: string;
    company?: string | null;
    email?: string | null;
  } | null;
}

export interface ClientRow {
  id: number;
  name: string;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
}

export const projectStatuses = [
  { value: "planning", label: "Planning" },
  { value: "in_progress", label: "In progress" },
  { value: "review", label: "Review" },
  { value: "completed", label: "Completed" },
  { value: "on_hold", label: "On hold" },
  { value: "cancelled", label: "Cancelled" },
];

/** Older rows keep the services as a JSON list. */
export function displayServices(val: any): string {
  if (!val) return "";
  if (typeof val === "string" && val.startsWith("[")) {
    try {
      return JSON.parse(val).join(", ");
    } catch {
      return val;
    }
  }
  if (Array.isArray(val)) return val.join(", ");
  return val;
}
