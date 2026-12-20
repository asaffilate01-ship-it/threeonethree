import { useState } from "react";
import { Desk, rpc } from "./model";

export function Pilot({
  d,
  refresh,
}: {
  d: Desk;
  refresh: () => Promise<unknown>;
}) {
  const [who, person] = useState(""),
    [pid, project] = useState(""),
    [busy, wait] = useState(false),
    [note, say] = useState("");
  if (!d.admin || !d.mfa) return null;
  const active = d.projects.filter((p) => !d.archived?.includes(p.id));
  const target = active.find((p) => p.id === pid);
  const account = d.people.find((p) => p.id === who);
  const grants = d.grants.filter((g) => g.person === who);
  const assigned = d.entries.filter((e) => e.assignee === who);
  const problems = grants.length || assigned.length;
  async function prepare() {
    if (
      !account ||
      !target ||
      busy ||
      problems ||
      !window.confirm(
        "Restrict " +
          (account.email || account.name) +
          " (" +
          account.id +
          ") to Project Files permanently, then grant assigned Work only for " +
          target.name +
          " (" +
          target.code +
          ")? Removing the grant leaves the restriction in place.",
      )
    )
      return;
    wait(true);
    say("");
    let restricted = false;
    try {
      await rpc("compass_restrict", { person_id: account.id });
      restricted = true;
      await rpc("compass_grant", {
        person_id: account.id,
        project_id: target.id,
        area: "Work",
        mode: "assigned",
      });
      say(
        "Assigned Work grant saved. Assign only the identity check, then verify My work with the PA.",
      );
    } catch {
      say(
        restricted
          ? "Restriction saved. Grant unconfirmed. Check current grants before retrying."
          : "Restriction unconfirmed. Check the dedicated account, roles and MFA. No grant attempted.",
      );
    } finally {
      try {
        await refresh();
      } catch {
        say("Refresh failed. Reload current access before continuing.");
      } finally {
        wait(false);
      }
    }
  }
  return (
    <details>
      <summary>Restricted PA pilot</summary>
      <p>
        Use a dedicated employee account with no other roles, grants,
        memberships or assignments. The files-only restriction survives
        revocation and requires a reviewed database change to lift.
      </p>
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        <div className="pair">
          <label>
            Pilot account
            <select
              value={who}
              onChange={(e) => {
                person(e.target.value);
                say("");
              }}
            >
              <option value="">Choose a dedicated identity</option>
              {d.people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.email || p.id}
                </option>
              ))}
            </select>
          </label>
          <label>
            Pilot project
            <select
              value={pid}
              onChange={(e) => {
                project(e.target.value);
                say("");
              }}
            >
              <option value="">Choose one active project</option>
              {active.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.code} · {p.territory}
                </option>
              ))}
            </select>
          </label>
        </div>
        {account && (
          <article>
            <strong>{account.email || account.name}</strong>
            <p>Account · {account.id}</p>
            <p>
              {grants.length} grants · {assigned.length} assignments
            </p>
            {grants.map((g) => (
              <p key={g.id}>
                {g.project
                  ? d.projects.find((p) => p.id === g.project)?.code ||
                    g.project
                  : "All projects"}{" "}
                · {g.section} · {g.permission}
              </p>
            ))}
            {Boolean(problems) && (
              <p role="alert">
                Review existing access and assignments below before starting a
                new pilot.
              </p>
            )}
            {target && <p>Project · {target.id} · Work · Assigned only</p>}
          </article>
        )}
        <button
          className="primary"
          disabled={!target || !account || !!problems}
          onClick={prepare}
        >
          Restrict account and grant assigned Work
        </button>
      </fieldset>
      <p role="status">
        {busy ? "Checking account and applying restrictions…" : note}
      </p>
      <ol className="list-decimal pl-5">
        <li>Assign one identity check in Project Files.</li>
        <li>
          Check My work in the PA session. Confirm other projects and unassigned
          work are hidden.
        </li>
        <li>
          Submit for review. The owner checks evidence and closes the task.
        </li>
        <li>
          Remove the grant below and confirm the PA loses access after
          refreshing.
        </li>
      </ol>
    </details>
  );
}
