import { writeChecks } from "./monitor.mjs";
function task(c, topic, body, day) {
  return {
    project: c.project,
    assignee: c.assignee || null,
    kind: "Task",
    section: "Work",
    status: "To do",
    title: topic,
    topic: topic + " " + day,
    due: day,
    body,
    reference: "",
  };
}
export async function health(c, day, request = fetch) {
  const url = new URL(c.health.url);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error("Use a fixed HTTPS health path");
  let reason;
  try {
    const r = await request(url, {
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      method: "GET",
    });
    await r.body?.cancel();
    if (r.ok) return [];
    reason = "HTTP " + r.status;
  } catch {
    reason = "Network, redirect or timeout";
  }
  return [
    task(
      c,
      "Check service availability",
      reason + ". Verify the configured service and record recovery evidence.",
      day,
    ),
  ];
}
export async function searchPerformance(c, day, request = fetch) {
  const s = c.search;
  const client_id = process.env[s.clientEnv],
    client_secret = process.env[s.secretEnv],
    refresh_token = process.env[s.refreshEnv];
  if (!client_id || !client_secret || !refresh_token || !s.site)
    throw Error("Check site and private OAuth settings");
  const post = async (url, body, headers = {}) => {
    const r = await request(url, {
      method: "POST",
      body,
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) throw Error("Search report unavailable");
    return r.json();
  };
  const { access_token } = await post(
    "https://oauth2.googleapis.com/token",
    new URLSearchParams({
      grant_type: "refresh_token",
      client_id,
      client_secret,
      refresh_token,
    }),
  );
  if (!access_token) throw Error("No grant");
  const ago = (n) =>
    new Date(Date.parse(day) - 86400000 * n).toISOString().slice(0, 10);
  const range = { startDate: ago(9), endDate: ago(3) };
  const data = await post(
    "https://www.googleapis.com/webmasters/v3/sites/" +
      encodeURIComponent(s.site) +
      "/searchAnalytics/query",
    JSON.stringify({
      ...range,
      dimensions: ["query"],
      rowLimit: 20,
      type: "web",
    }),
    {
      authorization: "Bearer " + access_token,
      "content-type": "application/json",
    },
  );
  const lines = (data.rows || []).map((r) =>
    [
      String(r.keys[0]).slice(0, 200),
      r.clicks,
      r.impressions,
      (r.ctr * 100).toFixed(1) + "%",
      r.position.toFixed(1),
    ].join(" · "),
  );
  return [
    task(
      c,
      "Review Google search performance",
      range.startDate +
        " to " +
        range.endDate +
        "\nQuery · clicks · impressions · CTR · average position\n" +
        (lines.join("\n") || "No query data returned.") +
        "\nReview landing pages and assign keyword changes.",
      day,
    ),
  ];
}
export async function observations(c, base, next, now = Date.now()) {
  const day = new Date(now).toISOString().slice(0, 10);
  for (const [type, run, interval] of [
    ["health", health, 300000],
    ["search", searchPerformance, 604800000],
  ]) {
    const key = c.project + type;
    if (c[type]?.enabled !== true || now < (next.get(key) || 0)) continue;
    next.set(key, now + 300000);
    try {
      const checks = await run(c, day);
      await writeChecks(c, base, checks);
      next.set(key, now + interval);
    } catch {
      console.error("Check observation settings", type, c.project);
    }
  }
}
