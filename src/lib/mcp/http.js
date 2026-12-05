// HTTP glue for the MCP endpoint, kept free of Next.js imports so node --test can load it.
// The route files wire real deps; everything here takes them injected.
import { z } from "zod";
import { verifyMcpRequest } from "./auth.js";

const METADATA_PATH = "/.well-known/oauth-protected-resource";

// RFC 9728 protected-resource metadata. Null when the Supabase URL is not configured.
export function protectedResourceMetadata({ env, origin }) {
  const supabaseUrl = env?.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  if (!supabaseUrl) return null;
  return {
    resource: `${origin}/api/mcp`,
    authorization_servers: [`${supabaseUrl}/auth/v1`],
    bearer_methods_supported: ["header"],
  };
}

// Returns { userId, clientId } on success, else a ready Response to send back.
export async function gateMcpRequest(request, deps) {
  const result = await verifyMcpRequest(request, deps);
  if (result.ok) return { userId: result.userId, clientId: result.clientId };

  const headers = {};
  if (result.status === 401) {
    const origin = new URL(request.url).origin;
    headers["WWW-Authenticate"] =
      `Bearer resource_metadata="${origin}${METADATA_PATH}"`;
  }
  return Response.json(
    { error: result.reason },
    { status: result.status, headers },
  );
}

// runTool result -> MCP CallToolResult. A handler may return nothing; send "null" text then.
export function toMcpResult(result) {
  const out = {
    content: [{ type: "text", text: JSON.stringify(result ?? null) }],
  };
  if (result && typeof result === "object" && "error" in result)
    out.isError = true;
  return out;
}

const ANNOTATIONS = {
  read: { readOnlyHint: true },
  change: { readOnlyHint: false, destructiveHint: false },
  confirm: { readOnlyHint: false, destructiveHint: true },
};

// The SDK validates args against inputSchema (zod strips unknown keys), so confirm-tier tools
// must declare confirm_token or the second call would lose it. Tool schemas are zod objects.
function toolInputSchema(tool) {
  const schema = tool.inputSchema ?? z.object({});
  if (tool.tier !== "confirm") return schema;
  return schema.extend({ confirm_token: z.string().optional() });
}

// Registers every tool on an McpServer; each call goes through runTool with the request ctx.
export function registerMcpTools(server, list, { ctx, runTool }) {
  for (const tool of list) {
    server.registerTool(
      tool.name,
      {
        description: tool.description,
        inputSchema: toolInputSchema(tool),
        annotations: ANNOTATIONS[tool.tier],
      },
      async (args) => toMcpResult(await runTool(tool, args, ctx)),
    );
  }
}
