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

// Apply the same branding to generated projects after every sync.
const { icon } = await import("./icons.mjs");
await icon(
  "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png",
  1024,
);
for (const [density, size] of Object.entries({
  mdpi: 48,
  hdpi: 72,
  xhdpi: 96,
  xxhdpi: 144,
  xxxhdpi: 192,
})) {
  const root = "android/app/src/main/res/mipmap-" + density + "/ic_launcher";
  await icon(root + ".png", size);
  await icon(root + "_round.png", size, 0.65);
  await icon(root + "_foreground.png", size * 2.25, 0.49);
}
