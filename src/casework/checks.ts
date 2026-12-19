export const checks = {
  "Capacitor setup":
    "Record repository, revision, app ID, web output path and versions of core, CLI, Android and iOS. Record clean install, web build, doctor and sync results separately. Attach the build log. A sync alone does not prove a native build.",
  "iOS build":
    "Record target, bundle ID, build number, revision, signing team, Xcode archive result and TestFlight reference. Test sign-in, MFA return, sign-out, keyboard and safe areas on a device. Keep signing material private.",
  "Android build":
    "Record package ID, version code, revision, Gradle result, signed AAB or APK reference and internal testing track. Test installation, updates, sign-in, back navigation and permissions on a device. Never attach keys.",
  "App store listings":
    "Check distribution audience for each platform. Record title, subtitle or short description, search intent, screenshots, privacy disclosures, support URL, reviewer feedback and live listing or private distribution reference.",
  "Connector requirements":
    "For every feature record provider, reason, required or optional, owner, environment, scopes, cost, renewal and last test. Use Connections for each provider. Check identity, email, messaging, hosting, payments, maps, push, analytics and monitoring where applicable. No credentials.",
  "Google indexing":
    "Identify public pages and exclude private areas. Record verified Search Console property, sitemap, canonical URLs, index coverage, redirects, mobile performance, internal links, titles and structured data checks. Attach inspection results.",
  "Keywords and landing pages":
    "Record country, language, product, audience, problem and intent. Map each distinct query group to a useful public page. Capture current impressions, clicks, position and conversions, source and review date. Label untested ideas as hypotheses.",
  "Directory listings":
    "Check eligibility before listing. Review Google Business Profile, Bing Places and Apple Business Connect for eligible local services, or relevant software and trade directories. Record listing URL, contact details, owner, verification, tracking and renewal. Avoid bulk submissions.",
};
export const groups = {
  Mobile: [
    "Capacitor setup",
    "iOS build",
    "Android build",
    "App store listings",
  ],
  Connectors: [
    "Connector requirements",
    "API connections",
    "Email accounts",
    "Resend",
    "Render",
    "Meta & WhatsApp",
    "Twilio",
  ],
  "Search & directories": [
    "Google indexing",
    "Keywords and landing pages",
    "Directory listings",
    "Google Business",
    "SEO",
  ],
};
