// bank_accounts_list: wrapper over getBankAccounts (ctx.deps.read.listBankAccounts). The action returns
// select("*"), so every account number field is masked to its last 4 characters here.
import { z } from "zod";
import { defineTool } from "../runner.js";
import { failed, maskBankAccount } from "../shape.js";

export const bankAccountsList = defineTool({
  name: "bank_accounts_list",
  tier: "read",
  description:
    "List bank accounts. Account number, IBAN, routing number, IFSC, SWIFT/BIC and UPI id are shown as the last 4 characters only.",
  inputSchema: z.object({}),
  async handler(_args, ctx) {
    const r = await ctx.deps.read.listBankAccounts();
    if (failed(r)) return { error: "Could not load bank accounts." };
    return { items: r.data.map(maskBankAccount) };
  },
});
