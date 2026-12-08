// Máy chủ web: phục vụ giao diện + API nội bộ. Không cần thư viện ngoài (Node >= 18).
const http = require("http");
const fs = require("fs");
const path = require("path");
const { ShopeeAffiliate, DemoAffiliate } = require("./lib/shopee");
const { LocalAffiliate } = require("./lib/local");

// --- đọc .env (đơn giản, không cần dotenv) ---
const envFile = path.join(__dirname, ".env");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const env = process.env;
const PORT = Number(env.PORT) || 3000;
// Chế độ: "api" (có AppID/Secret) | "local" (không cần API: nhập CSV + Affiliate ID) | "demo" (dữ liệu giả)
const MODE = env.DEMO === "1" ? "demo" : env.SHOPEE_APP_ID && env.SHOPEE_APP_SECRET ? "api" : "local";
const DEMO = MODE === "demo";
const REFRESH_MINUTES = Number(env.REFRESH_MINUTES ?? 60);
const AUTO_LIMIT = Math.min(Number(env.AUTO_LIMIT) || 50, 50);
const AUTO_KEYWORDS = (env.AUTO_KEYWORDS || "").split(",").map((s) => s.trim()).filter(Boolean);
const DEFAULT_SUB_IDS = (env.DEFAULT_SUB_IDS || "").split(",").map((s) => s.trim()).filter(Boolean);
const DATA_FILE = path.join(__dirname, "data", "top.json");

const api = MODE === "demo" ? new DemoAffiliate()
  : MODE === "api" ? new ShopeeAffiliate({ appId: env.SHOPEE_APP_ID, secret: env.SHOPEE_APP_SECRET, url: env.SHOPEE_API_URL })
  : new LocalAffiliate({ affiliateId: env.SHOPEE_AFFILIATE_ID, file: path.join(__dirname, "data", "products.json") });

// --- bộ nhớ đệm kết quả tìm kiếm (5 phút) để tránh gọi API lặp ---
const cache = new Map();
async function cached(key, fn, ttl = 5 * 60000) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < ttl) return hit.v;
  const v = await fn();
  cache.set(key, { t: Date.now(), v });
  if (cache.size > 500) cache.delete(cache.keys().next().value);
  return v;
}

// --- tự động quét "Top bán chạy" theo lịch ---
let snapshot = fs.existsSync(DATA_FILE) ? JSON.parse(fs.readFileSync(DATA_FILE, "utf8")) : { updatedAt: null, groups: [] };
let refreshing = false;
async function refreshTop() {
  if (refreshing) return;
  refreshing = true;
  const groups = [];
  const targets = [{ label: MODE === "local" ? "🔥 Tất cả sản phẩm đã nhập" : "🔥 Top toàn sàn", keyword: "", listType: MODE === "local" ? "all" : "topPerforming" }, ...AUTO_KEYWORDS.map((k) => ({ label: k, keyword: k, listType: "all" }))];
  for (const t of targets) {
    try {
      const r = await api.productOffers({ keyword: t.keyword, sort: "sales", listType: t.listType, limit: AUTO_LIMIT });
      groups.push({ label: t.label, keyword: t.keyword, items: r.nodes || [] });
    } catch (e) {
      groups.push({ label: t.label, keyword: t.keyword, items: [], error: e.message });
    }
    if (MODE === "api") await new Promise((r) => setTimeout(r, 1200)); // giãn cách để không vượt giới hạn gọi API
  }
  snapshot = { updatedAt: new Date().toISOString(), mode: MODE, groups };
  fs.writeFileSync(DATA_FILE, JSON.stringify(snapshot));
  refreshing = false;
  console.log(`[${snapshot.updatedAt}] Đã làm mới top: ${groups.map((g) => `${g.label}=${g.items.length}`).join(", ")}`);
}

// --- tiện ích HTTP ---
function send(res, code, body, type = "application/json; charset=utf-8") {
  res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function readBody(req, max = 1e5) {
  return new Promise((resolve, reject) => {
    let d = "";
    req.on("data", (c) => { d += c; if (d.length > max) { reject(new Error("Dữ liệu quá lớn")); req.destroy(); } });
    req.on("end", () => { try { resolve(d ? JSON.parse(d) : {}); } catch (e) { reject(e); } });
  });
}
function authorized(req) {
  if (!env.SITE_PASSWORD) return true;
  const h = req.headers.authorization || "";
  const [, b64] = h.split(" ");
  const pass = b64 ? Buffer.from(b64, "base64").toString().split(":").slice(1).join(":") : "";
  return pass === env.SITE_PASSWORD;
}
function toCsv(items) {
  const cols = ["productName", "shopName", "price", "sales", "ratingStar", "commissionRate", "commission", "offerLink", "productLink"];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return "﻿" + [cols.join(","), ...items.map((it) => cols.map((c) => esc(it[c])).join(","))].join("\n");
}
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png" };

const server = http.createServer(async (req, res) => {
  if (!authorized(req)) {
    res.writeHead(401, { "WWW-Authenticate": 'Basic realm="RDSAFF"' });
    return res.end("Cần đăng nhập");
  }
  const url = new URL(req.url, "http://x");
  try {
    if (url.pathname === "/api/status") {
      return send(res, 200, { mode: MODE, demo: DEMO, affiliateId: MODE === "local" ? !!env.SHOPEE_AFFILIATE_ID : undefined, total: MODE === "local" ? api.items.length : undefined, refreshMinutes: REFRESH_MINUTES, keywords: AUTO_KEYWORDS, updatedAt: snapshot.updatedAt, refreshing });
    }
    if (url.pathname === "/api/top") {
      if (url.searchParams.get("format") === "csv") {
        const all = snapshot.groups.flatMap((g) => g.items);
        res.setHeader("Content-Disposition", 'attachment; filename="top-shopee.csv"');
        return send(res, 200, toCsv(all), "text/csv; charset=utf-8");
      }
      return send(res, 200, snapshot);
    }
    if (url.pathname === "/api/refresh" && req.method === "POST") {
      refreshTop().catch((e) => console.error(e));
      return send(res, 202, { ok: true });
    }
    if (url.pathname === "/api/search") {
      const p = Object.fromEntries(url.searchParams);
      const opts = { keyword: p.keyword || "", sort: p.sort || "sales", listType: p.listType || "all", catId: p.catId, shopId: p.shopId, page: Number(p.page) || 1, limit: Number(p.limit) || 50 };
      const r = await cached(JSON.stringify(opts), () => api.productOffers(opts));
      if (p.format === "csv") {
        res.setHeader("Content-Disposition", 'attachment; filename="shopee-search.csv"');
        return send(res, 200, toCsv(r.nodes || []), "text/csv; charset=utf-8");
      }
      return send(res, 200, r);
    }
    if (url.pathname === "/api/import" && req.method === "POST") {
      if (MODE !== "local") return send(res, 400, { error: "Chỉ dùng được ở chế độ không API" });
      const b = await readBody(req, 20e6);
      const subIds = (b.subIds && b.subIds.length ? b.subIds : DEFAULT_SUB_IDS).map(String);
      let r;
      try { r = Array.isArray(b.items) ? api.importItems(b.items, { mode: b.mode, subIds }) : api.import(String(b.text || ""), { mode: b.mode, subIds }); }
      catch (e) { return send(res, 400, { error: e.message }); }
      cache.clear();
      await refreshTop();
      return send(res, 200, r);
    }
    if (url.pathname === "/api/clear" && req.method === "POST" && MODE === "local") {
      api.clear(); cache.clear(); await refreshTop();
      return send(res, 200, { ok: true });
    }
    if (url.pathname === "/api/shortlink" && req.method === "POST") {
      const b = await readBody(req);
      const urls = (Array.isArray(b.urls) ? b.urls : [b.url]).filter(Boolean).slice(0, 50);
      const subIds = (b.subIds && b.subIds.length ? b.subIds : DEFAULT_SUB_IDS).map(String);
      const out = [];
      for (const u of urls) {
        if (!/^https?:\/\/([a-z0-9-]+\.)*(shopee\.vn|shp\.ee)\//i.test(u)) { out.push({ url: u, error: "Không phải link Shopee" }); continue; }
        try { out.push({ url: u, shortLink: await api.shortLink(u, subIds) }); }
        catch (e) { out.push({ url: u, error: e.message }); }
      }
      return send(res, 200, { results: out });
    }
    // file tĩnh
    let file = path.normalize(path.join(__dirname, "public", url.pathname === "/" ? "index.html" : url.pathname));
    if (!file.startsWith(path.join(__dirname, "public")) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, "Not found", "text/plain");
    return send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] || "application/octet-stream");
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: e.message });
  }
});

server.listen(PORT, () => {
  console.log(`RDSAFF chạy tại http://localhost:${PORT}  – chế độ: ${{ api: "Open API", local: "không API (nhập CSV + Affiliate ID)", demo: "DEMO dữ liệu giả" }[MODE]}`);
  if (MODE === "local" && !env.SHOPEE_AFFILIATE_ID) console.warn("⚠ Chưa đặt SHOPEE_AFFILIATE_ID: link dán vào sẽ không có mã affiliate.");
  if (!snapshot.updatedAt || snapshot.mode !== MODE) refreshTop();
  if (REFRESH_MINUTES > 0 && MODE !== "local") setInterval(refreshTop, REFRESH_MINUTES * 60000);
});
