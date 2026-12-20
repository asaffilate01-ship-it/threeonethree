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
  expect(Object.keys(briefs)).toHaveLength(268);
  expect(urgent({ ...t, due: "2026-12-19" }, "2026-12-19")).toBe(true);
  expect(urgent({ ...t, status: "Blocked" }, "2026-12-19")).toBe(true);
  expect(
    urgent({ ...t, status: "Done", due: "2026-12-15" }, "2026-12-19"),
  ).toBe(false);
});

it("counts urgent work only within the staff member's queue", () => {
  show({
    ...desk,
    entries: [
      { ...t, status: "Blocked" },
      {
        ...t,
        id: "other",
        title: "Other work",
        status: "Blocked",
        assignee: "two",
      },
      {
        ...t,
        id: "done",
        title: "Closed work",
        status: "Done",
        due: "2000-01-01",
      },
    ],
  });
  fireEvent.click(screen.getByRole("button", { name: "Blocked 1" }));
  expect(screen.getByText("Check sender")).toBeInTheDocument();
  expect(screen.queryByText("Other work")).toBeNull();
  expect(screen.queryByText("Closed work")).toBeNull();
  expect(screen.getByRole("button", { name: "Overdue 0" })).toBeInTheDocument();
  fireEvent.click(screen.getByText("Clear filters"));
  expect(screen.getByText("Closed work")).toBeInTheDocument();
});
it("preselects only active projects with management access for batch setup", () => {
  const data = {
    ...desk,
    admin: true,
    archived: ["old"],
    projects: [
      p,
      { ...p, id: "old", name: "Archived" },
      { ...p, id: "view", name: "Restricted", rights: { Work: 1 } },
    ],
  };
  render(
    <MemoryRouter
      initialEntries={[
        {
          pathname: "/files",
          search: "?view=Set+up",
          state: { selected: ["test", "old", "view", "missing"] },
        },
      ]}
    >
      <Workspace user="one" d={data} signOut={vi.fn()} refresh={vi.fn()} />
    </MemoryRouter>,
  );
  expect(screen.getByLabelText("Alpha · A")).toBeChecked();
  expect(screen.queryByText("Archived · A")).toBeNull();
  expect(screen.queryByText("Restricted · A")).toBeNull();
  expect(
    screen.getByText(/unavailable projects were excluded/),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText("Email accounts"));
  expect(
    screen.getByRole("button", { name: "Create up to 1 task" }),
  ).toBeEnabled();
});
it("keeps mobile evidence separate and prevents read-only creation", () => {
  show({
    ...desk,
    entries: [
      {
        ...t,
        topic: "iOS build",
        status: "Done",
        reference: "Test flight record",
      },
    ],
  });
  fireEvent.click(screen.getByText("Release review"));
  expect(screen.getByText("Android build")).toBeInTheDocument();
  expect(screen.getByText(/Reference added/)).toBeInTheDocument();
  expect(screen.queryByText("Add check")).toBeNull();
  fireEvent.change(screen.getByLabelText("Review status"), {
    target: { value: "No task visible" },
  });
  expect(screen.queryByText("iOS build")).toBeNull();
});
it("opens the correct project check with the matching brief", () => {
  show({ ...desk, admin: true, projects: [p] });
  fireEvent.click(screen.getByText("Release review"));
  fireEvent.click(screen.getByText("Search & directories"));
  fireEvent.click(screen.getAllByText("Add check")[0]);
  expect(screen.getByLabelText("Title or subject")).toHaveValue(
    "Google indexing",
  );
  expect(screen.getByLabelText("Details, findings and next step")).toHaveValue(
    briefs["Google indexing"],
  );
});
it("keeps the executive view closed to a staff deep link", () => {
  render(
    <MemoryRouter initialEntries={["/files?view=Exceptions"]}>
      <Workspace d={desk} user="one" refresh={vi.fn()} signOut={vi.fn()} />
    </MemoryRouter>,
  );
  expect(
    screen.getByText("Administrator access required."),
  ).toBeInTheDocument();
  expect(screen.queryByText("Portfolio exceptions")).toBeNull();
});
it("excludes unrelated work from the inbox and drafts under correspondence rights", () => {
  show({
    ...desk,
    projects: [{ ...p, rights: { Work: 2, Correspondence: 3 } }],
    entries: [
      t,
      {
        ...t,
        id: "incoming",
        title: "Access requested",
        section: "Correspondence",
        kind: "Inbound record",
      },
    ],
  });
  fireEvent.click(screen.getByText("Inbox"));
  expect(screen.queryByText("Check sender")).toBeNull();
  fireEvent.click(screen.getByText("Draft reply"));
  expect(screen.getByLabelText("Title or subject")).toHaveValue(
    "Re: Access requested",
  );
  expect(screen.getByLabelText("Case or thread reference")).toHaveValue(
    "incoming",
  );
});
it("denies tools outside project scope", () => {
  show(desk);
  fireEvent.click(screen.getByText("Tools"));
  fireEvent.change(screen.getByLabelText("Choose a project"), {
    target: { value: "test" },
  });
  expect(screen.queryByText("+ Account register")).toBeNull();
  expect(screen.queryByText("Prepare an assistant request")).toBeNull();
});
it("separates identical case references across projects and exposes only the matched entries", () => {
  show({
    ...desk,
    admin: true,
    projects: [p, { ...p, id: "b", name: "Beta" }],
    entries: [
      { ...t, topic: "LC/Supplier/SUP-1/identity" },
      { ...t, id: "2", kind: "Note", topic: "Brief/Supplier/SUP-1" },
      { ...t, id: "3", topic: "SUP-1", project: "b" },
    ],
  });
  fireEvent.click(screen.getByRole("button", { name: "Cases" }));
  expect(screen.getByText("2 matching cases")).toBeInTheDocument();
  expect(screen.getByText("View 2 linked entries")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Search cases"), {
    target: { value: "Beta" },
  });
  expect(screen.queryByText("View 2 linked entries")).toBeNull();
});
it("falls back to My work for an unavailable admin route", () => {
  render(
    <MemoryRouter initialEntries={["/files?view=Import"]}>
      <Workspace d={desk} user="one" refresh={vi.fn()} signOut={vi.fn()} />
    </MemoryRouter>,
  );
  expect(screen.getByText("Check sender")).toBeInTheDocument();
  expect(screen.queryByText("Import project tasks")).toBeNull();
});

it("filters the active directory by visible blocked work and resets", () => {
  show({
    ...desk,
    admin: true,
    projects: [p, { ...p, id: "b", name: "Beta" }],
    entries: [{ ...t, status: "Blocked" }],
  });
  fireEvent.change(screen.getByLabelText("Filter projects by work"), {
    target: { value: "Blocked work" },
  });
  expect(screen.queryByText("Beta")).toBeNull();
  expect(screen.getByText("Alpha")).toBeInTheDocument();
  fireEvent.click(screen.getByText("Clear filters"));
  expect(screen.getByText("Beta")).toBeInTheDocument();
});
it("offers only role-appropriate destinations in the bottom menu", () => {
  show(desk);
  fireEvent.click(screen.getByRole("button", { name: "More workspace views" }));
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.queryByText("Import")).toBeNull();
  expect(dialog.queryByText("Access")).toBeNull();
  fireEvent.change(dialog.getByLabelText("Find a workspace view"), {
    target: { value: "hand" },
  });
  expect(dialog.getByText("Handbook")).toBeInTheDocument();
  expect(dialog.queryByText("Cases")).toBeNull();
});
it("offers a personal shortlist without suggesting archived or unassigned tasks", () => {
  show({
    ...desk,
    archived: ["old"],
    entries: [
      t,
      { ...t, id: "b", title: "Test booking" },
      { ...t, id: "c", title: "Archive", project: "old" },
      { ...t, id: "d", title: "Other", assignee: null },
    ],
  });
  fireEvent.click(screen.getByText("View shortlist (2)"));
  expect(screen.queryByText("Archive")).toBeNull();
  expect(screen.queryByText("Other")).toBeNull();
  expect(screen.getByText("Test booking")).toBeInTheDocument();
});
