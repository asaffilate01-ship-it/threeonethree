import { assetMatch } from "./boardModel";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Desk, rpc } from "./model";
import {
  Asset,
  Register,
  AccessRule,
  categories,
  labels,
  dates,
  choices,
  gaps,
  cost,
  reminder,
} from "./assetModel";
const call = (op: string, item: unknown = {}) =>
  rpc("compass_assets", { op, item });
const options = (list: string[]) =>
  list.map((k) => <option key={k}>{k}</option>);
type Props = { d: Desk; pid: string; day: string; user: string };
type Log = {
  seq: number;
  action: string;
  actor: string;
  happened: string;
  current_row: unknown;
  previous: unknown;
};
export function Assets(props: Props) {
  const { data, error, refetch } = useQuery({
    queryKey: ["assets", props.user, props.d.mfa],
    queryFn: async () => (await call("list")) as Register,
    gcTime: 0,
    retry: false,
    refetchInterval: 60000,
  });
  if (error)
    return (
      <p role="alert">
        Register unavailable. <button onClick={() => refetch()}>Retry</button>
      </p>
    );
  if (!data) return <p role="status">Opening assets…</p>;
  return (
    <RegisterView
      {...props}
      data={data}
      refresh={async () => {
        await refetch();
      }}
    />
  );
}
export function RegisterView({
  initial,
  data,
  d,
  pid,
  day,
  refresh,
}: Props & { initial?: Asset; data: Register; refresh: () => Promise<void> }) {
  const [project, setProject] = useState(pid),
    [area, setArea] = useState(""),
    [term, search] = useState(""),
    [filter, select] = useState("Current"),
    [account, link] = useState(""),
    [edit, open] = useState<Asset | null>(initial || null),
    [busy, setBusy] = useState(false),
    [notice, say] = useState(""),
    [limit, more] = useState(30),
    [history, show] = useState<Log[]>([]),
    [panel, change] = useState("Register");
  const [rule, setRule] = useState<AccessRule>({
    project: pid || null,
    area: "Domain",
    person: "",
    mode: "read",
  });
  const { admin, projects, items } = data;
  const person = (id?: string | null) =>
    d.people.find((p) => p.id === id)?.email ||
    d.people.find((p) => p.id === id)?.name ||
    id ||
    "System";
  const projectName = (id: string | null) =>
    id
      ? projects.find((p) => p.id === id)?.name || "Unavailable"
      : "Shared account";
  const accounts = items.filter(
    (r) => r.area === "Account" && r.state !== "Archived",
  );
  const choicesFor = (id: string | null) =>
    Object.keys(projects.find((p) => p.id === id)?.rights || {}).filter((k) =>
      ["admin", "edit"].includes(right(id, k)),
    );
  function right(id: string | null, k: string) {
    return admin
      ? "admin"
      : projects.find((p) => p.id === id)?.rights[k] || "hidden";
  }
  const eligible = projects.filter((p) => choicesFor(p.id).length);
  const assignedRoles = new Set(
    projects.flatMap((p) => Object.values(p.rights)),
  );
  const linked = admin && accounts.find((a) => a.id === edit?.account_id);
  const scope = items.filter(
    (r) =>
      (!project || project === r.project) &&
      (!account || r.account_id === account) &&
      (!area || r.area === area) &&
      [
        r.name,
        projectName(r.project),
        r.area,
        r.details.provider,
        r.details.domain,
        r.details.responsible,
        r.details.login,
      ]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  );
  const active = scope.filter((r) => r.state !== "Archived");
  const sets: Record<string, Asset[]> = {
    Current: active,
    "My assets": active.filter((r) => r.mine),
    Renewals: active.filter((r) => reminder(r, day)),
    Review: active.filter((r) => r.state === "Review"),
    "Missing details": active.filter((r) => gaps(r).length),
  };
  if (admin) sets.Archived = scope.filter((r) => r.state === "Archived");
  const visible = sets[filter] || [];
  const selected = accounts.find((a) => a.id === account);
  const dashboard = admin
    ? "Portfolio administration"
    : assignedRoles.has("review")
      ? "Review desk"
      : assignedRoles.has("edit")
        ? "Asset editor"
        : assignedRoles.has("assigned")
          ? "Assigned work"
          : "Asset viewer";

  const setEdit = (row: Asset | null) => {
    open(row);
    show([]);
    say("");
  };
  const start = (shared = false) => {
    const p = shared ? null : project || eligible[0]?.id;
    const kinds = choicesFor(p);
    setEdit({
      project: p,
      area: shared ? "Account" : kinds.includes(area) ? area : kinds[0],
      name: "",
      details: {},
      state: "Draft",
      due: null,
    });
  };
  async function run(op: string, item: unknown, filename?: string) {
    if (busy) return;
    if (
      op === "save" &&
      edit &&
      ["Domain", "Repository"].includes(edit.area) &&
      assetMatch(items, edit).length &&
      (!edit.id ||
        edit.name !== current?.name ||
        edit.details.url !== current?.details.url)
    ) {
      say(
        "A matching asset is already visible. Review it before adding another.",
      );
      return;
    }
    say("");
    setBusy(true);
    try {
      const res = await call(op, item);
      if (op === "history") {
        show((old) => [...old, ...(res as Log[])]);
        if (!(res as Log[]).length) say("No more changes.");
        return;
      }
      if (op === "download") {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([
            Uint8Array.from(atob(String(res)), (c) => c.charCodeAt(0)),
          ]),
        );
        a.download = filename || "attachment";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10000);
        return;
      }
      await refresh();
      if (op === "save" && edit) {
        search(edit.name.trim());
        link("");
        setArea(edit.area);
        setProject(edit.project || "");
        select("Current");
      }
      open(null);
      show([]);
      say(op === "grant" ? "Access updated." : "Register updated.");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      say(
        msg.includes("duplicate key")
          ? "An active record with that name already exists."
          : /^(Refresh before|Select active|Check |Invalid |Read only|Review required|Use a clean|Remove sensitive|Choose restricted|Administrator MFA)/.test(
                msg,
              )
            ? msg
            : "Could not complete this action. Check your access and refresh.",
      );
    } finally {
      setBusy(false);
    }
  }
  const mode = edit ? right(edit.project, edit.area) : "";
  const current = edit?.id ? items.find((r) => r.id === edit.id) : null;
  const editable =
    admin || (["assigned", "edit"].includes(mode) && edit?.state === "Draft");
  const canCreate = eligible.some((x) => !project || x.id === project);
  const logs = (
    <>
      {history.map((h) => (
        <details key={h.seq}>
          <summary>
            {h.action} · {person(h.actor)} ·{" "}
            {new Date(h.happened).toLocaleString("en-GB")}
          </summary>
          <pre className="whitespace-pre-wrap break-all text-xs">
            {JSON.stringify(
              { before: h.previous, after: h.current_row },
              null,
              2,
            )}
          </pre>
        </details>
      ))}
    </>
  );
  const projectOptions = projects.map((p) => (
    <option key={p.id} value={p.id}>
      {p.name} · {p.code}
    </option>
  ));
  const update = (k: string, v: string) =>
    edit && open({ ...edit, details: { ...edit.details, [k]: v } });
  const fields = (keys: string[]) =>
    edit && (
      <div className="pair">
        {keys.map((k) => {
          const value = edit.details[k] || "",
            list =
              k === "kind" && edit.area === "Email"
                ? ["Mailbox", "Alias", "Group", "Shared mailbox"]
                : choices[k];
          return (
            <label key={k}>
              {k === "provider" && edit.area === "Domain"
                ? "Registrar"
                : labels[k] || k[0].toUpperCase() + k.slice(1)}
              {list ? (
                <select
                  value={value}
                  onChange={(e) => update(k, e.target.value)}
                >
                  <option value="">Unknown</option>
                  {options(list)}
                </select>
              ) : k === "notes" ? (
                <textarea
                  maxLength={1500}
                  value={value}
                  onChange={(e) => update(k, e.target.value)}
                />
              ) : (
                <input
                  type={
                    dates.includes(k)
                      ? "date"
                      : k === "login"
                        ? "email"
                        : k === "price"
                          ? "number"
                          : [
                                "url",
                                "repository",
                                "portal",
                                "evidence",
                              ].includes(k)
                            ? "url"
                            : "text"
                  }
                  min={k === "price" ? 0 : undefined}
                  step={k === "price" ? ".01" : undefined}
                  maxLength={k === "payment" ? 4 : 1500}
                  value={value}
                  onChange={(e) => update(k, e.target.value)}
                />
              )}
            </label>
          );
        })}
      </div>
    );
  return (
    <section className="grid min-w-0 gap-4" aria-busy={busy}>
      <div className="line">
        <h2>Assets &amp; Accounts</h2>
        <button
          disabled={busy}
          onClick={() => {
            setEdit(null);
            refresh();
          }}
        >
          Refresh assets
        </button>
      </div>
      {!edit && (
        <div className="rounded-xl border bg-muted/30 p-4">
          <strong>{dashboard}</strong>
          <p>
            {projects.length} accessible projects · {active.length} active
            records in view
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {["My assets", "Renewals", "Review"].map((k) => (
              <button
                key={k}
                aria-pressed={!edit && panel === "Register" && filter === k}
                onClick={() => {
                  setEdit(null);
                  change("Register");
                  select(k);
                }}
              >
                {k} ({sets[k].length})
              </button>
            ))}
          </div>
        </div>
      )}
      {d.admin && !admin && (
        <p>
          Verify MFA under <Link to="/files?view=Access">Access</Link> to edit
          assets, view accounts and manage permissions.
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl border p-3">
          {notice}
        </p>
      )}
      {edit ? (
        edit.id && (!current || current.revision !== edit.revision) ? (
          <p>
            Record changed or access removed.{" "}
            <button onClick={() => setEdit(null)}>Back to register</button>
          </p>
        ) : (
          <article>
            <div className="line">
              <button onClick={() => setEdit(null)}>← Register</button>
              <strong>
                {edit.id ? edit.area : "New " + edit.area} · {edit.state}
              </strong>
            </div>
            <form
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                const state =
                  (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                    "value",
                  ) || "Draft";
                run("save", { ...edit, state });
              }}
            >
              <fieldset
                disabled={!editable || busy}
                className="grid min-w-0 gap-3"
              >
                {edit.area !== "Account" &&
                  (!edit.id && !initial ? (
                    <div className="pair">
                      <label>
                        Project
                        <select
                          required
                          value={edit.project || ""}
                          onChange={(e) =>
                            open({
                              ...edit,
                              project: e.target.value,
                              area: choicesFor(e.target.value)[0],
                              details: {},
                            })
                          }
                        >
                          {eligible.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} · {p.code}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Category
                        <select
                          value={edit.area}
                          onChange={(e) =>
                            open({ ...edit, area: e.target.value, details: {} })
                          }
                        >
                          {options(choicesFor(edit.project))}
                        </select>
                      </label>
                    </div>
                  ) : (
                    <strong>{projectName(edit.project)}</strong>
                  ))}
                <p>
                  Use business details only. Keep passwords, keys, payment
                  numbers and recovery codes out of forms and files.
                </p>
                <label>
                  {edit.area === "Email"
                    ? "Email address"
                    : edit.area === "Domain"
                      ? "Domain without https://"
                      : edit.area === "Account"
                        ? "Account name"
                        : "Asset name"}
                  <input
                    autoFocus
                    required
                    maxLength={200}
                    type={edit.area === "Email" ? "email" : "text"}
                    value={edit.name}
                    onChange={(e) => open({ ...edit, name: e.target.value })}
                  />
                </label>
                {admin && edit.area !== "Account" && (
                  <div className="pair">
                    <label>
                      Shared account
                      <select
                        value={edit.account_id || ""}
                        onChange={(e) =>
                          open({ ...edit, account_id: e.target.value || null })
                        }
                      >
                        <option value="">Unlinked</option>
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} · {a.details.provider}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Assigned to
                      <select
                        value={edit.assignee || ""}
                        onChange={(e) =>
                          open({ ...edit, assignee: e.target.value || null })
                        }
                      >
                        <option value="">Unassigned</option>
                        {d.people.map((p) => (
                          <option key={p.id} value={p.id}>
                            {person(p.id)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
                {linked && (
                  <p>
                    Account · {linked.details.provider} ·{" "}
                    {linked.details.holder} · {linked.details.login}
                  </p>
                )}
                {fields(categories[edit.area])}
                <h3>Renewals and ownership</h3>
                <label>
                  Renewal or review date
                  <input
                    type="date"
                    value={edit.due || ""}
                    onChange={(e) =>
                      open({ ...edit, due: e.target.value || null })
                    }
                  />
                </label>
                {fields([
                  "responsible",
                  "status",
                  "price",
                  "billing",
                  "verified",
                  "evidence",
                  "notes",
                ])}
                {edit.details.source && <p>Origin · {edit.details.source}</p>}
              </fieldset>
              {editable && (
                <div className="line">
                  <button disabled={busy} value="Draft">
                    Save draft
                  </button>
                  <button className="primary" disabled={busy} value="Review">
                    Submit for review
                  </button>
                </div>
              )}
            </form>
            {edit.area === "Account" && edit.id && (
              <button
                onClick={() => {
                  setEdit(null);
                  link(edit.id!);
                  setArea("");
                  setProject("");
                  search("");
                  select("Current");
                }}
              >
                View linked assets (
                {
                  items.filter(
                    (x) => x.account_id === edit.id && x.state !== "Archived",
                  ).length
                }
                )
              </button>
            )}
            {edit.id && (
              <>
                <h3>Invoices and evidence</h3>
                {edit.files?.map((f) => (
                  <button
                    key={f.id}
                    onClick={() =>
                      run("download", { id: edit.id, file: f.id }, f.filename)
                    }
                  >
                    Download {f.filename}
                  </button>
                ))}
                {editable && edit.state === "Draft" ? (
                  <label>
                    Attach PDF, PNG or JPG up to 2 MB
                    <input
                      type="file"
                      disabled={busy}
                      accept=".pdf,.png,.jpg"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        if (f.size > 2097152 || !f.size)
                          return say("Check file size.");
                        if (JSON.stringify(current) !== JSON.stringify(edit))
                          return say("Save your draft before attaching files.");
                        const reader = new FileReader();
                        reader.onload = () =>
                          run("upload", {
                            id: edit.id,
                            revision: edit.revision,
                            filename: f.name.replace(/[^A-Za-z0-9._ -]/g, "_"),
                            data: String(reader.result).split(",")[1],
                          });
                        reader.readAsDataURL(f);
                      }}
                    />
                  </label>
                ) : (
                  <p>Attachments can be added to saved drafts.</p>
                )}
                <div className="line">
                  {edit.state === "Review" && (admin || mode === "review") && (
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => run("approve", edit)}
                    >
                      Approve saved version
                    </button>
                  )}
                  {admin && edit.state !== "Archived" && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        confirm(
                          "Archive this record? You can restore it as a draft.",
                        ) && run("archive", edit)
                      }
                    >
                      Archive
                    </button>
                  )}
                  {admin && (
                    <button
                      disabled={busy}
                      onClick={() =>
                        run("history", {
                          id: edit.id,
                          before: history.at(-1)?.seq,
                        })
                      }
                    >
                      {history.length ? "Older changes" : "Change history"}
                    </button>
                  )}
                </div>
                {logs}
              </>
            )}
          </article>
        )
      ) : (
        <>
          {admin && (
            <div className="line">
              {["Register", "Permissions"].map((t) => (
                <button
                  key={t}
                  aria-pressed={panel === t}
                  onClick={() => {
                    change(t);
                    show([]);
                    say("");
                  }}
                >
                  {t}
                </button>
              ))}
              <Link to="/users">Manage users</Link>
            </div>
          )}
          {admin && panel === "Permissions" ? (
            <article>
              <h3>Asset permissions</h3>
              <p>
                Invite a files-only employee or restrict a dedicated profile
                under <Link to="/files?view=Access">Access</Link>. Account
                logins, billing card suffixes and access history stay with MFA
                administrators. Other settings here apply only to asset records,
                including their files.
              </p>
              <p>
                Project rules override portfolio defaults. Within a scope,
                category rules override all categories. Removing a rule restores
                any broader access. Choose hidden to block it.
              </p>
              <form
                className="grid gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (
                    confirm(
                      "Apply " +
                        rule.mode +
                        " access to " +
                        rule.area +
                        " for " +
                        person(rule.person) +
                        " in " +
                        (rule.project
                          ? projectName(rule.project)
                          : "all projects") +
                        "?",
                    )
                  )
                    run("grant", rule);
                }}
              >
                <label>
                  Restricted staff
                  <select
                    required
                    value={rule.person}
                    onChange={(e) =>
                      setRule({ ...rule, person: e.target.value })
                    }
                  >
                    <option value="">Select person</option>
                    {data.staff.map((id) => (
                      <option value={id} key={id}>
                        {person(id)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Scope
                  <select
                    value={rule.project || ""}
                    onChange={(e) =>
                      setRule({ ...rule, project: e.target.value || null })
                    }
                  >
                    <option value="">All active and future projects</option>
                    {projectOptions}
                  </select>
                </label>
                <label>
                  Category
                  <select
                    value={rule.area}
                    onChange={(e) => setRule({ ...rule, area: e.target.value })}
                  >
                    <option value="*">All categories</option>
                    {options(Object.keys(categories).slice(1))}
                  </select>
                </label>
                <label>
                  Permission
                  <select
                    value={rule.mode}
                    onChange={(e) => setRule({ ...rule, mode: e.target.value })}
                  >
                    {options([
                      "hidden",
                      "read",
                      "assigned",
                      "edit",
                      "review",
                      "remove",
                    ])}
                  </select>
                </label>
                <p>
                  Assigned staff work on their drafts. Editors can create and
                  update drafts. Reviewers can approve submissions. Admins can
                  reopen records.
                </p>
                <button className="primary" disabled={busy}>
                  Apply permission
                </button>
              </form>
              {data.grants.map((g) => (
                <button key={JSON.stringify(g)} onClick={() => setRule(g)}>
                  {person(g.person)} ·{" "}
                  {g.project ? projectName(g.project) : "All projects"} ·{" "}
                  {g.area} · {g.mode}
                </button>
              ))}
              <button
                onClick={() => run("history", { before: history.at(-1)?.seq })}
              >
                Permission history
              </button>
              {logs}
            </article>
          ) : (
            <>
              <div className="line">
                {canCreate && (
                  <button className="primary" onClick={() => start()}>
                    + Add asset
                  </button>
                )}
                {admin && (
                  <button onClick={() => start(true)}>+ Shared account</button>
                )}
                <strong>
                  Annualised £
                  {active.reduce((s, r) => s + cost(r), 0).toFixed(2)}
                </strong>
              </div>
              <p>
                Enter each recurring charge once, on the account or asset.
                Totals include visible drafts with monthly or annual costs.
              </p>
              {selected && (
                <p>
                  Linked to {selected.name} · {selected.details.holder} ·{" "}
                  {selected.details.login}
                </p>
              )}
              <details
                open={!!(project || term || area || account) || undefined}
                className="rounded-xl border p-3"
              >
                <summary>
                  Search and filter ·{" "}
                  {project ? projectName(project) : "All projects"}
                </summary>
                <div className="pair mt-3">
                  <label>
                    Search
                    <input
                      type="search"
                      value={term}
                      placeholder="Name, provider, owner…"
                      onChange={(e) => search(e.target.value)}
                    />
                  </label>
                  <label>
                    Project
                    <select
                      value={project}
                      onChange={(e) => setProject(e.target.value)}
                    >
                      <option value="">All accessible projects</option>
                      {projectOptions}
                    </select>
                  </label>
                  <label>
                    Category
                    <select
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                    >
                      <option value="">All categories</option>
                      {options(
                        Object.keys(categories).filter(
                          (k) => admin || projects.some((p) => p.rights[k]),
                        ),
                      )}
                    </select>
                  </label>
                  {admin && (
                    <label>
                      Account
                      <select
                        value={account}
                        onChange={(e) => link(e.target.value)}
                      >
                        <option value="">Any account</option>
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                <button
                  className="mt-2"
                  onClick={() => {
                    link("");
                    setProject("");
                    setArea("");
                    search("");
                    select("Current");
                  }}
                >
                  Clear filters
                </button>
              </details>
              <div className="flex flex-wrap gap-2">
                {Object.entries(sets)
                  .filter(
                    ([k]) => !["My assets", "Renewals", "Review"].includes(k),
                  )
                  .map(([k, v]) => (
                    <button
                      key={k}
                      aria-pressed={filter === k}
                      onClick={() => {
                        select(k);
                        more(30);
                      }}
                    >
                      {k} · {v.length}
                    </button>
                  ))}
              </div>
              <p>
                In-app renewal alerts · 90, 60, 30, 14, 7 and 1 day, then due
                and overdue. Check the earliest SSL or renewal date.
              </p>
              {!visible.length && (
                <p>No matching assets in your access scope.</p>
              )}
              <div className="tiles">
                {visible.slice(0, limit).map((r) => (
                  <button
                    className="tile"
                    key={r.id}
                    onClick={() => setEdit(r)}
                  >
                    <small>
                      {r.area} · {r.state}
                      {r.mine ? " · Assigned to me" : ""}
                    </small>
                    <strong className="break-all">{r.name}</strong>
                    <span>
                      {projectName(r.project)} ·{" "}
                      {r.details.provider || "Provider unknown"}
                    </span>
                    {r.details.responsible && (
                      <span>{r.details.responsible}</span>
                    )}
                    {r.due && <span>Renewal / review · {r.due}</span>}
                    {r.details.ssl && <span>SSL · {r.details.ssl}</span>}
                    {reminder(r, day) && (
                      <strong className="text-primary">
                        {reminder(r, day)}
                      </strong>
                    )}
                    {gaps(r).length > 0 && (
                      <small>Missing · {gaps(r).join(", ")}</small>
                    )}
                  </button>
                ))}
              </div>
              {visible.length > limit && (
                <button onClick={() => more(limit + 30)}>Show more</button>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
