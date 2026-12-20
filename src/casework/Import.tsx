import { useState } from "react";
import { Desk, rpc } from "./model";
import { stage, candidates, type ReviewRow, type Plan } from "./portfolio";
type Result = {
  batch: string | null;
  existing: number;
  new_count: number;
  edges: number;
};
export function ImportPanel({
  d,
  refresh,
}: {
  d: Desk;
  refresh: () => Promise<unknown>;
}) {
  const [plan, set] = useState<Plan>(),
    [rows, queue] = useState<ReviewRow[]>([]),
    [term, search] = useState(""),
    [query, filter] = useState(""),
    [verified, verify] = useState(false),
    [stamp, stampPreview] = useState(""),
    [showHeld, hold] = useState(false),
    [id, choose] = useState(""),
    [ref, record] = useState(""),
    [result, preview] = useState<Result>(),
    [busy, wait] = useState(false),
    [note, say] = useState("");
  const options = d.projects.filter((x) => !d.archived?.includes(x.id));
  const p = options.find((x) => x.id === id);
  const fingerprint = JSON.stringify([
    plan?.source,
    p?.id,
    p?.code,
    p?.name,
    p?.territory,
  ]);
  const matches = plan ? candidates(plan, options) : [];
  const targets = options
    .filter((x) =>
      [x.code, x.name, x.territory, x.id]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(matches.includes(b)) - Number(matches.includes(a)) ||
        a.name.localeCompare(b.name),
    );
  const review = rows.filter((r) => !r.reason);
  const held = rows.filter((r) => r.reason);
  const count = (list: ReviewRow[]) =>
    list.reduce((n, r) => n + (r.plan?.tasks.length ?? 0), 0);
  const visible = (showHeld ? held : review).filter((r) =>
    [r.file, r.plan?.source, r.plan?.product]
      .join(" ")
      .toLowerCase()
      .includes(term.trim().toLowerCase()),
  );
  function select(next?: Plan) {
    reset();
    set(next);
    choose("");
    filter("");
  }
  if (!d.admin || !d.mfa)
    return <p>Verify administrator MFA in Access to review imports.</p>;
  function reset() {
    preview(undefined);
    verify(false);
    stampPreview("");
    record("");
    say("");
  }
  async function run(operation: string) {
    if (!plan || plan.identity !== "Source identity verified" || !p || busy)
      return;
    if (
      operation !== "preview" &&
      (!result ||
        stamp !== fingerprint ||
        !verified ||
        ref.trim().length < 5 ||
        !confirm(
          (operation === "apply" ? "Create" : "Remove untouched") +
            " " +
            plan.tasks.length +
            " tasks for " +
            p.name +
            " (" +
            p.code +
            ")?",
        ))
    )
      return;
    wait(true);
    say("");
    try {
      const data = (await rpc("compass_import", {
        target: p.id,
        expected_code: p.code,
        expected_name: p.name,
        expected_territory: p.territory,
        plan,
        operation,
        approval_ref: ref.trim(),
      })) as Result;
      if (operation === "preview") {
        preview(data);
        stampPreview(fingerprint);
        verify(false);
        record("");
      } else {
        reset();
        say(
          (operation === "rollback"
            ? "Removed untouched batch"
            : data.existing
              ? "Already imported"
              : "Imported") +
            " · " +
            data.batch,
        );
        await refresh();
      }
    } catch (err) {
      reset();
      say(
        err instanceof Error &&
          /^(Batch has activity|Existing work|Conflicting project|Target changed|Missing or unordered|Administrator MFA)/.test(
            err.message,
          )
          ? err.message
          : "Import unavailable. Check the migration, access and plan before retrying.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <section className="grid gap-4 min-w-0">
      <h2>Import project tasks</h2>
      <p>
        Select one or more private JSON plans. Files stay in this tab until you
        preview one plan on the server. Preview checks for conflicts without
        creating tasks. Each approved import starts unassigned.
      </p>
      <fieldset className="grid min-w-0 gap-3" disabled={busy}>
        <label>
          Choose private project plans (.json)
          <input
            type="file"
            multiple
            accept=".json"
            onChange={async (e) => {
              const files = Array.from(e.currentTarget.files ?? []);
              e.currentTarget.value = "";
              if (!files.length) return;
              select();
              queue([]);
              search("");
              hold(false);
              wait(true);
              try {
                const list = await stage(files);
                queue(list);
                if (list.every((r) => r.reason)) hold(true);
                if (list.length === 1 && !list[0].reason) set(list[0].plan);
              } catch {
                say("Select up to 500 plans and 25 MB at once.");
              } finally {
                wait(false);
              }
            }}
          />
        </label>
        {!!rows.length && (
          <>
            <div className="pair">
              <button
                aria-pressed={!showHeld}
                onClick={() => {
                  hold(false);
                  select();
                  search("");
                }}
              >
                Review · {review.length} plans · {count(review)} tasks
              </button>
              <button
                aria-pressed={showHeld}
                onClick={() => {
                  hold(true);
                  select();
                  search("");
                }}
              >
                Held · {held.length} files · {count(held)} known tasks
              </button>
            </div>
            <label>
              Find a plan
              <input
                type="search"
                value={term}
                placeholder="Product or source code"
                onChange={(e) => {
                  search(e.target.value);
                  select();
                }}
              />
            </label>
            {showHeld ? (
              <div className="max-h-56 overflow-auto">
                {visible.map((r, i) => (
                  <p key={i}>
                    {r.file} · {r.reason}
                  </p>
                ))}
              </div>
            ) : (
              <label>
                Source plan
                <select
                  value={plan?.source ?? ""}
                  onChange={(e) =>
                    select(
                      review.find((r) => r.plan?.source === e.target.value)
                        ?.plan,
                    )
                  }
                >
                  <option value="">Choose one of {visible.length} plans</option>
                  {visible.map(
                    ({ plan: t }) =>
                      t && (
                        <option key={t.source} value={t.source}>
                          {t.product} · {t.source} · {t.tasks.length} tasks
                        </option>
                      ),
                  )}
                </select>
              </label>
            )}
            {!visible.length && <p>No matching files in this group.</p>}
            <button
              onClick={() => {
                select();
                queue([]);
              }}
            >
              Clear private files
            </button>
          </>
        )}
      </fieldset>
      {plan && (
        <>
          <article>
            <h2>
              {plan.product} · {plan.source}
            </h2>
            <p>
              {plan.territory} · {plan.tasks.length} proposed tasks
            </p>
            <p>
              {["P0", "P1", "P2"]
                .map(
                  (priority) =>
                    priority +
                    " · " +
                    plan.tasks.filter((t) => t.priority === priority).length,
                )
                .join(" / ")}{" "}
              · {plan.tasks.reduce((n, t) => n + t.requires.length, 0)}{" "}
              dependencies
            </p>
            {plan.tasks.map((t) => (
              <details key={t.id}>
                <summary>
                  {t.priority} · {t.id} · {t.title}
                </summary>
                <p className="whitespace-pre-wrap">{t.brief}</p>
                <p>Requires {t.requires.join(", ") || "no prior tasks"}</p>
              </details>
            ))}
          </article>
          <p>
            {matches.length} possible matches by name or code. Confirm ownership
            separately. No target is selected automatically.
          </p>
          <label>
            Filter active projects
            <input
              type="search"
              disabled={busy}
              placeholder="Name, code, territory or UUID"
              value={query}
              onChange={(e) => {
                reset();
                choose("");
                filter(e.target.value);
              }}
            />
          </label>
          <label>
            Existing active project
            <select
              disabled={busy}
              value={id}
              onChange={(e) => {
                reset();
                choose(e.target.value);
              }}
            >
              <option value="">Select after checking ownership</option>
              {targets.map((x) => (
                <option value={x.id} key={x.id}>
                  {matches.includes(x) ? "Possible · " : ""}
                  {x.name} · {x.territory} · {x.code}
                </option>
              ))}
            </select>
          </label>
          {p && (
            <>
              <p>
                Target · {p.id} · Check aliases, legal owner, territory and
                existing tasks.
              </p>
              <button disabled={busy} onClick={() => run("preview")}>
                Preview changes
              </button>
              {result && stamp === fingerprint && (
                <article>
                  <h2>
                    {result.new_count} new · {result.existing} existing ·{" "}
                    {result.edges} dependencies
                  </h2>
                  <p>
                    {result.batch
                      ? "Rollback removes only an untouched batch. " +
                        result.batch
                      : "Confirm the exact project and task list with the owner before importing."}
                  </p>
                  <label>
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={verified}
                      onChange={(e) => verify(e.target.checked)}
                    />{" "}
                    I checked the owner, project UUID, territory and task list
                    for this action.
                  </label>
                  <label>
                    Owner approval reference for this action
                    <input
                      disabled={busy}
                      maxLength={160}
                      value={ref}
                      onChange={(e) => record(e.target.value)}
                    />
                  </label>
                  <button
                    disabled={busy || !verified || ref.trim().length < 5}
                    onClick={() => run(result.batch ? "rollback" : "apply")}
                  >
                    {result.batch
                      ? "Roll back untouched batch"
                      : "Import reviewed tasks"}
                  </button>
                </article>
              )}
            </>
          )}
        </>
      )}
      <p role="status">{busy ? "Checking…" : note}</p>
    </section>
  );
}
