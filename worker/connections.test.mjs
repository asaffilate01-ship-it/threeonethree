import test from "node:test";
import assert from "node:assert/strict";
import { publish, receive, validateChannels } from "./channels.mjs";
import { health, searchPerformance } from "./observations.mjs";
const t = {
  from: "+441234567890",
  account: "AC" + "1".repeat(32),
  secret: "TEST_CHANNEL",
  owner: "admin",
  enabled: true,
  incoming: true,
};
process.env.TEST_CHANNEL = "test";
const c = { project: "p", tools: { WhatsApp: t } };
const ok = (data) => ({ ok: true, json: async () => data });
test("Twilio sender, channel, recipient and consent gates", async () => {
  for (const provider of ["SMS", "WhatsApp"]) {
    const job = { provider, recipient: "+441234567891", body: "Hello" };
    const result = await publish(job, t, async (url, opt) => {
      assert.equal(new URL(url).host, "api.twilio.com");
      assert.equal(opt.redirect, "error");
      const prefix = provider === "SMS" ? "" : "whatsapp:";
      assert.equal(opt.body.get("From"), prefix + t.from);
      assert.equal(opt.body.get("To"), prefix + job.recipient);
      return ok({ sid: "SM01" });
    });
    assert.equal(result.proof, "SM01");
    await assert.rejects(publish(job, { ...t, enabled: false }));
    await assert.rejects(publish({ ...job, recipient: "bad" }, t));
  }
});
test("inbound messages stay within one account, project and channel", async () => {
  assert.throws(() => validateChannels([c, { ...c, project: "other" }]));
  const row = {
    from: "whatsapp:+441234567891",
    to: "whatsapp:" + t.from,
    direction: "inbound",
    sid: "SM" + "a".repeat(32),
    body: "Reply",
  };
  let calls = 0;
  for (let n = 0; n < 2; n++)
    await receive(
      c,
      "WhatsApp",
      async (name, args) => {
        calls++;
        assert.equal(name, "compass_incoming");
        assert.equal(args.p, "p");
        assert.equal(args.sender, "+441234567891");
      },
      async () =>
        ok({
          messages: [
            { ...row, to: "other" },
            { ...row, direction: "outbound-api" },
            row,
          ],
        }),
    );
  assert.equal(calls, 1);
});
test("page post refuses a different target or missing receipt", async () => {
  const settings = { ...t, page: "123456", version: "v27.0" };
  const job = { provider: "Facebook", recipient: "123456", body: "Example" };
  await assert.rejects(publish({ ...job, recipient: "222222" }, settings));
  await assert.rejects(publish(job, settings, async () => ok({})));
  const receipt = await publish(job, settings, async (url, opt) => {
    assert.equal(url, "https://graph.facebook.com/v27.0/123456/feed");
    assert.equal(opt.body.get("message"), "Example");
    return ok({ id: "1_2" });
  });
  assert.equal(receipt.proof, "1_2");
});
test("failed service opens one deterministic task per day without exposing endpoint", async () => {
  const config = { ...c, health: { url: "https://example.test/status" } };
  assert.deepEqual(await health(config, "2026-01-01", async () => ok({})), []);
  const [failure] = await health(config, "2026-01-01", async () => ({
    ok: false,
    status: 503,
  }));
  assert.match(failure.body, /503/);
  assert.doesNotMatch(failure.body, /example/);
  await assert.rejects(
    health({ ...c, health: { url: "http://example.test" } }, "2026-01-01"),
  );
});
test("search query summary uses a scoped site, delayed seven day window and average position", async () => {
  const k = "TEST_CHANNEL";
  const [report] = await searchPerformance(
    {
      ...c,
      search: {
        site: "https://example.test/",
        clientEnv: k,
        secretEnv: k,
        refreshEnv: k,
      },
    },
    "2026-12-19",
    async (url, options) => {
      if (url.includes("oauth2.")) return ok({ access_token: "fake" });
      assert.match(url, /https%3A%2F%2Fexample.test%2F/);
      assert.equal(JSON.parse(options.body).startDate, "2026-12-10");
      return ok({
        rows: [
          {
            keys: ["keyword"],
            clicks: 8,
            impressions: 100,
            ctr: 0.08,
            position: 3.4,
          },
        ],
      });
    },
  );
  assert.match(report.body, /keyword · 8 · 100 · 8.0% · 3.4/);
});
