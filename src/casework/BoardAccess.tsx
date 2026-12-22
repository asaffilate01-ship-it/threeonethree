import { fileLevel, assetLevel } from "./boardModel";
import { useState } from "react";
import type { Desk } from "./model";
import type { Register } from "./assetModel";
import { sections } from "./model";
import { categories } from "./assetModel";
export function BoardAccess({
  d,
  register,
  pid,
  go,
}: {
  d: Desk;
  register: Register;
  pid: string;
  go: (t: string, p: string) => void;
}) {
  const [person, pick] = useState("");
  if (!d.admin || !d.mfa || !register.admin) return null;
  return (
    <details className="pc-review">
      <summary>Review staff permissions</summary>
      <label>
        Files-only staff
        <select value={person} onChange={(e) => pick(e.target.value)}>
          <option value="">Choose a restricted account</option>
          {d.people
            .filter((p) => register.staff.includes(p.id))
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.email || p.id}
              </option>
            ))}
        </select>
      </label>
      <p>
        Work includes tasks, blockers, checks and notes. Connections covers
        migrations, deployments and pull requests. File grants combine across
        scopes. Asset rules prefer the project and then the category. Check
        other roles separately.
      </p>
      {person && register.staff.includes(person) && (
        <div className="pair">
          <article>
            <h3>File grants</h3>
            {Object.keys(sections).map((k) => (
              <div className="line" key={k}>
                {k}
                <strong>{fileLevel(d, person, pid, k)}</strong>
              </div>
            ))}
            <button onClick={() => go("Access", "")}>Manage file access</button>
          </article>
          <article>
            <h3>Asset rules</h3>
            {Object.keys(categories).map((k) => (
              <div key={k} className="line">
                {k}
                <strong>{assetLevel(register, person, pid, k)}</strong>
              </div>
            ))}
            <button onClick={() => go("Assets", pid)}>
              Manage asset permissions
            </button>
          </article>
        </div>
      )}
    </details>
  );
}
