const config = window.LDM_SUPABASE_CONFIG;
const loginPanel = document.querySelector("#loginPanel");
const adminApp = document.querySelector("#adminApp");
const loginStatus = document.querySelector("#loginStatus");
const appStatus = document.querySelector("#appStatus");
const editorStatus = document.querySelector("#editorStatus");
const editorModal = document.querySelector("#editorModal");
const editorFields = document.querySelector("#editorFields");
const $ = (selector, root = document) => root.querySelector(selector);
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const currency = value => Number.isSafeInteger(Number(value))
  ? `${new Intl.NumberFormat("vi-VN").format(Number(value))} ₫`
  : "Chờ cập nhật";
const statusText = {
  pending: "Chờ cập nhật", available: "Còn món", sold_out: "Hết món", paused: "Tạm ngưng",
  new: "Mới", contacted: "Đã liên hệ", confirmed: "Đã xác nhận", completed: "Hoàn tất", cancelled: "Đã hủy"
};
let client = null;
let sessionSubscription = null;
let adminData = { categories: [], items: [], serviceCategories: [], services: [], orders: [], orderItems: [], audit: [] };
let activeEditor = null;
let currentView = "dashboard";

function showStatus(node, message = "", state = "") {
  if (!node) return;
  node.textContent = message;
  if (state) node.dataset.state = state;
  else delete node.dataset.state;
}

function publicImage(path) {
  if (!path || !client) return "";
  return client.storage.from(config.mediaBucket).getPublicUrl(path).data.publicUrl;
}

function badge(value) {
  const text = statusText[value] || value || "Chờ cập nhật";
  const tone = ["sold_out", "paused", "cancelled"].includes(value) ? "red" : value === "pending" ? "muted" : "";
  return `<span class="admin-badge ${tone}">${esc(text)}</span>`;
}

function setView(view) {
  currentView = view;
  document.querySelectorAll(".admin-view").forEach(node => { node.hidden = node.id !== `${view}View`; });
  document.querySelectorAll("#adminNav [data-view]").forEach(node => node.classList.toggle("active", node.dataset.view === view));
  const labels = { dashboard: "Tổng quan", menu: "Món ăn", categories: "Danh mục", services: "Dịch vụ", orders: "Đơn hàng", history: "Lịch sử" };
  $("#viewTitle").textContent = labels[view] || "Quản trị";
  renderCurrentView();
}

function renderDashboard() {
  const pending = adminData.items.filter(item => !item.name_confirmed || !item.price_confirmed || item.availability === "pending").length;
  const newOrders = adminData.orders.filter(order => order.status === "new").length;
  const activeServices = adminData.services.filter(service => service.is_published && service.status !== "paused").length;
  $("#dashboardView").innerHTML = `
    <div class="admin-stats">
      <article class="admin-stat"><span>Món ăn</span><strong>${adminData.items.length}</strong></article>
      <article class="admin-stat"><span>Thông tin còn chờ</span><strong>${pending}</strong></article>
      <article class="admin-stat"><span>Yêu cầu mới</span><strong>${newOrders}</strong></article>
      <article class="admin-stat"><span>Dịch vụ đang hiển thị</span><strong>${activeServices}</strong></article>
    </div>
    <div class="admin-grid">
      <article class="admin-card"><p class="admin-eyebrow">MENU</p><h2>Thông tin cần xác nhận</h2><p>${pending ? `${pending} món còn tên, giá hoặc tình trạng chờ xác nhận.` : "Các món đang có thông tin đã xác nhận."} Không hiển thị dữ liệu chưa xác nhận như giá bán chính thức.</p><button class="admin-action" type="button" data-go="menu">Mở quản lý món</button></article>
      <article class="admin-card"><p class="admin-eyebrow">ĐƠN HÀNG</p><h2>Yêu cầu cần xử lý</h2><p>${newOrders} yêu cầu mới. Thông tin khách chỉ được tải sau khi xác thực quyền Admin tại database.</p><button class="admin-action" type="button" data-go="orders">Mở đơn hàng</button></article>
    </div>`;
}

function renderMenu() {
  const rows = adminData.items.map(item => {
    const category = adminData.categories.find(row => row.id === item.category_id);
    const image = publicImage(item.image_path);
    return `<tr>
      <td><div class="admin-item-cell">${image ? `<img class="admin-thumb" src="${esc(image)}" alt="">` : `<span class="admin-thumb admin-thumb-placeholder">Chờ ảnh</span>`}<span>${esc(item.name)}<small>${esc(item.id)}</small></span></div></td>
      <td>${esc(category?.name || "Chưa phân loại")}</td>
      <td>${item.price_confirmed ? `${currency(item.price_vnd)} / ${esc(item.unit)}` : "Chờ cập nhật"}</td>
      <td>${badge(item.availability)}</td><td>${item.is_published ? badge("available") : badge("paused")}</td>
      <td><div class="admin-inline-actions"><button class="admin-action" type="button" data-edit="menu" data-id="${esc(item.id)}">Sửa</button><button class="admin-action" type="button" data-hide="menu" data-id="${esc(item.id)}">${item.is_published ? "Ẩn" : "Hiện"}</button></div></td>
    </tr>`;
  }).join("");
  $("#menuView").innerHTML = `<div class="admin-section-head"><div><h2>Thực đơn</h2><p>Giữ nguyên mã món; món chỉ được xóa mềm bằng thao tác ẩn.</p></div><button class="admin-primary" type="button" data-add="menu">THÊM MÓN</button></div>
    ${rows ? `<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Món</th><th>Danh mục</th><th>Giá / đơn vị</th><th>Tình trạng</th><th>Hiển thị</th><th>Thao tác</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="admin-empty">Chưa có món. Hãy thêm món mới.</div>`}`;
}

function renderCategories() {
  const menuRows = adminData.categories.map(row => `<tr><td>${esc(row.name)}<small>${esc(row.id)}</small></td><td>${row.sort_order}</td><td>${row.is_published ? "Đang hiển thị" : "Đang ẩn"}</td><td><button class="admin-action" type="button" data-edit="category" data-id="${esc(row.id)}">Sửa</button><button class="admin-action" type="button" data-hide="category" data-id="${esc(row.id)}">${row.is_published ? "Ẩn" : "Hiện"}</button></td></tr>`).join("");
  const serviceRows = adminData.serviceCategories.map(row => `<tr><td>${esc(row.name)}<small>${esc(row.id)} · ${esc(row.tag)}</small></td><td>${row.sort_order}</td><td>${row.is_published ? "Đang hiển thị" : "Đang ẩn"}</td><td><button class="admin-action" type="button" data-edit="service-category" data-id="${esc(row.id)}">Sửa</button><button class="admin-action" type="button" data-hide="service-category" data-id="${esc(row.id)}">${row.is_published ? "Ẩn" : "Hiện"}</button></td></tr>`).join("");
  $("#categoriesView").innerHTML = `
    <div class="admin-section-head"><div><h2>Danh mục món ăn</h2><p>Ẩn danh mục sẽ đồng thời ẩn món thuộc danh mục ở giao diện khách.</p></div><button class="admin-primary" type="button" data-add="category">THÊM DANH MỤC</button></div>
    ${menuRows ? `<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Danh mục</th><th>Thứ tự</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>${menuRows}</tbody></table></div>` : `<div class="admin-empty">Chưa có danh mục món.</div>`}
    <div class="admin-section-head"><div><h2>Danh mục dịch vụ</h2><p>Phân nhóm xe máy, camping, tour và các hoạt động khác.</p></div><button class="admin-primary" type="button" data-add="service-category">THÊM NHÓM DỊCH VỤ</button></div>
    ${serviceRows ? `<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Danh mục</th><th>Thứ tự</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>${serviceRows}</tbody></table></div>` : `<div class="admin-empty">Chưa có danh mục dịch vụ.</div>`}`;
}

function renderServices() {
  const rows = adminData.services.map(item => {
    const category = adminData.serviceCategories.find(row => row.id === item.category_id);
    const image = publicImage(item.image_path);
    return `<tr><td><div class="admin-item-cell">${image ? `<img class="admin-thumb" src="${esc(image)}" alt="">` : `<span class="admin-thumb admin-thumb-placeholder">Chờ ảnh</span>`}<span>${esc(item.icon)} ${esc(item.name)}<small>${esc(item.id)}</small></span></div></td><td>${esc(category?.name || "Chưa phân loại")}</td><td>${item.price_confirmed ? `${currency(item.price_vnd)} / ${esc(item.unit)}` : "Chờ cập nhật"}</td><td>${badge(item.status)}</td><td><div class="admin-inline-actions"><button class="admin-action" type="button" data-edit="service" data-id="${esc(item.id)}">Sửa</button><button class="admin-action" type="button" data-hide="service" data-id="${esc(item.id)}">${item.is_published ? "Ẩn" : "Hiện"}</button></div></td></tr>`;
  }).join("");
  $("#servicesView").innerHTML = `<div class="admin-section-head"><div><h2>Dịch vụ trải nghiệm</h2><p>Giá chưa xác nhận được lưu nhưng không hiển thị như giá bán.</p></div><button class="admin-primary" type="button" data-add="service">THÊM DỊCH VỤ</button></div>${rows ? `<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Dịch vụ</th><th>Danh mục</th><th>Giá / đơn vị</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<div class="admin-empty">Chưa có dịch vụ.</div>`}`;
}

function renderOrders() {
  const rows = adminData.orders.map(order => {
    const lines = adminData.orderItems.filter(row => row.order_id === order.id);
    const orderLabel = order.order_type === "service" ? (order.service_name_snapshot || "Dịch vụ") : "Đặt món";
    const price = order.order_type === "service"
      ? (order.service_price_snapshot_vnd ? `${currency(order.service_price_snapshot_vnd)} / ${esc(order.service_unit_snapshot)}` : "Chờ cập nhật")
      : (order.price_pending ? "Chờ cập nhật" : currency(order.total_vnd));
    return `<article class="admin-order-card" data-order-card="${esc(order.id)}"><header><div><p class="admin-eyebrow">${order.order_type === "service" ? "YÊU CẦU DỊCH VỤ" : "YÊU CẦU ĐẶT MÓN"}</p><h3>${esc(orderLabel)}</h3><small class="admin-secondary">${esc(order.id)} · ${esc(new Date(order.created_at).toLocaleString("vi-VN"))}</small></div>${badge(order.status)}</header>
      <div class="admin-order-meta"><span>Khách: ${esc(order.customer_name)}</span><span>Phòng / nơi lưu trú: ${esc(order.guest_stay)}</span><span>Thời gian: ${esc(new Date(order.requested_for).toLocaleString("vi-VN"))}</span><span>${order.order_type === "service" ? `Số người: ${order.party_size || "Chờ cập nhật"}` : `Tổng: ${price}`}</span><span>Ghi chú: ${esc(order.note || "Không có")}</span></div>
      ${lines.length ? `<ul class="admin-order-items">${lines.map(line => `<li>${esc(line.item_name_snapshot || `Tên món chờ xác nhận · ${line.menu_item_id}`)} × ${line.quantity} · ${line.unit_price_vnd ? `${currency(line.unit_price_vnd)} / ${esc(line.unit_snapshot)}` : "Giá chờ cập nhật"}</li>`).join("")}</ul>` : ""}
      <div class="admin-order-controls"><label for="status-${esc(order.id)}">Trạng thái</label><select id="status-${esc(order.id)}" data-order-status>${["new", "contacted", "confirmed", "completed", "cancelled"].map(status => `<option value="${status}" ${order.status === status ? "selected" : ""}>${statusText[status]}</option>`).join("")}</select><button class="admin-action" type="button" data-save-order="${esc(order.id)}">LƯU TRẠNG THÁI</button></div>
    </article>`;
  }).join("");
  $("#ordersView").innerHTML = `<div class="admin-section-head"><div><h2>Đơn hàng & yêu cầu</h2><p>Dữ liệu chỉ tải cho tài khoản chủ sở hữu đã được RLS xác nhận.</p></div><select id="orderFilter" class="admin-filter" aria-label="Lọc đơn hàng"><option value="all">Tất cả</option><option value="new">Mới</option><option value="contacted">Đã liên hệ</option><option value="confirmed">Đã xác nhận</option><option value="completed">Hoàn tất</option><option value="cancelled">Đã hủy</option></select></div><div class="admin-order-list">${rows || `<div class="admin-empty">Chưa có yêu cầu.</div>`}</div>`;
}

function renderHistory() {
  const rows = adminData.audit.map(row => `<article class="admin-history-card"><header><div><p class="admin-eyebrow">${esc(row.entity_type)} · ${esc(row.action)}</p><h3>${esc(row.entity_id)}</h3></div><small class="admin-secondary">${esc(new Date(row.created_at).toLocaleString("vi-VN"))}</small></header><pre>${esc(JSON.stringify(row.changes, null, 2))}</pre></article>`).join("");
  $("#historyView").innerHTML = `<div class="admin-section-head"><div><h2>Lịch sử thay đổi</h2><p>Nhật ký không chứa nội dung cá nhân của khách trong đơn.</p></div></div><div class="admin-history-list">${rows || `<div class="admin-empty">Chưa có thay đổi được ghi nhận.</div>`}</div>`;
}

function renderCurrentView() {
  if (currentView === "dashboard") renderDashboard();
  if (currentView === "menu") renderMenu();
  if (currentView === "categories") renderCategories();
  if (currentView === "services") renderServices();
  if (currentView === "orders") renderOrders();
  if (currentView === "history") renderHistory();
}

async function loadData() {
  showStatus(appStatus, "Đang tải dữ liệu được bảo vệ bằng RLS…");
  const requests = await Promise.all([
    client.from("categories").select("*").order("sort_order"),
    client.from("menu_items").select("*").order("sort_order"),
    client.from("service_categories").select("*").order("sort_order"),
    client.from("services").select("*").order("sort_order"),
    client.from("orders").select("*").order("created_at", { ascending: false }).limit(150),
    client.from("order_items").select("*").order("created_at", { ascending: false }).limit(500),
    client.from("audit_log").select("*").order("created_at", { ascending: false }).limit(200)
  ]);
  const failed = requests.find(result => result.error);
  if (failed) throw failed.error;
  [adminData.categories, adminData.items, adminData.serviceCategories, adminData.services, adminData.orders, adminData.orderItems, adminData.audit] = requests.map(result => result.data || []);
  renderCurrentView();
  showStatus(appStatus, "Dữ liệu đã đồng bộ từ Supabase.", "success");
}

async function validateOwner(session) {
  if (!session?.user) {
    loginPanel.hidden = false;
    adminApp.hidden = true;
    showStatus(loginStatus, "");
    return false;
  }
  if (session.user.email?.toLowerCase() !== config.ownerEmail.toLowerCase()) {
    await client.auth.signOut();
    loginPanel.hidden = false;
    adminApp.hidden = true;
    showStatus(loginStatus, "Tài khoản này không nằm trong danh sách chủ sở hữu.", "error");
    return false;
  }
  const { data, error } = await client.rpc("is_admin");
  if (error || data !== true) {
    adminApp.hidden = true;
    loginPanel.hidden = false;
    showStatus(loginStatus, "Phiên đăng nhập chưa được cấp quyền trong database. Kiểm tra migration và xác nhận email chủ sở hữu.", "error");
    return false;
  }
  loginPanel.hidden = true;
  adminApp.hidden = false;
  $("#signedInEmail").textContent = session.user.email;
  try {
    await loadData();
    return true;
  } catch (error) {
    showStatus(appStatus, `Không tải được dữ liệu quản trị: ${error.message || "lỗi truy cập"}`, "error");
    return false;
  }
}

function textField(name, label, value = "", options = {}) {
  const full = options.full ? "full" : "";
  const input = options.multiline
    ? `<textarea name="${name}" ${options.required ? "required" : ""}>${esc(value)}</textarea>`
    : `<input name="${name}" type="${options.type || "text"}" value="${esc(value)}" ${options.required ? "required" : ""} ${options.min !== undefined ? `min="${options.min}"` : ""} ${options.step ? `step="${options.step}"` : ""} ${options.readonly ? "readonly" : ""}>`;
  return `<label class="${full}">${label}${input}</label>`;
}

function checkboxField(name, label, checked) {
  return `<label class="check-row"><input type="checkbox" name="${name}" ${checked ? "checked" : ""}>${label}</label>`;
}

function selectField(name, label, rows, value, labelKey = "name") {
  return `<label>${label}<select name="${name}" required>${rows.map(row => `<option value="${esc(row.id)}" ${row.id === value ? "selected" : ""}>${esc(row[labelKey])}</option>`).join("")}</select></label>`;
}

function showEditor(kind, row = null) {
  const isNew = !row;
  activeEditor = { kind, row, isNew };
  const label = { menu: "Món ăn", category: "Danh mục món", "service-category": "Danh mục dịch vụ", service: "Dịch vụ" }[kind];
  $("#editorTitle").textContent = `${isNew ? "Thêm" : "Sửa"} ${label}`;
  const categories = kind === "menu" ? adminData.categories : adminData.serviceCategories;
  const values = row || {};
  let fields = `<input type="hidden" name="recordId" value="${esc(values.id || "")}"><input type="hidden" name="isNew" value="${isNew}">`;

  if (kind === "menu") {
    fields += `${selectField("category_id", "Danh mục", categories, values.category_id || categories[0]?.id || "")}`;
    if (isNew) fields += textField("newId", "Mã món (để trống để tạo mã mới)", "", { full: true });
    fields += textField("name", "Tên món", values.name || "", { required: true, full: true });
    fields += checkboxField("name_confirmed", "Tên món đã được chủ dự án xác nhận", values.name_confirmed === true);
    fields += checkboxField("is_published", "Hiển thị cho khách", values.is_published !== false);
    fields += textField("price_vnd", "Giá (VNĐ) — để trống nếu chưa có", values.price_vnd ?? "", { type: "number", min: 1, step: 1 });
    fields += textField("unit", "Đơn vị tính", values.unit || "");
    fields += checkboxField("price_confirmed", "Giá và đơn vị đã được xác nhận", values.price_confirmed === true);
    fields += `<label>Tình trạng<select name="availability"><option value="pending" ${values.availability === "pending" || !values.availability ? "selected" : ""}>Chờ cập nhật</option><option value="available" ${values.availability === "available" ? "selected" : ""}>Còn món</option><option value="sold_out" ${values.availability === "sold_out" ? "selected" : ""}>Hết món</option><option value="paused" ${values.availability === "paused" ? "selected" : ""}>Tạm ngưng</option></select></label>`;
    fields += textField("sort_order", "Thứ tự hiển thị", values.sort_order ?? 0, { type: "number", min: 0, step: 1 });
    fields += textField("description", "Mô tả", values.description || "", { multiline: true, full: true });
    fields += textField("ingredients", "Nguyên liệu", values.ingredients || "", { multiline: true, full: true });
    fields += textField("preparation", "Cách chế biến", values.preparation || "", { multiline: true, full: true });
    fields += `<label class="full">Ảnh món (JPEG / PNG / WebP, tối đa 8 MB)<input name="image" type="file" accept="image/jpeg,image/png,image/webp">${values.image_path ? `<img class="admin-image-preview" src="${esc(publicImage(values.image_path))}" alt="Ảnh hiện tại">` : `<small class="admin-secondary">Chưa có ảnh · Chờ cập nhật</small>`}</label>`;
  } else if (kind === "category") {
    if (isNew) fields += textField("newId", "Mã danh mục (để trống để tạo mã mới)", "", { full: true });
    else fields += textField("recordIdDisplay", "Mã danh mục", values.id, { readonly: true, full: true });
    fields += textField("name", "Tên danh mục", values.name || "", { required: true, full: true });
    fields += textField("sort_order", "Thứ tự hiển thị", values.sort_order ?? 0, { type: "number", min: 0, step: 1 });
    fields += checkboxField("is_published", "Hiển thị danh mục và các món thuộc danh mục", values.is_published !== false);
  } else if (kind === "service-category") {
    if (isNew) fields += textField("newId", "Mã danh mục (để trống để tạo mã mới)", "", { full: true });
    else fields += textField("recordIdDisplay", "Mã danh mục", values.id, { readonly: true, full: true });
    fields += textField("name", "Tên danh mục", values.name || "", { required: true });
    fields += textField("tag", "Nhãn ngắn", values.tag || "", { required: true });
    fields += textField("icon", "Biểu tượng", values.icon || "✦");
    fields += textField("sort_order", "Thứ tự hiển thị", values.sort_order ?? 0, { type: "number", min: 0, step: 1 });
    fields += checkboxField("is_published", "Hiển thị danh mục", values.is_published !== false);
  } else {
    fields += `${selectField("category_id", "Danh mục", categories, values.category_id || categories[0]?.id || "")}`;
    if (isNew) fields += textField("newId", "Mã dịch vụ (để trống để tạo mã mới)", "", { full: true });
    fields += textField("name", "Tên dịch vụ", values.name || "", { required: true, full: true });
    fields += textField("icon", "Biểu tượng", values.icon || "✦");
    fields += textField("price_vnd", "Giá (VNĐ) — để trống nếu chưa có", values.price_vnd ?? "", { type: "number", min: 1, step: 1 });
    fields += textField("unit", "Đơn vị tính", values.unit || "");
    fields += checkboxField("price_confirmed", "Giá và đơn vị đã được xác nhận", values.price_confirmed === true);
    fields += `<label>Trạng thái<select name="status"><option value="pending" ${values.status === "pending" || !values.status ? "selected" : ""}>Chờ cập nhật</option><option value="available" ${values.status === "available" ? "selected" : ""}>Đang nhận yêu cầu</option><option value="paused" ${values.status === "paused" ? "selected" : ""}>Tạm ngưng</option></select></label>`;
    fields += textField("sort_order", "Thứ tự hiển thị", values.sort_order ?? 0, { type: "number", min: 0, step: 1 });
    fields += textField("description", "Mô tả", values.description || "", { multiline: true, full: true });
    fields += checkboxField("is_published", "Hiển thị cho khách", values.is_published !== false);
    fields += `<label class="full">Ảnh dịch vụ (JPEG / PNG / WebP, tối đa 8 MB)<input name="image" type="file" accept="image/jpeg,image/png,image/webp">${values.image_path ? `<img class="admin-image-preview" src="${esc(publicImage(values.image_path))}" alt="Ảnh hiện tại">` : `<small class="admin-secondary">Chưa có ảnh</small>`}</label>`;
  }

  editorFields.innerHTML = fields;
  showStatus(editorStatus, "");
  editorModal.hidden = false;
  $("#editorModal input:not([type=hidden]):not([type=checkbox]):not([type=file])")?.focus();
}

function closeEditor() {
  editorModal.hidden = true;
  activeEditor = null;
  $("#editorForm").reset();
}

function slugId(value, fallbackPrefix) {
  const slug = String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return slug || `${fallbackPrefix}-${crypto.randomUUID()}`;
}

function nullablePrice(value) {
  if (String(value).trim() === "") return null;
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number <= 0) throw new Error("Giá phải là số nguyên dương hoặc để trống.");
  return number;
}

async function uploadImage(file, kind, id) {
  if (!file || !file.name) return null;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Chỉ nhận ảnh JPEG, PNG hoặc WebP.");
  if (file.size > 8 * 1024 * 1024) throw new Error("Ảnh vượt quá giới hạn 8 MB.");
  const cleanName = file.name.normalize("NFKD").replace(/[^\w.-]+/g, "-").slice(-90) || "image";
  const objectPath = `${kind}/${id}/${crypto.randomUUID()}-${cleanName}`;
  const { error } = await client.storage.from(config.mediaBucket).upload(objectPath, file, { upsert: false, contentType: file.type });
  if (error) throw error;
  return objectPath;
}

async function saveRecord(kind, form) {
  const values = new FormData(form);
  const isNew = values.get("isNew") === "true";
  const oldRow = activeEditor.row || {};
  const fallbackPrefix = kind === "service" ? "service" : kind.includes("category") ? "category" : "item";
  let id = oldRow.id || String(values.get("newId") || "").trim() || slugId(values.get("name"), fallbackPrefix);
  if (isNew && kind === "menu" && oldRow.id) id = oldRow.id;
  const table = { menu: "menu_items", category: "categories", "service-category": "service_categories", service: "services" }[kind];
  let payload;

  if (kind === "menu" || kind === "service") {
    const price = nullablePrice(values.get("price_vnd"));
    const unit = String(values.get("unit") || "").trim() || null;
    const priceConfirmed = values.get("price_confirmed") === "on";
    if (priceConfirmed && (price === null || !unit)) throw new Error("Muốn xác nhận giá cần nhập đủ giá và đơn vị tính.");
    payload = {
      id,
      category_id: values.get("category_id") || null,
      name: String(values.get("name") || "").trim(),
      description: String(values.get("description") || "").trim() || null,
      icon: String(values.get("icon") || "✦").trim() || "✦",
      price_vnd: price,
      unit,
      price_confirmed: priceConfirmed,
      is_published: values.get("is_published") === "on",
      sort_order: Number(values.get("sort_order") || 0)
    };
    if (kind === "menu") {
      payload.name_confirmed = values.get("name_confirmed") === "on";
      payload.ingredients = String(values.get("ingredients") || "").trim() || null;
      payload.preparation = String(values.get("preparation") || "").trim() || null;
      payload.availability = values.get("availability") || "pending";
    } else {
      payload.status = values.get("status") || "pending";
    }
    const imagePath = await uploadImage(values.get("image"), kind === "menu" ? "menu" : "services", id);
    payload.image_path = imagePath || oldRow.image_path || null;
  } else if (kind === "category") {
    payload = { id, name: String(values.get("name") || "").trim(), sort_order: Number(values.get("sort_order") || 0), is_published: values.get("is_published") === "on" };
  } else {
    payload = { id, name: String(values.get("name") || "").trim(), tag: String(values.get("tag") || "").trim(), icon: String(values.get("icon") || "✦").trim() || "✦", sort_order: Number(values.get("sort_order") || 0), is_published: values.get("is_published") === "on" };
  }
  if (!payload.name) throw new Error("Tên là trường bắt buộc.");
  if (kind === "service-category" && !payload.tag) throw new Error("Nhãn danh mục là trường bắt buộc.");

  let result;
  if (isNew) result = await client.from(table).insert(payload).select("id").single();
  else result = await client.from(table).update(payload).eq("id", id).select("id").single();
  if (result.error) throw result.error;
  await loadData();
  closeEditor();
  showStatus(appStatus, "Đã lưu trên Supabase.", "success");
}

async function setPublished(kind, id, published) {
  const table = { menu: "menu_items", category: "categories", "service-category": "service_categories", service: "services" }[kind];
  const { error } = await client.from(table).update({ is_published: published }).eq("id", id);
  if (error) throw error;
  await loadData();
  showStatus(appStatus, published ? "Đã hiển thị lại nội dung." : "Đã ẩn nội dung; dữ liệu lịch sử được giữ nguyên.", "success");
}

async function updateOrderStatus(button) {
  const card = button.closest("[data-order-card]");
  const id = card?.dataset.orderCard;
  const status = $("[data-order-status]", card)?.value;
  if (!id || !status) return;
  button.disabled = true;
  const { error } = await client.from("orders").update({ status }).eq("id", id);
  button.disabled = false;
  if (error) throw error;
  await loadData();
  showStatus(appStatus, "Đã cập nhật trạng thái yêu cầu.", "success");
}

async function handleClick(event) {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.view) { setView(button.dataset.view); return; }
  if (button.dataset.go) { setView(button.dataset.go); return; }
  if (button.id === "signOutButton") { await client.auth.signOut(); return; }
  if (button.id === "refreshButton") { await loadData(); return; }
  if (button.id === "closeEditor" || button.id === "cancelEditor" || event.target === editorModal) { closeEditor(); return; }
  if (button.dataset.add) { showEditor(button.dataset.add); return; }
  if (button.dataset.edit) {
    const kind = button.dataset.edit;
    const list = { menu: adminData.items, category: adminData.categories, "service-category": adminData.serviceCategories, service: adminData.services }[kind];
    showEditor(kind, list.find(row => row.id === button.dataset.id));
    return;
  }
  if (button.dataset.hide) {
    const kind = button.dataset.hide;
    const list = { menu: adminData.items, category: adminData.categories, "service-category": adminData.serviceCategories, service: adminData.services }[kind];
    const row = list.find(item => item.id === button.dataset.id);
    await setPublished(kind, button.dataset.id, !row?.is_published);
    return;
  }
  if (button.dataset.saveOrder) await updateOrderStatus(button);
}

function bindUI() {
  document.addEventListener("click", event => {
    handleClick(event).catch(error => showStatus(appStatus, error.message || "Thao tác không thành công.", "error"));
  });
  $("#editorModal").addEventListener("click", event => { if (event.target === editorModal) closeEditor(); });
  $("#editorForm").addEventListener("submit", event => {
    event.preventDefault();
    if (!activeEditor) return;
    const submitButton = $("button[type=submit]", event.currentTarget);
    submitButton.disabled = true;
    showStatus(editorStatus, "Đang lưu…");
    saveRecord(activeEditor.kind, event.currentTarget)
      .catch(error => showStatus(editorStatus, error.message || "Không lưu được dữ liệu.", "error"))
      .finally(() => { submitButton.disabled = false; });
  });
  $("#loginForm").addEventListener("submit", async event => {
    event.preventDefault();
    const email = $("#ownerEmail").value.trim().toLowerCase();
    if (email !== config.ownerEmail.toLowerCase()) {
      showStatus(loginStatus, "Chỉ email chủ sở hữu được đăng nhập.", "error");
      return;
    }
    const button = $("button[type=submit]", event.currentTarget);
    button.disabled = true;
    showStatus(loginStatus, "Đang gửi liên kết đăng nhập…");
    const { error } = await client.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: `${location.origin}${location.pathname}` }
    });
    button.disabled = false;
    if (error) showStatus(loginStatus, error.message, "error");
    else showStatus(loginStatus, "Đã gửi liên kết một lần nếu tài khoản đã được tạo và xác nhận. Kiểm tra email của chủ sở hữu.", "success");
  });
  $("#adminNav").addEventListener("click", event => { const button = event.target.closest("[data-view]"); if (button) setView(button.dataset.view); });
  $("#ordersView").addEventListener("change", event => {
    if (event.target.id === "orderFilter") {
      const value = event.target.value;
      document.querySelectorAll("[data-order-card]").forEach(card => { card.hidden = value !== "all" && $(`[data-order-status]`, card)?.value !== value; });
    }
  });
}

async function init() {
  $("#ownerEmail").value = config?.ownerEmail || "";
  bindUI();
  if (!config?.url || !config?.publishableKey || !window.supabase?.createClient) {
    showStatus(loginStatus, "Thiếu Supabase URL, publishable key hoặc thư viện client.", "error");
    return;
  }
  client = window.supabase.createClient(config.url, config.publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  const { data } = client.auth.onAuthStateChange((_event, session) => {
    window.setTimeout(() => { void validateOwner(session); }, 0);
  });
  sessionSubscription = data.subscription;
  const { data: sessionData, error } = await client.auth.getSession();
  if (error) showStatus(loginStatus, error.message, "error");
  else await validateOwner(sessionData.session);
}

window.addEventListener("beforeunload", () => sessionSubscription?.unsubscribe());
init().catch(error => showStatus(loginStatus, error.message || "Không khởi tạo được Admin.", "error"));
