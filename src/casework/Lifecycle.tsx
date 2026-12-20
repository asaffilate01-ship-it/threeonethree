import { useState } from "react";
import { Desk, Entry, rpc, blank } from "./model";
import {
  packs,
  tasksFor,
  routes,
  industries,
  checklistNames,
} from "./lifecycleSteps";
type Props = {
  initial?: string;
  d: Desk;
  pid: string;
  day: string;
  refresh: () => Promise<unknown>;
  open: (e: Entry) => void;
  user: string;
};
export function Lifecycle({
  d,
  pid,
  day,
  refresh,
  open,
  user,
  initial,
}: Props) {
  const [target, choose] = useState(pid),
    [pack, pick] = useState(
      initial && Object.prototype.hasOwnProperty.call(packs, initial)
        ? initial
        : Object.keys(packs)[0],
    ),
    [ref, change] = useState(""),
    [date, start] = useState(day),
    [person, assign] = useState(""),
    [busy, wait] = useState(false),
    [note, say] = useState(""),
    [omit, skip] = useState<string[]>([]);
  const eligible = d.projects.filter(
    (p) =>
      p.rights.Work === 4 &&
      !d.archived?.includes(p.id) &&
      (!pid || p.id === pid),
  );
  const project = eligible.find((p) => p.id === target);
  const existing = d.entries.filter(
    (e) =>
      e.project === target && e.kind === "Task" && e.topic.startsWith("LC/"),
  );
  const index = new Map(existing.map((e) => [e.topic, e]));
  const steps = checklistNames(pack)
    .flatMap((k) => packs[k])
    .sort((a, b) => a[1] - b[1]);
  const preview = tasksFor(pack, ref, date, target, person || null);
  const fresh = preview.filter(
    (e) => !index.has(e.topic) && !omit.includes(e.topic),
  );
  const noteTopic =
    "Brief/" +
    (routes.has(pack) ? pack.replaceAll(" ", "-") : pack.split(" ")[0]) +
    "/" +
    ref.trim().toUpperCase();
  const saved = d.entries.find(
    (e) => e.project === target && e.kind === "Note" && e.topic === noteTopic,
  );
  const refs = Array.from(
    new Set(existing.map((e) => e.topic.split("/")[2])),
  ).sort();
  const current = existing.filter(
    (e) => e.topic.split("/")[2] === ref.trim().toUpperCase(),
  );
  const reset = () => {
    skip([]);
    say("");
  };
  if (!eligible.length)
    return <p>Choose an active project with Work management access.</p>;
  async function create() {
    if (
      busy ||
      !project ||
      !fresh.length ||
      !confirm(
        "Create up to " +
          fresh.length +
          " tasks for " +
          project.name +
          " · " +
          ref +
          "? Existing tasks keep their original dates and assignments.",
      )
    )
      return;
    wait(true);
    try {
      const n = await rpc("compass_pack", { items: fresh });
      await refresh();
      say(n + " tasks created. Existing references skipped.");
    } catch {
      say(
        "Refresh and check Work access for the selected person before retrying.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <section className="grid gap-4 min-w-0">
      <h2>Project lifecycle</h2>
      <p>
        Every project uses the same onboarding process. Give each supplier,
        business or customer a separate case reference. Choose a route with
        training included, then add any industry checks using the same
        reference. Assigned tasks appear in My work.
      </p>
      <fieldset
        disabled={busy}
        className="grid gap-3 min-w-0"
        onChange={() => say("")}
      >
        <div className="pair">
          <label>
            Parent project
            <select
              value={target}
              disabled={!!pid}
              onChange={(ev) => {
                choose(ev.target.value);
                assign("");
                change("");
                reset();
              }}
            >
              <option value="">Choose a project</option>
              {eligible.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.code}
                </option>
              ))}
            </select>
          </label>
          <label>
            Checklist
            <select
              value={pack}
              onChange={(ev) => {
                pick(ev.target.value);
                reset();
              }}
            >
              <optgroup label="Onboarding for every project">
                {Array.from(routes.keys(), (k) => (
                  <option key={k}>{k}</option>
                ))}
              </optgroup>
              <optgroup label="Individual checklists">
                {Object.keys(packs)
                  .filter((k) => !industries.has(k))
                  .map((k) => (
                    <option key={k}>{k}</option>
                  ))}
              </optgroup>
              <optgroup label="Optional industry checks">
                {Array.from(industries, ([k, label]) => (
                  <option value={k} key={k}>
                    {label}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          <label>
            Case reference
            <input
              value={ref}
              placeholder="SUP-001"
              list="casecodes"
              maxLength={32}
              onChange={(ev) => {
                change(ev.target.value);
                reset();
              }}
            />
          </label>
          <datalist id="casecodes">
            {refs.map((k) => (
              <option key={k} value={k} />
            ))}
          </datalist>
          <label>
            Day 0 for this checklist
            <input
              type="date"
              value={date}
              onChange={(ev) => start(ev.target.value)}
            />
          </label>
          <label>
            Assign new tasks to
            <select value={person} onChange={(ev) => assign(ev.target.value)}>
              <option value="">Unassigned</option>
              {d.people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p>
          Use a non-sensitive code with letters, numbers, underscores or
          hyphens. Dates are suggested targets. Confirm actual deadlines
          separately. Keep KYC documents, passwords and bank details in approved
          secure systems.
        </p>
        {project && preview.length > 0 && (
          <button
            type="button"
            onClick={() =>
              open(
                saved || {
                  ...blank(project, user),
                  section: "Work",
                  kind: "Note",
                  title:
                    ref.trim().toUpperCase() +
                    " · " +
                    (industries.get(pack) ?? pack) +
                    " brief",
                  topic: noteTopic,
                  body:
                    "Record approved facts and outstanding decisions. Use secure references only. Never include bank details, passwords or identity documents.\n\n" +
                    steps
                      .map(
                        ([, offset, title, fields]) =>
                          "Day " +
                          offset +
                          " · " +
                          title +
                          "\n" +
                          fields
                            .split(" | ")
                            .map((x) => x + " — ")
                            .join("\n"),
                      )
                      .join("\n\n"),
                },
              )
            }
          >
            {saved
              ? "Open saved brief"
              : "Draft " + (industries.get(pack) ?? pack) + " brief"}
          </button>
        )}
        {project && project.rights.Brand >= 3 && (
          <div className="line">
            {["Logo", "Slogan", "Brand guide", "Content brief"].map((kind) => (
              <button
                type="button"
                key={kind}
                onClick={() =>
                  open({
                    ...blank(project, user),
                    section: "Brand",
                    kind,
                    topic: ref.trim().toUpperCase(),
                    title: kind + (ref ? " · " + ref : ""),
                  })
                }
              >
                + {kind}
              </button>
            ))}
          </div>
        )}
        {project && preview.length > 0 ? (
          <>
            <article>
              <h2>
                {fresh.length} selected ·{" "}
                {preview.filter((e) => index.has(e.topic)).length} already
                recorded
              </h2>
              {preview.map((e) => {
                const found = index.get(e.topic);
                return (
                  <div key={e.topic} className="border-b py-2">
                    {found ? (
                      <button onClick={() => open(found)}>
                        {found.title} · {found.status} ·{" "}
                        {found.due || "No due date"}
                      </button>
                    ) : (
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={!omit.includes(e.topic)}
                          onChange={(ev) =>
                            skip(
                              ev.target.checked
                                ? omit.filter((x) => x !== e.topic)
                                : [...omit, e.topic],
                            )
                          }
                        />
                        {e.title} · {e.due}
                      </label>
                    )}
                    <details>
                      <summary>View checklist</summary>
                      <p className="whitespace-pre-wrap">{e.body}</p>
                    </details>
                  </div>
                );
              })}
            </article>
            <button
              type="button"
              className="primary"
              disabled={!fresh.length}
              onClick={create}
            >
              Create {fresh.length} selected tasks
            </button>
          </>
        ) : (
          <p>
            Choose a project and enter a reference and start date to preview{" "}
            {steps.length} tasks.
          </p>
        )}
        <p role="status">{busy ? "Saving…" : note}</p>
      </fieldset>
      {current.length > 0 && (
        <article>
          <h2>
            Across this case ·{" "}
            {current.filter((e) => e.status === "Done").length} of{" "}
            {current.length} done
          </h2>
          <div className="grid gap-2">
            {current.map((e) => (
              <button key={e.id} onClick={() => open(e)}>
                {e.title} · {e.status} · {e.due || "No date"}
              </button>
            ))}
          </div>
        </article>
      )}
    </section>
  );
}
