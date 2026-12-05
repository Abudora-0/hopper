// Copies the built installer next to the landing page and deploys it to Vercel.
// The installer stays out of git, so deploys have to run from a machine that has it.
import { execSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const setup = `Hopper_${version}_x64-setup.exe`;
const source = join("releases", setup);

if (!existsSync(source)) {
  throw new Error(`${source} not found. Run "pnpm release" first.`);
}
if (!readFileSync(join("site", "index.html"), "utf8").includes(setup)) {
  throw new Error(`site/index.html doesn't link to ${setup}. Update the version and checksum there first.`);
}

mkdirSync(join("site", "downloads"), { recursive: true });
copyFileSync(source, join("site", "downloads", setup));
execSync("vercel deploy site --prod --yes", { stdio: "inherit" });
