import { publish } from "./channels.mjs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import RunwayML from "@runwayml/sdk";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";

export function https(endpoint) {
  const url = new URL(endpoint);
  if (url.protocol !== "https:" || url.username || url.password)
    throw Error("Trusted HTTPS endpoint required");
  return url;
}
export async function post(endpoint, key, payload, headers = {}) {
  const r = await fetch(https(endpoint), {
    method: "POST",
    signal: AbortSignal.timeout(60000),
    redirect: "error",
    headers: {
      "content-type": "application/json",
      ...(key ? { authorization: "Bearer " + key } : {}),
      ...headers,
    },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw Error("Provider returned " + r.status);
  return r.status === 204 ? null : r.json();
}
export async function perform(job, c, send = post) {
  const { provider, title, body, recipient, id } = job;
  if (!Object.hasOwn(c.tools, provider)) throw Error("Tool disabled");
  const t = c.tools[provider],
    key = process.env[t.secret];
  if (!key) throw Error("Missing project credential");
  if (["WhatsApp", "SMS", "Facebook"].includes(provider))
    return publish(job, t);
  if (provider === "Resend") {
    if (
      !t.from ||
      !recipient ||
      /[\r\n,;<>\s]/.test(recipient) ||
      /[\r\n]/.test(title)
    )
      throw Error("Check sender, recipient and subject");
    const r = await send(
      "https://api.resend.com/emails",
      key,
      { from: t.from, to: [recipient], subject: title, text: body },
      { "Idempotency-Key": id },
    );
    return { proof: r.id, result: "Provider accepted" };
  }
  if (provider === "OpenAI") {
    const r = await send("https://api.openai.com/v1/responses", key, {
      model: t.model,
      input: body,
      store: false,
      max_output_tokens: 1800,
    });
    if (r.status !== "completed") throw Error("Incomplete response");
    return {
      proof: r.id,
      result: r.output
        .flatMap((x) => x.content || [])
        .filter((x) => x.type === "output_text")
        .map((x) => x.text)
        .join("\n"),
    };
  }
  if (provider === "Claude") {
    const r = await send(
      "https://api.anthropic.com/v1/messages",
      null,
      {
        model: t.model,
        max_tokens: 1800,
        messages: [{ role: "user", content: body }],
      },
      { "x-api-key": key, "anthropic-version": "2023-06-01" },
    );
    return {
      proof: r.id,
      result: r.content
        .filter((x) => x.type === "text")
        .map((x) => x.text)
        .join("\n"),
    };
  }
  if (provider === "Runway") {
    const client = new RunwayML({ apiKey: key, maxRetries: 0, timeout: 60000 });
    const task = await client.textToVideo.create({
      ...t.settings,
      model: t.model,
      promptText: body,
    });
    return {
      proof: task.id,
      result:
        "Submitted to Runway. Check task " + task.id + " before publication.",
    };
  }
  if (
    !["GitHub", "Render", "Lovable", "MCP"].includes(provider) ||
    !t.tool ||
    !t.inputField
  )
    throw Error("Configure one scoped tool");
  const client = new Client({ name: "compass", version: "1.0.0" });
  try {
    await client.connect(
      new StreamableHTTPClientTransport(https(t.endpoint), {
        requestInit: {
          redirect: "error",
          headers: { Authorization: "Bearer " + key },
        },
      }),
    );
    const response = await client.callTool({
      name: t.tool,
      arguments: { [t.inputField]: body, ...t.fixed },
    });
    if (response.isError || !Array.isArray(response.content))
      throw Error("Tool did not complete");
    return {
      proof: provider + "/" + t.tool + "/" + id,
      result: response.content
        .filter((x) => x.type === "text")
        .map((x) => x.text)
        .join("\n"),
    };
  } finally {
    await client.close();
  }
}
export async function syncFolder(m, folderName, project, rpc) {
  const folder = m[folderName],
    pass = process.env[m.secret];
  if (!folder || !pass) throw Error("Folder or secret missing");
  const client = new ImapFlow({
    host: m.host,
    port: 993,
    secure: true,
    auth: { user: m.address, pass },
    logger: false,
    connectionTimeout: 15000,
    socketTimeout: 60000,
  });
  await client.connect();
  try {
    const mb = await client.mailboxOpen(folder, { readOnly: true });
    const args = {
      p: project,
      owner_id: m.owner,
      box: m.address,
      folder_name: folderName,
      epoch: String(mb.uidValidity),
    };
    const cursor = Number(await rpc("compass_mail", { ...args, items: [] }));
    if (!Number.isSafeInteger(cursor) || cursor < 0)
      throw Error("Invalid cursor");
    const matches = await client.search(
      { uid: cursor + 1 + ":*" },
      { uid: true },
    );
    if (!Array.isArray(matches)) throw Error("Search failed");
    const ids = matches
      .filter((id) => id > cursor)
      .sort((a, b) => a - b)
      .slice(0, 25);
    const items = [];
    for (const uid of ids) {
      const msg = await client.fetchOne(
        String(uid),
        { envelope: true, size: true },
        { uid: true },
      );
      if (!msg || msg.uid !== uid) throw Error("Mailbox changed");
      const large = msg.size > 5000000;
      const raw = large
        ? null
        : await client.fetchOne(String(uid), { source: true }, { uid: true });
      if (!large && (!raw?.source || raw.uid !== uid))
        throw Error("Missing message");
      const mail = large
        ? null
        : await simpleParser(raw.source, {
            skipTextToHtml: true,
            skipHtmlToText: true,
          });
      const env = msg.envelope;
      const ref =
        env.messageId ||
        m.address + "/" + folderName + "/" + args.epoch + "/" + uid;
      const root = Array.isArray(mail?.references)
        ? mail.references[0]
        : mail?.references;
      const headers = [
        "From " + (env.from || []).map((x) => x.address).join(", "),
        "To " + (env.to || []).map((x) => x.address).join(", "),
        env.date?.toISOString() || "Date unavailable",
        large
          ? "Large message. Open original in mailbox."
          : mail.attachments.length + " attachments kept in mailbox",
      ].join("\n");
      const text = mail?.text || "Open original in mailbox for content.";
      items.push({
        uid,
        ref,
        thread: root || mail?.inReplyTo || ref,
        title: env.subject || "",
        body:
          (headers + "\n" + text).replaceAll("\0", "").slice(0, 19900) +
          (text.length > 19500 ? "\nCheck original for full text." : ""),
      });
    }
    if (items.length) await rpc("compass_mail", { ...args, items });
  } finally {
    await client.logout().catch(() => client.close());
  }
}
export async function processNext(config, rpc, execute = perform) {
  const p = config.project;
  const job = await rpc("compass_take", {
    p,
    enabled: Object.keys(config.tools).filter(
      (k) =>
        !["WhatsApp", "SMS", "Facebook"].includes(k) ||
        config.tools[k].enabled === true,
    ),
  });
  if (!job) return;
  let data;
  try {
    data = await execute(job, config);
  } catch {
    data = null;
  }
  const ok = Boolean(data?.proof && data?.result);
  await rpc("compass_finish", {
    job: job.id,
    p,
    ok,
    result: ok ? data.result.slice(0, 20000) : "",
    proof: ok ? data.proof : "",
  });
}
