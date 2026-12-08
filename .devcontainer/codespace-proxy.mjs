import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, "..", "Kiaro", "frontend", "dist");
const API_HOST = "127.0.0.1";
const API_PORT = 8000;
const LISTEN_PORT = Number(process.env.KAIRO_CODESPACE_PORT || process.env.PORT || 5173);

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
};

function proxyApi(req, res) {
  const upstream = http.request(
    {
      hostname: API_HOST,
      port: API_PORT,
      path: req.url,
      method: req.method,
      headers: {
        ...req.headers,
        host: `${API_HOST}:${API_PORT}`,
      },
    },
    (upRes) => {
      res.writeHead(upRes.statusCode || 502, upRes.headers);
      if (typeof res.flushHeaders === "function") {
        res.flushHeaders();
      }
      upRes.pipe(res);
    },
  );
  upstream.setTimeout(120000);
  upstream.on("error", (err) => {
    if (!res.headersSent) {
      res.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
    }
    res.end(JSON.stringify({ error: "kairo-api unreachable", detail: err.message }));
  });
  req.pipe(upstream);
}

function serveStatic(req, res) {
  const reqPath = decodeURIComponent((req.url || "/").split("?")[0]);
  const relPath = reqPath === "/" ? "index.html" : reqPath.replace(/^\/+/, "");
  let target = path.resolve(DIST_DIR, relPath);
  if (!target.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }
  if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    target = path.join(DIST_DIR, "index.html");
  }
  if (!fs.existsSync(target)) {
    res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("KAIRO frontend bundle not built yet. Check /tmp/kairo-api.log or run npm run build.");
    return;
  }
  const ext = path.extname(target).toLowerCase();
  res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
  fs.createReadStream(target).pipe(res);
}

const server = http.createServer((req, res) => {
  if ((req.url || "").startsWith("/api")) {
    proxyApi(req, res);
    return;
  }
  serveStatic(req, res);
});

server.listen(LISTEN_PORT, "0.0.0.0", () => {
  console.log(`[codespace-proxy] Serving ${DIST_DIR} and /api -> ${API_HOST}:${API_PORT} on :${LISTEN_PORT}`);
});
