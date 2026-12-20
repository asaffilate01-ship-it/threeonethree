import { handbookSteps } from "./handbookSteps";
import type { Entry } from "./model";
import { dayPlus } from "./report";

type Step = [string, number, string, string];
export const packs: Record<string, Step[]> = {
  "Project • day 0–1,000": [
    [
      "brief",
      0,
      "Write the project brief",
      "Problem and evidence | Proposed solution and customer outcome | Sponsor, owner and budget | Business model (B2B, B2C, B2B2C, marketplace or internal) | Buyer, user and supplier personas | Success measure and stop condition",
    ],
    [
      "names",
      1,
      "Shortlist three possible names",
      "Name, spelling, pronunciation and meaning in each language | Parent, sub-brands and alternative names | Domains, store names and social handles | Existing projects or conflicts | Owner decision",
    ],
    [
      "markets",
      2,
      "Define countries served",
      "Launch countries versus future markets | Exclusions and service radius | Legal entity, jurisdiction and local reviewer | Languages, currencies, taxes and time zones | Local support hours",
    ],
    [
      "research",
      4,
      "Validate demand",
      "Interview notes with permission | Competitors and pricing | Differentiator | Evidence of willingness to pay | Pilot criteria",
    ],
    [
      "offer",
      7,
      "Define offer and economics",
      "Products and services | Packages, commission and trial | Unit costs and margin | Payment, cancellation, refund and dispute rules | Finance sign-off",
    ],
    [
      "brand",
      10,
      "Approve brand and rights brief",
      "Brand ID and assets | Complete Brand kit for each brand | UK, Pakistan, EU and USA trademark applicability | Adviser review and evidence | Domain and handle owner",
    ],
    [
      "scope",
      14,
      "Map the minimum launch journey",
      "Visitor to first value | Staff, supplier and customer permissions | Web, mobile, PWA, iOS and Android scope | Accessibility and language tests | Acceptance criteria and dependencies",
    ],
    [
      "risk",
      18,
      "Complete country and risk review",
      "Local adviser and outstanding issues | Contracts, licences, insurance and data handling | Retention, opt-outs and deletion | Complaints and escalation | Approved policy versions",
    ],
    [
      "systems",
      21,
      "Commission service connections",
      "DNS, website and renewals | Mailboxes and reply tests | Google, Meta, WhatsApp, Twilio, Resend, hosting and APIs | Environment, custodian, failure test, cost cap and rollback | No keys",
    ],
    [
      "catalogue",
      25,
      "Prepare supply and support",
      "Supplier selection criteria | Assigned onboarding cases | Catalogue quality checks | Support channels and escalation cover | Training owners",
    ],
    [
      "qa",
      30,
      "Run end-to-end rehearsal",
      "Test users and devices | Sign-up, purchase or booking, fulfilment and reconciliation | Cancellation, refund and failed connection | Role denial, audit, backup and recovery evidence",
    ],
    [
      "pilot",
      40,
      "Train a restricted pilot",
      "Approved pilot list | Complete role-based training | First successful outcome | Problems, owner and retest | Participant feedback",
    ],
    [
      "release",
      45,
      "Record launch decision",
      "Open blockers and severity | Named support, rollback and incident leads | Evidence for go or hold | Owner decision, scope and time | No automatic publication",
    ],
    [
      "campaign",
      46,
      "Prepare launch campaign",
      "Audience and approved channels | Sales pipeline | Complete Campaign pack | SEO and directories | Attribution and cost limits",
    ],
    [
      "first",
      52,
      "Review first week",
      "Activation and failed journeys | Complaints and response times | Supplier availability | Urgent defects and remedies",
    ],
    [
      "growth",
      75,
      "Review adoption and revenue",
      "Leads to paying customers | Repeat use, churn and onboarding gaps | Acquisition cost and margin | Actions and owners",
    ],
    [
      "hundred",
      100,
      "Decide whether to expand",
      "Pilot results versus goals | Training gaps | Capacity and risk | Document continue, change or stop decision",
    ],
    [
      "half",
      180,
      "Review operations",
      "Access and supplier rechecks | Service quality | Recovery exercise | Overdue renewals | Staff refresher results",
    ],
    [
      "year",
      365,
      "Annual business review",
      "Accounts and contracts | Domain, trademark, insurance and renewal calendar | Security and retention review | New budget and targets",
    ],
    [
      "scale",
      540,
      "Assess new markets",
      "Local demand, owner, languages and pricing | Duplicate brand review | Fresh compliance and support capacity checks | Expansion decision",
    ],
    [
      "second",
      730,
      "Review year two",
      "Retention and profitability | Supplier performance | Contract options | Platform upgrades and handover rehearsal",
    ],
    [
      "exit",
      900,
      "Prepare continuity and exit plan",
      "Successor and role cover | Export and restore evidence | Supplier, customer and contract exit procedures | Access removal and data disposition",
    ],
    [
      "thousand",
      1000,
      "Decide the next operating cycle",
      "Results against baseline | Active obligations and unresolved cases | Reinvest, maintain, transfer or retire | Signed decision and next review date",
    ],
  ],
  "Brand kit": [
    [
      "id",
      0,
      "Register brand identity",
      "Unique brand ID | Parent and trading names | Sub-brand relationship | Countries and owner | Audience and positioning",
    ],
    [
      "voice",
      1,
      "Draft slogans and messaging",
      "Three slogans and rationale | Short and long descriptions | Tone, spelling, translations and claims evidence | Selected version",
    ],
    [
      "logo",
      3,
      "Collect logo masters",
      "Approved SVG and PNG references | Wordmark, icon, dark, light, mono and transparent versions | App icon and favicon | Designer, licence and version",
    ],
    [
      "guide",
      4,
      "Build brand guide",
      "Colour values and contrast | Fonts and licences | Spacing, imagery and prohibited use | Email signature, stationery and social templates",
    ],
    [
      "rights",
      5,
      "Check rights and handover",
      "Asset permissions and expiry | Use Trademarks in Set up for each mark | Owner sign-off | Approved folder and obsolete versions",
    ],
  ],
  Campaign: [
    [
      "plan",
      0,
      "Write campaign brief",
      "Audience and territory | Offer and proof | Objective, budget ceiling, call to action and landing URL | Channel owner and approvals",
    ],
    [
      "video",
      2,
      "Prepare social videos",
      "Hook, script and storyboard | Vertical reel, square cut and horizontal master | Captions, transcript and thumbnail | Music, talent, consent and usage rights",
    ],
    [
      "poster",
      3,
      "Prepare social posters",
      "Feed, story and carousel sizes | Brand ID, price, terms and dates | Alt text and translated copy | Proof on mobile",
    ],
    [
      "print",
      4,
      "Prepare flyers and print posters",
      "Size, bleed and print-ready proof | Contact and tested QR destination | Quantity, distribution plan and quote | Approval before print",
    ],
    [
      "seo",
      5,
      "Prepare search and editorial content",
      "Keyword cluster, local terms and competitor gap | Page, metadata, blog and internal links | Directory and business listing eligibility | Search performance baseline",
    ],
    [
      "calendar",
      6,
      "Submit publishing calendar",
      "Post copy, asset version, audience and timing | Email, WhatsApp and social permissions | Tracking links and reply owner | Separate approval per channel",
    ],
    [
      "measure",
      14,
      "Report campaign outcomes",
      "Published links and spend | Reach, qualified leads, sales and cost per acquisition | Feedback and next experiment",
    ],
  ],
  "Sales opportunity": [
    [
      "qualify",
      0,
      "Qualify the enquiry",
      "Lead reference and source | Permitted contact route and preferences | Need, authority, timing and budget | Assigned owner and next step",
    ],
    [
      "demo",
      2,
      "Prepare discovery and demo",
      "Customer goals | Demo scenario and objections | Agreed outcomes and follow-up date",
    ],
    [
      "quote",
      4,
      "Prepare commercial proposal",
      "Scope and exclusions | Pricing, discount authority and expiry | Approval reference before sending",
    ],
    [
      "follow",
      7,
      "Review opportunity",
      "Latest response | Next permitted follow-up or do not contact | Expected value and stage | Blocker or loss reason",
    ],
    [
      "handover",
      14,
      "Record outcome and handover",
      "Won, lost or deferred | Contract status and authorised terms | Billing owner | Customer onboarding case and next review",
    ],
  ],
  "Supplier onboarding": [
    [
      "identity",
      0,
      "Confirm supplier identity",
      "Legal and trading names | Entity type, registration jurisdiction and company reference | Registered and operating addresses via secure profile | Branches and signatory authority",
    ],
    [
      "contacts",
      1,
      "Map operational contacts",
      "Named role references for management, operations, billing and urgent cover | Approved phone and email directory reference | Preferred channel, language and hours",
    ],
    [
      "kyc",
      2,
      "Track verification",
      "Risk reviewer and applicable KYC or business checks | Beneficial owner checks if required | Secure provider reference, status, exceptions and review date | Never collect IDs here",
    ],
    [
      "bank",
      3,
      "Check payout readiness",
      "Secure hosted bank onboarding status | Currency, payee match status and finance approver | Verify changes separately via trusted contact | Never enter bank numbers here",
    ],
    [
      "terms",
      4,
      "Check contracts and cover",
      "Accepted agreement version and signatory | Commission, settlement and dispute terms | Applicable insurance, certificates and licence expiry | Renewal owner",
    ],
    [
      "products",
      5,
      "Prepare products and services",
      "Names, SKU or service codes, descriptions and categories | Options, dimensions, prices, tax and restrictions | Stock, lead time and cancellation policy",
    ],
    [
      "photos",
      6,
      "Review supplier photos",
      "Logo, cover, premises, team or product photos | Rights, consent, crops and captions | Exclude personal details and sensitive backgrounds",
    ],
    [
      "hours",
      7,
      "Set availability and coverage",
      "Location and time zone | Opening hours, breaks, holidays and cut-offs | Delivery zones, appointments, capacity and emergency closure",
    ],
    [
      "test",
      9,
      "Rehearse fulfilment",
      "Test request to completion | Decline, reschedule, refund and unavailable scenarios | Notification, reconciliation and support evidence",
    ],
    [
      "approve",
      10,
      "Request supplier decision",
      "Outstanding checks | Role training and competence | Named approver, decision, restrictions and recheck date | Separate activation approval",
    ],
  ],
  "Business training": [
    [
      "setup",
      0,
      "Prepare business induction",
      "Business goals, locations and roles | Authorised staff roster reference | Access and MFA test | Accessible training materials and language",
    ],
    [
      "train",
      1,
      "Demonstrate daily operations",
      "Sign in, manage availability, edit catalogue, handle a transaction and issue | Demonstrate reporting, escalation and safe sign-out",
    ],
    [
      "practice",
      2,
      "Assess independent performance",
      "Trainee completes normal and failed workflow unaided | Record observed steps, errors, retraining and retest | Trainer and outcome",
    ],
    [
      "support",
      7,
      "Review first live week",
      "First outcome and support cases | Knowledge base gaps | Refresher booking and escalation contacts",
    ],
    [
      "month",
      30,
      "Confirm business adoption",
      "Active users, usage and quality | Manager feedback and sign-off | Training version and next review",
    ],
  ],
  "Customer training": [
    [
      "welcome",
      0,
      "Prepare accessible welcome",
      "Approved account and language | Sign-in and recovery | Privacy choices and accessibility needs | Quick-start guide and captioned walkthrough",
    ],
    [
      "first",
      1,
      "Guide the first outcome",
      "Demonstrate in a test account | Customer repeats task independently | Confirmation, receipt or report | Record success or support need",
    ],
    [
      "issues",
      2,
      "Practise changes and help",
      "Change details, cancel or correct | Failed payment or service issue | Locate help, complaints and account controls | Confirm understanding",
    ],
    [
      "check",
      7,
      "Check satisfaction",
      "Approved follow-up route | Adoption, barriers and feedback | Support case, resolution and next contact",
    ],
    [
      "retain",
      30,
      "Review retention or exit",
      "Usage versus goal | Renewal choices | Account closure, permitted export and offboarding route",
    ],
  ],
  ...handbookSteps,
  "Case intake": [
    [
      "scope",
      0,
      "Agree the onboarding brief",
      "Project and case type | Country, language and time zone | Required products or services | Expected outcome, owner and target date",
    ],
    [
      "access",
      0,
      "Confirm contact and access needs",
      "Approved contact route and permissions | Account owner and minimum access | Accessibility needs | Applicable verification status and secure reference only",
    ],
    [
      "review",
      1,
      "Record project-specific requirements",
      "Service, location or sector checks | Evidence reference and reviewer | Record reasons for exclusions | Escalate unresolved dependencies before activation",
    ],
    [
      "handover",
      30,
      "Review onboarding and handover",
      "Confirm training outcomes and outstanding issues | Owner decision and support route | Next review, renewal or exit date",
    ],
  ],
  MotoResQ: [
    [
      "fleet",
      0,
      "Review recovery capabilities",
      "Operator and dispatch team | Service types, vehicle classes, equipment and limits | Applicable driver, vehicle, insurance and inspection status",
    ],
    [
      "coverage",
      1,
      "Test dispatch and pricing",
      "Radius and postcode coverage | Out-of-hours rates, mileage, callout and extras | Availability, GPS consent, ETA and fallback",
    ],
    [
      "driver",
      2,
      "Train operator and driver",
      "Accept or decline a test job | Arrival, safe escalation, recovery evidence and completion | Practise cancellation, disputed charge and payout query",
    ],
    [
      "motorist",
      3,
      "Train motorist support",
      "Location or manual pickup, vehicle and problem | Confirm quote, tracking and handover | Demonstrate help and emergency escalation",
    ],
  ],
  Haccora: [
    [
      "site",
      0,
      "Map food premises",
      "Branch, manager and shift roles | Zones, equipment and asset identifiers | Supplier and traceability references",
    ],
    [
      "controls",
      1,
      "Configure approved site checks",
      "Responsible specialist and approved limits | Temperature logs, cleaning, stock and expiry | Corrective actions and escalation contacts",
    ],
    [
      "shift",
      2,
      "Train frontline team",
      "Scan an asset, enter a reading, report an exception and document the action | Show shift handover and missed-check process",
    ],
    [
      "audit",
      3,
      "Train site administrator",
      "Review failed checks, verify corrections and retrieve audit evidence | Practise permissions and an inspection report",
    ],
  ],
  Dishbee: [
    [
      "venue",
      0,
      "Check restaurant details",
      "Outlet location, contact route and collection point | Applicable registration and hygiene references | Delivery zones, fees and opening hours",
    ],
    [
      "menu",
      1,
      "Verify menu with merchant",
      "Items, variants, prices, modifiers and photos | Merchant-approved ingredients, allergen data and dietary claims | Stock and timed menus",
    ],
    [
      "kitchen",
      2,
      "Train kitchen and dispatch",
      "Test order, printer or kitchen screen, prep time and handover | Sold-out changes, rejected orders, delays and refund escalation",
    ],
    [
      "diner",
      3,
      "Train customer support",
      "Address, collection or delivery, options and order status | Show how to raise an allergen question with merchant, report missing items and request help",
    ],
  ],
};
export const routes = new Map([
  [
    "Supplier setup and training",
    ["Case intake", "Supplier onboarding", "Business training"],
  ],
  ["Business client onboarding", ["Case intake", "Business training"]],
  ["Customer onboarding", ["Case intake", "Customer training"]],
]);
export const industries = new Map([
  ["MotoResQ", "Roadside recovery"],
  ["Haccora", "Food safety"],
  ["Dishbee", "Restaurant orders"],
]);
export function checklistNames(name: string) {
  return routes.get(name) ?? [name];
}
export function tasksFor(
  pack: string,
  ref: string,
  date: string,
  project: string,
  assignee: string | null,
): Entry[] {
  if (routes.has(pack))
    return checklistNames(pack)
      .flatMap((name) => tasksFor(name, ref, date, project, assignee))
      .sort((a, b) => (a.due ?? "").localeCompare(b.due ?? ""));
  const code = ref.trim().toUpperCase();
  if (
    !/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(code) ||
    !Object.prototype.hasOwnProperty.call(packs, pack) ||
    !/^\d{4}-\d\d-\d\d$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    dayPlus(date, 0) !== date ||
    Number(date.slice(0, 4)) > 9996
  )
    return [];
  return packs[pack].map(([id, offset, title, fields]) => ({
    project,
    kind: "Task",
    section: "Work",
    topic: "LC/" + pack.split(" ")[0] + "/" + code + "/" + id,
    title: code + " · " + title,
    body:
      pack +
      " · " +
      code +
      " · Day " +
      offset +
      "\n" +
      fields
        .split(" | ")
        .map((x) => "• " + x)
        .join("\n") +
      "\n\nRecord outcome, blocker, reviewer and next action. Use redacted references only. Do not enter credentials, identity documents or bank details. Separate approval is required for external actions.",
    reference: "",
    status: "To do",
    due: dayPlus(date, offset),
    assignee,
  }));
}
