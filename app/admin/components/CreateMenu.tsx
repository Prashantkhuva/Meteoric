"use client";

import Link from "next/link";
import {
  Briefcase,
  FileText,
  Layers,
  Mail,
  Receipt,
  UserPlus,
} from "lucide-react";
import { Modal } from "./Modal";

const ITEMS = [
  { href: "/admin/leads?new=1", label: "Lead", icon: UserPlus },
  { href: "/admin/clients?new=1", label: "Client", icon: Layers },
  { href: "/admin/projects?new=1", label: "Project", icon: Briefcase },
  { href: "/admin/proposals?new=1", label: "Proposal", icon: FileText },
  { href: "/admin/invoices?new=1", label: "Invoice", icon: Receipt },
  { href: "/admin/compose", label: "Email", icon: Mail },
];

export function CreateMenu({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Create">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {ITEMS.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            onClick={onClose}
            className="flex min-h-28 flex-col justify-between rounded-[22px] bg-a-overlay p-4 font-medium transition-colors hover:bg-a-accent hover:text-a-on-accent"
          >
            <Icon size={20} />
            {label}
          </Link>
        ))}
      </div>
    </Modal>
  );
}
