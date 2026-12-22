const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const distDir = path.join(root, "dist-electron");
const unpackedDir = path.join(distDir, "win-unpacked");
const sfxDir = path.join(root, "build-tools", "7z-sfx");
const sfxStub = path.join(sfxDir, "7zSD.sfx");
const configPath = path.join(sfxDir, "config.txt");
const archivePath = path.join(distDir, "sonara-win-x64.7z");
const outExe = path.join(distDir, "SONARA-Windows-x64.exe");

if (!fs.existsSync(unpackedDir) || !fs.existsSync(sfxStub)) {
  console.error("Missing win-unpacked or 7zSD.sfx stub.");
  process.exit(1);
}

const cacheBase = path.join(os.homedir(), "Library", "Caches", "electron-builder", "7zip@1.0.0");
const sevenZa = fs
  .readdirSync(cacheBase)
  .map((d) => path.join(cacheBase, d, "bin", "7za"))
  .find((p) => fs.existsSync(p));

if (!sevenZa) {
  console.error("Could not find native 7za binary in", cacheBase);
  process.exit(1);
}

if (fs.existsSync(archivePath)) fs.unlinkSync(archivePath);
execFileSync(sevenZa, ["a", "-t7z", "-mx=1", "-mmt=on", archivePath, "."], {
  cwd: unpackedDir,
  stdio: "inherit",
});

const out = fs.createWriteStream(outExe);
for (const part of [sfxStub, configPath, archivePath]) {
  out.write(fs.readFileSync(part));
}
out.end();
