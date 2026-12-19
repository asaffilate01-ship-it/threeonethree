import { useInventory } from "@/hooks/useDirectory";
import { useState } from "react";
import { z } from "zod";
import { Desk, rpc } from "./model";
const schema = z
  .array(
    z.object({
      id: z.string().uuid(),
      title: z.string().min(1).max(250),
      workspace: z.string().min(1).max(200),
    }),
  )
  .max(1000);
export default function Sources({
  d,
  refresh,
}: {
  d: Desk;
  refresh: () => Promise<unknown>;
}) {
  const [rows, load] = useState<z.infer<typeof schema>>([]),
    [filter, search] = useState(""),
    [alert, set] = useState(""),
    [busy, wait] = useState(false);
  const [selected, pick] = useState(""),
    [target, choose] = useState("");
  const inventory = useInventory(d.admin);
  const saved = d.sources || [];
  const all = [
    ...saved,
    ...rows.filter((r) => !saved.some((s) => s.id === r.id)),
    ...Array.from(inventory.data?.values() ?? []).filter(
      (r) => ![...saved, ...rows].some((s) => s.id === r.id),
    ),
  ];
  const source = all.find((r) => r.id === selected),
    prior = saved.find((r) => r.id === selected)?.project;
  const normal = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
  const candidate = source
    ? normal(source.title.replace(/\s*-\s*ON\s*$/i, ""))
    : "";
  const matches = candidate
    ? d.projects.filter((p) => normal(p.name) === candidate)
    : [];
  return (
    <section className="grid gap-4">
      <h2>Lovable project matching</h2>
      {inventory.isError && <p role="alert">Unable to load imported sites.</p>}
      <p>
        Imported sites appear automatically. You can also load a private JSON
        export. Confirm one exact site and territory at a time. Only confirmed
        mappings are saved. No site access is granted.
      </p>
      <label>
        Inventory JSON
        <input
          type="file"
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              if (file.size > 1000000) throw Error();
              const data = schema.parse(JSON.parse(await file.text()));
              if (new Set(data.map((r) => r.id)).size !== data.length)
                throw Error();
              load(data);
              set("");
              pick("");
              choose("");
            } catch {
              set(
                "Invalid inventory. Check the file format and unique site IDs.",
              );
            }
          }}
        />
      </label>
      <p>
        {saved.length} linked · {all.length - saved.length} awaiting review
      </p>
      <input
        aria-label="Search inventory"
        placeholder="Search by name, workspace or ID"
        value={filter}
        onChange={(e) => search(e.target.value)}
      />
      <label>
        Source site
        <select
          value={selected}
          onChange={(e) => {
            pick(e.target.value);
            choose(
              saved.find((r) => r.id === e.target.value)?.project ||
                Array.from(inventory.data ?? []).find(
                  ([, site]) => site.id === e.target.value,
                )?.[0] ||
                "",
            );
            set("");
          }}
        >
          <option value="">Select site</option>
          {all
            .filter(
              (r) =>
                r.id === selected ||
                [r.title, r.workspace, r.id]
                  .join(" ")
                  .toLowerCase()
                  .includes(filter.toLowerCase()),
            )
            .map((r) => (
              <option key={r.id} value={r.id}>
                {saved.some((s) => s.id === r.id) ? "Linked · " : ""}
                {r.title} · {r.workspace} · {r.id.slice(0, 8)}
              </option>
            ))}
        </select>
      </label>
      {source && (
        <>
          <a
            href={"https://lovable.dev/projects/" + source.id}
            rel="noreferrer"
            target="_blank"
          >
            Inspect {source.title} · {source.id} ↗
          </a>
          {!prior && matches.length > 0 && (
            <div className="grid gap-2">
              <p>
                Possible name matches. Verify the territory and site before
                linking.
              </p>
              {matches.map((p) => (
                <button type="button" key={p.id} onClick={() => choose(p.id)}>
                  Select {p.name} · {p.code} · {p.territory}
                </button>
              ))}
            </div>
          )}
          <label>
            Compass project
            <select value={target} onChange={(e) => choose(e.target.value)}>
              <option value="">
                {prior ? "Remove link" : "Choose project"}
              </option>
              {d.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.code} · {p.territory}
                </option>
              ))}
            </select>
          </label>
          {!d.mfa && <p>Verify MFA under Access to change a mapping.</p>}
          <button
            disabled={busy || !d.mfa || (prior || "") === target}
            onClick={async () => {
              if (!confirm("Confirm this exact mapping change?")) return;
              wait(true);
              try {
                await rpc("compass_link", {
                  source_id: selected,
                  source_title: source.title,
                  workspace_name: source.workspace,
                  project_id: target || null,
                  prior_id: prior || null,
                });
                await refresh();
                set("Mapping updated");
                pick("");
                choose("");
              } catch {
                set("Could not update. Refresh and check access.");
              } finally {
                wait(false);
              }
            }}
          >
            Confirm mapping
          </button>
        </>
      )}
      <p role="status">{alert}</p>
    </section>
  );
}
