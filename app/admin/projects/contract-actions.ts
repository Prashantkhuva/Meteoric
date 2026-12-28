"use server";

import { z } from "zod";
import { assertCan } from "@/lib/admin-permissions";
import {
  countersignContract,
  getCountersignaturePreview,
  hasCountersignature,
  saveCountersignature,
} from "@/lib/contracts/service";
import { createContract } from "@/lib/contracts/service";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";

const id = z.coerce.number().int().positive();

async function clients() {
  const db = await createClient();
  const service = createServiceClient();
  if (!db || !service) throw new Error("Supabase not configured");
  return { db, service };
}

export interface ContractRow {
  id: number;
  version: number;
  status: string;
  signer_email: string;
  signed_at: string | null;
  expires_at: string;
}

export async function listContracts(
  projectId: number,
): Promise<{ contracts?: ContractRow[]; error?: string }> {
  const denied = await assertCan("view");
  if (denied) return { error: denied.error };
  const { db } = await clients();
  const { data, error } = await db
    .from("contracts")
    .select("id, version, status, signer_email, signed_at, expires_at")
    .eq("project_id", id.parse(projectId))
    .order("version", { ascending: false });
  if (error) return { error: "Could not load contracts" };
  return { contracts: data as ContractRow[] };
}

export async function sendForSignature(projectId: number, email: string) {
  const denied = await assertCan("write");
  if (denied) return { error: denied.error };
  const { db, service } = await clients();
  try {
    const result = await createContract(
      db,
      service,
      id.parse(projectId),
      z.string().max(254).parse(email),
    );
    return result.ok
      ? { success: true, signerEmail: result.signerEmail }
      : { error: result.error };
  } catch (err) {
    console.error("[contracts] send failed", (err as Error).name);
    return { error: "Could not send the contract" };
  }
}

/** Cancels an open link, or rejects a signed copy that was not countersigned (wrong or unreadable signature). */
export async function voidContract(contractId: number) {
  const denied = await assertCan("write");
  if (denied) return { error: denied.error };
  const { db } = await clients();
  const { data, error } = await db
    .from("contracts")
    .update({ status: "voided", updated_at: new Date().toISOString() })
    .eq("id", id.parse(contractId))
    .in("status", ["sent", "viewed", "signed"])
    .select("id");
  if (error || !data?.length)
    return { error: "This contract cannot be cancelled" };
  await db.from("contract_events").insert({
    contract_id: data[0].id,
    event: "cancelled by Meteoric",
  });
  return { success: true };
}

/** Short-lived link to the stored PDF (signed copy when there is one). */
export async function contractPdfUrl(contractId: number) {
  const denied = await assertCan("view");
  if (denied) return { error: denied.error };
  const { db, service } = await clients();
  const { data } = await db
    .from("contracts")
    .select("pdf_path, signed_pdf_path")
    .eq("id", id.parse(contractId))
    .single();
  if (!data) return { error: "Contract not found" };
  const { data: signed } = await service.storage
    .from("contracts")
    .createSignedUrl(data.signed_pdf_path || data.pdf_path, 60);
  return signed ? { url: signed.signedUrl } : { error: "File not found" };
}

export async function countersign(contractId: number) {
  const denied = await assertCan("write");
  if (denied) return { error: denied.error };
  const { db, service } = await clients();
  const { data: who } = await db.auth.getUser();
  const by = who?.user?.email || "Meteoric";
  const res = await countersignContract(db, service, id.parse(contractId), by);
  return res.ok ? { success: true } : { error: res.error };
}

export async function ourSignatureSaved() {
  const denied = await assertCan("view");
  if (denied) return { saved: false };
  const { service } = await clients();
  return { saved: await hasCountersignature(service) };
}

export async function ourSignaturePreview() {
  const denied = await assertCan("view");
  if (denied) return null;
  const { service } = await clients();
  return getCountersignaturePreview(service);
}

export async function saveOurSignature(dataUrl: string) {
  const denied = await assertCan("write");
  if (denied) return { error: denied.error };
  const { service } = await clients();
  const res = await saveCountersignature(service, dataUrl);
  return res.ok ? { success: true } : { error: res.error };
}
