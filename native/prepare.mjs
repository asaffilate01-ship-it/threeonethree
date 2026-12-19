import { cpSync, existsSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
if (!existsSync("../dist/index.html"))
  throw Error("Run npm run build at the repository root first");
if (existsSync("www")) rmSync("www", { recursive: true });
cpSync("../dist", "www", { recursive: true });
function cap(...args) {
  execFileSync(
    process.execPath,
    ["node_modules/@capacitor/cli/bin/capacitor", ...args],
    { stdio: "inherit" },
  );
}
for (const platform of ["android", "ios"])
  if (!existsSync(platform)) cap("add", platform);
cap("sync");
