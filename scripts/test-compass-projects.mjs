import { reconcile } from "./compass-ai-projects.mjs";
import assert from "node:assert/strict";
const rows = Array.from({ length: 150 }, () => ({
  id: crypto.randomUUID(),
  name: "Test",
}));
const data = [];
async function mock(path, body) {
  if (body) {
    const r = { ...body, id: "proj_" + data.length, status: "active" };
    data.push(r);
    return r;
  }
  return path.includes("after=")
    ? { data: data.slice(100), has_more: false }
    : {
        data: data.slice(0, 100),
        has_more: data.length > 100,
        last_id: data[99]?.id,
      };
}
await reconcile(rows, mock);
assert.equal(data.length, 0);
const created = await reconcile(rows, mock, true);
assert.deepEqual(await reconcile(rows, mock, true), created);
assert.equal(data.length, 150);
await assert.rejects(reconcile([rows[0], rows[0]], mock, true));
await assert.rejects(
  reconcile([{ ...rows[1], provider: "proj_0" }], mock, true),
);
console.log("Synthetic provisioning passed");
