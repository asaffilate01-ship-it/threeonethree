import { it, expect } from "vitest";
import { workday, available } from "@/casework/taskQueue";
import { empty, writePlan } from "@/casework/task";
import type { Entry } from "@/casework/model";
const day = "2026-12-20";
const t: Entry = {
  project: "project",
  section: "Work",
  kind: "Task",
  id: "a",
  topic: "PA TEST-01",
  title: "First",
  body: "Evidence\nRequires: None",
  status: "To do",
  due: day,
  assignee: "pa",
  reference: "",
};
const second = {
  ...t,
  id: "b",
  topic: "PA TEST-02",
  title: "Second",
  body: "Requires: TEST-01",
};
it("checks imported predecessors within the same project and never reveals a hidden title", () => {
  const other = { ...t, project: "other", status: "Done" };
  expect(workday([other, second], day).get(second)?.issues).toEqual([
    "Confirm prerequisite with manager",
  ]);
  expect(available([second], workday([t, second], day))).toEqual([]);
  expect(
    available([second], workday([{ ...t, status: "Done" }, second], day)),
  ).toEqual([second]);
});
it("keeps ambiguous and missing requirements out of the shortlist", () => {
  const dup = { ...t, status: "Done" };
  expect(available([second], workday([dup, dup, second], day))).toEqual([]);
  const incomplete = { ...second, body: "Edited brief" };
  expect(available([incomplete], workday([incomplete], day))).toEqual([]);
});
it("accounts for manual holds, linked tasks, subtasks and urgency", () => {
  const job = { ...t, id: "job", topic: "Sales" };
  const critical = {
    ...job,
    id: "critical",
    body: writePlan("", { ...empty, priority: "Critical" }),
  };
  const held = { ...job, body: writePlan("", { ...empty, waiting: "owner" }) };
  const linked = { ...job, body: writePlan("", { ...empty, depends: "a" }) };
  const tasks = [
    t,
    job,
    held,
    linked,
    critical,
    { ...job, status: "Review" },
    { ...job, status: "Blocked" },
  ];
  expect(available(tasks, workday(tasks, day))).toEqual([critical, t, job]);
  expect(
    available([job], workday([job, { ...t, topic: "Parent job" }], day)),
  ).toEqual([]);
});
