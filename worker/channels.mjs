const recent = new WeakMap();
const number = /^[+][1-9][0-9]{7,14}$/;
function route(channel, t) {
  if (
    !["SMS", "WhatsApp"].includes(channel) ||
    !number.test(t.from) ||
    !/^AC[a-f0-9]{32}$/i.test(t.account) ||
    !process.env[t.secret]
  )
    throw Error("Check channel configuration");
  const prefix = channel === "WhatsApp" ? "whatsapp:" : "";
  return {
    url:
      "https://api.twilio.com/2010-04-01/Accounts/" +
      t.account +
      "/Messages.json",
    prefix,
    from: prefix + t.from,
    headers: {
      authorization:
        "Basic " +
        Buffer.from(t.account + ":" + process.env[t.secret]).toString("base64"),
    },
  };
}
async function json(request, url, init) {
  const response = await request(url, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw Error("Provider rejected request");
  return response.json();
}
export async function publish(job, t, request = fetch) {
  if (t.enabled !== true || !job.body?.trim())
    throw Error("Channel disabled or missing body");
  if (job.provider === "Facebook") {
    if (
      !/^[0-9]{5,30}$/.test(t.page) ||
      t.page !== job.recipient ||
      !process.env[t.secret] ||
      !/^v[0-9]{2}\.0$/.test(t.version)
    )
      throw Error("Check page");
    const r = await json(
      request,
      "https://graph.facebook.com/" + t.version + "/" + t.page + "/feed",
      {
        method: "POST",
        headers: { authorization: "Bearer " + process.env[t.secret] },
        body: new URLSearchParams({ message: job.body }),
      },
    );
    if (!r.id) throw Error("Missing post reference");
    return { proof: String(r.id), result: "Page accepted" };
  }
  if (!number.test(job.recipient) || job.body.length > 1600)
    throw Error("Check recipient and length");
  const { url, from, prefix, headers } = route(job.provider, t);
  const r = await json(request, url, {
    method: "POST",
    headers,
    body: new URLSearchParams({
      From: from,
      To: prefix + job.recipient,
      Body: job.body,
    }),
  });
  if (
    !r.sid ||
    r.error_code ||
    ["failed", "undelivered", "canceled"].includes(r.status)
  )
    throw Error("Message rejected");
  return { proof: r.sid, result: "Message accepted" };
}
export function validateChannels(config) {
  const used = new Set();
  for (const c of config)
    for (const channel of ["SMS", "WhatsApp"]) {
      const t = c.tools?.[channel];
      if (t?.enabled !== true && t?.incoming !== true) continue;
      const { from } = route(channel, t);
      if (used.has(from) || (t.incoming === true && !t.owner))
        throw Error("Check unique number ownership");
      used.add(from);
    }
}
export async function receive(c, channel, rpc, request = fetch) {
  const t = c.tools?.[channel];
  if (t?.incoming !== true) return;
  const { url, prefix, headers, from } = route(channel, t);
  const page = new URL(url);
  page.search = new URLSearchParams({ To: from, PageSize: "100" }).toString();
  const response = await json(request, page, { headers });
  const seen = recent.get(t) || new Set();
  const current = new Set();
  for (const m of response.messages.slice().reverse()) {
    if (
      m.direction !== "inbound" ||
      m.to !== from ||
      !m.from?.startsWith(prefix)
    )
      continue;
    current.add(m.sid);
    if (seen.has(m.sid)) continue;
    const sender = m.from.slice(prefix.length);
    if (!number.test(sender)) continue;
    await rpc("compass_incoming", {
      p: c.project,
      owner_id: t.owner,
      channel,
      sid: m.sid,
      sender,
      message: m.body || "",
    });
  }
  recent.set(t, current);
  if (response.next_page_uri && response.messages.length >= 100)
    return "window-full";
}
