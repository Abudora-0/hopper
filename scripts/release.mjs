// Builds the signed installer, copies it to releases/ with the update manifest
// and deletes the release build output, which is over 1.5 GB and not needed
// once the installer exists.
import { execSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const SITE = "https://hopperr.vercel.app";
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const setup = `Hopper_${version}_x64-setup.exe`;
const target = join("src-tauri", "target", "release");
const bundle = join(target, "bundle", "nsis");

// Kept outside the repo. Losing it means installed copies can no longer update.
const key = process.env.TAURI_SIGNING_PRIVATE_KEY ?? join(homedir(), ".tauri", "hopper-updater.key");
if (!process.env.TAURI_SIGNING_PRIVATE_KEY && !existsSync(key)) {
  throw new Error(`Updater key not found at ${key}.`);
}
execSync("pnpm tauri build", {
  stdio: "inherit",
  env: {
    ...process.env,
    TAURI_SIGNING_PRIVATE_KEY: key,
    TAURI_SIGNING_PRIVATE_KEY_PASSWORD: process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD ?? "",
  },
});

mkdirSync("releases", { recursive: true });
copyFileSync(join(bundle, setup), join("releases", setup));
const signature = readFileSync(join(bundle, `${setup}.sig`), "utf8").trim();
const manifest = {
  version,
  notes: releaseNotes(version),
  pub_date: new Date().toISOString(),
  platforms: {
    "windows-x86_64": { signature, url: `${SITE}/downloads/${setup}` },
  },
};
writeFileSync(join("releases", "latest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`Saved releases/${setup} and releases/latest.json`);

rmSync(target, { recursive: true, force: true });
console.log(`Removed ${target}`);

/** The CHANGELOG.md section for this version, without its heading. */
function releaseNotes(version) {
  const text = readFileSync("CHANGELOG.md", "utf8");
  const start = text.indexOf(`## ${version}`);
  if (start < 0) throw new Error(`CHANGELOG.md has no "## ${version}" section.`);
  const body = text.slice(text.indexOf("\n", start) + 1);
  const end = body.search(/^## /m);
  return (end < 0 ? body : body.slice(0, end)).trim();
}
