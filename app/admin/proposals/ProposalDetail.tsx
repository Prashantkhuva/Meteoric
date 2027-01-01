"use client";

import {
  Check,
  MessageCircle,
  Pencil,
  Printer,
  Receipt,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { getSiteUrl } from "@/config/site-url";
import { formatShort } from "@/lib/supabase/admin";
import { formatMoney } from "@/lib/utils";
import { ensureShareToken } from "../actions";
import { Button } from "../components/Button";
import { Crest } from "../components/Crest";
import { StatusBadge } from "../components/StatusBadge";
import { ProposalContent } from "./ProposalContent";
import type { PricingLine, ProposalRow } from "./types";

/** Older rows keep the pricing as JSON text. */
export function pricingLines(p: ProposalRow): PricingLine[] {
  if (typeof p.pricing !== "string") return p.pricing ?? [];
  try {
    return JSON.parse(p.pricing) ?? [];
  } catch {
    return [];
  }
}

const lineTotal = (l: PricingLine) =>
  l.rate ? (l.quantity ?? 1) * l.rate : (l.amount ?? 0);

export const proposalTotal = (p: ProposalRow) =>
  pricingLines(p).reduce((s, l) => s + lineTotal(l), 0);

/** The chosen proposal as a document, and what can be done with it now. */
export function ProposalDetail({
  proposal,
  onEdit,
  onSend,
  onDelete,
  onCreateInvoice,
  onStatusChange,
  sending,
  busy,
}: {
  proposal: ProposalRow;
  onEdit: (p: ProposalRow) => void;
  onSend: (id: number) => void;
  onDelete: (id: number) => void;
  onCreateInvoice: (p: ProposalRow) => void;
  onStatusChange: (id: number, status: string) => void;
  sending: number | null;
  busy: boolean;
}) {
  const { id, status, lead } = proposal;
  const lines = pricingLines(proposal);
  const answer = status === "sent" || status === "viewed";

  async function whatsapp() {
    const token =
      proposal.share_token ||
      (
        (await ensureShareToken("proposal", id)) as unknown as {
          token?: string | null;
        }
      ).token;
    const pdfUrl = token
      ? `${getSiteUrl()}/api/pdf/proposal/${id}?token=${token}`
      : "";
    window.open(
      `https://wa.me/${lead!.phone!.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(`Hi ${lead!.name}!\n\nI've sent you a proposal: ${proposal.title}\n\nView proposal:\n${pdfUrl || "Check your email for the PDF."}\n\nLet me know if you have any questions!`)}`,
      "_blank",
    );
  }

  return (
    <div>
      <article className="ad-paper p-7 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <Crest className="h-9 w-9" />
          <p className="text-sm text-a-text-muted">
            {formatShort(proposal.sent_at || proposal.created_at)}
          </p>
        </div>
        <h2 className="mt-8 text-balance break-words text-[32px] font-light leading-[1.05] tracking-[-0.045em]">
          {proposal.title || "Untitled proposal"}
        </h2>
        <p className="mt-2 text-a-text-muted">
          {lead
            ? `For ${[lead.name, lead.company].filter(Boolean).join(", ")}`
            : "No lead linked"}
        </p>
        <div className="mt-7 max-h-[420px] overflow-y-auto" tabIndex={0}>
          <ProposalContent content={proposal.content} />
          {proposal.timeline && (
            <Part title="Timeline">{proposal.timeline}</Part>
          )}
          {proposal.terms && <Part title="Terms">{proposal.terms}</Part>}
        </div>
        {lines.length > 0 && (
          <>
            <ul className="mt-6 border-t border-a-border">
              {lines.map((l, i) => (
                <li
                  key={i}
                  className="flex justify-between gap-4 border-b border-a-border py-3 last:border-0"
                >
                  <span className="min-w-0 break-words">
                    {l.description || "Item"}
                  </span>
                  <span className="shrink-0 font-medium">
                    {formatMoney(lineTotal(l), proposal.currency)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between border-t border-a-text pt-4">
              <span className="font-medium">Total</span>
              <span className="text-[30px] font-light tracking-[-0.04em]">
                {formatMoney(proposalTotal(proposal), proposal.currency)}
              </span>
            </div>
          </>
        )}
      </article>

      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        {status === "draft" && (
          <Button
            icon={Send}
            loading={sending === id}
            onClick={() => onSend(id)}
          >
            {sending === id ? "Sending" : "Send to lead"}
          </Button>
        )}
        {answer && (
          <>
            <Button
              icon={Check}
              disabled={busy}
              onClick={() => onStatusChange(id, "accepted")}
            >
              They said yes
            </Button>
            <Button
              variant="secondary"
              icon={X}
              disabled={busy}
              onClick={() => onStatusChange(id, "rejected")}
            >
              They said no
            </Button>
          </>
        )}
        <Button
          variant={status === "accepted" ? "primary" : "secondary"}
          icon={Receipt}
          onClick={() => onCreateInvoice(proposal)}
        >
          Create invoice
        </Button>
        <Button
          variant="secondary"
          icon={Pencil}
          onClick={() => onEdit(proposal)}
        >
          Edit
        </Button>
        {lead?.phone && (
          <Button variant="secondary" icon={MessageCircle} onClick={whatsapp}>
            WhatsApp
          </Button>
        )}
        <Button
          variant="secondary"
          icon={Printer}
          onClick={() => window.open(`/preview/proposal/${id}`, "_blank")}
        >
          PDF
        </Button>
      </div>
      <div className="mt-5 flex items-center justify-between border-t border-a-border pt-4">
        <StatusBadge status={status} />
        <Button
          size="sm"
          variant="ghost"
          icon={Trash2}
          onClick={() => onDelete(id)}
          className="text-a-red-text"
        >
          Delete
        </Button>
      </div>
    </div>
  );
}

function Part({ title, children }: { title: string; children: string }) {
  return (
    <section className="mt-5">
      <h3 className="font-medium">{title}</h3>
      <p className="whitespace-pre-wrap text-sm text-a-text-muted">
        {children}
      </p>
    </section>
  );
}
