import { marks, markBrief, reviewKey } from "./marks";
import type { Entry } from "./model";

export const weights = {
  Development: 20,
  Infrastructure: 10,
  Mobile: 10,
  Security: 15,
  Integrations: 10,
  Compliance: 10,
  Marketing: 10,
  Finance: 5,
  Support: 5,
  Branding: 5,
};
export type Area = keyof typeof weights;
// Each pipe separates independent, assignable checks. Keep titles stable for pack retries.
const modules: [Area, string, string, string][] = [
  [
    "Branding",
    "Identity",
    "Record the approved reference and rights holder",
    "Confirm trading name|Check legal owner|Verify public spelling|Record territory variants|Approve slogan|Collect vector logo|Collect transparent logo|Check favicon|Approve colour palette|Document typography licences",
  ],
  [
    "Development",
    "Business model",
    "Link the decision and its supporting research",
    "Define target customer|Identify paying customer|Describe core problem|Validate proposition|Compare competitors|Record market assumptions|Assess launch risk|Define success measures|Agree pilot cohort|Approve business case",
  ],
  [
    "Development",
    "Engineering",
    "Attach revision, accountable reviewer and test result",
    "Confirm repository owner|Map default branch|Review outstanding pull requests|Check failing CI jobs|Review release notes|Reconcile migrations|Check environment parity|Confirm feature flags|Verify rollback plan|Record production revision",
  ],
  [
    "Development",
    "Quality",
    "Record tested platform, expected behaviour and actual outcome",
    "Test registration|Test password recovery|Test onboarding|Test primary journey|Check empty states|Check retry after failure|Check keyboard navigation|Check screen reader labels|Check 200 percent zoom|Retest resolved defects",
  ],
  [
    "Mobile",
    "App delivery",
    "Record platform, version, device and build evidence",
    "Verify application identifier|Check native permissions|Test deep links|Verify secure session storage|Test mobile MFA return|Check keyboard overlap|Check offline recovery|Test upgrade path|Check mobile crash logs|Confirm distribution channel",
  ],
  [
    "Mobile",
    "Stores",
    "Attach listing or private distribution reference and reviewer",
    "Prepare iOS screenshots|Prepare Android screenshots|Review store keywords|Verify support address|Check Apple privacy declarations|Check Play data safety|Verify age ratings|Confirm TestFlight installation|Confirm Play test installation|Record store review outcome",
  ],
  [
    "Infrastructure",
    "Domains and hosting",
    "Record provider, expiry date and responsible owner",
    "Verify domain registrant|Confirm registrar access|Check auto renewal|Verify DNS ownership|Review DNS records|Check TLS expiry|Confirm canonical host|Verify redirect rules|Check hosting region|Confirm staging isolation",
  ],
  [
    "Infrastructure",
    "Reliability",
    "Record last observation, recovery owner and next drill",
    "Verify backup schedule|Check last successful backup|Run isolated restore drill|Record recovery time|Confirm recovery point|Test uptime alert|Check error reporting|Verify log retention|Review capacity limits|Test outage communications",
  ],
  [
    "Integrations",
    "Messaging",
    "Attach redacted test receipt and operational contact",
    "Verify mailbox ownership|Check SPF alignment|Check DKIM signature|Review DMARC reports|Test incoming mail|Verify sent folder sync|Review bounce handling|Check WhatsApp sender|Verify SMS callback|Test opt out handling",
  ],
  [
    "Integrations",
    "Providers",
    "Record scopes, environment, test result, cost and renewal",
    "Map login provider|Verify payment provider|Check maps entitlement|Check delivery partner|Verify push provider|Check accounting link|Test CRM handover|Review webhook retries|Verify API quota|Test provider outage handling",
  ],
  [
    "Security",
    "Access",
    "Provide a non-secret evidence reference and review date",
    "Review administrator list|Confirm MFA enrolment|Verify least privilege|Check staff isolation|Verify tenant separation|Test session expiry|Test revoked access|Review recovery custodians|Check service identities|Verify audit attribution",
  ],
  [
    "Security",
    "Incident response",
    "Record severity, remediation owner and retest",
    "Review dependency alerts|Review secret storage|Check key rotation dates|Review file access controls|Check sensitive logging|Confirm incident owner|Verify escalation contacts|Test incident handover|Review incident timeline|Record remediation evidence",
  ],
  [
    "Compliance",
    "Legal",
    "Identify jurisdiction and attach the responsible reviewer’s decision",
    "Confirm company registration|Verify trading disclosures|Check trademark ownership|Review customer terms|Approve privacy notice|Check cookie choices|Verify supplier agreements|Review data transfers|Confirm insurance cover|Review regulatory scope",
  ],
  [
    "Compliance",
    "Data practices",
    "Record policy owner, decision and next review",
    "Map personal data|Document processing purposes|Review lawful basis|Test consent withdrawal|Verify retention schedule|Test deletion workflow|Test data export|Check age restrictions|Review accessibility statement|Record compliance sign off",
  ],
  [
    "Marketing",
    "Search",
    "Record market, relevant public URL and dated measurement",
    "Verify Search Console property|Inspect sitemap status|Test canonical tags|Check index coverage|Review mobile performance|Check structured data|Review page titles|Map internal links|Check redirects|List broken pages",
  ],
  [
    "Marketing",
    "Discovery",
    "Attach listing or query evidence and next action",
    "Research brand queries|Research service queries|Research local intent|Compare competitor queries|Map landing pages|Check local listing eligibility|Review Bing listing|Review Apple listing|Review software directories|Measure organic conversions",
  ],
  [
    "Marketing",
    "Content",
    "Record account owner, publication date and review link",
    "Review Facebook page|Review Instagram profile|Review LinkedIn page|Review TikTok profile|Review YouTube channel|Approve blog calendar|Approve video storyboard|Check usage rights|Schedule approved posts|Review campaign conversion",
  ],
  [
    "Marketing",
    "Sales",
    "Record funnel stage, decision owner and next contact",
    "Define lead sources|Agree qualification rules|Review lead consent|Prepare demonstration|Approve proposal template|Check follow up schedule|Review pipeline value|Record lost deal reasons|Verify customer handover|Review renewal pipeline",
  ],
  [
    "Finance",
    "Commercial",
    "Reference the restricted finance record and period only",
    "Approve price tiers|Review discount rules|Verify trial terms|Check billing currency|Review tax treatment|Test checkout totals|Test refund path|Review failed collections|Reconcile settlement|Review revenue share",
  ],
  [
    "Finance",
    "Unit economics",
    "Record the review period and restricted ledger reference",
    "Reconcile monthly revenue|Check subscription costs|Review hosting spend|Review AI spend|Reconcile messaging costs|Review acquisition cost|Review staffing allocation|Calculate contribution|Estimate break even|Approve next budget",
  ],
  [
    "Support",
    "Customer care",
    "Record queue, response target and verification result",
    "Verify support inbox|Approve response templates|Assign first responder|Set resolution targets|Review unanswered messages|Test complaint escalation|Check refund routing|Review knowledge base|Record customer feedback|Review satisfaction scores",
  ],
  [
    "Support",
    "People",
    "Record responsible manager and non-sensitive completion evidence",
    "Agree project responsibilities|Assign deputy|Verify training completion|Confirm working hours|Review overdue work|Review workload distribution|Test manager approval|Prepare handover notes|Review departed staff access|Confirm offboarding completion",
  ],
  [
    "Development",
    "Shared services",
    "Record reusable service, isolation boundary and owner",
    "Review shared identity|Assess booking reuse|Review notification service|Assess shared document generation|Review translation service|Check design tokens|Assess reporting reuse|Verify shared API version|Confirm change notification|Record fallback service",
  ],
  [
    "Integrations",
    "AI governance",
    "Record permitted inputs, review owner and limits without keys",
    "Define assistant purpose|Verify model access|Review prompt permissions|Confirm redaction rules|Check MCP scope|Set AI spend ceiling|Check human review step|Test rejected request|Verify output retention|Review model quality",
  ],
];
export const categories: Record<string, Area> = {
  "Capacitor setup": "Mobile",
  "iOS build": "Mobile",
  "Android build": "Mobile",
  "App store listings": "Mobile",
  "Connector requirements": "Integrations",
  "Google indexing": "Marketing",
  "Keywords and landing pages": "Marketing",
  "Directory listings": "Marketing",
  "Email accounts": "Integrations",
  "Meta & WhatsApp": "Integrations",
  Twilio: "Integrations",
  "Social media": "Marketing",
  "Google Business": "Marketing",
  SEO: "Marketing",
  Marketing: "Marketing",
  Sales: "Marketing",
  Blog: "Marketing",
  "Media posts": "Marketing",
  Branding: "Branding",
  Domains: "Infrastructure",
  Resend: "Integrations",
  Render: "Infrastructure",
  "API connections": "Integrations",
  "AI & development": "Integrations",
};
export const library: Record<string, string> = {};
export const sectionsByTopic: Record<string, string> = {};
for (const [area, label, instruction, topics] of modules) {
  for (const topic of topics.split("|")) {
    categories[topic] = area;
    sectionsByTopic[topic] = label;
    library[topic] =
      topic +
      ". " +
      instruction +
      ". If blocked, record the reason and next owner. Do not include passwords or private records.";
  }
}
for (const [k, office] of Object.entries(marks)) {
  categories[k] = "Compliance";
  sectionsByTopic[k] = "Trademarks";
  library[k] = office + "\n" + markBrief;
}
export function score(rows: Entry[]) {
  const work = rows.filter(
    (e) =>
      e.section === "Work" &&
      e.kind === "Task" &&
      Object.hasOwnProperty.call(categories, reviewKey(e.topic)),
  );
  const evidence = (e: Entry) => e.status === "Done" && !!e.reference?.trim();
  const breakdown = (Object.keys(weights) as Area[]).flatMap((area) => {
    const relevant = work.filter(
      (e) => categories[reviewKey(e.topic)] === area,
    );
    if (!relevant.length) return [];
    return [
      {
        area,
        total: relevant.length,
        done: relevant.filter(evidence).length,
        weight: weights[area],
      },
    ];
  });
  const denominator = breakdown.reduce((n, x) => n + x.weight, 0);
  const hard = rows.filter(
    (e) =>
      e.status === "Blocked" ||
      (work.includes(e) &&
        (["Security", "Compliance"].includes(categories[reviewKey(e.topic)]) ||
          sectionsByTopic[e.topic] === "Commercial" ||
          e.topic === "Verify payment provider") &&
        !evidence(e)),
  );
  const percent = denominator
    ? Math.floor(
        (breakdown.reduce((n, x) => n + (x.weight * x.done) / x.total, 0) *
          100) /
          denominator,
      )
    : null;
  return {
    breakdown,
    percent,
    hard,
    pending: work.filter((e) => !evidence(e)),
    denominator,
  };
}
