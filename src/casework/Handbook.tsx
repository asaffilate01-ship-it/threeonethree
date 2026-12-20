import { useState } from "react";
import { packs, industries } from "./lifecycleSteps";
import { handbookSteps, templates } from "./handbookSteps";
import { blank, type Desk, type Entry } from "./model";
import { dayPlus, shiftSummary } from "./report";

const guidance: Record<string, string> = {
  "Induction • first week":
    "Practise with fictional records. Your manager selects the first live case after sign-off. Day 0 is your first working day.",
  "Daily operations":
    "Use the same code on related tasks and messages. Examples include BR-001, SUP-001, SITE-001, LEAD-001 and CAM-001. Keep personal information out of codes.",
  "Verification and incidents":
    "Collect only what the authorised reviewer requests for this supplier, product and country. Record who is responsible, what is missing and when to follow up. Act immediately on incidents.",
  "Training and sign-off":
    "Use a test environment. Provide an accessible quick-start guide, a captioned recording or transcript, a practice scenario and a support route. Select only the relevant roles and scenarios.",
};
const chapters = Array.from(
  new Set([...Object.keys(handbookSteps), ...Object.keys(packs)]),
);
const label = (key: string) => industries.get(key) ?? key;
export function Handbook({
  d,
  pid,
  user,
  day,
  open,
  go,
  launch,
}: {
  d: Desk;
  pid: string;
  user: string;
  day: string;
  open: (e: Entry) => void;
  go: (view: string, id?: string) => void;
  launch: (key: string, id: string) => void;
}) {
  const [term, search] = useState(""),
    [key, choose] = useState(chapters[0]),
    [target, select] = useState(pid);
  const projects = d.projects.filter(
    (p) =>
      p.rights.Work > 0 &&
      !d.archived?.includes(p.id) &&
      (!pid || pid === p.id),
  );
  const project = projects.find((p) => p.id === target);
  const ids = new Set(projects.map((p) => p.id));
  const rows = d.entries.filter(
    (e) =>
      e.section === "Work" &&
      ids.has(e.project) &&
      (!target || e.project === target),
  );
  const summary = shiftSummary(rows, day);
  const q = term.trim().toLowerCase();
  const shown = chapters
    .filter((k) => q || k === key)
    .map((k) => ({
      k,
      steps: packs[k].filter(([, , title, body]) =>
        [label(k), guidance[k], title, body]
          .join(" ")
          .toLowerCase()
          .includes(q),
      ),
    }))
    .filter((x) => x.steps.length);
  const related = rows.filter(
    (e) =>
      e.kind === "Task" &&
      e.topic.startsWith("LC/") &&
      e.assignee === user &&
      e.status !== "Done",
  );
  function draft(name: string) {
    if (!project || project.rights.Work < 3) return;
    open({
      ...blank(project, user),
      kind: "Note",
      section: "Work",
      topic: "Handbook / " + name,
      title: name + " · " + day,
      body: [
        project.name + " · " + day,
        "Use redacted references only. Record missing evidence explicitly.",
        ...(name === "Weekly report"
          ? [
              "Work due " +
                dayPlus(day, -6) +
                " to " +
                day +
                " and current open items",
              ...summary,
            ]
          : []),
        ...templates[name].map((x) => x + " — "),
      ].join("\n\n"),
    });
  }
  return (
    <section className="grid min-w-0 gap-4">
      <div>
        <h2>PA handbook</h2>
        <p>
          Use a supervised test project for practice. Keep one reference per
          case. Never include passwords, bank details, identity documents or
          private links.
        </p>
      </div>
      <div className="line">
        {["My work", "Alerts", "Inbox", "Calendar", "Cases", "Account"].map(
          (view) => (
            <button
              key={view}
              onClick={() => go(view, view === "Account" ? "" : target)}
            >
              {view}
            </button>
          ),
        )}
      </div>
      <label>
        Work scope
        <select
          value={target}
          disabled={!!pid}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">All visible work</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.code}
            </option>
          ))}
        </select>
      </label>
      <details>
        <summary>Shift summary and records · {day}</summary>
        <p>
          Work visible to you. This week covers the seven days ending today.
          Open deadlines exclude completed records.
        </p>
        <div className="grid gap-2 sm:grid-cols-2 my-3">
          {summary.map((s) => (
            <p key={s}>{s}</p>
          ))}
        </div>
        {project && project.rights.Work >= 3 ? (
          <>
            <p>
              Draft a Work note visible to permitted colleagues. For incidents,
              alert the incident owner immediately. Notes do not send alerts or
              authorise action.
            </p>
            <div className="flex flex-wrap gap-2">
              {Object.keys(templates).map((t) => (
                <button key={t} onClick={() => draft(t)}>
                  {t}
                </button>
              ))}
            </div>
          </>
        ) : (
          <p>
            Choose a project with Work editing rights to draft records. Assigned
            staff record outcomes on their own tasks and submit for review.
          </p>
        )}
      </details>
      <div className="pair">
        <label>
          Handbook chapter
          <select
            value={q ? "" : key}
            onChange={(e) => {
              search("");
              choose(e.target.value);
            }}
          >
            {q && (
              <option disabled value="">
                Search results
              </option>
            )}
            {chapters.map((k) => (
              <option key={k} value={k}>
                {label(k)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Search all chapters
          <input
            type="search"
            value={term}
            onChange={(e) => search(e.target.value)}
            placeholder="Payout, training, campaign…"
          />
        </label>
      </div>
      <p role="status">
        {shown.reduce((n, c) => n + c.steps.length, 0)} steps · {related.length}{" "}
        open checklist tasks assigned to you in this scope
      </p>
      {shown.map(({ k, steps }) => (
        <article key={k} className="grid gap-3 min-w-0">
          <h2>{label(k)}</h2>
          {guidance[k] && <p>{guidance[k]}</p>}
          {project?.rights.Work === 4 && (
            <button onClick={() => launch(k, project.id)}>
              Review full checklist in Lifecycle
            </button>
          )}
          {steps.map(([id, offset, title, body]) => {
            const work = related.filter(
              (e) =>
                e.topic.startsWith("LC/" + k.split(" ")[0] + "/") &&
                e.topic.endsWith("/" + id),
            );
            return (
              <details key={id} open={q ? true : undefined}>
                <summary>
                  {title} · Day {offset}
                  {work.length ? " · " + work.length + " assigned" : ""}
                </summary>
                <ul className="list-disc pl-5 my-2">
                  {body.split(" | ").map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
                {work.map((e) => (
                  <button key={e.id} onClick={() => open(e)}>
                    {projects.find((p) => p.id === e.project)?.code} · {e.title}{" "}
                    · {e.status}
                  </button>
                ))}
              </details>
            );
          })}
        </article>
      ))}
    </section>
  );
}
