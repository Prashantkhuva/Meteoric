import {
  loadContract,
  PRIVATE_HEADERS,
  tooMany,
  visitorOf,
} from "@/lib/contracts/http";
import { download, markViewed } from "@/lib/contracts/service";

// The agreement as sent, or the signed copy once signed. Voided and declined links serve nothing.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const visitor = visitorOf(request);
  if (tooMany(`doc:${visitor.ip}`, 30, 60_000))
    return new Response("Too many requests", { status: 429 });
  const { token } = await params;
  const found = await loadContract(token);
  if (!found)
    return new Response("Not found", { status: 404, headers: PRIVATE_HEADERS });
  const { service, contract } = found;

  const signed =
    contract.status === "signed" || contract.status === "completed";
  const open =
    (contract.status === "sent" || contract.status === "viewed") &&
    new Date(contract.expires_at) > new Date();
  if (!signed && !open)
    return new Response("Not found", { status: 404, headers: PRIVATE_HEADERS });

  // The countersigned copy once Meteoric has countersigned; the client copy until then.
  const path =
    contract.status === "completed" && contract.completed_pdf_path
      ? contract.completed_pdf_path
      : signed && contract.signed_pdf_path
        ? contract.signed_pdf_path
        : contract.pdf_path;
  const bytes = await download(service, path);
  if (open) await markViewed(service, contract, visitor);
  return new Response(bytes as unknown as BodyInit, {
    headers: {
      ...PRIVATE_HEADERS,
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="agreement.pdf"',
    },
  });
}
