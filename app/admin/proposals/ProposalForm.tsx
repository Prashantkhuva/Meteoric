"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { cn, formatMoney, getCurrencySymbol } from "@/lib/utils";
import { generateProposalDraft } from "../actions";
import { Button } from "../components/Button";
import { Labelled, lineClass } from "../components/FormField";
import { LineItems, filledItems, type LineItem } from "../components/LineItems";
import { PageHeader } from "../components/PageHeader";
import { RichEditor } from "../components/RichEditor";
import { useToast } from "../components/ToastContext";
import { pricingLines } from "./ProposalDetail";
import type { LeadRow, PricingLine, ProposalRow } from "./types";

const CURRENCIES = ["USD", "EUR", "GBP", "INR", "AED"];

const toItems = (lines: PricingLine[]): LineItem[] =>
  lines.map((p) => ({
    description: p.description || "",
    quantity: p.quantity || 1,
    rate: p.rate || p.amount || 0,
  }));

export function ProposalForm({
  onClose,
  onSubmit,
  leads,
  proposal,
  initialLeadId,
}: {
  onClose: () => void;
  onSubmit: (formData: FormData) => void | Promise<void>;
  leads: LeadRow[];
  proposal?: ProposalRow | null;
  initialLeadId?: string;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [content, setContent] = useState(proposal?.content ?? null);
  const [draftCount, setDraftCount] = useState(0); // remounts the editor so an AI draft shows up in it
  const [title, setTitle] = useState(proposal?.title || "");
  const [timeline, setTimeline] = useState(proposal?.timeline || "");
  const [terms, setTerms] = useState(proposal?.terms || "");
  const [leadId, setLeadId] = useState(
    String(proposal?.lead_id || initialLeadId || ""),
  );
  const [items, setItems] = useState<LineItem[]>(() =>
    proposal ? toItems(pricingLines(proposal)) : [],
  );
  const [currency, setCurrency] = useState(proposal?.currency || "USD");
  const addToast = useToast();

  async function generate() {
    setGenerating(true);
    try {
      const draft = (await generateProposalDraft(leadId)) as unknown as {
        error?: string;
        title?: string | null;
        timeline?: string | null;
        terms?: string | null;
        content?: string | null;
        pricing?: PricingLine[] | null;
      };
      if (draft.error) throw new Error(draft.error);
      setTitle(draft.title || "");
      setTimeline(draft.timeline || "");
      setTerms(draft.terms || "");
      if (draft.content) {
        setContent(draft.content);
        setDraftCount((n) => n + 1);
      }
      if (draft.pricing) setItems(toItems(draft.pricing));
    } catch (err) {
      addToast(
        (err as Error)?.message || "The draft could not be written.",
        "error",
      );
    }
    setGenerating(false);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    const fd = new FormData(e.currentTarget);
    fd.set("content", JSON.stringify(content));
    const filled = filledItems(items);
    if (filled.length) fd.set("pricing", JSON.stringify(filled));
    fd.set("currency", currency);
    if (proposal) fd.set("id", String(proposal.id));
    await onSubmit(fd);
    setSubmitting(false);
  }

  const total = filledItems(items).reduce((s, i) => s + i.quantity * i.rate, 0);

  return (
    <form onSubmit={handleSubmit} className="p-5 lg:px-11 lg:py-8">
      <PageHeader
        title={proposal ? "Edit proposal" : "New proposal"}
        actions={
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              {proposal ? "Save changes" : "Save draft"}
            </Button>
          </>
        }
      />
      <div className="max-w-[860px] space-y-8">
        <div className="flex flex-wrap items-end gap-4">
          <div className="min-w-[240px] flex-1">
            <Labelled label="Lead">
              <select
                name="lead_id"
                value={leadId}
                onChange={(e) => setLeadId(e.target.value)}
                className={lineClass}
              >
                <option value="">No lead linked</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {[l.name, l.company].filter(Boolean).join(", ")}
                  </option>
                ))}
              </select>
            </Labelled>
          </div>
          {!proposal && (
            <Button
              variant="secondary"
              icon={Sparkles}
              loading={generating}
              disabled={!leadId}
              onClick={generate}
            >
              {generating ? "Writing" : "Write a first draft"}
            </Button>
          )}
        </div>
        <Labelled label="Title">
          <input
            name="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Catalogue website for your pumps"
            required
            className={cn(
              lineClass,
              "text-[26px] font-light tracking-[-0.03em]",
            )}
          />
        </Labelled>
        <div>
          <p className="mb-2 text-sm text-a-text-muted">What you propose</p>
          <RichEditor
            key={draftCount}
            content={content}
            onChange={setContent}
            placeholder="Start writing your proposal"
          />
        </div>
        <div>
          <LineItems
            label="Prices"
            placeholder="Design"
            currency={currency}
            items={items}
            onChange={setItems}
          />
          {total > 0 && (
            <p className="mt-4 text-[27px] font-light tracking-[-0.045em]">
              {formatMoney(total, currency)}
            </p>
          )}
        </div>
        <div className="grid gap-7 sm:grid-cols-[160px_1fr]">
          <Labelled label="Currency">
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className={lineClass}
            >
              {[...new Set([currency, ...CURRENCIES])].map((c) => (
                <option key={c} value={c}>
                  {[getCurrencySymbol(c), c]
                    .filter((x, i, all) => all.indexOf(x) === i)
                    .join(" ")}
                </option>
              ))}
            </select>
          </Labelled>
          <Labelled label="Timeline">
            <input
              name="timeline"
              value={timeline}
              onChange={(e) => setTimeline(e.target.value)}
              placeholder="4 to 6 weeks from the start"
              className={lineClass}
            />
          </Labelled>
        </div>
        <Labelled label="Terms">
          <textarea
            name="terms"
            rows={3}
            value={terms}
            onChange={(e) => setTerms(e.target.value)}
            placeholder="When to pay, how many rounds of changes."
            className={cn(lineClass, "resize-none")}
          />
        </Labelled>
      </div>
    </form>
  );
}
