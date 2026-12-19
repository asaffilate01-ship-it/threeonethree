import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { blank, briefs, Desk, Entry, rpc, sections, stages } from "./model";
type Props = { d: Desk; user: string; refresh: () => Promise<unknown> };
const options = (values: string[]) =>
  values.map((v) => <option key={v}>{v}</option>);
function people(d: Desk) {
  return d.people.map((p) => (
    <option key={p.id} value={p.id}>
      {p.name} {p.email}
    </option>
  ));
}
function useSave(refresh: Props["refresh"]) {
  const [message, set] = useState(""),
    [busy, wait] = useState(false);
  async function run(action: () => Promise<string>) {
    if (busy) return;
    wait(true);
    set("");
    try {
      const result = await action();
      await refresh();
      set(result);
    } catch (e) {
      set(
        e instanceof Error
          ? e.message
          : "Could not save. Refresh and try again.",
      );
    } finally {
      wait(false);
    }
  }
  return {
    run,
    busy,
    feedback: (
      <p role="status" className="break-words text-sm">
        {busy ? "Working…" : message}
      </p>
    ),
  };
}
export function Editor({
  initial,
  d,
  user,
  refresh,
  close,
}: Props & { initial: Entry; close: () => void }) {
  const [e, set] = useState(initial);
  const { run, busy, feedback } = useSave(refresh);
  const project = d.projects.find((p) => p.id === e.project);
  const level = project?.rights[e.section] || 0,
    manager = level === 4;
  const fixed = ["Message", "Inbound record", "Outbound record"].includes(
    e.kind,
  );
  const locked =
    level < 2 ||
    (!!e.id &&
      (fixed ||
        (!manager && e.status === "Done") ||
        (level === 2 && e.assignee !== user)));
  const change = (patch: Partial<Entry>) => set({ ...e, ...patch });
  return (
    <Dialog open onOpenChange={(show) => !show && !busy && close()}>
      <DialogContent className="caseforms">
        <DialogHeader>
          <DialogTitle>
            {e.id ? "File entry" : "New entry"} · {project?.name}
          </DialogTitle>
          <DialogDescription>
            Internal records only. No email sent or tools executed. Omit secrets
            and private links.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (!locked)
              run(async () => {
                await rpc("compass_save", { item: e });
                close();
                return "Saved";
              });
          }}
        >
          <fieldset disabled={locked || busy} className="grid min-w-0 gap-3">
            <div className="pair">
              <label>
                Section
                <select
                  disabled={!!e.id}
                  value={e.section}
                  onChange={(ev) =>
                    change({
                      section: ev.target.value,
                      kind: sections[ev.target.value][0],
                      assignee: user,
                      status: "To do",
                    })
                  }
                >
                  {options(
                    Object.keys(sections).filter(
                      (k) => project?.rights[k] >= 3 || e.section === k,
                    ),
                  )}
                </select>
              </label>
              <label>
                Type
                <select
                  disabled={!!e.id}
                  value={e.kind}
                  onChange={(ev) => change({ kind: ev.target.value })}
                >
                  {options(sections[e.section])}
                </select>
              </label>
            </div>
            {!e.id && (
              <label>
                Start from a brief
                <select
                  value=""
                  onChange={(ev) => {
                    const k = ev.target.value;
                    if (k) change({ topic: k, title: k, body: briefs[k] });
                  }}
                >
                  <option value="">Select to replace description</option>
                  {options(Object.keys(briefs))}
                </select>
              </label>
            )}
            <label>
              Title or subject
              <input
                required
                maxLength={200}
                value={e.title}
                onChange={(ev) => change({ title: ev.target.value })}
              />
            </label>
            <label>
              Case or thread reference
              <input
                maxLength={120}
                value={e.topic}
                onChange={(ev) => change({ topic: ev.target.value })}
              />
            </label>
            <label>
              {e.section === "Correspondence"
                ? "From, to, date and message"
                : "Details, findings and next step"}
              <textarea
                rows={5}
                maxLength={20000}
                required={fixed || e.status === "Blocked"}
                value={e.body}
                onChange={(ev) => change({ body: ev.target.value })}
              />
            </label>
            <label>
              Evidence, asset URL or provider reference
              <input
                maxLength={500}
                value={e.reference}
                onChange={(ev) => change({ reference: ev.target.value })}
              />
            </label>
            <label>
              Assigned to
              <select
                disabled={!manager}
                value={e.assignee || ""}
                onChange={(ev) => change({ assignee: ev.target.value || null })}
              >
                <option value="">Unassigned</option>
                {people(d)}
              </select>
            </label>
            <div className="pair">
              <label>
                Status
                <select
                  value={e.status}
                  onChange={(ev) => change({ status: ev.target.value })}
                >
                  {options(
                    stages.filter(
                      (s) =>
                        manager ||
                        s !== "Done" ||
                        e.status === "Done" ||
                        ["Message", "Note"].includes(e.kind),
                    ),
                  )}
                </select>
              </label>
              <label>
                Due or renewal date
                <input
                  type="date"
                  required={e.kind === "Renewal"}
                  disabled={!!e.id && !manager}
                  value={e.due || ""}
                  onChange={(ev) => change({ due: ev.target.value || null })}
                />
              </label>
            </div>
          </fieldset>
          {fixed && (
            <p>
              Messages and mail records are permanent. Add corrections as new
              entries.
            </p>
          )}
          {feedback}
          <button
            disabled={busy}
            className="primary"
            type={locked ? "button" : "submit"}
            onClick={locked ? close : undefined}
          >
            {locked ? "Close" : "Save entry"}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
export function Pack({
  d,
  user,
  refresh,
  project,
}: Props & { project: string }) {
  const { run, feedback, busy } = useSave(refresh);
  const [chosen, pick] = useState(project ? [project] : []),
    [keys, select] = useState<string[]>([]);
  const count = chosen.length * keys.length;
  return (
    <form
      className="grid gap-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.currentTarget);
        const items = chosen.flatMap((id) =>
          keys.map((key) => ({
            ...blank(
              d.projects.find((p) => p.id === id),
              user,
            ),
            kind: "Task",
            topic: key,
            title: key,
            body: briefs[key],
            assignee: fd.get("person") || null,
            due: fd.get("date") || null,
          })),
        );
        run(async () => {
          const n = await rpc("compass_pack", { items });
          return n + " tasks created. Existing project topics skipped.";
        });
      }}
    >
      <h2>Set up projects</h2>
      <p>
        Choose up to 500 tasks per batch. Check each brand first. No accounts
        will be created.
      </p>
      <div className="pair">
        {[
          [
            "Projects",
            chosen,
            pick,
            d.projects
              .filter((p) => p.rights.Work === 4)
              .map((p) => [p.id, p.name + " · " + p.code]),
          ],
          ["Checks", keys, select, Object.keys(briefs).map((k) => [k, k])],
        ].map(
          ([title, selected, update, rows]: [
            string,
            string[],
            (x: string[]) => void,
            string[][],
          ]) => (
            <fieldset key={title}>
              <legend>
                {title} · {selected.length}
              </legend>
              <button
                type="button"
                onClick={() =>
                  update(selected.length ? [] : rows.map((r) => r[0]))
                }
              >
                {selected.length ? "Clear" : "Select all"}
              </button>
              <div className="max-h-72 overflow-auto">
                {rows.map(([id, name]) => (
                  <label className="check" key={id}>
                    <input
                      type="checkbox"
                      checked={selected.includes(id)}
                      onChange={(ev) =>
                        update(
                          ev.target.checked
                            ? [...selected, id]
                            : selected.filter((k) => k !== id),
                        )
                      }
                    />
                    {name}
                  </label>
                ))}
              </div>
            </fieldset>
          ),
        )}
      </div>
      <div className="pair">
        <label>
          Assign to
          <select name="person">
            <option value="">Unassigned</option>
            {people(d)}
          </select>
        </label>
        <label>
          Due date
          <input type="date" name="date" />
        </label>
      </div>
      <button className="primary" disabled={busy || !count || count > 500}>
        Create up to {count} tasks
      </button>
      {feedback}
    </form>
  );
}
export function Access({ d, refresh }: Props) {
  const { run, busy, feedback } = useSave(refresh);
  return (
    <div className="grid gap-4">
      <h2>Project file access</h2>
      <p>
        Grants add together. Assigned limits visibility to assigned records.
        Read shows the whole section. Edit allows creating and updating. Manage
        adds delegation and closure. Existing roles elsewhere still apply.
      </p>
      {!d.mfa ? (
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            const code = String(new FormData(ev.currentTarget).get("code"));
            run(async () => {
              const factors = await supabase.auth.mfa.listFactors();
              const factorId = factors.data?.totp[0]?.id;
              if (!factorId)
                throw new Error(
                  "Enrol a verified authenticator before granting access.",
                );
              const { error } = await supabase.auth.mfa.challengeAndVerify({
                factorId,
                code,
              });
              if (error) throw error;
              return "Verified";
            });
          }}
        >
          <label>
            Authenticator code
            <input
              name="code"
              autoComplete="one-time-code"
              required
              pattern="[0-9]{6}"
              inputMode="numeric"
            />
          </label>
          <button disabled={busy}>Verify MFA</button>
        </form>
      ) : (
        <form
          className="grid gap-3"
          onSubmit={(ev) => {
            ev.preventDefault();
            const f = new FormData(ev.currentTarget);
            const values = {
              person_id: f.get("person"),
              project_id: f.get("project") || null,
              area: f.get("area"),
              mode: f.get("mode"),
            };
            if (
              (!values.project_id || values.area === "*") &&
              !window.confirm(
                "Apply this broad grant to the selected scope, including future records?",
              )
            )
              return;
            run(async () => {
              await rpc("compass_grant", values);
              return "Access updated";
            });
          }}
        >
          <label>
            Staff account
            <select required name="person">
              <option value="">Choose a verified identity</option>
              {people(d)}
            </select>
          </label>
          <label>
            Project
            <select name="project">
              {d.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.code}
                </option>
              ))}
              <option value="">All projects including future</option>
            </select>
          </label>
          <div className="pair">
            <label>
              Section
              <select name="area">
                {options([...Object.keys(sections), "*"])}
              </select>
            </label>
            <label>
              Permission
              <select name="mode">
                {options(["assigned", "read", "edit", "manage"])}
              </select>
            </label>
          </div>
          <button disabled={busy} className="primary">
            Set access
          </button>
        </form>
      )}
      {feedback}
      {d.mfa && (
        <details>
          <summary>Restrict a dedicated PA account to Project Files</summary>
          <p>
            Do this before assigning work. This restriction survives removal of
            every grant. Only a reviewed database change can lift it. Use a new
            account with no other roles.
          </p>
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              const person_id = new FormData(ev.currentTarget).get("account");
              if (window.confirm("Restrict this account to Project Files?"))
                run(async () => {
                  await rpc("compass_restrict", { person_id });
                  return "Files-only restriction set. Assign sections separately.";
                });
            }}
          >
            <label>
              Dedicated staff identity
              <select required name="account">
                <option value="">Choose account</option>
                {people(d)}
              </select>
            </label>
            <button disabled={busy}>Restrict account</button>
          </form>
        </details>
      )}
      {d.grants.map((g) => (
        <div className="line" key={g.id}>
          {d.people.find((p) => p.id === g.person)?.email || g.person} ·{" "}
          {d.projects.find((p) => p.id === g.project)?.name || "All projects"} ·{" "}
          {g.section} · {g.permission}
          <button
            disabled={!d.mfa || busy}
            onClick={() =>
              run(async () => {
                await rpc("compass_grant", {
                  person_id: g.person,
                  project_id: g.project,
                  area: g.section,
                  mode: "remove",
                });
                return "Grant removed. Check overlapping permissions.";
              })
            }
          >
            Remove
          </button>
        </div>
      ))}
    </div>
  );
}
