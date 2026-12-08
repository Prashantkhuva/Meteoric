import {
  loadContract,
  reply,
  sameOrigin,
  tooMany,
  visitorOf,
} from "@/lib/contracts/http";
import { sendCode } from "@/lib/contracts/service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  if (!sameOrigin(request)) return reply({ error: "Not allowed" }, 403);
  const visitor = visitorOf(request);
  if (tooMany(`code:${visitor.ip}`, 10, 600_000))
    return reply({ error: "Too many requests" }, 429);
  const { token } = await params;
  const found = await loadContract(token);
  if (!found) return reply({ error: "Not found" }, 404);
  const result = await sendCode(found.service, found.contract, visitor);
  return result.ok
    ? reply({ success: true })
    : reply({ error: result.error }, 400);
}
