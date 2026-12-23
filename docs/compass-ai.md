# iTechLounge AI management

Start disconnected. No inferred grants, client keys, automatic top-ups or calendar-based renewals. The admin page at /ai-management requires MFA. The inputs are the Compass project register and an internal ledger. OpenAI usage outside this ledger is invisible.

## Commissioning

1. Verify organisation ID, ownership, actual grant amount, expiry, unpaid exposure, funded balances, recurring charges and auto-recharge. Use an isolated organisation with no paid fallback. Set an enforced organisation limit of at most $190 and lower it for partial grants. Review existing traffic, outstanding jobs, direct keys, memberships, stored resources and default project before permitting reservations. Platform enforcement can lag.
2. After backup and schema review, apply the migration. Export only confirmed SaaS rows from compass_ai_status().projects into a private local array of id, name and provider. Preserve territory-specific UUIDs. Resolve legacy names and archived projects before provisioning.
3. In a trusted operator environment supply COMPASS_ADMIN_TOKEN and COMPASS_OPENAI_ORG via a secret manager. Run node scripts/compass-ai-projects.mjs inventory.json for a read-only plan. Review every row. Append --apply=ORG_ID with the exact verified ID for one serial provisioning run. Never run concurrently. Reconcile after interruptions before resuming. Persist verified id/provider pairs in compass_ai.links as project/provider with enabled false. No admin token belongs in Compass or its browser.
4. Record the verified remaining credit in whole cents rounded down in compass_ai.grants with a unique grant ref and actual [start,end) timestamps. Use one record per grant. Do not reset after a pause. Reconcile external usage before activation. The ledger keeps 5% back and limits UTC calendar month commitments to $190.
5. Keep paused until every call runs through an authenticated server gateway. Bind caller to canonical project server-side. Compute a conservative upper bound including input, output, tool and storage charges, rounded up. Reject unknown rates, unbounded jobs and caller-provided prices. Commit compass_ai_reserve using a stable ticket before dispatch. Resolve only the returned project's secret from the vault. Never retry automatically. Settle once with verified rounded-up usage via compass_ai_settle. Keep the full hold on ambiguity. Block traffic on discrepancies. Use UTC, read committed and short request deadlines. The pause affects new holds only.
6. Enable verified mappings individually and release the grant pause only after testing the gateway, provider limits, reconciliation and absence of bypasses. Verify each renewal independently.

## Local checks

Run node scripts/test-compass-projects.mjs. For scripts/test-compass-ai.mjs use an isolated scratch install of @electric-sql/pglite 0.3.14. Both use synthetic fixtures. Test concurrency separately on hosted PostgreSQL before activation.
