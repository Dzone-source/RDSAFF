# RDSAFF – Website tự động lấy link affiliate Shopee bán chạy nhất

Website lấy danh sách sản phẩm **bán nhiều nhất / phổ biến nhất / hoa hồng cao nhất** trên Shopee,
kèm **link affiliate của bạn** (đã gắn mã tiếp thị). Dữ liệu lấy từ **Shopee Affiliate Open API**
chính thức. Không cào web, nên không bị chặn và đúng điều khoản.

## Tính năng
- **🔥 Top tự động**: cứ mỗi `REFRESH_MINUTES` phút, server tự quét top toàn sàn và top theo từng từ khoá
  trong `AUTO_KEYWORDS`, sắp theo lượt bán. Copy toàn bộ link hoặc xuất CSV.
- **🔎 Tìm sản phẩm**: theo từ khoá, sắp xếp theo *bán nhiều nhất / hoa hồng cao nhất / giá*,
  lọc *Hiệu quả nhất (phổ biến)*, lọc lượt bán tối thiểu, tải thêm trang, xuất CSV.
- **🔗 Đổi link**: dán link Shopee bất kỳ, đổi hàng loạt sang link rút gọn `s.shopee.vn/...` có Sub ID.
- Mỗi sản phẩm hiện: ảnh, giá, đã bán, đánh giá, % hoa hồng và tiền hoa hồng ước tính.
- Đặt `SITE_PASSWORD` để khoá trang bằng mật khẩu.

## Chuẩn bị: lấy AppID và Secret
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

## Cấu trúc
- `server.js`: web server, lịch tự quét, cache 5 phút.
- `lib/shopee.js`: client Open API (ký SHA256, `productOfferV2`, `generateShortLink`) và dữ liệu demo.
- `public/`: giao diện.
- `test/smoke.js`: `npm test` kiểm tra nhanh ở chế độ DEMO.

## Lưu ý
- Open API có giới hạn số lần gọi; server đã cache và giãn cách. Nếu báo lỗi giới hạn, tăng `REFRESH_MINUTES` hoặc bớt từ khoá.
- `sales` là số Shopee trả về qua API, có thể lệch một chút so với số trên app.
