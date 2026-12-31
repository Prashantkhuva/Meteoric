"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import { FormField } from "./FormField";
import { PhoneField } from "./PhoneField";
import { DuplicatePhoneWarning } from "./LeadOutcome";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import type { FormEvent } from "react";

const sourceList = [
  { value: "website", label: "Website" },
  { value: "cal.com", label: "Cal.com" },
  { value: "manual", label: "Manual" },
  { value: "csv_import", label: "CSV Import" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "other", label: "Other" },
];

const timelineList = [
  { value: "", label: "Not specified" },
  { value: "asap", label: "ASAP" },
  { value: "1-2 weeks", label: "1–2 weeks" },
  { value: "1 month", label: "1 month" },
  { value: "1-3 months", label: "1–3 months" },
  { value: "3+ months", label: "3+ months" },
];

interface LeadFormData {
  id?: number | string;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
  services?: string | null;
  details?: string | null;
  notes?: string | null;
  follow_up_at?: string | null;
  follow_up_time?: string | null;
  follow_up_note?: string | null;
  follow_up_status?: string | null;
  timeline?: string | null;
  source?: string | null;
}

interface LeadFormModalProps {
  open?: boolean;
  lead?: LeadFormData | null;
  onClose: () => void;
  onSubmit: (formData: FormData) => void | Promise<void>;
}

export function LeadFormModal({
  open,
  lead,
  onClose,
  onSubmit,
}: LeadFormModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [phoneValue, setPhoneValue] = useState(lead?.phone || "");
  const [followUpAt, setFollowUpAt] = useState(lead?.follow_up_at || "");
  const trapRef = useFocusTrap(open);
  const isEdit = !!lead;

  useEffect(() => {
    if (open) {
      setFollowUpAt(lead?.follow_up_at || "");
      const handleEscape = (e: KeyboardEvent) => {
        if (e.key === "Escape") onClose();
      };
      document.addEventListener("keydown", handleEscape);
      return () => document.removeEventListener("keydown", handleEscape);
    }
  }, [open, onClose, lead]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    await onSubmit(new FormData(e.target as HTMLFormElement));
    setSubmitting(false);
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 pt-[10vh]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-lead-title"
        >
          <div
            className="absolute inset-0 bg-a-overlay-scrim"
            onClick={onClose}
          />
          <motion.div
            ref={trapRef}
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.2 }}
            className="relative w-full max-w-md border border-a-border bg-a-card p-6 shadow-a-float rounded-a-md"
          >
            <button
              onClick={onClose}
              className="absolute right-4 top-4 p-1.5 text-a-text-faint hover:text-a-text-muted transition-colors hover:bg-a-pressed-fill"
              aria-label="Close dialog"
            >
              <X size={16} />
            </button>
            <h2
              id="add-lead-title"
              className="text-lg font-semibold tracking-tight text-a-text mb-6"
            >
              {isEdit ? "Edit Lead" : "Add Lead"}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              {isEdit && <input type="hidden" name="id" value={lead?.id} />}
              <FormField
                label="Name"
                name="name"
                placeholder="John Doe"
                defaultValue={lead?.name || ""}
              />
              <FormField
                label="Email"
                name="email"
                type="email"
                placeholder="john@example.com"
                defaultValue={lead?.email || ""}
              />
              <div>
                <PhoneField
                  defaultValue={lead?.phone || ""}
                  onChange={setPhoneValue}
                />
                <DuplicatePhoneWarning phone={phoneValue} />
              </div>
              <FormField
                label="Company"
                name="company"
                placeholder="Acme Inc."
                defaultValue={lead?.company || ""}
              />
              <FormField
                label="Services"
                name="services"
                placeholder="Web Development, SEO, Design"
                defaultValue={lead?.services || ""}
              />
              <FormField
                label="Details"
                name="details"
                type="textarea"
                rows={3}
                placeholder="Project details, requirements, notes..."
                defaultValue={lead?.details || ""}
              />
              <FormField
                label="Notes"
                name="notes"
                type="textarea"
                rows={3}
                placeholder="What the client said..."
                defaultValue={lead?.notes || ""}
              />
              <div className="grid grid-cols-2 gap-3">
                <FormField
                  label="Follow-up"
                  name="follow_up_at"
                  type="date"
                  value={followUpAt}
                  onChange={(e) => setFollowUpAt(e.target.value)}
                />
                <FormField
                  label="Follow-up time (IST)"
                  name="follow_up_time"
                  type="time"
                  defaultValue={lead?.follow_up_time || ""}
                />
              </div>
              {followUpAt && (
                <div>
                  <label
                    htmlFor="field-follow_up_status"
                    className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5"
                  >
                    Follow-up status
                  </label>
                  <select
                    id="field-follow_up_status"
                    name="follow_up_status"
                    defaultValue={lead?.follow_up_status || "pending"}
                    className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text placeholder-a-text-faint transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                  >
                    <option value="pending">Pending</option>
                    <option value="completed">Completed</option>
                    <option value="rescheduled">Rescheduled</option>
                    <option value="skipped">Skipped</option>
                  </select>
                </div>
              )}
              <FormField
                label="Follow-up note"
                name="follow_up_note"
                type="textarea"
                rows={2}
                placeholder="Short message for future reference..."
                defaultValue={lead?.follow_up_note || ""}
              />
              <div>
                <label
                  htmlFor="field-timeline"
                  className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5"
                >
                  Timeline
                </label>
                <select
                  id="field-timeline"
                  name="timeline"
                  defaultValue={lead?.timeline || ""}
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text placeholder-a-text-faint transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                >
                  {timelineList.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="field-source"
                  className="block text-xs font-medium tracking-wider text-a-text-muted uppercase mb-1.5"
                >
                  Source
                </label>
                <select
                  id="field-source"
                  name="source"
                  defaultValue={lead?.source || "manual"}
                  className="w-full border border-a-border bg-a-input-fill px-3.5 py-2.5 text-sm text-a-text placeholder-a-text-faint transition-all focus:border-a-accent/30 outline-none rounded-a-md"
                >
                  {sourceList.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 border border-a-border px-4 py-2.5 text-xs font-medium text-a-text-muted transition-all hover:bg-a-pressed-fill hover:text-a-text rounded-a-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 bg-a-accent px-4 py-2.5 text-xs font-semibold text-a-on-accent transition-all hover:bg-a-navy-deep active:scale-[0.97] disabled:opacity-50"
                >
                  {submitting
                    ? "Saving..."
                    : isEdit
                      ? "Save Changes"
                      : "Add Lead"}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
