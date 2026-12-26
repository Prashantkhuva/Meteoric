import type { SupabaseClient } from "@supabase/supabase-js";
import type { PreparedDocument } from "@/lib/whatsapp/send";

const BUCKET = "whatsapp-docs";

const MIME: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
};

// Content type from the file extension, so the link is served with a type WhatsApp accepts.
export function mimeFor(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  return MIME[ext] ?? "application/octet-stream";
}

// Files only need to live until Meta has fetched them (the signed link lasts 10 minutes), so anything older
// than this is deleted.
const KEEP_MS = 24 * 60 * 60 * 1000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

// Deletes stored files older than KEEP_MS. Files live in one UTC-day folder each, so whole old day folders go
// at once; folders from before that layout (named by user id) are checked file by file. Runs after every
// store, so no scheduler is needed (this project has none). Best effort: a failure never blocks a send.
export async function pruneWhatsappDocs(
  db: SupabaseClient,
  now = Date.now(),
): Promise<number> {
  const bucket = db.storage.from(BUCKET);
  const cutoff = now - KEEP_MS;
  const cutoffDay = new Date(cutoff).toISOString().slice(0, 10);
  let removed = 0;
  try {
    const { data: top } = await bucket.list("", { limit: 1000 });
    for (const entry of top ?? []) {
      if (entry.id) continue; // a loose file at the root is not ours
      if (DAY.test(entry.name) && entry.name >= cutoffDay) continue;
      const { data: files } = await bucket.list(entry.name, { limit: 1000 });
      const old = (files ?? []).filter(
        (f) =>
          DAY.test(entry.name) ||
          !f.created_at ||
          new Date(f.created_at).getTime() < cutoff,
      );
      if (!old.length) continue;
      const { error } = await bucket.remove(
        old.map((f) => `${entry.name}/${f.name}`),
      );
      if (!error) removed += old.length;
    }
  } catch (err) {
    console.warn("[whatsapp:docs] prune failed:", (err as Error).message);
  }
  return removed;
}

// Stores a PDF (or any file) in the private bucket and returns a 10-minute signed link for Meta to fetch.
// The bucket is created on first use. Old files are pruned on the way out (see pruneWhatsappDocs).
export async function storeForWhatsapp(
  db: SupabaseClient,
  content: Buffer | Uint8Array,
  filename: string,
  contentType = "application/pdf",
): Promise<PreparedDocument> {
  const storage = db.storage;
  const created = await storage.createBucket(BUCKET, { public: false });
  if (created.error && !/already exists/i.test(created.error.message))
    return { ok: false, error: "Could not prepare the document." };
  const safeName = filename.replace(/[^\w.\- ]+/g, "_") || "document.pdf";
  const day = new Date().toISOString().slice(0, 10);
  const path = `${day}/${crypto.randomUUID()}.${safeName.split(".").pop() || "pdf"}`;
  const up = await storage.from(BUCKET).upload(path, content, { contentType });
  if (up.error) return { ok: false, error: "Could not store the document." };
  const signed = await storage.from(BUCKET).createSignedUrl(path, 600);
  if (signed.error || !signed.data)
    return { ok: false, error: "Could not link the document." };
  await pruneWhatsappDocs(db);
  return { ok: true, link: signed.data.signedUrl, filename: safeName };
}
