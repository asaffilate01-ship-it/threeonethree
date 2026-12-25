import { reconcile, operatorInput } from "./compass-ai-projects.mjs";
import assert from "node:assert/strict";
const rows = Array.from({ length: 150 }, () => ({
  id: crypto.randomUUID(),
  name: "Test",
}));
const label = (row) => row.name + " [" + row.id + "]";
const data = [];
let posts = 0;
async function mock(path, body) {
  if (body) {
    posts++;
    const r = { ...body, id: "proj_" + data.length, status: "active" };
    data.push(r);
    return r;
  }
  assert.ok(path.includes("include_archived=true"));
  return path.includes("after=")
    ? { data: data.slice(100), has_more: false }
    : {
        data: data.slice(0, 100),
        has_more: data.length > 100,
        last_id: data[99]?.id,
      };
}
const dry = await reconcile(rows, mock);
assert.equal(posts, 0);
await assert.rejects(reconcile(rows, mock, true), /reviewed plan/);
assert.equal(posts, 0);
const created = await reconcile(rows, mock, true, dry);
const keep = await reconcile(rows, mock);
assert.deepEqual(keep, created);
await assert.rejects(reconcile(rows, mock, true, dry), /Inventory changed/);
assert.deepEqual(await reconcile(rows, mock, true, keep), created);
assert.equal(posts, 150);
await assert.rejects(reconcile([rows[0], rows[0]], mock));
await assert.rejects(
  reconcile([{ ...rows[1], provider: "proj_0" }], mock),
);

// Archived identities must prevent creation, even on later pages.
for (const onSecondPage of [false, true]) {
  const archived = {
    id: "proj_old",
    name: label(rows[0]),
    status: "archived",
  };
  let archivePosts = 0;
  const archivedMock = async (path, body) => {
    if (body) {
      archivePosts++;
      throw Error("Must never post");
    }
    assert.ok(path.includes("include_archived=true"));
    if (onSecondPage && !path.includes("after="))
      return {
        data: [{ id: "proj_first", name: "Other", status: "active" }],
        has_more: true,
        last_id: "proj_first",
      };
    return { data: [archived], has_more: false };
  };
  await assert.rejects(reconcile([rows[0]], archivedMock), /Resolve existing project/);
  await assert.rejects(
    reconcile([rows[0]], archivedMock, true, [dry[0]]),
    /Resolve existing project/,
  );
  assert.equal(archivePosts, 0);
}
// A changed match, modified label, or reordered manifest fails before any POST.
let conflictPosts = 0;
const appeared = async (path, body) => {
  if (body) conflictPosts++;
  return {
    data: [{ id: "proj_new", name: label(rows[1]), status: "active" }],
    has_more: false,
  };
};
await assert.rejects(reconcile(rows.slice(0, 2), appeared, true, dry.slice(0, 2)), /Inventory changed/);
assert.equal(conflictPosts, 0);
const empty = async (path, body) => {
  if (body) conflictPosts++;
  return { data: [], has_more: false };
};
await assert.rejects(reconcile(rows.slice(0, 2), empty, true, dry.slice(0, 2).reverse()), /Inventory changed/);
await assert.rejects(reconcile([rows[0]], empty, true, [{ ...dry[0], label: "Modified" }]), /Inventory changed/);
assert.equal(conflictPosts, 0);
// A malformed/duplicated page is not treated as an empty inventory.
await assert.rejects(
  reconcile([rows[0]], async () => ({
    data: [
      { id: "proj_duplicate", name: "One", status: "active" },
      { id: "proj_duplicate", name: "Two", status: "archived" },
    ],
    has_more: false,
  })),
  /Invalid or duplicate inventory/,
);

// CLI validation is exercised without contacting the provider.
const manifest = JSON.stringify({
  format: "compass-provisioning-plan-1",
  organisation: "org_verified",
  plan: dry,
});
const read = (path) =>
  path === "inventory.json" ? JSON.stringify(rows) : manifest;
assert.equal(operatorInput(["inventory.json"], "org_verified", read).apply, false);
assert.throws(() => operatorInput(["inventory.json", "--apply=org_verified"], "org_verified", read), /Use inventory/);
assert.throws(() => operatorInput(["inventory.json", "--apply=org_wrong", "plan.json"], "org_verified", read), /Wrong verified/);
assert.throws(() => operatorInput(["inventory.json", "--apply=org_wrong", "plan.json"], "org_wrong", read), /Invalid reviewed organisation/);
const args = operatorInput(["inventory.json", "--apply=org_verified", "plan.json"], "org_verified", read);
assert.equal(args.apply, true);
assert.deepEqual(args.reviewed, dry);
console.log("Synthetic provisioning, archived pagination and reviewed-manifest checks passed");
