import { Board } from "./Board";
import { Assets } from "./Assets";
import { available, workday } from "./taskQueue";
import { Workday } from "./Workday";
import { FileDock } from "./FileDock";
import { groups } from "./fileNavigation";
import { CompassBrand } from "@/components/CompassBrand";
import { Handbook } from "./Handbook";
import { Cases } from "./Cases";
import { Account } from "./Account";
import { Lifecycle } from "./Lifecycle";
import { ImportPanel } from "./Import";
import { Documents } from "./Documents";
import { Overview, Toolkit } from "./Operations";
import { readPlan } from "./task";
import { NextTask } from "./NextTask";
import { supabase } from "@/integrations/supabase/client";
import Review from "./Review";
import Sources from "./Sources";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { LayoutGrid, List, Plus, RefreshCw } from "lucide-react";
import { useAuth } from "@/contexts/useAuth";
import { Desk, Entry, blank, rpc, stages, urgent } from "./model";
import {
  Authenticator,
  Access,
  Editor,
  Pack,
  Dispatch,
  AdminLaunch,
} from "./Forms";
import "./files.css";
const options = (values: string[]) =>
  values.map((v) => <option key={v}>{v}</option>);
export default function Files() {
  const { user, signOut } = useAuth();
  const {
    data: d,
    isError,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["files", user.id],
    queryFn: async () => {
      const d = (await rpc("compass_desk", {})) as Desk;
      if (d.admin) {
        const { data, error } = await supabase
          .from("projects")
          .select("id")
          .eq("is_active", false);
        if (error) throw error;
        d.archived = data.map((p) => p.id);
        d.jobs = (await rpc("compass_dispatches", {})) as Desk["jobs"];
      }
      return d;
    },
    retry: false,
    gcTime: 0,
    refetchInterval: 60000,
  });
  if (isError || !d)
    return (
      <div className="p-6" role="status">
        {isLoading ? (
          "Opening files…"
        ) : (
          <>
            Project files unavailable. Check your connection and database
            installation. <button onClick={() => refetch()}>Retry</button> ·{" "}
            <Link to="/">Overview</Link>
          </>
        )}
      </div>
    );
  return (
    <Workspace
      key={user.id}
      d={d}
      user={user.id}
      refresh={refetch}
      signOut={signOut}
    />
  );
}
export function Workspace({
  d,
  user,
  refresh,
  signOut,
}: {
  d: Desk;
  user: string;
  refresh: () => Promise<unknown>;
  signOut: () => void;
}) {
  const location = useLocation();
  const [scope, filterScope] = useState("");
  const [queue, focusQueue] = useState("All");
  const [params, set] = useSearchParams();
  const [limit, expand] = useState(50);
  const pid = params.get("project") || "",
    project = d.projects.find((p) => p.id === pid);
  const [search, find] = useState(""),
    [stage, status] = useState(""),
    [kind, type] = useState(""),
    [owner, person] = useState(""),
    [grid, layout] = useState(true),
    [edit, open] = useState<Entry | null>(null);
  const requestedTab =
    params.get("view") ||
    (pid ? "All entries" : d.admin ? "Projects" : "My work");
  const tabs = [
    "Portfolio board",
    "Assets",
    "Projects",
    "Cases",
    "Account",
    ...(d.admin ? ["Exceptions"] : []),
    "All entries",
    "My work",
    "Handbook",
    "Inbox",
    "Calendar",
    "Tools",
    "Alerts",
    ...(d.projects.some((p) => p.rights.Work > 0) ? ["Release review"] : []),
    ...(d.projects.some((p) => p.rights.Work === 4)
      ? ["Set up", "Lifecycle"]
      : []),
    ...(d.admin
      ? ["Registers", "History", "Access", "Site links", "Import"]
      : []),
  ];
  const tab = tabs.includes(requestedTab)
    ? requestedTab
    : d.admin
      ? "Projects"
      : "My work";
  const portfolio = tab === "Projects";
  const day = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Europe/London",
  });
  const match = (...v: unknown[]) =>
    v.join(" ").toLowerCase().includes(search.toLowerCase().trim());
  const name = (id: string) =>
    id ? d.people.find((p) => p.id === id)?.name || id : "Unassigned";
  const label = (id: string) =>
    d.projects.find((p) => p.id === id)?.name || "All projects";
  const inScope = d.entries.filter((e) => !pid || e.project === pid);
  const alerts = inScope.filter((e) => urgent(e, day));
  const scoped = inScope.filter(
    (e) =>
      (tab !== "Inbox" ||
        e.section === "Correspondence" ||
        e.kind === "Message") &&
      (tab !== "Calendar" || !!e.due) &&
      (tab !== "Alerts" || urgent(e, day)) &&
      (tab !== "My work" || e.assignee === user) &&
      (!stage || e.status === stage) &&
      (!kind || e.kind === kind) &&
      (!owner || e.assignee === owner) &&
      match(
        e.id,
        e.title,
        e.topic,
        e.body,
        e.reference,
        name(e.assignee),
        label(e.project),
      ),
  );
  const info = workday(inScope, day);
  const ready =
    tab === "My work"
      ? available(
          scoped.filter((e) => !d.archived?.includes(e.project)),
          info,
        )
      : [];
  const queues: Record<string, Entry[]> = {
    All: scoped,
    ...(tab === "My work" ? { Actionable: ready } : {}),
    Overdue: scoped.filter((e) => e.status !== "Done" && e.due && e.due < day),
    "Due today": scoped.filter((e) => e.status !== "Done" && e.due === day),
    Waiting: scoped.filter((e) => !!info.get(e)?.issues.length),
    Critical: scoped.filter(
      (e) =>
        e.kind === "Task" &&
        e.status !== "Done" &&
        readPlan(e.body).plan.priority === "Critical",
    ),
    Blocked: scoped.filter((e) => e.status === "Blocked"),
    Review: scoped.filter((e) => e.status === "Review"),
    ...(d.admin && tab !== "My work"
      ? { Unassigned: scoped.filter((e) => !e.assignee && e.status !== "Done") }
      : {}),
  };
  const results =
    queue === "Actionable" && tab === "My work"
      ? ready
      : [...(queues[queue] || scoped)].sort(
          (a, b) =>
            Number(a.status === "Done") - Number(b.status === "Done") ||
            Number(urgent(b, day)) - Number(urgent(a, day)) ||
            (a.due || "9999").localeCompare(b.due || "9999"),
        );
  if (tab === "Calendar") results.sort((a, b) => a.due.localeCompare(b.due));
  function clearFilters() {
    filterScope("");
    focusQueue("All");
    find("");
    status("");
    type("");
    person("");
    expand(50);
  }
  function go(view: string, id = pid) {
    filterScope("");
    focusQueue("All");
    expand(50);
    set({ view, ...(id ? { project: id } : {}) });
    find("");
    status("");
    type("");
    person("");
    open(null);
  }
  const canAdd = project && Object.values(project.rights).some((x) => x >= 3);
  const props = { d, user, refresh };
  const byProject = new Map<string, Entry[]>();
  for (const entry of d.entries) {
    if (!byProject.has(entry.project)) byProject.set(entry.project, []);
    byProject.get(entry.project).push(entry);
  }
  const legacyCount = new Map<string, number>();
  for (const row of d.existing || [])
    legacyCount.set(row.project, (legacyCount.get(row.project) || 0) + 1);
  const active = d.projects.filter((p) => !d.archived?.includes(p.id));
  const shown = active.filter((p) => {
    if (!match(p.name, p.territory, p.code)) return false;
    const rows = byProject.get(p.id) ?? [];
    switch (scope) {
      case "Blocked work":
        return rows.some((e) => e.status === "Blocked");
      case "Needs attention":
        return rows.some((e) => urgent(e, day));
      case "My open tasks":
        return rows.some(
          (e) =>
            e.kind === "Task" && e.assignee === user && e.status !== "Done",
        );
      case "No file entries":
        return rows.length === 0;
      default:
        return true;
    }
  });
  const countLabel = (n: number, one: string, many = one + "s") =>
    n + " " + (n === 1 ? one : many);
  const list = [
    "My work",
    "All entries",
    "Alerts",
    "Calendar",
    "Inbox",
  ].includes(tab);
  const existing = (d.existing || []).filter(
    (r) =>
      (!pid || pid === r.project) &&
      (!kind || r.kind === kind) &&
      match(r.title, r.detail, r.state, label(r.project)),
  );
  const history = d.history.filter(
    (h) =>
      (!pid || pid === h.project) &&
      match(
        ...Object.values(h),
        name(h.actor),
        name(h.old_owner),
        name(h.new_owner),
        label(h.project),
      ),
  );
  return (
    <main className="files caseforms">
      <header className="line file-head">
        <div className="flex items-center gap-3 font-semibold">
          <CompassBrand />
          <span>Project Compass</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {d.admin && (
            <Link className="self-center" to="/projects">
              Manage projects
            </Link>
          )}
          {d.admin && (
            <Link className="self-center" to="/">
              Overview
            </Link>
          )}
          <button aria-label="Refresh files" onClick={() => refresh()}>
            <RefreshCw size={16} />
          </button>
          <button onClick={signOut}>Sign out</button>
        </div>
      </header>
      <div className="line file-hero">
        <div>
          <small>{project ? tab : "Project files"}</small>
          <h1>{project?.name || (portfolio ? "Portfolio" : tab)}</h1>
          <p>
            {project
              ? project.code + " · " + project.territory
              : countLabel(active.length, "active project")}{" "}
            · {countLabel(inScope.length, "entry", "entries")} ·{" "}
            {countLabel(alerts.length, "alert")}
          </p>
        </div>
        {project && d.admin && (
          <AdminLaunch
            key={project.id}
            id={project.id}
            mfa={d.mfa}
            refresh={refresh}
          />
        )}
        {canAdd && (
          <button
            className="primary"
            onClick={() => open(blank(project, user))}
          >
            <Plus size={16} /> New entry
          </button>
        )}
      </div>
      <div className="file-body">
        <nav className="files-nav" aria-label="Project files">
          {Object.entries(groups).map(([label, group]) => {
            const links = group.filter((t) => tabs.includes(t));
            return (
              links.length > 0 && (
                <div key={label}>
                  <small>{label === "Account" ? "Settings" : label}</small>
                  {links.map((t) => (
                    <button
                      key={t}
                      aria-pressed={tab === t}
                      onClick={() =>
                        go(
                          t,
                          [
                            "Projects",
                            "Access",
                            "Site links",
                            "Account",
                            "Import",
                          ].includes(t)
                            ? ""
                            : pid,
                        )
                      }
                    >
                      {t}
                    </button>
                  ))}
                </div>
              )
            );
          })}
        </nav>
        <div className="file-content">
          {portfolio && (
            <section className="file-summary" aria-label="Portfolio shortcuts">
              {[
                [
                  "My work",
                  "My open tasks",
                  inScope.filter(
                    (e) =>
                      e.kind === "Task" &&
                      e.assignee === user &&
                      e.status !== "Done",
                  ).length,
                ],
                ["Alerts", "Needs attention", alerts.length],
                [
                  "Inbox",
                  "Open inbox",
                  inScope.filter(
                    (e) =>
                      e.status !== "Done" &&
                      (e.kind === "Message" || e.section === "Correspondence"),
                  ).length,
                ],
                [
                  "Calendar",
                  "Due today",
                  inScope.filter((e) => e.due === day && e.status !== "Done")
                    .length,
                ],
              ].map(([view, title, count]) => (
                <button
                  key={view}
                  onClick={() => {
                    go(String(view));
                    if (view === "Calendar") focusQueue("Due today");
                  }}
                >
                  <span>{title}</span>
                  <strong>{count}</strong>
                </button>
              ))}
            </section>
          )}
          {tab === "Account" && (
            <>
              <Account />
              {d.mfa ? (
                <p>MFA verified for this session</p>
              ) : (
                <Authenticator refresh={refresh} />
              )}
            </>
          )}
          {tab === "Cases" && (!pid || project) && (
            <Cases key={pid} d={d} pid={pid} day={day} open={open} go={go} />
          )}
          {pid && (
            <div className="line">
              <button onClick={() => go("Projects", "")}>All projects</button>
              <button onClick={() => go("All entries", "")}>
                Portfolio entries
              </button>
              {project && d.admin && (
                <Link to={"/projects/" + pid}>
                  Open original project record ↗
                </Link>
              )}
            </div>
          )}
          {pid && !project ? (
            <p role="alert">Project unavailable. Check your access.</p>
          ) : (
            <>
              {requestedTab !== tab && !d.admin && (
                <p role="alert">Administrator access required.</p>
              )}
              {tab === "Portfolio board" && (
                <Board
                  edit={edit}
                  close={() => open(null)}
                  refresh={refresh}
                  key={pid + user}
                  d={d}
                  pid={pid}
                  user={user}
                  day={day}
                  go={go}
                  open={open}
                />
              )}
              {tab === "Assets" && (
                <Assets
                  key={pid + user}
                  d={d}
                  pid={pid}
                  day={day}
                  user={user}
                />
              )}
              {tab === "Exceptions" && d.admin && (
                <Overview
                  key={pid}
                  {...props}
                  day={day}
                  pid={pid}
                  open={open}
                  go={go}
                />
              )}
              {tab === "Tools" && (
                <Toolkit
                  key={pid}
                  {...props}
                  day={day}
                  pid={pid}
                  open={open}
                  go={go}
                />
              )}
              {tab === "Release review" && tabs.includes(tab) && (
                <Review key={pid} d={d} pid={pid} user={user} open={open} />
              )}
              {tab === "Handbook" && (
                <Handbook
                  key={pid}
                  d={d}
                  user={user}
                  pid={pid}
                  open={open}
                  day={day}
                  go={go}
                  launch={(pack, project) =>
                    set({ view: "Lifecycle", project, pack })
                  }
                />
              )}
              {tab === "Lifecycle" && tabs.includes(tab) && (
                <Lifecycle
                  initial={params.get("pack")}
                  key={location.key}
                  {...props}
                  pid={pid}
                  day={day}
                  open={open}
                />
              )}
              {tab === "Set up" && tabs.includes(tab) && (
                <Pack
                  key={location.key}
                  {...props}
                  project={pid}
                  initial={
                    Array.isArray(location.state?.selected)
                      ? location.state.selected
                      : []
                  }
                />
              )}
              {tab === "Import" && d.admin && (
                <ImportPanel key={location.key} d={d} refresh={refresh} />
              )}
              {tab === "Access" && d.admin && <Access {...props} />}
              {tab === "Site links" && d.admin && <Sources {...props} />}
              {tab === "Registers" && d.admin && (
                <>
                  <h2>Existing registers</h2>
                  <p>
                    Read-only records from the original modules. Flags describe
                    recorded configuration, not live service health.
                  </p>
                  <div className="filters">
                    <input
                      aria-label="Search registers"
                      placeholder="Search registers"
                      value={search}
                      onChange={(e) => find(e.target.value)}
                    />
                    <select
                      aria-label="Register"
                      value={kind}
                      onChange={(e) => type(e.target.value)}
                    >
                      <option value="">All registers</option>
                      {options([
                        "Task",
                        "Operations",
                        "Case",
                        "QA",
                        "Lifecycle",
                        "Brand",
                        "Domain",
                        "Integration",
                        "API",
                      ])}
                    </select>
                  </div>
                  <p>{existing.length} records</p>
                  {existing.slice(0, limit).map((r) => (
                    <article key={r.kind + r.id}>
                      <small>
                        {label(r.project)} · {r.kind}
                      </small>
                      <h2>{r.title}</h2>
                      <p>
                        {r.state} · {r.detail}
                        {r.due && " · " + r.due}
                      </p>
                      <Link to={"/projects/" + r.project}>
                        Open original project ↗
                      </Link>
                    </article>
                  ))}
                </>
              )}
              {tab === "My work" && queue === "All" && ready.length > 1 && (
                <Workday
                  next={ready[0]}
                  count={ready.length}
                  project={label(ready[0].project)}
                  open={() => open(ready[0])}
                  filter={() => {
                    focusQueue("Actionable");
                    expand(50);
                  }}
                />
              )}
              {list && (
                <section
                  aria-label="Work queues"
                  className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex"
                >
                  {Object.entries(queues).map(([title, rows]) => (
                    <button
                      type="button"
                      key={title}
                      className="flex-1 flex-col"
                      aria-pressed={queue === title}
                      onClick={() => {
                        focusQueue(title);
                        expand(50);
                      }}
                    >
                      <span className="text-xs">{title}</span>
                      <strong className="text-xl tabular-nums">
                        {rows.length}
                      </strong>
                    </button>
                  ))}
                </section>
              )}
              {(portfolio || list || (tab === "History" && d.admin)) && (
                <div className="filters">
                  <input
                    type="search"
                    aria-label="Search"
                    placeholder={
                      portfolio
                        ? "Find a project, territory or code"
                        : "Search this view"
                    }
                    value={search}
                    onChange={(e) => find(e.target.value)}
                  />
                  {portfolio ? (
                    <>
                      <select
                        aria-label="Filter projects by work"
                        value={scope}
                        onChange={(e) => {
                          filterScope(e.target.value);
                          expand(50);
                        }}
                      >
                        <option value="">All active projects</option>
                        {options([
                          "My open tasks",
                          "Needs attention",
                          "Blocked work",
                          "No file entries",
                        ])}
                      </select>
                      <button onClick={() => layout(!grid)}>
                        {grid ? <List size={16} /> : <LayoutGrid size={16} />}
                        {grid ? "List" : "Grid"}
                      </button>
                    </>
                  ) : (
                    list && (
                      <>
                        <select
                          aria-label="Status"
                          value={stage}
                          onChange={(e) => status(e.target.value)}
                        >
                          <option value="">All statuses</option>
                          {options(stages)}
                        </select>
                        <select
                          aria-label="Type"
                          value={kind}
                          onChange={(e) => type(e.target.value)}
                        >
                          <option value="">All types</option>
                          {options([...new Set(inScope.map((e) => e.kind))])}
                        </select>
                        <select
                          aria-label="Assignee"
                          value={owner}
                          onChange={(e) => person(e.target.value)}
                        >
                          <option value="">All staff</option>
                          {d.people.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </>
                    )
                  )}
                </div>
              )}
              {(list || portfolio) &&
                (search ||
                  stage ||
                  kind ||
                  owner ||
                  (portfolio && scope) ||
                  queue !== "All") && (
                  <button className="justify-self-start" onClick={clearFilters}>
                    Clear filters
                  </button>
                )}
              {portfolio && (
                <div className="line">
                  <h2>Project directory</h2>
                  <small>
                    {countLabel(shown.length, "matching project")} ·{" "}
                    {Math.min(shown.length, limit)} shown
                  </small>
                </div>
              )}
              {portfolio && (
                <div className={grid ? "tiles" : "grid gap-2"}>
                  {!shown.length && <p>No projects in this view.</p>}
                  {shown.slice(0, limit).map((p) => {
                    const historic = legacyCount.get(p.id) || 0;
                    const rows = byProject.get(p.id) || [],
                      connections = rows.filter(
                        (e) => e.kind === "Integration",
                      );
                    return (
                      <button
                        data-blocked={rows.some((e) => e.status === "Blocked")}
                        className={"tile " + (grid ? "" : "line")}
                        key={p.id}
                        onClick={() => go("All entries", p.id)}
                      >
                        <span>
                          <small>
                            {p.territory} · {p.code}
                          </small>
                          <b className="block text-base">{p.name}</b>
                        </span>
                        <span>
                          {rows.filter((e) => e.status !== "Done").length} open
                          · {rows.filter((e) => e.status === "Blocked").length}{" "}
                          blocked ·{" "}
                          {
                            rows.filter((e) => e.status === "In progress")
                              .length
                          }{" "}
                          underway
                        </span>
                        <small>
                          {connections.length
                            ? connections.filter((e) => e.status === "Done")
                                .length +
                              " / " +
                              connections.length +
                              " integrations marked done"
                            : "No new integration entries"}{" "}
                          ·{" "}
                          {countLabel(
                            rows.filter((e) => urgent(e, day)).length,
                            "alert",
                          )}{" "}
                          {d.admin &&
                            historic > 0 &&
                            " · " + countLabel(historic, "original record")}
                        </small>
                      </button>
                    );
                  })}
                </div>
              )}
              {list && (
                <>
                  <p role="status">
                    {countLabel(results.length, "result")}{" "}
                    {tab === "Alerts"
                      ? "· Blocked, in review or due by today (UK)"
                      : ""}
                  </p>
                  {!results.length && (
                    <article>
                      <h2>No matching entries</h2>
                      <p>
                        {tab === "My work"
                          ? "Check your filters or ask a manager to assign work."
                          : "No visible records for these filters."}
                      </p>
                    </article>
                  )}
                  {results.slice(0, limit).map((e) => (
                    <article key={e.id} data-stage={e.status}>
                      <div className="line">
                        <button onClick={() => go("All entries", e.project)}>
                          {label(e.project)}
                        </button>
                        <span
                          className={
                            urgent(e, day) ? "text-amber-500" : "text-primary"
                          }
                        >
                          {e.status} {e.due && " · " + e.due}
                        </span>
                      </div>
                      <h2>{e.title}</h2>
                      {e.kind === "Task" && (
                        <p>
                          {readPlan(e.body).plan.priority} ·{" "}
                          {readPlan(e.body).plan.minutes} min{" "}
                          {readPlan(e.body).plan.waiting &&
                            " · Waiting for " + readPlan(e.body).plan.waiting}
                        </p>
                      )}
                      {!!info.get(e)?.issues.length && (
                        <details className="work-blocks">
                          <summary>
                            Check before progressing ·{" "}
                            {info.get(e).issues.length}
                          </summary>
                          <ul>
                            {info.get(e).issues.map((reason) => (
                              <li key={reason}>{reason}</li>
                            ))}
                          </ul>
                          <p>
                            Based on visible work and the recorded brief. Ask a
                            manager about missing checks.
                          </p>
                        </details>
                      )}
                      <Dispatch {...props} entry={e} />
                      <Documents key={e.id + "-" + e.revision} d={d} e={e} />
                      <p>
                        {e.kind} · {e.topic} · Assigned to {name(e.assignee)}
                      </p>
                      <div className="line-clamp-3 whitespace-pre-wrap">
                        {e.kind === "Task" ? readPlan(e.body).text : e.body}
                      </div>
                      <div className="line">
                        <small>
                          {name(e.actor)} ·{" "}
                          {new Date(e.changed).toLocaleString("en-GB")}
                        </small>
                        <div className="flex gap-2 flex-wrap">
                          {e.kind === "Task" &&
                            d.projects.find((p) => p.id === e.project)?.rights
                              .Work === 4 && (
                              <NextTask e={e} refresh={refresh} />
                            )}
                          {e.kind === "Inbound record" &&
                            d.projects.find((p) => p.id === e.project)?.rights
                              .Correspondence >= 3 && (
                              <button
                                onClick={() =>
                                  open({
                                    ...blank(
                                      d.projects.find(
                                        (p) => p.id === e.project,
                                      ),
                                      user,
                                    ),
                                    section: "Correspondence",
                                    kind: "Email draft",
                                    title: ("Re: " + e.title).slice(0, 200),
                                    topic: e.topic || e.id,
                                  })
                                }
                              >
                                Draft reply
                              </button>
                            )}
                          {e.kind === "Task" &&
                            d.projects.find((p) => p.id === e.project)?.rights
                              .Work >= 3 && (
                              <button
                                onClick={() =>
                                  open({
                                    ...blank(
                                      d.projects.find(
                                        (p) => p.id === e.project,
                                      ),
                                      user,
                                    ),
                                    section: "Work",
                                    kind: "Task",
                                    title: ("Follow up · " + e.title).slice(
                                      0,
                                      200,
                                    ),
                                    topic: "Parent " + e.id,
                                    body:
                                      "Dependency: " +
                                      e.title +
                                      "\nNext action: ",
                                  })
                                }
                              >
                                Add subtask
                              </button>
                            )}
                          {e.topic && (
                            <button
                              onClick={() => {
                                filterScope("");
                                focusQueue("All");
                                find(e.topic.replace(/^Parent /, ""));
                                type("");
                                status("");
                                person("");
                                set({
                                  project: e.project,
                                  view: "All entries",
                                });
                              }}
                            >
                              Related
                            </button>
                          )}
                          <button onClick={() => open(e)}>Open entry</button>
                        </div>
                      </div>
                    </article>
                  ))}
                  {!results.length && (
                    <p>
                      Nothing matches. Check the filters or open a project to
                      add an entry.
                    </p>
                  )}
                </>
              )}
              {tab === "History" && d.admin && (
                <>
                  <p>
                    Latest 500 file and permission changes across the portfolio
                  </p>
                  {history.slice(0, limit).map((h) => (
                    <article key={h.seq}>
                      <small>
                        {new Date(h.happened).toLocaleString("en-GB")} ·{" "}
                        {name(h.actor)} · {h.action}
                      </small>
                      <h2>
                        {label(h.project)} · {h.title || name(h.person)} ·{" "}
                        {h.section}
                      </h2>
                      {["launch", "dispatch", "document", "portfolio"].includes(
                        h.entity,
                      ) ? (
                        <p>
                          {h.entity} · {h.action}
                        </p>
                      ) : h.entity === "sources" || h.entity === "staff" ? (
                        <p>
                          {h.entity === "sources"
                            ? "Site mapping"
                            : "Files-only restriction"}
                        </p>
                      ) : h.entity === "projects" ? (
                        <p>
                          {h.before} → {h.after}
                        </p>
                      ) : h.entity === "entries" ? (
                        <p>
                          {h.before} → {h.after} · {name(h.old_owner)} →{" "}
                          {name(h.new_owner)}
                        </p>
                      ) : (
                        <p>
                          {h.old_permission || "None"} →{" "}
                          {h.new_permission || "None"}
                        </p>
                      )}
                    </article>
                  ))}
                </>
              )}
              {((portfolio && shown.length > limit) ||
                (list && results.length > limit) ||
                (d.admin && tab === "Registers" && existing.length > limit) ||
                (d.admin && tab === "History" && history.length > limit)) && (
                <button onClick={() => expand(limit + 50)}>Show 50 more</button>
              )}
              {tab !== "Portfolio board" &&
                edit &&
                (!edit.id || d.entries.some((e) => e.id === edit.id)) && (
                  <Editor {...props} initial={edit} close={() => open(null)} />
                )}
            </>
          )}
        </div>
      </div>
      <FileDock
        tab={tab}
        tabs={tabs}
        alerts={alerts.length}
        go={(view) =>
          go(
            view,
            ["Projects", "Access", "Site links", "Account", "Import"].includes(
              view,
            )
              ? ""
              : pid,
          )
        }
      />
    </main>
  );
}
