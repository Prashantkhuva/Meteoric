import { metadataCorsOptionsRequestHandler } from "mcp-handler";
import { protectedResourceMetadata } from "@/lib/mcp/http";

export const dynamic = "force-dynamic";

const CORS = { "Access-Control-Allow-Origin": "*" };

export function GET(request: Request): Response {
  const metadata = protectedResourceMetadata({
    env: process.env,
    headers: request.headers,
    url: request.url,
  });
  if (!metadata)
    return Response.json(
      { error: "Authorization server not configured" },
      { status: 503, headers: CORS },
    );
  return Response.json(metadata, { headers: CORS });
}

export const OPTIONS = metadataCorsOptionsRequestHandler();
