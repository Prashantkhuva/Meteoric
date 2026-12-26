"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import {
  countersign,
  ourSignatureSaved,
  saveOurSignature,
  contractPdfUrl,
  listContracts,
  sendForSignature,
  voidContract,
  type ContractRow,
} from "./contract-actions";
import { photoToInk } from "@/lib/contracts/photo-ink";

const LABEL: Record<string, string> = {
  sent: "Waiting",
  viewed: "Opened",
  signed: "Signed, awaiting countersign",
  completed: "Completed",
  declined: "Declined",
  voided: "Cancelled",
};

const button =
  "inline-flex items-center gap-2 border border-a-border px-3 py-2 text-xs font-medium text-a-text-muted transition-all hover:bg-a-pressed-fill hover:text-a-text disabled:opacity-40";

export function ContractPanel({ projectId }: { projectId: number }) {
  const [rows, setRows] = useState<ContractRow[]>([]);
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [setup, setSetup] = useState(false);
  const [saved, setSaved] = useState(false);
  const pad = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<[number, number][][]>([]);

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

  useEffect(() => {
    void ourSignatureSaved().then((r) => setSaved(r.saved));
  }, []);

  function draw(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = pad.current;
    if (!canvas || e.buttons !== 1) return;
    const r = canvas.getBoundingClientRect();
    // The canvas is 480px wide but drawn at the panel's width: map back to canvas pixels.
    const p: [number, number] = [
      ((e.clientX - r.left) * canvas.width) / r.width,
      ((e.clientY - r.top) * canvas.height) / r.height,
    ];
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (e.type === "pointerdown") strokes.current.push([p]);
    const cur = strokes.current[strokes.current.length - 1];
    if (!cur) return;
    cur.push(p);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#0f0f0f";
    for (const stroke of strokes.current) {
      ctx.beginPath();
      stroke.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
  }

  // A photo of a signature on paper: converted to ink on transparent, cropped, fitted into the pad.
  async function fromPhoto(file: File) {
    const canvas = pad.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    setMessage("Reading photo...");
    const img = new Image();
    img.src = URL.createObjectURL(file);
    try {
      await img.decode();
    } catch {
      return setMessage("That file is not a picture we can read.");
    } finally {
      URL.revokeObjectURL(img.src);
    }
    const k = Math.min(
      1,
      1000 / Math.max(img.naturalWidth, img.naturalHeight),
    );
    const w = Math.max(1, Math.round(img.naturalWidth * k));
    const h = Math.max(1, Math.round(img.naturalHeight * k));
    const work = document.createElement("canvas");
    work.width = w;
    work.height = h;
    const wc = work.getContext("2d", { willReadFrequently: true });
    if (!wc) return;
    wc.drawImage(img, 0, 0, w, h);
    const px = wc.getImageData(0, 0, w, h);
    const r = photoToInk(px.data, w, h);
    if (!r.ok) return setMessage(r.error);
    wc.putImageData(px, 0, 0);
    const f = Math.min(
      (canvas.width * 0.92) / r.w,
      (canvas.height * 0.86) / r.h,
    );
    strokes.current = [];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(
      work,
      r.x,
      r.y,
      r.w,
      r.h,
      (canvas.width - r.w * f) / 2,
      (canvas.height - r.h * f) / 2,
      r.w * f,
      r.h * f,
    );
    setMessage("Photo read. Check the preview, then save.");
  }

  async function saveSignature() {
    const canvas = pad.current;
    if (!canvas) return;
    setBusy(true);
    setMessage("");
    const res = await saveOurSignature(canvas.toDataURL("image/png"));
    setBusy(false);
    if (res.error) return setMessage(res.error);
    setSaved(true);
    setSetup(false);
    setMessage("Your signature is saved");
  }

  async function open(contractId: number) {
    const res = await contractPdfUrl(contractId);
    if (res.url) window.open(res.url, "_blank", "noopener");
    else setMessage(res.error || "File not found");
  }

  return (
    <div className="border-t border-a-border pt-4">
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-a-text-faint">
        E-signature
      </p>
      <div className="flex flex-wrap gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Signer email (blank = client)"
          aria-label="Signer email"
          className="min-w-0 flex-1 border border-a-border bg-transparent px-3 py-2 text-xs text-a-text outline-none focus:border-a-border rounded-a-md"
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
        <p role="status" className="mt-2 text-xs text-a-text-muted">
          {message}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-a-text-muted">
        <span>
          {saved ? "Countersignature ready" : "No countersignature yet"}
        </span>
        <button
          type="button"
          onClick={() => setSetup((v) => !v)}
          className={button}
        >
          {saved ? "Change my signature" : "Set my signature"}
        </button>
      </div>
      {setup && (
        <div className="mt-2 space-y-2">
          <canvas
            ref={pad}
            width={480}
            height={160}
            onPointerDown={(e) => {
              strokes.current = strokes.current.slice();
              draw(e);
            }}
            onPointerMove={draw}
            className="w-full touch-none border border-a-border bg-a-card rounded-a-md"
            aria-label="Draw your countersignature"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                strokes.current = [];
                const c = pad.current?.getContext("2d");
                c?.clearRect(0, 0, 480, 160);
              }}
              className={button}
            >
              Clear
            </button>
            <label className={`${button} cursor-pointer`}>
              Upload photo
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void fromPhoto(file);
                }}
              />
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={saveSignature}
              className={button}
            >
              Save signature
            </button>
          </div>
        </div>
      )}
      <ul className="mt-3 space-y-2">
        {rows.map((c) => (
          <li
            key={c.id}
            className="flex flex-wrap items-center gap-2 text-xs text-a-text-muted"
          >
            <span className="min-w-0 flex-1 truncate">
              v{c.version} · {LABEL[c.status] || c.status} · {c.signer_email}
            </span>
            <button type="button" onClick={() => open(c.id)} className={button}>
              PDF
            </button>
            {c.status === "signed" && (
              <button
                type="button"
                disabled={busy || !saved}
                title={saved ? undefined : "Save your signature first"}
                onClick={() =>
                  run(
                    () => countersign(c.id),
                    "Countersigned. Both copies emailed.",
                  )
                }
                className={button}
              >
                Countersign
              </button>
            )}
            {c.status === "signed" && (
              <button
                type="button"
                disabled={busy}
                title="Wrong or unreadable signature: cancel this copy, then send a new version"
                onClick={() =>
                  run(
                    () => voidContract(c.id),
                    "Rejected. Send a new version when ready.",
                  )
                }
                className={button}
              >
                Reject
              </button>
            )}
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
