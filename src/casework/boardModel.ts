import type { Desk, Entry, Project } from "./model";
import type { Asset, Register } from "./assetModel";
import { z } from "zod";

export const formats = {
  Task: ["Work", "Task"],
  Blocker: ["Work", "Issue"],
  Checkpoint: ["Work", "Action"],
  Note: ["Work", "Note"],
  Migration: ["Connections", "Integration"],
  Deployment: ["Connections", "Integration"],
  "Pull request": ["Connections", "Integration"],
} as const;
export type Kind = keyof typeof formats;
export const kinds = Object.keys(formats) as Kind[];
export const token = (s: string) =>
  s
    .trim()
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
const unsafeDecodedReference = (s: string) =>
  /[?#%\\]/.test(s) || [...s].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127);
export function safeLink(s: string) {
  if (!/^https:\/\/[a-z0-9.-]+(\/[a-z0-9_./@%~-]*)?$/i.test(s)) return false;
  try {
    const u = new URL(s);
    const decoded = decodeURIComponent(s);
    return (
      !u.username &&
      !u.password &&
      !u.search &&
      !u.hash &&
      !unsafeDecodedReference(decoded) &&
      !sensitive(s) &&
      !sensitive(decoded)
    );
  } catch {
    return false;
  }
}
// Never repeat secret-looking or encoded evidence in the visible board.
export function referenceText(s: string) {
  try {
    const decoded = decodeURIComponent(s);
    if (sensitive(s) || sensitive(decoded) || unsafeDecodedReference(decoded))
      return "Evidence link withheld. Review a plain HTTPS reference in the editor.";
    return s;
  } catch {
    return "Evidence link withheld. Review a plain HTTPS reference in the editor.";
  }
}
export const sensitive = (s: string) =>
  /(?:gh[pousr]_|github_pat_|sk[-_](?:live|test|proj)[-_]|AKIA[A-Z0-9]{16}|BEGIN .*PRIVATE KEY|bearer\s+|(?:password|token|secret|api.?key|recovery.code)\s*[:=]|eyJ[\w-]+\.|[a-z]+:\/\/[^/\s]+@|https?:\/\/\S*[?#]\S+=|[a-z0-9_-]{54,})/i.test(
    s,
  );
export function draft(p: Project, type: Kind, user: string): Entry {
  const [section, kind] = formats[type];
  return {
    project: p.id,
    section,
    kind,
    title: "",
    body: "",
    reference: "",
    topic: type === "Task" ? "" : type,
    status: type === "Blocker" ? "Blocked" : "To do",
    assignee: p.rights[section] === 4 ? null : user,
    due: null,
  };
}
export function classify(e: Entry) {
  if (e.kind === "Issue") return "Blocker";
  if (e.kind === "Action" && e.topic === "Checkpoint") return "Checkpoint";
  if (
    e.kind === "Integration" &&
    ["Migration", "Deployment", "Pull request"].includes(e.topic)
  )
    return e.topic;
  return e.kind;
}
export const blocked = (e: Entry) =>
  e.status === "Blocked" || (e.kind === "Issue" && e.status !== "Done");
export function duplicate(e: Entry, d: Desk) {
  const title = token(e.title);
  return (
    !!title &&
    (d.entries.some(
      (x) =>
        x.project === e.project &&
        (!e.id || x.id !== e.id) &&
        x.kind === e.kind &&
        (x.kind !== "Integration" || x.topic === e.topic) &&
        token(x.title) === title,
    ) ||
      (e.kind === "Task" &&
        d.existing?.some(
          (x) =>
            x.project === e.project &&
            ["Task", "Operations"].includes(x.kind) &&
            token(x.title) === title,
        )))
  );
}
export function assetKey(area: string, value: string) {
  let v = value.trim().toLowerCase();
  if (area === "Repository")
    v = v
      .replace(/^https?:\/\/(www\.)?github\.com\//, "")
      .replace(/\/$/, "")
      .replace(/\.git$/, "");
  if (area === "Domain")
    v = v
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .split("/")[0]
      .replace(/\.$/, "");
  return v;
}
export function assetMatch(assets: Asset[], asset: Asset) {
  const value = (a: Asset) =>
    assetKey(
      a.area,
      a.area === "Repository" ? a.details.url || a.name : a.name,
    );
  return assets.filter(
    (x) =>
      (!asset.id || x.id !== asset.id) &&
      x.area === asset.area &&
      x.state !== "Archived" &&
      (x.project === asset.project ||
        ["Repository", "Domain"].includes(x.area)) &&
      (value(x) === value(asset) ||
        (x.project === asset.project &&
          x.name.trim().toLowerCase() === asset.name.trim().toLowerCase())),
  );
}
const clean = z
  .string()
  .max(3000)
  .refine((s) => !sensitive(s));
const item = z
  .object({
    id: z.string().regex(/^[\w-]{1,36}$/),
    title: clean.refine((v) => !!v.trim() && v.length <= 200),
    type: z.enum([
      "Task",
      "Blocker",
      "Checkpoint",
      "Note",
      "Migration",
      "Deployment",
      "Pull request",
      "Domain",
      "Repository",
      "Email",
      "Hosting",
      "Logo",
      "Media",
      "Social",
      "Credential",
    ]),
    state: z.enum(["To do", "In progress", "Done"]),
    detail: clean,
    owner: clean,
    link: z
      .string()
      .max(500)
      .refine((v) => !v || (safeLink(v) && !sensitive(v))),
    asset: z.string().max(36).optional(),
    checked: z
      .string()
      .regex(/^(\d{4}-\d\d-\d\d)?$/)
      .optional(),
  })
  .strict()
  .refine(
    (i) =>
      i.type !== "Credential" ||
      (!i.link &&
        !i.owner &&
        !i.detail &&
        !i.asset &&
        !i.checked &&
        [
          "GitHub",
          "DNS",
          "Hosting",
          "Mailbox",
          "Database",
          "Payments",
          "Social",
        ].includes(i.title)),
  );
const source = z
  .object({
    id: z.string().regex(/^[\w-]{1,36}$/),
    name: clean,
    category: clean,
    owner: clean,
    notes: clean,
    status: clean,
    items: z.array(item).max(1500),
  })
  .strict();
export type Source = z.infer<typeof source>;
export type SourceItem = z.infer<typeof item>;
export function parseSite(input: string) {
  if (input.length > 5000000) throw Error("File too large");
  const projects = z
    .object({ projects: z.array(source).min(1).max(600) })
    .parse(JSON.parse(input)).projects;
  if (
    new Set(projects.map((p) => p.id)).size !== projects.length ||
    projects.some(
      (p) =>
        !p.name.trim() ||
        new Set(p.items.map((i) => i.id)).size !== p.items.length,
    )
  )
    throw Error("Check source identities");
  return projects;
}
// Review each source repository separately. A union of target IDs alone
// cannot distinguish a full match from a partially matched source.
export function repositoryReview(p: Source, assets: Asset[]) {
  return p.items
    .filter((i) => i.type === "Repository")
    .map((i) => {
      const key = i.link && safeLink(i.link) ? assetKey(i.type, i.link) : "";
      const ids = key
        ? [...new Set(
            assets
              .filter(
                (a) =>
                  a.project &&
                  a.area === "Repository" &&
                  a.state !== "Archived" &&
                  assetKey(a.area, a.details.url || a.name) === key,
              )
              .map((a) => a.project!),
          )].sort()
        : [];
      return { id: i.id, title: i.title, link: i.link, ids };
    });
}
export function targetIds(p: Source, assets: Asset[]) {
  return [...new Set(repositoryReview(p, assets).flatMap((r) => r.ids))].sort();
}
export function prepare(
  row: SourceItem,
  p: Project,
  source: Source,
): Entry | Asset | null {
  const stamp = ["Site review", source.id, row.id].join(" / ");
  const details = [
    row.detail,
    row.link.includes("@") ? row.link : "",
    "Source status · " + row.state,
    row.checked ? "Source check · " + row.checked : "",
    row.owner ? "Reported owner · " + row.owner : "",
    stamp,
  ]
    .filter(Boolean)
    .join("\n");
  if (row.type === "Credential") return null;
  if (kinds.includes(row.type as Kind)) {
    const e = draft(p, row.type as Kind, "");
    return {
      ...e,
      assignee: null,
      title: row.title,
      body: details,
      reference: row.link,
      status:
        row.type === "Blocker" && row.state !== "Done"
          ? "Blocked"
          : row.state === "Done"
            ? "Review"
            : row.state,
    };
  }
  const area = ["Media", "Logo"].includes(row.type) ? "Brand" : row.type;
  return {
    area,
    name: row.title,
    project: p.id,
    state: "Draft",
    due: null,
    details: {
      notes: details,
      ...(row.link && !row.link.includes("@") ? { url: row.link } : {}),
      ...(area === "Brand" ? { kind: row.type } : {}),
    },
  };
}

const levels = ["Hidden", "read", "assigned", "edit", "manage"];
export function fileLevel(d: Desk, person: string, pid: string, area: string) {
  return levels[
    Math.max(
      0,
      ...d.grants
        .filter(
          (g) =>
            g.person === person &&
            (!g.project || g.project === pid) &&
            [area, "*"].includes(g.section),
        )
        .map((g) => levels.indexOf(g.permission)),
    )
  ];
}
export function assetLevel(
  register: Register,
  person: string,
  pid: string,
  area: string,
) {
  if (area === "Account") return "hidden";
  return (
    register.grants
      .filter(
        (g) =>
          g.person === person &&
          (!g.project || g.project === pid) &&
          [area, "*"].includes(g.area),
      )
      .sort(
        (a, b) =>
          Number(!!b.project) - Number(!!a.project) ||
          Number(b.area !== "*") - Number(a.area !== "*"),
      )[0]?.mode || "hidden"
  );
}

export const statusMap: Record<string, string> = {
  backlog: "To do",
  in_progress: "In progress",
  blocked: "Blocked",
  testing: "Review",
  ready: "Review",
  done: "Done",
};
