// Tool runner: every MCP tool call goes through runTool. It validates args, rate-limits per
// user, gates writes on MCP_WRITES_ENABLED, runs the confirm flow for Confirm-tier tools and
// writes exactly one audit row per call. Errors returned to the client are fixed strings so
// thrown messages (which may hold DB internals) never leak.
// ctx = { userId, clientId, env, deps }, deps = { confirmStore, auditStore, now, rateLimiter }.
import { issueConfirm, consumeConfirm } from "./confirm.js";
import { stripShareTokens } from "./scrub.js";
import { writeAudit } from "./audit.js";

const TIERS = ["read", "change", "confirm"];

export function defineTool({
  name,
  tier,
  description,
  inputSchema,
  handler,
  preview,
}) {
  if (typeof name !== "string" || !name)
    throw new TypeError("Tool name must be a non-empty string");
  if (!TIERS.includes(tier))
    throw new TypeError(
      `Tool ${name}: tier must be one of ${TIERS.join(", ")}`,
    );
  if (typeof handler !== "function")
    throw new TypeError(`Tool ${name}: handler must be a function`);
  if (tier === "confirm" && typeof preview !== "function")
    throw new TypeError(
      `Tool ${name}: confirm tier requires a preview function`,
    );
  return Object.freeze({
    name,
    tier,
    description,
    inputSchema,
    handler,
    preview,
  });
}

// shortcut: in-memory per server instance, limits are per instance on serverless; upgrade to a DB/Redis counter if abuse seen
export function createRateLimiter({ limit = 60, windowMs = 60000 } = {}) {
  const hits = new Map();
  return {
    check(userId, nowMs) {
      const recent = (hits.get(userId) ?? []).filter(
        (t) => nowMs - t < windowMs,
      );
      const allowed = recent.length < limit;
      if (allowed) recent.push(nowMs);
      hits.set(userId, recent);
      return allowed;
    },
  };
}

const fail = (error, code, extra) => ({ error, code, ...extra });
const isPlainObject = (v) =>
  v !== null &&
  typeof v === "object" &&
  Object.getPrototypeOf(v) === Object.prototype;

export async function runTool(tool, args, ctx) {
  const { userId, clientId, env, deps } = ctx;
  const start = deps.now();
  let auditArgs = args;

  const finish = async (outcome, result) => {
    await writeAudit(
      {
        userId,
        clientId,
        tool: tool.name,
        tier: tool.tier,
        args: auditArgs,
        outcome,
        durationMs: deps.now().getTime() - start.getTime(),
      },
      deps.auditStore,
    );
    // Last line of defence: no output carries a share_token, whatever the tool returned.
    return stripShareTokens(result);
  };

  // A write handler that returns { error } (fail(), writeResult) failed: audit it as an error, not a success.
  // Read tools keep "ok": an { error } there is an answer (e.g. "Lead not found"), not a failed action.
  const finishHandled = (outcome, result) =>
    finish(
      tool.tier !== "read" &&
        result &&
        typeof result === "object" &&
        "error" in result
        ? "error"
        : outcome,
      result,
    );

  if (args !== undefined && !isPlainObject(args)) {
    auditArgs = undefined;
    return finish("rejected", fail("Invalid arguments", "invalid_args"));
  }

  // confirm_token is reserved: never part of hashed, previewed or handled args.
  const { confirm_token: token, ...clean } = args ?? {};
  auditArgs = clean;

  if (!deps.rateLimiter.check(userId, start.getTime()))
    return finish("rejected", fail("Rate limit exceeded", "rate_limited"));

  if (tool.tier !== "read" && env?.MCP_WRITES_ENABLED !== "true")
    return finish("rejected", fail("writes disabled", "writes_disabled"));

  try {
    if (tool.tier !== "confirm")
      return finishHandled("ok", await tool.handler(clean, ctx));

    const confirmArgs = {
      userId,
      tool: tool.name,
      args: clean,
      store: deps.confirmStore,
    };
    if (token === undefined) {
      const preview = await tool.preview(clean, ctx);
      // A preview that reports an error (missing record, blocked) issues no token.
      if (preview && typeof preview === "object" && "error" in preview)
        return finish("error", preview);
      const { token: newToken, expiresAt } = await issueConfirm({
        ...confirmArgs,
        now: deps.now(),
      });
      return finish("confirm_issued", {
        preview,
        confirm_token: newToken,
        expires_at: expiresAt,
      });
    }

    const check = await consumeConfirm({
      ...confirmArgs,
      token,
      now: deps.now(),
    });
    if (!check.ok)
      return finish(
        "rejected",
        fail("Confirmation failed", "confirm_failed", { reason: check.reason }),
      );
    return finishHandled("confirm_used", await tool.handler(clean, ctx));
  } catch {
    return finish("error", fail("Tool failed", "tool_failed"));
  }
}
