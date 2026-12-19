# Existing database reconciliation • 19 December 2026

Read-only pre-release comparison against the connected project. The database reported 20 migration entries, 146 active projects, no duplicate project setting keys, no display-name-only owners with missing edit membership, and RLS on every public table. Both legacy views already used invoker permissions. No live record values or account details are required by the source tests.

## Historical coverage

- The live settings definition at 20260223160908 includes the nine expected columns, unique project/group/key constraint and timestamp trigger. Skip 20261219144000 on this database. Keep it for fresh installations.
- Normalised bodies matched for eight historical timestamps where the local timestamp is one second later. The local versions are 20260223125405, 20260223125413, 20260318234226, 20260318234811, 20260318235007, 20260318235309, 20260319000026 and 20260319002112. Do not reapply them.
- The 20260905000400 release seed is already installed as 20260906055628. There is exactly one setup-15 row. 20260906001000 CRM workspaces is installed at 20260906055702, where Git retains an explanatory no-op. The 20260906090000 case desk is already covered by 20260906074151. Remaining comparable baseline bodies matched by timestamp and normalised SQL.
- The legacy profile trigger reads NEW.id even though the new profile key is project_id. The profile and lifecycle tables were absent. Do not apply the September lifecycle migration until the audit fix is in place.

## Upgrade order

The pre-release database required the eight changes listed in scripts/compass-upgrade.mjs. These are the audit fix, lifecycle, Project Files, staff boundary, sensitive setting filter, dispatch, launch and identity-based access. The module only reads files and never contacts production. Recheck the ledger and preflight immediately before deployment, review any drift, use a verified restore point, and record each applied version. Do not reset the live database, overwrite ledger rows or run a timestamp-only push.

Verify one project profile per canonical project, the correct lifecycle count, no duplicate seed, RLS and admin-only service permissions. Keep all provider workers, external credentials and target links disabled until separately configured. The UI suggests similar names only and never merges them automatically.

## Applied and verified

The eight changes were applied atomically on 19 December. Each recorded Supabase statement matches its repository file byte for byte. Supabase now has 28 versions. Checks found 146 project profiles, 146 profile audit rows, 3,942 lifecycle items with matching audit rows, eight back-office items and a single setup-15. All new lifecycle items started unapproved. File-only restrictions cover 53 public RLS tables. Anonymous users cannot call any Compass RPC, and signed-in users cannot directly claim or finalise worker jobs or import mail.

Lovable introduced a separate Drizzle history during this release. Its single entry, 0000_restrict_profiles_read, is active and limits existing profile reads to self and administrators. The eight Supabase changes are absent from Drizzle history. Do not regenerate them as executable Drizzle migrations, apply them again or reset the schema from an empty snapshot. For future changes, reconcile both histories and the actual database first. Retain the original files and the separate Drizzle profile restriction. External workers, application trust registrations, paid services and public publication remain separate.
