import { test } from "node:test";
import assert from "node:assert/strict";
import { perform, processNext, https } from "./actions.mjs";
const c = {
  project: "a",
  tools: { Resend: { secret: "TEST_KEY", from: "a@example.test" } },
};
const job = {
  provider: "Resend",
  recipient: "b@example.test",
  body: "body",
  title: "subject",
  id: "job",
};
test("fixed sender and idempotent delivery request", async () => {
  process.env.TEST_KEY = "fixture";
  await perform(job, c, async (url, key, payload, h) => {
    assert.equal(payload.from, c.tools.Resend.from);
    assert.equal(h["Idempotency-Key"], job.id);
    return { id: "ok" };
  });
  await assert.rejects(
    perform({ ...job, recipient: "b@example.test\ncc:x" }, c),
  );
  await assert.rejects(perform({ ...job, provider: "MCP" }, c));
  assert.throws(() => https("http://example.test"));
});
test("ambiguous result is parked and never blindly sent twice", async () => {
  let calls = 0;
  await processNext(
    c,
    async (name, args) => {
      if (name === "compass_take") return job;
      assert.equal(args.ok, false);
      assert.equal(args.p, c.project);
    },
    async () => {
      calls++;
      throw Error();
    },
  );
  assert.equal(calls, 1);
});
