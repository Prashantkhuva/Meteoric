// Test-only module hook: maps "@/..." to src/ and swaps external side-effect modules for in-memory mocks.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const MOCKS = {
  "@/lib/supabase/service": "./service.mock.mjs",
  "@/lib/razorpay": "./razorpay.mock.mjs",
  "@/lib/email/email": "./email.mock.mjs",
  "@/lib/notifications": "./notifications.mock.mjs",
};

export async function resolve(specifier, context, next) {
  if (MOCKS[specifier]) {
    return {
      url: new URL(MOCKS[specifier], import.meta.url).href,
      shortCircuit: true,
    };
  }
  if (specifier.startsWith("@/")) {
    const ts = new URL(`../../src/${specifier.slice(2)}.ts`, import.meta.url);
    if (!existsSync(fileURLToPath(ts)))
      throw new Error(`test hook: no source for ${specifier}`);
    return { url: ts.href, shortCircuit: true };
  }
  return next(specifier, context);
}
