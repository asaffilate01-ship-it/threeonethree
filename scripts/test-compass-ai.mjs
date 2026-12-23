import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const id = crypto.randomUUID(),
  ticket = crypto.randomUUID();
const run = (s) => db.exec(s);
await run(`create role authenticated;create role anon;create role service_role;
create schema auth;
create function auth.uid() returns uuid language sql as $$ select '${id}'::uuid $$;
create function auth.jwt() returns jsonb language sql as $$ select jsonb_build_object('aal',current_setting('test.aal')) $$;
create function public.has_role(uuid,text) returns bool language sql as $$ select current_setting('test.admin')='yes' $$;
create table public.projects(id uuid primary key,name text,code text,territory text,is_active boolean,trashed_at timestamptz);
insert into public.projects values('${id}','Test','TEST','UK',true,null);
set test.aal='aal1'; set test.admin='yes';`);
await run(
  readFileSync("supabase/migrations/20261223170000_compass_ai.sql", "utf8"),
);
const reserve = (amount, t = crypto.randomUUID()) =>
  run(`select compass_ai_reserve('${id}','${t}',${amount})`);
const state = async () =>
  (await db.query("select compass_ai_status() as s")).rows[0].s;
await assert.rejects(state, /MFA/);
await run("set test.aal='aal2'; set test.admin='no'");
await assert.rejects(state, /MFA/);
await run("set test.admin='yes'");
assert.equal((await state()).available, 0);
await assert.rejects(reserve(1));
await run(`insert into compass_ai.links values('${id}','proj_mock',true);
insert into compass_ai.grants values('partial',tstzrange(now()-interval '1 day',now()+interval '1 day'),1000,true)`);
await assert.rejects(reserve(1));
await assert.rejects(
  run(
    "insert into compass_ai.grants values('dup',tstzrange(now(),now()+interval '2 days'),20000,true)",
  ),
);
await run("update compass_ai.grants set paused=false; set role authenticated");
await assert.rejects(reserve(1), /permission denied/);
await run("reset role;set role service_role");
await reserve(500, ticket);
await assert.rejects(reserve(1, ticket), /duplicate/);
await assert.rejects(reserve(451), /blocked/);
await assert.rejects(run(`select compass_ai_settle('${ticket}',501)`));
await run(`select compass_ai_settle('${ticket}',300)`);
await assert.rejects(run(`select compass_ai_settle('${ticket}',1)`));
await reserve(650);
await run("reset role");
assert.equal((await state()).available, 0);
assert.equal((await state()).projects[0].held, 650);
await run(
  "update compass_ai.grants set cents=20000; insert into compass_ai.grants values('old',tstzrange(now()-interval '4 days',now()-interval '2 days'),20000,true)",
);
await run(
  `insert into compass_ai.holds(ticket,grant_ref,project,reserved) values(gen_random_uuid(),'old','${id}',18000)`,
);
assert.equal((await state()).available, 50);
await assert.rejects(reserve(51), /blocked/);
await run("set role authenticated;select compass_ai_status(true);reset role");
await assert.rejects(reserve(1));
assert.equal((await state()).paused, true);
await assert.rejects(run("delete from public.projects"), /Unmap/);
await assert.rejects(run("insert into compass_ai.links values(gen_random_uuid(),'proj_orphan',false)"), /Missing Compass/);
await run("delete from compass_ai.links; delete from public.projects");
await db.close();
console.log(
  "Budget, duplicate, permission, grant, month and stop tests passed",
);
