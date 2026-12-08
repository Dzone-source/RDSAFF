# RDSAFF – Website tự động lấy link affiliate Shopee bán chạy nhất

Website xếp hạng sản phẩm Shopee **bán nhiều nhất / hoa hồng cao nhất** kèm **link affiliate của bạn**.
Có 2 chế độ, tự chọn theo file `.env`:

| Chế độ | Khi nào | Lấy danh sách sản phẩm | Tạo link affiliate |
|---|---|---|---|
| **Không cần API** (mặc định) | Shopee chưa cấp API key | Nhập file CSV xuất từ affiliate.shopee.vn, hoặc dán link | Tự gắn `affiliate_id` của bạn |
| **Open API** | Đã có AppID + Secret | Tự động lấy từ Shopee theo lịch | Qua API (`s.shopee.vn/...`) |

Không cào web Shopee (dễ bị chặn và vi phạm điều khoản).

## Dùng khi CHƯA có API key
1. Chép `.env.example` thành `.env`, điền **`SHOPEE_AFFILIATE_ID`** (dãy số, xem ở affiliate.shopee.vn → Tài khoản). Để trống AppID/Secret.
2. `npm start`, mở http://localhost:3000. Trang tự mở tab **📥 Nhập sản phẩm**.
3. Lấy danh sách bán chạy từ trang Affiliate: vào mục sản phẩm/ưu đãi, sắp xếp **Bán chạy**,
   dùng chức năng lấy link hàng loạt hoặc xuất file. File Excel thì **Lưu thành CSV** trước.
   Chọn file trong tab Nhập, bấm **📥 Nhập**.
   - Nhận diện cột theo tên tiêu đề: *Tên sản phẩm, Giá, Đã bán, Tỷ lệ hoa hồng, Hoa hồng, Link sản phẩm,
     Link ưu đãi/Offer link, Ảnh, Tên shop* (tiếng Việt hoặc tiếng Anh). Chỉ bắt buộc có cột link.
   - Nếu file đã có link ưu đãi thì dùng nguyên link đó; nếu chỉ có link sản phẩm thì tự gắn `affiliate_id`.
   - Hoặc dán thẳng danh sách link Shopee, mỗi dòng một link.
4. Tab **🔥 Top bán chạy** xếp theo lượt bán; nhóm theo từ khoá trong `AUTO_KEYWORDS`. Tab **🔗 Đổi link** gắn mã affiliate cho link bất kỳ.

> ⚠ **Kiểm tra trước khi dùng thật:** link tự gắn có dạng
> `https://s.shopee.vn/an_redir?origin_link=<link>&affiliate_id=<ID>&sub_id=<subid>`.
> Hãy bấm thử 1 link, mua/thêm giỏ thử, rồi xem báo cáo click trong trang Affiliate xem có ghi nhận không.
> Nếu không ghi nhận, dùng file có sẵn cột link ưu đãi do trang Affiliate tạo.

## Tính năng
- **🔥 Top tự động**: cứ mỗi `REFRESH_MINUTES` phút, server tự quét top toàn sàn và top theo từng từ khoá
  trong `AUTO_KEYWORDS`, sắp theo lượt bán. Copy toàn bộ link hoặc xuất CSV.
- **🔎 Tìm sản phẩm**: theo từ khoá, sắp xếp theo *bán nhiều nhất / hoa hồng cao nhất / giá*,
  lọc *Hiệu quả nhất (phổ biến)*, lọc lượt bán tối thiểu, tải thêm trang, xuất CSV.
- **🔗 Đổi link**: dán link Shopee bất kỳ, đổi hàng loạt sang link rút gọn `s.shopee.vn/...` có Sub ID.
- Mỗi sản phẩm hiện: ảnh, giá, đã bán, đánh giá, % hoa hồng và tiền hoa hồng ước tính.
- Đặt `SITE_PASSWORD` để khoá trang bằng mật khẩu.

## Dùng khi ĐÃ có API key
### Lấy AppID và Secret
1. Đăng ký và được duyệt **Shopee Affiliate**: https://affiliate.shopee.vn
2. Trong trang Affiliate vào **Open API** (https://affiliate.shopee.vn/open_api), đăng ký và chờ duyệt.
3. Sau khi được duyệt, lấy **AppID** và **Secret**.

## Chạy
Cần **Node.js 18+**. Không cần cài thư viện.
```bash
cp .env.example .env      # rồi điền SHOPEE_APP_ID, SHOPEE_APP_SECRET
npm start                 # mở http://localhost:3000
```
Chưa có AppID? Chạy `npm run demo` để xem giao diện với dữ liệu giả.

## Cấu hình (.env)
| Biến | Ý nghĩa |
|---|---|
| `SHOPEE_APP_ID`, `SHOPEE_APP_SECRET` | Thông tin Open API. Thiếu thì tự chạy DEMO. |
| `SHOPEE_API_URL` | Mặc định `https://open-api.affiliate.shopee.vn/graphql` (VN). |
| `PORT` | Cổng web, mặc định 3000. |
| `SITE_PASSWORD` | Mật khẩu vào trang (để trống = không khoá). |
| `REFRESH_MINUTES` | Chu kỳ tự quét top (0 = tắt). |
| `AUTO_KEYWORDS` | Từ khoá tự quét, cách nhau dấu phẩy. |
| `AUTO_LIMIT` | Số sản phẩm mỗi từ khoá (tối đa 50/lần gọi). |
| `DEFAULT_SUB_IDS` | Sub ID mặc định khi đổi link. |

## Đưa lên mạng
Chạy được trên VPS bất kỳ (`npm start`, giữ chạy bằng `pm2 start server.js --name rdsaff`)
hoặc Render / Railway / Fly.io: lệnh start là `npm start`, khai báo biến môi trường như bảng trên.
Nhớ đặt `SITE_PASSWORD` nếu trang công khai, vì nút đổi link dùng tài khoản affiliate của bạn.

## API nội bộ
- `GET /api/top` (thêm `?format=csv` để tải CSV): danh sách top đã quét.
- `GET /api/search?keyword=&sort=sales|commission|relevance|priceAsc|priceDesc&listType=all|topPerforming|highestCommission&page=1&limit=50`
- `POST /api/shortlink` `{ "urls": ["https://shopee.vn/..."], "subIds": ["fb"] }`
- `POST /api/refresh`: quét lại top ngay.
- `POST /api/import` `{ "text": "<CSV hoặc danh sách link>", "mode": "merge|replace" }` (chế độ không API).
- `POST /api/clear`: xoá danh sách đã nhập (chế độ không API).

## Cấu trúc
- `server.js`: web server, lịch tự quét, cache 5 phút.
- `lib/shopee.js`: client Open API (ký SHA256, `productOfferV2`, `generateShortLink`) và dữ liệu demo.
- `lib/local.js`: chế độ không API: đọc CSV, nhận diện cột, tạo link `an_redir`, lưu `data/products.json`.
- `public/`: giao diện.
- `test/`: `npm test` kiểm tra chế độ DEMO và chế độ không API.

## Lưu ý
- Open API có giới hạn số lần gọi; server đã cache và giãn cách. Nếu báo lỗi giới hạn, tăng `REFRESH_MINUTES` hoặc bớt từ khoá.
- `sales` là số Shopee trả về qua API, có thể lệch một chút so với số trên app.
