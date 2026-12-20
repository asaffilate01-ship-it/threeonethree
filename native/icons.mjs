// The top 200 px of the approved 768 x 344 wordmark contain the crown.
import sharp from "sharp";
const source = "../public/itechloungelab.webp";
export async function icon(path, size, scale = 0.72) {
  const width = Math.round(size * scale);
  const crown = await sharp(source)
    .extract({ left: 196, top: 0, width: 376, height: 200 })
    .resize(width)
    .png()
    .toBuffer();
  await sharp({
    create: { width: size, height: size, channels: 3, background: "white" },
  })
    .composite([{ input: crown, gravity: "centre" }])
    .removeAlpha()
    .png()
    .toFile(path);
}
if (process.argv.includes("--web")) {
  for (const size of [180, 192, 512])
    await icon(
      "../public/compass-" + size + ".png",
      size,
      size === 512 ? 0.64 : 0.78,
    );
}
