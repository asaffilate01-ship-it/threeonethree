import type { Register } from "./assetModel";
import { duplicate, safeLink, sensitive } from "./boardModel";
import { templates } from "./handbookSteps";
import { Pilot } from "./Pilot";
import { marks, markKey } from "./marks";
import { categories, sectionsByTopic, weights } from "./catalogue";
import { readPlan, writePlan, empty } from "./task";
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
  boardAssets,
  d,
  user,
  refresh,
  close,
}: Props & {
  initial: Entry;
  close: () => void;
  boardAssets?: Register["items"];
}) {
  const parsed =
    initial.kind === "Task"
      ? readPlan(initial.body)
      : { plan: empty, text: initial.body };
  const [plan, update] = useState(parsed.plan);
  const [e, set] = useState({ ...initial, body: parsed.text });
  const deps = d.entries.filter(
    (t) =>
      t.project === initial.project && t.kind === "Task" && t.id !== initial.id,
  );
  const waiting =
    e.kind === "Task" &&
    plan.depends &&
    deps.find((t) => t.id === plan.depends)?.status !== "Done";
  const { run, busy, feedback } = useSave(refresh);
  const project = d.projects.find((p) => p.id === e.project);
  const level = project?.rights[e.section] || 0,
    manager = level === 4;
  const fixed = ["Message", "Inbound record", "Outbound record"].includes(
    e.kind,
  );
  const locked =
    !!d.jobs?.some((j) => j.entry === e.id) ||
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
            Saving does not send. Only approved drafts, posts or AI requests can
            be dispatched. Keep credentials out of files.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (!locked)
              run(async () => {
                if (
                  e.kind === "Task" &&
                  e.status === "Done" &&
                  (waiting ||
                    plan.waiting.trim() ||
                    d.entries.some(
                      (t) =>
                        t.project === e.project &&
                        t.kind === "Task" &&
                        t.topic === "Parent " + e.id &&
                        t.status !== "Done",
                    ))
                )
                  throw Error(
                    "Resolve the dependency, waiting reason or open subtasks first.",
                  );
                const body =
                  e.kind === "Task" ? writePlan(e.body, plan) : e.body;
                if (body.length > 20000)
                  throw Error("Shorten the task details before saving.");
                if (
                  e.kind === "Task" &&
                  e.status === "Done" &&
                  categories[e.topic] &&
                  !e.reference.trim()
                )
                  throw Error(
                    "Record evidence before completing a library check.",
                  );
                if (
                  sensitive([e.title, e.topic, e.body, e.reference].join("\n"))
                )
                  throw Error(
                    "Remove possible secrets or signed URLs. Use the protected account register.",
                  );
                if (
                  !e.id &&
                  ["Issue", "Action", "Integration", "Task", "Note"].includes(
                    e.kind,
                  ) &&
                  duplicate(e, d)
                )
                  throw Error(
                    "A similar entry already exists in this project. Review it first.",
                  );
                if (
                  e.kind === "Integration" &&
                  ["Migration", "Deployment", "Pull request"].includes(
                    e.topic,
                  ) &&
                  e.reference &&
                  !safeLink(e.reference)
                )
                  throw Error(
                    "Use a clean HTTPS evidence URL without credentials or signed parameters.",
                  );
                if (
                  e.kind === "Action" &&
                  e.topic === "Checkpoint" &&
                  e.status === "Done" &&
                  !e.reference.trim()
                )
                  throw Error(
                    "Add verification evidence before closing a checkpoint.",
                  );
                await rpc("compass_save", { item: { ...e, body } });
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
                  {sections[e.section].map((k) => (
                    <option value={k} key={k}>
                      {k === "Email draft" ? "Email draft · SMS · WhatsApp" : k}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {!e.id && e.kind === "Task" && (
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
              {e.kind === "Integration"
                ? "Engineering category or thread"
                : "Case or thread reference"}
              {e.kind === "Integration" && (
                <datalist id="board-categories">
                  {options(["Migration", "Deployment", "Pull request"])}
                </datalist>
              )}
              <input
                readOnly={
                  !!e.id &&
                  e.kind === "Task" &&
                  (!manager || initial.topic.startsWith("PA "))
                }
                list={e.kind === "Integration" ? "board-categories" : undefined}
                maxLength={120}
                value={e.topic}
                onChange={(ev) => change({ topic: ev.target.value })}
              />
            </label>
            <label>
              {["Inbound record", "Outbound record"].includes(e.kind)
                ? "From, to, date and message"
                : "Details, findings and next step"}
              <textarea
                rows={5}
                maxLength={20000}
                required={fixed || e.status === "Blocked"}
                value={e.body.replace(
                  /\n?\[Linked asset\] [a-f0-9-]{36}$/i,
                  "",
                )}
                onChange={(ev) =>
                  change({
                    body:
                      ev.target.value +
                      (e.body.match(
                        /\n?\[Linked asset\] [a-f0-9-]{36}$/i,
                      )?.[0] || ""),
                  })
                }
              />
            </label>
            {boardAssets &&
              boardAssets.some(
                (a) => a.project === e.project && a.state !== "Archived",
              ) &&
              ["Issue", "Task", "Note", "Action", "Integration"].includes(
                e.kind,
              ) && (
                <label>
                  Linked asset
                  <select
                    value={
                      e.body.match(/\[Linked asset\] ([a-f0-9-]{36})$/i)?.[1] ||
                      ""
                    }
                    onChange={(ev) => {
                      const body = e.body.replace(
                        /\n?\[Linked asset\] [a-f0-9-]{36}$/i,
                        "",
                      );
                      change({
                        body:
                          body +
                          (ev.target.value
                            ? "\n[Linked asset] " + ev.target.value
                            : ""),
                      });
                    }}
                  >
                    <option value="">No visible link</option>
                    {boardAssets
                      .filter(
                        (a) =>
                          a.id &&
                          a.project === e.project &&
                          a.area !== "Account" &&
                          a.state !== "Archived",
                      )
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.area} · {a.name}
                        </option>
                      ))}
                  </select>
                </label>
              )}
            {e.kind === "Task" && !locked && (
              <details>
                <summary>Add a handbook template to these notes</summary>
                <p>
                  Review the draft before saving. Use redacted references only.
                  Report incidents directly to the incident owner.
                </p>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(templates).map(([name, fields]) => {
                    const body = [
                      e.body,
                      name,
                      ...fields.map((x) => x + " — "),
                    ].join("\n\n");
                    return (
                      <button
                        type="button"
                        key={name}
                        disabled={body.length > 19800}
                        onClick={() => change({ body })}
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>
              </details>
            )}
            <label>
              Evidence, asset URL or provider reference
              <input
                required={
                  e.kind === "Task" &&
                  e.status === "Done" &&
                  !!categories[e.topic]
                }
                maxLength={500}
                value={e.reference}
                onChange={(ev) => change({ reference: ev.target.value })}
              />
            </label>
            {e.kind === "Task" && (
              <details open={!!waiting}>
                <summary>Priority, time and dependencies</summary>
                <div className="pair">
                  <label>
                    Priority
                    <select
                      value={plan.priority}
                      onChange={(ev) =>
                        update({
                          ...plan,
                          priority: ev.target.value as typeof plan.priority,
                        })
                      }
                    >
                      {options(["Normal", "High", "Critical"])}
                    </select>
                  </label>
                  <label>
                    Minutes spent
                    <input
                      type="number"
                      min="0"
                      max="1000000"
                      value={plan.minutes}
                      onChange={(ev) =>
                        update({ ...plan, minutes: Number(ev.target.value) })
                      }
                    />
                  </label>
                  <label>
                    Waiting for
                    <input
                      maxLength={200}
                      value={plan.waiting}
                      onChange={(ev) =>
                        update({ ...plan, waiting: ev.target.value })
                      }
                    />
                  </label>
                  <label>
                    Repeat interval · verify the next date after closing
                    <select
                      disabled={!manager}
                      value={plan.repeat}
                      onChange={(ev) =>
                        update({
                          ...plan,
                          repeat: ev.target.value as typeof plan.repeat,
                        })
                      }
                    >
                      {options(["None", "Weekly", "Monthly"])}
                    </select>
                  </label>
                  <label>
                    Depends on
                    <select
                      disabled={!manager}
                      value={plan.depends}
                      onChange={(ev) =>
                        update({ ...plan, depends: ev.target.value })
                      }
                    >
                      <option value="">None</option>
                      {plan.depends &&
                        !deps.some((x) => x.id === plan.depends) && (
                          <option value={plan.depends}>Unavailable task</option>
                        )}
                      {deps.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title} · {t.status}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {waiting && (
                  <p>
                    Dependency unresolved. Ask a manager to review before
                    closing.
                  </p>
                )}
              </details>
            )}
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
                  required={
                    e.kind === "Renewal" ||
                    (e.kind === "Task" && plan.repeat !== "None")
                  }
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
  initial = [],
}: Props & { project: string; initial?: string[] }) {
  const { run, feedback, busy } = useSave(refresh);
  const eligible = d.projects.filter(
    (p) => p.rights.Work === 4 && !d.archived?.includes(p.id),
  );
  const requested = project ? [project] : initial;
  const [chosen, pick] = useState<string[]>(() =>
      eligible.filter((p) => requested.includes(p.id)).map((p) => p.id),
    ),
    [term, find] = useState(""),
    [keys, select] = useState<string[]>([]);
  const [area, chooseArea] = useState(""),
    [query, search] = useState(""),
    [section, chooseSection] = useState(""),
    [receipt, showReceipt] = useState("");
  const checks = Object.keys(briefs).filter(
    (k) =>
      (!area || categories[k] === area) &&
      (!section || sectionsByTopic[k] === section) &&
      [k, briefs[k]]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );
  const [brand, identify] = useState("");
  const trademark = keys.some((k) =>
    Object.prototype.hasOwnProperty.call(marks, k),
  );
  const scoped = trademark && !!brand.trim();
  const count = chosen.length * keys.length;
  const invalid =
    (scoped && (chosen.length !== 1 || brand.normalize("NFC").length > 80)) ||
    chosen.some((id) => !eligible.some((p) => p.id === id));
  const visible = eligible
    .filter((p) =>
      (p.name + " " + p.code + " " + p.territory)
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
    )
    .sort(
      (a, b) => Number(chosen.includes(b.id)) - Number(chosen.includes(a.id)),
    );
  return (
    <form
      className="grid gap-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.currentTarget);
        if (!count || count > 5000 || invalid || busy) return;
        if (
          count > 500 &&
          !window.confirm(
            "Create up to " +
              count +
              " tasks in " +
              Math.ceil(count / 500) +
              " batches? Completed batches remain if a later one fails.",
          )
        )
          return;
        const items = chosen.flatMap((id) =>
          keys.map((key) => ({
            ...blank(
              d.projects.find((p) => p.id === id),
              user,
            ),
            kind: "Task",
            topic: markKey(key, brand),
            title:
              scoped && Object.prototype.hasOwnProperty.call(marks, key)
                ? key + " · " + brand.trim()
                : key,
            body:
              (scoped && Object.prototype.hasOwnProperty.call(marks, key)
                ? "Mark · " + brand.trim() + "\n"
                : "") + briefs[key],
            assignee: fd.get("person") || null,
            due: fd.get("date") || null,
          })),
        );
        run(async () => {
          let n = 0;
          showReceipt("");
          for (let offset = 0; offset < items.length; offset += 500) {
            const batch = items.slice(offset, offset + 500);
            const created = await rpc("compass_pack", { items: batch });
            n += Number(created);
            showReceipt(
              offset +
                batch.length +
                " of " +
                count +
                " processed · " +
                n +
                " created. Retry skips existing topics.",
            );
          }
          return n + " tasks created. Existing project topics skipped.";
        });
      }}
    >
      <h2>Set up projects</h2>
      <p aria-live="polite">
        {chosen.length} projects × {keys.length} checks · up to {count} tasks
      </p>
      {receipt && <p role="status">{receipt}</p>}
      {count > 5000 && (
        <p role="alert">Reduce the selection to 5,000 tasks or fewer.</p>
      )}
      {invalid && (
        <p role="alert">
          Project access changed. Clear the selection and choose again.
        </p>
      )}
      {requested.some((id) => !eligible.some((p) => p.id === id)) && (
        <p role="alert">Archived or unavailable projects were excluded.</p>
      )}
      <input
        type="search"
        aria-label="Filter projects for task setup"
        placeholder="Filter by project, territory or code"
        value={term}
        onChange={(e) => find(e.target.value)}
      />
      <p>
        Up to 5,000 checks per run, saved in batches of 500. Check each brand
        first. No accounts will be created.
      </p>
      <div className="filters">
        <select
          aria-label="Requirement area"
          value={area}
          onChange={(e) => {
            chooseArea(e.target.value);
            chooseSection("");
          }}
        >
          <option value="">All requirement areas</option>
          {options(Object.keys(weights))}
        </select>
        <select
          aria-label="Requirement module"
          value={section}
          onChange={(e) => chooseSection(e.target.value)}
        >
          <option value="">All modules</option>
          {options([
            ...new Set(
              Object.keys(sectionsByTopic)
                .filter((k) => !area || categories[k] === area)
                .map((k) => sectionsByTopic[k]),
            ),
          ])}
        </select>
        <input
          aria-label="Search requirement library"
          value={query}
          placeholder="Search checks"
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <p>
        {checks.length} of {Object.keys(briefs).length} checks shown. Select
        only those applicable to every chosen project. Use separate runs for
        different territories or business models.
      </p>
      <details>
        <summary>Review selection · {keys.length} checks</summary>
        {keys.map((k) => (
          <p key={k}>
            <strong>{k}</strong> · {briefs[k]}
          </p>
        ))}
      </details>
      <div className="pair">
        {[
          [
            "Projects",
            chosen,
            pick,
            visible.map((p) => [p.id, p.name + " · " + p.code]),
          ],
          ["Checks", keys, select, checks.map((k) => [k, k])],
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
                  update([...new Set([...selected, ...rows.map((r) => r[0])])])
                }
              >
                Select shown
              </button>
              <button
                type="button"
                disabled={!selected.length}
                onClick={() => update([])}
              >
                Clear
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
      {trademark && (
        <fieldset>
          <legend>Trademark scope</legend>
          <label>
            Sub-brand or specific mark (optional)
            <input
              maxLength={80}
              placeholder="e.g. Tavo Chicken or Tavo Chicken logo v2"
              value={brand}
              onChange={(e) => identify(e.target.value)}
            />
          </label>
          <p>
            Leave blank for each parent brand. For a sub-brand, select one
            parent project and repeat for each distinct name, logo or slogan.
            This label only applies to trademark checks.
          </p>
          {scoped && chosen.length !== 1 && (
            <p role="alert">Choose exactly one parent project.</p>
          )}
        </fieldset>
      )}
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
      <button
        className="primary"
        disabled={busy || invalid || !count || count > 5000}
      >
        Create up to {count} {count === 1 ? "task" : "tasks"}
      </button>
      {feedback}
    </form>
  );
}
export function Authenticator({ refresh }: Pick<Props, "refresh">) {
  const [enrol, setup] = useState<{ id: string; qr: string } | null>(null);
  const { run, busy, feedback } = useSave(refresh);
  return (
    <section className="grid gap-3">
      <h2>Multi-factor authentication</h2>
      <details>
        <summary>Set up an authenticator</summary>
        <p>
          Use this only if you have no verified authenticator. Keep the QR code
          private.
        </p>
        <button
          disabled={busy || !!enrol}
          onClick={() =>
            run(async () => {
              const factors = await supabase.auth.mfa.listFactors();
              if (factors.error) throw factors.error;
              if (factors.data.totp.length)
                throw Error("Use your existing authenticator.");
              const response = await supabase.auth.mfa.enroll({
                factorType: "totp",
                friendlyName: "Compass " + Date.now(),
              });
              if (response.error) throw response.error;
              setup({ id: response.data.id, qr: response.data.totp.qr_code });
              return "Scan this QR code and enter the code below.";
            })
          }
        >
          Show enrolment code
        </button>
        {enrol && (
          <img
            alt="Scan with your authenticator"
            className="bg-white p-2 max-w-full"
            width={200}
            src={enrol.qr}
          />
        )}
      </details>
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          const code = String(new FormData(ev.currentTarget).get("code"));
          run(async () => {
            const factors = await supabase.auth.mfa.listFactors();
            const factorId = enrol?.id || factors.data?.totp[0]?.id;
            if (!factorId)
              throw new Error(
                "Enrol a verified authenticator before verification.",
              );
            const { error } = await supabase.auth.mfa.challengeAndVerify({
              factorId,
              code,
            });
            if (error) throw error;
            setup(null);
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
      {feedback}
    </section>
  );
}
export function Access({ d, refresh }: Props) {
  const { run, busy, feedback } = useSave(refresh);
  return (
    <div className="grid gap-4">
      <h2>Project file access</h2>
      <Pilot d={d} refresh={refresh} />
      {d.mfa && (
        <details>
          <summary>Invite a files-only employee</summary>
          <form
            className="grid gap-2"
            onSubmit={(ev) => {
              ev.preventDefault();
              const form = ev.currentTarget;
              const email = String(new FormData(form).get("email")).trim(),
                displayName = String(
                  new FormData(form).get("displayName"),
                ).trim();
              if (
                !confirm(
                  "Send a Project Compass invitation to " +
                    email +
                    "? No projects will be assigned yet.",
                )
              )
                return;
              run(async () => {
                const { data, error } = await supabase.functions.invoke(
                  "invite-staff-user",
                  { body: { email, displayName, filesOnly: true } },
                );
                if (error || !data?.success)
                  throw Error(
                    "Invitation could not be confirmed. Check the account directory before retrying.",
                  );
                form.reset();
                return "Invitation sent. Select the account below to assign access.";
              });
            }}
          >
            <label>
              Name
              <input name="displayName" required />
            </label>
            <label>
              Work email
              <input type="email" name="email" required />
            </label>
            <button disabled={busy}>Send invitation</button>
          </form>
        </details>
      )}
      <p>
        Grants add together. Assigned limits visibility to assigned records.
        Read shows the whole section. Edit allows creating and updating. Manage
        adds delegation and closure. Existing roles elsewhere still apply.
      </p>
      {!d.mfa ? (
        <Authenticator refresh={refresh} />
      ) : (
        <form
          className="grid gap-3"
          onSubmit={(ev) => {
            ev.preventDefault();
            const f = new FormData(ev.currentTarget);
            const values = {
              person_id: f.get("person"),
              project_id: f.get("project") === "all" ? null : f.get("project"),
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
            <select required name="project">
              <option value="">Choose a scope</option>
              {d.projects
                .filter((p) => !d.archived?.includes(p.id))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.code}
                  </option>
                ))}
              <option value="all">All projects including future</option>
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
          {g.project
            ? d.projects.find((p) => p.id === g.project)?.name || g.project
            : "All projects"}{" "}
          · {g.section} · {g.permission}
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

export function Dispatch({ d, entry, refresh }: Props & { entry: Entry }) {
  const { run, busy, feedback } = useSave(refresh);
  const mail = entry.kind === "Email draft";
  const social = entry.kind === "Content brief";
  const [channel, pick] = useState(
    /^(WhatsApp|SMS) [+]/.test(entry.topic)
      ? entry.topic.split(" ")[0]
      : "Resend",
  );
  const job = d.jobs?.find((j) => j.entry === entry.id);
  if (
    !d.admin ||
    !["Email draft", "AI request", "Content brief"].includes(entry.kind)
  )
    return null;
  if (job)
    return (
      <p>
        {[
          "OpenAI",
          "Claude",
          "Runway",
          "GitHub",
          "Render",
          "MCP",
          "Resend",
          "SMS",
          "WhatsApp",
          "Facebook",
        ].includes(job.provider)
          ? job.provider
          : "Connected service"}{" "}
        · {job.state} · {job.recipient} {job.receipt}{" "}
        {job.state === "accepted"
          ? "Provider accepted this request. Check delivery or output separately."
          : ""}
      </p>
    );
  if (entry.status !== "Review") return null;
  if (!d.mfa) return <p>Verify MFA in Access before approving.</p>;
  return (
    <details>
      <summary>Review and authorise external action</summary>
      <form
        className="grid gap-3"
        onSubmit={(ev) => {
          ev.preventDefault();
          const form = new FormData(ev.currentTarget);
          const tool = social
            ? "Facebook"
            : mail
              ? channel
              : String(form.get("tool"));
          const destination =
            mail || social ? String(form.get("to")).trim() : null;
          if (
            !window.confirm(
              "Authorise " +
                tool +
                (social
                  ? " to publish publicly on Page " + destination
                  : mail
                    ? " to send to " + destination
                    : " to run this request") +
                " for " +
                d.projects.find((p) => p.id === entry.project)?.name +
                "? This may use credits and cannot be recalled.",
            )
          )
            return;
          run(async () => {
            await rpc("compass_approve", {
              entry_id: entry.id,
              version: entry.revision,
              tool,
              destination,
            });
            return "Queued. Check the provider receipt.";
          });
        }}
      >
        <p>
          {social
            ? "The entire body will be public. Remove internal instructions and check rights first."
            : mail && channel !== "Resend"
              ? "Only the body is sent. Check permission, the recipient and any messaging window before approving."
              : "Only the saved subject and body below will be used."}{" "}
          Verify the channel migration and worker before queueing. Queued
          approvals expire after 24 hours.
        </p>
        <strong>{entry.title}</strong>
        <div className="max-h-72 overflow-auto whitespace-pre-wrap">
          {entry.body}
        </div>
        {social ? (
          <label>
            Facebook Page ID
            <input
              required
              name="to"
              pattern="[0-9]{5,30}"
              inputMode="numeric"
            />
          </label>
        ) : mail ? (
          <>
            <label>
              Send via
              <select value={channel} onChange={(ev) => pick(ev.target.value)}>
                {options(["Resend", "SMS", "WhatsApp"])}
              </select>
            </label>
            <label>
              {channel === "Resend"
                ? "Recipient"
                : "International number including +"}
              <input
                key={channel}
                name="to"
                defaultValue={
                  entry.topic.startsWith(channel + " +")
                    ? entry.topic.split(" ")[1]
                    : ""
                }
                type={channel === "Resend" ? "email" : "tel"}
                pattern={
                  channel === "Resend" ? undefined : "[+][1-9][0-9]{7,14}"
                }
                required
              />
            </label>
          </>
        ) : (
          <label>
            Provider
            <select name="tool" required>
              <option value="">Choose provider</option>
              {options([
                "OpenAI",
                "Claude",
                "Runway",
                "GitHub",
                "Render",
                "MCP",
              ])}
            </select>
          </label>
        )}
        {(social || (mail && channel !== "Resend")) && (
          <label key={channel}>
            <input type="checkbox" required />{" "}
            {social
              ? "I checked the full public text and Page ID."
              : "I checked permission to send and the destination."}
          </label>
        )}
        <button disabled={busy}>
          Approve and queue{" "}
          {social
            ? "public post"
            : mail
              ? channel === "Resend"
                ? "email"
                : channel
              : "request"}
        </button>
        {feedback}
      </form>
    </details>
  );
}

export function AdminLaunch({
  id,
  mfa,
  refresh,
}: {
  id: string;
  mfa: boolean;
  refresh: Props["refresh"];
}) {
  const { run, busy, feedback } = useSave(refresh);
  return (
    <details>
      <summary>Admin sign-in</summary>
      {!mfa ? (
        <p>Verify MFA under Access, then return to this project.</p>
      ) : (
        <form
          className="grid gap-2"
          onSubmit={(ev) => {
            ev.preventDefault();
            const purpose = new FormData(ev.currentTarget).get("reason");
            run(async () => {
              const address = new URL(
                String(await rpc("compass_launch", { p: id, purpose })),
              );
              if (
                address.protocol !== "https:" ||
                address.username ||
                address.password ||
                address.hash ||
                address.port ||
                address.searchParams.size !== 1 ||
                !/^\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(
                  address.searchParams.get("request") || "",
                ) ||
                address.pathname !== "/compass/start"
              )
                throw Error("Check the registered application.");
              if (
                !window.confirm(
                  "Continue to " +
                    address.hostname +
                    " with your linked administrator account?",
                )
              )
                return "No navigation. The unused request expires within two minutes.";
              window.location.assign(address.href);
              return "Continue with your linked account.";
            });
          }}
        >
          <label>
            Reason for access
            <input name="reason" required minLength={5} maxLength={180} />
          </label>
          <button disabled={busy}>Continue to linked application</button>
          {feedback}
        </form>
      )}
    </details>
  );
}
