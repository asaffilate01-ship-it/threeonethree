import type { Entry } from "./model";
import { readPlan } from "./task";

// A hint from visible records only. The database checks the authoritative import graph on save.
export function workday(entries: Entry[], day: string) {
  const byId = new Map<string, Entry>(),
    byRef = new Map<string, Entry | null>();
  const children = new Set<string>();
  const key = (p: string, k: string) => p + "/" + k;
  for (const e of entries) {
    if (e.kind !== "Task") continue;
    if (e.id) byId.set(key(e.project, e.id), e);
    if (e.topic.startsWith("PA ")) {
      const k = key(e.project, e.topic);
      byRef.set(k, byRef.has(k) ? null : e);
    }
    if (e.topic.startsWith("Parent ") && e.status !== "Done")
      children.add(key(e.project, e.topic.slice(7)));
  }
  const info = new Map<Entry, { issues: string[]; rank: number }>();
  for (const e of entries) {
    if (e.kind !== "Task" || e.status === "Done") continue;
    const { plan, text } = readPlan(e.body);
    const issues: string[] = [];
    function check(dep: Entry | null | undefined) {
      if (!dep) issues.push("Confirm prerequisite with manager");
      else if (dep.status !== "Done")
        issues.push(dep.title + " · " + dep.status);
    }
    if (plan.depends) check(byId.get(key(e.project, plan.depends)));
    if (e.topic.startsWith("PA ")) {
      const lines = text.match(/^Requires: .*$/gm);
      const ids = lines?.length === 1 ? lines[0].slice(10).trim() : "";
      if (!ids) issues.push("Confirm the import checklist");
      else if (ids !== "None")
        for (const id of ids.split(", "))
          check(byRef.get(key(e.project, "PA " + id)));
    }
    if (e.id && children.has(key(e.project, e.id)))
      issues.push("Open subtasks");
    if (plan.waiting.trim()) issues.push("Waiting for " + plan.waiting);
    const rank =
      (plan.priority === "Critical" ? 8 : plan.priority === "High" ? 1 : 0) +
      (e.due && e.due < day ? 4 : e.due === day ? 2 : 0);
    info.set(e, { issues: [...new Set(issues)], rank });
  }
  return info;
}
export function available(tasks: Entry[], info: ReturnType<typeof workday>) {
  return tasks
    .filter(
      (e) =>
        ["To do", "In progress"].includes(e.status) &&
        info.get(e)?.issues.length === 0,
    )
    .sort(
      (a, b) =>
        info.get(b)!.rank - info.get(a)!.rank ||
        (a.due || "9999").localeCompare(b.due || "9999"),
    );
}
