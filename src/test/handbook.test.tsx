import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { shiftSummary } from "@/casework/report";
import { Handbook } from "@/casework/Handbook";
import { tasksFor } from "@/casework/lifecycleSteps";
import { Desk } from "@/casework/model";
afterEach(cleanup);
const day = "2026-12-20";
const task = {
  ...tasksFor("Induction • first week", "PA01", day, "p", "pa")[0],
  id: "one",
};
const desk: Desk = {
  admin: false,
  mfa: true,
  grants: [],
  people: [],
  entries: [task],
  history: [],
  projects: [
    { id: "p", territory: "INT", code: "Q", name: "Test", rights: { Work: 2 } },
  ],
};
const props = {
  day,
  d: desk,
  pid: "p",
  user: "pa",
  open: vi.fn(),
  go: vi.fn(),
  launch: vi.fn(),
};
it("lets an assignee find and open their task without creation rights", () => {
  render(<Handbook {...props} />);
  fireEvent.change(screen.getByLabelText("Search all chapters"), {
    target: { value: "named account" },
  });
  fireEvent.click(screen.getByText(/Q · PA01/));
  expect(props.open).toHaveBeenCalledWith(task);
  expect(screen.queryByText("Review full checklist in Lifecycle")).toBeNull();
  expect(screen.queryByRole("button", { name: "Training record" })).toBeNull();
});
it("opens the right checklist and creates scoped report drafts for managers", () => {
  render(
    <Handbook
      {...props}
      d={{ ...desk, projects: [{ ...desk.projects[0], rights: { Work: 4 } }] }}
    />,
  );
  fireEvent.change(screen.getByLabelText("Handbook chapter"), {
    target: { value: "Daily operations" },
  });
  fireEvent.click(screen.getByText("Review full checklist in Lifecycle"));
  expect(props.launch).toHaveBeenCalledWith("Daily operations", "p");
  fireEvent.click(screen.getByText("Weekly report"));
  expect(props.open).toHaveBeenCalledWith(
    expect.objectContaining({
      project: "p",
      kind: "Note",
      body: expect.stringContaining("Due this week · 1"),
    }),
  );
});
it("keeps reporting windows disjoint and excludes closed future work", () => {
  const items = [
    "2026-12-20",
    "2027-01-19",
    "2027-01-20",
    "2027-02-18",
    "2027-02-19",
    "2027-03-20",
    "2027-03-21",
  ].map((due) => ({ ...task, due }));
  expect(
    shiftSummary([...items, { ...items[1], status: "Done" }], day).at(-1),
  ).toContain("1 / 2 / 2");
});
