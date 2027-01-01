"use client";

import { useState } from "react";
import { Check, UserPlus, Video, X } from "lucide-react";
import { istTime } from "@/lib/ist";
import { formatDateLong } from "@/lib/supabase/admin";
import { createLeadFromBooking } from "../actions";
import { Button } from "../components/Button";
import { FormField } from "../components/FormField";
import { Modal } from "../components/Modal";
import { BookingStatusBadge } from "../components/StatusBadge";
import { useToast } from "../components/ToastContext";
import { shortTitle, statusOf, whoOf, type BookingRow } from "./types";

/** One call: when, who, what they wrote, and turning them into a lead. */
export function BookingDialog({
  booking: b,
  onClose,
  onAccept,
  onReject,
  busy,
}: {
  booking: BookingRow | null;
  onClose: () => void;
  onAccept: (uid: string) => void;
  onReject: (uid: string) => void;
  busy: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const addToast = useToast();
  const person = b?.attendees?.[0];
  const place =
    typeof b?.location === "string" ? b.location : b?.location?.type;
  const link = place?.startsWith("https://") ? place : null;

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    const result = await createLeadFromBooking(new FormData(e.currentTarget));
    setSaving(false);
    if (result?.error) {
      addToast(result.error, "error");
      return;
    }
    addToast("Lead created from booking", "success");
    onClose();
  }

  return (
    <Modal
      open={!!b}
      onClose={onClose}
      title={adding ? "New lead" : b ? whoOf(b) : ""}
      footer={
        adding ? (
          <>
            <Button type="submit" form="booking-lead" loading={saving}>
              Save lead
            </Button>
            <Button variant="ghost" onClick={() => setAdding(false)}>
              Back
            </Button>
          </>
        ) : (
          b && (
            <>
              {statusOf(b) === "pending" && (
                <>
                  <Button
                    icon={Check}
                    loading={busy}
                    onClick={() => onAccept(b.uid)}
                  >
                    Accept
                  </Button>
                  <Button
                    variant="secondary"
                    icon={X}
                    disabled={busy}
                    onClick={() => onReject(b.uid)}
                  >
                    Reject
                  </Button>
                </>
              )}
              {link && statusOf(b) === "accepted" && (
                <Button
                  icon={Video}
                  onClick={() => window.open(link, "_blank", "noopener")}
                >
                  Join call
                </Button>
              )}
              {person?.email && (
                <Button
                  variant="secondary"
                  icon={UserPlus}
                  onClick={() => setAdding(true)}
                >
                  Add as lead
                </Button>
              )}
            </>
          )
        )
      }
    >
      {b && adding && (
        <form id="booking-lead" onSubmit={save} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              label="Name"
              name="name"
              defaultValue={person?.name || ""}
              required
            />
            <FormField
              label="Email"
              name="email"
              type="email"
              defaultValue={person?.email || ""}
              required
            />
            <FormField
              label="Phone"
              name="phone"
              defaultValue={person?.phone || ""}
            />
            <FormField label="Company" name="company" />
            <FormField
              label="What they need"
              name="services"
              placeholder="Catalogue website"
            />
            <FormField label="Budget" name="budget" placeholder="₹1,00,000" />
          </div>
        </form>
      )}
      {b && !adding && (
        <div className="space-y-5">
          <div>
            <p className="text-lg">{formatDateLong(b.start)}</p>
            <p className="text-a-text-muted">
              {istTime(new Date(b.start))}
              {b.end && ` to ${istTime(new Date(b.end))}`}, {shortTitle(b)}
            </p>
          </div>
          <BookingStatusBadge status={b.status} />
          {b.description && (
            <p className="whitespace-pre-wrap">{b.description}</p>
          )}
          <div className="break-words text-a-text-muted">
            {person?.email && (
              <a
                href={`mailto:${person.email}`}
                className="block hover:text-a-text"
              >
                {person.email}
              </a>
            )}
            {person?.phone && (
              <a
                href={`tel:${person.phone}`}
                className="block hover:text-a-text"
              >
                {person.phone}
              </a>
            )}
            {place && !link && <p>{place}</p>}
          </div>
        </div>
      )}
    </Modal>
  );
}
