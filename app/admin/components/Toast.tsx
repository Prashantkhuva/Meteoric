"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, CheckCircle2, AlertCircle, Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { ToastContext, type ToastAction } from "./ToastContext";
import { EASE } from "./motion";
import type { ReactNode } from "react";

interface ToastData {
  id: number;
  message: string;
  type: string;
  action?: ToastAction;
}

export function ToastProvider({ children }: { children?: ReactNode }) {
  const [toasts, setToasts] = useState<ToastData[]>([]);
  const idRef = useRef(0);

  const addToast = useCallback(
    (message: string, type = "success", action?: ToastAction) => {
      idRef.current += 1;
      const id = idRef.current;
      setToasts((prev) => [...prev, { id, message, type, action }]);
    },
    [],
  );

  const removeToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={addToast}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-4 bottom-[92px] z-[100] flex flex-col items-center gap-2 md:bottom-6"
        aria-live="polite"
        aria-relevant="additions removals"
      >
        <AnimatePresence mode="popLayout">
          {toasts.map((toast) => (
            <ToastItem
              key={toast.id}
              toast={toast}
              onDismiss={() => removeToast(toast.id)}
            />
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: ToastData;
  onDismiss: () => void;
}) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, toast.action ? 7000 : 4000);
    return () => clearTimeout(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- one timer per toast, whatever re-renders around it

  const isError = toast.type === "error";
  const isInfo = toast.type === "info";

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 50 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
      transition={{ duration: 0.5, ease: EASE }}
      className={cn(
        "pointer-events-auto flex max-w-lg items-center gap-3 rounded-[26px] bg-a-accent py-2 pl-5 pr-2 text-a-on-accent shadow-a-float",
        isError && "bg-a-red",
      )}
      role={isError ? "alert" : "status"}
    >
      {isError ? (
        <AlertCircle size={18} className="shrink-0" />
      ) : isInfo ? (
        <Info size={18} className="shrink-0" />
      ) : (
        <CheckCircle2 size={18} className="shrink-0" />
      )}
      <span className="flex-1 text-[15px] font-medium">{toast.message}</span>
      {toast.action && (
        <button
          onClick={() => {
            toast.action!.onClick();
            onDismiss();
          }}
          className="min-h-9 shrink-0 px-1 font-medium underline underline-offset-[3px]"
        >
          {toast.action.label}
        </button>
      )}
      <button
        onClick={onDismiss}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full opacity-60 transition-opacity hover:opacity-100"
        aria-label="Dismiss notification"
      >
        <X size={14} />
      </button>
    </motion.div>
  );
}
