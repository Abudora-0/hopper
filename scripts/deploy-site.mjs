// Copies the built installer and update manifest next to the landing page and
// deploys it to Vercel. Both stay out of git, so deploys have to run from a
// machine that has them.
import { execSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const setup = `Hopper_${version}_x64-setup.exe`;
const source = join("releases", setup);
const manifest = join("releases", "latest.json");

for (const file of [source, manifest]) {
  if (!existsSync(file)) throw new Error(`${file} not found. Run "pnpm release" first.`);
}
if (JSON.parse(readFileSync(manifest, "utf8")).version !== version) {
  throw new Error(`${manifest} is for another version. Run "pnpm release" again.`);
}
if (!readFileSync(join("site", "index.html"), "utf8").includes(setup)) {
  throw new Error(`site/index.html doesn't link to ${setup}. Update the version and checksum there first.`);
}

mkdirSync(join("site", "downloads"), { recursive: true });
mkdirSync(join("site", "updates"), { recursive: true });
copyFileSync(source, join("site", "downloads", setup));
// Installed copies read this to find new versions.
copyFileSync(manifest, join("site", "updates", "latest.json"));
execSync("vercel deploy site --prod --yes", { stdio: "inherit" });
