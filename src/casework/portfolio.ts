import { z } from "zod";
import type { Project } from "./model";
const schema = z
  .object({
    format: z.literal("compass-1"),
    source: z.string().regex(/^[A-Z0-9]{2,32}$/),
    product: z.string().min(1),
    territory: z.string(),
    identity: z.enum([
      "Source identity verified",
      "Owner confirmation required",
    ]),
    tasks: z
      .array(
        z
          .object({
            id: z.string().regex(/^[A-Z0-9]{2,32}-[A-Z0-9-]{2,40}$/),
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
        !t.title.trim() ||
        !t.brief.trim() ||
        t.brief.includes("[Compass task]") ||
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

export type Plan = z.infer<typeof schema>;
export type ReviewRow = { file: string; plan?: Plan; reason: string };
export async function stage(files: File[]): Promise<ReviewRow[]> {
  if (
    files.length > 500 ||
    files.reduce((sum, f) => sum + f.size, 0) > 25000000
  )
    throw Error("Select up to 500 plans and 25 MB at once.");
  const rows: ReviewRow[] = [];
  const counts = new Map<string, number>();
  for (const file of files) {
    try {
      if (file.size > 1000000) throw Error();
      const plan = schema.parse(JSON.parse(await file.text()));
      counts.set(plan.source, (counts.get(plan.source) ?? 0) + 1);
      rows.push({
        file: file.name,
        plan,
        reason:
          plan.identity === "Source identity verified"
            ? ""
            : "Identity unverified",
      });
    } catch {
      rows.push({
        file: file.name,
        reason: "Check size, format and dependencies",
      });
    }
  }
  for (const row of rows)
    if (row.plan && counts.get(row.plan.source)! > 1)
      row.reason = "Duplicate source";
  return rows;
}
export function candidates(plan: Plan, projects: Project[]) {
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const keys = [plan.source, ...plan.product.split("/")]
    .map(norm)
    .filter(Boolean);
  return projects.filter(
    (p) => keys.includes(norm(p.name)) || keys.includes(norm(p.code)),
  );
}
