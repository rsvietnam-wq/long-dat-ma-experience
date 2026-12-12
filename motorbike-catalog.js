"use strict";

(() => {
  const columns = [
    "id", "name", "brand", "model", "category", "seats", "description",
    "rate_daily", "rate_2_3_days", "rate_4_7_days", "rate_monthly",
    "deposit", "delivery_fee", "price_status", "rental_enabled", "image", "image_credit",
    "image_license", "image_license_url", "image_source", "note"
  ];

  function parseCsv(text) {
    const matrix = [];
    let row = [], field = "", quoted = false;
    const input = String(text).replace(/^\uFEFF/, "");
    for (let index = 0; index < input.length; index += 1) {
      const character = input[index];
      if (quoted) {
        if (character === '"' && input[index + 1] === '"') { field += '"'; index += 1; }
        else if (character === '"') quoted = false;
        else field += character;
      } else if (character === '"' && field === "") quoted = true;
      else if (character === ",") { row.push(field); field = ""; }
      else if (character === "\n" || character === "\r") {
        if (character === "\r" && input[index + 1] === "\n") index += 1;
        row.push(field);
        if (row.some(value => value !== "")) matrix.push(row);
        row = []; field = "";
      } else field += character;
    }
    if (quoted) throw new Error("CSV thuê xe có dấu ngoặc kép chưa đóng.");
    row.push(field);
    if (row.some(value => value !== "")) matrix.push(row);
    if (!matrix.length) throw new Error("CSV thuê xe không có dữ liệu.");
    const headers = matrix.shift().map(value => value.trim());
    const missing = columns.filter(column => !headers.includes(column));
    if (missing.length) throw new Error(`CSV thuê xe thiếu cột: ${missing.join(", ")}.`);
    return matrix.map(values => Object.fromEntries(columns.map(column => [
      column,
      String(values[headers.indexOf(column)] || "").trim()
    ])));
  }

  const loadStatus = { source: "", apiError: "" };

  async function checkLocalApi() {
    const response = await fetch("/api/health", { cache: "no-store" });
    if (!response.ok) throw new Error(`Local API health returned ${response.status}.`);
    const health = await response.json();
    if (health.capabilities?.motorbikeRentalApi !== true) {
      throw new Error("Local server chưa có Motorbike API mới; hãy khởi động lại server.js.");
    }
    return health;
  }

  async function loadStatic() {
    const csvUrl = new URL("./data/motorbike-rentals.csv", document.baseURI);
    const response = await fetch(csvUrl, { cache: "no-store" });
    if (!response.ok) throw new Error(`Motorbike CSV returned ${response.status}: ${csvUrl}`);
    return parseCsv(await response.text());
  }

  async function load() {
    const localHost = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
    let rows;
    if (localHost) {
      try {
        await checkLocalApi();
        const response = await fetch("/api/motorbikes/menu", { cache: "no-store" });
        if (!response.ok) throw new Error(`Motorbike API returned ${response.status}.`);
        const result = await response.json();
        if (!Array.isArray(result.rows)) throw new Error("Motorbike API response is missing rows.");
        rows = result.rows;
        loadStatus.source = "api";
        loadStatus.apiError = "";
      } catch (apiError) {
        loadStatus.apiError = apiError.message;
        try {
          rows = await loadStatic();
          loadStatus.source = "static-fallback";
        } catch (csvError) {
          throw new Error(`${apiError.message} CSV fallback failed: ${csvError.message}`);
        }
      }
    } else {
      rows = await loadStatic();
      loadStatus.source = "static";
      loadStatus.apiError = "";
    }
    return rows.map(row => Object.fromEntries(columns.map(column => [column, String(row[column] ?? "").trim()])));
  }

  window.LDM_MOTORBIKE_CATALOG = { columns, parseCsv, load, checkLocalApi, getStatus: () => ({ ...loadStatus }) };
})();
