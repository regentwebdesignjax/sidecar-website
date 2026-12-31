/**
 * Builds the app screenshots the site serves, from the raw simulator captures in
 * the sidecar-ios repo (artwork/screenshots/raw-1.2).
 *
 *   node scripts/build-device-images.mjs [folder of raw captures]
 *
 * With no folder it looks in a sidecar-ios checkout beside this repo.
 *
 * The RAW files are clean full-bleed 1320x2868 captures — no marketing caption,
 * no device bezel, square corners. That matters for two reasons:
 *
 *  - The corner radius is applied in CSS instead of being baked in, so it stays
 *    a true circular arc at every rendered size (see `.screen-radius`).
 *  - Nothing of the surrounding artwork can bleed in at the edges. The earlier
 *    images were cropped out of the App Store marketing slides and caught a
 *    sliver of the teal background along the sides.
 *
 * Keep the output aspect ratio at 1320:2868 — `.screen-radius` is calibrated to
 * it, and a different ratio would make the corners elliptical.
 */
import sharp from "sharp";
import { access, mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";

const SRC = path.resolve(
  process.argv[2] ??
    path.join(import.meta.dirname, "..", "..", "sidecar-ios", "artwork", "screenshots", "raw-1.2"),
);
const OUT = path.join(import.meta.dirname, "..", "public", "device");

/** Half of 1320x2868 — an exact 2:1 downscale, so no resampling softness. */
const WIDTH = 660;

const FILES = {
  "home.png": "home",
  "envelope.png": "envelopes",
  "activity.png": "activity",
  "reports.png": "reports",
  "upcoming.png": "schedule",
  "paycheck.png": "split-income",
  "split.png": "split-expense",
};

// Check the captures are all there before clearing the old images.
await Promise.all(Object.keys(FILES).map((file) => access(path.join(SRC, file))));

await mkdir(OUT, { recursive: true });

// Clear anything left from a previous run so renamed files cannot linger.
for (const file of await readdir(OUT)) {
  await rm(path.join(OUT, file), { force: true });
}

for (const [file, name] of Object.entries(FILES)) {
  const info = await sharp(path.join(SRC, file))
    .resize({ width: WIDTH })
    .webp({ quality: 86 })
    .toFile(path.join(OUT, `${name}.webp`));
  console.log(
    `${name}.webp  ${info.width}x${info.height}  ${(info.size / 1024).toFixed(0)}KB`,
  );
}
