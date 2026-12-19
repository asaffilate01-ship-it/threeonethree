// Disposable fixture only. See docs/PROJECT_FILES.md for legacy accommodations.
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
const db = new PGlite();
await db.exec(`create role authenticated;create role anon;create role service_role;create schema auth;grant usage on schema auth to authenticated;
create table public.project_settings(project_id uuid);alter table public.project_settings enable row level security;
create publication supabase_realtime;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}');
create function auth.uid()returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
create function auth.jwt()returns jsonb language sql stable as $$ select '{"aal":"aal2"}'::jsonb $$;`);
for (let file of readdirSync("supabase/migrations").sort((a, b) =>
  a
    .replace("20260905000400", "20260905215454")
    .localeCompare(b.replace("20260905000400", "20260905215454")),
)) {
  if (file.startsWith("20260906090000")) continue;
  if (file.startsWith("20260906110000"))
    await db.exec(
      readFileSync(
        "supabase/migrations/20261219145000_profile_audit_key.sql",
        "utf8",
      ),
    );
  try {
    await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  } catch (e) {
    console.log(file, e.message, e.position, e.detail, e.where);
    process.exit(1);
  }
}
console.log("Adjusted historical fixture loaded");
try {
  await db.exec(`insert into auth.users(id,email)values('00000000-0000-4000-8000-000000000001','admin@example.test'),('00000000-0000-4000-8000-000000000002','staff@example.test');
insert into public.user_roles(user_id,role)values('00000000-0000-4000-8000-000000000001','admin') on conflict do nothing;
insert into projects(name,code) select 'Test '||g, 'fixture_'||g from generate_series(1,46) g;
grant select on public.projects,public.profiles,public.domains to authenticated;
set role authenticated;set test.uid='00000000-0000-4000-8000-000000000001';`);
  const projectCount = (
    await db.query(
      "select jsonb_array_length(compass_desk()->'projects') records",
    )
  ).rows[0].records;
  assert.ok(projectCount >= 150);
  const batch = await db.query(
    "select id from public.projects order by code limit 150",
  );
  for (let start = 0; start < 150; start += 25) {
    const tasks = batch.rows
      .slice(start, start + 25)
      .flatMap((p) =>
        Array.from({ length: 16 }, (_, i) => ({
          title: "Fixture " + i,
          project: p.id,
          kind: "Task",
          topic: "Brief " + i,
          body: "Isolated synthetic record",
          reference: "",
          status: "To do",
        })),
      );
    assert.equal(
      (await db.query("select compass_pack($1) n", [JSON.stringify(tasks)]))
        .rows[0].n,
      400,
    );
  }
  const before = (await db.query("select compass_desk() d")).rows[0].d;
  assert.equal(before.entries.length, 2400);
  assert.equal(before.history.length, 500);
  console.log(
    "Admin load",
    projectCount,
    "projects",
    before.entries.length,
    "entries",
  );
  await db.exec(`select compass_restrict('00000000-0000-4000-8000-000000000002');
select compass_grant('00000000-0000-4000-8000-000000000002',null,'Work','edit');
set test.uid='00000000-0000-4000-8000-000000000002';`);
  console.log(
    (
      await db.query(
        "select jsonb_array_length(compass_desk()->'projects') files, jsonb_array_length(compass_desk()->'existing') legacy",
      )
    ).rows,
  );
  const staff = (await db.query("select compass_desk() d")).rows[0].d;
  assert.equal(staff.entries.length, 2400);
  assert.equal(
    staff.existing.length + staff.history.length + staff.sources.length,
    0,
  );
  for (const table of ["projects", "profiles", "domains"])
    assert.equal(
      (await db.query("select * from public." + table)).rows.length,
      0,
    );
  assert.equal(
    (
      await db.query(
        "select tablename from pg_tables where schemaname='public' and not rowsecurity",
      )
    ).rows.length,
    0,
  );
  console.log("Portfolio smoke checks passed");
  await db.close();
} catch (e) {
  console.log(e.message, e.detail);
  process.exit(1);
}
