// Contract MCP tools: tier, input limits, previews that never act, and handlers that call only their deps.
import test from "node:test";
import assert from "node:assert/strict";
import { getTool, tools } from "../src/lib/mcp/tools/index.js";

const CONTRACT_TOOLS = [
  "contracts_list",
  "contract_send",
  "contract_void",
  "contract_countersign",
];

test("contract tools: list is read tier, the rest need confirmation", () => {
  assert.equal(getTool("contracts_list").tier, "read");
  for (const name of [
    "contract_send",
    "contract_void",
    "contract_countersign",
  ]) {
    assert.equal(getTool(name).tier, "confirm", name);
    assert.equal(typeof getTool(name).preview, "function", name);
  }
  for (const name of CONTRACT_TOOLS)
    assert.ok(tools.includes(getTool(name)), name);
});

test("contract_send rejects a bad email and a missing project id", () => {
  const schema = getTool("contract_send").inputSchema;
  assert.equal(
    schema.safeParse({ project_id: 1, signer_email: "not-an-email" }).success,
    false,
  );
  assert.equal(schema.safeParse({ project_id: 0 }).success, false);
  assert.equal(schema.safeParse({ project_id: 3 }).success, true);
});

test("contract_void preview refuses a contract that cannot be cancelled and never calls the write", async () => {
  let wrote = false;
  const ctx = {
    deps: {
      read: {
        getContract: async () => ({
          data: { id: 5, version: 2, status: "signed" },
          error: null,
        }),
      },
      write: {
        voidContract: async () => ((wrote = true), { data: [{ id: 5 }] }),
      },
    },
  };
  const out = await getTool("contract_void").preview({ id: 5 }, ctx);
  assert.match(out.error, /cannot be cancelled/);
  assert.equal(wrote, false);
});

test("contract_countersign preview names the signer and does not sign", async () => {
  let signed = false;
  const ctx = {
    deps: {
      read: {
        getContract: async () => ({
          data: {
            id: 8,
            status: "signed",
            signer_email: "riya@example.com",
            signer_name: "Riya",
          },
          error: null,
        }),
      },
      write: {
        countersignContract: async () => ((signed = true), { ok: true }),
      },
    },
  };
  const out = await getTool("contract_countersign").preview({ id: 8 }, ctx);
  assert.match(out.summary, /Riya/);
  assert.equal(out.recipient_email, "riya@example.com");
  assert.equal(signed, false);
});
