import { useState } from "react";
import { Desk, Entry } from "./model";

export function Cases({
  d,
  pid,
  day,
  open,
  go,
}: {
  d: Desk;
  pid: string;
  day: string;
  open: (e: Entry) => void;
  go: (view: string, id: string) => void;
}) {
  const [q, search] = useState(""),
    [filter, select] = useState("All"),
    [limit, more] = useState(30);
  const map = new Map<
    string,
    { ref: string; project: string; items: Entry[] }
  >();
  const projects = new Map(d.projects.map((p) => [p.id, p]));
  const people = new Map(d.people.map((p) => [p.id, p.name]));
  for (const e of d.entries) {
    if ((pid && pid !== e.project) || !projects.has(e.project)) continue;
    const parts = e.topic.split("/");
    const ref = (
      (parts[0] === "LC" && parts.length === 4) ||
      (parts[0] === "Brief" && parts.length === 3)
        ? parts[2]
        : e.topic
    )
      .trim()
      .toUpperCase();
    if (!ref || ref.length > 32 || !/^[A-Z0-9_-]+$/.test(ref)) continue;
    const key = e.project + "/" + ref;
    if (!map.has(key)) map.set(key, { ref, project: e.project, items: [] });
    map.get(key).items.push(e);
  }
  const groups = [...map.values()]
    .map((g) => {
      const tasks = g.items.filter((e) => e.kind === "Task");
      const pending = tasks.filter((e) => e.status !== "Done");
      const earliest = pending
        .map((e) => e.due)
        .filter(Boolean)
        .sort()[0];
      return {
        ...g,
        tasks,
        pending,
        earliest,
        blocked: pending.filter((e) => e.status === "Blocked").length,
        review: pending.filter((e) => e.status === "Review").length,
      };
    })
    .filter(
      (g) =>
        (filter === "All" ||
          (filter === "Blocked" && g.blocked) ||
          (filter === "Review" && g.review) ||
          (filter === "Overdue" && g.earliest && g.earliest < day) ||
          (filter === "Unassigned" && g.pending.some((e) => !e.assignee))) &&
        [
          g.ref,
          projects.get(g.project)?.name,
          ...g.items.flatMap((e) => [e.title, people.get(e.assignee)]),
        ]
          .join(" ")
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        b.blocked - a.blocked ||
        (a.earliest || "9999").localeCompare(b.earliest || "9999"),
    );
  return (
    <section className="grid gap-3">
      <h2>Case tracker</h2>
      <p>
        Use the same short reference on tasks, messages and brand records within
        a project. Counts cover visible tasks only.
      </p>
      <div className="filters">
        <input
          type="search"
          aria-label="Search cases"
          placeholder="Reference, project, task or person"
          value={q}
          onChange={(e) => {
            search(e.target.value);
            more(30);
          }}
        />
        <select
          aria-label="Case status"
          value={filter}
          onChange={(e) => {
            select(e.target.value);
            more(30);
          }}
        >
          {["All", "Overdue", "Blocked", "Review", "Unassigned"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <p role="status">{groups.length} matching cases</p>
      {!groups.length && (
        <article>
          <h2>No cases in this view</h2>
          <p>
            Check your filters or use a reference such as SUP-001 in Lifecycle
            or the case reference field.
          </p>
        </article>
      )}
      {groups.slice(0, limit).map((g) => (
        <article key={g.project + g.ref}>
          <div className="line">
            <h2>
              {g.ref} · {projects.get(g.project)?.name}
            </h2>
            <button onClick={() => go("All entries", g.project)}>
              Open project
            </button>
          </div>
          <p>
            {g.pending.length} open · {g.blocked} blocked · {g.review} for
            review · {g.tasks.length - g.pending.length} done{" "}
            {g.earliest &&
              " · " +
                (g.earliest < day ? "Overdue since " : "Next due ") +
                g.earliest}
          </p>
          {g.tasks.length > 0 && (
            <progress
              aria-label="Completed tasks"
              className="w-full h-2"
              max={g.tasks.length}
              value={g.tasks.length - g.pending.length}
            />
          )}
          <details>
            <summary>View {g.items.length} linked entries</summary>
            <div className="grid gap-2 mt-2">
              {g.items.map((e) => (
                <button
                  className="justify-between text-left flex-wrap"
                  key={e.id}
                  onClick={() => open(e)}
                >
                  <strong>{e.title}</strong>
                  <small>
                    {e.kind} · {e.status} ·{" "}
                    {people.get(e.assignee) || "Unassigned"} {e.due}
                  </small>
                </button>
              ))}
            </div>
          </details>
        </article>
      ))}
      {groups.length > limit && (
        <button onClick={() => more(limit + 30)}>Show more cases</button>
      )}
    </section>
  );
}
