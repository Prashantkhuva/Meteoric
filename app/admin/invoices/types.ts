import type { InvoicePayment } from "@/lib/invoice-balance";
import type { LineItem } from "../components/LineItems";

export interface InvoiceRow {
  id: number;
  invoice_number?: string | null;
  status?: string | null;
  currency?: string | null;
  total?: number | string | null;
  due_date?: string | null;
  sent_at?: string | null;
  paid_at?: string | null;
  created_at?: string | null;
  share_token?: string | null;
  client_id?: number | string | null;
  project_id?: number | string | null;
  bank_account_id?: number | string | null;
  tax?: number | string | null;
  subtotal?: number | string | null;
  notes?: string | null;
  terms?: string | null;
  items?: LineItem[] | null;
  /** Recorded payments, newest first, with what came in and what is still owed. */
  payments?: InvoicePayment[] | null;
  received?: number;
  balance?: number;
  client?: {
    name?: string | null;
    email?: string | null;
    phone?: string | null;
    company?: string | null;
  } | null;
  proposal?: { id?: number | string; title?: string | null } | null;
}

export interface PaymentInput {
  amount: number;
  paidAt: string;
  method?: string;
}

export interface ClientRow {
  id: number | string;
  name?: string | null;
  email?: string | null;
  company?: string | null;
  phone?: string | null;
}

export interface ProjectOption {
  id: number;
  name: string;
  client_id: number | null;
  status: string;
}

export interface BankAccountRow {
  id: number | string;
  label?: string | null;
  bank_name?: string | null;
  currency?: string | null;
}
