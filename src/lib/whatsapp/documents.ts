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

// Stores a PDF (or any file) in the private bucket and returns a 10-minute signed link for Meta to fetch.
// The bucket is created on first use. shortcut: stored files are never deleted; add a cleanup job when
// volume grows.
export async function storeForWhatsapp(
  db: SupabaseClient,
  content: Buffer | Uint8Array,
  filename: string,
  owner: string,
  contentType = "application/pdf",
): Promise<PreparedDocument> {
  const storage = db.storage;
  const created = await storage.createBucket(BUCKET, { public: false });
  if (created.error && !/already exists/i.test(created.error.message))
    return { ok: false, error: "Could not prepare the document." };
  const safeName = filename.replace(/[^\w.\- ]+/g, "_") || "document.pdf";
  const path = `${owner}/${crypto.randomUUID()}.${safeName.split(".").pop() || "pdf"}`;
  const up = await storage.from(BUCKET).upload(path, content, { contentType });
  if (up.error) return { ok: false, error: "Could not store the document." };
  const signed = await storage.from(BUCKET).createSignedUrl(path, 600);
  if (signed.error || !signed.data)
    return { ok: false, error: "Could not link the document." };
  return { ok: true, link: signed.data.signedUrl, filename: safeName };
}
