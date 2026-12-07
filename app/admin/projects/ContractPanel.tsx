"use client";

import { useCallback, useEffect, useState } from "react";
import { Send } from "lucide-react";
import {
  contractPdfUrl,
  listContracts,
  sendForSignature,
  voidContract,
  type ContractRow,
} from "./contract-actions";

const LABEL: Record<string, string> = {
  sent: "Waiting",
  viewed: "Opened",
  signed: "Signed",
  completed: "Completed",
  declined: "Declined",
  voided: "Cancelled",
};

const button =
  "inline-flex items-center gap-2 border border-white/[0.08] px-3 py-2 text-xs font-medium text-white/60 transition-all hover:bg-white/[0.04] hover:text-white/85 disabled:opacity-40";

export function ContractPanel({ projectId }: { projectId: number }) {
  const [rows, setRows] = useState<ContractRow[]>([]);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await listContracts(projectId);
    if (res.contracts) setRows(res.contracts);
    else if (res.error) setMessage(res.error);
  }, [projectId]);

  useEffect(() => {
    setMessage("");
    void load();
  }, [load]);

  async function run(action: () => Promise<{ error?: string }>, done: string) {
    setBusy(true);
    setMessage("");
    const res = await action();
    setMessage(res.error || done);
    await load();
    setBusy(false);
  }

  async function open(contractId: number) {
    const res = await contractPdfUrl(contractId);
    if (res.url) window.open(res.url, "_blank", "noopener");
    else setMessage(res.error || "File not found");
  }

  return (
    <div className="border-t border-white/[0.06] pt-4">
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-white/25">
        E-signature
      </p>
      <div className="flex flex-wrap gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Signer email (blank = client)"
          aria-label="Signer email"
          className="min-w-0 flex-1 border border-white/[0.08] bg-transparent px-3 py-2 text-xs text-white/80 outline-none focus:border-white/30"
        />
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(() => sendForSignature(projectId, email), "Sent for signature")
          }
          className={button}
        >
          <Send size={13} />
          Send for signature
        </button>
      </div>
      {message && (
        <p role="status" className="mt-2 text-xs text-white/60">
          {message}
        </p>
      )}
      <ul className="mt-3 space-y-2">
        {rows.map((c) => (
          <li
            key={c.id}
            className="flex flex-wrap items-center gap-2 text-xs text-white/55"
          >
            <span className="min-w-0 flex-1 truncate">
              v{c.version} · {LABEL[c.status] || c.status} · {c.signer_email}
            </span>
            <button type="button" onClick={() => open(c.id)} className={button}>
              PDF
            </button>
            {(c.status === "sent" || c.status === "viewed") && (
              <button
                type="button"
                disabled={busy}
                onClick={() => run(() => voidContract(c.id), "Cancelled")}
                className={button}
              >
                Cancel
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
