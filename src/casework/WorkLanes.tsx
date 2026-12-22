import { statusMap } from "./boardModel";
import { useState } from "react";
import { Link } from "react-router-dom";
import type { Entry, Desk } from "./model";
import { blocked, classify } from "./boardModel";

export function WorkLanes({
  d,
  ids,
  open,
}: {
  d: Desk;
  ids: Set<string>;
  open: (e: Entry) => void;
}) {
  const [q, search] = useState(""),
    [filter, set] = useState("Tasks"),
    [limit, more] = useState(30);
  const names = new Map(
    d.projects
      .filter((p) => ids.has(p.id))
      .map((p) => [p.id, p.name + " · " + p.code]),
  );
  const people = new Map(d.people.map((p) => [p.id, p.name]));
  const rows = d.entries
    .filter(
      (e) =>
        names.has(e.project) &&
        (filter === "Tasks"
          ? e.kind === "Task"
          : filter === "Blockers"
            ? blocked(e)
            : filter === "Checks"
              ? classify(e) === "Checkpoint"
              : e.kind === "Integration"),
    )
    .map((e) => ({
      id: e.id,
      project: e.project,
      title: e.title,
      state: e.status,
      owner: e.assignee ? people.get(e.assignee) || "Assigned" : "Unassigned",
      due: e.due,
      entry: e as Entry | null,
    }));
  if (d.admin && ["Tasks", "Blockers"].includes(filter)) {
    for (const t of d.existing || [])
      if (
        t.kind === "Task" &&
        names.has(t.project) &&
        statusMap[t.state] &&
        (filter === "Tasks" || t.state === "blocked")
      )
        rows.push({
          id: "legacy-" + t.id,
          project: t.project,
          title: t.title,
          state: statusMap[t.state],
          owner: t.detail ? people.get(t.detail) || "Assigned" : "Unassigned",
          due: t.due,
          entry: null,
        });
  }
  const shown = rows.filter((r) =>
    [r.title, names.get(r.project), r.owner, r.state]
      .join(" ")
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );
  return (
    <section className="pc-board">
      <div className="pc-controls">
        <input
          type="search"
          aria-label="Search work board"
          placeholder="Find work or an owner"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select
          aria-label="Work group"
          value={filter}
          onChange={(e) => set(e.target.value)}
        >
          {["Tasks", "Blockers", "Checks", "Engineering"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <span>{shown.length} records</span>
      </div>
      <div className="pc-lanes">
        {[["To do"], ["In progress", "Blocked", "Review"], ["Done"]].map(
          (states) => {
            const lane = shown.filter((r) => states.includes(r.state));
            return (
              <section key={states[0]}>
                <h2>
                  {states[0]} · {lane.length}
                </h2>
                {lane.slice(0, limit).map((r) => (
                  <article key={r.id}>
                    <small>{names.get(r.project)}</small>
                    <strong>{r.title}</strong>
                    <small className={r.state === "Blocked" ? "pc-warn" : ""}>
                      {r.state} · {r.owner}
                      {r.due && " · Due " + r.due}
                    </small>
                    {r.entry ? (
                      <button onClick={() => open(r.entry!)}>Open entry</button>
                    ) : (
                      <Link to={"/projects/" + r.project}>Original task</Link>
                    )}
                  </article>
                ))}
                {!lane.length && <p>No matching records</p>}
                {lane.length > limit && (
                  <button onClick={() => more(limit + 30)}>Show more</button>
                )}
              </section>
            );
          },
        )}
      </div>
    </section>
  );
}
