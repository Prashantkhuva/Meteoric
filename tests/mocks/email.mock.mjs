// Mock email module: records calls, never sends.
export async function sendPaymentConfirmation(...args) {
  const m = globalThis.__mock;
  m.emailCalls.push(args);
  if (m.emailFails) throw new Error("email provider down");
  return { data: { id: "mock" }, error: null };
}
