// Contract signing operations. `db` is the caller's data client (staff, RLS applies); `service` is the service-role
// client, used for the private bucket and for the public signing page after its link token has been matched.
import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { getSiteUrl } from "@/config/site-url";
import { sendMail } from "@/lib/email/resend";
import { pushToAllDevices } from "@/lib/notifications";
import { notifyWhatsappAuto } from "@/lib/whatsapp/notify";
import {
  contractCompletedMessage,
  contractInviteMessage,
  contractSignedMessage,
} from "@/lib/whatsapp/messages";
import { generateProjectDocPdf } from "@/lib/pdf/generate";
import {
  CODE_MAX_SENDS,
  CODE_MINUTES,
  CODE_RESEND_SECONDS,
  CONSENT_TEXT,
  LINK_DAYS,
  cleanName,
  decodeSignature,
  hashCode,
  isSignable,
  isToken,
  newCode,
  newToken,
  sha256,
  signatureProblem,
} from "./core";
import { countersignPdf, stampSignature } from "./stamp";

const BUCKET = "contracts";

// WhatsApp number for a contract copy. Only returned when the signer is the client on file, so a signing link
// or signed document never goes to a phone that belongs to someone else.
async function signerPhone(
  service: SupabaseClient,
  clientId: number | null | undefined,
  signerEmail: string,
): Promise<string | null> {
  if (!clientId) return null;
  const { data } = await service
    .from("clients")
    .select("email, phone")
    .eq("id", clientId)
    .maybeSingle();
  const same =
    (data?.email ?? "").trim().toLowerCase() ===
    signerEmail.trim().toLowerCase();
  return same ? (data?.phone ?? null) : null;
}
const FROM = process.env.FROM_EMAIL || "Meteoric <onboarding@resend.dev>";

export interface Contract {
  id: number;
  project_id: number;
  client_id?: number | null;
  version: number;
  status: string;
  title: string;
  signer_name: string | null;
  signer_email: string;
  pdf_path: string;
  pdf_sha256: string;
  signed_pdf_path: string | null;
  completed_pdf_path?: string | null;
  expires_at: string;
  signed_at: string | null;
  created_at: string;
}

export type Result<T = unknown> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

export interface Visitor {
  ip: string | null;
  userAgent: string | null;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function logEvent(
  db: SupabaseClient,
  contractId: number,
  event: string,
  visitor?: Visitor,
) {
  const { error } = await db.from("contract_events").insert({
    contract_id: contractId,
    event,
    ip: visitor?.ip ?? null,
    user_agent: visitor?.userAgent?.slice(0, 300) ?? null,
  });
  if (error) console.error("[contracts] event not recorded", event, error.code);
}

async function upload(
  service: SupabaseClient,
  path: string,
  bytes: Uint8Array,
) {
  const { error } = await service.storage
    .from(BUCKET)
    .upload(path, bytes, { contentType: "application/pdf", upsert: false });
  if (error) throw new Error("Could not store the document");
}

export async function download(
  service: SupabaseClient,
  path: string,
): Promise<Uint8Array> {
  const { data, error } = await service.storage.from(BUCKET).download(path);
  if (error || !data) throw new Error("Stored document not found");
  return new Uint8Array(await data.arrayBuffer());
}

export async function createContract(
  db: SupabaseClient,
  service: SupabaseClient,
  projectId: number,
  signerEmail?: string | null,
): Promise<Result<{ contractId: number; signerEmail: string }>> {
  const { data: project } = await db
    .from("projects")
    .select(
      "id, name, description, services, start_date, deadline, budget, currency, client_id, client:clients(name, email, company)",
    )
    .eq("id", projectId)
    .single();
  if (!project) return { ok: false, error: "Project not found" };
  // No Meteoric signature saved: stop before anything is emailed, or the client could sign an
  // agreement that can never be countersigned.
  if (!(await hasCountersignature(service)))
    return {
      ok: false,
      error:
        "Save your signature first (My signature), then send the agreement",
    };
  const client = Array.isArray(project.client)
    ? project.client[0]
    : project.client;
  const email = (signerEmail || client?.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { ok: false, error: "Add a valid email for the signer" };
  }

  const bytes = await generateProjectDocPdf("agreement", project, client, [], {
    esign: true,
  });
  const { data: previous } = await db
    .from("contracts")
    .select("id, version, status")
    .eq("project_id", projectId)
    .order("version", { ascending: false });
  const version = (previous?.[0]?.version ?? 0) + 1;
  const token = newToken();
  const path = `${projectId}/v${version}-${newToken().slice(0, 12)}.pdf`;
  await upload(service, path, bytes);

  const title = `Agreement: ${project.name}`;
  const { data: row, error } = await db
    .from("contracts")
    .insert({
      project_id: projectId,
      client_id: project.client_id,
      version,
      title,
      signer_name: client?.name ?? null,
      signer_email: email,
      pdf_path: path,
      pdf_sha256: sha256(bytes),
      token_hash: sha256(token),
      expires_at: new Date(Date.now() + LINK_DAYS * 86_400_000).toISOString(),
    })
    .select("id")
    .single();
  if (error || !row)
    return { ok: false, error: "Could not create the contract" };

  // Only one version can be signable at a time.
  const open = (previous || []).filter(
    (c) => c.status === "sent" || c.status === "viewed",
  );
  for (const old of open) {
    await db.from("contracts").update({ status: "voided" }).eq("id", old.id);
    await logEvent(db, old.id, "voided (replaced by a new version)");
  }

  const link = `${getSiteUrl()}/sign/${token}`;
  const sent = await sendMail({
    from: FROM,
    to: [email],
    subject: `Please sign: ${title}`,
    // Plain text on purpose: no HTML layout or branding, the link is shown as-is.
    text: `Hi${client?.name ? ` ${client.name}` : ""},

Meteoric has sent you ${title} to review and sign.

Review and sign: ${link}

The link works for ${LINK_DAYS} days. If you did not expect this email, ignore it.`,
  });
  if (sent.error) {
    await db.from("contracts").update({ status: "voided" }).eq("id", row.id);
    await logEvent(db, row.id, "voided (invite email failed)");
    return { ok: false, error: "The invite email could not be sent" };
  }
  await logEvent(db, row.id, `sent to ${email}`);
  // WhatsApp copy of the invite. Best effort: skipped when the 24h window is closed.
  await notifyWhatsappAuto(
    await signerPhone(service, project.client_id, email),
    [
      {
        kind: "text",
        text: contractInviteMessage(client?.name, title, link, LINK_DAYS),
      },
    ],
  );
  return { ok: true, contractId: row.id, signerEmail: email };
}

export async function findByToken(
  service: SupabaseClient,
  token: string,
): Promise<Contract | null> {
  if (!isToken(token)) return null;
  const { data } = await service
    .from("contracts")
    .select("*")
    .eq("token_hash", sha256(token))
    .maybeSingle();
  return (data as Contract) ?? null;
}

/** Marks the first time the signer opens the document. Signing is only allowed after this. */
export async function markViewed(
  service: SupabaseClient,
  contract: Contract,
  visitor: Visitor,
) {
  if (contract.status !== "sent") return;
  const { data } = await service
    .from("contracts")
    .update({ status: "viewed", updated_at: new Date().toISOString() })
    .eq("id", contract.id)
    .eq("status", "sent")
    .select("id");
  if (data?.length)
    await logEvent(service, contract.id, "document opened", visitor);
}

export async function sendCode(
  service: SupabaseClient,
  contract: Contract,
  visitor: Visitor,
): Promise<Result> {
  if (!isSignable(contract))
    return { ok: false, error: "This link can no longer be signed" };
  const { data: otp } = await service
    .from("contract_otps")
    .select("sends, sent_at")
    .eq("contract_id", contract.id)
    .maybeSingle();
  if (
    otp &&
    Date.now() - new Date(otp.sent_at).getTime() < CODE_RESEND_SECONDS * 1000
  ) {
    return {
      ok: false,
      error: "A code was just sent. Wait a minute before asking again.",
    };
  }
  if (otp && otp.sends >= CODE_MAX_SENDS) {
    return {
      ok: false,
      error: "Too many codes requested. Ask Meteoric to send a new link.",
    };
  }
  const code = newCode();
  const { error } = await service.from("contract_otps").upsert({
    contract_id: contract.id,
    code_hash: hashCode(contract.id, code),
    expires_at: new Date(Date.now() + CODE_MINUTES * 60_000).toISOString(),
    attempts: 0,
    sends: (otp?.sends ?? 0) + 1,
    sent_at: new Date().toISOString(),
  });
  if (error) return { ok: false, error: "Could not create a code" };
  const sent = await sendMail({
    from: FROM,
    to: [contract.signer_email],
    subject: `${code} is your signing code`,
    html: `<p>Your code to sign <b>${escapeHtml(contract.title)}</b>:</p>
<p style="font-size:28px;letter-spacing:6px"><b>${code}</b></p>
<p>It works for ${CODE_MINUTES} minutes. Never share it.</p>`,
  });
  if (sent.error) return { ok: false, error: "The code could not be emailed" };
  await logEvent(service, contract.id, "code emailed", visitor);
  return { ok: true };
}

export async function signContract(
  service: SupabaseClient,
  contract: Contract,
  input: {
    code?: unknown;
    name?: unknown;
    consent?: unknown;
    signature?: unknown;
  },
  visitor: Visitor,
): Promise<Result> {
  if (!isSignable(contract))
    return { ok: false, error: "This link can no longer be signed" };
  if (contract.status !== "viewed")
    return { ok: false, error: "Open and read the agreement first" };
  const name = cleanName(input.name);
  if (!name) return { ok: false, error: "Type your full name" };
  if (input.consent !== true)
    return { ok: false, error: "Tick the box to agree" };
  const raw = decodeSignature(input.signature);
  if (!raw) return { ok: false, error: "Draw your signature" };
  if (typeof input.code !== "string" || !/^\d{6}$/.test(input.code)) {
    return { ok: false, error: "Enter the 6 digit code" };
  }

  // Re-encode before the code is spent, so a bad image does not cost the signer their code.
  let signature: Buffer;
  try {
    const { data: alpha, info } = await sharp(raw, {
      limitInputPixels: 4_000_000,
    })
      .ensureAlpha()
      .extractChannel("alpha")
      .raw()
      .toBuffer({ resolveWithObject: true });
    const problem = signatureProblem(alpha, info.width, info.height);
    if (problem) return { ok: false, error: problem };
    signature = await sharp(raw, { limitInputPixels: 4_000_000 })
      .trim()
      .resize({
        width: 800,
        height: 300,
        fit: "inside",
        withoutEnlargement: true,
      })
      .png()
      .toBuffer();
  } catch {
    return { ok: false, error: "Draw your signature" };
  }

  const { data: valid, error: otpError } = await service.rpc(
    "check_contract_otp",
    {
      p_contract: contract.id,
      p_hash: hashCode(contract.id, input.code),
    },
  );
  if (otpError || valid !== true) {
    await logEvent(service, contract.id, "wrong or expired code", visitor);
    return {
      ok: false,
      error: "That code is wrong or expired. Ask for a new one.",
    };
  }
  await logEvent(service, contract.id, "email confirmed with code", visitor);

  const original = await download(service, contract.pdf_path);
  if (sha256(original) !== contract.pdf_sha256) {
    console.error(
      "[contracts] stored document does not match its hash",
      contract.id,
    );
    return {
      ok: false,
      error:
        "This document failed a safety check. Ask Meteoric for a new link.",
    };
  }
  const { data: events } = await service
    .from("contract_events")
    .select("event, at")
    .eq("contract_id", contract.id)
    .order("at", { ascending: true });

  const signedAt = new Date();
  const signed = await stampSignature(original, signature, {
    title: contract.title,
    signerName: name,
    signerEmail: contract.signer_email,
    signedAt,
    ip: visitor.ip,
    userAgent: visitor.userAgent,
    documentSha256: contract.pdf_sha256,
    consent: CONSENT_TEXT,
    events: events || [],
  });
  const signedPath = contract.pdf_path.replace(
    /\.pdf$/,
    `-signed-${newToken().slice(0, 8)}.pdf`,
  );
  await upload(service, signedPath, signed);

  // The status filter makes a second submit, or a contract voided meanwhile, a no-op.
  const { data: updated } = await service
    .from("contracts")
    .update({
      status: "signed",
      signer_name: name,
      signed_at: signedAt.toISOString(),
      signed_pdf_path: signedPath,
      signed_pdf_sha256: sha256(signed),
      consent_text: CONSENT_TEXT,
      updated_at: signedAt.toISOString(),
    })
    .eq("id", contract.id)
    .eq("status", "viewed")
    .select("id");
  if (!updated?.length)
    return { ok: false, error: "This link can no longer be signed" };
  await logEvent(service, contract.id, `signed by ${name}`, visitor);
  // Push to the admin's phones, if FCM is configured. Never blocks or fails the signing.
  await pushToAllDevices({
    title: "Contract signed",
    body: `${name} signed ${contract.title}. Countersign it to finish.`,
    data: {
      type: "contract",
      contract_id: String(contract.id),
      project_id: String(contract.project_id),
    },
  }).catch(() => undefined);

  const attachments = [
    {
      filename: "signed-agreement.pdf",
      content: Buffer.from(signed).toString("base64"),
    },
  ];
  const recipients = [contract.signer_email, process.env.ADMIN_EMAIL].filter(
    Boolean,
  ) as string[];
  for (const to of recipients) {
    const sent = await sendMail({
      from: FROM,
      to: [to],
      subject: `Signed: ${contract.title}`,
      html: `<p><b>${escapeHtml(contract.title)}</b> was signed by ${escapeHtml(name)}. The signed copy is attached.</p>`,
      attachments,
    });
    if (sent.error)
      console.error("[contracts] signed copy email failed", contract.id);
  }
  await notifyWhatsappAuto(
    await signerPhone(service, contract.client_id, contract.signer_email),
    [
      {
        kind: "file",
        filename: "signed-agreement.pdf",
        content: Buffer.from(signed),
        caption: contractSignedMessage(name, contract.title),
      },
    ],
  );
  return { ok: true };
}

const ADMIN_SIGNATURE_PATH = "_countersign/meteoric.png";

/** Stores Meteoric's signature image once. The same checks as the client signature apply. */
export async function saveCountersignature(
  service: SupabaseClient,
  dataUrl: unknown,
): Promise<Result> {
  const raw = decodeSignature(dataUrl);
  if (!raw) return { ok: false, error: "Draw the signature" };
  let png: Buffer;
  try {
    const { data: alpha, info } = await sharp(raw, {
      limitInputPixels: 4_000_000,
    })
      .ensureAlpha()
      .extractChannel("alpha")
      .raw()
      .toBuffer({ resolveWithObject: true });
    const problem = signatureProblem(alpha, info.width, info.height);
    if (problem) return { ok: false, error: problem };
    png = await sharp(raw)
      .trim()
      .resize({
        width: 800,
        height: 300,
        fit: "inside",
        withoutEnlargement: true,
      })
      .png()
      .toBuffer();
  } catch {
    return { ok: false, error: "Draw the signature" };
  }
  const { error } = await service.storage
    .from(BUCKET)
    .upload(ADMIN_SIGNATURE_PATH, png, {
      contentType: "image/png",
      upsert: true,
    });
  if (error) return { ok: false, error: "Could not save the signature" };
  return { ok: true };
}

export async function hasCountersignature(
  service: SupabaseClient,
): Promise<boolean> {
  const { data } = await service.storage
    .from(BUCKET)
    .list("_countersign", { search: "meteoric.png" });
  return (data || []).some((f) => f.name === "meteoric.png");
}

/** The saved signature as a PNG data URL (for a preview) and when it was last saved, or null when none. */
export async function getCountersignaturePreview(
  service: SupabaseClient,
): Promise<{ image: string; updatedAt: string | null } | null> {
  const { data: file } = await service.storage
    .from(BUCKET)
    .download(ADMIN_SIGNATURE_PATH);
  if (!file) return null;
  const { data: meta } = await service.storage
    .from(BUCKET)
    .list("_countersign", { search: "meteoric.png" });
  const row = (meta || []).find((f) => f.name === "meteoric.png");
  const png = Buffer.from(await file.arrayBuffer());
  return {
    image: `data:image/png;base64,${png.toString("base64")}`,
    updatedAt: row?.updated_at ?? null,
  };
}

/** Staff action. `db` is the caller (RLS applies); the signed bytes are read with the service client. */
export async function countersignContract(
  db: SupabaseClient,
  service: SupabaseClient,
  contractId: number,
  by: string,
): Promise<Result<{ signerEmail: string }>> {
  const { data: contract } = await db
    .from("contracts")
    .select("*")
    .eq("id", contractId)
    .single();
  if (!contract) return { ok: false, error: "Contract not found" };
  if (contract.status !== "signed")
    return { ok: false, error: "Only a signed contract can be countersigned" };
  if (!contract.signed_pdf_path)
    return { ok: false, error: "Signed copy is missing" };

  const { data: adminFile, error: adminErr } = await service.storage
    .from(BUCKET)
    .download(ADMIN_SIGNATURE_PATH);
  if (adminErr || !adminFile)
    return {
      ok: false,
      error: "Save your signature first (Countersign setup)",
    };

  const signed = await download(service, contract.signed_pdf_path);
  if (sha256(signed) !== contract.signed_pdf_sha256) {
    return { ok: false, error: "Signed copy failed its integrity check" };
  }
  const at = new Date();
  const completed = await countersignPdf(
    signed,
    new Uint8Array(await adminFile.arrayBuffer()),
    {
      signerName: contract.signer_name || contract.signer_email,
      countersignedAt: at,
      signedSha256: contract.signed_pdf_sha256,
      by,
    },
  );
  const path = contract.signed_pdf_path.replace(/\.pdf$/, "-completed.pdf");
  await upload(service, path, completed);

  const { data: updated } = await service
    .from("contracts")
    .update({
      status: "completed",
      completed_pdf_path: path,
      completed_pdf_sha256: sha256(completed),
      countersigned_at: at.toISOString(),
      countersigned_by: by,
      updated_at: at.toISOString(),
    })
    .eq("id", contractId)
    .eq("status", "signed")
    .select("id");
  if (!updated?.length)
    return {
      ok: false,
      error: "This contract changed while it was being countersigned",
    };
  await logEvent(service, contractId, `countersigned by ${by}`);

  const attachments = [
    {
      filename: "completed-agreement.pdf",
      content: Buffer.from(completed).toString("base64"),
    },
  ];
  for (const to of [contract.signer_email, process.env.ADMIN_EMAIL].filter(
    Boolean,
  ) as string[]) {
    await sendMail({
      from: FROM,
      to: [to],
      subject: `Completed: ${contract.title}`,
      html: `<p><b>${escapeHtml(contract.title)}</b> is signed by the client and countersigned by Meteoric. The completed copy is attached.</p>`,
      attachments,
    });
  }
  await notifyWhatsappAuto(
    await signerPhone(service, contract.client_id, contract.signer_email),
    [
      {
        kind: "file",
        filename: "completed-agreement.pdf",
        content: Buffer.from(completed),
        caption: contractCompletedMessage(contract.signer_name, contract.title),
      },
    ],
  );
  return { ok: true, signerEmail: contract.signer_email };
}
