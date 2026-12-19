import { afterEach, expect, it, vi } from "vitest";
import {
  within,
  cleanup,
  render,
  screen,
  fireEvent,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Workspace } from "@/casework/Files";
import { Desk, blank, urgent, briefs } from "@/casework/model";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
afterEach(cleanup);
const p = {
  id: "test",
  name: "Alpha",
  code: "A",
  territory: "UK",
  rights: { Work: 4 },
};
const t = {
  ...blank(p, "one"),
  id: "t",
  title: "Check sender",
  changed: "2026-12-19",
};
const desk: Desk = {
  admin: false,
  mfa: false,
  entries: [t],
  projects: [{ ...p, rights: { Work: 2 } }],
  people: [{ id: "one", name: "Staff" }],
  grants: [],
  history: [],
};
function show(d: Desk) {
  render(
    <MemoryRouter>
      <Workspace user="one" d={d} signOut={vi.fn()} refresh={vi.fn()} />
    </MemoryRouter>,
  );
}
it("keeps assignment-only profiles out of administrative navigation and delegation", () => {
  show(desk);
  expect(screen.queryByText("Access")).toBeNull();
  expect(screen.queryByText("New entry")).toBeNull();
  fireEvent.click(screen.getByText("Open entry"));
  expect(screen.getByLabelText("Assigned to")).toBeDisabled();
  expect(within(screen.getByRole("dialog")).queryByText("Done")).toBeNull();
});
it("filters across the project grid and opens a single file", () => {
  show({
    ...desk,
    admin: true,
    projects: [p, { ...p, name: "Beta", id: "other" }],
  });
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "Alpha" },
  });
  expect(screen.queryByText("Beta")).toBeNull();
  fireEvent.click(screen.getByText("Alpha"));
  expect(screen.getByText("Check sender")).toBeInTheDocument();
  expect(screen.getByText("New entry")).toBeInTheDocument();
});
it("flags due work and blockers but leaves closed entries out", () => {
  expect(Object.keys(briefs)).toHaveLength(16);
  expect(urgent({ ...t, due: "2026-12-19" }, "2026-12-19")).toBe(true);
  expect(urgent({ ...t, status: "Blocked" }, "2026-12-19")).toBe(true);
  expect(
    urgent({ ...t, status: "Done", due: "2026-12-15" }, "2026-12-19"),
  ).toBe(false);
});
