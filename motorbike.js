"use strict";

(() => {
  const categoryLabels = {
    "scooter-standard": "Xe tay ga phổ thông",
    "scooter-premium": "Xe tay ga cao cấp",
    "manual-economy": "Xe số tiết kiệm"
  };
  const status = document.querySelector("#motorbike-status");
  const grid = document.querySelector("#motorbike-grid");
  const filter = document.querySelector("#motorbike-filter");
  const money = new Intl.NumberFormat("vi-VN");

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function formatPrice(value) {
    const raw = String(value ?? "").trim();
    const amount = Number(raw);
    return raw && Number.isSafeInteger(amount) && amount > 0 ? `${money.format(amount)}₫` : "Chờ xác nhận";
  }

  function localImagePath(value) {
    return String(value || "").startsWith("./assets/motorbike/") ? value : "";
  }

  function safeLink(value) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : "";
    } catch {
      return "";
    }
  }

  function render(rows) {
    const visible = rows.filter(row => filter.value === "all" || row.category === filter.value);
    if (!visible.length) {
      grid.innerHTML = "";
      status.textContent = "Chưa có dòng xe trong danh mục này.";
      status.className = "motorbike-status";
      return;
    }
    grid.innerHTML = visible.map(row => {
      const image = localImagePath(row.image);
      const source = safeLink(row.image_source);
      const license = safeLink(row.image_license_url);
      const priceStatus = row.price_status === "confirmed" ? "GIÁ ĐÃ ĐƯỢC CHỦ NHÀ XÁC NHẬN" : "GIÁ ĐỀ XUẤT — CHƯA XÁC NHẬN";
      const deliveryFee = String(row.delivery_fee ?? "").trim();
      const delivery = !deliveryFee
        ? "Chờ xác nhận"
        : `${formatPrice(deliveryFee)} / lượt giao hoặc nhận · đề xuất`;
      return `<article class="motorbike-card">
        <div class="motorbike-photo-wrap">
          ${image ? `<img class="motorbike-photo" src="${esc(image)}" alt="Minh họa vector kiểu dáng tham khảo: ${esc(row.brand)} ${esc(row.model)}" loading="lazy">` : ""}
          <span class="motorbike-photo-label">MINH HỌA VECTOR · KHÔNG PHẢI ẢNH XE THỰC TẾ</span>
        </div>
        <div class="motorbike-card-body">
          <p class="motorbike-card-kicker">${esc(categoryLabels[row.category] || "Xe máy tham khảo")}</p>
          <h3>${esc(row.name)}</h3>
          <p class="motorbike-card-description">${esc(row.description)}</p>
          <div class="motorbike-facts"><span>${esc(row.seats)} · phù hợp đi hai người</span><span>${esc(row.brand)} · ${esc(row.model)}</span></div>
          <p class="motorbike-price-status">${priceStatus}</p>
          <table class="motorbike-price-table"><tbody>
            <tr><th>Thuê 1 ngày (24 giờ)</th><td>${formatPrice(row.rate_daily)} / ngày</td></tr>
            <tr><th>Thuê 2–3 ngày (mỗi ngày)</th><td>${formatPrice(row.rate_2_3_days)} / ngày</td></tr>
            <tr><th>Thuê 4–7 ngày (mỗi ngày)</th><td>${formatPrice(row.rate_4_7_days)} / ngày</td></tr>
            <tr><th>Thuê dài hạn (tham khảo / tháng)</th><td>${formatPrice(row.rate_monthly)} / tháng</td></tr>
          </tbody></table>
          <div class="motorbike-deposit">
            <div><small>Tiền cọc đề xuất</small><strong>${formatPrice(row.deposit)}</strong></div>
            <div><small>Phí giao gần (đề xuất)</small><strong>${delivery}</strong></div>
          </div>
          <p class="motorbike-card-note">${esc(row.note)}</p>
          <p class="motorbike-attribution">${source ? `<a href="${esc(source)}" target="_blank" rel="noopener noreferrer">Minh họa: ${esc(row.image_credit || "Nguồn ảnh")}</a>` : `Minh họa: ${esc(row.image_credit || "Nguồn chưa ghi")}`} · ${license ? `<a href="${esc(license)}" target="_blank" rel="noopener noreferrer">${esc(row.image_license || "Giấy phép")}</a>` : esc(row.image_license || "")}</p>
          <button type="button" class="motorbike-book-button" data-book-bike="${esc(row.id)}">BOOK THIS BIKE</button>
        </div>
      </article>`;
    }).join("");
    status.textContent = `${visible.length} dòng xe tham khảo · chưa xác nhận tình trạng xe thực tế.`;
    status.className = "motorbike-status";
  }

  let rows = [];
  filter.addEventListener("change", () => render(rows));
  grid.addEventListener("click", event => {
    const button = event.target.closest("[data-book-bike]");
    if (!button) return;
    window.dispatchEvent(new CustomEvent("ldm:book-bike", { detail: { bikeId: button.dataset.bookBike } }));
  });
  window.LDM_MOTORBIKE_CATALOG.load().then(data => {
    rows = data.filter(row => row.price_status !== "hidden");
    render(rows);
    const loadStatus = window.LDM_MOTORBIKE_CATALOG.getStatus();
    if (loadStatus.source === "static-fallback") {
      status.textContent += ` Local API unavailable (${loadStatus.apiError}); đang hiển thị catalog CSV. Khởi động lại server.js để bật lưu hồ sơ riêng tư.`;
      status.className = "motorbike-status error";
    }
  }).catch(error => {
    status.textContent = `Không tải được danh mục xe: ${error.message}`;
    status.className = "motorbike-status error";
    console.error("Could not load motorbike catalog.", error);
  });
})();
