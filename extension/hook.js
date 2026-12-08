// Chạy trong trang Shopee: sao chép các phản hồi JSON mà chính trang đã tải (không gọi thêm request nào).
(() => {
  if (window.__rdsaffHooked) return;
  window.__rdsaffHooked = true;
  const MAX = 5e6;
  const post = (url, text) => {
    if (!text || text.length > MAX || (text[0] !== "{" && text[0] !== "[")) return;
    try { window.postMessage({ __rdsaff: 1, url: String(url), data: JSON.parse(text) }, location.origin); } catch {}
  };
  const origFetch = window.fetch;
  window.fetch = async function (...args) {
    const res = await origFetch.apply(this, args);
    try {
      const ct = res.headers.get("content-type") || "";
      if (ct.includes("json")) res.clone().text().then((t) => post(res.url, t)).catch(() => {});
    } catch {}
    return res;
  };
  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, url, ...rest) {
    this.addEventListener("load", () => {
      try {
        if (this.responseType === "" || this.responseType === "text") post(url, this.responseText);
        else if (this.responseType === "json" && this.response) window.postMessage({ __rdsaff: 1, url: String(url), data: this.response }, location.origin);
      } catch {}
    });
    return open.call(this, m, url, ...rest);
  };
})();
