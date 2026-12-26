import type { SupabaseClient } from "@supabase/supabase-js";
import type { PreparedDocument } from "@/lib/whatsapp/send";

const BUCKET = "whatsapp-docs";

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
