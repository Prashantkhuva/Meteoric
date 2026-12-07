import { createMcpHandler } from "mcp-handler";
import { createServiceClient } from "@/lib/supabase/service";
import { createSupabaseAuthDeps } from "@/lib/mcp/auth";
import { createSupabaseConfirmStore } from "@/lib/mcp/confirm";
import { createSupabaseAuditStore } from "@/lib/mcp/audit";
import { createRateLimiter, runTool } from "@/lib/mcp/runner";
import { tools } from "@/lib/mcp/tools/index";
import { createReadDeps } from "@/lib/mcp/read-deps";
import { createWriteDeps } from "@/lib/mcp/write-deps";
import { gateMcpRequest, registerMcpTools } from "@/lib/mcp/http";
import { toolEnv } from "@/lib/mcp/tool-env";

// Auth decodes JWTs with Buffer, so this must run on Node.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const rateLimiter = createRateLimiter();

async function handle(request: Request): Promise<Response> {
  const env = process.env;
  // Fail closed on MCP_ENABLED before touching Supabase (the gate checks it again).
  if (env.MCP_ENABLED !== "true")
    return Response.json({ error: "MCP disabled" }, { status: 503 });

  const supabase = createServiceClient();
  if (!supabase)
    return Response.json({ error: "MCP unavailable" }, { status: 503 });

  const gate = await gateMcpRequest(request, {
    env,
    ...createSupabaseAuthDeps(supabase),
  });
  if (gate instanceof Response) return gate;

  // The gate already verified this header; the read deps need the token to query as that user.
  const token = /^Bearer\s+(\S+)\s*$/i.exec(
    request.headers.get("authorization") ?? "",
  )?.[1];
  if (!token)
    return Response.json({ error: "MCP unavailable" }, { status: 503 });

  const ctx = {
    userId: gate.userId,
    clientId: gate.clientId,
    // The runner reads only this flag; never hand tools the whole process.env.
    env: toolEnv(env),
    deps: {
      confirmStore: createSupabaseConfirmStore(supabase),
      auditStore: createSupabaseAuditStore(supabase),
      now: () => new Date(),
      rateLimiter,
      read: createReadDeps(token),
      write: createWriteDeps(token),
    },
  };
  const handler = createMcpHandler(
    (server) => registerMcpTools(server, tools, { ctx, runTool }),
    { serverInfo: { name: "meteoric-admin", version: "1.0.0" } },
  );
  return handler(request);
}

export { handle as GET, handle as POST, handle as DELETE };
