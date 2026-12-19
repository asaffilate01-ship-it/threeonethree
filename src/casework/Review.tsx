import { useState } from "react";
import { Link } from "react-router-dom";
import { groups } from "./checks";
import { Desk, Entry, briefs, blank } from "./model";

export default function Review({
  d,
  pid,
  user,
  open,
}: {
  d: Desk;
  pid: string;
  user: string;
  open: (entry: Entry) => void;
}) {
  const [group, setGroup] = useState("Mobile"),
    [term, search] = useState(""),
    [filter, select] = useState("All"),
    [limit, more] = useState(20);
  const topics: string[] = groups[group];
  const index = new Map<string, Entry[]>();
  for (const e of d.entries) {
    if (e.kind !== "Task" || e.section !== "Work" || !topics.includes(e.topic))
      continue;
    const key = e.project + "/" + e.topic;
    index.set(key, [...(index.get(key) || []), e]);
  }
  const matches = (rows: Entry[]) =>
    filter === "All" ||
    (filter === "No task visible" && !rows.length) ||
    (filter === "Missing evidence" && rows.some((e) => !e.reference?.trim())) ||
    rows.some((e) => e.status === filter);
  const projects = d.projects.filter(
    (p) =>
      p.rights.Work > 0 &&
      !d.archived?.includes(p.id) &&
      (!pid || pid === p.id) &&
      [p.name, p.code, p.territory]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase()) &&
      topics.some((t) => matches(index.get(p.id + "/" + t) || [])),
  );
  return (
    <section className="grid gap-4">
      <h2>Release review</h2>
      <p>
        These are recorded tasks within your access. A completed task alone does
        not verify a build, connection or publication.
      </p>
      <div className="flex flex-wrap gap-2">
        {Object.keys(groups).map((g) => (
          <button
            key={g}
            aria-pressed={group === g}
            onClick={() => {
              setGroup(g);
              more(20);
              select("All");
            }}
          >
            {g}
          </button>
        ))}
      </div>
      <div className="filters">
        {!pid && (
          <input
            type="search"
            aria-label="Find project for review"
            placeholder="Project, code or territory"
            value={term}
            onChange={(e) => {
              search(e.target.value);
              more(20);
            }}
          />
        )}
        <select
          aria-label="Review status"
          value={filter}
          onChange={(e) => {
            select(e.target.value);
            more(20);
          }}
        >
          {[
            "All",
            "No task visible",
            "Missing evidence",
            "To do",
            "In progress",
            "Blocked",
            "Review",
            "Done",
          ].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </div>
      <p aria-live="polite">{projects.length} projects in view</p>
      {projects.slice(0, limit).map((p) => (
        <article key={p.id}>
          <div className="line">
            <h2>{p.name}</h2>
            <small>
              {p.code} · {p.territory}
            </small>
          </div>
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-2">
            {topics.map((topic) => {
              const rows = index.get(p.id + "/" + topic) || [];
              if (!matches(rows)) return null;
              return (
                <div
                  className="rounded-xl bg-muted/40 border p-3 grid content-start gap-2 min-w-0"
                  key={topic}
                >
                  <strong>{topic}</strong>
                  {rows.map((e) => (
                    <button
                      className="flex-col"
                      key={e.id}
                      onClick={() => open(e)}
                    >
                      <span>
                        {e.status} ·{" "}
                        {e.reference?.trim()
                          ? "Reference added"
                          : "No evidence"}
                      </span>
                      <small>
                        {d.people.find((person) => person.id === e.assignee)
                          ?.name ||
                          (e.assignee ? "Assigned" : "Unassigned")}{" "}
                        {e.due && " · " + e.due}
                      </small>
                    </button>
                  ))}
                  {!rows.length &&
                    (p.rights.Work >= 3 ? (
                      <button
                        onClick={() =>
                          open({
                            ...blank(p, user),
                            section: "Work",
                            kind: "Task",
                            title: topic,
                            topic,
                            body: briefs[topic],
                          })
                        }
                      >
                        Add check
                      </button>
                    ) : (
                      <small>No task visible</small>
                    ))}
                  <details>
                    <summary className="cursor-pointer text-primary">
                      What to check
                    </summary>
                    <p>{briefs[topic]}</p>
                  </details>
                </div>
              );
            })}
          </div>
          <Link to={"/files?project=" + p.id + "&view=All+entries"}>
            Open project file
          </Link>
        </article>
      ))}
      {projects.length > limit && (
        <button onClick={() => more(limit + 20)}>Show 20 more</button>
      )}
    </section>
  );
}
