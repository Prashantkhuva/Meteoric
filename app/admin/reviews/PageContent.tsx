"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { getReviewsPaginated, updateReviewStatus, toggleReviewVerified, deleteReview } from "../actions";
import { Pagination } from "../components/Pagination";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { StatusBadge } from "../components/StatusBadge";
import { Toolbar, FilterChip, ClearFiltersButton } from "../components/Toolbar";
import { useToast } from "../components/ToastContext";
import { useShortcuts } from "@/hooks/useShortcuts";
import { Star, Check, X, Trash2, ChevronUp, ChevronDown, BadgeCheck } from "lucide-react";

const PAGE_SIZE = 15;

interface ReviewRow {
  id: number;
  name: string;
  email: string | null;
  company: string | null;
  rating: number;
  content: string;
  status: string;
  is_verified: boolean;
  created_at: string;
}

const statusFilters = [
  { value: "", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

function formatDate(dateStr: string | null | undefined) {
  if (!dateStr) return "";
  return new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function Stars({ count }: { count: number }) {
  return (
    <span className="inline-flex gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <Star key={s} size={12} className={s <= count ? "text-a-amber-text fill-amber-400" : "text-a-text-faint"} />
      ))}
    </span>
  );
}

function SortIcon({ column, col, dir }: { column: string; col: string; dir: string }) {
  if (col !== column) return null;
  return dir === "asc" ? <ChevronUp size={11} className="inline ml-0.5 text-a-accent" /> : <ChevronDown size={11} className="inline ml-0.5 text-a-accent" />;
}

export default function ReviewsPageContent() {
  const addToast = useToast();
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortCol, setSortCol] = useState("created_at");
  const [sortDir, setSortDir] = useState("desc");
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useShortcuts(
    useMemo(() => ({
      "/": () => searchRef.current?.focus(),
    }), [])
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true); // eslint-disable-line react-hooks/set-state-in-effect
    getReviewsPaginated({ page, pageSize: PAGE_SIZE, status: statusFilter || undefined, search: search || undefined, col: sortCol, dir: sortDir }).then((rawRes) => {
      const res = rawRes as { data: ReviewRow[]; total: number };
      if (!cancelled) {
        setReviews(res.data);
        setTotal(res.total);
        setLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [page, statusFilter, search, sortCol, sortDir]);

  function handleSort(col: string) {
    if (sortCol === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(col);
      setSortDir("desc");
    }
    setPage(1);
  }

  async function handleStatusChange(id: number, newStatus: string) {
    const res = await updateReviewStatus(id, newStatus);
    if (res?.error) {
      addToast(res.error, "error");
      return;
    }
    setReviews((prev) => prev.map((r) => (r.id === id ? { ...r, status: newStatus } : r)));
    addToast(`Review ${newStatus}`, "success");
  }

  async function handleVerifiedToggle(id: number, current: boolean) {
    const res = await toggleReviewVerified(id, !current);
    if (res?.error) {
      addToast(res.error, "error");
      return;
    }
    setReviews((prev) => prev.map((r) => (r.id === id ? { ...r, is_verified: !current } : r)));
    addToast(!current ? "Marked as verified" : "Verification removed", "success");
  }

  async function handleDelete() {
    if (!confirmDelete) return;
    setIsDeleting(true);
    const res = await deleteReview(confirmDelete);
    setIsDeleting(false);
    setConfirmDelete(null);
    if (res?.error) {
      addToast(res.error, "error");
      return;
    }
    setReviews((prev) => prev.filter((r) => r.id !== confirmDelete));
    setTotal((t) => t - 1);
    addToast("Review deleted", "success");
  }

  return (
    <div className="p-5 lg:p-8 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-a-text">Reviews</h1>
          <p className="text-sm text-a-text-muted mt-1">{total} total</p>
        </div>
      </div>

      {/* Toolbar */}
      <Toolbar
        search={search}
        onSearchChange={(v) => { setSearch(v); setPage(1); }}
        searchRef={searchRef}
      >
        {statusFilters.map((f) => (
          <FilterChip
            key={f.value}
            active={statusFilter === f.value}
            onClick={() => { setStatusFilter(f.value); setPage(1); }}
          >
            {f.label}
          </FilterChip>
        ))}
        {(statusFilter || search) && (
          <ClearFiltersButton onClick={() => { setStatusFilter(""); setSearch(""); setPage(1); }} />
        )}
      </Toolbar>

      {/* Desktop Table */}
      <div className="hidden sm:block rounded-xl border border-a-border bg-a-pressed-fill overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-a-border text-[10px] uppercase tracking-[0.12em] text-a-text-muted">
              <th className="text-left px-5 py-3 font-medium cursor-pointer hover:text-a-text-muted" onClick={() => handleSort("name")}>
                Name <SortIcon column="name" col={sortCol} dir={sortDir} />
              </th>
              <th className="text-left px-5 py-3 font-medium">Rating</th>
              <th className="text-left px-5 py-3 font-medium cursor-pointer hover:text-a-text-muted" onClick={() => handleSort("created_at")}>
                Date <SortIcon column="created_at" col={sortCol} dir={sortDir} />
              </th>
              <th className="text-left px-5 py-3 font-medium">Status</th>
              <th className="text-right px-5 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-5 py-12 text-center">
                <div className="flex items-center justify-center gap-2 text-a-text-muted">
                  <div className="h-4 w-4 animate-spin rounded-full border border-a-border border-t-a-accent" />
                  <span className="text-sm">Loading reviews...</span>
                </div>
              </td></tr>
            ) : reviews.length === 0 ? (
              <tr><td colSpan={5} className="px-5 py-12 text-center text-a-text-muted">No reviews found</td></tr>
            ) : (
              reviews.map((r) => (
                <tr key={r.id} className="border-b border-a-border hover:bg-a-pressed-fill transition-colors">
                  <td className="px-5 py-3">
                    <div>
                      <p className="text-a-text font-medium flex items-center gap-1.5">
                        {r.name}
                        {r.is_verified && <BadgeCheck size={13} className="text-a-accent shrink-0" />}
                      </p>
                      <p className="text-a-text-muted text-xs">{r.email}</p>
                      {r.company && <p className="text-a-text-muted text-xs">{r.company}</p>}
                    </div>
                  </td>
                  <td className="px-5 py-3"><Stars count={r.rating} /></td>
                  <td className="px-5 py-3 text-a-text-muted text-xs">{formatDate(r.created_at)}</td>
                  <td className="px-5 py-3"><StatusBadge status={r.status} /></td>
                  <td className="px-5 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {r.status === "pending" && (
                        <>
                          <button
                            onClick={() => handleStatusChange(r.id, "approved")}
                            className="p-1.5 rounded-lg text-a-emerald-text hover:text-a-emerald-text hover:bg-a-success-tint transition-colors"
                            title="Approve"
                          >
                            <Check size={14} />
                          </button>
                          <button
                            onClick={() => handleStatusChange(r.id, "rejected")}
                            className="p-1.5 rounded-lg text-a-red-text hover:text-a-red-text hover:bg-a-error-tint transition-colors"
                            title="Reject"
                          >
                            <X size={14} />
                          </button>
                        </>
                      )}
                      {r.status === "approved" && (
                        <button
                          onClick={() => handleStatusChange(r.id, "pending")}
                          className="p-1.5 rounded-lg text-a-amber-text hover:text-a-amber-text hover:bg-a-amber-tint transition-colors text-xs"
                          title="Revoke approval"
                        >
                          Undo
                        </button>
                      )}
                      {r.status === "rejected" && (
                        <button
                          onClick={() => handleStatusChange(r.id, "pending")}
                          className="p-1.5 rounded-lg text-a-amber-text hover:text-a-amber-text hover:bg-a-amber-tint transition-colors text-xs"
                          title="Reconsider"
                        >
                          Undo
                        </button>
                      )}
                      <button
                        onClick={() => handleVerifiedToggle(r.id, r.is_verified)}
                        className={`p-1.5 rounded-lg transition-colors ${r.is_verified ? "text-a-accent hover:text-a-accent hover:bg-a-accent-soft" : "text-a-text-faint hover:text-a-accent hover:bg-a-accent-soft"}`}
                        title={r.is_verified ? "Remove verification" : "Mark as verified client"}
                      >
                        <BadgeCheck size={14} />
                      </button>
                      <button
                        onClick={() => setConfirmDelete(r.id)}
                        className="p-1.5 rounded-lg text-a-text-muted hover:text-a-red-text hover:bg-a-error-tint transition-colors"
                        title="Delete"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <Pagination current={page} total={total} pageSize={PAGE_SIZE} loading={loading} onChange={setPage} />
      </div>

      {/* Mobile Cards */}
      <div className="sm:hidden space-y-3">
        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-a-text-muted">
            <div className="h-4 w-4 animate-spin rounded-full border border-a-border border-t-a-accent" />
            <span className="text-sm">Loading reviews...</span>
          </div>
        ) : reviews.length === 0 ? (
          <div className="py-12 text-center text-a-text-muted text-sm">No reviews found</div>
        ) : (
          reviews.map((r) => (
            <div key={r.id} className="rounded-xl border border-a-border bg-a-card shadow-a-card p-4">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div>
                  <p className="text-a-text font-medium text-sm flex items-center gap-1.5">
                    {r.name}
                    {r.is_verified && <BadgeCheck size={13} className="text-a-accent shrink-0" />}
                  </p>
                  <p className="text-a-text-muted text-xs">{r.email}</p>
                </div>
                <StatusBadge status={r.status} />
              </div>
              <div className="flex items-center gap-3 mb-2">
                <Stars count={r.rating} />
                <span className="text-a-text-muted text-xs">{formatDate(r.created_at)}</span>
              </div>
              {expanded === r.id ? (
                <p className="text-a-text-muted text-xs leading-relaxed mb-3">{r.content}</p>
              ) : (
                <p className="text-a-text-muted text-xs leading-relaxed mb-3 line-clamp-2">{r.content}</p>
              )}
              {r.content?.length > 100 && (
                <button onClick={() => setExpanded(expanded === r.id ? null : r.id)} className="text-a-accent text-xs hover:text-a-accent mb-3">
                  {expanded === r.id ? "Show less" : "Read more"}
                </button>
              )}
              <div className="flex items-center gap-2 pt-2 border-t border-a-border">
                {r.status === "pending" && (
                  <>
                    <button onClick={() => handleStatusChange(r.id, "approved")} className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-a-success-tint text-a-emerald-text text-xs font-medium hover:bg-a-success-tint transition-colors">
                      <Check size={12} /> Approve
                    </button>
                    <button onClick={() => handleStatusChange(r.id, "rejected")} className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-a-error-tint text-a-red-text text-xs font-medium hover:bg-a-error-tint transition-colors">
                      <X size={12} /> Reject
                    </button>
                  </>
                )}
                {(r.status === "approved" || r.status === "rejected") && (
                  <button onClick={() => handleStatusChange(r.id, "pending")} className="px-3 py-1.5 rounded-lg bg-a-amber-tint text-a-amber-text text-xs font-medium hover:bg-a-amber-tint transition-colors">
                    Reset to Pending
                  </button>
                )}
                <button onClick={() => handleVerifiedToggle(r.id, r.is_verified)} className={`p-1.5 rounded-lg transition-colors ${r.is_verified ? "text-a-accent bg-a-accent-soft" : "text-a-text-faint hover:text-a-accent hover:bg-a-accent-soft"}`} title={r.is_verified ? "Remove verification" : "Mark as verified"}>
                  <BadgeCheck size={14} />
                </button>
                <button onClick={() => setConfirmDelete(r.id)} className="p-1.5 rounded-lg text-a-text-muted hover:text-a-red-text hover:bg-a-error-tint transition-colors">
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <ConfirmDialog
        open={!!confirmDelete}
        title="Delete review"
        message="This will permanently remove this review. This action cannot be undone."
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(null)}
        destructive
        loading={isDeleting}
      />
    </div>
  );
}
