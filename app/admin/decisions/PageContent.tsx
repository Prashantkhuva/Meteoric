"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import {
  getDecisionsAccuracy,
  getDecisionsRecent,
  reviewDecision,
} from "../actions";
import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { PageHeader } from "../components/PageHeader";
import { ListSkeleton } from "../components/Skeleton";
import { useToast } from "../components/ToastContext";
import { formatShort } from "@/lib/supabase/admin";

const REASONS = [
  { value: "wrong_quality", label: "Wrong quality" },
  { value: "wrong_status", label: "Wrong status" },
  { value: "wrong_category", label: "Wrong category" },
  { value: "spam_label_wrong", label: "Spam wrong" },
  { value: "other", label: "Other" },
] as const;

// Each group has its own shade and its name in words.
const SHADES: Record<string, string> = {
  hot: "bg-a-accent",
  warm: "bg-a-text-muted",
  cold: "bg-a-text-faint",
  spam: "bg-a-red",
};

const plain = (v?: string | null) => (v || "").replace(/_/g, " ");
const upper = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);

function Chances({ chances }: { chances?: Record<string, number> | null }) {
  const parts = Object.keys(SHADES)
    .map((k) => [k, Number(chances?.[k]) || 0] as const)
    .filter(([, v]) => v > 0);
  if (!parts.length) return null;
  return (
    <div className="w-full max-w-[340px]">
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full">
        {parts.map(([k, v]) => (
          <span
            key={k}
            className={SHADES[k]}
            style={{ width: `${Math.min(v, 1) * 100}%` }}
          />
        ))}
      </div>
      <p className="mt-1.5 text-sm text-a-text-muted">
        {parts.map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(", ")}
      </p>
    </div>
  );
}

interface AccuracyData {
  total: number;
  reviewed: number;
  agree: number;
  disagree: number;
  avgConfidence: number | null;
}

interface DecisionRow {
  id: string;
  confidence: number;
  created_at: string;
  entity_id: string;
  model_version: string;
  source?: string;
  verdict_reason?: string | null;
  result: {
    quality?: string;
    suggested_next_status?: string;
    service_category?: string;
    probabilities?: {
      quality?: Record<string, number> | null;
    } | null;
    factors?: string[];
    usage_cost?: number | null;
  };
  status: string;
  verdict: string | null;
}

type ActionResult<T> =
  | { data: T }
  | { success: boolean }
  | { error: string; status?: number }
  | { error: string; data?: never; total?: number };

function isErrorResult<T>(
  result: ActionResult<T>,
): result is
  | { error: string; status?: number }
  | { error: string; data?: never; total?: number } {
  return "error" in result;
}

export default function DecisionsPage() {
  const [accuracy, setAccuracy] = useState<AccuracyData | null>(null);
  const [rows, setRows] = useState<DecisionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [disagreeId, setDisagreeId] = useState<string | null>(null);
  const [reasonDraft, setReasonDraft] = useState<string>("wrong_quality");
  const addToast = useToast();

  useEffect(() => {
    load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function load() {
    setLoading(true);
    const [acc, recent] = await Promise.all([
      getDecisionsAccuracy(),
      getDecisionsRecent(),
    ]);
    if (isErrorResult(acc)) addToast(acc.error, "error");
    else setAccuracy(acc.data ?? null);
    if (isErrorResult(recent)) addToast(recent.error, "error");
    else setRows(recent.data || []);
    setLoading(false);
  }

  async function handleReview(
    id: string,
    verdict: "agree" | "disagree",
    reason?: string,
  ) {
    setReviewingId(id);
    const res = await reviewDecision(
      id,
      verdict,
      verdict === "disagree" ? reason || reasonDraft : null,
    );
    setReviewingId(null);
    setDisagreeId(null);
    if (isErrorResult(res)) {
      addToast(res.error, "error");
      return;
    }
    addToast(
      verdict === "agree" ? "Marked as right" : "Marked as wrong",
      "success",
    );
    load();
  }

  const agreement =
    accuracy && accuracy.reviewed > 0
      ? Math.round((accuracy.agree / accuracy.reviewed) * 100)
      : null;

  if (loading && !rows.length) return <ListSkeleton />;

  return (
    <div className="p-5 lg:px-11 lg:py-8">
      <PageHeader
        title="AI decisions"
        subtitle="The AI guesses how good each new lead is. It changes nothing by itself; you say if the guess was right."
      />

      {rows.length === 0 && !accuracy?.total ? (
        <EmptyState
          title="No guesses yet"
          hint="Turn on AI_DECISIONS_ENABLED. The next new lead gets the first one."
        />
      ) : (
        <>
          <dl className="flex flex-wrap gap-x-14 gap-y-5">
            {[
              ["Guesses", accuracy?.total ?? 0],
              ["Checked by you", accuracy?.reviewed ?? 0],
              ["Right", agreement == null ? "None yet" : `${agreement}%`],
              [
                "How sure it is",
                accuracy?.avgConfidence == null
                  ? "None yet"
                  : `${Math.round(accuracy.avgConfidence * 100)}%`,
              ],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-a-text-muted">{label}</dt>
                <dd className="text-[32px] font-light tracking-[-0.045em]">
                  {value}
                </dd>
              </div>
            ))}
          </dl>

          <ul className="mt-8 border-t border-a-border">
            {rows.map((row) => {
              const r = row.result || {};
              return (
                <li
                  key={row.id}
                  className="grid items-start gap-x-8 gap-y-4 border-b border-a-border py-5 lg:grid-cols-[1.1fr_1.3fr_auto]"
                >
                  <div>
                    <p className="text-lg">
                      {upper(r.quality || "cold")} lead{" "}
                      <Link
                        href={`/admin/leads?id=${row.entity_id}`}
                        className="text-a-text-muted underline underline-offset-4 hover:text-a-text"
                      >
                        #{row.entity_id}
                      </Link>
                    </p>
                    <p className="mb-3 text-sm text-a-text-muted">
                      {[
                        r.service_category && plain(r.service_category),
                        r.suggested_next_status &&
                          `next: ${plain(r.suggested_next_status)}`,
                        row.source === "rules" ? "by fixed rules" : "by AI",
                        formatShort(row.created_at),
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                    <Chances chances={r.probabilities?.quality} />
                  </div>
                  <ul className="space-y-1 text-sm text-a-text-muted">
                    {(r.factors ?? []).map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                  <div className="flex flex-wrap items-center gap-2 lg:min-w-[250px] lg:justify-end">
                    {row.verdict ? (
                      <>
                        <span className="text-sm">
                          {row.verdict === "agree" ? "Right" : "Wrong"}
                          {row.verdict !== "agree" &&
                            row.verdict_reason &&
                            `, ${plain(row.verdict_reason)}`}
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={reviewingId === row.id}
                          onClick={() =>
                            handleReview(
                              row.id,
                              row.verdict === "agree" ? "disagree" : "agree",
                            )
                          }
                        >
                          Change
                        </Button>
                      </>
                    ) : disagreeId === row.id ? (
                      <>
                        <select
                          aria-label="What was wrong"
                          value={reasonDraft}
                          onChange={(e) => setReasonDraft(e.target.value)}
                          className="h-9 rounded-full bg-a-overlay px-3.5 text-sm outline-none [color-scheme:dark]"
                        >
                          {REASONS.map((x) => (
                            <option key={x.value} value={x.value}>
                              {x.label}
                            </option>
                          ))}
                        </select>
                        <Button
                          size="sm"
                          loading={reviewingId === row.id}
                          onClick={() =>
                            handleReview(row.id, "disagree", reasonDraft)
                          }
                        >
                          Save
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDisagreeId(null)}
                        >
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={Check}
                          loading={reviewingId === row.id}
                          onClick={() => handleReview(row.id, "agree")}
                        >
                          Right
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={X}
                          disabled={reviewingId === row.id}
                          onClick={() => setDisagreeId(row.id)}
                        >
                          Wrong
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
