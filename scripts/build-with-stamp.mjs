import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const buildId =
  process.env.SLAP228_BUILD_ID || Date.now().toString(36);

console.log(`[slap228] Stamping PWA build ID: ${buildId}`);

const nextCli = path.resolve(
  process.cwd(),
  "node_modules",
  "next",
  "dist",
  "bin",
  "next"
);

const res = spawnSync(process.execPath, [nextCli, "build"], {
  stdio: "inherit",
  env: {
    ...process.env,
    NEXT_PUBLIC_APP_BUILD_ID: buildId,
  },
});

if (res.status !== 0) {
  process.exit(res.status ?? 1);
}

const outDir = path.resolve(process.cwd(), "out");
const swPath = path.join(outDir, "sw.js");
if (fs.existsSync(swPath)) {
  const raw = fs.readFileSync(swPath, "utf8");
  const stamped = raw.replace(/__SLAP228_BUILD_ID__/g, buildId);
  fs.writeFileSync(swPath, stamped, "utf8");
}

const versionPath = path.join(outDir, "version.json");
fs.writeFileSync(
  versionPath,
  JSON.stringify(
    { buildId, builtAt: new Date().toISOString() },
    null,
    2
  ),
  "utf8"
);

console.log(`[slap228] Wrote out/version.json & stamped out/sw.js (${buildId})`);
