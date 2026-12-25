import { BoardAccess } from "./BoardAccess";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Star,
  LayoutGrid,
  Rows3,
  Search,
  FolderKanban,
  ListChecks,
  TriangleAlert,
  ShieldCheck,
  Link2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { rpc, stages, type Entry, type Desk } from "./model";
import { Editor } from "./Forms";
import { RegisterView } from "./Assets";
import type { Register, Asset } from "./assetModel";
import {
  classify,
  blocked,
  formats,
  kinds,
  draft,
  safeLink,
  referenceText,
  token,
} from "./boardModel";
import { statusMap } from "./boardModel";
import { WorkLanes } from "./WorkLanes";
import { readPlan } from "./task";
import { SiteReview } from "./SiteReview";
import "./board.css";

type Props = {
  d: Desk;
  user: string;
  pid: string;
  day: string;
  go: (view: string, id?: string) => void;
  open: (e: Entry) => void;
};
type Summary = {
  id: string;
  stage: string;
  owner: string | null;
  short_description: string | null;
  industry: string | null;
};
export function Board(
  props: Props & {
    edit: Entry | null;
    close: () => void;
    refresh: () => Promise<unknown>;
  },
) {
  const { d, user } = props;
  const register = useQuery({
    queryKey: ["assets", user, d.mfa],
    queryFn: async () =>
      (await rpc("compass_assets", { op: "list", item: {} })) as Register,
    gcTime: 0,
    retry: false,
    refetchInterval: 60000,
  });
  const info = useQuery({
    queryKey: ["board-details", user, d.admin],
    enabled: d.admin,
    gcTime: 0,
    retry: false,
    refetchInterval: 60000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("projects")
        .select("id,stage,owner,short_description,industry")
        .eq("is_active", true);
      if (error) throw error;
      return data;
    },
  });
  return (
    <>
      {register.isLoading && <p role="status">Loading visible assets…</p>}
      {register.isError && (
        <p role="alert">
          Asset register unavailable.{" "}
          <button onClick={() => register.refetch()}>Retry assets</button>
        </p>
      )}
      {info.isError && (
        <p role="alert">
          Project details unavailable.{" "}
          <button onClick={() => info.refetch()}>Retry details</button>
        </p>
      )}
      {props.edit &&
        (!props.edit.id || d.entries.some((x) => x.id === props.edit.id)) &&
        d.projects.some(
          (p) =>
            p.id === props.edit.project && p.rights[props.edit.section] > 0,
        ) &&
        (!props.edit.body.includes("Site review / ") ||
          !!props.edit.id ||
          (d.admin && d.mfa)) && (
          <Editor
            d={d}
            user={user}
            initial={props.edit}
            boardAssets={register.isError ? [] : register.data?.items}
            refresh={props.refresh}
            close={props.close}
          />
        )}
      <BoardView
        {...props}
        register={register.isError ? undefined : register.data}
        details={d.admin && !info.isError ? info.data || [] : []}
        reload={async () => {
          await register.refetch();
        }}
      />
    </>
  );
}

const types = [
  "All records",
  "Task",
  "Blocker",
  "Checkpoint",
  "Engineering",
  "Note",
  "Assets",
  "Original registers",
];
const engineering = ["Migration", "Deployment", "Pull request"];
export function BoardView({
  d,
  user,
  pid,
  day,
  go,
  open,
  register,
  details,
  reload,
}: Props & {
  register?: Register;
  details: Summary[];
  reload: () => Promise<void>;
}) {
  const [lanes, switchBoard] = useState(false);
  const [query, find] = useState(""),
    [stage, filter] = useState(""),
    [owner, selectOwner] = useState(""),
    [section, show] = useState(types[0]),
    [list, layout] = useState(false),
    [type, selectType] = useState(""),
    [state, status] = useState(""),
    [limit, more] = useState(36),
    [asset, review] = useState<Asset>(),
    [pinned, starred] = useState(false),
    [attention, flag] = useState("");
  const pinKey = "compass-board:" + user;
  const [pins, setPins] = useState<string[]>(() => {
    try {
      const ids = JSON.parse(localStorage.getItem(pinKey) || "[]");
      return Array.isArray(ids) ? ids : [];
    } catch {
      return [];
    }
  });
  function star(id: string) {
    const next = pins.includes(id)
      ? pins.filter((x) => x !== id)
      : [id, ...pins];
    setPins(next);
    try {
      localStorage.setItem(pinKey, JSON.stringify(next));
    } catch {
      /* Device preferences may be disabled. */
    }
  }
  const who = (id?: string | null) =>
    d.people.find((a) => a.id === id)?.name || (id ? "Assigned" : "Unassigned");
  const active = d.projects.filter((p) => !d.archived?.includes(p.id));
  const allowed = new Set(active.map((p) => p.id));
  const assets =
    register?.items.filter(
      (a) =>
        a.project &&
        allowed.has(a.project) &&
        a.area !== "Account" &&
        a.state !== "Archived",
    ) || [];
  const info = new Map((d.admin ? details : []).map((s) => [s.id, s]));
  function download() {
    if (!d.admin || !d.mfa || !register?.admin) return;
    const output = {
      format: "compass-board-snapshot-1",
      created: new Date().toISOString(),
      records: eligible.map(({ p, meta, entries, links, legacy }) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        territory: p.territory,
        meta,
        entries: entries
          .filter((e) =>
            ["Task", "Issue", "Action", "Integration", "Note"].includes(e.kind),
          )
          .map((e) => ({
            id: e.id,
            title: e.title,
            type: classify(e),
            status: e.status,
            due: e.due,
            assignee: who(e.assignee),
            revision: e.revision,
          })),
        assets: links.map((a) => ({
          id: a.id,
          name: a.name,
          area: a.area,
          state: a.state,
          verified: a.details.verified,
          due: a.due,
        })),
        original: legacy
          .filter((r) => r.kind === "Task")
          .map((r) => ({
            id: r.id,
            title: r.title,
            state: r.state,
            due: r.due,
          })),
      })),
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(output, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "Compass-board-" + day + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const counts = new Map<string, number>();
  const cards = active.map((p) => {
    const meta = info.get(p.id),
      entries = d.entries.filter((e) => e.project === p.id),
      links = assets.filter((a) => a.project === p.id);
    const legacy = d.admin
      ? (d.existing || []).filter((r) => r.project === p.id)
      : [];
    const tasks = entries
      .filter((e) => e.kind === "Task")
      .map((e) => e.status)
      .concat(
        legacy
          .filter((r) => r.kind === "Task" && statusMap[r.state])
          .map((r) => statusMap[r.state]),
      );
    const done = tasks.filter((s) => s === "Done").length;
    const blocks =
      entries.filter(blocked).length +
      legacy.filter((e) => e.kind === "Task" && e.state === "blocked").length;
    const checks = entries.filter(
      (e) => classify(e) === "Checkpoint" && e.status !== "Done",
    ).length;
    const key = token(p.name) + "|" + p.territory;
    counts.set(key, (counts.get(key) || 0) + 1);
    return {
      p,
      meta,
      entries,
      links,
      legacy,
      tasks,
      done,
      blocks,
      checks,
      key,
    };
  });
  const match = (...text: unknown[]) =>
    text.join(" ").toLowerCase().includes(query.toLowerCase().trim());
  const eligible = cards
    .filter(
      ({ p, meta, entries, links, legacy, blocks, checks, key, tasks }) =>
        (!pinned || pins.includes(p.id)) &&
        (!stage || stage === meta?.stage) &&
        (!owner || owner === (meta?.owner || "Unassigned")) &&
        (!attention ||
          (attention === "Blocked" && blocks) ||
          (attention === "Pending checks" && checks) ||
          (attention === "Similar names" && counts.get(key)! > 1) ||
          (attention === "In progress" && tasks.includes("In progress"))) &&
        match(
          p.name,
          p.territory,
          p.code,
          meta?.industry,
          meta?.owner,
          meta?.short_description,
          ...entries.map((e) =>
            [e.title, e.topic, e.reference, e.body, who(e.assignee)].join(" "),
          ),
          ...links.map((a) =>
            [a.name, a.area, a.details.url, a.details.provider].join(" "),
          ),
          ...legacy.map((x) => x.title),
        ),
    )
    .sort(
      (a, b) => Number(pins.includes(b.p.id)) - Number(pins.includes(a.p.id)),
    );
  const current = cards.find((c) => c.p.id === pid);
  function choose(name: string) {
    show(name);
    status("");
    selectType("");
    find("");
    more(36);
  }
  function clear() {
    choose(types[0]);
    filter("");
    selectOwner("");
    starred(false);
    flag("");
  }
  const toolbar = (
    <label className="pc-find">
      <Search size={17} />
      <input
        aria-label="Search portfolio board"
        type="search"
        value={query}
        placeholder={
          pid ? "Search project records" : "Search projects, tasks or assets"
        }
        onChange={(e) => find(e.target.value)}
      />
    </label>
  );
  const jump = (id: string) => go("Portfolio board", id);
  if (pid && !current)
    return <p role="alert">Project unavailable or archived.</p>;
  if (!current && lanes)
    return (
      <section className="pc-board">
        <div className="line">
          <h2>Work board</h2>
          <button onClick={() => switchBoard(false)}>Project cards</button>
        </div>
        <WorkLanes d={d} ids={allowed} open={open} />
      </section>
    );
  if (!current)
    return (
      <section className="pc-board">
        <div className="file-summary">
          {[
            {
              label: "Projects",
              count: cards.length,
              Icon: FolderKanban,
              value: "",
            },
            {
              label: "Tasks underway",
              count: cards.reduce(
                (a, c) => a + c.tasks.filter((s) => s === "In progress").length,
                0,
              ),
              Icon: ListChecks,
              value: "In progress",
            },
            {
              label: "Open blockers",
              count: cards.reduce((a, c) => a + c.blocks, 0),
              Icon: TriangleAlert,
              value: "Blocked",
            },
            {
              label: "Pending checks",
              count: cards.reduce((a, c) => a + c.checks, 0),
              Icon: ShieldCheck,
              value: "Pending checks",
            },
          ].map(({ label, count, Icon, value }) => (
            <button
              key={label}
              onClick={() => {
                clear();
                flag(value);
              }}
              aria-pressed={attention === value}
            >
              <Icon size={18} />
              <span>{label}</span>
              <strong>{count}</strong>
            </button>
          ))}
        </div>
        <div className="pc-controls">
          {toolbar}
          {d.admin && (
            <>
              <select
                aria-label="Project stage"
                value={stage}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">All stages</option>
                {[...new Set(details.map((v) => v.stage))].sort().map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <select
                aria-label="Project owner"
                value={owner}
                onChange={(e) => selectOwner(e.target.value)}
              >
                <option value="">All owners</option>
                {[...new Set(details.map((v) => v.owner || "Unassigned"))]
                  .sort()
                  .map((k) => (
                    <option key={k}>{k}</option>
                  ))}
              </select>
            </>
          )}
          <select
            aria-label="Attention"
            value={attention}
            onChange={(e) => flag(e.target.value)}
          >
            <option value="">All projects</option>
            {["Blocked", "In progress", "Pending checks", "Similar names"].map(
              (s) => (
                <option key={s}>{s}</option>
              ),
            )}
          </select>
        </div>
        <div className="line">
          <h2>{eligible.length} projects</h2>
          <button onClick={() => switchBoard(true)}>Work board</button>
          {d.admin && d.mfa && register?.admin && (
            <button disabled={!eligible.length} onClick={download}>
              Export filtered summary
            </button>
          )}
          <div className="pc-controls">
            <button aria-pressed={pinned} onClick={() => starred(!pinned)}>
              <Star size={16} />
              Starred
            </button>
            <button onClick={() => layout(!list)}>
              {list ? <LayoutGrid size={16} /> : <Rows3 size={16} />}
              {list ? "Grid" : "List"}
            </button>
            <button onClick={clear}>Reset</button>
          </div>
        </div>
        {d.admin && d.mfa && register?.admin && (
          <SiteReview
            d={d}
            assets={assets}
            targets={active}
            open={open}
            review={review}
          />
        )}
        {asset && register?.admin && d.admin && d.mfa && (
          <div className="pc-review" key={asset.project + asset.name}>
            <button autoFocus onClick={() => review(undefined)}>
              Close asset review
            </button>
            <RegisterView
              key={asset.project + asset.name}
              initial={asset}
              d={d}
              data={register}
              pid={asset.project || ""}
              user={user}
              refresh={async () => {
                await reload();
                review(undefined);
              }}
              day={day}
            />
          </div>
        )}
        {!eligible.length && (
          <p>No matches. Check filters or project access.</p>
        )}
        <div className={list ? "pc-list" : "pc-grid"}>
          {eligible
            .slice(0, limit)
            .map(({ p, links, meta, done, tasks, checks, blocks, key }) => (
              <article key={p.id} className="pc-card">
                <div className="line">
                  <small>
                    {p.territory} · {p.code}
                  </small>
                  <button
                    aria-label={"Star " + p.name}
                    aria-pressed={pins.includes(p.id)}
                    onClick={() => star(p.id)}
                  >
                    <Star
                      size={17}
                      fill={pins.includes(p.id) ? "currentColor" : "none"}
                    />
                  </button>
                </div>
                <button className="pc-title" onClick={() => jump(p.id)}>
                  {p.name}
                </button>
                {meta && (
                  <p>
                    {meta.stage} · {meta.owner || "Unassigned"}
                  </p>
                )}
                {counts.get(key)! > 1 && (
                  <small>Similar name · compare codes</small>
                )}
                <div>
                  <p>
                    {tasks.length
                      ? done + " of " + tasks.length + " tasks done"
                      : "No visible tasks"}
                  </p>
                  {tasks.length > 0 && (
                    <progress
                      aria-label={p.name + " completed tasks"}
                      max={tasks.length}
                      value={done}
                    />
                  )}
                </div>
                <div className="line">
                  <span className={blocks ? "pc-warn" : ""}>
                    {blocks} blocked
                  </span>
                  <span>{checks} checks</span>
                  <button onClick={() => go("Assets", p.id)}>
                    <Link2 size={15} />
                    {register ? links.length + " assets" : "Assets"}
                  </button>
                </div>
              </article>
            ))}
        </div>
        {eligible.length > limit && (
          <button onClick={() => more(limit + 36)}>Show more projects</button>
        )}
      </section>
    );
  const { p, meta, entries, links, legacy, tasks, done, blocks, checks } =
    current;
  const choices = kinds.filter((t) => p.rights[formats[t][0]] >= 3);
  const rows = entries.filter(
    (e) =>
      (section === "All records" ||
        section === classify(e) ||
        (section === "Blocker" && blocked(e)) ||
        (section === "Engineering" && engineering.includes(classify(e)))) &&
      (!state || e.status === state) &&
      (!type || type === classify(e)) &&
      match(e.title, e.topic, e.reference, e.body, who(e.assignee)),
  );
  const linked = links.filter(
    (a) =>
      (!type || a.area === type) &&
      match(a.name, a.area, a.details.provider, a.details.url),
  );
  const original = legacy.filter(
    (r) =>
      match(r.title, r.state, r.kind, r.detail) && (!type || r.kind === type),
  );
  const visibleOriginal = original.filter(
    (r) =>
      section === "Original registers" ||
      (section === "All records" && (!state || statusMap[r.state] === state)) ||
      (r.kind === "Task" &&
        (section === "Task" ||
          (section === "Blocker" && r.state === "blocked")) &&
        (!state || statusMap[r.state] === state)),
  );
  return (
    <section className="pc-board">
      <div className="line">
        <button onClick={() => jump("")}>Portfolio board</button>
        <button onClick={() => go("Assets", pid)}>Manage assets</button>
        {d.admin && (
          <>
            <button onClick={() => go("History", pid)}>Audit history</button>
            <button onClick={() => go("Access", "")}>Access</button>
          </>
        )}
      </div>
      <article>
        {meta && (
          <>
            <h2>
              {meta.stage} · {meta.owner || "Unassigned"}
            </h2>
            <p>{meta.short_description || "No project brief recorded."}</p>
          </>
        )}
        <div className="line">
          <strong>
            {done} of {tasks.length} visible tasks done
          </strong>
          <button onClick={() => choose("Blocker")}>
            {blocks} open blockers
          </button>
          <button onClick={() => choose("Checkpoint")}>
            {checks} pending checks
          </button>
        </div>
        {tasks.length > 0 && (
          <progress
            aria-label="Tasks complete"
            value={done}
            max={tasks.length}
          />
        )}
      </article>
      {register?.admin && d.admin && d.mfa && (
        <BoardAccess d={d} register={register} pid={pid} go={go} />
      )}
      {choices.length > 0 && (
        <div className="pc-controls">
          {choices.map((t) => (
            <button key={t} onClick={() => open(draft(p, t, user))}>
              + {t}
            </button>
          ))}
        </div>
      )}
      <div className="pc-controls">
        {types
          .filter((t) => t !== "Original registers" || d.admin)
          .map((t) => (
            <button
              key={t}
              aria-pressed={section === t}
              onClick={() => choose(t)}
            >
              {t}
            </button>
          ))}
      </div>
      <div className="pc-controls">
        {toolbar}
        {section !== "Assets" && section !== "Original registers" && (
          <select
            value={state}
            aria-label="Work state"
            onChange={(e) => status(e.target.value)}
          >
            <option value="">All states</option>
            {stages.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        )}
        {["Engineering", "Assets", "Original registers"].includes(section) && (
          <select
            value={type}
            onChange={(e) => selectType(e.target.value)}
            aria-label="Record category"
          >
            <option value="">All categories</option>
            {[
              ...new Set(
                section === "Engineering"
                  ? engineering
                  : section === "Assets"
                    ? links.map((a) => a.area)
                    : legacy.map((r) => r.kind),
              ),
            ]
              .sort()
              .map((t) => (
                <option key={t}>{t}</option>
              ))}
          </select>
        )}
        <button onClick={clear}>Reset</button>
      </div>
      {rows.map((e) => (
        <article key={e.id}>
          <small>
            {classify(e)} · {e.status} · {who(e.assignee)}{" "}
            {e.due && " · Due " + e.due}
          </small>
          <strong>{e.title}</strong>
          <p>
            {(e.kind === "Task" ? readPlan(e.body).text : e.body).replace(
              /\n?\[Linked asset\] [a-f0-9-]{36}$/i,
              "",
            )}
          </p>
          {links
            .filter(
              (a) =>
                a.id &&
                readPlan(e.body).text.endsWith("[Linked asset] " + a.id),
            )
            .map((a) => (
              <button
                key={a.id}
                onClick={() => {
                  choose("Assets");
                  find(a.name);
                }}
              >
                <Link2 size={16} />
                {a.name}
              </button>
            ))}
          {safeLink(e.reference) ? (
            <a href={e.reference} target="_blank" rel="noopener noreferrer">
              Open evidence
            </a>
          ) : (
            e.reference && <p>{referenceText(e.reference)}</p>
          )}
          <div className="line">
            <small>
              {e.changed && new Date(e.changed).toLocaleString("en-GB")}{" "}
              {e.actor && " · " + who(e.actor)}
            </small>
            <button onClick={() => open(e)}>Open entry</button>
          </div>
        </article>
      ))}
      {["All records", "Assets"].includes(section) &&
        !state &&
        linked.map((a) => (
          <article key={a.id}>
            <small>
              {a.area} · {a.state} · {a.details.verified || "Check pending"}
            </small>
            <strong>{a.name}</strong>
            <p>
              {a.details.provider} {a.details.responsible}
            </p>
            {safeLink(a.details.url || "") && (
              <a href={a.details.url} target="_blank" rel="noopener noreferrer">
                Open asset
              </a>
            )}
            <button onClick={() => go("Assets", pid)}>Asset register</button>
          </article>
        ))}
      {visibleOriginal.map((r) => (
        <article key={r.kind + r.id}>
          <small>
            Original register · {r.kind} · {r.state}{" "}
            {r.due && " · Due " + r.due}
          </small>
          <strong>{r.title}</strong>
          <Link to={"/projects/" + pid}>Open original record</Link>
        </article>
      ))}
      {!rows.length &&
        !visibleOriginal.length &&
        !(
          !state &&
          ["All records", "Assets"].includes(section) &&
          linked.length
        ) && <p>No visible records match this view.</p>}
    </section>
  );
}
