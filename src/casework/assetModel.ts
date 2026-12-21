export const categories: Record<string, string[]> = {
  Account: [
    "provider",
    "holder",
    "login",
    "portal",
    "vault",
    "payment",
    "plan",
  ],
  Domain: ["provider", "dns", "purchased", "renewal", "ssl", "url"],
  Hosting: [
    "provider",
    "kind",
    "environment",
    "region",
    "plan",
    "url",
    "repository",
    "branch",
    "database",
    "backup",
    "lastBackup",
    "start",
    "ssl",
  ],
  Email: [
    "provider",
    "kind",
    "domain",
    "purpose",
    "delegate",
    "forwarding",
    "imap",
    "smtp",
    "storage",
    "signature",
    "spf",
    "dkim",
    "dmarc",
    "sent",
    "received",
  ],
  Repository: ["url", "branch", "environment"],
  Social: ["provider", "url", "purpose"],
  Provider: [
    "provider",
    "kind",
    "domain",
    "plan",
    "url",
    "environment",
    "spf",
    "dkim",
    "dmarc",
  ],
  Brand: ["kind", "url", "purpose"],
  Certificate: ["provider", "domain", "start", "renewal"],
  Subscription: ["provider", "plan", "url", "renewal"],
  App: ["provider", "kind", "environment", "url", "repository"],
  Trademark: ["kind", "region", "holderName", "start", "url"],
};
export const labels: Record<string, string> = {
  holder: "Account holder",
  holderName: "Registered owner",
  login: "Login email",
  portal: "Provider portal",
  vault: "Vault item reference only",
  payment: "Card last four digits",
  dns: "DNS host",
  purchased: "Purchase date",
  renewal: "Auto-renewal",
  price: "Cost (£)",
  responsible: "Responsible person",
  kind: "Type",
  url: "Website or file URL",
  lastBackup: "Last successful backup",
  backup: "Backup schedule",
  ssl: "SSL expiry",
  imap: "IMAP host and port",
  smtp: "SMTP host and port",
  delegate: "Delegated access",
  forwarding: "Forwarding destination",
  storage: "Storage allowance",
  signature: "Signature or template reference",
  spf: "SPF",
  dkim: "DKIM",
  dmarc: "DMARC",
  sent: "Sending test",
  received: "Receiving test",
  evidence: "Evidence URL",
  verified: "Last checked",
  start: "Start date",
  status: "Service status",
};
export const choices: Record<string, string[]> = {
  renewal: ["Automatic", "Manual"],
  billing: ["Monthly", "Annual", "One-off"],
  status: ["Planned", "Active", "Suspended", "Expired", "Retired"],
  environment: ["Production", "Staging", "Development", "Test"],
};
for (const k of ["spf", "dkim", "dmarc", "sent", "received"])
  choices[k] = ["Passed", "Failed", "Pending"];
export const dates = ["verified", "start", "purchased", "ssl", "lastBackup"];
export type Asset = {
  id?: string;
  revision?: number;
  name: string;
  area: string;
  project: string | null;
  account_id?: string | null;
  assignee?: string | null;
  state: string;
  details: Record<string, string>;
  due: string | null;
  mine?: boolean;
  changed?: string;
  files?: { id: string; filename: string }[];
};
export type AccessRule = {
  person: string;
  project: string | null;
  area: string;
  mode: string;
};
export type Register = {
  admin: boolean;
  projects: {
    name: string;
    code: string;
    id: string;
    rights: Record<string, string>;
  }[];
  items: Asset[];
  grants: AccessRule[];
  staff: string[];
};
export function reminder(row: Asset, today: string) {
  if (row.state === "Archived") return "";
  const next = [row.due, row.details.ssl]
    .filter((x): x is string => !!x)
    .sort()[0];
  if (!next) return "";
  const days = Math.round((Date.parse(next) - Date.parse(today)) / 86400000);
  if (days < 0) return "Overdue";
  if (!days) return "Due today";
  const band = [1, 7, 14, 30, 60, 90].find((n) => days <= n);
  return band ? "Due within " + band + (band === 1 ? " day" : " days") : "";
}
export function cost(row: Asset) {
  const { price, billing } = row.details;
  return row.state === "Archived" || !price
    ? 0
    : Number(price) *
        (billing === "Annual" ? 1 : billing === "Monthly" ? 12 : 0);
}
export function gaps(row: Asset) {
  const needed: Record<string, string[]> = {
    Account: ["provider", "holder", "login"],
    Domain: ["provider", "dns"],
    Hosting: ["provider", "environment"],
    Email: ["provider", "kind"],
    Repository: ["url"],
    Brand: ["url"],
  };
  return [
    ...(needed[row.area] ||
      ["provider"].filter(() => categories[row.area]?.includes("provider"))),
    "responsible",
    "verified",
  ]
    .filter((k) => !row.details[k])
    .map((k) =>
      row.area === "Domain" && k === "provider" ? "registrar" : labels[k] || k,
    )
    .concat(
      !row.due && ["Domain", "Certificate", "Subscription"].includes(row.area)
        ? ["renewal date"]
        : [],
    );
}
