// Run only from an isolated operator environment. Never create inference keys.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
export async function reconcile(rows, request, apply = false) {
  const projects = [],
    seen = new Set();
  let after = "";
  for (;;) {
    const page = await request(
      "?limit=100" + (after ? "&after=" + encodeURIComponent(after) : ""),
    );
    if (!Array.isArray(page.data) || typeof page.has_more !== "boolean")
      throw Error("Invalid inventory");
    projects.push(...page.data);
    if (!page.has_more) break;
    if (!page.last_id || seen.has(page.last_id))
      throw Error("Incomplete inventory");
    after = page.last_id;
    seen.add(after);
  }
  const ids = new Set();
  const plan = rows.map(({ id, name, provider }) => {
    if (
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id) ||
      ids.has(id) ||
      typeof name !== "string" ||
      !name.trim()
    )
      throw Error("Invalid or duplicate Compass record");
    ids.add(id);
    const label = name.trim().slice(0, 55) + " [" + id + "]";
    const matches = projects.filter(
      (p) => p.id === provider || p.name.endsWith("[" + id + "]"),
    );
    if (
      matches.length > 1 ||
      (provider && matches[0]?.id !== provider) ||
      matches.some((p) => p.status !== "active") ||
      (!matches.length &&
        projects.some(
          (p) => p.name.trim().toLowerCase() === name.trim().toLowerCase(),
        ))
    )
      throw Error("Resolve existing project before creation: " + id);
    return { id, label, provider: matches[0]?.id ?? null };
  });
  const existing = plan.filter((r) => r.provider).map((r) => r.provider);
  if (new Set(existing).size !== existing.length)
    throw Error("Shared provider project");
  if (apply)
    for (const row of plan)
      if (!row.provider) {
        const created = await request("", { name: row.label });
        if (
          created.name !== row.label ||
          created.status !== "active" ||
          !/^proj_[A-Za-z0-9_-]+$/.test(created.id)
        )
          throw Error("Check created project before continuing");
        row.provider = created.id;
      }
  return plan;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { COMPASS_ADMIN_TOKEN: token, COMPASS_OPENAI_ORG: org } = process.env;
  if (!token || !org || !process.argv[2])
    throw Error("Missing operator configuration");
  const call = async (path, body) => {
    const r = await fetch(
      "https://api.openai.com/v1/organization/projects" + path,
      {
        method: body ? "POST" : "GET",
        redirect: "error",
        signal: AbortSignal.timeout(15000),
        headers: {
          Authorization: "Bearer " + token,
          "OpenAI-Organization": org,
          "Content-Type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
      },
    );
    if (!r.ok) throw Error("Inventory operation stopped: HTTP " + r.status);
    return r.json();
  };
  console.log(
    JSON.stringify(
      await reconcile(
        JSON.parse(readFileSync(process.argv[2], "utf8")),
        call,
        process.argv[3] === "--apply=" + org,
      ),
      null,
      2,
    ),
  );
}
