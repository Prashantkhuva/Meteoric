import {
  loadContract,
  reply,
  sameOrigin,
  tooMany,
  visitorOf,
} from "@/lib/contracts/http";
import { signContract } from "@/lib/contracts/service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  if (!sameOrigin(request)) return reply({ error: "Not allowed" }, 403);
  const visitor = visitorOf(request);
  if (tooMany(`sign:${visitor.ip}`, 15, 600_000))
    return reply({ error: "Too many requests" }, 429);
  if (Number(request.headers.get("content-length")) > 500_000)
    return reply({ error: "Too large" }, 413);
  const { token } = await params;
  const found = await loadContract(token);
  if (!found) return reply({ error: "Not found" }, 404);

  let input: Record<string, unknown>;
  try {
    input = await request.json();
  } catch {
    return reply({ error: "Bad request" }, 400);
  }
  try {
    const result = await signContract(
      found.service,
      found.contract,
      input ?? {},
      visitor,
    );
    return result.ok
      ? reply({ success: true })
      : reply({ error: result.error }, 400);
  } catch (err) {
    console.error(
      "[contracts] signing failed",
      found.contract.id,
      (err as Error).name,
    );
    return reply(
      { error: "Could not sign right now. Ask for a new code and try again." },
      500,
    );
  }
}
