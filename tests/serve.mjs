// Serves dist/ (after `npm run build:pages`) the way Cloudflare Pages does:
// /about is about.html, and an unknown address gets 404.html with status 404.
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
};
const isFile = (path) => existsSync(path) && statSync(path).isFile();

createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://localhost").pathname));
  const base = join("dist", path);
  const file = [base, `${base}.html`, join(base, "index.html")].find(isFile);
  const served = file ?? join("dist", "404.html");
  res.writeHead(file ? 200 : 404, { "content-type": TYPES[extname(served)] ?? "application/octet-stream" });
  res.end(readFileSync(served));
}).listen(Number(process.argv[2]), "127.0.0.1");
