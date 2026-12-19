# Project Compass • Project Files

Source release, 19 December 2026. Project Files is at `/files`. New migrations, the staff invitation function, the optional [background worker and target adapter](../worker/README.md) and [native clients](../native/README.md) require separate deployment. Source control does not activate these services. The worker is disabled by default. Review of a draft alone cannot trigger external execution. An MFA administrator must approve a specific revision and destination.

## How to run a pilot

1. Review and test the database changes on a disposable copy. Compare the actual migration ledger and schema first. Check existing administrator accounts and enrol a verified authenticator. Every existing Compass admin has portfolio visibility. This is a single organisation, not a multi-tenant service.
2. Open Project Files → Site links. Use the private Compass-Lovable-Inventory.json export. The file stays local until you confirm individual mappings. Check territory, business owner, workspace and canonical project ID. Keep separate branches, remixes and testing sites distinct. Create missing canonical projects in Projects first. Verify MFA in Access before saving a link. The 158 visible sites and 104 built-in registry entries are separate populations. Another 39 sites were not visible on the connected account.
3. Use Access to invite a new files-only employee after deploying invite-staff-user. For an existing dedicated account with no legacy memberships or roles, apply the files-only restriction before handing over login. Confirm direct legacy reads are denied. Restriction is persistent and requires a reviewed database operation to lift. Give Assigned in Work for one project. This shows only assigned records and lets staff update them, report blockers and submit for review. Read permits viewing an entire section. Edit also permits creation and updates. Manage permits delegation and closing. Use separate grants for correspondence and brand material. Use the all-project and all-section options only deliberately. Overlapping grants use the highest numeric level, so removing a narrower grant cannot override a broader grant.
4. Pilot UniPathway admissions and general enquiries separately. For MealDeck confirm location and shared brand ownership before creating profiles. For SkillFinch check the existing support inbox before requesting a duplicate. Use Set up to choose appropriate checks per project, a staff member and a date. The transaction skips existing task topics, including completed ones. With 16 topics, use batches of 31 projects or fewer. Add recurring work as a new task with a dated reference.
5. Staff open My work, record evidence and send items to Review or Blocked. Managers open Alerts to review due or blocked work, reassign or mark Done. For discussions use a shared, unique case reference on entries within the same project. Related performs a text search. Messages and manual mail records are append-only. A reference does not grant access to the underlying resource. Use restricted asset references. Never paste credentials, one-time codes, signed URLs or raw customer mail into task notes.
6. Admin Registers reads original tasks, operations, domain renewals, integrations, APIs, cases, issues, brand profiles and lifecycle records. Their state stays separate from new work and remains editable in the original modules. Alerts and status counts cover new entries. The new history shows the most recent 500 events, with full before and after rows held in private database history. Set a retention and subject access policy before handling personal data. Changes refresh every minute while active. The browser renders 50 at a time but currently downloads the full authorised snapshot. Add server paging before large mailbox imports.

## Database review

Use PostgreSQL 15 or newer. Review the eight pending migrations together. Run scripts/compass-preflight.sql read-only on a protected clone and check the ledger before any rollout. Resolve label-only owners with confirmed memberships first. Do not infer identity from display names. Check historical equivalents before applying any change. No historical file has been edited.

- 144000 restores project settings with the same upsert key as the existing editor. Review conflicting rows first.
- 145000 adapts the operations audit trigger for project profiles whose primary key is project_id. Confirm the live function matches the source before replacement.
- 150000 creates the private compass schema and bounded write functions. The caller must have a verified second factor for scope grants and site mappings. Direct writes are revoked from app roles. Full history contains sensitive data and remains private.
- 151000 adds the dedicated staff boundary. Review every public RLS table and both existing invoker views. The restrictive policy is attached to existing RLS tables at migration time. New public tables, views, storage, edge functions, security-definer functions and realtime feeds need their own acceptance checks. Never issue a service key to staff. Verify policies on a production-like clone with real JWT claims, including MFA, sign-out, session refresh, invite flow, simultaneous grant changes and cross-account browser cache. Existing unrelated users retain their original roles.
- 152000 filters legacy sensitive settings from browser access. The editor no longer requests secret values.
- 153000 adds revision-bound approvals, worker receipts and mailbox cursors.
- 154000 adds owner MFA launches and time-limited single-use target authorisations.
- 155000 replaces name-based access with administrator and project-member identities.

For fresh databases use the canonical installation plan in scripts/migration-plan.mjs. Execute `node scripts/migration-plan.mjs /tmp/new-compass-plan` with a new directory to inspect the ordered SQL. The runner reads the actual tracked files and emits a separate installation sequence. It places settings before the March policies, seeds operating tasks after the table exists, verifies the duplicate case-desk SQL is identical after stripping the introductory comment and outer whitespace, and installs the profile audit fix before lifecycle seeding. It fails if the two case migrations diverge. The history is unchanged and a naive timestamp-only reset still encounters the old problems. Do not use the fresh install sequence to upgrade an existing database or as a replacement migration ledger. The replay test supplies only Supabase infrastructure fixtures. It exercises all four repairs, 150 projects, 2,400 entries, access boundaries, duplicate dispatch, mailbox replay and target identity requirements.

Run from the repository root with Node 22+ and a disposable dependency folder.

```sh
npm ci
npm test
npx tsc --noEmit -p tsconfig.app.json
npm run build
qa=$(mktemp -d)
npm install --prefix "$qa" @electric-sql/pglite@0.6.3
cp scripts/casework-*.mjs scripts/migration-plan.mjs "$qa/"
node "$qa/casework-db.mjs"
node "$qa/casework-replay.mjs"
npm ci --prefix worker
npm test --prefix worker
npm ci --prefix native
npm run prepare:apps --prefix native
```

## Deployment acceptance and follow-up work

| Stage | Implementation and acceptance |
| --- | --- |
| Mail and messaging | Bind one approved inbox to a canonical project and mailbox ACL. Reconcile sent and received mail with provider IDs, Message-ID, References and a durable cursor. Keep unmatched mail in an owner queue. Separate internal comments from outgoing replies. Quarantine attachments, apply retention and use a transactional outbox with idempotent retries, bounce and delivery receipts. Test duplicate webhooks, revoked access, wrong recipients and sending from a different brand. |
| Provider verification | Register each domain, DNS zone, Meta portfolio, WhatsApp sender, Twilio subaccount, Google property, GitHub installation, Render service and Resend domain by external ID and environment. Store secret references in a server vault. Read provider state first, show timestamps and distinguish unknown, pending, degraded and verified. Schedule expiry notices at 60, 30, 14, 7 and 1 days with a named backup owner. |
| Privileged launch | Register each target as an OIDC relying party with an exact redirect URI. Require fresh MFA, a time-limited named role and a recorded reason. Use authorisation code with PKCE, state and nonce. Each target checks issuer, audience, expiry, local membership and revocation. Record launch and return events with a correlation ID. Reject wrong-project, expired, replayed and disabled identities. Never share admin passwords or transfer Supabase sessions across apps. |
| AI and MCP | Start with read-only issue summaries, draft SEO briefs and classification. Allow only explicitly scoped server tools. Treat emails and documents as untrusted. Associate each proposal with a project, model, cost limit, redacted inputs, expected outputs and approval record. Require a separate owner decision before a send, purchase, publish, deployment or code write. Queue Runway rendering with task receipts. Restrict GitHub to selected repositories and draft PRs. Confirm Lovable connector availability and credits separately. Keep PA accounts out of model and development consoles. |
| Mobile and desktop | Keep responsive web and PWA routes aligned. Check installed PWA authentication, shared-device logout, online recovery, keyboard and screen-reader operation. Native iOS and Android clients need their own device session storage, deep links, push registration and release testing. Do not cache private messages offline by default. |

## Product references

The grid and cross-project filters take cues from [Asana portfolios](https://asana.com/features/goals-reporting/portfolios) and [Plane](https://github.com/makeplane/plane). The separation of internal discussion and mail follows [Front comments](https://help.front.com/en/articles/2256) and the [Chatwoot repository](https://github.com/chatwoot/chatwoot). No third-party application code was copied.

Technical references include [Supabase MFA](https://supabase.com/docs/reference/javascript/auth-mfa-getauthenticatorassurancelevel), [OpenID Connect](https://openid.net/specs/openid-connect-core-1_0.html), [Resend receiving](https://resend.com/docs/dashboard/receiving/introduction), [Gmail notifications](https://developers.google.com/workspace/gmail/api/guides/push), [OpenAI MCP](https://developers.openai.com/api/docs/guides/tools-connectors-mcp/), [Claude MCP](https://platform.claude.com/docs/en/agents-and-tools/mcp-connector), [Render MCP](https://render.com/changelog/render-mcp-server-is-now-generally-available) and [Runway tasks](https://docs.dev.runwayml.com/guides/using-the-api/).
