const $ = (s) => document.querySelector(s);
const fmtVnd = (v) => Number(v || 0).toLocaleString("vi-VN") + "₫";
const fmtNum = (v) => { v = Number(v || 0); return v >= 1000 ? (v / 1000).toFixed(v >= 10000 ? 0 : 1) + "k" : String(v); };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 1800);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch { const a = document.createElement("textarea"); a.value = text; document.body.appendChild(a); a.select(); document.execCommand("copy"); a.remove(); }
  toast("Đã copy");
}
async function getJson(url, opts) {
  const r = await fetch(url, opts);
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error || r.statusText);
  return j;
}

function card(it, i) {
  const rate = (Number(it.commissionRate) * 100).toFixed(1).replace(/\.0$/, "");
  const price = it.priceMin && it.priceMax && it.priceMin !== it.priceMax ? `${fmtVnd(it.priceMin)} – ${fmtVnd(it.priceMax)}` : fmtVnd(it.price);
  return `<div class="card">
    <span class="rank">#${i + 1}</span>
    ${it.imageUrl ? `<img loading="lazy" src="${esc(it.imageUrl)}" alt="">` : '<div class="noimg">🛍️</div>'}
    <div class="body">
      <div class="name" title="${esc(it.productName)}">${esc(it.productName)}</div>
      <div class="price">${price}</div>
      <div class="meta"><span>🛒 Đã bán ${fmtNum(it.sales)}</span><span>⭐ ${esc(it.ratingStar || "-")}</span></div>
      <div class="comm">💰 Hoa hồng ${rate}% ≈ ${fmtVnd(it.commission)}</div>
      <div class="meta"><span>${esc(it.shopName || "")}</span></div>
      <div class="actions">
        <button data-copy="${esc(it.offerLink)}">📋 Copy link AFF</button>
        <a class="btn" href="${esc(it.offerLink)}" target="_blank" rel="noopener">Mở</a>
      </div>
    </div></div>`;
}
document.addEventListener("click", (e) => { const b = e.target.closest("[data-copy]"); if (b) copy(b.dataset.copy); });

// ---- tabs ----
document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => {
  document.querySelectorAll(".tabs button").forEach((x) => x.classList.toggle("active", x === b));
  ["top", "search", "convert", "import"].forEach((t) => ($("#tab-" + t).hidden = t !== b.dataset.tab));
}));

// ---- status ----
async function loadStatus() {
  const s = await getJson("/api/status");
  $("#demoBanner").hidden = !s.demo;
  $("#localBanner").hidden = s.mode !== "local";
  $("#affWarn").hidden = s.affiliateId !== false;
  document.querySelector('[data-tab=import]').hidden = s.mode !== "local";
  if (s.mode === "local") { $("#btnRefresh").hidden = true; document.querySelector('[data-tab=top]').textContent = "🔥 Top bán chạy"; if (s.total === 0 && !loadStatus.shown) { loadStatus.shown = 1; document.querySelector('[data-tab=import]').click(); } }
  $("#status").textContent = s.mode === "local" ? `${s.total} sản phẩm đã nhập` : s.refreshMinutes > 0 ? `Tự quét mỗi ${s.refreshMinutes} phút${s.refreshing ? " · đang quét…" : ""}` : "Tự quét: tắt";
  return s;
}

// ---- Top tự động ----
let topData = { groups: [] };
async function loadTop() {
  topData = await getJson("/api/top");
  const sel = $("#topGroup"), cur = sel.value;
  sel.innerHTML = topData.groups.map((g, i) => `<option value="${i}">${esc(g.label)} (${g.items.length})</option>`).join("");
  if (cur && cur < topData.groups.length) sel.value = cur;
  $("#topUpdated").textContent = topData.updatedAt ? "Cập nhật: " + new Date(topData.updatedAt).toLocaleString("vi-VN") : "Đang quét lần đầu…";
  renderTop();
}
function renderTop() {
  const g = topData.groups[$("#topGroup").value || 0];
  if (!g) { $("#topList").innerHTML = '<p class="muted">Chưa có dữ liệu.</p>'; return; }
  $("#topList").innerHTML = g.error ? `<div class="error">Lỗi: ${esc(g.error)}</div>` : g.items.map(card).join("");
}
$("#topGroup").addEventListener("change", renderTop);
$("#btnRefresh").addEventListener("click", async () => {
  await getJson("/api/refresh", { method: "POST" });
  toast("Đang quét lại, chờ một chút…");
  const before = topData.updatedAt;
  const iv = setInterval(async () => {
    const s = await loadStatus();
    if (!s.refreshing && s.updatedAt !== before) { clearInterval(iv); loadTop(); toast("Đã cập nhật"); }
  }, 3000);
});
$("#btnCopyTop").addEventListener("click", () => {
  const g = topData.groups[$("#topGroup").value || 0];
  if (g) copy(g.items.map((it) => `${it.productName}\n${it.offerLink}`).join("\n\n"));
});

// ---- Tìm kiếm ----
let search = { items: [], page: 1, params: null };
function searchParams(page) {
  return new URLSearchParams({ keyword: $("#kw").value.trim(), sort: $("#sort").value, listType: $("#listType").value, page, limit: 50 });
}
function renderSearch() {
  const min = Number($("#minSales").value) || 0;
  const items = search.items.filter((it) => Number(it.sales) >= min);
  $("#searchList").innerHTML = items.length ? items.map(card).join("") : '<p class="muted">Không có sản phẩm.</p>';
}
async function doSearch(page = 1) {
  const p = searchParams(page);
  if (page === 1) $("#searchList").innerHTML = '<p class="muted">Đang tải…</p>';
  try {
    const r = await getJson("/api/search?" + p);
    search = { items: page === 1 ? r.nodes : search.items.concat(r.nodes), page, params: p };
    $("#btnMore").hidden = !r.pageInfo?.hasNextPage;
    renderSearch();
  } catch (e) { $("#searchList").innerHTML = `<div class="error">Lỗi: ${esc(e.message)}</div>`; }
}
$("#searchForm").addEventListener("submit", (e) => { e.preventDefault(); doSearch(1); });
$("#minSales").addEventListener("input", renderSearch);
$("#btnMore").addEventListener("click", () => doSearch(search.page + 1));
$("#btnCopySearch").addEventListener("click", () => copy(search.items.map((it) => `${it.productName}\n${it.offerLink}`).join("\n\n")));
$("#btnCsvSearch").addEventListener("click", () => { location.href = "/api/search?" + searchParams(1) + "&format=csv"; });

// ---- Đổi link ----
$("#btnConvert").addEventListener("click", async () => {
  const urls = $("#urls").value.split(/\s+/).filter(Boolean);
  if (!urls.length) return toast("Chưa có link");
  const subIds = $("#subIds").value.split(",").map((s) => s.trim()).filter(Boolean);
  $("#btnConvert").disabled = true;
  try {
    const r = await getJson("/api/shortlink", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ urls, subIds }) });
    $("#convertOut").innerHTML = r.results.map((x) => `<tr><td>${esc(x.url)}</td><td>${x.shortLink ? `<b>${esc(x.shortLink)}</b> <button data-copy="${esc(x.shortLink)}">Copy</button>` : `<span class="error">${esc(x.error)}</span>`}</td></tr>`).join("");
  } catch (e) { toast(e.message); }
  $("#btnConvert").disabled = false;
});

// ---- Nhập sản phẩm (chế độ không API) ----
$("#csvFile").addEventListener("change", async (e) => {
  const f = e.target.files[0]; if (!f) return;
  if (/\.xlsx?$/i.test(f.name)) return toast("Hãy lưu file Excel thành CSV trước");
  $("#importText").value = await f.text();
});
$("#btnImport").addEventListener("click", async () => {
  const text = $("#importText").value.trim();
  if (!text) return toast("Chưa có dữ liệu");
  $("#btnImport").disabled = true;
  try {
    const subIds = $("#importSubIds").value.split(",").map((s) => s.trim()).filter(Boolean);
    const r = await getJson("/api/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, mode: $("#importMode").value, subIds }) });
    $("#importResult").textContent = `Đã nhập ${r.added} sản phẩm, tổng ${r.total}.`;
    await loadStatus(); await loadTop();
    document.querySelector('[data-tab=top]').click();
    toast("Đã nhập");
  } catch (e) { $("#importResult").innerHTML = `<span class="error">${esc(e.message)}</span>`; }
  $("#btnImport").disabled = false;
});
$("#btnClear").addEventListener("click", async () => {
  if (!confirm("Xoá toàn bộ sản phẩm đã nhập?")) return;
  await getJson("/api/clear", { method: "POST" }); await loadStatus(); await loadTop(); toast("Đã xoá");
});

loadStatus().then(loadTop);
setInterval(loadTop, 5 * 60000);
