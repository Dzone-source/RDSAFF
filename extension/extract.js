// Tìm các object "giống sản phẩm" trong JSON bất kỳ và chuẩn hoá về một dạng chung.
// Không phụ thuộc vào tên API cụ thể của Shopee: nhận diện theo tên trường.
var RDSAFF_extract = (() => {
  const pick = (o, keys) => { for (const k of keys) if (o[k] !== undefined && o[k] !== null && o[k] !== "") return o[k]; };
  const K = {
    id: ["itemid", "itemId", "item_id"],
    shop: ["shopid", "shopId", "shop_id"],
    name: ["productName", "product_name", "item_name", "itemName", "name", "title"],
    sales: ["sales", "historical_sold", "historicalSold", "global_sold_count", "item_sold", "sold", "sold_count"],
    price: ["price", "priceMin", "price_min", "min_price"],
    rate: ["commissionRate", "commission_rate", "default_commission_rate"],
    commission: ["commission", "estimated_commission", "estimatedCommission"],
    image: ["imageUrl", "image_url", "image", "cover", "item_image"],
    offer: ["offerLink", "offer_link", "shortLink", "short_link", "affiliate_link", "affiliateLink", "long_link"],
    link: ["productLink", "product_link", "item_link", "itemLink"],
    shopName: ["shopName", "shop_name"],
    rating: ["ratingStar", "rating_star"],
    affId: ["affiliate_id", "affiliateId"],
  };
  const n = (v) => { const x = typeof v === "number" ? v : parseFloat(String(v).replace(/,/g, "")); return isFinite(x) ? x : undefined; };

  function normalize(o, parent) {
    const g = (k) => { const v = pick(o, K[k]); return v !== undefined ? v : parent && typeof pick(parent, K[k]) !== "object" ? pick(parent, K[k]) : undefined; };
    const id = g("id"), name = pick(o, K.name);
    if (id === undefined || typeof name !== "string" || typeof id === "object") return null;
    const shop = g("shop");
    let price = n(g("price"));
    if (price >= 1e8) price = price / 1e5; // shopee.vn lưu giá ×100000
    let rate = n(g("rate"));
    if (rate > 1 && rate <= 100) rate /= 100; else if (rate > 100) rate = undefined;
    let img = g("image");
    if (Array.isArray(img)) img = img[0];
    if (typeof img === "string" && img && !/^https?:/.test(img)) img = "https://down-vn.img.susercontent.com/file/" + img;
    const offer = g("offer"), link = g("link");
    const productLink = shop ? `https://shopee.vn/product/${shop}/${id}` : typeof link === "string" ? link : undefined;
    if (!productLink && typeof offer !== "string") return null;
    let rating = g("rating");
    if (rating && typeof rating === "object") rating = rating.rating_star;
    const out = {
      itemId: String(id), productName: name, productLink,
      offerLink: typeof offer === "string" && /^https?:/.test(offer) ? offer : undefined,
      sales: n(g("sales")), price, commissionRate: rate, commission: n(g("commission")),
      imageUrl: typeof img === "string" ? img : undefined,
      shopName: typeof g("shopName") === "string" ? g("shopName") : undefined,
      ratingStar: n(rating) ? Number(n(rating).toFixed(1)) : undefined,
    };
    Object.keys(out).forEach((k) => out[k] === undefined && delete out[k]);
    return out;
  }

  return function extract(data) {
    const items = [];
    let affiliateId;
    const seen = new Set();
    (function walk(v, parent, depth) {
      if (!v || typeof v !== "object" || depth > 12 || seen.has(v)) return;
      seen.add(v);
      if (Array.isArray(v)) { for (const x of v) walk(x, parent, depth + 1); return; }
      const a = pick(v, K.affId);
      if (!affiliateId && (typeof a === "string" || typeof a === "number") && /^\d{5,}$/.test(String(a))) affiliateId = String(a);
      const p = normalize(v, parent);
      if (p) items.push(p);
      for (const k in v) if (v[k] && typeof v[k] === "object") walk(v[k], v, depth + 1);
    })(data, null, 0);
    // gộp trùng theo itemId (giữ bản nhiều thông tin nhất)
    const m = new Map();
    for (const it of items) m.set(it.itemId, { ...it, ...m.get(it.itemId), ...Object.fromEntries(Object.entries(it).filter(([, x]) => x !== undefined)) });
    return { items: [...m.values()], affiliateId };
  };
})();
if (typeof module !== "undefined") module.exports = RDSAFF_extract;
