"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import type { ReactNode } from "react";

interface ConfirmDialogProps {
  open: boolean;
  title?: string;
  message?: ReactNode;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  destructive?: boolean;
  loading?: boolean;
}

export function ConfirmDialog({ open, title, message, confirmLabel, onConfirm, onCancel, destructive, loading }: ConfirmDialogProps) {
  const confirmRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useFocusTrap(open);

  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => confirmRef.current?.focus(), 50);
      return () => clearTimeout(timer);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onCancel();
      if (e.key === "Enter" && !loading && (e.target as HTMLElement).tagName !== "BUTTON") onConfirm();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onCancel, onConfirm, loading]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-a-overlay-scrim"
          onClick={onCancel}
        >
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            className="relative w-full max-w-sm rounded-a-lg border border-a-border bg-a-card p-6 shadow-a-float"
          >
            <button
              onClick={onCancel}
              className="absolute right-4 top-4 rounded-lg p-1 text-a-text-faint hover:bg-a-pressed-fill hover:text-a-text-muted transition-colors"
              aria-label="Cancel"
            >
              <X size={16} />
            </button>
            <h2 id="confirm-title" className="text-lg font-semibold text-a-text">{title}</h2>
            <p className="mt-2 text-sm text-a-text-muted leading-relaxed">{message}</p>
            <div className="mt-6 flex gap-3 justify-end">
              <button
                onClick={onCancel}
                className="rounded-lg border border-a-border px-4 py-2 text-sm font-medium text-a-text-muted hover:bg-a-pressed-fill hover:text-a-text transition-colors"
              >
                Cancel
              </button>
              <button
                ref={confirmRef}
                onClick={onConfirm}
                disabled={loading}
                className={destructive
                  ? "rounded-a-md bg-a-red px-4 py-2 text-sm font-semibold text-a-on-accent hover:opacity-90 transition-colors disabled:opacity-50 disabled:pointer-events-none"
                  : "rounded-lg bg-a-accent px-4 py-2 text-sm font-semibold text-a-on-accent hover:bg-a-navy-deep transition-colors disabled:opacity-50 disabled:pointer-events-none"
                }
              >
                {loading ? "Deleting..." : confirmLabel || "Confirm"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
