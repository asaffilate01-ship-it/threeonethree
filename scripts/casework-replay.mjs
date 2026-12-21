// Disposable fixture only. See docs/PROJECT_FILES.md for legacy accommodations.
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { plan } from "./migration-plan.mjs";
const db = new PGlite();
await db.exec(`create role authenticated;create role anon;create role service_role;create schema auth;grant usage on schema auth to authenticated;

create publication supabase_realtime;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}');
create function auth.uid()returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
create function auth.jwt()returns jsonb language sql stable as $$ select '{"aal":"aal2"}'::jsonb $$;`);
for (const { file, sql } of plan()) {
  try {
    await db.exec(sql);
  } catch (error) {
    console.error(file, error.message);
    throw error;
  }
}
assert.equal(
  (
    await db.query(
      "select count(*)::int n from public.operating_tasks where id='setup-15'",
    )
  ).rows[0].n,
  1,
);
assert.equal(
  (
    await db.query(
      "select count(*)::int n from public.operations_audit_log where table_name='project_profiles' and row_id is not null",
    )
  ).rows[0].n > 0,
  true,
);
assert.equal(
  (
    await db.query(
      "select count(*)::int n from information_schema.columns where table_schema='public' and table_name='project_settings'",
    )
  ).rows[0].n,
  9,
);
console.log("Canonical installation plan passed");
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
    const tasks = batch.rows.slice(start, start + 25).flatMap((p) =>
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
  const p = before.projects[0].id;
  const admin = "00000000-0000-4000-8000-000000000001";
  await assert.rejects(db.query("select compass_take($1,$2)", [p, ["Resend"]]));
  await db.exec("set test.uid='" + admin + "'");
  const manifest = {
    format: "compass-1",
    source: "QA",
    identity: "Source identity verified",
    tasks: [
      {
        id: "QA-01",
        title: "First unique check",
        brief: "Test",
        priority: "P0",
        requires: [],
      },
      {
        id: "QA-02",
        title: "Second unique check",
        brief: "Test",
        priority: "P1",
        requires: ["QA-01"],
      },
    ],
  };
  const target = before.projects[0];
  const importPlan = async (op, doc = manifest) =>
    (
      await db.query(
        "select compass_import($1,$2,$3,$4,$5,$6,'fixture-only') r",
        [
          target.id,
          target.code,
          target.name,
          target.territory,
          JSON.stringify(doc),
          op,
        ],
      )
    ).rows[0].r;
  await assert.rejects(
    importPlan("apply", { ...manifest, identity: "Unverified" }),
  );
  await assert.rejects(
    importPlan("apply", { ...manifest, tasks: [...manifest.tasks].reverse() }),
  );
  assert.equal((await importPlan("preview")).new_count, 2);
  assert.equal((await importPlan("apply")).new_count, 2);
  assert.equal((await importPlan("apply")).new_count, 0);
  await assert.rejects(importPlan("apply", { ...manifest, source: "OTHER" }));
  await importPlan("rollback");
  assert.equal((await importPlan("preview")).new_count, 2);
  console.log("Preview, identity, ordering, replay and rollback passed");
  const draft = {
    project: p,
    kind: "Email draft",
    title: "Subject",
    body: "Example",
    reference: "",
    topic: "Sample",
    status: "Review",
  };
  const e = (
    await db.query("select compass_save($1) id", [JSON.stringify(draft)])
  ).rows[0].id;
  const upload = (v, content = "JVBERi0x") =>
    db.query("select compass_documents($1,null,'test.pdf',$2,$3) versions", [
      e,
      content,
      v,
    ]);
  assert.equal((await upload(0)).rows[0].versions.length, 1);
  await assert.rejects(upload(0), /Reload versions/);
  await assert.rejects(upload(1, "YWJj"), /Invalid file/);
  assert.equal((await upload(1)).rows[0].versions.length, 2);
  await db.exec("set test.uid='00000000-0000-4000-8000-000000000002'");
  await assert.rejects(
    db.query("select compass_documents($1,1)", [e]),
    /Unavailable/,
  );
  await db.exec("set test.uid='" + admin + "'");
  assert.equal(
    (await db.query("select compass_documents($1,1) d", [e])).rows[0].d.data,
    "JVBERi0x",
  );
  await assert.rejects(
    db.query("select compass_approve($1,1,'SMS','bad')", [e]),
  );
  await assert.rejects(
    db.query("select compass_approve($1,1,'Facebook','123456')", [e]),
  );
  const sms = (
    await db.query("select compass_save($1) id", [JSON.stringify(draft)])
  ).rows[0].id;
  await db.query("select compass_approve($1,1,'WhatsApp','+441234567890')", [
    sms,
  ]);
  const incoming = () =>
    db.query(
      "select compass_incoming($1,$2,'WhatsApp',$3,'+441234567890','Reply') inserted",
      [p, admin, "SM" + "a".repeat(32)],
    );
  await assert.rejects(incoming());
  await db.exec("reset role;set role service_role;set test.uid=''");
  assert.equal((await incoming()).rows[0].inserted, true);
  assert.equal((await incoming()).rows[0].inserted, false);
  const chat = (
    await db.query("select compass_take($1,array['WhatsApp']) j", [p])
  ).rows[0].j;
  assert.equal(chat.recipient, "+441234567890");
  await db.query("select compass_finish($1,$2,true,'Accepted','twilio')", [
    chat.id,
    p,
  ]);
  await db.exec(
    "reset role;set role authenticated;set test.uid='" + admin + "'",
  );
  console.log(
    "Document versions, channel permissions, dispatch and duplicate import passed",
  );
  const series = {
    ...draft,
    kind: "Task",
    due: "2028-01-31",
    status: "Done",
    body: 'Review\n\n[Compass task] {"priority":"Normal","repeat":"Monthly","minutes":20,"waiting":"Owner","depends":""}',
  };
  const seriesId = (
    await db.query("select compass_save($1) id", [JSON.stringify(series)])
  ).rows[0].id;
  const repeatTopic = "Repeat " + seriesId + " 2028-02-29";
  const repeats = (
    await db.query("select compass_desk() d")
  ).rows[0].d.entries.filter((x) => x.topic === repeatTopic);
  assert.equal(repeats.length, 1);
  assert.equal(repeats[0].status, "To do");
  assert.equal(
    JSON.parse(repeats[0].body.split("[Compass task] ")[1]).minutes,
    0,
  );
  assert.equal(
    (
      await db.query("select compass_pack($1) n", [
        JSON.stringify([{ ...series, status: "To do", topic: repeatTopic }]),
      ])
    ).rows[0].n,
    0,
  );
  const approve = () =>
    db.query("select compass_approve($1,1,'Resend','one@example.test') id", [
      e,
    ]);
  const job = (await approve()).rows[0].id;
  await assert.rejects(approve());
  await assert.rejects(
    db.query("select compass_save($1)", [
      JSON.stringify({ ...draft, id: e, revision: 1 }),
    ]),
  );
  await db.exec("reset role;set role service_role;set test.uid=''");
  const claim = async () =>
    (await db.query("select compass_take($1,$2) j", [p, ["Resend"]])).rows[0].j;
  assert.equal((await claim()).id, job);
  assert.equal(await claim(), null);
  const finish = () =>
    db.query("select compass_finish($1,$2,true,'Accepted','example')", [
      job,
      p,
    ]);
  await finish();
  await assert.rejects(finish());
  const sync = () =>
    db.query(
      "select compass_mail($1,$2,'test@example.test','Inbox','1',$3) n",
      [
        p,
        admin,
        JSON.stringify([
          { uid: 1, ref: "test", body: "Hi", title: "Test", thread: "test" },
        ]),
      ],
    );
  await sync();
  await sync();
  await db.exec(
    "reset role; set role authenticated;set test.uid='" + admin + "'",
  );
  const after = (await db.query("select compass_desk() d")).rows[0].d;
  assert.equal(
    after.entries.filter(
      (x) => x.reference === "twilio" && x.kind === "Outbound record",
    ).length,
    1,
  );
  assert.equal(
    after.entries.filter(
      (x) =>
        x.reference === "SM" + "a".repeat(32) && x.kind === "Inbound record",
    ).length,
    1,
  );
  assert.equal(
    after.entries.filter(
      (x) => x.kind === "Inbound record" && x.reference === "test",
    ).length,
    1,
  );
  assert.equal(
    after.entries.filter(
      (x) => x.kind === "Outbound record" && x.reference === "example",
    ).length,
    1,
  );
  assert.equal(after.entries.find((x) => x.id === e).status, "Done");
  console.log(
    "MFA dispatch, duplicate approval, mailbox cursor and worker receipt passed",
  );
  const backend = "00000000-0000-4000-8000-000000000003";
  await db.exec(
    `reset role;insert into auth.users(id,email)values('${backend}','target@example.test');set role authenticated;select compass_restrict('${backend}');reset role;`,
  );
  await db.query(
    "insert into compass.targets values($1,$2,'https://app.example.test/compass/start',true)",
    [p, backend],
  );
  await db.query(
    "insert into compass.identities values($1,$2,'https://example.test','owner')",
    [p, admin],
  );
  await db.exec("set role authenticated");
  const url = (
    await db.query("select compass_launch($1,'Test access') url", [p])
  ).rows[0].url;
  const ticket = new URL(url).searchParams.get("request");
  const consume = (subject) =>
    db.query("select compass_consume($1,$2,'https://example.test',$3) actor", [
      ticket,
      p,
      subject,
    ]);
  await assert.rejects(consume("owner"));
  await db.exec("set test.uid='" + backend + "'");
  await assert.rejects(consume("wrong"));
  assert.equal((await consume("owner")).rows[0].actor, admin);
  await assert.rejects(consume("owner"));
  assert.equal(
    (await db.query("select public.can_edit_project($1,$2) ok", [backend, p]))
      .rows[0].ok,
    false,
  );
  console.log("Launch identity, target scope and single use passed");
  // Dedicated files-only pilot. Exercise the public API under each identity.
  const asUser = (uid) => db.exec("set test.uid='" + uid + "'");
  await asUser(admin);
  const pilot = "00000000-0000-4000-8000-000000000002";
  await db.query("select compass_grant($1,null,'Work','remove')", [pilot]);
  await db.query("select compass_grant($1,$2,'Work','assigned')", [
    pilot,
    target.id,
  ]);
  const savePilot = (item) =>
    db.query("select compass_save($1::jsonb) id", [JSON.stringify(item)]);
  const pilotId = (
    await savePilot({
      project: target.id,
      kind: "Task",
      title: "Verify canonical build",
      topic: "PA PILOT-01",
      assignee: pilot,
      status: "To do",
      body: "Test only",
      reference: "",
    })
  ).rows[0].id;
  await asUser(pilot);
  const pilotDesk = async () =>
    (await db.query("select compass_desk() d")).rows[0].d;
  const restricted = await pilotDesk();
  assert.deepEqual(
    restricted.projects.map((x) => x.id),
    [target.id],
  );
  assert.deepEqual(
    restricted.entries.map((x) => x.id),
    [pilotId],
  );
  const pilotTask = restricted.entries[0];
  await assert.rejects(savePilot({ ...pilotTask, status: "Done" }));
  await assert.rejects(savePilot({ ...pilotTask, assignee: admin }));
  await assert.rejects(importPlan("preview"), /MFA/);
  await savePilot({ ...pilotTask, status: "Review", body: "Evidence checked" });
  await asUser(admin);
  const reviewed = (await pilotDesk()).entries.find((x) => x.id === pilotId);
  assert.equal(reviewed.status, "Review");
  await savePilot({ ...reviewed, status: "Done" });
  await db.query("select compass_grant($1,$2,'Work','remove')", [
    pilot,
    target.id,
  ]);
  await asUser(pilot);
  const revoked = await pilotDesk();
  assert.equal(revoked.projects.length + revoked.entries.length, 0);
  await assert.rejects(savePilot(pilotTask), /Read only/);
  assert.equal(
    (await db.query("select compass_staff_only() ok")).rows[0].ok,
    true,
  );
  console.log(
    "Assigned-only pilot, review, owner closure and revocation passed",
  );
  await asUser(admin);
  const asset = async (op, item = {}) =>
    (
      await db.query("select compass_assets($1,$2) v", [
        op,
        JSON.stringify(item),
      ])
    ).rows[0].v;
  const account = await asset("save", {
    name: "Test account",
    area: "Account",
    state: "Draft",
    details: { login: "owner@example.test" },
  });
  const base = {
    area: "Domain",
    project: target.id,
    name: "alpha.test",
    state: "Draft",
    details: { provider: "Test" },
    account_id: account,
    assignee: pilot,
  };
  const aid = await asset("save", base);
  await assert.rejects(asset("save", base));
  await assert.rejects(asset("archive", { id: account, revision: 1 }));
  const another = await asset("save", {
    ...base,
    name: "other.test",
    assignee: null,
  });
  const rule = {
    person: pilot,
    project: target.id,
    area: "Domain",
    mode: "assigned",
  };
  await asset("grant", rule);
  await asUser(pilot);
  await assert.rejects(db.query("select * from compass.assets"));
  const staffView = await asset("list");
  assert.deepEqual(
    staffView.items.map((x) => x.id),
    [aid],
  );
  assert(!JSON.stringify(staffView).includes(account));
  await assert.rejects(asset("grant", rule));
  await assert.rejects(asset("history", { id: aid }));
  await assert.rejects(asset("save", { ...base, id: another, revision: 1 }));
  await assert.rejects(
    asset("save", {
      ...base,
      id: aid,
      revision: 1,
      details: { login: "hidden" },
    }),
  );
  await asset("upload", {
    id: aid,
    revision: 1,
    filename: "invoice.pdf",
    data: "JVBERi0xLjQ=",
  });
  const file = (await asset("list")).items[0].files[0].id;
  await assert.rejects(asset("save", { ...base, id: aid, revision: 1 }));
  await asset("save", { ...base, id: aid, revision: 2, state: "Review" });
  await assert.rejects(asset("approve", { id: aid, revision: 3 }));
  await asUser(admin);
  await asset("approve", { id: aid, revision: 3 });
  await asset("grant", { ...rule, project: null, mode: "read" });
  await asset("grant", { ...rule, mode: "hidden" });
  await asUser(pilot);
  assert(!(await asset("list")).items.some((x) => x.project === target.id));
  await assert.rejects(asset("download", { id: aid, file }));
  await asUser(admin);
  assert((await asset("history", { id: aid })).length >= 5);
  const version = async () =>
    (
      await db.query(
        "select code, updated_at::text stamp, is_active, trashed_at from projects where id=$1",
        [target.id],
      )
    ).rows[0];
  const changeTrash = (v, restore = false) =>
    db.query("select compass_trash($1,$2,$3,$4)", [
      target.id,
      v.stamp,
      v.code,
      restore,
    ]);
  const initial = await version();
  await asUser(pilot);
  await assert.rejects(changeTrash(initial), /MFA/);
  await asUser(admin);
  await assert.rejects(changeTrash({ ...initial, code: "wrong" }), /changed/);
  await changeTrash(initial);
  assert.equal((await version()).is_active, false);
  assert(!(await pilotDesk()).projects.some((x) => x.id === target.id));
  assert(!(await asset("list")).items.some((x) => x.id === aid));
  await assert.rejects(changeTrash(initial), /changed/);
  await assert.rejects(
    db.query("delete from projects where id=$1", [target.id]),
  );
  const purge = async (id, stamp, confirmation = null) =>
    (
      await db.query("select compass_purge_empty($1,$2,$3) x", [
        id,
        stamp,
        confirmation,
      ])
    ).rows[0].x;
  const deletedVersion = await version();
  const denied = await purge(
    target.id,
    deletedVersion.stamp,
    "DELETE " + deletedVersion.code,
  );
  assert(
    !denied.deleted &&
      denied.blockers.includes("assets") &&
      denied.blockers.includes("entries"),
  );
  await db.exec(
    "reset role;insert into projects(name,code) values('Empty temporary project','TEST-EMPTY');set role authenticated",
  );
  const empty = async () =>
    (
      await db.query(
        "select id,updated_at::text stamp from public.projects where code='TEST-EMPTY'",
      )
    ).rows[0];
  const temp = await empty();
  await assert.rejects(
    purge(temp.id, temp.stamp, "DELETE TEST-EMPTY"),
    /outside Trash/,
  );
  await db.query("select compass_trash($1,$2,'TEST-EMPTY',false)", [
    temp.id,
    temp.stamp,
  ]);
  const trashed = await empty();
  await asUser(pilot);
  await assert.rejects(
    purge(temp.id, trashed.stamp, "DELETE TEST-EMPTY"),
    /MFA/,
  );
  await asUser(admin);
  await assert.rejects(
    purge(temp.id, trashed.stamp, "DELETE WRONG"),
    /confirmation/,
  );
  assert.deepEqual((await purge(temp.id, trashed.stamp)).blockers, []);
  assert((await purge(temp.id, trashed.stamp, "DELETE TEST-EMPTY")).deleted);
  assert.equal(await empty(), undefined);
  assert(
    (await pilotDesk()).history.some(
      (x) => x.action === "PURGE" && x.project === temp.id,
    ),
  );
  await changeTrash(await version(), true);
  assert.equal((await version()).is_active, initial.is_active);
  assert((await pilotDesk()).entries.some((e) => e.id === pilotId));
  assert((await asset("list")).items.some((x) => x.id === aid));
  assert(
    (await pilotDesk()).history.some(
      (x) => x.action === "RESTORE" && x.project === target.id,
    ),
  );
  console.log(
    "Project trash, recovery, linked assets, stale version and role checks passed",
  );
  await db.exec(
    'reset role;create or replace function auth.jwt() returns jsonb language sql stable as $$select \'{"aal":"aal1"}\'::jsonb$$;set role authenticated',
  );
  await assert.rejects(changeTrash(await version()), /MFA/);
  assert.equal((await asset("list")).admin, false);
  await assert.rejects(asset("grant", rule));
  await assert.rejects(asset("save", { ...base, name: "mfa.test" }));
  console.log(
    "Asset isolation, shared accounts, file access, MFA, approvals, revision and deny checks passed",
  );
  await db.close();
} catch (e) {
  console.log(e.message, e.detail, e.where);
  process.exit(1);
}
