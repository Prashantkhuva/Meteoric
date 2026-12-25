export type MessageRow = {
  id: number;
  wa_id: string;
  direction: string;
  body: string | null;
  message_type: string;
  status: string;
  created_at: string;
};

export type Conversation = {
  waId: string;
  lastBody: string;
  lastDirection: string;
  lastAt: string;
};

// One entry per customer, newest conversation first. Input must be sorted newest message first.
export function groupConversations(rows: MessageRow[]): Conversation[] {
  const seen = new Map<string, Conversation>();
  for (const r of rows) {
    if (seen.has(r.wa_id)) continue;
    seen.set(r.wa_id, {
      waId: r.wa_id,
      lastBody: r.body ?? `[${r.message_type}]`,
      lastDirection: r.direction,
      lastAt: r.created_at,
    });
  }
  return [...seen.values()];
}
