import { copyFile, readFile, writeFile } from "node:fs/promises";

const hash = await readFile("dist/models/version.txt", "utf8");
await copyFile("app/icon.svg", "dist/icon.svg");
await copyFile("scripts/offline-worker.js", "dist/sw.js");
const sha = process.env.WORKERS_CI_COMMIT_SHA ?? "";
const release = /^[a-f0-9]{40}$/i.test(sha) ? "\n  X-IdentCloud-Release: " + sha.slice(0, 12) : "";
await writeFile("dist/_headers", `/*${release}
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(self), microphone=(), geolocation=(self)
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-src 'none'; frame-ancestors 'none'; form-action 'self'
/models/${hash.slice(0,12)}/*
  Cache-Control: public, max-age=31536000, immutable
/ort/1.31.1/*
  Cache-Control: public, max-age=31536000, immutable
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/sw.js
  Cache-Control: no-cache
/offline.json
  Cache-Control: no-cache
`);
