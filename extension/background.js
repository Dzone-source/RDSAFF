// Lưu sản phẩm thu được, kiểm tra trạng thái đăng nhập Shopee, gửi về website RDSAFF.
const DEFAULTS = { server: "http://localhost:3000", password: "", autoSend: true };
const getSettings = () => chrome.storage.sync.get(DEFAULTS);
const getState = () => chrome.storage.local.get({ items: {}, affiliateId: "", lastSent: 0, lastError: "", lastPage: "" });

// Đã đăng nhập Shopee? Cookie SPC_U chứa user id ("-" hoặc không có khi chưa đăng nhập).
async function shopeeLogin() {
  const c = await chrome.cookies.get({ url: "https://shopee.vn", name: "SPC_U" });
  const id = c && c.value && c.value !== "-" ? c.value : "";
  return { loggedIn: !!id, userId: id };
}

async function call(path, body) {
  const s = await getSettings();
  const headers = { "Content-Type": "application/json" };
  if (s.password) headers.Authorization = "Basic " + btoa("rdsaff:" + s.password);
  const r = await fetch(s.server.replace(/\/$/, "") + path, { method: "POST", headers, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
  return j;
}

async function heartbeat() {
  const st = await getState();
  const login = await shopeeLogin();
  try {
    await call("/api/connection", { ...login, affiliateId: st.affiliateId, captured: Object.keys(st.items).length, lastPage: st.lastPage, version: chrome.runtime.getManifest().version });
    await chrome.storage.local.set({ lastError: "" });
  } catch (e) { await chrome.storage.local.set({ lastError: "Không kết nối được website: " + e.message }); }
}

async function sendItems() {
  const st = await getState();
  const items = Object.values(st.items);
  if (!items.length) return { added: 0 };
  try {
    const r = await call("/api/import", { items, mode: "merge" });
    await chrome.storage.local.set({ lastSent: Date.now(), lastError: "" });
    return r;
  } catch (e) {
    await chrome.storage.local.set({ lastError: "Gửi thất bại: " + e.message });
    throw e;
  }
}

let timer;
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  (async () => {
    if (msg.type === "captured") {
      const st = await getState();
      for (const it of msg.items) st.items[it.itemId] = { ...st.items[it.itemId], ...it };
      // giữ tối đa 5000 sản phẩm mới nhất
      const keys = Object.keys(st.items);
      if (keys.length > 5000) for (const k of keys.slice(0, keys.length - 5000)) delete st.items[k];
      await chrome.storage.local.set({ items: st.items, affiliateId: msg.affiliateId || st.affiliateId, lastPage: msg.page });
      chrome.action.setBadgeText({ text: String(Object.keys(st.items).length) });
      if ((await getSettings()).autoSend) {
        clearTimeout(timer);
        timer = setTimeout(() => sendItems().then(heartbeat).catch(() => {}), 3000);
      }
      reply({ ok: true });
    } else if (msg.type === "send") {
      try { const r = await sendItems(); await heartbeat(); reply(r); } catch (e) { reply({ error: e.message }); }
    } else if (msg.type === "clear") {
      await chrome.storage.local.set({ items: {} });
      chrome.action.setBadgeText({ text: "" });
      reply({ ok: true });
    } else if (msg.type === "status") {
      const st = await getState();
      reply({ ...(await shopeeLogin()), count: Object.keys(st.items).length, affiliateId: st.affiliateId, lastSent: st.lastSent, lastError: st.lastError });
    } else if (msg.type === "heartbeat") { await heartbeat(); reply({ ok: true }); }
  })();
  return true;
});

chrome.alarms.create("heartbeat", { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener((a) => a.name === "heartbeat" && heartbeat());
chrome.cookies.onChanged.addListener((c) => { if (c.cookie.name === "SPC_U" && c.cookie.domain.includes("shopee.vn")) heartbeat(); });
chrome.runtime.onStartup.addListener(heartbeat);
chrome.runtime.onInstalled.addListener(heartbeat);
