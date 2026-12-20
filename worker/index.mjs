import { observations } from "./observations.mjs";
import { receive, validateChannels } from "./channels.mjs";
import { monitor } from "./monitor.mjs";
import { readFileSync } from "node:fs";
import { https, post, processNext, syncFolder } from "./actions.mjs";
import { setTimeout as sleep } from "node:timers/promises";
const config = JSON.parse(readFileSync(process.env.COMPASS_CONFIG, "utf8"));
const base = https(process.env.COMPASS_URL);
const secret = process.env.COMPASS_SERVICE_KEY;
if (!secret || !config.length || process.env.COMPASS_ACTIVATE !== "yes")
  throw Error("Worker inactive");
validateChannels(config);
const used = new Set(),
  projects = new Set();
for (const c of config) {
  if (!c.project || projects.has(c.project)) throw Error("Duplicate project");
  projects.add(c.project);
  for (const m of c.mailboxes || []) {
    const id = m.address.trim().toLowerCase();
    if (used.has(id) || m.Inbox === m.Sent)
      throw Error("Check mailbox ownership and folders");
    used.add(id);
  }
}
const rpc = (name, args) =>
  post(new URL("/rest/v1/rpc/" + name, base), secret, args, { apikey: secret });
const nextCheck = new Map();
for (;;) {
  for (const c of config) {
    if (c.monitor)
      await observations({ ...c.monitor, project: c.project }, base, nextCheck);
    if (
      c.monitor?.enabled === true &&
      Date.now() >= (nextCheck.get(c.project) || 0)
    ) {
      nextCheck.set(c.project, Date.now() + 86400000);
      try {
        const result = await monitor(
          { ...c.monitor, project: c.project },
          base,
        );
        console.log("Source review", c.project, result);
      } catch {
        console.error("Source review unavailable", c.project);
      }
    }
    try {
      if (c.tools) await processNext(c, rpc);
    } catch {
      console.error("Check dispatch for project", c.project);
    }
    for (const channel of ["SMS", "WhatsApp"]) {
      try {
        if (await receive(c, channel, rpc))
          console.warn("Check message import window", c.project, channel);
      } catch {
        console.error("Check channel import", c.project, channel);
      }
    }
    for (const m of c.mailboxes || [])
      for (const folder of ["Inbox", "Sent"]) {
        try {
          await syncFolder(m, folder, c.project, rpc);
        } catch {
          console.error("Check mailbox for project", c.project, folder);
        }
      }
  }
  await sleep(30000);
}
