import { useState } from "react";
import { rpc, Desk, Entry } from "./model";
type Version = {
  name: string;
  version: number;
  created: string;
  author: string;
  size: number;
};
export function Documents({ d, e }: { d: Desk; e: Entry }) {
  const [rows, setRows] = useState<Version[] | null>(null),
    [busy, setBusy] = useState(false),
    [note, setNote] = useState("");
  const canWrite =
    d.projects.find((p) => p.id === e.project)?.rights[e.section] >= 2 &&
    !d.archived?.includes(e.project) &&
    e.status !== "Done" &&
    !["Inbound record", "Outbound record"].includes(e.kind) &&
    !d.jobs?.some((j) => j.entry === e.id);
  async function run(file?: File, version?: number) {
    if (busy) return;
    setBusy(true);
    setNote("");
    try {
      const args: Record<string, unknown> = { entry_id: e.id };
      if (file) {
        if (
          file.size > 2097152 ||
          !file.size ||
          !/^[a-zA-Z0-9_ -]{1,100}\.(pdf|png|jpg)$/.test(file.name)
        ) {
          setNote(
            "Use a PDF, PNG or JPG up to 2 MB. Use a simple name and lower-case extension.",
          );
          return;
        }
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = reject;
          reader.onload = () => resolve(String(reader.result).split(",")[1]);
          reader.readAsDataURL(file);
        });
        Object.assign(args, {
          filename: file.name,
          encoded: data,
          expected: rows?.[0]?.version ?? 0,
        });
      }
      if (version) {
        const result = (await rpc("compass_documents", {
          ...args,
          download_version: version,
        })) as { data: string; name: string };
        const link = document.createElement("a");
        link.href = URL.createObjectURL(
          new Blob(
            [Uint8Array.from(atob(result.data), (c) => c.charCodeAt(0))],
            { type: "application/octet-stream" },
          ),
        );
        link.download = result.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      } else {
        setRows((await rpc("compass_documents", args)) as Version[]);
        if (file) setNote("New version saved.");
      }
    } catch {
      setRows(null);
      setNote(
        "Document unavailable. Check document service setup, permissions and file format before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      onToggle={(ev) => {
        if (ev.currentTarget.open && !rows) void run();
      }}
    >
      <summary>Document history</summary>
      <div className="grid gap-2 py-3">
        <p>
          One document per entry. Versions are retained. Downloads are logged.
          Files stay in Compass and are excluded from outgoing messages.
        </p>
        <button disabled={busy} onClick={() => run()}>
          Reload versions
        </button>
        {rows?.length === 0 && <p>No document yet.</p>}
        {rows?.map((r) => (
          <button
            disabled={busy}
            key={r.version}
            onClick={() => run(undefined, r.version)}
          >
            Download v{r.version} · {r.name} · {Math.ceil(r.size / 1024)} KB ·{" "}
            {new Date(r.created).toLocaleDateString("en-GB")} ·{" "}
            {d.people.find((p) => p.id === r.author)?.name || "Team member"}
          </button>
        ))}
        {rows && canWrite && (
          <label>
            {rows.length ? "Upload next version" : "Add document"} · PDF, PNG or
            JPG up to 2 MB
            <input
              type="file"
              disabled={busy}
              accept=".jpg,.png,.pdf"
              onChange={(ev) => {
                const f = ev.target.files?.[0];
                ev.target.value = "";
                if (f) void run(f);
              }}
            />
          </label>
        )}
        <span role="status">{busy ? "Working…" : note}</span>
      </div>
    </details>
  );
}
