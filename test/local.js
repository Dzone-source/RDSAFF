// Kiểm tra chế độ không API: nhập CSV, sắp theo lượt bán, tạo link an_redir.
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const { parseCsv, num, buildAffLink } = require("../lib/local");

assert.strictEqual(num("1,2k"), 1200);
assert.strictEqual(num("12.345"), 12345);
assert.strictEqual(num("10%"), 0.1);
assert.strictEqual(num("₫199.000"), 199000);
assert.deepStrictEqual(parseCsv('a;b\n"x;1";2\n'), [["a", "b"], ["x;1", "2"]]);
const l = buildAffLink("https://shopee.vn/Tai-nghe-i.111.222?sp_atk=abc", "17312345678", ["fb"]);
assert.ok(l.startsWith("https://s.shopee.vn/an_redir?origin_link=https%3A%2F%2Fshopee.vn%2FTai-nghe-i.111.222&affiliate_id=17312345678&sub_id=fb"), l);
console.log("ok - hàm phân tích");

const dataFile = path.join(__dirname, "..", "data", "products.json");
const backup = fs.existsSync(dataFile) ? fs.readFileSync(dataFile) : null;
const port = 3913, base = `http://localhost:${port}`;
const srv = spawn(process.execPath, [path.join(__dirname, "..", "server.js")], {
  env: { ...process.env, DEMO: "", SHOPEE_APP_ID: "", SHOPEE_APP_SECRET: "", SHOPEE_AFFILIATE_ID: "17312345678", PORT: String(port), SITE_PASSWORD: "", AUTO_KEYWORDS: "tai nghe" },
  stdio: "inherit",
});
const done = (code) => { srv.kill(); if (backup) fs.writeFileSync(dataFile, backup); else fs.rmSync(dataFile, { force: true }); process.exit(code); };
const post = (u, b) => fetch(base + u, { method: "POST", body: JSON.stringify(b) }).then((r) => r.json());
setTimeout(async () => {
  try {
    await post("/api/clear", {});
    const csv = "Tên sản phẩm,Giá,Đã bán,Tỷ lệ hoa hồng,Link sản phẩm\n" +
      '"Tai nghe A",199.000,1.2k,10%,https://shopee.vn/Tai-nghe-A-i.1.11\n' +
      '"Son B",99000,5000,8%,https://shopee.vn/Son-B-i.2.22\n' +
      '"Tai nghe C",299000,300,12%,https://shopee.vn/Tai-nghe-C-i.3.33\n';
    const r = await post("/api/import", { text: csv, mode: "replace" });
    assert.deepStrictEqual(r, { added: 3, total: 3 });
    const links = await post("/api/import", { text: "https://shopee.vn/Ao-D-i.4.44\nhttps://shopee.vn/Son-B-i.2.22" });
    assert.strictEqual(links.total, 4);
    const s = await (await fetch(base + "/api/search?sort=sales")).json();
    assert.deepStrictEqual(s.nodes.map((n) => n.productName), ["Son B", "Tai nghe A", "Tai nghe C", "Ao D"]);
    assert.ok(s.nodes[0].offerLink.includes("affiliate_id=17312345678"));
    assert.strictEqual(s.nodes[1].commission, "19900");
    const t = await (await fetch(base + "/api/top")).json();
    assert.deepStrictEqual(t.groups[1].items.map((n) => n.productName), ["Tai nghe A", "Tai nghe C"]);
    const sl = await post("/api/shortlink", { urls: ["https://shopee.vn/x-i.5.55"] });
    assert.ok(sl.results[0].shortLink.includes("an_redir"));
    const bad = await fetch(base + "/api/import", { method: "POST", body: JSON.stringify({ text: "a,b\n1,2" }) });
    assert.strictEqual(bad.status, 400);
    console.log("ok - nhập CSV, sắp xếp, link affiliate, top theo từ khoá\nTất cả OK");
    done(0);
  } catch (e) { console.error("FAIL:", e); done(1); }
}, 800);
