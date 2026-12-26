import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const code = (sql) => sql.replace(/--.*$/gm, "");
const up = code(
  read("supabase/proposed/client-delete/01_sent_emails_client_fk_set_null.sql"),
);
const down = code(
  read(
    "supabase/proposed/client-delete/01_sent_emails_client_fk_set_null_rollback.sql",
  ),
);

test("up: one transaction that swaps the sent_emails client foreign key to ON DELETE SET NULL", () => {
  assert.match(up, /^\s*begin;/m);
  assert.match(up, /^\s*commit;/m);
  assert.match(up, /alter table public\.sent_emails/);
  assert.match(up, /drop constraint sent_emails_client_id_fkey/);
  assert.match(
    up,
    /add constraint sent_emails_client_id_fkey\s+foreign key \(client_id\) references public\.clients \(id\) on delete set null/,
  );
});

test("up: touches only the one constraint and no data", () => {
  assert.doesNotMatch(
    up,
    /\b(delete from|update|insert|truncate|drop table)\b/i,
  );
  assert.doesNotMatch(up, /lead_id/);
});

test("down: restores the plain foreign key", () => {
  assert.match(down, /^\s*begin;/m);
  assert.match(down, /^\s*commit;/m);
  assert.match(
    down,
    /add constraint sent_emails_client_id_fkey\s+foreign key \(client_id\) references public\.clients \(id\);/,
  );
  assert.doesNotMatch(down, /on delete/i);
});
