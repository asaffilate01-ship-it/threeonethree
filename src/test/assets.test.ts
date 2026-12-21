import { expect, it } from "vitest";
import { Asset, reminder, cost, gaps } from "@/casework/assetModel";
const row: Asset = {
  name: "compass.example",
  area: "Domain",
  due: null,
  state: "Draft",
  project: "sample",
  details: {},
};
it("flags unknown registration details without fabricating a renewal", () => {
  expect(gaps(row)).toEqual(
    expect.arrayContaining(["registrar", "renewal date"]),
  );
  expect(reminder(row, "2026-12-21")).toBe("");
});
it("uses the earlier SSL or renewal date across all reminder bands", () => {
  for (const n of [1, 7, 14, 30, 60, 90]) {
    const ssl = new Date(Date.UTC(2027, 0, 1 + n)).toISOString().slice(0, 10);
    expect(
      reminder({ ...row, due: "2028-01-01", details: { ssl } }, "2027-01-01"),
    ).toContain(" " + n + " ");
  }
  expect(reminder({ ...row, due: "2026-12-20" }, "2026-12-21")).toBe("Overdue");
  expect(reminder({ ...row, due: "2026-12-21" }, "2026-12-21")).toBe(
    "Due today",
  );
});
it("excludes archived assets and one-off charges from annual costs", () => {
  expect(cost({ ...row, details: { price: "10", billing: "Monthly" } })).toBe(
    120,
  );
  expect(
    cost({
      ...row,
      state: "Archived",
      details: { price: "10", billing: "Annual" },
    }),
  ).toBe(0);
  expect(cost({ ...row, details: { price: "10", billing: "One-off" } })).toBe(
    0,
  );
});
