import type { Desk, Entry } from "./model";
import type { BackOfficeItem } from "@/hooks/useLifecycle";
import { score } from "./catalogue";
const groupByProject = (entries: Entry[]) => {
  const index = new Map<string, Entry[]>();
  for (const e of entries) {
    if (!index.has(e.project)) index.set(e.project, []);
    index.get(e.project).push(e);
  }
  return index;
};
export const dayPlus = (day: string, n: number) =>
  new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
export function report(d: Desk, day: string, pid = "") {
  const byProject = groupByProject(d.entries);
  const upcoming = dayPlus(day, 30);
  const domains = new Set(
    (d.existing || [])
      .filter((e) => e.kind === "Domain" && e.due && e.due <= upcoming)
      .map((e) => e.project),
  );
  return d.projects
    .filter((p) => !d.archived?.includes(p.id) && (!pid || pid === p.id))
    .map((p) => {
      const rows = byProject.get(p.id) || [],
        active = rows.filter((e) => e.status !== "Done"),
        rating = score(rows);
      const overdue = active.filter((e) => e.due && e.due < day);
      const last = rows.reduce(
        (n, e) => Math.max(n, Date.parse(e.changed || "") || 0),
        0,
      );
      const flags = {
        Blocked: active.some((e) => e.status === "Blocked"),
        Review: active.some((e) => e.status === "Review"),
        Overdue: overdue.length > 0,
        Renewals:
          domains.has(p.id) ||
          active.some(
            (e) => e.kind === "Renewal" && e.due && e.due <= upcoming,
          ),
        Inbox: active.some((e) => e.kind === "Inbound record"),
        Connections: active.some((e) => e.kind === "Integration"),
        Unassigned: active.some((e) => !e.assignee && e.kind === "Task"),
        "No entries": !rows.length,
        "Evidence gaps": rows.some(
          (e) =>
            e.kind === "Task" && e.status === "Done" && !e.reference?.trim(),
        ),
        "Scope complete": rating.percent === 100 && !rating.hard.length,
      };
      return { p, rows, active, overdue, rating, flags, last };
    });
}
export function ledger(items: BackOfficeItem[], month: string) {
  const groups = new Map<
    string,
    { id: string; currency: string; income: number; cost: number }
  >();
  for (const x of items) {
    if (
      x.function_area !== "finance" ||
      !x.project_id ||
      x.status !== "complete" ||
      !x.due_date?.startsWith(month + "-") ||
      x.amount == null ||
      x.amount < 0 ||
      !/^\[(Revenue|Expense)\] /.test(x.title)
    )
      continue;
    const key = x.project_id + x.currency;
    const r = groups.get(key) || {
      id: x.project_id,
      currency: x.currency,
      income: 0,
      cost: 0,
    };
    r[x.title.startsWith("[Revenue]") ? "income" : "cost"] += Math.round(
      x.amount * 100,
    );
    groups.set(key, r);
  }
  return [...groups.values()].sort(
    (a, b) =>
      a.currency.localeCompare(b.currency) ||
      a.income - a.cost - (b.income - b.cost),
  );
}

export function shiftSummary(entries: Entry[], day: string) {
  const open = entries.filter((e) => e.status !== "Done");
  const tasks = entries.filter((e) => e.kind === "Task");
  const from = dayPlus(day, -6);
  const due = tasks.filter((e) => e.due && e.due >= from && e.due <= day);
  const upcoming = (low: number, high: number) => {
    const after = dayPlus(day, low),
      until = dayPlus(day, high);
    return open.filter((e) => e.due && e.due > after && e.due <= until).length;
  };
  return [
    "Due this week · " + due.length,
    "Due this week and closed with evidence · " +
      due.filter((e) => e.status === "Done" && e.reference?.trim()).length,
    "Overdue · " + open.filter((e) => e.due && e.due < day).length,
    "Blocked · " + open.filter((e) => e.status === "Blocked").length,
    "Awaiting review · " + open.filter((e) => e.status === "Review").length,
    "Deadlines in days 1–30 / 31–60 / 61–90 · " +
      [upcoming(0, 30), upcoming(30, 60), upcoming(60, 90)].join(" / "),
  ];
}
