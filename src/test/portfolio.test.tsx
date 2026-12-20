import { it, expect, vi, afterEach } from "vitest";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { stage, candidates } from "@/casework/portfolio";
import { Pilot } from "@/casework/Pilot";
import { Desk, rpc } from "@/casework/model";
vi.mock("@/casework/model", () => ({ rpc: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});
const plan = {
  format: "compass-1",
  source: "SITE",
  product: "Site / Other",
  identity: "Source identity verified",
  territory: "UK",
  tasks: [
    {
      id: "SITE-01",
      title: "Verify",
      brief: "Check identity",
      requires: [],
      priority: "P0",
    },
  ],
};
function file(data: unknown) {
  return {
    name: "test.json",
    size: 200,
    text: async () => JSON.stringify(data),
  } as File;
}
const project = {
  id: "a",
  code: "XYZ",
  name: "Site",
  territory: "UK",
  rights: { Work: 4 },
};
const d: Desk = {
  admin: true,
  mfa: true,
  projects: [project],
  entries: [],
  people: [{ id: "pa", name: "Staff" }],
  grants: [],
  history: [],
};
it("quarantines both copies, malformed dependencies and held sources", async () => {
  const rows = await stage([
    file(plan),
    file(plan),
    file({
      ...plan,
      source: "BAD",
      tasks: [{ ...plan.tasks[0], id: "BAD-01", requires: ["BAD-02"] }],
    }),
  ]);
  expect(rows.map((r) => !!r.reason)).toEqual([true, true, true]);
  expect(
    (
      await stage([file({ ...plan, identity: "Owner confirmation required" })])
    )[0].reason,
  ).toBe("Identity unverified");
  const single = (await stage([file(plan)]))[0];
  expect(single.reason).toBe("");
  expect(
    candidates(single.plan!, [project, { ...project, id: "b", name: "Other" }]),
  ).toHaveLength(2);
});
function choose(data: Desk) {
  render(<Pilot d={data} refresh={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("Pilot account"), {
    target: { value: "pa" },
  });
  fireEvent.change(screen.getByLabelText("Pilot project"), {
    target: { value: "a" },
  });
  fireEvent.click(screen.getByText("Restrict account and grant assigned Work"));
}
it("restricts before granting assigned work on the selected project only", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  choose(d);
  await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
  expect(vi.mocked(rpc).mock.calls).toEqual([
    ["compass_restrict", { person_id: "pa" }],
    [
      "compass_grant",
      { person_id: "pa", project_id: "a", area: "Work", mode: "assigned" },
    ],
  ]);
});
it("never grants after restriction failure", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  vi.mocked(rpc).mockRejectedValueOnce(Error());
  choose(d);
  await screen.findByText(/No grant attempted/);
  expect(rpc).toHaveBeenCalledTimes(1);
});
it("blocks overlapping access", () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);
  choose({
    ...d,
    grants: [
      {
        id: "g",
        project: null,
        person: "pa",
        section: "*",
        permission: "read",
      },
    ],
  });
  expect(rpc).not.toHaveBeenCalled();
});
