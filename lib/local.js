// Chế độ KHÔNG CẦN API KEY.
// - Danh sách sản phẩm: bạn nhập từ file CSV/Excel (xuất từ trang affiliate.shopee.vn) hoặc dán link.
// - Link affiliate: tạo theo dạng chuyển hướng s.shopee.vn/an_redir?origin_link=...&affiliate_id=...
//   bằng Affiliate ID của bạn (xem ở trang Affiliate → Tài khoản).
const fs = require("fs");

// ---- đọc CSV (có dấu ngoặc kép, dấu phẩy / chấm phẩy / tab) ----
function parseCsv(text) {
  text = text.replace(/^﻿/, "");
  const first = text.split(/\r?\n/)[0] || "";
  const delim = [",", ";", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

// Nhận diện cột theo tên tiêu đề (tiếng Việt / tiếng Anh)
const strip = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").trim();
const COLS = {
  productName: ["ten san pham", "product name", "item name", "ten", "name", "san pham", "product"],
  offerLink: ["link uu dai", "offer link", "affiliate link", "link affiliate", "link aff", "short link", "link rut gon"],
  productLink: ["link san pham", "product link", "item link", "url", "link"],
  sales: ["da ban", "luot ban", "sales", "sold", "so luong ban", "ban"],
  price: ["gia", "price"],
  commissionRate: ["ty le hoa hong", "commission rate", "% hoa hong"],
  commission: ["hoa hong", "commission"],
  imageUrl: ["hinh anh", "anh", "image", "image url", "img"],
  shopName: ["ten shop", "shop name", "shop", "cua hang"],
  ratingStar: ["danh gia", "rating", "sao"],
};
function mapHeader(header) {
  const h = header.map(strip);
  const map = {}, used = new Set();
  for (const [field, names] of Object.entries(COLS)) {
    // ưu tiên khớp chính xác, sau đó khớp "chứa"
    let idx = h.findIndex((x, i) => !used.has(i) && names.includes(x));
    if (idx < 0) idx = h.findIndex((x, i) => !used.has(i) && names.some((n) => x.includes(n)));
    if (idx >= 0) { map[field] = idx; used.add(idx); }
  }
  return map;
}
// "1,2k" / "10.5 nghìn" / "12.345" / "15%" -> số
function num(v) {
  if (v === undefined || v === null) return 0;
  if (typeof v === "number") return isFinite(v) ? v : 0;
  let s = String(v).toLowerCase().replace(/[₫đ\s]|vnd/g, "");
  let mul = 1;
  if (/(k|nghin|nghìn)\+?$/.test(s)) { mul = 1000; s = s.replace(/(k|nghin|nghìn)\+?$/, ""); }
  else if (/(tr|trieu|triệu|m)\+?$/.test(s)) { mul = 1e6; s = s.replace(/(tr|trieu|triệu|m)\+?$/, ""); }
  const pct = s.endsWith("%");
  s = s.replace(/[%+]/g, "");
  if (mul > 1) s = s.replace(",", ".");
  else if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, "");
  else s = s.replace(",", ".");
  const n = parseFloat(s) * mul;
  if (isNaN(n)) return 0;
  return pct ? n / 100 : n;
}

// Lấy shopId/itemId từ link Shopee (dạng -i.SHOP.ITEM hoặc /product/SHOP/ITEM)
function parseIds(url) {
  const m = String(url).match(/-i\.(\d+)\.(\d+)/) || String(url).match(/\/product\/(\d+)\/(\d+)/);
  return m ? { shopId: m[1], itemId: m[2] } : {};
}
function cleanUrl(url) {
  try { const u = new URL(url); u.search = ""; u.hash = ""; return u.toString(); } catch { return url; }
}

function buildAffLink(url, affiliateId, subIds = []) {
  const p = new URLSearchParams({ origin_link: cleanUrl(url), affiliate_id: String(affiliateId) });
  if (subIds.length) p.set("sub_id", subIds.slice(0, 5).join("-"));
  return `https://s.shopee.vn/an_redir?${p}`;
}

class LocalAffiliate {
  constructor({ affiliateId, file }) {
    this.affiliateId = affiliateId;
    this.file = file;
    this.items = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
  }
  save() { fs.writeFileSync(this.file, JSON.stringify(this.items)); }

  // Nhập CSV hoặc danh sách link. mode: "merge" (gộp) | "replace" (thay toàn bộ)
  import(text, { mode = "merge", subIds = [] } = {}) {
    const rows = parseCsv(text);
    let added = [];
    const looksLikeLinks = rows.every((r) => r.length === 1 && /^https?:\/\//i.test(r[0].trim()));
    if (looksLikeLinks) {
      added = rows.map((r) => ({ productLink: r[0].trim() }));
    } else {
      const [header, ...body] = rows;
      const map = mapHeader(header || []);
      if (map.productLink === undefined && map.offerLink === undefined) {
        throw new Error("Không thấy cột link trong file. Cần có cột tên 'Link sản phẩm' / 'Product link' / 'Link ưu đãi'. Cột đọc được: " + (header || []).join(" | "));
      }
      added = body.map((r) => {
        const o = {};
        for (const [f, i] of Object.entries(map)) o[f] = (r[i] || "").trim();
        return o;
      });
    }
    return this.ingest(added, { mode, subIds });
  }

  // Nhập danh sách sản phẩm dạng JSON (từ tiện ích Chrome). Số gửi dạng number.
  importItems(items, opts = {}) {
    if (!Array.isArray(items)) throw new Error("items phải là mảng");
    const F = ["productName", "offerLink", "productLink", "sales", "price", "commissionRate", "commission", "imageUrl", "shopName", "ratingStar"];
    const clean = items.slice(0, 5000).map((x) => Object.fromEntries(F.filter((f) => x && x[f] != null && x[f] !== "").map((f) => [f, typeof x[f] === "number" ? x[f] : String(x[f]).slice(0, 2000)])));
    return this.ingest(clean.filter((o) => typeof o.productLink === "string" || typeof o.offerLink === "string"), opts);
  }

  ingest(added, { mode = "merge", subIds = [] } = {}) {
    const now = Date.now();
    added = added
      .filter((o) => o.productLink || o.offerLink)
      .map((o) => {
        const productLink = o.productLink || o.offerLink;
        const ids = parseIds(productLink);
        const price = num(o.price);
        let rate = num(o.commissionRate);
        if (rate > 1) rate /= 100;
        const offerLink = o.offerLink && /^https?:\/\//.test(o.offerLink)
          ? o.offerLink
          : this.affiliateId ? buildAffLink(productLink, this.affiliateId, subIds) : "";
        return {
          itemId: ids.itemId || productLink, shopId: ids.shopId || "",
          productName: o.productName || (productLink.match(/shopee\.vn\/([^/?]+)-i\./) || [])[1]?.replace(/-/g, " ") || productLink,
          shopName: o.shopName || "",
          price: String(price), priceMin: String(price), priceMax: String(price),
          sales: num(o.sales), ratingStar: o.ratingStar ? String(o.ratingStar) : "",
          commissionRate: String(rate), commission: String(num(o.commission) || Math.round(price * rate)),
          imageUrl: o.imageUrl || "", productLink, offerLink, importedAt: now, guessedName: !o.productName,
        };
      });
    if (mode === "replace") this.items = [];
    const byId = new Map(this.items.map((x) => [String(x.itemId), x]));
    // Gộp: chỉ ghi đè ô có dữ liệu, để dán lại link trơn không xoá lượt bán / giá đã nhập trước đó
    const filled = (v) => v !== "" && v !== 0 && v !== "0" && v != null;
    for (const a of added) {
      const old = byId.get(String(a.itemId));
      if (!old) { byId.set(String(a.itemId), a); continue; }
      const m = { ...old };
      for (const [k, v] of Object.entries(a)) {
        if (k === "productName" && a.guessedName) continue; // tên đoán từ URL không thay tên thật
        if (filled(v)) m[k] = v;
      }
      m.guessedName = old.guessedName && a.guessedName;
      byId.set(String(a.itemId), m);
    }
    this.items = [...byId.values()];
    this.save();
    return { added: added.length, total: this.items.length };
  }

  clear() { this.items = []; this.save(); }

  async productOffers({ keyword = "", sort = "sales", listType = "all", page = 1, limit = 50 } = {}) {
    const kw = strip(keyword);
    let list = this.items.filter((x) => !kw || kw.split(/\s+/).every((w) => strip(x.productName + " " + x.shopName).includes(w)));
    if (listType === "highestCommission") sort = "commission";
    const key = { sales: (x) => -x.sales, commission: (x) => -Number(x.commission), priceAsc: (x) => Number(x.price), priceDesc: (x) => -Number(x.price) }[sort];
    if (key) list = [...list].sort((a, b) => key(a) - key(b));
    const start = (page - 1) * limit;
    return { nodes: list.slice(start, start + limit), pageInfo: { page, limit, hasNextPage: start + limit < list.length } };
  }

  async shortLink(originUrl, subIds = []) {
    if (!this.affiliateId) throw new Error("Chưa đặt SHOPEE_AFFILIATE_ID trong .env");
    return buildAffLink(originUrl, this.affiliateId, subIds);
  }
}

module.exports = { LocalAffiliate, parseCsv, mapHeader, num, buildAffLink };
