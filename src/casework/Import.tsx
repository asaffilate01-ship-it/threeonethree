import { useState } from "react";
import { z } from "zod";
import { Desk, rpc } from "./model";
const schema = z
  .object({
    format: z.literal("compass-1"),
    source: z.string().regex(/^[A-Z0-9]{2,32}$/),
    product: z.string().min(1),
    territory: z.string(),
    identity: z.literal("Source identity verified"),
    tasks: z
      .array(
        z
          .object({
            id: z.string(),
            title: z.string().min(1).max(200),
            brief: z.string().min(1).max(18000),
            priority: z.enum(["P0", "P1", "P2"]),
            requires: z.array(z.string()),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict()
  .refine((p) => {
    const seen = new Set<string>();
    for (const t of p.tasks) {
      if (
        !t.id.startsWith(p.source + "-") ||
        seen.has(t.id) ||
        t.requires.some((x) => !seen.has(x)) ||
        new Set(t.requires).size !== t.requires.length
      )
        return false;
      seen.add(t.id);
    }
    return true;
  });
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
  const [plan, set] = useState<z.infer<typeof schema>>(),
    [id, choose] = useState(""),
    [ref, record] = useState(""),
    [result, preview] = useState<Result>(),
    [busy, wait] = useState(false),
    [note, say] = useState("");
  const options = d.projects.filter((x) => !d.archived?.includes(x.id));
  const p = options.find((x) => x.id === id);
  if (!d.admin || !d.mfa)
    return <p>Verify administrator MFA in Access to review imports.</p>;
  function reset() {
    preview(undefined);
    record("");
    say("");
  }
  async function run(operation: string) {
    if (!plan || !p || busy) return;
    if (
      operation !== "preview" &&
      (!result ||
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
      if (operation === "preview") preview(data);
      else {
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
        Requires the portfolio import migration. Review one project at a time. Preview checks for conflicts without
        writing. New tasks start unassigned. This never grants access or
        connects providers.
      </p>
      <label>
        Choose a private project plan (.json)
        <input
          disabled={busy}
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            reset();
            set(undefined);
            choose("");
            if (!file) return;
            wait(true);
            try {
              if (file.size > 1000000) throw Error();
              set(schema.parse(JSON.parse(await file.text())));
            } catch {
              say("Plan held. Check identity, dependencies and format.");
            } finally {
              wait(false);
            }
          }}
        />
      </label>
      {plan && (
        <>
          <article>
            <h2>
              {plan.product} · {plan.source}
            </h2>
            <p>
              {plan.territory} · {plan.tasks.length} proposed tasks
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
              {options.map((x) => (
                <option value={x.id} key={x.id}>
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
              {result && (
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
                    Owner approval reference for this action
                    <input
                      disabled={busy}
                      maxLength={160}
                      value={ref}
                      onChange={(e) => record(e.target.value)}
                    />
                  </label>
                  <button
                    disabled={busy || ref.trim().length < 5}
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
