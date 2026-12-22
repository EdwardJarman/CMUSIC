const fs = require("node:fs");
const path = require("node:path");

const src = path.resolve(__dirname, "..", "..", "..", "dist", "index.html");
const destDir = path.resolve(__dirname, "..", "app");
const dest = path.join(destDir, "index.html");

if (!fs.existsSync(src)) {
  console.error("Missing built web bundle at:", src);
  process.exit(1);
}

fs.mkdirSync(destDir, { recursive: true });
fs.copyFileSync(src, dest);

const stat = fs.statSync(dest);
if (stat.size === 0) {
  console.error("Copied index.html is empty:", dest);
  process.exit(1);
}

console.log(`Copied ${src} -> ${dest} (${stat.size} bytes)`);
