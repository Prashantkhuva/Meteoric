"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useRef } from "react";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { Button } from "./Button";
import { EASE } from "./motion";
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

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
  destructive,
  loading,
}: ConfirmDialogProps) {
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
      if (
        e.key === "Enter" &&
        !loading &&
        (e.target as HTMLElement).tagName !== "BUTTON"
      )
        onConfirm();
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
            initial={{ opacity: 0, scale: 0.96, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.4, ease: EASE }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            className="relative w-full max-w-[460px] rounded-[30px] bg-a-card p-7 shadow-a-float"
          >
            <h2
              id="confirm-title"
              className="text-balance text-[28px] font-light leading-tight tracking-[-0.04em] text-a-text"
            >
              {title}
            </h2>
            <p className="mt-2.5 text-[15px] leading-relaxed text-a-text-muted">
              {message}
            </p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <Button
                ref={confirmRef}
                onClick={onConfirm}
                loading={loading}
                variant={destructive ? "danger" : "primary"}
              >
                {confirmLabel || "Confirm"}
              </Button>
              <Button variant="secondary" onClick={onCancel} disabled={loading}>
                Cancel
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
