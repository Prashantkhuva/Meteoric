// Claim -> send -> release-on-failure for one reminder. No "@/" imports so node tests can load it directly.
// The claim is the unique dedupe row: only one caller can win it. A send that is not accepted by the
// provider releases the claim so a later run can retry. "accepted" means the provider took the message,
// not that it was delivered.

export type ReminderOutcome = "accepted" | "duplicate" | "failed";

export interface ReminderDeps {
  claim: (dedupeKey: string) => Promise<boolean>;
  release: (dedupeKey: string) => Promise<void>;
  send: () => Promise<unknown>;
}

function errorName(err: unknown): string {
  const name = (err as { name?: unknown } | null)?.name;
  return typeof name === "string" && name ? name : "unknown_error";
}

export async function deliverReminderOnce(
  dedupeKey: string,
  deps: ReminderDeps,
): Promise<{ outcome: ReminderOutcome; reason?: string }> {
  if (!(await deps.claim(dedupeKey))) return { outcome: "duplicate" };

  let reason: string | null = null;
  try {
    const res = (await deps.send()) as { error?: unknown } | null | undefined;
    if (!res) reason = "no_result";
    else if (res.error) reason = errorName(res.error);
  } catch (err) {
    reason = errorName(err);
  }

  if (reason === null) return { outcome: "accepted" };

  try {
    await deps.release(dedupeKey);
  } catch (err) {
    console.error("[follow-up] claim release failed:", errorName(err));
  }
  console.error(
    `[follow-up] reminder not sent (${reason}); claim released for retry`,
  );
  return { outcome: "failed", reason };
}
