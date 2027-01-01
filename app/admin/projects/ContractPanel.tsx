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
import { cn } from "@/lib/utils";
import { Button } from "../components/Button";
import { lineClass } from "../components/FormField";
import { photoToInk } from "@/lib/contracts/photo-ink";

const LABEL: Record<string, string> = {
  sent: "Waiting",
  viewed: "Opened",
  signed: "Signed, your turn",
  completed: "Completed",
  declined: "Declined",
  voided: "Cancelled",
};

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
    const k = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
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
    <section className="border-t border-a-border pt-5">
      <h3 className="font-medium">Signature</h3>
      <div className="mt-2 flex flex-wrap items-end gap-3">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Signer email (blank = client)"
          aria-label="Signer email"
          className={cn(lineClass, "flex-1 basis-[200px] text-base")}
        />
        <Button
          size="sm"
          icon={Send}
          disabled={busy}
          onClick={() =>
            run(() => sendForSignature(projectId, email), "Sent for signature")
          }
        >
          Send for signature
        </Button>
      </div>
      {message && (
        <p role="status" className="mt-3 text-sm text-a-text-muted">
          {message}
        </p>
      )}
      {rows.length > 0 && (
        <ul className="mt-4">
          {rows.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-center gap-2 border-t border-a-border py-3"
            >
              <span className="min-w-0 flex-1 basis-[200px]">
                <span className="block">{LABEL[c.status] || c.status}</span>
                <span className="block truncate text-sm text-a-text-muted">
                  Version {c.version}, {c.signer_email}
                </span>
              </span>
              <Button size="sm" variant="secondary" onClick={() => open(c.id)}>
                PDF
              </Button>
              {c.status === "signed" && (
                <>
                  <Button
                    size="sm"
                    disabled={busy || !saved}
                    title={saved ? undefined : "Save your signature first"}
                    onClick={() =>
                      run(
                        () => countersign(c.id),
                        "Countersigned. Both copies emailed.",
                      )
                    }
                  >
                    Countersign
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    title="Wrong or unreadable signature: cancel this copy, then send a new version"
                    onClick={() =>
                      run(
                        () => voidContract(c.id),
                        "Rejected. Send a new version when ready.",
                      )
                    }
                  >
                    Reject
                  </Button>
                </>
              )}
              {(c.status === "sent" || c.status === "viewed") && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => run(() => voidContract(c.id), "Cancelled")}
                >
                  Cancel
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm text-a-text-muted">
        <span>
          {saved
            ? "Your signature is ready"
            : "Your signature is not saved yet"}
        </span>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => setSetup((v) => !v)}
        >
          {saved ? "Change my signature" : "Set my signature"}
        </Button>
      </div>
      {setup && (
        <div className="mt-3 space-y-3">
          {/* White like the contract: the ink is black. */}
          <canvas
            ref={pad}
            width={480}
            height={160}
            onPointerDown={(e) => {
              strokes.current = strokes.current.slice();
              draw(e);
            }}
            onPointerMove={draw}
            className="w-full touch-none rounded-a-md bg-a-accent"
            aria-label="Draw your countersignature"
          />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy} onClick={saveSignature}>
              Save signature
            </Button>
            <label className="inline-flex h-9 cursor-pointer items-center rounded-full bg-a-overlay px-3.5 text-sm font-medium text-a-text focus-within:outline-2 focus-within:outline-a-accent hover:bg-a-pressed-fill">
              Upload photo
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void fromPhoto(file);
                }}
              />
            </label>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                strokes.current = [];
                const c = pad.current?.getContext("2d");
                c?.clearRect(0, 0, 480, 160);
              }}
            >
              Clear
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
