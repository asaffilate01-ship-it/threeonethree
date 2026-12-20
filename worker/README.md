# Project-scoped worker

Use Node 22+ and npm ci in this directory. Run one background process with npm start. Default is off. Use a private deployment and a secret file outside the repository. Set COMPASS_URL to the Compass Supabase URL, COMPASS_SERVICE_KEY to the private backend service credential, COMPASS_CONFIG to the absolute file path and COMPASS_ACTIVATE to yes after controlled testing. Never distribute these to target apps or frontend clients.

Example file structure using placeholder identities and environment variable names

```json
[{
 "project":"REPLACE_WITH_COMPASS_UUID",
 "mailboxes":[{"owner":"REPLACE_WITH_ADMIN_UUID","address":"team@example.test","host":"imap.example.test","secret":"INBOX_PASSWORD","Inbox":"INBOX","Sent":"Sent"}],
 "tools":{
  "Resend":{"from":"team@example.test","secret":"RESEND_KEY"},
  "OpenAI":{"model":"SELECT_APPROVED_MODEL","secret":"OPENAI_KEY"},
  "Claude":{"model":"SELECT_APPROVED_MODEL","secret":"CLAUDE_KEY"},
  "Runway":{"model":"SELECT_APPROVED_MODEL","secret":"RUNWAY_KEY","settings":{}},
  "MCP":{"endpoint":"https://tools.example.test/mcp","tool":"draft_summary","secret":"SCOPED_TOKEN","inputField":"text","fixed":{"project":"REPLACE_WITH_EXTERNAL_ID"}}
 }
}]
```

Remove every unused tool or mailbox. Use separate restricted keys and provider spending caps per project. GitHub, Lovable and Render may be configured in place of MCP with a supported remote HTTP MCP endpoint and fixed tool parameters. The worker never takes endpoints or tools from a model. Confirm the actual remote tool, its permission scope and input shape before enabling. No ChatGPT account or Lovable app session is inherited. The OpenAI route uses the API. Runway returns a submission reference only. A receipt is not proof of delivery or successful publication.

Each authorised email draft needs a single explicit recipient entered by the approving MFA administrator. Claiming locks the revision. Uncertain jobs need manual provider reconciliation before issuing a new request. There are no automatic resends. Approvals expire after 24 hours when polled. Use only project-exclusive shared inboxes. Each poll reads up to 25 messages per IMAP folder in UID order from the start of mailbox history. Changing UID validity starts a new cursor. Links for the same message in Sent and the provider delivery record are separate receipts. Attachments, large bodies and HTML-only content stay in the mailbox. Test folder names, access, retention and data volume before enabling. The worker never posts to social channels by itself.

## Linked admin sign-in

Install target-login.mjs with openid-client in each participating application's trusted backend. Provision a unique dedicated files-only service identity per target with no file grants. Configure compass.targets with its identity, exact HTTPS start URL and project. Add an independently verified owner mapping in compass.identities using the target issuer and immutable subject. Keep disabled until verified. Never put service-role keys on the target. At /compass/start call begin with a pinned discovery configuration, the request parameter and the registered callback. Save the returned state in a short-lived, one-time server session behind a Secure, HttpOnly, SameSite=Lax cookie and redirect to the identity provider. Do not log query strings. At callback, atomically pop that session, use the configured origin, and call complete with the actual callback URL. Supply project, a server-only Compass client signed in as the target's dedicated service identity, a local immutable identity lookup and a session rotation function. Enforce local disabled status, superadmin rights, session expiry, revocation and audit on the target. Never set roles from browser claims. Test with two real target users and two projects before enabling. Target actions remain audited locally.

## Optional daily source review

Leave monitor absent to disable. When explicitly enabled on an activated worker, each project is checked at startup and once per 24 hours of worker uptime. Use one restricted repository token with metadata, actions, contents and pull requests read access, plus a separate dedicated files-only account with Work manage rights for exactly one project. This account can manage work in that project. Do not use an administrator. Protect the private configuration and environment. The public API key below is the project's publishable key. The other environment references must be server-only.

```json
{
 "monitor":{
   "enabled":false,
   "repository":"owner/repository",
   "branch":"main",
   "expected":["capacitor","android","ios","manifest","sitemap","robots","migrations"],
   "tokenEnv":"PROJECT_REPO_READ",
   "keyEnv":"COMPASS_PUBLIC_KEY",
   "loginEnv":"PROJECT_MONITOR_EMAIL",
   "passwordEnv":"PROJECT_MONITOR_PASSWORD",
   "identity":"dedicated-account-uuid",
   "assignee":null
 }
}
```

Put this block inside the matching project configuration. Only list expected files for that product. Source review samples the first 100 workflow runs for the branch revision and the first 100 open pull requests. It checks source markers on a complete tree and logs counts. Absence creates a review task per revision and signal via the same duplicate-safe task procedure. Generated or externally hosted files may be absent from Git. A failed API call is logged separately. No credentials or repository names are written into tasks. Disable and restart the worker to stop polling. Review existing tasks separately.

## Optional communications and observations

Requires the channels migration and an activated worker. The following are disabled examples. Put only the required items inside each project's tools. Secret fields name server environment variables. Use a separate Twilio account or subaccount per project with its matching auth token and a dedicated sender. Never reuse a channel address across projects.

```json
{
  "SMS":{"enabled":false,"incoming":false,"account":"AC_REPLACE","from":"+441234567890","secret":"SMS_TOKEN","owner":"ADMIN_UUID"},
  "WhatsApp":{"enabled":false,"incoming":false,"account":"AC_REPLACE","from":"+441234567890","secret":"WA_TOKEN","owner":"ADMIN_UUID"},
  "Facebook":{"enabled":false,"page":"REPLACE_PAGE_ID","version":"v27.0","secret":"PAGE_TOKEN"}
}
```

Incoming polls the newest 100 messages to the channel each cycle, including recent history on first activation. Only inbound international numeric senders are imported. Media stays with the provider. Review the import window warning and reconcile outages or higher volumes with the provider. Message IDs are deduplicated in the database. Outgoing requires enabled, admin MFA, reviewed text, destination and separate approval. Only free-form WhatsApp text is supported. Check opt-outs, messaging windows, template requirements and permission before approval. Facebook posts are public text only with a matching configured Page. Verify a controlled test Page and test recipient before live use. Reconcile uncertain outcomes manually.

The following keys belong inside monitor alongside identity, keyEnv, passwordEnv, loginEnv and optional assignee. Each has a separate switch independent of repository monitoring. Omit unused settings.

```json
{
  "health":{"enabled":false,"url":"https://example.test/health"},
  "search":{"enabled":false,"site":"sc-domain:example.test","clientEnv":"GOOGLE_CLIENT","secretEnv":"GOOGLE_SECRET","refreshEnv":"SEARCH_READ_REFRESH"}
}
```

Use an operator-controlled public health endpoint without a query or redirects. Deny private network egress. Each failed five-minute sample attempts one review task per UTC day. A task requires manual resolution. Use a Search Console read-only OAuth grant restricted to the intended property. A weekly review task displays up to 20 queries for a seven-day period ending three days before polling, including clicks, impressions, CTR and average position. Only enable where query data may be visible to Work users. Schedules restart with the process. The service processes projects sequentially and these intervals are minimums. Monitor worker logs and reconcile missed intervals.
