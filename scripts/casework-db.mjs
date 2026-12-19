// Run with @electric-sql/pglite installed in an isolated test directory.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
await db.exec(`create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key,email text);
create table public.profiles(id uuid primary key,display_name text);
create table public.projects(id uuid primary key,name text,code text,territory text);
create table public.domains(project_id uuid,id uuid,domain_name text,status text,renew_date date,registrar text);
insert into public.domains values ('${id(4)}','${id(9)}','example.test','active','2026-12-20','test');
create table public.project_apis(project_id uuid,id uuid,name text,status text,vendor text);
create table public.operational_cases(project_id uuid,id uuid,title text,status text,due_date date,case_reference text);
create table public.qa_issues(project_id uuid,id uuid,title text,status text,severity text);
create table public.project_lifecycle_items(project_id uuid,id uuid,title text,status text,due_date date,workstream text,archived_at timestamptz);
create table public.project_profiles(project_id uuid,brand_name text,primary_territory text,slogan text,archived_at timestamptz);
create table public.project_integrations(project_id uuid,id uuid,integration_id uuid,is_live boolean,is_configured boolean,is_required boolean);
create table public.integrations(id uuid,name text,vendor text);
create table public.tasks(project_id uuid,id uuid,title text,status text,due_date date,assigned_to uuid);
create table public.operating_tasks(project_code text,id uuid,title text,status text,due_date date,owner text);
insert into auth.users values ('${id(1)}','one'),('${id(2)}','two'),('${id(3)}','three');
insert into profiles select id,email from auth.users;
insert into projects values ('${id(4)}','Alpha','A','UK'),('${id(5)}','Beta','B','DE');
create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid')::uuid $$;
create function auth.jwt() returns jsonb language sql as $$ select jsonb_build_object('aal',current_setting('test.aal')) $$;
create function public.has_role(uuid,text) returns boolean language sql as $$ select $1='${id(1)}' and $2='admin' $$;`);
await db.exec(
  readFileSync("supabase/migrations/20261219150000_compass_files.sql", "utf8"),
);
const login = (n, m = "aal1") =>
  db.exec(
    `set role authenticated; set test.uid='${id(n)}';set test.aal='${m}'`,
  );
const desk = async () => (await db.query("select compass_desk() d")).rows[0].d;
const grant = (mode, project = id(4), area = "Work") =>
  db.query("select compass_grant($1,$2,$3,$4)", [id(2), project, area, mode]);
const save = async (item) =>
  (await db.query("select compass_save($1) id", [JSON.stringify(item)])).rows[0]
    .id;
await login(1);
await assert.rejects(grant("assigned"), /MFA/);
await login(1, "aal2");
await grant("assigned");
await db.query("select compass_link($1,$2,$3,$4,null)", [
  id(8),
  "Site",
  "Owner",
  id(4),
]);
assert.equal((await desk()).sources.length, 1);
assert.equal((await desk()).existing.length, 1);
const task = {
  project: id(4),
  kind: "Task",
  title: "Check sender",
  body: "",
  reference: "",
  topic: "Email",
  assignee: id(2),
  status: "To do",
};
const key = await save(task);
await save({ ...task, assignee: null });
await save({ ...task, kind: "Email draft", assignee: null });
await login(2, "aal2");
const d = await desk();
assert.equal(d.sources.length, 0);
assert.equal(d.existing.length, 0);
assert.equal(d.projects.length, 1);
assert.equal(d.entries.length, 1);
assert.equal(d.history.length, 0);
await assert.rejects(db.query("select * from compass.entries"));
await assert.rejects(grant("manage"), /MFA/);
await assert.rejects(save(task));
const change = { ...task, id: key, revision: 1, status: "Review" };
await assert.rejects(save({ ...change, status: "Done" }));
await assert.rejects(save({ ...change, assignee: id(1) }));
await assert.rejects(save({ ...change, project: id(5) }));
await save(change);
await assert.rejects(save(change));
await login(3);
assert.equal((await desk()).projects.length, 0);
await login(1, "aal2");
await grant("remove");
assert.equal((await desk()).history.length, 7);
await login(2);
assert.equal((await desk()).entries.length, 0);
await login(1, "aal2");
await grant("manage", null, "*");
await login(2);
assert.equal((await desk()).projects.length, 2);
await save({ ...change, revision: 2, assignee: id(1), status: "Done" });
await login(1);
assert.equal((await desk()).history[0].old_owner, id(2));
console.log(
  "Database grant, scope, reassignment, review, stale edit, revocation and history tests passed",
);
await login(1, "aal2");
const pack = (items) =>
  db.query("select compass_pack($1) n", [JSON.stringify(items)]);
const seed = { ...task, topic: "Test" };
await assert.rejects(pack([seed, { ...seed, kind: "Issue" }]));
assert.equal((await pack([seed, seed])).rows[0].n, 1);
assert.equal((await pack([seed])).rows[0].n, 0);
await db.exec(`reset role;
create table public.project_members(user_id uuid);
create table public.user_roles(user_id uuid);
alter table public.projects enable row level security;
create policy test_access on public.projects to authenticated using(true);
grant select on public.projects to authenticated;`);
await db.exec(
  readFileSync("supabase/migrations/20261219151000_compass_staff.sql", "utf8"),
);
await login(1, "aal2");
assert.equal((await db.query("select * from projects")).rows.length, 2);
await db.query("select compass_restrict($1)", [id(2)]);
await login(2);
assert.equal((await db.query("select * from projects")).rows.length, 0);
assert.equal((await desk()).projects.length, 2);
await db.exec("reset role");
await assert.rejects(
  db.query("insert into user_roles values($1)", [id(2)]),
  /Files-only/,
);
await login(1, "aal2");
await grant("remove", null, "*");
await login(2);
assert.equal((await desk()).projects.length, 0);
assert.equal(
  (await db.query("select compass_staff_only() restricted")).rows[0].restricted,
  true,
);
console.log("Files-only boundary persists through final grant removal");
await db.close();
