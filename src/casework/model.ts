import { library } from "./catalogue";
import { supabase } from "@/integrations/supabase/client";
export const sections = {
  Work: ["Task", "Issue", "Note", "Message", "Action"],
  Correspondence: [
    "Email draft",
    "Inbound record",
    "Outbound record",
    "Email template",
  ],
  Brand: ["Logo", "Slogan", "Brand guide", "Content brief"],
  Connections: ["Integration"],
  Renewals: ["Renewal"],
  "AI briefs": ["AI request"],
};
export const stages = ["To do", "In progress", "Blocked", "Review", "Done"];
import { checks } from "./checks";
export const briefs: Record<string, string> = {
  ...library,
  ...checks,
  "Email accounts":
    "Inventory team mailboxes and aliases. Confirm ownership, reply address, delegation and sample delivery. Exclude personal inboxes.",
  "Meta & WhatsApp":
    "Record business portfolio, WABA reference, masked sender, display name, templates, ownership and verification gaps. Do not migrate numbers.",
  Twilio:
    "Confirm region, use case, subaccount label, masked sender, consent and outstanding verification.",
  "Social media":
    "Check Facebook, Instagram, LinkedIn, TikTok, YouTube and other agreed profiles. Record handles, branding gaps and delegated permissions.",
  "Google Business":
    "Check location eligibility, duplicate listings, opening hours, website, manager access and review queue.",
  SEO: "Check Search Console, sitemap, canonical URLs, indexing, titles, local terms, analytics and priority fixes.",
  Marketing:
    "Define audience, offer, CTA, channels, schedule, approval and measurement.",
  Sales:
    "Record pipeline stage, accountable person and next follow-up using CRM references.",
  Blog: "Supply keyword, outline, sources, internal links, draft and editorial sign-off.",
  "Media posts":
    "Prepare captions, creative brief, aspect ratios, accessibility text, rights and approval date.",
  Branding:
    "Verify trading name, slogan, logo variants, colours, fonts and approved asset references.",
  Domains:
    "Record domain, registrar, DNS owner, renewal date, auto-renew setting and escalation contact.",
  Resend:
    "Check sender domain, SPF, DKIM, DMARC, return path, templates, bounces and delivery trace.",
  Render:
    "Identify service, environment, region, health check, deployment owner and missing configuration names.",
  "API connections":
    "List provider, purpose, environment, required scopes, callback, test result, evidence and next owner. Never paste credentials.",
  "AI & development":
    "Choose OpenAI, Claude, GitHub, Runway or another MCP tool. Define goal, permitted inputs, cost ceiling, reviewer and expected output. No automatic execution.",
};
export type Project = {
  id: string;
  name: string;
  code: string;
  territory: string;
  rights: Record<string, number>;
};
export type Entry = {
  id?: string;
  revision?: number;
  project: string;
  section: string;
  kind: string;
  title: string;
  body: string;
  reference: string;
  topic: string;
  status: string;
  assignee: string | null;
  due: string | null;
  actor?: string;
  changed?: string;
};
export type Grant = {
  id: string;
  project: string | null;
  section: string;
  person: string;
  permission: string;
};
export type Desk = {
  archived?: string[];
  jobs?: {
    entry: string;
    provider: string;
    state: string;
    receipt: string;
    recipient: string;
  }[];
  admin: boolean;
  mfa: boolean;
  projects: Project[];
  entries: Entry[];
  existing?: {
    project: string;
    id: string;
    kind: string;
    title: string;
    state: string;
    due: string;
    detail: string;
  }[];
  sources?: { id: string; title: string; workspace: string; project: string }[];
  people: { id: string; name: string; email?: string }[];
  grants: Grant[];
  history: Record<string, string>[];
};
export function urgent(e: Entry, day: string) {
  return (
    e.status !== "Done" &&
    (["Blocked", "Review"].includes(e.status) || (!!e.due && e.due <= day))
  );
}
export function blank(project: Project, user: string): Entry {
  const section = Object.keys(sections).find((k) => project.rights[k] >= 3);
  return {
    project: project.id,
    section,
    kind: sections[section][0],
    title: "",
    topic: "",
    body: "",
    reference: "",
    status: "To do",
    due: null,
    assignee: user,
  };
}
// Supabase's generated client types predate the pending migration.
type RPC = (
  name:
    | "compass_dispatches"
    | "compass_approve"
    | "compass_launch"
    | "compass_link"
    | "compass_staff_only"
    | "compass_restrict"
    | "compass_desk"
    | "compass_assets"
    | "compass_trash"
    | "compass_purge_empty"
    | "compass_documents"
    | "compass_save"
    | "compass_grant"
    | "compass_import"
    | "compass_pack",
  args: Record<string, unknown>,
) => Promise<{
  data: unknown;
  error: { message: string; code?: string } | null;
}>;
export async function rpc(...args: Parameters<RPC>) {
  const { data, error } = await (supabase.rpc.bind(supabase) as RPC)(...args);
  if (error)
    throw Object.assign(new Error(error.message), { code: error.code });
  return data;
}
