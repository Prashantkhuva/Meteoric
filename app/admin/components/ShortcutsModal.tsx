"use client";

import { Modal } from "./Modal";
import type { ReactNode } from "react";

const GROUPS = [
  {
    title: "Go to",
    shortcuts: [
      { keys: "Ctrl / ⌘ + K", label: "Global search" },
      { keys: "g d", label: "Home" },
      { keys: "g l", label: "Leads" },
      { keys: "g c", label: "Clients" },
      { keys: "g r", label: "Reviews" },
      { keys: "g p", label: "Proposals" },
      { keys: "g i", label: "Invoices" },
      { keys: "g b", label: "Bank accounts" },
      { keys: "g j", label: "Projects" },
      { keys: "g k", label: "Calls" },
      { keys: "g m", label: "Write an email" },
      { keys: "g s", label: "Sent emails" },
      { keys: "g u", label: "Team" },
      { keys: "g e", label: "Settings" },
    ],
  },
  {
    title: "On a list",
    shortcuts: [
      { keys: "n", label: "Create new item" },
      { keys: "/", label: "Focus page search (global search elsewhere)" },
      { keys: "Esc", label: "Close dialogs / drawers" },
    ],
  },
  {
    title: "In a question",
    shortcuts: [
      { keys: "Enter", label: "Confirm action" },
      { keys: "Esc", label: "Cancel" },
    ],
  },
  {
    title: "Writing an email",
    shortcuts: [{ keys: "Ctrl / ⌘ + Enter", label: "Send email" }],
  },
];

function Kbd({ children }: { children?: ReactNode }) {
  return (
    <kbd className="inline-flex min-w-7 items-center justify-center rounded-lg bg-a-overlay px-2 py-0.5 text-sm text-a-text">
      {children}
    </kbd>
  );
}

export function ShortcutsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Keyboard shortcuts">
      <div className="space-y-6">
        {GROUPS.map((group) => (
          <section key={group.title}>
            <h3 className="mb-2 font-medium">{group.title}</h3>
            <dl className="space-y-2">
              {group.shortcuts.map((s) => (
                <div
                  key={s.keys}
                  className="flex items-center justify-between gap-3"
                >
                  <dt className="text-a-text-muted">{s.label}</dt>
                  <dd className="flex items-center gap-1 text-sm text-a-text-muted">
                    {/^g \w$/.test(s.keys) ? (
                      <>
                        <Kbd>g</Kbd> then <Kbd>{s.keys[2]}</Kbd>
                      </>
                    ) : (
                      <Kbd>{s.keys}</Kbd>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Modal>
  );
}
