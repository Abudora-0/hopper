// Builds the installer, copies it to releases/ and deletes the release build
// output, which is over 1.5 GB and not needed once the installer exists.
import { execSync } from "node:child_process";
import { copyFileSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const target = join("src-tauri", "target", "release");
const bundle = join(target, "bundle", "nsis");

execSync("pnpm tauri build", { stdio: "inherit" });

mkdirSync("releases", { recursive: true });
for (const file of readdirSync(bundle).filter((f) => f.endsWith(".exe"))) {
  copyFileSync(join(bundle, file), join("releases", file));
  console.log(`Saved releases/${file}`);
}
rmSync(target, { recursive: true, force: true });
console.log(`Removed ${target}`);
