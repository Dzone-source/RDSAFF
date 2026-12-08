// Nhận dữ liệu từ hook.js, rút sản phẩm, chuyển cho background.
window.addEventListener("message", (e) => {
  if (e.source !== window || !e.data || e.data.__rdsaff !== 1) return;
  const { items, affiliateId } = RDSAFF_extract(e.data.data);
  if (items.length || affiliateId) chrome.runtime.sendMessage({ type: "captured", items, affiliateId, page: location.href });
});
