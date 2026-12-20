import { marks, markKey } from "@/casework/marks";
import { expect, it } from "vitest";
import { briefs, blank, type Desk, type Entry } from "@/casework/model";
import { score, categories, weights } from "@/casework/catalogue";
import { report, ledger } from "@/casework/report";
import { readPlan, writePlan, empty, nextDay } from "@/casework/task";
import type { BackOfficeItem } from "@/hooks/useLifecycle";
const project = {
  id: "p",
  name: "Brand",
  code: "B",
  territory: "UK",
  rights: { Work: 4 },
};
const task: Entry = {
  ...blank(project, "user"),
  topic: "Verify rollback plan",
  reference: "release-12",
  status: "Done",
};
it("maps every selection to a weighted category within database limits", () => {
  expect(Object.keys(briefs).length).toBe(268);
  expect(Object.values(weights).reduce((x, y) => x + y)).toBe(100);
  for (const k of Object.keys(briefs)) {
    expect(k.length).toBeLessThanOrEqual(120);
    expect(weights[categories[k]]).toBeGreaterThan(0);
    expect(briefs[k].length).toBeGreaterThan(25);
  }
});
it("renormalises selected categories without issuing launch approval", () => {
  expect(score([]).percent).toBeNull();
  expect(score([task]).percent).toBe(100);
  const result = score([
    task,
    { ...task, topic: "Verify tenant separation", reference: " " },
  ]);
  expect(result.denominator).toBe(35);
  expect(result.percent).toBe(57);
  expect(result.hard.length).toBe(1);
  expect(
    score([{ ...task, topic: "Test checkout totals", status: "Blocked" }]).hard,
  ).toHaveLength(1);
});
it("isolates similar brands, archived projects and renewal windows", () => {
  const d: Desk = {
    admin: true,
    mfa: true,
    history: [],
    people: [],
    grants: [],
    projects: [project, { ...project, id: "b" }, { ...project, id: "c" }],
    archived: ["c"],
    entries: [
      task,
      { ...task, project: "b", status: "Blocked", due: "2026-12-18" },
    ],
    existing: [
      {
        id: "r",
        title: "R",
        state: "Active",
        detail: "",
        project: "p",
        kind: "Domain",
        due: "2027-01-18",
      },
    ],
  };
  const rows = report(d, "2026-12-19");
  expect(rows).toHaveLength(2);
  expect(rows[0].flags.Renewals).toBe(true);
  expect(rows[0].flags.Overdue).toBe(false);
  expect(rows[1].flags.Blocked).toBe(true);
  expect(report(d, "2026-12-19", "b")[0].overdue.length).toBe(1);
});
it("isolates currency, period and completion state in net calculations", () => {
  const line = {
    project_id: "p",
    function_area: "finance",
    currency: "GBP",
    amount: 12.34,
    title: "[Revenue] A",
    status: "complete",
    due_date: "2026-12-01",
  } as BackOfficeItem;
  const r = ledger(
    [
      line,
      { ...line, title: "[Expense] B", amount: 2.33 },
      { ...line, currency: "USD" },
      { ...line, status: "blocked" },
      { ...line, due_date: "2026-11-12" },
    ],
    "2026-12",
  );
  expect(r).toHaveLength(2);
  expect(r[0].income - r[0].cost).toBe(1001);
});
it("round trips task plans and clamps month ends", () => {
  const plan = { ...empty, waiting: "Supplier", minutes: 80 };
  expect(readPlan(writePlan("Follow up", plan))).toEqual({
    text: "Follow up",
    plan,
  });
  expect(readPlan("Old entry").text).toBe("Old entry");
  expect(nextDay("2028-01-31", "Monthly")).toBe("2028-02-29");
  expect(nextDay("2026-12-29", "Weekly")).toBe("2027-01-05");
});

it("keeps four territories and distinct sub-brands separate under the parent", () => {
  const keys = Object.keys(marks);
  const topics = keys.flatMap((k) =>
    ["", "Tavo Chicken", "Skorch"].map((b) => markKey(k, b)),
  );
  expect(new Set(topics).size).toBe(12);
  expect(markKey(keys[0], "  TAVO   Chicken ")).toBe(topics[1]);
  expect(markKey("Approve slogan", "Skorch")).toBe("Approve slogan");
  expect(
    score(topics.map((topic) => ({ ...task, topic, reference: "" }))).hard
      .length,
  ).toBe(12);
});
