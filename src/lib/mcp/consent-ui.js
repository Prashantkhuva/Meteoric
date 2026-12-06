// Pure state logic for the consent buttons. pending is null | "approve" | "deny".
const LABELS = { approve: "Approving…", deny: "Denying…" };

export const pendingLabel = (action) => LABELS[action] ?? "";
export const buttonsDisabled = (pending) => pending !== null;
export const shouldSubmit = (pending) => pending === null;

export function nextPending(pending, event) {
  if (event.type === "press") return pending === null ? event.action : pending;
  if (event.type === "error") return null;
  return pending;
}
