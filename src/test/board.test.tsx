import { it, expect, vi, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { BoardView } from "@/casework/Board";
import { SiteReview } from "@/casework/SiteReview";
import { assetLevel, fileLevel } from "@/casework/boardModel";
import {
  parseSite,
  prepare,
  targetIds,
  repositoryReview,
  referenceText,
  draft,
  assetMatch,
  duplicate,
  safeLink,
  sensitive,
  classify,
} from "@/casework/boardModel";
import type { Desk } from "@/casework/model";
import type { Asset, Register } from "@/casework/assetModel";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
afterEach(cleanup);
const p = {
  id: "one",
  name: "Market",
  code: "GB",
  territory: "UK",
  rights: { Work: 4, Connections: 4 },
};
const item = {
  id: "src",
  type: "Repository",
  title: "Source",
  link: "https://github.com/example/code",
  owner: "",
  detail: "",
  state: "Done",
};
const project = {
  id: "s",
  name: "Market",
  category: "",
  status: "Active",
  owner: "",
  notes: "",
  items: [item],
};
const file = (projects: unknown[]) => parseSite(JSON.stringify({ projects }));
const a: Asset = {
  id: "repo",
  name: "Git",
  project: p.id,
  area: "Repository",
  state: "Draft",
  due: null,
  details: { url: item.link + ".git/" },
};
const d: Desk = {
  admin: false,
  mfa: false,
  projects: [{ ...p, rights: { Work: 2 } }],
  entries: [
    {
      ...draft(p, "Task", ""),
      title: "Review plan",
      id: "x",
      assignee: "person",
    },
  ],
  people: [],
  history: [],
  grants: [],
};
const register: Register = {
  admin: false,
  grants: [],
  projects: [],
  staff: [],
  items: [a, { ...a, area: "Account", project: null, name: "Private login" }],
};
const props = {
  d,
  user: "person",
  day: "2026-12-22",
  go: vi.fn(),
  open: vi.fn(),
  register,
  details: [
    {
      ...p,
      stage: "live",
      owner: "Private owner",
      industry: "Hidden",
      short_description: "Private brief",
    },
  ],
  reload: vi.fn(),
};
it("matches a complete repository identity only and retains multiple market candidates", () => {
  const [row] = file([project]);
  expect(targetIds(row, [a, { ...a, project: "two" }])).toEqual(["one", "two"]);
  expect(
    targetIds(row, [
      { ...a, state: "Archived" },
      { ...a, details: { url: "https://github.com/other/code" } },
    ]),
  ).toEqual([]);
  expect(
    assetMatch([a], {
      ...a,
      id: undefined,
      project: "two",
      name: "Other",
      details: { url: item.link },
    }),
  ).toHaveLength(1);
});
it("rejects duplicate source keys, secret-like text, unsigned schema fields and signed links", () => {
  for (const x of [
    [project, project],
    [{ ...project, items: [item, item] }],
    [{ ...project, notes: "password=example" }],
    [{ ...project, unexpected: "data" }],
    [
      {
        ...project,
        items: [{ ...item, link: "https://example.test/?signature=x" }],
      },
    ],
  ])
    expect(() => file(x)).toThrow();
  expect(safeLink("https://user:pass@example.test")).toBe(false);
  expect(sensitive("Bearer example")).toBe(true);
});
it("prepares unassigned review entries and draft assets without provider actions", () => {
  const [source] = file([project]);
  expect(prepare(source.items[0], p, source)).toMatchObject({
    area: "Repository",
    state: "Draft",
  });
  expect(
    prepare({ ...source.items[0], type: "Pull request" }, p, source),
  ).toMatchObject({
    kind: "Integration",
    section: "Connections",
    topic: "Pull request",
    assignee: null,
    status: "Review",
  });
  expect(
    prepare({ ...source.items[0], type: "Credential" }, p, source),
  ).toBeNull();
  expect(classify(draft(p, "Checkpoint", "person"))).toBe("Checkpoint");
  expect(
    duplicate({ ...draft(p, "Task", "person"), title: "Review-plan" }, d),
  ).toBe(true);
});
it("keeps metadata, protected accounts, creation, history and transfer outside restricted views", () => {
  render(
    <MemoryRouter>
      <BoardView {...props} pid="one" />
    </MemoryRouter>,
  );
  expect(screen.getByText("Review plan")).toBeInTheDocument();
  for (const value of [
    "Private owner",
    "Private brief",
    "Private login",
    "Audit history",
    "+ Task",
    "Review a private Site export",
  ])
    expect(screen.queryByText(value)).toBeNull();
  fireEvent.click(screen.getByText("Open entry"));
  expect(props.open).toHaveBeenCalledWith(d.entries[0]);
});
it("opens lanes and keeps archived projects out of search", () => {
  render(
    <MemoryRouter>
      <BoardView
        {...props}
        d={{
          ...d,
          projects: [
            ...d.projects,
            { ...p, id: "old", name: "Archived market" },
          ],
          archived: ["old"],
        }}
        pid=""
      />
    </MemoryRouter>,
  );
  expect(screen.queryByText("Archived market")).toBeNull();
  fireEvent.click(screen.getByText("Work board"));
  expect(screen.getByText("To do · 1")).toBeInTheDocument();
});
it("previews overlapping grants using each register's own priority", () => {
  const g = {
    id: "x",
    person: "person",
    project: null,
    section: "*",
    permission: "manage",
  };
  expect(
    fileLevel(
      {
        ...d,
        grants: [
          g,
          { ...g, section: "Work", project: p.id, permission: "assigned" },
        ],
      },
      "person",
      p.id,
      "Work",
    ),
  ).toBe("manage");
  const r = { person: "person", project: null, area: "*", mode: "read" };
  expect(
    assetLevel(
      {
        ...register,
        grants: [r, { ...r, project: p.id, area: "Domain", mode: "hidden" }],
      },
      "person",
      p.id,
      "Domain",
    ),
  ).toBe("hidden");
  expect(
    assetLevel({ ...register, grants: [r] }, "person", p.id, "Account"),
  ).toBe("hidden");
});

it("reports each unmatched repository, and resets confirmation when evidence changes", async () => {
  const missing = { ...item, id: "missing", title: "Unmatched repo", link: "https://github.com/example/missing" };
  const partial = { ...project, items: [item, missing] };
  const [source] = file([partial]);
  expect(repositoryReview(source, [a])).toEqual([
    { id: "src", title: "Source", link: item.link, ids: ["one"] },
    { id: "missing", title: "Unmatched repo", link: missing.link, ids: [] },
  ]);
  const admin = { ...d, admin: true, mfa: true };
  const open = vi.fn(), review = vi.fn();
  const view = render(<SiteReview d={admin} assets={[a]} targets={[p]} open={open} review={review} />);
  fireEvent.click(screen.getByText("Review a private Site export"));
  const upload = { size: 1000, text: async () => JSON.stringify({ projects: [partial] }) };
  fireEvent.change(screen.getByLabelText("Private Site JSON"), { target: { files: [upload] } });
  await waitFor(() => expect(screen.getByLabelText("Source project")).toBeInTheDocument());
  fireEvent.change(screen.getByLabelText("Source project"), { target: { value: "s" } });
  expect(screen.getByRole("alert")).toHaveTextContent("1 of 2 source repositories unmatched");
  expect(screen.getByLabelText("Compass destination")).toHaveValue("");
  expect(screen.queryByRole("button", { name: "Review repository draft" })).toBeNull();
  fireEvent.change(screen.getByLabelText("Compass destination"), { target: { value: "one" } });
  fireEvent.click(screen.getByRole("checkbox"));
  const button = screen.getByRole("button", { name: "Review repository draft" });
  fireEvent.click(button);
  expect(review).toHaveBeenCalledOnce();
  expect(screen.getAllByRole("link", { name: "Open source evidence" })[0]).toHaveAttribute("rel", "noopener noreferrer");
  const second = { ...a, id: "other", project: "two", details: { url: missing.link } };
  view.rerender(<SiteReview d={admin} assets={[a, second]} targets={[p]} open={open} review={review} />);
  expect(screen.queryByRole("button", { name: "Review repository draft" })).toBeNull();
  expect(screen.getByText(/Repository conflict/)).toBeInTheDocument();
});
it("only opens plain safe evidence and withholds credentials even when encoded", () => {
  for (const link of [
    "javascript:alert(1)",
    "https://person:secret@example.test/path",
    "https://example.test/?signature=x",
    "https://example.test/ghp_example",
    "https://example.test/%67hp_example",
    "https://example.test/%2523secret",
    "https://example.test/%0d%0aheader",
  ]) expect(safeLink(link)).toBe(false);
  expect(referenceText("https://example.test/%67hp_example")).toMatch(/withheld/);
  expect(safeLink("https://github.com/example/code/pull/123")).toBe(true);
  expect(safeLink("https://example.test/notes%20review")).toBe(true);
});
