import { z } from "zod";

export const VALID_LEAD_STATUSES = ["inquiry", "discovery", "proposal", "in_progress", "completed", "lost"];
export const VALID_LEAD_SOURCES = ["website", "cal.com", "manual", "csv_import", "whatsapp", "other"];
export const IMPORT_STATUS_MAP: Record<string, string> = {
  new: "inquiry",
  inquiry: "inquiry",
  cold: "inquiry",
  contacted: "discovery",
  discovery: "discovery",
  warm: "discovery",
  qualified: "proposal",
  proposal: "proposal",
  hot: "proposal",
  in_progress: "in_progress",
  "in progress": "in_progress",
  completed: "completed",
  won: "completed",
  lost: "lost",
};
export const IMPORT_SOURCE_MAP: Record<string, string> = {
  website: "website",
  web: "website",
  "cal.com": "cal.com",
  cal: "cal.com",
  booking: "cal.com",
  manual: "manual",
  import: "csv_import",
  csv: "csv_import",
  csv_import: "csv_import",
  whatsapp: "whatsapp",
  wa: "whatsapp",
  other: "other",
};
export function normalizeImportStatus(raw: unknown) {
  if (raw == null || !String(raw).trim()) return null;
  return IMPORT_STATUS_MAP[String(raw).trim().toLowerCase()] || null;
}
export function normalizeImportSource(raw: unknown) {
  if (raw == null || !String(raw).trim()) return null;
  return IMPORT_SOURCE_MAP[String(raw).trim().toLowerCase()] || "other";
}
export const VALID_CLIENT_STATUSES = ["onboarding", "active", "at_risk", "inactive", "churned"];
export const VALID_PROPOSAL_STATUSES = ["draft", "sent", "viewed", "accepted", "rejected"];
export const VALID_INVOICE_STATUSES = ["draft", "sent", "partial", "paid", "overdue", "cancelled"];
export const VALID_PROJECT_STATUSES = ["planning", "in_progress", "review", "completed", "on_hold", "cancelled"];
export const VALID_REVIEW_STATUSES = ["pending", "approved", "rejected"];

const VALID_COLUMNS = [
  "name", "email", "status", "created_at", "invoice_number", "total",
  "budget", "deadline", "title", "company", "phone", "ai_score",
];

const phoneRegex = /^[\d\s\-+().]{6,20}$/;

export const idSchema = z.union([z.number(), z.string()]).transform((v) => Number(v));

export const emailSchema = z
  .string()
  .email("Invalid email address")
  .max(320, "Email too long")
  .transform((v) => v.toLowerCase().trim());

export const nameSchema = z
  .string()
  .min(1, "Name is required")
  .max(200, "Name too long")
  .transform((v) => v.trim());

export const phoneSchema = z
  .string()
  .max(20)
  .regex(phoneRegex, "Invalid phone number")
  .optional()
  .or(z.literal(""))
  .transform((v) => (v ? v.trim() : null));

export const companySchema = z
  .string()
  .max(200)
  .optional()
  .or(z.literal(""))
  .transform((v) => (v ? v.trim() : null));

export const statusSchema = (validStatuses: readonly string[]) =>
  z.enum(validStatuses, { message: "Invalid status value" });

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(15),
  search: z.string().max(200).default(""),
  status: z.string().max(50).default("all"),
  score: z.string().max(50).default("all"),
  source: z.string().max(50).default("all"),
  col: z
    .string()
    .refine((v) => v === "" || VALID_COLUMNS.includes(v), "Invalid sort column")
    .default(""),
  dir: z.enum(["asc", "desc"]).default("asc"),
  sort: z.string().max(50).default("newest"),
});

export const leadSchema = z.object({
  name: nameSchema,
  email: emailSchema.optional().or(z.literal("")),
  phone: phoneSchema,
  company: companySchema,
  services: z.string().max(500).optional().or(z.literal("")).transform((v) => v?.trim() || null),
  budget: z.string().max(200).optional().or(z.literal("")).transform((v) => v?.trim() || null),
  currency: z.string().max(10).optional().or(z.literal("")).transform((v) => v?.trim() || "USD"),
  details: z.string().max(5000).optional().or(z.literal("")).transform((v) => v?.trim() || null),
  notes: z.string().max(2000).optional().or(z.literal("")).transform((v) => v?.trim() || null),
  follow_up_at: z
    .string()
    .max(10)
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format")
    .optional()
    .or(z.literal(""))
    .transform((v) => v || null),
  follow_up_time: z
    .string()
    .max(5)
    .regex(/^\d{2}:\d{2}$/, "Invalid time format")
    .optional()
    .or(z.literal(""))
    .transform((v) => v || null),
  follow_up_note: z
    .string()
    .max(280)
    .optional()
    .or(z.literal(""))
    .transform((v) => v?.trim() || null),
  follow_up_status: z
    .enum(["pending", "completed", "rescheduled", "skipped"])
    .optional()
    .or(z.literal(""))
    .transform((v) => v || null),
  timeline: z.string().max(100).optional().or(z.literal("")).transform((v) => v?.trim() || null),
  source: z.string().max(50).optional().or(z.literal("")).transform((v) => v?.trim() || null),
});

export const leadImportRowSchema = leadSchema.extend({
  status: z.string().max(50).optional().or(z.literal("")),
});

export const clientSchema = z.object({
  name: nameSchema,
  email: emailSchema.optional().or(z.literal("")),
  phone: phoneSchema,
  company: companySchema,
});

export const proposalSchema = z.object({
  id: idSchema.optional(),
  lead_id: z.string().optional().or(z.literal("")).transform((v) => v || null),
  title: nameSchema,
  status: statusSchema(VALID_PROPOSAL_STATUSES).optional(),
  content: z.any().optional(),
  pricing: z.any().optional(),
  currency: z.string().max(10).optional().default("USD"),
  timeline: z.string().max(5000).optional().or(z.literal("")).transform((v) => v?.trim() || null),
  terms: z.string().max(10000).optional().or(z.literal("")).transform((v) => v?.trim() || null),
});

const invoiceItemSchema = z.object({
  description: z.string().max(500),
  quantity: z.coerce.number().min(0).max(99999),
  rate: z.coerce.number().min(0).max(9999999),
});

export const invoiceSchema = z.object({
  id: idSchema.optional(),
  client_id: z.string().optional().or(z.literal("")).transform((v) => v || null),
  proposal_id: z.string().optional().or(z.literal("")).transform((v) => v || null),
  bank_account_id: z.string().optional().or(z.literal("")).transform((v) => v || null),
  project_id: z.string().optional().or(z.literal("")).transform((v) => v || null),
  status: statusSchema(VALID_INVOICE_STATUSES).optional(),
  items: z.array(invoiceItemSchema).optional().default([]),
  tax: z.coerce.number().min(0).max(9999999).optional().default(0),
  currency: z.string().max(10).optional().default("USD"),
  notes: z.string().max(5000).optional().or(z.literal("")).transform((v) => v?.trim() || null),
  terms: z.string().max(10000).optional().or(z.literal("")).transform((v) => v?.trim() || null),
  due_date: z.string().max(20).optional().or(z.literal("")).transform((v) => v || null),
});

export const bankAccountSchema = z.object({
  id: idSchema.optional(),
  label: z.string().min(1).max(100),
  bank_name: z.string().max(100).optional().or(z.literal("")).transform((v) => v?.trim() || null),
  account_holder: z.string().min(1).max(200),
  account_number: z.string().max(50).optional().or(z.literal("")).transform((v) => v?.trim() || null),
  iban: z.string().max(50).optional().or(z.literal("")).transform((v) => v?.trim() || null),
  swift_bic: z.string().max(20).optional().or(z.literal("")).transform((v) => v?.trim() || null),
  routing_number: z.string().max(30).optional().or(z.literal("")).transform((v) => v?.trim() || null),
  ifsc: z.string().max(20).optional().or(z.literal("")).transform((v) => v?.trim() || null),
  upi_id: z.string().max(100).optional().or(z.literal("")).transform((v) => v?.trim() || null),
  currency: z.string().max(10).optional().default("USD"),
  country: z.string().max(50).optional().or(z.literal("")).transform((v) => v?.trim() || null),
  // FormData sends booleans as strings; Boolean("false") is true, so map them explicitly.
  is_default: z
    .preprocess((v) => (v === "false" || v === "0" || v === "" ? false : v), z.coerce.boolean())
    .optional()
    .default(false),
});

export const projectSchema = z.object({
  id: idSchema.optional(),
  client_id: z.string().optional().or(z.literal("")).transform((v) => v || null),
  name: nameSchema,
  description: z.string().max(5000).optional().or(z.literal("")).transform((v) => v?.trim() || null),
  status: statusSchema(VALID_PROJECT_STATUSES).optional(),
  start_date: z.string().max(20).optional().or(z.literal("")).transform((v) => v || null),
  deadline: z.string().max(20).optional().or(z.literal("")).transform((v) => v || null),
  budget: z.coerce.number().min(0).max(999999999).optional().nullable().transform((v) => v ?? null),
  currency: z.string().max(5).optional().default('INR').transform((v) => v || 'INR'),
  services: z.string().max(1000).optional().or(z.literal("")).transform((v) => v?.trim() || null),
  notes: z.string().max(10000).optional().or(z.literal("")).transform((v) => v?.trim() || null),
});

export function sanitizeHtml(input: unknown) {
  if (typeof input !== "string") return input;
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, "")
    .replace(/<embed\b[^<]*(?:(?!<\/embed>)<[^<]*)*<\/embed>/gi, "")
    .replace(/<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi, "")
    .replace(/on\w+\s*=\s*"[^"]*"/gi, "")
    .replace(/on\w+\s*=\s*'[^']*'/gi, "")
    .replace(/javascript\s*:/gi, "");
}

export function sanitizeProposalContent(content: unknown) {
  if (!content) return content;
  if (typeof content === "string") {
    try {
      content = JSON.parse(content);
    } catch {
      return content;
    }
  }
  function walk(node: any) {
    if (node && typeof node === "object") {
      const attrs = node.attrs || {};
      if (attrs.href && typeof attrs.href === "string") {
        attrs.href = attrs.href.replace(/javascript\s*:/gi, "").trim();
      }
      if (node.content && Array.isArray(node.content)) {
        node.content.forEach(walk);
      }
    }
    return node;
  }
  return walk(content);
}

export function sanitizePricing(pricing: unknown) {
  if (!pricing) return [];
  if (typeof pricing === "string") {
    try {
      pricing = JSON.parse(pricing);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(pricing)) return [];
  return pricing.filter(
    (item) => item && typeof item === "object" && (item.description || item.rate)
  );
}

export function validateFormData<T extends z.ZodType>(
  schema: T,
  formData: FormData,
): z.output<T> {
  const raw = Object.fromEntries(formData.entries());
  const result = schema.safeParse(raw);
  if (!result.success) {
    const messages = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Validation failed: ${messages.join("; ")}`);
  }
  return result.data;
}
