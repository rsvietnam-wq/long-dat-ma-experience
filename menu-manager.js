"use strict";

(() => {
  const DEFAULT_CATEGORIES = [
    ["mon-viet", "Món Việt"], ["mon-chay", "Món chay"], ["mon-sang", "Món sáng"],
    ["mon-chinh", "Món chính"], ["mon-nhe", "Món nhẹ"], ["do-uong", "Đồ uống"]
  ];
  const managerConfig = window.LDM_MANAGER_CONFIG || {};
  const CATEGORIES = managerConfig.categories || DEFAULT_CATEGORIES;
  const API_PREFIX = managerConfig.apiPrefix || "";
  const DATA_FILE = managerConfig.dataFile || "data/menu.csv";
  const MENU_FILE = managerConfig.menuFile || "menu.csv";
  const STATUSES = [["available", "Còn món"], ["sold_out", "Hết món"], ["hidden", "Tạm ẩn"], ["pending", "Chưa xác nhận"]];
  const COLUMNS = ["stt", "id", "name", "category", "description", "ingredients", "cooking_method", "price", "unit", "status", "image", "note"];
  const $ = selector => document.querySelector(selector);
  const body = $("#menu-rows");
  const isLocalHost = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  const VALID_STATUSES = new Set(STATUSES.map(([id]) => id));
  let rows = [], selectedId = "", baseline = "[]", dirty = false, importText = "", importValid = false, saving = false, undoStack = [], readOnlyMode = false, eventSource = null;
  const categoryNames = new Map(CATEGORIES);
  const money = new Intl.NumberFormat("vi-VN");
  $("#category-filter").innerHTML = '<option value="">Tất cả danh mục</option>' +
    CATEGORIES.map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join("");

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function recordUndo() {
    undoStack.push(clone(rows));
    if (undoStack.length > 100) undoStack.shift();
    $("#undo").disabled = undoStack.length === 0;
  }
  function normalized() { return JSON.stringify(rows.map(row => Object.fromEntries(COLUMNS.map(key => [key, String(row[key] ?? "")])))); }
  function setStatus(message, type = "") {
    const node = $("#status-line"); node.textContent = message; node.className = `status-line ${type}`.trim();
  }
  function markDirty() {
    dirty = normalized() !== baseline;
    $("#dirty-state").textContent = readOnlyMode ? "Chế độ tĩnh (chỉ xem)" : (dirty ? "Có thay đổi chưa lưu" : "Đã đồng bộ với file");
    $("#dirty-state").className = readOnlyMode ? "saved" : (dirty ? "dirty" : "saved");
    updateStats();
    updateSaveState();
  }
  async function api(url, options = {}) {
    const path = API_PREFIX ? `${API_PREFIX}${url.replace(/^\/api/, "")}` : url;
    const response = await fetch(path, { cache: "no-store", ...options });
    const type = response.headers.get("content-type") || "";
    const result = type.includes("application/json") ? await response.json() : await response.text();
    if (!response.ok) throw new Error(result?.errors?.join("\n") || result?.error || `Yêu cầu lỗi (${response.status}).`);
    return result;
  }
  function statusLabel(status) { return STATUSES.find(([id]) => id === status)?.[1] || "Chưa xác nhận"; }
  function statusOptions(value) { return STATUSES.map(([id, name]) => `<option value="${id}" ${value === id ? "selected" : ""}>${name}</option>`).join(""); }
  function categoryOptions(value) { return CATEGORIES.map(([id, name]) => `<option value="${id}" ${value === id ? "selected" : ""}>${name}</option>`).join(""); }
  function missing(row) { return !row.price || !row.unit || !row.image || !row.description || !row.ingredients || !row.cooking_method; }
  function formatPrice(value) { return value && /^\d+$/.test(String(value)) ? money.format(Number(value)) : ""; }
  function fileName(value) { return String(value || "").split("/").pop() || "Chưa có ảnh"; }
  function cellInput(row, key, placeholder = "") {
    const value = row[key] || "";
    return `<input class="cell-input ${value ? "" : "missing"}" data-field="${key}" value="${esc(value)}" placeholder="${esc(placeholder)}" aria-label="${key} · ${esc(row.name)}">`;
  }
  function cellArea(row, key) {
    const value = row[key] || "";
    return `<textarea class="cell-area ${value ? "" : "missing"}" data-field="${key}" placeholder="Chưa có thông tin" aria-label="${key} · ${esc(row.name)}">${esc(value)}</textarea>`;
  }
  function render() {
    const query = $("#search").value.trim().toLocaleLowerCase("vi");
    const category = $("#category-filter").value, status = $("#status-filter").value, sort = $("#sort").value;
    let shown = rows.filter(row => (!query || `${row.id} ${row.name}`.toLocaleLowerCase("vi").includes(query)) && (!category || row.category === category) && (!status || row.status === status));
    if (sort === "name") shown = [...shown].sort((a, b) => a.name.localeCompare(b.name, "vi", { sensitivity: "base" }));
    if (sort === "price-asc") shown = [...shown].sort((a, b) => (Number(a.price) || Infinity) - (Number(b.price) || Infinity));
    if (sort === "price-desc") shown = [...shown].sort((a, b) => (Number(b.price) || -Infinity) - (Number(a.price) || -Infinity));
    if (!shown.length) body.innerHTML = '<tr><td colspan="12" class="empty-row">Không có món phù hợp.</td></tr>';
    else body.innerHTML = shown.map(row => {
      const status = row.status || "pending", path = row.image || "";
      return `<tr data-id="${esc(row.id)}" class="${row.id === selectedId ? "selected" : ""}">
        <td class="col-stt">${esc(row.stt)}</td>
        <td class="col-id">${cellInput(row, "id", "ID")}</td>
        <td class="col-name">${cellInput(row, "name", "Nhập tên món")}</td>
        <td class="col-category"><select class="cell-select" data-field="category" aria-label="Danh mục · ${esc(row.name)}">${categoryOptions(row.category)}</select></td>
        <td class="col-price"><div class="price-wrap"><input class="cell-input price ${row.price ? "" : "missing"}" data-field="price" inputmode="numeric" value="${esc(formatPrice(row.price))}" placeholder="Chưa có giá" aria-label="Giá · ${esc(row.name)}"></div></td>
        <td class="col-unit">${cellInput(row, "unit", "đơn vị")}</td>
        <td class="col-status"><select class="cell-select" data-field="status" aria-label="Trạng thái · ${esc(row.name)}">${statusOptions(status)}</select><span class="status-chip status-${esc(status)}">${statusLabel(status)}</span></td>
        <td class="col-image"><div class="image-cell">${path ? `<button class="thumb-button" type="button" data-image="${esc(path)}" data-name="${esc(row.name)}" title="Phóng to ảnh"><img src="./${esc(path.replace(/^\.\//, ""))}" alt="Ảnh ${esc(row.name)}" loading="lazy"></button>` : `<span class="thumb-button missing-thumb" aria-hidden="true">＋</span>`}<div class="image-path"><input class="cell-input ${path ? "" : "missing"}" data-field="image" value="${esc(path)}" placeholder="Đường dẫn JPG"><small class="image-file">${esc(fileName(path))}</small></div></div></td>
        <td class="col-description">${cellArea(row, "description")}</td>
        <td class="col-ingredients">${cellArea(row, "ingredients")}</td>
        <td class="col-method">${cellArea(row, "cooking_method")}</td>
        <td class="col-note">${cellArea(row, "note")}</td>
      </tr>`;
    }).join("");
    $("#visible-count").textContent = `${shown.length} / ${rows.length} món`;
    if (readOnlyMode) {
      for (const control of body.querySelectorAll("input, select, textarea")) {
        control.disabled = true;
      }
    }
    updateStats(); updateSelectionActions();
  }
  function updateSaveState() {
    const hasRows = rows.length > 0;
    const hint = $("#save-hint");
    if (readOnlyMode) {
      $("#save").disabled = true;
      $("#cancel").disabled = true;
      hint?.classList.remove("dirty");
      $("#save-hint-label").textContent = "CHẾ ĐỘ TĨNH (CHỈ XEM)";
      $("#save-hint-detail").textContent = "Trang đang chạy trên máy chủ tĩnh không có API lưu CSV. Bạn vẫn có thể xem, lọc và xuất CSV.";
      return;
    }

    $("#save").disabled = !hasRows || saving;
    $("#cancel").disabled = !dirty || saving;
    hint?.classList.toggle("dirty", dirty);

    if (!hasRows) {
      $("#save-hint-label").textContent = "Chuẩn bị tải…";
      $("#save-hint-detail").textContent = "Không có dữ liệu menu để lưu.";
      return;
    }

    if (dirty) {
      $("#save-hint-label").textContent = "CÓ THAY ĐỔI CHƯA LƯU";
      $("#save-hint-detail").textContent = "Sửa giá, ảnh, danh mục, trạng thái hoặc thêm/xóa món chưa được ghi vào file. Bấm LƯU THAY ĐỔI để lưu.";
    } else {
      $("#save-hint-label").textContent = "Đã đồng bộ";
      $("#save-hint-detail").textContent = `Dữ liệu hiện tại đã khớp file ${MENU_FILE}. Bấm LƯU THAY ĐỔI để kiểm tra lại nếu cần.`;
    }
  }

  function updateStats() {
    $("#stat-total").textContent = rows.length;
    $("#stat-available").textContent = rows.filter(row => row.status === "available").length;
    $("#stat-sold-out").textContent = rows.filter(row => row.status === "sold_out").length;
    $("#stat-hidden").textContent = rows.filter(row => row.status === "hidden").length;
    $("#stat-missing").textContent = rows.filter(missing).length;
    $("#category-counts").innerHTML = CATEGORIES.map(([id, name]) => `<span class="category-chip">${name}<b>${rows.filter(row => row.category === id).length}</b></span>`).join("");
  }
  function updateSelectionActions() {
    if (readOnlyMode) {
      for (const id of ["add", "duplicate", "delete", "undo", "hide", "sold-out", "restore", "import", "backup", "restore-backup", "backup-list"]) {
        const node = $(`#${id}`);
        if (node) node.disabled = true;
      }
      return;
    }
    const selected = rows.find(row => row.id === selectedId), hasSelection = Boolean(selected);
    for (const id of ["duplicate", "delete", "hide", "sold-out", "restore"]) $(`#${id}`).disabled = !hasSelection;
    if (selected) {
      $("#hide").textContent = selected.status === "hidden" ? "ĐANG TẠM ẨN" : "TẠM ẨN";
      $("#sold-out").textContent = selected.status === "sold_out" ? "ĐÃ HẾT MÓN" : "ĐÁNH DẤU HẾT";
      $("#restore").disabled = !["hidden", "sold_out"].includes(selected.status);
    }
  }
  function parsePrice(value) {
    const text = String(value).trim().replace(/[.\s₫]/g, "");
    if (!text) return "";
    return /^\d+$/.test(text) ? String(Number(text)) : text;
  }
  function onFieldChange(event) {
    const field = event.target.dataset.field;
    if (!field) return;
    if (field === "id" && event.type === "input") return;
    const row = rows.find(item => item.id === event.target.closest("tr")?.dataset.id);
    if (!row) return;
    let value = event.target.value;
    if (field === "price") value = parsePrice(value);
    if (field === "id") {
      const collision = rows.some(item => item !== row && item.id === value.trim());
      if (collision) { setStatus(`ID “${value}” đã tồn tại. Hãy nhập ID khác.`, "error"); event.target.value = row.id; return; }
      if (row.id !== value.trim()) recordUndo();
      if (selectedId === row.id) selectedId = value.trim();
      row.id = value.trim();
    } else {
      if (String(row[field] ?? "") !== String(value)) recordUndo();
      row[field] = value;
    }
    markDirty();
    if (["category", "status", "image", "id"].includes(field) && event.type === "change") render();
    else if (field === "price" && event.type === "change") render();
  }
  function setSelected(row) {
    selectedId = row.dataset.id;
    for (const item of body.querySelectorAll("tr[data-id]")) item.classList.toggle("selected", item.dataset.id === selectedId);
    updateSelectionActions();
  }
  function nextId() {
    let id;
    do { id = `mon-moi-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`; }
    while (rows.some(row => row.id === id));
    return id;
  }
  function newRow(values = {}) {
    return { stt: String(rows.length + 1), id: nextId(), name: "", category: CATEGORIES[0][0], description: "", ingredients: "", cooking_method: "", price: "", unit: "", status: "pending", image: "", note: "", ...values };
  }
  function applyStaticModeUI() {
    readOnlyMode = true;
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    const conn = document.querySelector(".connection");
    if (conn) conn.innerHTML = "<i></i> STATIC · CHỈ XEM";
    const backupSelect = $("#backup-list");
    if (backupSelect) {
      backupSelect.innerHTML = '<option value="">Không khả dụng ở chế độ tĩnh</option>';
      backupSelect.disabled = true;
    }
    updateSelectionActions();
    updateSaveState();
  }
  function csvTextToRows(text) {
    const matrix = parseCsv(text);
    if (!matrix.length) throw new Error("CSV không có dữ liệu.");
    const headers = matrix[0].map(cell => cell.trim());
    const missingCols = COLUMNS.filter(key => !headers.includes(key));
    if (missingCols.length) throw new Error(`Thiếu cột bắt buộc: ${missingCols.join(", ")}`);
    return matrix.slice(1)
      .filter(line => line.some(cell => cell !== ""))
      .map(line => Object.fromEntries(COLUMNS.map(key => [key, String(line[headers.indexOf(key)] ?? "")])));
  }
  function connectEvents() {
    if (!isLocalHost || readOnlyMode || eventSource || typeof EventSource === "undefined") return;
    eventSource = new EventSource(API_PREFIX ? `${API_PREFIX}/events` : "/api/events");
    eventSource.addEventListener("menu-updated", event => {
      try {
        const message = JSON.parse(event.data);
        if (dirty) { setStatus(`Menu được cập nhật ở tab khác (${message.revision.slice(0, 8)}). Lưu hoặc Làm mới để đồng bộ.`, "warning"); return; }
        load({ force: true });
      } catch (_) {}
    });
    eventSource.addEventListener("error", () => {
      if (readOnlyMode || eventSource?.readyState === EventSource.CLOSED) {
        eventSource?.close();
        eventSource = null;
      }
    });
  }
  async function load({ force = false } = {}) {
    if (dirty && !force && !window.confirm(`Bỏ các thay đổi chưa lưu và đọc lại ${MENU_FILE}?`)) return;
    try {
      let loadedRows = null;
      if (isLocalHost) {
        try {
          const result = await api("/api/menu");
          if (Array.isArray(result?.rows)) {
            readOnlyMode = false;
            loadedRows = result.rows.map(row => Object.fromEntries(COLUMNS.map(key => [key, String(row[key] ?? "")])));
          }
        } catch (_) {
          readOnlyMode = true;
        }
      } else {
        readOnlyMode = true;
      }

      if (!loadedRows) {
        const csvResponse = await fetch(`./${DATA_FILE}`, { cache: "no-store" });
        if (!csvResponse.ok) throw new Error(`Không tải được ./${DATA_FILE} (${csvResponse.status}).`);
        loadedRows = csvTextToRows(await csvResponse.text());
        applyStaticModeUI();
      }

      rows = loadedRows;
      baseline = normalized(); dirty = false;
      undoStack = []; $("#undo").disabled = true;
      if (!rows.some(row => row.id === selectedId)) selectedId = rows[0]?.id || "";
      render();
      markDirty();
      if (readOnlyMode) {
        setStatus(`Đang mở ở chế độ tĩnh (chỉ xem & xuất CSV). Để chỉnh sửa và lưu file, hãy chạy start.bat trên máy local.`, "warning");
      } else {
        connectEvents();
        await refreshBackups();
        setStatus(`Đã đọc ${rows.length} món từ ${DATA_FILE}.`, "success");
      }
    } catch (error) { setStatus(`Không đọc được ${MENU_FILE}: ${error.message}`, "error"); }
  }

  async function save() {
    runSave();
  }

  async function runSave() {
    if (!rows.length || saving) return;
    saving = true;
    $("#save").disabled = true;
    $("#cancel").disabled = true;
    $("#status-banner").classList.remove("hidden-state");
    $("#status-banner").classList.add("dirty");
    $("#status-banner-icon").textContent = "●";
    $("#status-banner-label").textContent = "ĐANG LƯU";
    $("#status-banner-detail").textContent = "Gửi dữ liệu lên server…";
    $("#status-banner-buttons").innerHTML = "";

    try {
      const result = await api("/api/save", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ rows })
      });

      // /api/save returns { ok, backup, revision, count }; the canonical
      // rows are deliberately not echoed by the server. Verify the receipt,
      // then refresh from /api/menu so the browser uses the persisted CSV.
      if (result?.ok !== true || Number(result.count) !== rows.length || !result.revision) {
        throw new Error("Phản hồi xác nhận lưu từ server không hợp lệ.");
      }
      const persisted = await api("/api/menu");
      if (!Array.isArray(persisted.rows) || persisted.rows.length !== rows.length) {
        throw new Error("Server đã nhận lệnh lưu nhưng không đọc lại được danh sách món đã ghi.");
      }
      const persistedIds = new Set(persisted.rows.map(item => item.id));
      const missingIds = rows.filter(item => !persistedIds.has(item.id));
      if (missingIds.length) {
        throw new Error(`Dữ liệu đọc lại còn thiếu món: ${missingIds.map(item => item.id).join(", ")}`);
      }
      rows = persisted.rows.map(row => Object.fromEntries(COLUMNS.map(key => [key, String(row[key] ?? "")] )));
      selectedId = rows.some(row => row.id === selectedId) ? selectedId : (rows[0]?.id || "");
      baseline = normalized();
      dirty = false;
      undoStack = [];
      $("#undo").disabled = true;
      render();
      updateSaveState();

      

      $("#status-banner-icon").textContent = "✓";
      $("#status-banner-label").textContent = "LƯU THÀNH CÔNG";
      $("#status-banner-detail").textContent = "";
      $("#status-banner-buttons").innerHTML = "";
      updateSaveState();
      setStatus(`Đã lưu ${result.count} món vào ${DATA_FILE}. Bản sao lưu: ${result.backup}`, "success");
    } catch (error) {
      setStatus(`Lưu thất bại. File hiện tại được giữ nguyên. ${error.message}`, "error");
      $("#status-banner-icon").textContent = "●";
      $("#status-banner-label").textContent = "LƯU KHÔNG THÀNH CÔNG";
      $("#status-banner-detail").textContent = error.message;
      $("#status-banner-buttons").innerHTML = `<button class="ok-button" id="banner-retry" type="button">Thử lại</button>`;
      const retry = $("#banner-retry");
      if (retry) retry.addEventListener("click", () => runSave());
    } finally {
      saving = false;
      $("#save").disabled = false;
      $("#cancel").disabled = !dirty;
    }
  }

  function cancelChanges() {
    if (saving || readOnlyMode) return;
    if (dirty && !window.confirm("Hủy toàn bộ thay đổi chưa lưu và khôi phục dữ liệu gốc từ file?")) return;
    rows = JSON.parse(baseline || "[]");
    selectedId = rows.some(row => row.id === selectedId) ? selectedId : (rows[0]?.id || "");
    undoStack = [];
    $("#undo").disabled = true;
    render();
    markDirty();
    setStatus(`Đã hủy tất cả thay đổi chưa lưu. Dữ liệu đã khớp file ${MENU_FILE}.`, "success");
  }

  async function refreshBackups() {
    try {
      const result = await api("/api/backups"), select = $("#backup-list"), selected = select.value;
      select.innerHTML = '<option value="">Chọn bản sao lưu…</option>' + result.backups.map(name => `<option value="${esc(name)}">${esc(name)}</option>`).join("");
      if (result.backups.includes(selected)) select.value = selected;
      $("#restore-backup").disabled = !result.backups.length;
    } catch { $("#restore-backup").disabled = true; }
  }
  async function manualBackup() {
    try { const result = await api("/api/backup", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }); await refreshBackups(); $("#backup-list").value = result.backup; setStatus(`Đã tạo bản sao lưu ${result.backup}`, "success"); }
    catch (error) { setStatus(`Không tạo được bản sao lưu: ${error.message}`, "error"); }
  }
  function parseCsv(text) {
    const input = String(text).replace(/^\uFEFF/, "");
    const matrix = []; let row = [], value = "", quoted = false;
    for (let i = 0; i < input.length; i += 1) {
      const ch = input[i];
      if (quoted) { if (ch === '"' && input[i + 1] === '"') { value += '"'; i += 1; } else if (ch === '"') quoted = false; else value += ch; }
      else if (ch === '"' && value === "") quoted = true;
      else if (ch === ",") { row.push(value); value = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && input[i + 1] === "\n") i += 1; row.push(value); value = ""; if (row.some(cell => cell !== "")) matrix.push(row); row = []; }
      else value += ch;
    }
    if (quoted) throw new Error("CSV có dấu ngoặc kép chưa đóng.");
    row.push(value); if (row.some(cell => cell !== "")) matrix.push(row);
    return matrix;
  }
  function inspectImport(text) {
    importText = text; importValid = false;
    const preview = $("#import-preview"), errorBox = $("#import-errors"), confirm = $("#confirm-import");
    try {
      const matrix = parseCsv(text);
      if (!matrix.length) throw new Error("File không có dữ liệu.");
      const headers = matrix[0].map(cell => cell.trim());
      const missing = COLUMNS.filter(key => !headers.includes(key));
      if (missing.length) throw new Error(`Thiếu cột bắt buộc: ${missing.join(", ")}`);
      const entries = matrix.slice(1).filter(line => line.some(cell => cell !== "")).map(line => Object.fromEntries(COLUMNS.map(key => [key, line[headers.indexOf(key)] ?? ""])));
      const ids = new Set(), errors = [];
      entries.forEach((row, i) => {
        if (!row.id.trim()) errors.push(`Dòng ${i + 2}: thiếu ID.`);
        else if (ids.has(row.id.trim())) errors.push(`Dòng ${i + 2}: ID trùng ${row.id}.`);
        ids.add(row.id.trim());
        if (!row.name.trim()) errors.push(`Dòng ${i + 2}: thiếu tên món.`);
        if (!categoryNames.has(row.category.trim())) errors.push(`Dòng ${i + 2}: danh mục không hợp lệ (${row.category}).`);
        if (row.status.trim() && !VALID_STATUSES.has(row.status.trim())) errors.push(`Dòng ${i + 2}: trạng thái không hợp lệ (${row.status}).`);
        if (row.price.trim() && (!/^\d+$/.test(row.price.trim()) || !Number.isSafeInteger(Number(row.price)) || Number(row.price) <= 0)) errors.push(`Dòng ${i + 2}: giá không hợp lệ.`);
      });
      preview.textContent = `${entries.length} món trong file. Xem trước: ${entries.slice(0, 5).map(row => `${row.name} · ${row.id}`).join("\n")}${entries.length > 5 ? "\n…" : ""}`;
      errorBox.hidden = errors.length === 0; errorBox.textContent = errors.join("\n");
      importValid = errors.length === 0 && entries.length > 0; confirm.disabled = !importValid;
    } catch (error) {
      preview.textContent = "Không thể đọc file CSV."; errorBox.hidden = false; errorBox.textContent = error.message; confirm.disabled = true;
    }
  }
  async function importCsv() {
    if (!importValid || !window.confirm("Nhập sẽ thay toàn bộ thực đơn hiện tại. Tiếp tục? Bản hiện tại sẽ được sao lưu.")) return;
    try {
      const result = await api("/api/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ csv: importText }) });
      $("#import-dialog").close(); $("#csv-file").value = ""; await load({ force: true });
      setStatus(`Đã nhập ${result.count} món. Bản trước được sao lưu: ${result.backup}`, "success");
    } catch (error) { $("#import-errors").hidden = false; $("#import-errors").textContent = error.message; }
  }
  async function restoreBackup() {
    const backup = $("#backup-list").value;
    if (!backup) return setStatus("Chọn một bản sao lưu trước.", "warning");
    if (!window.confirm(`Khôi phục ${backup}? Menu hiện tại sẽ được sao lưu trước khi khôi phục.`)) return;
    try {
      const result = await api("/api/restore", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ backup }) });
      await load({ force: true }); setStatus(`Đã khôi phục ${backup}. Bản menu vừa thay được lưu: ${result.backup}`, "success");
    } catch (error) { setStatus(`Không khôi phục được: ${error.message}`, "error"); }
  }
  async function exportCsv() {
    try {
      const exportUrl = readOnlyMode
        ? `./${DATA_FILE}`
        : (API_PREFIX ? `${API_PREFIX}/menu.csv` : "/api/menu.csv");
      const response = await fetch(exportUrl, { cache: "no-store" });
      if (!response.ok) throw new Error(`Không tải được ${MENU_FILE}.`);
      const blob = await response.blob(), link = document.createElement("a"), url = URL.createObjectURL(blob);
      link.href = url; link.download = MENU_FILE; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus(`Đã xuất ${MENU_FILE}.`, "success");
    } catch (error) { setStatus(error.message, "error"); }
  }
  async function addRow() {
    recordUndo(); const row = newRow(); rows.push(row); selectedId = row.id; render(); markDirty();
    const input = body.querySelector(`tr[data-id="${CSS.escape(row.id)}"] [data-field="name"]`);
    input?.focus(); $("#table-scroll").scrollTop = $("#table-scroll").scrollHeight; setStatus("Đã thêm một hàng mới. Nhập tên và lưu khi dữ liệu đã đủ.", "warning");
  }
  function duplicateRow() {
    const source = rows.find(row => row.id === selectedId); if (!source) return;
    if (rows.some(row => row.id === selectedId)) {
      const copy = { ...source, stt: String(rows.length + 1), id: nextId(), name: `${source.name} (bản sao)`, price: "", status: "pending", note: "" };
      recordUndo(); rows.push(copy); selectedId = copy.id; render(); markDirty(); setStatus("Đã nhân bản món ở trạng thái Chưa xác nhận. Kiểm tra tên, giá và trạng thái trước khi lưu.", "warning");
    }
  }
  async function deleteRow() {
    const row = rows.find(item => item.id === selectedId); if (!row) return;
    if (!window.confirm(`Xóa “${row.name || row.id}” khỏi ${MENU_FILE}? Hành động này chỉ được lưu khi bấm LƯU.`)) return;
    recordUndo();
    rows = rows.filter(item => item.id !== selectedId); rows.forEach((item, index) => { item.stt = String(index + 1); }); selectedId = ""; render(); markDirty();
  }
  function toggleHidden() {
    const row = rows.find(item => item.id === selectedId); if (!row) return;
    recordUndo();
    row.status = row.status === "hidden" ? "pending" : "hidden"; render(); markDirty();
  }
  function toggleSoldOut() {
    const row = rows.find(item => item.id === selectedId); if (!row) return;
    recordUndo();
    row.status = row.status === "sold_out" ? "pending" : "sold_out"; render(); markDirty();
  }
  function restoreSelected() {
    const row = rows.find(item => item.id === selectedId); if (!row) return;
    recordUndo();
    row.status = "pending"; render(); markDirty(); setStatus("Đã khôi phục về Chưa xác nhận. Chọn Còn món sau khi xác minh tình trạng thực tế.", "warning");
  }

  $("#search").addEventListener("input", render);
  for (const selector of ["#category-filter", "#status-filter", "#sort"]) $(selector).addEventListener("change", render);
  body.addEventListener("click", event => {
    const image = event.target.closest("[data-image]");
    if (image) {
      const cleanPath = String(image.dataset.image || "").trim().replace(/^\.\//, "").replace(/^\/+/, "");
      if (cleanPath && !cleanPath.includes("..") && !/^(?:javascript|data|vbscript):/i.test(cleanPath)) {
        $("#large-image").src = `./${cleanPath}`;
        $("#large-image-name").textContent = image.dataset.name;
        $("#image-dialog").showModal();
      }
      return;
    }
    const row = event.target.closest("tr[data-id]"); if (row && !event.target.closest("input,select,textarea,button")) setSelected(row);
  });
  body.addEventListener("error", event => {
    const img = event.target;
    if (img instanceof HTMLImageElement && !img.dataset.fallbackApplied) {
      img.dataset.fallbackApplied = "1";
      img.src = "./assets/menu/combo.svg";
    }
  }, true);
  body.addEventListener("focusin", event => { const row = event.target.closest("tr[data-id]"); if (row && row.dataset.id !== selectedId) setSelected(row); });
  body.addEventListener("input", onFieldChange);
  body.addEventListener("change", onFieldChange);
  $("#save").addEventListener("click", save);
  $("#cancel").addEventListener("click", cancelChanges);
  $("#undo").addEventListener("click", () => {
    const previous = undoStack.pop(); if (!previous) return;
    rows = previous; if (!rows.some(row => row.id === selectedId)) selectedId = rows[0]?.id || "";
    $("#undo").disabled = undoStack.length === 0; render(); markDirty(); setStatus("Đã hoàn tác thay đổi gần nhất. Bấm LƯU THAY ĐỔI để ghi vào file.", "warning");
  });
  $("#add").addEventListener("click", addRow);
  $("#duplicate").addEventListener("click", duplicateRow);
  $("#delete").addEventListener("click", deleteRow);
  $("#hide").addEventListener("click", toggleHidden);
  $("#sold-out").addEventListener("click", toggleSoldOut);
  $("#restore").addEventListener("click", restoreSelected);
  $("#export").addEventListener("click", exportCsv);
  $("#backup").addEventListener("click", manualBackup);
  $("#restore-backup").addEventListener("click", restoreBackup);
  $("#refresh").addEventListener("click", () => load());
  $("#import").addEventListener("click", () => $("#import-dialog").showModal());
  $("#cancel-import").addEventListener("click", () => $("#import-dialog").close());
  $("#csv-file").addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    try { inspectImport(await file.text()); }
    catch (error) { inspectImport(""); $("#import-errors").textContent = error.message; }
  });
  $("#confirm-import").addEventListener("click", importCsv);
  $("#close-image").addEventListener("click", () => $("#image-dialog").close());
  $("#image-dialog").addEventListener("click", event => { if (event.target === $("#image-dialog")) $("#image-dialog").close(); });
  window.addEventListener("beforeunload", event => { if (dirty && !readOnlyMode) { event.preventDefault(); event.returnValue = ""; } });

  load({ force: true });
})();
