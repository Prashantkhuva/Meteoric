"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import {
  getReviewsPaginated,
  updateReviewStatus,
  toggleReviewVerified,
  deleteReview,
} from "../actions";
import { Pagination } from "../components/Pagination";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { StatusBadge } from "../components/StatusBadge";
import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { IconButton } from "../components/IconButton";
import { PageHeader } from "../components/PageHeader";
import { Mark } from "../components/Row";
import { ListSkeleton } from "../components/Skeleton";
import { initials } from "@/lib/client-color";
import { formatShort } from "@/lib/supabase/admin";
import { Toolbar, FilterChip } from "../components/Toolbar";
import { useToast } from "../components/ToastContext";
import { useShortcuts } from "@/hooks/useShortcuts";
import { BadgeCheck, Check, Star, Trash2, Undo2, X } from "lucide-react";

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

function Stars({ count }: { count: number }) {
  return (
    <span
      role="img"
      aria-label={`${count} out of 5 stars`}
      className="inline-flex gap-0.5"
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          size={16}
          className={
            n <= count ? "fill-current text-a-text" : "text-a-text-faint"
          }
        />
      ))}
    </span>
  );
}

export default function ReviewsPageContent() {
  const addToast = useToast();
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useShortcuts(
    useMemo(
      () => ({
        "/": () => searchRef.current?.focus(),
      }),
      [],
    ),
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true); // eslint-disable-line react-hooks/set-state-in-effect
    getReviewsPaginated({
      page,
      pageSize: PAGE_SIZE,
      status: statusFilter || undefined,
      search: search || undefined,
      col: "created_at",
      dir: "desc",
    }).then((rawRes) => {
      const res = rawRes as { data: ReviewRow[]; total: number };
      if (!cancelled) {
        setReviews(res.data);
        setTotal(res.total);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [page, statusFilter, search]);

  async function handleStatusChange(id: number, newStatus: string) {
    const res = await updateReviewStatus(id, newStatus);
    if (res?.error) {
      addToast(res.error, "error");
      return;
    }
    setReviews((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: newStatus } : r)),
    );
    addToast(`Review ${newStatus}`, "success");
  }

  async function handleVerifiedToggle(id: number, current: boolean) {
    const res = await toggleReviewVerified(id, !current);
    if (res?.error) {
      addToast(res.error, "error");
      return;
    }
    setReviews((prev) =>
      prev.map((r) => (r.id === id ? { ...r, is_verified: !current } : r)),
    );
    addToast(
      !current ? "Marked as verified" : "Verification removed",
      "success",
    );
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

  if (loading && !reviews.length && !search && !statusFilter)
    return <ListSkeleton />;

  return (
    <div className="p-5 lg:px-11 lg:py-8">
      <PageHeader title="Reviews" />
      <Toolbar
        search={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchRef={searchRef}
      >
        {statusFilters.map((f) => (
          <FilterChip
            key={f.value}
            active={statusFilter === f.value}
            onClick={() => {
              setStatusFilter(f.value);
              setPage(1);
            }}
          >
            {f.label}
          </FilterChip>
        ))}
      </Toolbar>

      {reviews.length === 0 && !loading ? (
        <EmptyState
          title={search || statusFilter ? "No reviews match" : "No reviews yet"}
          hint={
            search || statusFilter
              ? "Try another search or filter."
              : "When a client writes one, you decide here if it goes on the website."
          }
        />
      ) : (
        <div
          className={`mt-7 transition-opacity duration-200 ${loading ? "pointer-events-none opacity-40" : ""}`}
        >
          <ul className="grid gap-4 xl:grid-cols-2">
            {reviews.map((r) => (
              <li
                key={r.id}
                className="flex flex-col rounded-a-lg bg-a-card p-6 sm:p-7"
              >
                <div className="flex items-center justify-between gap-4">
                  <Stars count={r.rating} />
                  <StatusBadge status={r.status} />
                </div>
                <p className="mt-5 flex-1 whitespace-pre-wrap text-pretty text-lg leading-relaxed">
                  {r.content}
                </p>
                <div className="mt-6 flex items-center gap-3.5">
                  <Mark>{initials(r.name)}</Mark>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate font-medium">
                      {r.name}
                      {r.is_verified && (
                        <BadgeCheck
                          size={17}
                          className="shrink-0"
                          aria-label="Checked client"
                        />
                      )}
                    </p>
                    <p className="truncate text-sm text-a-text-muted">
                      {[r.company, r.email, formatShort(r.created_at)]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </div>
                </div>
                <div className="mt-5 flex flex-wrap gap-2 border-t border-a-border pt-4">
                  {r.status === "pending" ? (
                    <>
                      <Button
                        size="sm"
                        icon={Check}
                        onClick={() => handleStatusChange(r.id, "approved")}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={X}
                        onClick={() => handleStatusChange(r.id, "rejected")}
                      >
                        Reject
                      </Button>
                    </>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={Undo2}
                      onClick={() => handleStatusChange(r.id, "pending")}
                    >
                      Back to pending
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-pressed={r.is_verified}
                    icon={BadgeCheck}
                    onClick={() => handleVerifiedToggle(r.id, r.is_verified)}
                  >
                    {r.is_verified
                      ? "Remove check mark"
                      : "Mark as real client"}
                  </Button>
                  <IconButton
                    onClick={() => setConfirmDelete(r.id)}
                    icon={Trash2}
                    label={`Delete the review by ${r.name}`}
                    className="ml-auto"
                  />
                </div>
              </li>
            ))}
          </ul>
          <Pagination
            current={page}
            total={total}
            pageSize={PAGE_SIZE}
            loading={loading}
            onChange={setPage}
          />
        </div>
      )}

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
