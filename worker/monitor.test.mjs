import { test } from "node:test";
import assert from "node:assert/strict";
import { inspect, findings, monitor } from "./monitor.mjs";
const sha = "b".repeat(40);
const config = {
  project: "p",
  repository: "team/project",
  branch: "main",
  token: "test",
  expected: ["android", "ios"],
};
const mock = async (path) => ({
  ok: true,
  json: async () =>
    path.includes("/commits/")
      ? { sha }
      : path.includes("/actions/")
        ? { workflow_runs: [{ head_sha: sha, conclusion: "failure" }] }
        : path.includes("/pulls?")
          ? []
          : {
              tree: [
                {
                  type: "blob",
                  path: "android/app/src/main/AndroidManifest.xml",
                },
              ],
            },
});
test("read-only fixed repository requests and deterministic issue topics", async () => {
  const r = await inspect(config, async (path, init) => {
    assert.equal(init.redirect, "error");
    assert.equal(new URL(path).origin, "https://api.github.com");
    return mock(path);
  });
  assert.equal(r.signals.android, true);
  assert.equal(r.signals.ios, false);
  assert.deepEqual(
    findings(config, r).map((x) => x.title),
    ["Review failed CI", "Check missing ios source"],
  );
  assert.deepEqual(findings(config, r), findings(config, r));
  await assert.rejects(inspect({ ...config, repository: "../project" }, mock));
  await assert.rejects(inspect(config, async () => ({ ok: false })));
});
test("rejects elevated monitor account before creating tasks", async () => {
  process.env.TEST_MONITOR = "fake";
  const env = "TEST_MONITOR";
  let writes = 0;
  const request = async (url) => {
    if (typeof url === "string") return mock(url);
    if (url.pathname.endsWith("/compass_pack")) writes++;
    return {
      ok: true,
      json: async () =>
        url.pathname.endsWith("/token")
          ? { user: { id: "bot" }, access_token: "sample" }
          : { admin: true },
    };
  };
  await assert.rejects(
    monitor(
      {
        ...config,
        identity: "bot",
        tokenEnv: env,
        keyEnv: env,
        loginEnv: env,
        passwordEnv: env,
      },
      new URL("https://example.test"),
      request,
    ),
    /manager/,
  );
  assert.equal(writes, 0);
  delete process.env.TEST_MONITOR;
});
