export interface ProposalLeadRef {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
}

export interface TipTapNode {
  type?: string;
  text?: string;
  attrs?: { level?: number; href?: string };
  marks?: { type?: string; attrs?: { href?: string } }[];
  content?: TipTapNode[];
}

export interface PricingLine {
  description?: string;
  quantity?: number;
  rate?: number;
  amount?: number;
}

export interface ProposalRow {
  id: number;
  title: string | null;
  status: string | null;
  lead_id: number | null;
  content: string | TipTapNode | null;
  pricing: string | PricingLine[] | null;
  timeline: string | null;
  terms: string | null;
  currency: string | null;
  created_at: string | null;
  sent_at: string | null;
  share_token: string | null;
  lead?: ProposalLeadRef | null;
}

export interface LeadRow {
  id: number;
  name?: string | null;
  email?: string | null;
  company?: string | null;
  follow_up_at?: string | null;
  notes?: string | null;
}
