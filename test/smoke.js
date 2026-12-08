// Kiểm tra nhanh ở chế độ DEMO: khởi động server, gọi các API chính.
const { spawn } = require("child_process");
const path = require("path");
const port = 3911;
const srv = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], { env: { ...process.env, DEMO: "1", PORT: String(port), SITE_PASSWORD: "", REFRESH_MINUTES: "0", AUTO_KEYWORDS: "tai nghe" }, stdio: "inherit" });
const base = `http://localhost:${port}`;
const ok = (c, m) => { if (!c) { console.error("FAIL:", m); srv.kill(); process.exit(1); } console.log("ok -", m); };
setTimeout(async () => {
  const s = await (await fetch(base + "/api/search?keyword=son&sort=sales")).json();
  ok(s.nodes.length > 0 && s.nodes[0].offerLink, "search trả về sản phẩm có offerLink");
  ok(s.nodes.every((n, i, a) => i === 0 || Number(a[i - 1].sales) >= Number(n.sales)), "sắp xếp theo lượt bán giảm dần");
  const l = await (await fetch(base + "/api/shortlink", { method: "POST", body: JSON.stringify({ urls: ["https://shopee.vn/a-i.1.2", "https://evil.com/x"] }) })).json();
  ok(l.results[0].shortLink && l.results[1].error, "đổi link + chặn link không phải Shopee");
  await new Promise((r) => setTimeout(r, 3000));
  const t = await (await fetch(base + "/api/top")).json();
  ok(t.groups.length === 2 && t.groups[0].items.length > 0, "top tự động có dữ liệu");
  const csv = await (await fetch(base + "/api/top?format=csv")).text();
  ok(csv.includes("offerLink"), "xuất CSV");
  ok((await fetch(base + "/../server.js")).status === 404, "không lộ file ngoài public");
  srv.kill(); console.log("Tất cả OK");
}, 800);
