# Assets & Accounts

Open /files?view=Assets, or use the link in a project or Domains & Infrastructure. On a phone use More → Assets.

## First session

1. Verify administrator MFA under Access. A password-only admin session can read ordinary project assets but cannot see shared account records, change assets or grant access.
2. Search before adding anything. The migration copies legacy domain, hosting and mail service records once. Reviewed domains and contact references are drafts. A source address can be a website contact or alias. It does not prove that a mailbox exists.
3. Create a shared account for each provider login. Record a business login email and a vault reference only. Keep passwords, recovery codes, keys, payment data and sensitive identity documents outside Compass. Checks for common credential patterns cannot identify every secret.
4. Add each domain, hosting service, mailbox or other asset in the correct project. Link the account. Enter fees once. Use separate assets for separate bills. Original infrastructure records are retained as historical inputs. Their costs and status are independent of this register.
5. Save a draft before attaching a redacted invoice or evidence. Staff with access to the asset can download its files. Keep private billing files on the shared account. Submit for review. Check the evidence before approving. Only an administrator can reopen by saving as draft, or archive. Restore from Archived by saving a draft.
6. Check Renewals for 90, 60, 30, 14, 7 and 1 day reminders. The earlier SSL or review date applies. Update expired dates after renewal. These are in-app indicators, with no outbound messages or purchases.

## Permissions

Use Access → Invite a files-only employee, or restrict a dedicated existing profile. Avoid granting legacy roles to restricted staff. Under Assets → Permissions select the person, scope, category and permission. For a PA use assigned on specific projects, then assign individual drafts. Use edit for creating new records within a category. Review grants approval rights. Read includes all records and files in that category. Hidden overrides broader defaults. Removing a rule can restore inherited permissions. Project rules take precedence over global rules, then category over wildcard. Account details and audit history are MFA administrator only. Asset permissions do not change legacy roles or file permissions.

## Deployment

Apply Drizzle 0003 once after 0002. The dated SQL mirror is for isolated canonical replay and must not be run again on the same database. The migration makes no grants to real staff and triggers no provider action. Check asset counts, null-actor seed logs, table RLS, direct access revocation and RPC grants. Revert UI links first if necessary. Preserve the private tables and history for forward repair.
