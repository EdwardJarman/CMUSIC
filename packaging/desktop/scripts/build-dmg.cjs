const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const appPath = path.resolve(__dirname, "..", "dist-electron", "mac-arm64", "SONARA.app");
const dmgPath = path.resolve(__dirname, "..", "dist-electron", "SONARA-macOS-arm64.dmg");

if (!fs.existsSync(appPath)) {
  console.error("Missing packaged SONARA.app at:", appPath);
  process.exit(1);
}

const stage = fs.mkdtempSync(path.join(os.tmpdir(), "sonara-dmg-"));
try {
  execFileSync("ditto", [appPath, path.join(stage, "SONARA.app")], { stdio: "inherit" });
  fs.symlinkSync("/Applications", path.join(stage, "Applications"));
  if (fs.existsSync(dmgPath)) fs.unlinkSync(dmgPath);
  execFileSync(
    "hdiutil",
    ["create", "-volname", "SONARA Studio", "-srcfolder", stage, "-ov", "-format", "UDZO", dmgPath],
    { stdio: "inherit" }
  );
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
