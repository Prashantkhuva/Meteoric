// Client journey: one place to see what is done and what is left, per project, worked out from the records
// that already exist (contracts, invoices, project status). Nothing is stored, so it cannot go stale.

export type StepState = "done" | "current" | "todo";
/** "you" = Meteoric has to act; "client" = waiting on the client; "none" = nothing left. */
export type Turn = "you" | "client" | "none";
/** Where the next step is done: the project (contract, delivery), a new invoice for it, or an existing invoice. */
export type NextAction = "project" | "new_invoice" | "invoice";

export interface JourneyStep {
  key: string;
  label: string;
  state: StepState;
  detail?: string;
}

export interface ProjectJourney {
  project_id: number;
  name: string;
  steps: JourneyStep[];
  done: number;
  total: number;
  /** What happens next on this project, or null when it is finished. */
  next: { label: string; turn: Turn; action: NextAction; invoice_id?: number } | null;
}

export interface ClientRollup {
  projects: number;
  finished: number;
  /** Projects where Meteoric has the next move. */
  yourMove: number;
  /** Projects waiting on the client. */
  waiting: number;
  next: { project: string; label: string; turn: Turn } | null;
}

interface ProjectRow {
  id: number;
  name: string;
  status: string;
}
interface ContractRow {
  project_id: number;
  status: string;
}
interface InvoiceRow {
  id?: number;
  project_id: number | null;
  status: string;
}

/** The contract that counts for a project: the furthest along among those not cancelled. */
const CONTRACT_RANK: Record<string, number> = {
  sent: 1,
  viewed: 1,
  signed: 2,
  completed: 3,
};

export function buildJourneys(input: {
  projects: ProjectRow[];
  contracts: ContractRow[];
  invoices: InvoiceRow[];
}): { journeys: ProjectJourney[]; rollup: ClientRollup } {
  const journeys: ProjectJourney[] = [];
  // With a single live project, invoices not linked to any project can only belong to it.
  const solo = input.projects.filter((p) => p.status !== "cancelled").length === 1;

  for (const p of input.projects) {
    if (p.status === "cancelled") continue;
    const delivered = p.status === "completed";
    // A delivered project is past its contract: older work may have no contract on file, so never ask for one.
    const rank = delivered
      ? 3
      : Math.max(
          0,
          ...input.contracts
            .filter((c) => c.project_id === p.id)
            .map((c) => CONTRACT_RANK[c.status] ?? 0),
        );
    const invoices = input.invoices.filter(
      (i) => (i.project_id === p.id || (solo && i.project_id == null)) && i.status !== "cancelled",
    );
    const sent = invoices.filter((i) => i.status !== "draft");
    const paid = sent.filter((i) => i.status === "paid");
    const overdue = sent.some((i) => i.status === "overdue");
    const allPaid = sent.length > 0 && paid.length === sent.length;

    // The invoice the next step is about: a draft to send, else the oldest one still unpaid.
    const draft = invoices.find((i) => i.status === "draft");
    const unpaid = sent.find((i) => i.status !== "paid");
    const raw: { key: string; label: string; done: boolean; turn: Turn; todo: string; detail?: string; action: NextAction; invoice?: number }[] = [
      { key: "project", label: "Project set up", done: true, turn: "you", todo: "", action: "project" },
      { key: "contract_sent", label: "Contract sent", done: rank >= 1, turn: "you", todo: "Send the contract", action: "project" },
      { key: "signed", label: "Signed by client", done: rank >= 2, turn: "client", todo: "Waiting for the client to sign", action: "project" },
      { key: "countersigned", label: "Countersigned", done: rank >= 3, turn: "you", todo: "Countersign the contract", action: "project" },
      {
        key: "invoiced",
        label: "Invoice sent",
        done: sent.length > 0,
        turn: "you",
        todo: invoices.length ? "Send the invoice" : "Create and send an invoice",
        action: draft ? "invoice" : "new_invoice",
        invoice: draft?.id,
      },
      {
        key: "paid",
        label: "Paid",
        done: allPaid,
        turn: "client",
        todo: overdue ? "Payment overdue, follow up" : "Waiting for payment",
        detail: sent.length > 1 ? `${paid.length} of ${sent.length} invoices` : undefined,
        action: "invoice",
        invoice: unpaid?.id,
      },
      { key: "delivered", label: "Delivered", done: delivered, turn: "you", todo: "Mark the project delivered", action: "project" },
    ];

    const firstOpen = raw.findIndex((s) => !s.done);
    const steps: JourneyStep[] = raw.map((s, i) => ({
      key: s.key,
      label: s.label,
      state: s.done ? "done" : i === firstOpen ? "current" : "todo",
      ...(s.detail && !s.done ? { detail: s.detail } : {}),
    }));
    const open = firstOpen === -1 ? null : raw[firstOpen];
    journeys.push({
      project_id: p.id,
      name: p.name,
      steps,
      done: raw.length - raw.filter((s) => !s.done).length,
      total: raw.length,
      next: open ? { label: open.todo, turn: open.turn, action: open.action, ...(open.invoice ? { invoice_id: open.invoice } : {}) } : null,
    });
  }

  const pending = journeys.filter((j) => j.next);
  const mine = pending.filter((j) => j.next!.turn === "you");
  const pick = mine[0] ?? pending[0];
  return {
    journeys,
    rollup: {
      projects: journeys.length,
      finished: journeys.length - pending.length,
      yourMove: mine.length,
      waiting: pending.length - mine.length,
      next: pick ? { project: pick.name, label: pick.next!.label, turn: pick.next!.turn } : null,
    },
  };
}

/** One line for a client's roll-up, e.g. "2/3 done · Your move: Countersign the contract". Empty without projects. */
export function rollupText(r: ClientRollup | undefined): string {
  if (!r || r.projects === 0) return "";
  if (!r.next) return `All ${r.projects} done`;
  const who = r.next.turn === "you" ? "Your move" : "Waiting";
  return `${r.finished}/${r.projects} done · ${who}: ${r.next.label}`;
}

export interface NeedsMoveItem {
  client_id: number;
  client_name: string;
  project_id: number;
  project: string;
  label: string;
  turn: Turn;
  action: NextAction;
  invoice_id?: number;
}

/** Every open step across all clients, your moves first, then what is waiting on clients. Client order is kept within each group. */
export function buildNeedsMove(input: {
  clients: { id: number; name: string }[];
  projects: (ProjectRow & { client_id: number | null })[];
  contracts: ContractRow[];
  invoices: (InvoiceRow & { client_id: number | null })[];
}): { items: NeedsMoveItem[]; you: number; waiting: number } {
  const items: NeedsMoveItem[] = [];
  for (const c of input.clients) {
    const mine = input.projects.filter((p) => p.client_id === c.id);
    if (!mine.length) continue;
    const ids = new Set(mine.map((p) => p.id));
    const { journeys } = buildJourneys({
      projects: mine,
      contracts: input.contracts.filter((k) => ids.has(k.project_id)),
      invoices: input.invoices.filter((i) => i.client_id === c.id),
    });
    for (const j of journeys) {
      if (!j.next) continue;
      items.push({
        client_id: c.id,
        client_name: c.name,
        project_id: j.project_id,
        project: j.name,
        label: j.next.label,
        turn: j.next.turn,
        action: j.next.action,
        ...(j.next.invoice_id ? { invoice_id: j.next.invoice_id } : {}),
      });
    }
  }
  const you = items.filter((i) => i.turn === "you");
  const waiting = items.filter((i) => i.turn !== "you");
  return { items: [...you, ...waiting], you: you.length, waiting: waiting.length };
}
