// Run only from an isolated operator environment. Never create inference keys.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
export async function reconcile(rows, request, apply = false, reviewed) {
  if (!Array.isArray(rows)) throw Error("Invalid Compass records");
  if (apply && !Array.isArray(reviewed))
    throw Error("A reviewed plan is required before applying");
  const projects = [],
    seen = new Set(),
    projectIds = new Set();
  let after = "";
  for (;;) {
    const page = await request(
      "?limit=100&include_archived=true" +
        (after ? "&after=" + encodeURIComponent(after) : ""),
    );
    if (!Array.isArray(page.data) || typeof page.has_more !== "boolean")
      throw Error("Invalid inventory");
    for (const p of page.data) {
      if (
        !p ||
        typeof p.id !== "string" ||
        !/^proj_[A-Za-z0-9_-]+$/.test(p.id) ||
        projectIds.has(p.id) ||
        typeof p.name !== "string" ||
        !["active", "archived"].includes(p.status)
      )
        throw Error("Invalid or duplicate inventory record");
      projectIds.add(p.id);
      projects.push(p);
    }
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
      !name.trim() ||
      (provider != null && !/^proj_[A-Za-z0-9_-]+$/.test(provider))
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
  if (
    apply &&
    JSON.stringify(reviewed.map(({ id, label, provider }) => ({ id, label, provider }))) !==
      JSON.stringify(plan)
  )
    throw Error("Inventory changed or plan not reviewed; replan before applying");
  if (apply)
    for (const row of plan)
      if (!row.provider) {
        const created = await request("", { name: row.label });
        if (
          created.name !== row.label ||
          created.status !== "active" ||
          !/^proj_[A-Za-z0-9_-]+$/.test(created.id) ||
          projectIds.has(created.id)
        )
          throw Error("Check created project before continuing");
        projectIds.add(created.id);
        row.provider = created.id;
      }
  return plan;
}
export function operatorInput(args, org, read = readFileSync) {
  if (!org || !args[0] || (args.length !== 1 && args.length !== 3))
    throw Error("Use inventory.json or inventory.json --apply=ORG_ID reviewed-plan.json");
  const apply = args.length === 3;
  let reviewed;
  if (apply) {
    if (args[1] !== "--apply=" + org)
      throw Error("Wrong verified organisation");
    const manifest = JSON.parse(read(args[2], "utf8"));
    if (
      manifest?.format !== "compass-provisioning-plan-1" ||
      manifest.organisation !== org ||
      !Array.isArray(manifest.plan)
    )
      throw Error("Invalid reviewed organisation or plan");
    reviewed = manifest.plan;
  }
  return { rows: JSON.parse(read(args[0], "utf8")), apply, reviewed };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { COMPASS_ADMIN_TOKEN: token, COMPASS_OPENAI_ORG: org } = process.env;
  if (!token || !org)
    throw Error("Missing operator configuration");
  const { rows, apply, reviewed } = operatorInput(process.argv.slice(2), org);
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
      {
        format: "compass-provisioning-plan-1",
        organisation: org,
        plan: await reconcile(rows, call, apply, reviewed),
      },
      null,
      2,
    ),
  );
}
