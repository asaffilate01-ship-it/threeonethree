// Build a clean installation in a separate directory. Never rewrite deployed files.
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
export function plan(dir = "supabase/migrations") {
  const files = readdirSync(dir)
    .filter((n) => n.endsWith(".sql"))
    .sort();
  const body = (f) => readFileSync(join(dir, f), "utf8");
  const get = (stamp) => {
    const hits = files.filter((f) => f.startsWith(stamp + "_"));
    if (hits.length !== 1) throw Error("Expected one migration for " + stamp);
    return hits[0];
  };
  const normalize = (f) =>
    body(f)
      .replace(/^--[^\n]*\n/, "")
      .trim();
  if (normalize(get("20260906074151")) !== normalize(get("20260906090000")))
    throw Error("Case migrations differ. Reconcile before installation.");
  const before = new Map([
    ["20260318234811", "20261219144000"],
    ["20260906110000", "20261219145000"],
  ]);
  const deferred = "20260905000400";
  if (body(get(deferred)).trim() !== body(get("20260906055628")).trim())
    throw Error("Testing seeds differ. Reconcile before installation.");
  const special = new Set([...before.values(), deferred]);
  const ordered = [];
  for (const file of files) {
    const stamp = file.split("_")[0];
    if (special.has(stamp)) continue;
    if (before.has(stamp)) ordered.push(get(before.get(stamp)));
    ordered.push(file);
    if (stamp === "20260905215453") ordered.push(get(deferred));
  }
  if (ordered.length !== files.length || new Set(ordered).size !== files.length)
    throw Error("Missing migration dependency");
  return ordered.map((file) => ({
    file,
    sql:
      file === get("20260906055628")
        ? "-- Testing seed installed once after operating_tasks.\nselect 1;"
        : file === get("20260906090000")
          ? "-- Identical case DDL installed by 20260906074151.\nselect 1;"
          : body(file),
  }));
}
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  if (!process.argv[2]) throw Error("Provide a new output directory");
  const entries = plan();
  mkdirSync(process.argv[2]);
  for (const [i, { file, sql }] of entries.entries())
    writeFileSync(
      join(process.argv[2], String(i + 1).padStart(4, "0") + "_" + file),
      sql,
      { flag: "wx" },
    );
}
