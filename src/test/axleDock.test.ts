import { expect, it } from "vitest";
import { products, platform, candidates } from "../data/axleDock";
const find = (id: string) => products.find((b) => b.id === id)!;
it("keeps the platform separate from twelve products", () => {
  expect(new Set([platform, ...products].map((b) => b.id)).size).toBe(13);
  expect(find("fleetsora").focus).toBe("Fleet management");
  expect(find("rovyqo").focus).toBe("Same-day couriers");
});
it("handles accents, old names and exact codes without substring matching", () => {
  const rows = [
    "OnynGo Drop",
    "BIDDRIVE",
    "FleetOS",
    "FleetSora Plus",
    "Other",
  ].map((name) => ({ name, code: name === "Other" ? "MOTORESQ" : null }));
  expect(candidates(find("onyngo-drop"), rows)).toEqual([rows[0]]);
  expect(candidates(find("bidrive"), rows)).toEqual([rows[1]]);
  expect(candidates(find("fleetsora"), rows)).toEqual([rows[2]]);
  expect(candidates(find("motoresq"), rows)).toEqual([rows[4]]);
});
it("keeps UK, German and inactive project candidates separate", () => {
  const rows = [
    { name: "ZIVVO", code: "ZIVVO" },
    { name: "Zivvo UK - ON", code: null, is_active: false },
  ];
  expect(candidates(find("zivvo"), rows)).toEqual(rows);
  expect(candidates(platform, rows)).toEqual([]);
});
