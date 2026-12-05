"use client";

import { useRef, useState, useTransition } from "react";
import { approveConsent, denyConsent } from "./actions";
import {
  buttonsDisabled,
  nextPending,
  pendingLabel,
  shouldSubmit,
} from "@/lib/mcp/consent-ui";

type Action = "approve" | "deny";

const BUTTON =
  "inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-[14px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#EAEFFF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a0a] disabled:cursor-not-allowed disabled:opacity-60";

function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
    />
  );
}

export default function ConsentButtons({
  id,
  canApprove,
}: {
  id: string;
  canApprove: boolean;
}) {
  const [pending, setPending] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef<Action | null>(null); // sync guard: state updates are async, a fast double click is not
  const [, startTransition] = useTransition();

  function submit(action: Action, run: (fd: FormData) => Promise<void>) {
    return (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      if (!shouldSubmit(lock.current)) return;
      const fd = new FormData(e.currentTarget);
      lock.current = nextPending(lock.current, { type: "press", action });
      setPending(lock.current);
      setError(null);
      startTransition(async () => {
        try {
          await run(fd);
        } catch {
          setError("That did not work. Try again.");
          lock.current = nextPending(lock.current, { type: "error" });
          setPending(lock.current);
        }
      });
    };
  }

  const disabled = buttonsDisabled(pending);
  const label = (action: Action, idle: string) =>
    pending === action ? (
      <>
        <Spinner />
        {pendingLabel(action)}
      </>
    ) : (
      idle
    );

  return (
    <>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-red-500/10 bg-red-500/[0.04] px-4 py-3 text-[13px] text-red-400/80"
        >
          {error}
        </p>
      )}
      <div className="mt-6 flex gap-3">
        <form onSubmit={submit("deny", denyConsent)} className="flex-1">
          <input type="hidden" name="authorization_id" value={id} />
          <button
            type="submit"
            disabled={disabled}
            aria-busy={pending === "deny"}
            className={`${BUTTON} border border-white/[0.06] bg-white/[0.03] text-white/85 hover:bg-white/[0.06]`}
          >
            {label("deny", "Deny")}
          </button>
        </form>
        {canApprove && (
          <form onSubmit={submit("approve", approveConsent)} className="flex-1">
            <input type="hidden" name="authorization_id" value={id} />
            <button
              type="submit"
              disabled={disabled}
              aria-busy={pending === "approve"}
              className={`${BUTTON} bg-[#EAEFFF] text-[#121212] hover:bg-white`}
            >
              {label("approve", "Approve")}
            </button>
          </form>
        )}
      </div>
    </>
  );
}
