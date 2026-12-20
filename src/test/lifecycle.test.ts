import { expect, it } from "vitest";
import { packs, tasksFor } from "@/casework/lifecycleSteps";
const tasks = (p: string, r = "site-1", date = "2026-12-20") =>
  tasksFor(p, r, date, "project", null);
it("plans day zero through day 1000 with stable, distinct tasks for repeatable cases", () => {
  const all = Object.keys(packs).flatMap((p) => tasks(p));
  expect(all.length).toBe(102);
  expect(new Set(all.map((e) => e.topic)).size).toBe(all.length);
  expect(
    all.every(
      (e) =>
        e.kind === "Task" &&
        e.status === "To do" &&
        e.topic.length <= 120 &&
        e.title.length <= 200 &&
        !e.assignee,
    ),
  ).toBe(true);
  expect(all[0].due).toBe("2026-12-20");
  expect(Date.parse(all[22].due) - Date.parse(all[0].due)).toBe(
    1000 * 86400000,
  );
  expect(tasks("Dishbee", " SITE-1 ")).toEqual(tasks("Dishbee"));
  expect(tasks("Dishbee", "SITE-2")[0].topic).not.toBe(
    tasks("Dishbee")[0].topic,
  );
});
it("rejects missing or malformed references, invalid dates and unknown packs", () => {
  for (const r of ["", "A/B", "a@b.com", "a".repeat(33)])
    expect(tasks("Campaign", r)).toEqual([]);
  expect(tasks("Campaign", "X", "2026-02-29")).toEqual([]);
  expect(tasks("__proto__")).toEqual([]);
});
it("shares existing task keys within a case and scopes work to its project", () => {
  const route = "Supplier setup and training";
  const plan = tasks(route);
  expect(plan).toHaveLength(19);
  expect(plan).toEqual(expect.arrayContaining(tasks("Supplier onboarding")));
  expect(plan).toEqual(expect.arrayContaining(tasks("Business training")));
  expect(tasksFor(route, "site-1", "2026-12-20", "other", "pa")).toEqual(
    plan.map((e) => ({ ...e, project: "other", assignee: "pa" })),
  );
  for (const name of ["Business client onboarding", "Customer onboarding"]) {
    const client = tasks(name);
    expect(client).toHaveLength(9);
    expect(client.some((e) => e.topic.startsWith("LC/Supplier/"))).toBe(false);
    expect(client).toEqual(
      expect.arrayContaining(tasks(name.split(" ")[0] + " training")),
    );
  }
});
