# Project Compass release review · 19 December 2026

## Mobile source inventory

Checked 44 repositories from the design register plus MealDeck on their default branches. The names identify repositories for review. They do not confirm a particular Compass record or territory. Do not bulk-link records by name.

23 repositories declared Capacitor core and had a config. 22 declared core, CLI and both platform packages. StemCoach declared Android without iOS or CLI in the checked manifest. Ten had both platform markers in source. No row in this table establishes a signed build or store release.

The check read package.json and tried native/package.json where core was absent. For core declarations it checked capacitor.config.ts or .json beside the manifest, then android/app/src/main/AndroidManifest.xml and ios/App/App/Info.plist. Both refers to these two platform files. A dash means unconfirmed in the checked paths. Standalone native clients, other subdirectories, generated folders, separate repositories, CI artifacts and store accounts require separate checks. Versions are declarations, which may be ranges. Blob identifies the inspected manifest.

| Project | Repository | Manifest | Core | CLI | Android package | iOS package | Config | Platform files | Blob |
|---|---|---|---|---|---|---|---|---|---|
| Orvilo | [webtemplates](https://github.com/asaffilate01-ship-it/webtemplates) | package.json | — | — | — | — | — | — | 169c48744 |
| AhlNikah | [ahl-nikkah](https://github.com/asaffilate01-ship-it/ahl-nikkah) | package.json | — | — | — | — | — | — | 59333131f |
| amityOS | [care-connect](https://github.com/asaffilate01-ship-it/care-connect) | package.json | ^8.1.0 | Yes | Yes | Yes | capacitor.config.ts | — | aeceaa583 |
| Haccora | [haccora](https://github.com/asaffilate01-ship-it/haccora) | package.json | — | — | — | — | — | — | 3206e7565 |
| UniPathway | [ascent-education-cloud](https://github.com/asaffilate01-ship-it/ascent-education-cloud) | package.json | 8.5.3 | Yes | Yes | Yes | capacitor.config.ts | Both | 89601ed54 |
| Ilmvero | [schooldash](https://github.com/asaffilate01-ship-it/schooldash) | package.json | — | — | — | — | — | — | 314e063d5 |
| StemCoach | [stemcoach](https://github.com/asaffilate01-ship-it/stemcoach) | package.json | ^8.5.1 | — | Yes | — | capacitor.config.ts | — | 10f00d02c |
| Nafsi | [nafsiapp](https://github.com/asaffilate01-ship-it/nafsiapp) | package.json | 8.5.1 | Yes | Yes | Yes | capacitor.config.json | — | 0edda5743 |
| Zivvo | [zivvo](https://github.com/asaffilate01-ship-it/zivvo) | package.json | 8.4.2 | Yes | Yes | Yes | capacitor.config.ts | Both | 63125f55a |
| Kindelo | [kindelo-uk](https://github.com/asaffilate01-ship-it/kindelo-uk) | package.json | ^7 | Yes | Yes | Yes | capacitor.config.ts | — | cc9e7d488 |
| Dishbee+ Pakistan | [onynapp-pakistan](https://github.com/asaffilate01-ship-it/onynapp-pakistan) | package.json | — | — | — | — | — | — | 29f1e0fbe |
| Cafe 1 Connect | [cafe1-connect-dash](https://github.com/asaffilate01-ship-it/cafe1-connect-dash) | package.json | — | — | — | — | — | — | eb829dd86 |
| EventPlanr UK | [eventplanr2](https://github.com/asaffilate01-ship-it/eventplanr2) | package.json | 8.7.1 | Yes | Yes | Yes | capacitor.config.ts | Both | cd9ead637 |
| Courier Connect Hub | [courier-connect-hub](https://github.com/asaffilate01-ship-it/courier-connect-hub) | package.json | — | — | — | — | — | — | c204b1557 |
| Native App Factory | [native-build-studio](https://github.com/asaffilate01-ship-it/native-build-studio) | package.json | — | — | — | — | — | — | 15bf679b1 |
| SkillFinch | [care-quest-learn](https://github.com/asaffilate01-ship-it/care-quest-learn) | package.json | 9.0.0 | Yes | Yes | Yes | capacitor.config.ts | Both | 83d58734a |
| Lawquo | [law-remix](https://github.com/asaffilate01-ship-it/law-remix) | package.json | — | — | — | — | — | — | 8317f8cfe |
| Zoryn Rewards | [zoryn-rewards-hub](https://github.com/asaffilate01-ship-it/zoryn-rewards-hub) | package.json | ^8.4.2 | Yes | Yes | Yes | capacitor.config.ts | — | 91711cb10 |
| ParkPunkt | [steady-implementor](https://github.com/asaffilate01-ship-it/steady-implementor) | package.json | — | — | — | — | — | — | 534a5b59f |
| ONYN | [onyn](https://github.com/asaffilate01-ship-it/onyn) | package.json | ^8.2.0 | Yes | Yes | Yes | capacitor.config.ts | — | 1f0506ca0 |
| EventPlanr Germany | [eventplanrger](https://github.com/asaffilate01-ship-it/eventplanrger) | package.json | ^8.1.0 | Yes | Yes | Yes | capacitor.config.ts | — | e27cbe6f8 |
| Omniqora | [seamless-comms-suite](https://github.com/asaffilate01-ship-it/seamless-comms-suite) | package.json | — | — | — | — | — | — | 3b37b4383 |
| LessonAhead | [nectar-design-lab](https://github.com/asaffilate01-ship-it/nectar-design-lab) | package.json | — | — | — | — | — | — | 8c49cd34e |
| iTechLounge | [digital-creations-hub](https://github.com/asaffilate01-ship-it/digital-creations-hub) | package.json | — | — | — | — | — | — | 6f66416d4 |
| PracticeCraft | [practicecraft-hub](https://github.com/asaffilate01-ship-it/practicecraft-hub) | package.json | — | — | — | — | — | — | ec07a35c7 |
| Kiezio | [kiezio](https://github.com/asaffilate01-ship-it/kiezio) | package.json | ^8.4.2 | Yes | Yes | Yes | capacitor.config.ts | — | 1d044b863 |
| TaxNuvia | [your-accountant-finder](https://github.com/asaffilate01-ship-it/your-accountant-finder) | package.json | 8.6.3 | Yes | Yes | Yes | capacitor.config.ts | Both | 5a7039233 |
| SharedBricks | [propluxe-world](https://github.com/asaffilate01-ship-it/propluxe-world) | package.json | ^8.5.0 | Yes | Yes | Yes | capacitor.config.ts | Both | 36b671782 |
| MotorEsq | [all-road-aid](https://github.com/asaffilate01-ship-it/all-road-aid) | package.json | — | — | — | — | — | — | c7e517d06 |
| AutoSouq | [autosouq](https://github.com/asaffilate01-ship-it/autosouq) | package.json | ^8.5.0 | Yes | Yes | Yes | capacitor.config.ts | Both | 1c060eeb0 |
| FleetPulse / DDelivery 3PL | [ddelivery3pl](https://github.com/asaffilate01-ship-it/ddelivery3pl) | package.json | ^8.5.0 | Yes | Yes | Yes | capacitor.config.ts | Both | 978eeaaf7 |
| TaxCenda | [usataxlounge](https://github.com/asaffilate01-ship-it/usataxlounge) | package.json | ^8.5.0 | Yes | Yes | Yes | capacitor.config.ts | Both | 7248c6e75 |
| Premisora | [premisora-compliance-hub](https://github.com/asaffilate01-ship-it/premisora-compliance-hub) | package.json | — | — | — | — | — | — | 274b98489 |
| HMOFlow | [hmo-buddy-pro](https://github.com/asaffilate01-ship-it/hmo-buddy-pro) | package.json | ^8.3.1 | Yes | Yes | Yes | capacitor.config.ts | — | 0ca01045d |
| Product Pass Pro | [pass-product-ready](https://github.com/asaffilate01-ship-it/pass-product-ready) | package.json | — | — | — | — | — | — | d39490891 |
| Rettio | [rettio](https://github.com/asaffilate01-ship-it/rettio) | package.json | ^8.3.3 | Yes | Yes | Yes | capacitor.config.ts | — | 9b8b560e4 |
| TraderOS | [jobflow-tradehub](https://github.com/asaffilate01-ship-it/jobflow-tradehub) | package.json | ^8.3.0 | Yes | Yes | Yes | capacitor.config.ts | Both | da54eed1e |
| Project Compass | [threeonethree](https://github.com/asaffilate01-ship-it/threeonethree) | native/package.json | ^8.7.1 | Yes | Yes | Yes | native/capacitor.config.json | Local only | 03054eff3 |
| BeraterMarkt | [professional-accountant-link](https://github.com/asaffilate01-ship-it/professional-accountant-link) | package.json | — | — | — | — | — | — | ff577df8d |
| ZorynCom | [zoryn-com-chat](https://github.com/asaffilate01-ship-it/zoryn-com-chat) | package.json | — | — | — | — | — | — | 3225b8a5f |
| Viazeno | [transfer-compare](https://github.com/asaffilate01-ship-it/transfer-compare) | package.json | ^8.4.2 | Yes | Yes | Yes | capacitor.config.ts | — | 4e785a423 |
| Schonova | [delightful-dash-suite](https://github.com/asaffilate01-ship-it/delightful-dash-suite) | package.json | ^8.2.0 | Yes | Yes | Yes | capacitor.config.ts | — | 20da7c8da |
| NearCura | [nearcura-care-connect](https://github.com/asaffilate01-ship-it/nearcura-care-connect) | package.json | — | — | — | — | — | — | a5115b6f2 |
| Food Safety Hub | [food-safety-hub](https://github.com/asaffilate01-ship-it/food-safety-hub) | package.json | — | — | — | — | — | — | b072a1563 |
| MealDeck | [pixel-perfect-71](https://github.com/asaffilate01-ship-it/pixel-perfect-71) | package.json | — | — | — | — | — | — | 16ed7ccb4 |

## Compass verification

The local build uses com.itechlounge.projectcompass. Confirm the identifier with both distribution accounts. The four installed packages match at 8.7.1. Web assets were synchronised to both generated clients. Android targets API 36 with minimum 24. The Gradle distribution download failed before compilation. Xcode was unavailable. No signed binaries or distribution receipts were verified.

For each app use Project Files → Release review. Assign the relevant checks under Set up. Keep separate task references for Capacitor, iOS and Android. Record date, revision, build number, artifact or private CI reference, signing result, actual device and smoke test. Record store review and release independently. Never copy key material, tokens or personal data into the evidence field. A missing reference is an evidence gap. A task can be closed as out of scope only with a recorded reason.

## Connector decisions

| Need | Service or account | Evidence to request |
|---|---|---|
| Compass data and access | Existing Supabase database and authentication | Login, MFA, sign-out, role restrictions and revocation |
| Mobile distribution | Apple Developer and App Store Connect, Google Play Console or approved private distribution | Owner, app ID, signing custody, private test install, rollback |
| Push if required | APNs and an Android push service such as FCM | Opt-in, correct account routing, logout and token expiry |
| Mail history and delivery | Project mailbox provider over IMAP, Resend for approved outbound, private worker hosting | Scoped folders, domain authentication, inbound and sent receipts, bounce handling and duplicate prevention |
| WhatsApp or SMS | Meta direct or Twilio for WhatsApp, Twilio for SMS if needed | Sender ownership, templates, inbound callbacks, consent and delivery evidence |
| Infrastructure | Registrar, DNS host, GitHub, chosen deployment provider | Responsible person, renewals, scoped access, deployment log and recovery test |
| Marketing | Search Console, appropriate local or software listings, optional analytics | Domain ownership, approved public URLs, conversions, last review and next action |
| Optional functions | Payments, maps, monitoring, AI or restricted MCP tools | Business reason, cost limit, test evidence and minimum permissions |

Provision per project only after confirming need. The worker is disabled by default. Use an MFA administrator for outbound approvals. Staff can collect non-secret evidence without provider administration. See [worker instructions](../worker/README.md).

## Search and directory workflow

Keep the internal application authenticated. Consider noindex for public sign-in pages and keep those pages crawlable so search engines can read the directive. Keep private URLs out of public sitemaps. There is no reason to promote a private operations console in directories.

For each public business, record country, language, audience and a real destination page. Verify domain ownership, inspect indexing and canonical URLs, submit a sitemap, test mobile usability, review internal links, titles and relevant structured data. Track query, page, impressions, clicks, click-through rate and leads over comparable periods. Record the actual date and data source. Separate brand, product, problem and local intent.

| Example | Candidate query to validate | Destination | Outcome |
|---|---|---|---|
| UniPathway | IELTS classes in Jhelum | Local IELTS course page | Trial request |
| MealDeck | food delivery in Luton | Luton menu and delivery area | Completed order |
| MotoResQ | vehicle recovery near me | Coverage and quote flow for served areas | Completed booking |
| SkillFinch | dental nursing practice questions | Relevant question bank, if offered | Practice start |
| Public portfolio software, only if launched | multi-project task management software | Product and demo page | Demo request |

These are research ideas with no volume or ranking claims. Verify service availability before publishing. Review Google Business Profile eligibility for in-person businesses. Consider Bing Places and Apple Business for appropriate locations, G2 and Capterra for public software and credible trade associations for sector listings. Record listing URL, verified owner, business details, tracking, cost, renewal and next review. Avoid bulk link submissions.

[Google SEO guidance](https://developers.google.com/search/docs/fundamentals/seo-starter-guide) · [Business eligibility](https://support.google.com/business/answer/13763036) · [Search performance](https://support.google.com/webmasters/answer/7576553) · [Apple search](https://developer.apple.com/app-store/search/) · [Play Console](https://support.google.com/googleplay/android-developer/answer/9859152)
