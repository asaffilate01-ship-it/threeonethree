import { it, expect, vi, afterEach } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { BoardView } from "@/casework/Board";
import { assetLevel, fileLevel } from "@/casework/boardModel";
import {
  parseSite,
  prepare,
  targetIds,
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
