const $ = (s) => document.querySelector(s);
const DEFAULTS = { server: "http://localhost:3000", password: "", autoSend: true };
const msg = (m) => new Promise((r) => chrome.runtime.sendMessage(m, r));

async function refresh() {
  const s = await msg({ type: "status" });
  $("#login").innerHTML = s.loggedIn
    ? `<span class="ok">✅ Đã đăng nhập Shopee</span> <span class="muted">(user ${s.userId})</span>`
    : `<span class="bad">Chưa đăng nhập Shopee</span>`;
  $("#count").textContent = `Đã thu ${s.count} sản phẩm` + (s.affiliateId ? ` · Affiliate ID ${s.affiliateId}` : "") + (s.lastSent ? ` · gửi lúc ${new Date(s.lastSent).toLocaleTimeString("vi-VN")}` : "");
  $("#err").textContent = s.lastError || "";
}
chrome.storage.sync.get(DEFAULTS, (s) => { $("#server").value = s.server; $("#password").value = s.password; $("#autoSend").checked = s.autoSend; });

$("#save").onclick = async () => {
  const server = $("#server").value.trim().replace(/\/$/, "");
  let origin;
  try { origin = new URL(server).origin; } catch { return alert("Địa chỉ không hợp lệ"); }
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    const ok = await chrome.permissions.request({ origins: [origin + "/*"] });
    if (!ok) return alert("Cần cho phép truy cập " + origin);
  }
  await chrome.storage.sync.set({ server, password: $("#password").value, autoSend: $("#autoSend").checked });
  await msg({ type: "heartbeat" });
  refresh();
};
$("#send").onclick = async () => { const r = await msg({ type: "send" }); alert(r.error ? "Lỗi: " + r.error : `Đã gửi. Website có ${r.total} sản phẩm.`); refresh(); };
$("#clear").onclick = async () => { await msg({ type: "clear" }); refresh(); };
$("#openAff").onclick = () => chrome.tabs.create({ url: "https://affiliate.shopee.vn/" });
$("#openWeb").onclick = () => chrome.storage.sync.get(DEFAULTS, (s) => chrome.tabs.create({ url: s.server }));
refresh();
