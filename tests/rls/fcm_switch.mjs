import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs"; import path from "node:path";
// reuse harness setup by importing its stubs quickly: minimal re-creation
const db = new PGlite();
await db.exec(`create schema auth; create role anon nologin; create role authenticated nologin;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif((nullif(current_setting('request.jwt.claims', true), '')::json)->>'sub','')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;`);
const mig = (f) => fs.readFileSync(path.resolve("../../supabase/migrations", f), "utf8");
await db.exec(mig("20260916000001_create_fcm_tokens.sql"));
const U1="00000000-0000-0000-0000-0000000000a1", U2="00000000-0000-0000-0000-0000000000b2";
await db.exec(`insert into auth.users values ('${U1}'),('${U2}'); insert into fcm_tokens(user_id,token) values ('${U1}','device-token')`);
async function asUser(stage, uid, sql){
  await db.exec("begin"); await db.exec("set local role authenticated");
  await db.query(`select set_config('request.jwt.claims',$1,true)`,[JSON.stringify({sub:uid,role:"authenticated"})]);
  try { const r = await db.query(sql); await db.exec("commit"); return "ok rows="+(r.affectedRows??r.rows.length); }
  catch(e){ await db.exec("rollback"); return "ERROR: "+e.message.split("\n")[0]; }
}
const upsert = `insert into fcm_tokens(user_id,token,platform) values ('${U2}','device-token','android') on conflict (token) do update set user_id=excluded.user_id, updated_at=now()`;
console.log("BEFORE fix  (permissive policy): user2 takes over user1's device token ->", await asUser("b", U2, upsert));
await db.exec(`drop policy "Service role can manage all FCM tokens" on fcm_tokens`);
await db.exec(`update fcm_tokens set user_id='${U1}'`);
console.log("AFTER fix   (own-row only):      user2 takes over user1's device token ->", await asUser("a", U2, upsert));
const m=fs.readFileSync(path.resolve("../../supabase/migrations/20261121000001_harden_user_roles_and_fcm_rls.sql"),"utf8");
const trig=m.slice(m.indexOf("create or replace function public.fcm_tokens_claim"), m.indexOf("commit;"));
await db.exec(trig);
console.log("AFTER fix + claim trigger:       user2 takes over user1's device token ->", await asUser("a", U2, upsert));
console.log("   owner of token now:", JSON.stringify((await db.query("select user_id from fcm_tokens where token='device-token'")).rows));
await db.exec(`update fcm_tokens set user_id='${U1}'`);
console.log("AFTER fix:  user1 re-registers own token                            ->", await asUser("a", U1, `insert into fcm_tokens(user_id,token) values ('${U1}','device-token') on conflict (token) do update set updated_at=now()`));
console.log("AFTER fix:  user1 signs out (delete own token)                      ->", await asUser("a", U1, `delete from fcm_tokens where token='device-token'`));
