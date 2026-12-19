// Specific to the verified pre-release schema. Never runs a database connection.
import { readFileSync, readdirSync } from "node:fs";
export const pending = [
  "20261219145000",
  "20260906110000",
  "20261219150000",
  "20261219151000",
  "20261219152000",
  "20261219153000",
  "20261219154000",
  "20261219155000",
];
export function upgradePlan() {
  const dir = "supabase/migrations/";
  const files = readdirSync(dir);
  return pending.map((stamp) => {
    const matches = files.filter((f) => f.startsWith(stamp + "_"));
    if (matches.length !== 1)
      throw Error("Unexpected migration count for " + stamp);
    const file = matches[0];
    return { version: stamp, file, sql: readFileSync(dir + file, "utf8") };
  });
}
