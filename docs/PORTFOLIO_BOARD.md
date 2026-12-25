# Portfolio board

Open Project files → Portfolio board or use the dashboard shortcut. On a small screen the board is under More. Project cards open a project by its existing ID. Stars remember IDs on the current device. The board refreshes from the existing project files and asset services every minute while open. No provider is contacted to refresh project status.

## Work and evidence

Open Work board to compare tasks, blockers, checks and engineering across accessible projects. The middle column keeps blocked and review items visible with their actual state. Original tasks have a separate link to their existing record. Task counts exclude cancelled original tasks. Progress measures recorded tasks only. A merged change is insufficient evidence of publication.

Within a project, open a record to update its owner, due date, status, findings and evidence. Checkpoints use Work actions with the Checkpoint topic. Blockers use issues or a blocked entry. Migrations, deployments and pull requests use Connections entries with distinct topics. Include the migration identifier, environment or PR number in the title and a plain HTTPS evidence link. Save the verification date and result in the findings. The linked asset selector stores an opaque asset ID in the file. It resolves the name only for visible assets on the same project.

Open Manage assets for infrastructure, domains, business mail, repositories, brand artwork, media, social profiles, approvals and attachments. Use Brand with a Logo or Media type. Shared accounts and vault references require administrator MFA. Never enter credentials. Free text checks only recognise common patterns.

## Access and history

Use dedicated files-only staff. Start with assigned work on one project. The board uses existing file and asset rights. Work covers tasks, notes, issues and checks. Connections covers engineering. These categories share their parent section's permissions. File grants are additive. Remove conflicting broader grants before relying on a narrower one. Asset rules use project and category precedence and support explicit hidden rules. Review staff permissions displays the rule calculation for restricted staff. Changes are made through Access and the asset permissions panel. The server remains authoritative.

Audit history shows the latest 500 file and permission changes across the portfolio. Review individual asset changes inside Assets. Filtered summary export is available to MFA administrators and excludes account data, attachment contents, private correspondence, grants and free-form work notes.

## Private Site transition

With administrator MFA, select Review a private Site export and load the original Site JSON. Keep it outside Git. It is parsed locally. Select a source, compare the current repository, name, territory, code and UUID, then confirm the destination. Conflicting repositories stop the review. A name match alone cannot establish ownership. Every source repository is matched independently. A partial match or missing repository never selects a destination automatically; the unmatched source titles are listed and the reviewer must explicitly confirm the destination and manually checked evidence. Any conflicting destination blocks review, and a changed repository mapping invalidates confirmation. Evidence opens only from plain, non-secret-looking HTTPS links; credential-like or signed references (including encoded variants) are withheld from board display. Check similar titles and legacy records before saving a draft. A single editor submission writes one record through the existing service. Refresh before concurrent edits. Duplicate suggestions are advisory and cannot prevent all concurrent additions.

Source completions become Review. Assignments, credentials, grants, project metadata and legacy history are never applied automatically. Re-link assets against the target register and review source briefs in the existing project editor. This review is separate from the approved task batch importer. No database migration or outbound service action is required.
