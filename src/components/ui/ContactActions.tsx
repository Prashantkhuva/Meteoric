"use client";

import type { MouseEvent, ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { organization } from "@/data/organization";
import { trackEvent } from "@/lib/analytics/gtag";
import { waLink } from "@/lib/wa-link";
import { openCalModal } from "./cal-modal-store";
import { openRequestModal } from "./request-modal-store";

export interface ContactActionProps {
  /** Where the button sits, sent to analytics as `button_location`. */
  location: string;
  className?: string;
  children?: ReactNode;
}

/** Runs `action` on a plain click. Without JavaScript or with a modifier key it stays a normal link. */
function onPlainClick(action: () => void) {
  return (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    action();
  };
}

export function BookCallButton({
  location,
  className,
  children = "Book a call",
}: ContactActionProps) {
  return (
    <Link
      href="/booking"
      prefetch={false}
      data-no-curtain
      className={className}
      onClick={onPlainClick(() => {
        trackEvent("booking_click", { button_location: location });
        openCalModal();
      })}
    >
      {children}
    </Link>
  );
}

export function EnquiryButton({
  location,
  className,
  children = "Send an enquiry",
}: ContactActionProps) {
  return (
    <Link
      href="/contact"
      prefetch={false}
      data-no-curtain
      className={className}
      onClick={onPlainClick(() => {
        trackEvent("enquiry_click", { button_location: location });
        openRequestModal();
      })}
    >
      {children}
    </Link>
  );
}

export function WhatsAppLink({
  location,
  className,
  children = "WhatsApp",
}: ContactActionProps) {
  const pathname = usePathname();
  return (
    <a
      href={waLink(organization.whatsappNumber, pathname)}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      onClick={() =>
        trackEvent("whatsapp_click", { button_location: location })
      }
    >
      {children}
    </a>
  );
}
