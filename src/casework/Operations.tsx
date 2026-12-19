import { useState } from "react";
import { Link } from "react-router-dom";
import { Desk, Entry, blank, Project } from "./model";
import { report, dayPlus } from "./report";

type Props = {
  d: Desk;
  pid: string;
  day: string;
  open: (e: Entry) => void;
  user: string;
  go: (tab: string, id?: string) => void;
};
export function Overview({ d, pid, day, open, go }: Props) {
  const [filter, choose] = useState("All"),
    [q, find] = useState(""),
    [limit, more] = useState(20),
    [idle, setIdle] = useState(0);
  const all = report(d, day, pid);
  const selected = all
    .filter(
      (r) =>
        (filter === "All" || r.flags[filter]) &&
        (!idle || !r.last || r.last <= Date.parse(dayPlus(day, -idle))) &&
        [r.p.name, r.p.code, r.p.territory]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase().trim()),
    )
    .sort(
      (a, b) =>
        Number(b.flags.Blocked) - Number(a.flags.Blocked) ||
        b.overdue.length - a.overdue.length ||
        a.p.name.localeCompare(b.p.name),
    );
  const people = new Map(d.people.map((p) => [p.id, p.name]));
  const workload = new Map<
    string,
    { open: number; late: number; review: number }
  >();
  for (const { active } of selected)
    for (const e of active.filter((e) => e.kind === "Task")) {
      const k = e.assignee || "",
        r = workload.get(k) || { open: 0, late: 0, review: 0 };
      r.open++;
      if (e.due && e.due < day) r.late++;
      if (e.status === "Review") r.review++;
      workload.set(k, r);
    }
  return (
    <section className="grid gap-4">
      <div className="line">
        <h2>Portfolio exceptions</h2>
        <button onClick={() => window.print()}>Print filtered report</button>
      </div>
      <p>
        Project files · {day} UK · Renewals include overdue items and the next
        30 days. Inbox counts open incoming records.
      </p>
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-2">
        {["All", ...Object.keys(all[0]?.flags || {})].map((f) => (
          <button
            className="flex-col"
            key={f}
            aria-pressed={filter === f}
            onClick={() => {
              choose(f);
              more(20);
            }}
          >
            <strong className="text-xl tabular-nums">
              {all.filter((r) => f === "All" || r.flags[f]).length}
            </strong>
            {f}
          </button>
        ))}
      </div>
      <div className="filters">
        <input
          type="search"
          aria-label="Filter report"
          placeholder="Project, code or territory"
          value={q}
          onChange={(e) => {
            find(e.target.value);
            more(20);
          }}
        />
        <select
          aria-label="File inactivity"
          value={idle}
          onChange={(e) => setIdle(Number(e.target.value))}
        >
          <option value="0">All activity</option>
          {[7, 14, 30].map((n) => (
            <option value={n} key={n}>
              No file updates for {n}+ days
            </option>
          ))}
        </select>
      </div>
      <details open={!!pid}>
        <summary>Team workload · {selected.length} projects</summary>
        <div className="pair">
          {Array.from(workload, ([id, w]) => (
            <article key={id}>
              <strong>
                {id ? people.get(id) || "Assigned" : "Unassigned"}
              </strong>
              {w.open} open · {w.late} late · {w.review} for review
            </article>
          ))}
        </div>
        {!workload.size && <p>No open file tasks.</p>}
      </details>
      <p role="status">
        {selected.length} projects · Readiness covers assigned library checks
        with evidence. Missing categories are excluded. The score never
        authorises launch.
      </p>
      {selected.map(({ p, flags, rating, active, last, rows }, i) => (
        <article key={p.id} className={i >= limit ? "print-extra" : ""}>
          <div className="line">
            <div>
              <small>
                {p.code} · {p.territory}
              </small>
              <h2>{p.name}</h2>
            </div>
            <button onClick={() => go("All entries", p.id)}>Open file</button>
          </div>
          <div className="flex flex-wrap gap-2">
            {Object.keys(flags)
              .filter((f) => flags[f])
              .map((f) => (
                <span key={f} className="rounded-md px-2 py-1 text-xs bg-muted">
                  {f}
                </span>
              ))}
          </div>
          <p>
            {active.length} open · {rating.hard.length} release holds ·{" "}
            {last
              ? "Updated " +
                new Date(last).toLocaleDateString("en-GB", {
                  timeZone: "Europe/London",
                })
              : "No file activity"}
          </p>
          <div className="line">
            <strong>
              {rating.percent === null
                ? "Scope not set"
                : rating.percent + "% evidenced"}
            </strong>
            {rating.percent !== null && (
              <progress
                max={100}
                value={rating.percent}
                aria-label={"Readiness for " + p.name}
              />
            )}
            <small>{rating.denominator}/100 category weight included</small>
          </div>
          <details>
            <summary>Evidence and outstanding checks</summary>
            {rating.breakdown.map((b) => (
              <p key={b.area}>
                {b.area} · {b.done}/{b.total} evidenced · weight {b.weight}
              </p>
            ))}
            <div className="grid gap-1">
              {[...new Set([...rating.hard, ...rating.pending, ...active])].map(
                (e) => (
                  <button key={e.id} onClick={() => open(e)}>
                    {e.title} · {e.status} ·{" "}
                    {people.get(e.assignee) || "Unassigned"} {e.due}
                  </button>
                ),
              )}
            </div>
            <p>
              {rows.filter((e) => e.kind === "Integration").length} connection
              records
            </p>
          </details>
          <div className="line">
            <button onClick={() => go("Set up", p.id)}>Choose checks</button>
            <button onClick={() => go("Release review", p.id)}>
              Release review
            </button>
            <button onClick={() => go("Registers", p.id)}>Registers</button>
            <Link to={"/launch-control?project=" + p.id}>Business brief</Link>
          </div>
        </article>
      ))}
      {selected.length > limit && (
        <button onClick={() => more(limit + 20)}>Show 20 more</button>
      )}
    </section>
  );
}
const templates: Record<string, [string, string, string]> = {
  "Account register": [
    "Connections",
    "Integration",
    "Service and business owner\nAccount administrator and recovery custodian\nMFA status and last access review\nVault item reference only\nRenewal and offboarding owner",
  ],
  "Shared service": [
    "Connections",
    "Integration",
    "Service name and version\nOwner and support contact\nSupported projects and territories\nAccess boundary and isolation tests\nCost, change notice and fallback",
  ],
  "API or webhook": [
    "Connections",
    "Integration",
    "Provider, purpose, required or optional\nEnvironment and scope\nCost and renewal\nLast callback test and redacted receipt\nNext action",
  ],
  Renewal: [
    "Renewals",
    "Renewal",
    "Supplier and record ID\nAuto renewal and notice period\nReview owner\nDecision and reference",
  ],
  Campaign: [
    "Brand",
    "Content brief",
    "Audience and territory\nChannel and objective\nLanding page and call to action\nAsset rights and reviewer\nTracking, results and next action",
  ],
  Keyword: [
    "Brand",
    "Content brief",
    "Search phrase and intent\nMarket and landing page\nBaseline date and data source\nImpressions, clicks, leads\nNext review",
  ],
  Directory: [
    "Brand",
    "Content brief",
    "Listing and eligibility\nVerified owner\nListing URL and public contact details\nVerification status and next review",
  ],
  Handover: [
    "Work",
    "Task",
    "Responsibility and deputy\nOutstanding work\nDependencies\nAccess removal checklist\nManager confirmation",
  ],
  "Customer enquiry": [
    "Correspondence",
    "Inbound record",
    "Source channel and external thread ID\nFrom, to and date\nRedacted message\nResponse target",
  ],
  "Email template": [
    "Correspondence",
    "Email template",
    "Purpose and audience\nSubject\nReviewed copy\nOwner and version",
  ],
  "Support case": [
    "Work",
    "Issue",
    "Case reference and severity\nImpact and response target\nOwner and escalation\nResolution and follow-up",
  ],
  "Document review": [
    "Work",
    "Task",
    "Document name, owner and version\nPrivate storage reference\nPrevious version\nReview date and expiry\nDecision",
  ],
};
const assistants = [
  "Portfolio analyst",
  "Technical reviewer",
  "Task planner",
  "Email writer",
  "SEO researcher",
  "Marketing planner",
  "Finance reviewer",
  "QA planner",
  "Compliance reviewer",
  "Management summary",
];
export function Toolkit({ d, pid, user, open }: Props) {
  const [id, set] = useState(pid),
    [term, find] = useState("");
  const projects = d.projects.filter((p) => !d.archived?.includes(p.id));
  const project = projects.find((p) => p.id === id);
  const entries = d.entries.filter((e) => e.project === id);
  const create = (
    p: Project,
    title: string,
    section: string,
    kind: string,
    body: string,
  ) => open({ ...blank(p, user), section, kind, title, body, topic: title });
  const visible = Object.entries(templates).filter(
    ([, v]) => project?.rights[v[0]] >= 3,
  );
  const integrations = d.entries.filter(
    (e) =>
      e.kind === "Integration" &&
      projects.some((p) => p.id === e.project) &&
      ["Account register", "Shared service", "API or webhook"].includes(
        e.topic,
      ) &&
      (!pid || pid === e.project) &&
      [e.title, e.topic].join(" ").toLowerCase().includes(term.toLowerCase()),
  );
  return (
    <section className="grid gap-4">
      <h2>Project tools</h2>
      {!pid && (
        <label>
          Choose a project
          <select value={id} onChange={(e) => set(e.target.value)}>
            <option value="">Select a project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.code}
              </option>
            ))}
          </select>
        </label>
      )}
      {project && (
        <>
          <p>
            Record references only. Never include passwords, MFA codes, keys or
            sensitive records. Saving a draft does not send it.
          </p>
          <div className="pair">
            {visible.map(([title, [area, kind, body]]) => (
              <button
                key={title}
                onClick={() => create(project, title, area, kind, body)}
              >
                + {title}
              </button>
            ))}
          </div>
          {project.rights["AI briefs"] >= 3 && (
            <details>
              <summary>Prepare an assistant request</summary>
              <p>
                Check the information and budget before sending for
                administrator approval.
              </p>
              <div className="pair">
                {assistants.map((role) => (
                  <button
                    key={role}
                    onClick={() =>
                      create(
                        project,
                        role,
                        "AI briefs",
                        "AI request",
                        role +
                          " · " +
                          project.name +
                          "\nGoal and output format\nApproved inputs only\nMaximum cost and human reviewer\nIdentify assumptions and missing evidence. Do not perform external actions.",
                      )
                    }
                  >
                    {role}
                  </button>
                ))}
              </div>
            </details>
          )}
          <h2>Calendar · {project.name}</h2>
          {entries
            .filter((e) => e.due && e.status !== "Done")
            .sort((a, b) => a.due.localeCompare(b.due))
            .map((e) => (
              <button key={e.id} onClick={() => open(e)}>
                {e.due} · {e.kind} · {e.title}
              </button>
            ))}
          {!entries.some((e) => e.due && e.status !== "Done") && (
            <p>No open dated items.</p>
          )}
        </>
      )}
      <h2>Accounts and reusable services</h2>
      <input
        aria-label="Search service register"
        placeholder="Filter service records"
        value={term}
        onChange={(e) => find(e.target.value)}
      />
      {integrations.map((e) => (
        <button key={e.id} onClick={() => open(e)}>
          {projects.find((p) => p.id === e.project)?.name} · {e.title} ·{" "}
          {e.status}
        </button>
      ))}
      {!integrations.length && (
        <p>No matching service records in your scope.</p>
      )}
    </section>
  );
}
