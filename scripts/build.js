const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const outDir = path.join(root, "dist");
const files = [
  "index.html",
  "styles.css",
  "app.js",
  "manifest.webmanifest",
  "service-worker.js",
  "README.md",
  "assets/raze-mark.svg",
  "assets/icon-192.svg",
  "assets/icon-512.svg",
  "src/app.js",
  "src/data.js",
  "src/icons.js",
  "src/store.js",
];

fs.rmSync(outDir, { recursive: true, force: true });

for (const file of files) {
  const source = path.join(root, file);
  const target = path.join(outDir, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
}

fs.writeFileSync(path.join(outDir, "_redirects"), "/* /index.html 200\n");
fs.writeFileSync(
  path.join(outDir, "_headers"),
  [
    "/*",
    "  X-Content-Type-Options: nosniff",
    "  Referrer-Policy: no-referrer",
    "  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()",
    "  Content-Security-Policy: default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'",
    "",
    "/service-worker.js",
    "  Cache-Control: no-cache",
    "",
  ].join("\n"),
);

console.log(`Built ${files.length} files into ${path.relative(root, outDir)}`);
