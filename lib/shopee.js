// Client cho Shopee Affiliate Open API (GraphQL).
// Tài liệu: https://affiliate.shopee.vn/open_api  (mục "Open API" trong trang Affiliate)
// Xác thực: Authorization: SHA256 Credential={AppId}, Timestamp={ts}, Signature={sha256(AppId+ts+payload+Secret)}
const crypto = require("crypto");

// sortType của productOfferV2
const SORT = {
  relevance: 1,
  sales: 2,      // ITEM_SOLD_DESC – bán nhiều nhất
  priceDesc: 3,
  priceAsc: 4,
  commission: 5, // COMMISSION_DESC – hoa hồng cao nhất
};
// listType của productOfferV2
const LIST = {
  all: 0,
  highestCommission: 1,
  topPerforming: 2, // sản phẩm hiệu quả nhất (phổ biến)
};

const PRODUCT_FIELDS = `
  itemId productName shopName shopId
  price priceMin priceMax priceDiscountRate
  sales ratingStar
  commissionRate sellerCommissionRate shopeeCommissionRate commission
  imageUrl productLink offerLink
  periodStartTime periodEndTime productCatIds shopType
`;

class ShopeeAffiliate {
  constructor({ appId, secret, url }) {
    this.appId = appId;
    this.secret = secret;
    this.url = url || "https://open-api.affiliate.shopee.vn/graphql";
  }

  async gql(query, variables) {
    const payload = JSON.stringify({ query, variables });
    const ts = Math.floor(Date.now() / 1000);
    const sig = crypto
      .createHash("sha256")
      .update(this.appId + ts + payload + this.secret)
      .digest("hex");
    const res = await fetch(this.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `SHA256 Credential=${this.appId}, Timestamp=${ts}, Signature=${sig}`,
      },
      body: payload,
    });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { throw new Error(`Shopee API HTTP ${res.status}: ${text.slice(0, 200)}`); }
    if (json.errors && json.errors.length) {
      const e = json.errors[0];
      throw new Error(`Shopee API: ${e.message}${e.extensions && e.extensions.code ? ` (code ${e.extensions.code})` : ""}`);
    }
    return json.data;
  }

  // Lấy danh sách sản phẩm. offerLink trong kết quả đã là link affiliate của bạn.
  async productOffers({ keyword, sort = "sales", listType = "all", catId, shopId, page = 1, limit = 50 } = {}) {
    const args = [`page: ${Number(page) || 1}`, `limit: ${Math.min(Number(limit) || 50, 50)}`];
    args.push(`sortType: ${SORT[sort] || SORT.sales}`);
    if (LIST[listType] !== undefined) args.push(`listType: ${LIST[listType]}`);
    if (keyword) args.push(`keyword: ${JSON.stringify(String(keyword))}`);
    if (catId) args.push(`productCatId: ${Number(catId)}`);
    if (shopId) args.push(`shopId: ${Number(shopId)}`);
    const q = `{ productOfferV2(${args.join(", ")}) { nodes { ${PRODUCT_FIELDS} } pageInfo { page limit hasNextPage } } }`;
    const data = await this.gql(q);
    return data.productOfferV2;
  }

  // Rút gọn link Shopee bất kỳ thành link affiliate (s.shopee.vn/...), kèm subId để theo dõi.
  async shortLink(originUrl, subIds = []) {
    const q = `mutation($originUrl: String!, $subIds: [String]) {
      generateShortLink(input: { originUrl: $originUrl, subIds: $subIds }) { shortLink }
    }`;
    const data = await this.gql(q, { originUrl, subIds: subIds.slice(0, 5) });
    return data.generateShortLink.shortLink;
  }
}

// ---- Chế độ DEMO: dữ liệu giả để xem giao diện khi chưa có AppID ----
class DemoAffiliate {
  async productOffers({ keyword = "", sort = "sales", page = 1, limit = 50 } = {}) {
    const names = ["Tai nghe Bluetooth TWS", "Son kem lì", "Áo thun nam cotton", "Nồi chiên không dầu 5L",
      "Ốp lưng iPhone", "Bình giữ nhiệt 500ml", "Kem chống nắng", "Chuột không dây", "Dép quai ngang", "Sạc nhanh 20W"];
    let seed = [...(keyword + sort + page)].reduce((a, c) => a + c.charCodeAt(0), 7);
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const nodes = Array.from({ length: Math.min(limit, 30) }, (_, i) => {
      const id = 20000000000 + Math.floor(rnd() * 1e9);
      const price = Math.round((20 + rnd() * 800) * 1000);
      const rate = (2 + Math.floor(rnd() * 12)) / 100;
      return {
        itemId: id, shopId: 100000 + i,
        productName: `${keyword ? keyword + " – " : ""}${names[i % names.length]} (mẫu #${(page - 1) * limit + i + 1})`,
        shopName: `Shop Demo ${i + 1}`,
        price: String(price), priceMin: String(price), priceMax: String(price),
        priceDiscountRate: Math.floor(rnd() * 50),
        sales: Math.floor(rnd() * 50000), ratingStar: (4 + rnd()).toFixed(1),
        commissionRate: String(rate), commission: String(Math.round(price * rate)),
        sellerCommissionRate: "0", shopeeCommissionRate: String(rate),
        imageUrl: `https://picsum.photos/seed/${id}/200/200`,
        productLink: `https://shopee.vn/product/${100000 + i}/${id}`,
        offerLink: `https://s.shopee.vn/demo${id.toString(36)}`,
        shopType: [], productCatIds: [],
      };
    });
    const key = { sales: "sales", commission: "commission" }[sort];
    if (key) nodes.sort((a, b) => Number(b[key]) - Number(a[key]));
    return { nodes, pageInfo: { page, limit, hasNextPage: page < 3 } };
  }
  async shortLink(originUrl) {
    return "https://s.shopee.vn/demo" + crypto.createHash("md5").update(originUrl).digest("hex").slice(0, 8);
  }
}

module.exports = { ShopeeAffiliate, DemoAffiliate, SORT, LIST };
