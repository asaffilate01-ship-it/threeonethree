import { useState } from "react";
import type { Desk, Entry, Project } from "./model";
import type { Asset } from "./assetModel";
import {
  assetMatch,
  duplicate,
  parseSite,
  prepare,
  targetIds,
  type Source,
} from "./boardModel";

export function SiteReview({
  d,
  assets,
  targets,
  open,
  review,
}: {
  d: Desk;
  assets: Asset[];
  targets: Project[];
  open: (e: Entry) => void;
  review: (a: Asset) => void;
}) {
  const [rows, set] = useState<Source[]>([]),
    [id, choose] = useState(""),
    [target, pick] = useState(""),
    [error, warn] = useState(""),
    [accepted, confirm] = useState("");
  if (!d.admin || !d.mfa) return null;
  const source = rows.find((x) => x.id === id),
    matches = source ? targetIds(source, assets) : [];
  const p = targets.find((x) => x.id === target);
  const stamp = JSON.stringify([
    source?.id,
    p?.id,
    p?.name,
    p?.code,
    p?.territory,
    matches,
  ]);
  const conflict =
    matches.length > 1 || (matches.length === 1 && matches[0] !== target);
  function select(next: string) {
    const record = rows.find((x) => x.id === next);
    const ids = record ? targetIds(record, assets) : [];
    choose(next);
    pick(ids.length === 1 ? ids[0] : "");
    confirm("");
  }
  return (
    <details className="pc-review">
      <summary>Review a private Site export</summary>
      <p>
        Select the JSON export from Project Compass. Preview stays in this tab.
        Only a record you open, review and save is written. Existing grants,
        project fields and history stay unchanged.
      </p>
      <input
        type="file"
        aria-label="Private Site JSON"
        accept=".json,application/json"
        onChange={async (e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          warn("");
          set([]);
          choose("");
          pick("");
          confirm("");
          if (!file) return;
          try {
            if (file.size > 5000000) throw Error();
            set(parseSite(await file.text()));
          } catch {
            warn(
              "Choose a valid Project Compass export under 5 MB. Remove secrets, signed links or repeated IDs.",
            );
          }
        }}
      />
      {error && <p role="alert">{error}</p>}
      {rows.length > 0 && (
        <>
          <div className="pair">
            <label>
              Source project
              <select value={id} onChange={(e) => select(e.target.value)}>
                <option value="">Choose from {rows.length} projects</option>
                {rows.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} · {r.id}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Compass destination
              <select
                value={target}
                disabled={!source}
                onChange={(e) => {
                  pick(e.target.value);
                  confirm("");
                }}
              >
                <option value="">Select a verified match</option>
                {targets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} · {t.code} · {t.territory}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button
            onClick={() => {
              set([]);
              select("");
            }}
          >
            Clear preview
          </button>
        </>
      )}
      {source && (
        <>
          <h3>
            {source.name} · {source.category} · {source.status}
          </h3>
          <p>
            {source.notes} · {source.owner || "Owner unknown"}
          </p>
          <p>
            {matches.length === 1
              ? "One repository match. Confirm its territory and ID."
              : matches.length
                ? "Multiple repository matches. Reconcile in Assets first."
                : "No matching repository. Check ownership and market before choosing."}
          </p>
          {p && !conflict && (
            <label className="check">
              <input
                type="checkbox"
                checked={accepted === stamp}
                onChange={(e) => confirm(e.target.checked ? stamp : "")}
              />
              I verified {p.name} · {p.code} · {p.territory} · {p.id}
            </label>
          )}
          {p && conflict && (
            <p role="alert">
              Repository conflict. Review the existing record before continuing.
            </p>
          )}
          {source.items.map((i) => {
            const next = p ? prepare(i, p, source) : null;
            const match =
              next &&
              ("area" in next
                ? assetMatch(assets, next).length > 0
                : duplicate(next, d) ||
                  d.entries.some((e) =>
                    e.body
                      .split("\n")
                      .includes("Site review / " + source.id + " / " + i.id),
                  ));
            return (
              <article key={i.id}>
                <small>
                  {i.type} · {i.state} · {i.checked || "Check date unknown"}
                </small>
                <strong>{i.title}</strong>
                {i.detail && <p>{i.detail}</p>}
                {i.link && <p>{i.link}</p>}
                {i.asset && (
                  <p>
                    Source asset ·{" "}
                    {source.items.find((a) => a.id === i.asset)?.title ||
                      "Check link"}
                  </p>
                )}
                {i.type === "Credential" ? (
                  <p>
                    Use the protected account register. No credentials
                    transferred.
                  </p>
                ) : match ? (
                  <p>Possible existing record. Review in Compass.</p>
                ) : (
                  next &&
                  !conflict &&
                  accepted === stamp && (
                    <button
                      onClick={() =>
                        "area" in next ? review(next) : open(next)
                      }
                    >
                      Review {i.type.toLowerCase()} draft
                    </button>
                  )
                )}
              </article>
            );
          })}
        </>
      )}
    </details>
  );
}
