"use strict";

(() => {
  const form = document.querySelector("#motorbike-rental-form");
  const bikeSelect = document.querySelector("#rental-bike");
  const pickupInput = document.querySelector("#rental-pickup");
  const returnInput = document.querySelector("#rental-return");
  const submitButton = document.querySelector("#rental-submit");
  const previewButton = document.querySelector("#rental-preview-contract");
  const availabilityButton = document.querySelector("#rental-availability-inquiry");
  const requestStatus = document.querySelector("#rental-request-status");
  const confirmationLabel = document.querySelector("#rental-confirmation-label");
  const quoteStatus = document.querySelector("#rental-quote-status");
  const selectedBikePanel = document.querySelector("#rental-selected-bike");
  const confirmation = document.querySelector("#rental-confirmation");
  const money = new Intl.NumberFormat("vi-VN");
  const localHost = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  let bikes = [];
  let selectedBike = null;
  let estimate = null;
  let pendingBikeId = "";
  let currentRecord = null;

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function showMoney(amount) {
    return `${money.format(amount)}₫`;
  }

  function formatPrice(value) {
    const amount = Number(value);
    return Number.isSafeInteger(amount) && amount >= 0 ? showMoney(amount) : "Chờ xác nhận";
  }

  function asIso(value) {
    const time = new Date(value).getTime();
    return Number.isFinite(time) ? new Date(time).toISOString() : "";
  }

  function renderSelectedBike() {
    if (!selectedBike) {
      selectedBikePanel.hidden = true;
      selectedBikePanel.innerHTML = "";
      return;
    }
    const each = Number(selectedBike.delivery_fee);
    const delivery = Number.isSafeInteger(each) && each >= 0 ? `${showMoney(each)} mỗi lượt · ${showMoney(each * 2)} cả giao + nhận` : "Chờ xác nhận";
    selectedBikePanel.hidden = false;
    selectedBikePanel.innerHTML = `<h3>${esc(selectedBike.name)} · ${esc(selectedBike.brand)} ${esc(selectedBike.model)}</h3>
      <p>${esc(selectedBike.description)}</p>
      <dl>
        <div><dt>1 ngày (24 giờ)</dt><dd>${formatPrice(selectedBike.rate_daily)} / ngày</dd></div>
        <div><dt>2–3 ngày</dt><dd>${formatPrice(selectedBike.rate_2_3_days)} / ngày</dd></div>
        <div><dt>4–7 ngày</dt><dd>${formatPrice(selectedBike.rate_4_7_days)} / ngày</dd></div>
        <div><dt>Giá tháng tham khảo</dt><dd>${formatPrice(selectedBike.rate_monthly)} / tháng</dd></div>
        <div><dt>Deposit hoàn lại (đề xuất)</dt><dd>${formatPrice(selectedBike.deposit)}</dd></div>
        <div><dt>Giao xe + nhận xe</dt><dd>${delivery}</dd></div>
      </dl>
      <small>${selectedBike.price_status === "confirmed" ? "Giá do chủ nhà xác nhận." : "Giá và cọc là đề xuất, chưa được chủ nhà xác nhận."} Yêu cầu thuê chỉ được xác nhận sau khi chủ nhà kiểm tra xe thật và lịch.</small>`;
  }

  function renderEstimate() {
    estimate = null;
    for (const id of ["days", "rent", "deposit", "delivery", "total"]) {
      document.querySelector(`#rental-estimate-${id}`).textContent = "—";
    }
    if (!selectedBike || !pickupInput.value || !returnInput.value) {
      quoteStatus.textContent = "Chọn dòng xe và thời gian để xem chi phí tham khảo.";
      return;
    }
    try {
      estimate = window.LDM_MOTORBIKE_RENTAL_RULES.calculateEstimate(
        selectedBike,
        new Date(pickupInput.value).getTime(),
        new Date(returnInput.value).getTime(),
        { requireFuture: false }
      );
      document.querySelector("#rental-estimate-days").textContent = `${estimate.days} ngày (làm tròn theo mỗi 24 giờ)`;
      document.querySelector("#rental-estimate-rent").textContent = showMoney(estimate.rental);
      document.querySelector("#rental-estimate-deposit").textContent = showMoney(estimate.deposit);
      document.querySelector("#rental-estimate-delivery").textContent = showMoney(estimate.deliveryFee);
      document.querySelector("#rental-estimate-total").textContent = showMoney(estimate.total);
      quoteStatus.textContent = `${estimate.pricingBasis}. Phí giao xe và nhận xe đang tính cùng mức phí mỗi lượt; đây là số dự kiến.`;
    } catch (error) {
      quoteStatus.textContent = error.message;
    }
  }

  function catalogStatus() {
    return window.LDM_MOTORBIKE_CATALOG.getStatus();
  }

  function updateForm() {
    selectedBike = bikes.find(bike => bike.id === bikeSelect.value) || null;
    renderSelectedBike();
    renderEstimate();
    if (!selectedBike) {
      requestStatus.textContent = "Chọn dòng xe để bật các thao tác TEST.";
      submitButton.disabled = true;
      previewButton.disabled = true;
      availabilityButton.disabled = true;
      return;
    }
    const localApiUnavailable = localHost && catalogStatus().source === "static-fallback";
    if (localApiUnavailable || !localHost) {
      requestStatus.textContent = "Gửi test cần local API đang chạy; GitHub Pages chỉ xem catalog, không lưu vào Manager.";
    } else {
      requestStatus.textContent = "";
    }
    previewButton.disabled = false;
    availabilityButton.disabled = false;
    submitButton.disabled = false;
  }

  function setStatus(message, type = "") {
    requestStatus.textContent = message;
    requestStatus.className = `motorbike-request-status ${type}`.trim();
  }

  function validatePreview() {
    updateForm();
    if (!selectedBike) {
      setStatus("Chọn một dòng xe để xem hợp đồng nháp.", "error");
      return false;
    }
    return true;
  }

  function validateFullAction(message) {
    updateForm();
    if (!selectedBike) {
      setStatus("Chọn một dòng xe để tiếp tục thao tác TEST.", "error");
      return false;
    }
    return true;
  }

  function requestMessage(record, availabilityInquiry = false) {
    return [
      availabilityInquiry
        ? "Xin chào LONG ĐẠT MA, tôi muốn KIỂM TRA LỊCH xe máy tại Hồ Tràm."
        : "Xin chào LONG ĐẠT MA, tôi muốn gửi YÊU CẦU THUÊ xe máy Hồ Tràm.",
      `Mã yêu cầu: ${record.id}`,
      `Dòng xe: ${record.bikeName} (${record.bikeBrand} ${record.bikeModel})`,
      `Nhận xe: ${new Date(record.pickupAt).toLocaleString("vi-VN")}`,
      `Trả xe: ${new Date(record.returnAt).toLocaleString("vi-VN")}`,
      `Địa điểm: ${record.pickupLocation}`,
      `Số người sử dụng: ${record.riders}`,
      `Họ tên: ${record.guestName}`,
      `Liên hệ: ${record.contact}`,
      `Ghi chú: ${record.notes || "Không có"}`,
      `Thuê dự kiến: ${showMoney(record.estimatedRental)}`,
      `Tiền cọc hoàn lại dự kiến: ${showMoney(record.estimatedDeposit)}`,
      `Phí giao + nhận dự kiến: ${showMoney(record.estimatedDelivery)}`,
      `Tổng dự kiến: ${showMoney(record.estimatedTotal)}`,
      availabilityInquiry
        ? "TEST · Chỉ hỏi tình trạng lịch, chưa phải booking hoặc xác nhận thuê."
        : "TEST REQUEST · Chưa xác nhận xe, chưa phải booking hoặc hợp đồng đã ký."
    ].join("\n");
  }

  function renderConfirmation(record, message, whatsappUrl) {
    currentRecord = record;
    confirmationLabel.textContent = record.testMode && record.source === "guest"
      ? "TEST REQUEST SAVED · PENDING HOST CONFIRMATION"
      : record.testMode
        ? "TEST CONTRACT PREVIEW · NO REQUEST SAVED"
        : "CONTRACT PREVIEW · NO BOOKING CREATED";
    document.querySelector("#rental-confirmation-status").textContent = message;
    document.querySelector("#rental-confirmation-summary").innerHTML = `<h3>${esc(record.guestName)} · ${esc(record.bikeName)}</h3>
      <p><b>Liên hệ:</b> ${esc(record.contact)} · <b>Số người:</b> ${esc(record.riders)}</p>
      <p><b>Nhận xe:</b> ${esc(new Date(record.pickupAt).toLocaleString("vi-VN"))}<br><b>Trả xe:</b> ${esc(new Date(record.returnAt).toLocaleString("vi-VN"))}<br><b>Địa điểm:</b> ${esc(record.pickupLocation)}</p>
      <p><b>Số ngày:</b> ${esc(record.days)} · <b>Ghi chú:</b> ${esc(record.notes || "Không có")}</p>
      <p><b>Rental Fee:</b> ${esc(showMoney(record.estimatedRental))} + <b>Refundable Deposit:</b> ${esc(showMoney(record.estimatedDeposit))} + <b>Delivery Fee:</b> ${esc(showMoney(record.estimatedDelivery))} = <b>Estimated Total:</b> ${esc(showMoney(record.estimatedTotal))}</p>
      <p class="contract-draft-label">TEST · CONTRACT STATUS: DRAFT · BOOKING STATUS: PENDING HOST CONFIRMATION · CHƯA XÁC NHẬN XE HOẶC GIÁ</p>`;
    try {
      const contractHtml = window.LDM_MOTORBIKE_CONTRACT.render(record, record.agreement || {});
      document.querySelector("#rental-contract-preview").innerHTML = `<div class="contract-page-wrapper">${contractHtml}</div>`;
    } catch (error) {
      document.querySelector("#rental-contract-preview").innerHTML =
        `<p class="contract-draft-label" style="color:#ffb1a8">Lỗi hiển thị hợp đồng: ${esc(error.message)}</p>`;
      console.error("Contract render error:", error);
    }
    const contactLink = document.querySelector("#contact-rental-host");
    contactLink.href = whatsappUrl;
    document.querySelector("#rental-contract-details").open = true;
    form.hidden = true;
    confirmation.hidden = false;
    const wrapper = document.querySelector(".contract-page-wrapper");
    if (wrapper) {
      wrapper.scrollIntoView({ behavior: "smooth", block: "center" });
    } else {
      document.querySelector("#rental-contract-preview").scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  function makeBrowserDraft(request) {
    const now = new Date().toISOString();
    const hasEstimate = estimate && Number.isSafeInteger(estimate.days);
    return {
      id: `draft-${Date.now().toString(36)}`,
      createdAt: now,
      updatedAt: now,
      source: "guest-browser-draft",
      testMode: true,
      bookingStatus: "pending_host_confirmation",
      status: "new_request",
      contractStatus: "draft_pending_host_confirmation",
      bikeId: selectedBike.id,
      bikeName: selectedBike.name,
      bikeBrand: selectedBike.brand,
      bikeModel: selectedBike.model,
      pickupAt: request.pickupAt,
      returnAt: request.returnAt,
      days: hasEstimate ? estimate.days : 0,
      pricingBasis: hasEstimate ? estimate.pricingBasis : "Chưa tính toán",
      rateDaily: Number(selectedBike.rate_daily),
      estimatedRental: hasEstimate ? estimate.rental : 0,
      estimatedDeposit: hasEstimate ? estimate.deposit : Number(selectedBike.deposit),
      deliveryFeeEach: hasEstimate ? estimate.deliveryFeeEach : Number(selectedBike.delivery_fee),
      estimatedDelivery: hasEstimate ? estimate.deliveryFee : Number(selectedBike.delivery_fee) * 2,
      estimatedTotal: hasEstimate ? estimate.total : Number(selectedBike.deposit) + Number(selectedBike.delivery_fee) * 2,
      pickupLocation: request.pickupLocation,
      riders: request.riders,
      guestName: request.guestName,
      contact: request.contact,
      notes: request.notes,
      depositPaid: 0,
      depositReturned: 0,
      depositDeductionReason: "",
      depositEvidence: "",
      agreement: { savedAt: now },
      handover: null,
      returnCheck: null
    };
  }

  function contactUrl(record, availabilityInquiry = false) {
    const phone = String(window.LDM_CONFIG?.whatsappNumber || "").replace(/\D/g, "");
    if (!phone) throw new Error("Chưa cấu hình số WhatsApp của chủ nhà.");
    return `https://wa.me/${phone}?text=${encodeURIComponent(requestMessage(record, availabilityInquiry))}`;
  }

  function readFormRequest() {
    return {
      bikeId: selectedBike.id,
      pickupAt: asIso(pickupInput.value),
      returnAt: asIso(returnInput.value),
      pickupLocation: document.querySelector("#rental-location").value.trim(),
      riders: Number(document.querySelector("#rental-riders").value),
      guestName: document.querySelector("#rental-guest").value.trim(),
      contact: document.querySelector("#rental-contact").value.trim(),
      notes: document.querySelector("#rental-notes").value.trim()
    };
  }

  function previewRentalContract() {
    if (!validatePreview()) return;
    try {
      const draft = makeBrowserDraft(readFormRequest());
      renderConfirmation(
        draft,
        "TEST · Hợp đồng nháp chỉ được tạo trong trình duyệt; chưa gửi yêu cầu, chưa tạo booking. Chủ nhà cần xác nhận xe, lịch và giá.",
        contactUrl(draft)
      );
    } catch (error) {
      setStatus(`Không thể tạo hợp đồng nháp: ${error.message}`, "error");
    }
  }

  function inquireAvailability() {
    if (!validateFullAction("Chọn một dòng xe để hỏi lịch xe.")) return;
    try {
      const request = makeBrowserDraft(readFormRequest());
      const inquiryUrl = contactUrl(request, true);
      const inquiryWindow = window.open(inquiryUrl, "_blank");
      if (!inquiryWindow) {
        setStatus("Trình duyệt chặn WhatsApp; cho phép cửa sổ bật lên hoặc dùng nút liên hệ sau khi xem hợp đồng.", "error");
        return;
      }
      inquiryWindow.opener = null;
      setStatus("Đã mở WhatsApp để hỏi lịch; yêu cầu chỉ được gửi khi bạn nhấn Gửi trong WhatsApp.", "success");
    } catch (error) {
      setStatus(`Không mở được WhatsApp: ${error.message}`, "error");
    }
  }

  async function submitRequest(event) {
    event.preventDefault();
    if (!validateFullAction("Chọn một dòng xe trước khi gửi test request.")) return;
    const request = readFormRequest();
    submitButton.disabled = true;
    try {
      const localApiReady = localHost && catalogStatus().source === "api";
      if (!localApiReady) throw new Error("TEST REQUEST chưa được lưu: hãy mở trang bằng local server có Motorbike API. Không có dữ liệu khách nào được gửi hoặc lưu.");
      const response = await fetch("/api/motorbike-rentals/requests", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ request, testMode: true })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Yêu cầu lỗi (${response.status}).`);
      const record = result.record;
      if (!record.agreement || !record.testMode || record.bookingStatus !== "pending_host_confirmation") {
        throw new Error("Máy chủ chưa trả về hồ sơ TEST đang chờ xác nhận; kiểm tra phiên bản local API.");
      }
      const deliveryMessage = `TEST ${record.id} đã được lưu riêng trong Manager. Trạng thái vẫn PENDING HOST CONFIRMATION; chưa xác nhận xe/booking, chưa ký hợp đồng và chưa thu tiền.`;
      const whatsappUrl = contactUrl(record);
      renderConfirmation(record, deliveryMessage, whatsappUrl);
    } catch (error) {
      setStatus(`Chưa gửi được yêu cầu: ${error.message}`, "error");
      submitButton.disabled = false;
    }
  }

  function selectBike(id) {
    pendingBikeId = id;
    if (!bikes.some(bike => bike.id === id)) return;
    bikeSelect.value = id;
    pendingBikeId = "";
    updateForm();
    document.querySelector("#rental-request").scrollIntoView({ behavior: "smooth", block: "start" });
    pickupInput.focus({ preventScroll: true });
  }

  async function loadBikes() {
    try {
      bikes = (await window.LDM_MOTORBIKE_CATALOG.load()).filter(bike => bike.price_status !== "hidden");
      bikeSelect.innerHTML = '<option value="">Chọn dòng xe…</option>' + bikes.map(bike => {
        const label = bike.rental_enabled === "yes" && bike.price_status === "confirmed"
          ? "có thể kiểm tra bằng TEST"
          : "xe mẫu · gửi TEST / chưa xác nhận";
        return `<option value="${esc(bike.id)}">${esc(bike.name)} — ${label}</option>`;
      }).join("");
      if (pendingBikeId && bikes.some(bike => bike.id === pendingBikeId)) {
        bikeSelect.value = pendingBikeId;
        pendingBikeId = "";
      }
      const loadStatus = catalogStatus();
      if (loadStatus.source === "static-fallback") {
        requestStatus.textContent = `API local trả lỗi (${loadStatus.apiError}); đọc catalog CSV tĩnh, không thể tự lưu vào Manager.`;
      } else {
        requestStatus.textContent = "";
      }
      updateForm();
    } catch (error) {
      bikeSelect.innerHTML = '<option value="">Không tải được danh mục xe</option>';
      setStatus(`Không tải được dòng xe: ${error.message}`, "error");
    }
  }

  document.querySelector("#view-rental-contract").addEventListener("click", () => {
    document.querySelector("#rental-contract-details").open = true;
    const wrapper = document.querySelector(".contract-page-wrapper");
    if (wrapper) {
      wrapper.scrollIntoView({ behavior: "smooth", block: "center" });
    } else {
      document.querySelector("#rental-contract-preview").scrollIntoView({ behavior: "smooth", block: "center" });
    }
  });
  document.querySelector("#print-rental-contract").addEventListener("click", () => {
    if (currentRecord && !window.LDM_MOTORBIKE_CONTRACT.print(currentRecord, currentRecord.agreement || {})) {
      document.querySelector("#rental-confirmation-status").textContent = "Trình duyệt chặn cửa sổ in; cho phép cửa sổ bật lên để xem/in hợp đồng.";
    }
  });
  document.querySelector("#download-rental-contract").addEventListener("click", () => {
    if (currentRecord && !window.LDM_MOTORBIKE_CONTRACT.print(currentRecord, currentRecord.agreement || {})) {
      document.querySelector("#rental-confirmation-status").textContent = "Trình duyệt chặn cửa sổ in; cho phép cửa sổ bật lên để lưu PDF.";
    }
  });
  document.querySelector("#edit-rental-request").addEventListener("click", () => {
    confirmation.hidden = true;
    form.hidden = false;
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  previewButton.addEventListener("click", previewRentalContract);
  availabilityButton.addEventListener("click", inquireAvailability);
  window.addEventListener("ldm:book-bike", event => selectBike(String(event.detail?.bikeId || "")));
  bikeSelect.addEventListener("change", updateForm);
  form.addEventListener("input", updateForm);
  form.addEventListener("change", updateForm);
  form.addEventListener("submit", submitRequest);

  loadBikes();
})();
