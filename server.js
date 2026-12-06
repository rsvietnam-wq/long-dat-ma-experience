"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const crypto = require("node:crypto");

const REQUIRED_COLUMNS = ["stt", "id", "name", "category", "description", "ingredients", "cooking_method", "price", "unit", "status", "image", "note"];
const CATEGORIES = new Set(["mon-viet", "mon-chay", "mon-sang", "mon-chinh", "mon-nhe", "do-uong"]);
const BBQ_CATEGORIES = new Set(["hai-san-nuong", "thit-nuong", "mon-an-kem", "rau-salad", "nuoc-uong", "combo-bbq-party", "setup-tiec"]);
const STATUSES = new Set(["available", "sold_out", "hidden", "pending"]);
const MAX_BODY = 2 * 1024 * 1024;

function parseCsv(input) {
  const text = String(input ?? "").replace(/^\uFEFF/, "");
  if (!text) return [];
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field === "") quoted = true;
    else if (char === ",") { row.push(field); field = ""; }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field); field = "";
      if (row.some(value => value !== "") || rows.length) rows.push(row);
      row = [];
    } else field += char;
  }
  if (quoted) throw new Error("CSV có dấu ngoặc kép chưa đóng.");
  row.push(field);
  if (row.some(value => value !== "") || !rows.length) rows.push(row);
  return rows;
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function serializeCsv(rows, columns = REQUIRED_COLUMNS) {
  const lines = [columns.map(csvCell).join(",")];
  for (const row of rows) lines.push(columns.map(column => csvCell(row[column])).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

function csvToObjects(text) {
  const matrix = parseCsv(text);
  if (!matrix.length) throw new Error("CSV không có hàng tiêu đề.");
  const headers = matrix[0].map(header => header.trim());
  const missing = REQUIRED_COLUMNS.filter(column => !headers.includes(column));
  if (missing.length) throw new Error(`Thiếu cột bắt buộc: ${missing.join(", ")}`);
  return matrix.slice(1).filter(row => row.some(value => value !== "")).map(values => Object.fromEntries(REQUIRED_COLUMNS.map(column => {
    const index = headers.indexOf(column);
    return [column, values[index] ?? ""];
  })));
}

function validateRows(input, root, categories = CATEGORIES) {
  const errors = [];
  if (!Array.isArray(input) || input.length < 1) return { rows: [], errors: ["Thực đơn phải có ít nhất một món."] };
  if (input.length > 500) return { rows: [], errors: ["Tối đa 500 món trong một lần lưu."] };
  const ids = new Set(), orders = new Set();
  const rows = input.map((item, index) => {
    const row = Object.fromEntries(REQUIRED_COLUMNS.map(key => [key, item?.[key] == null ? "" : String(item[key])]));
    const n = index + 1;
    row.id = row.id.trim(); row.name = row.name.trim(); row.category = row.category.trim(); row.status = row.status.trim(); row.image = row.image.trim().replace(/\\/g, "/");
    if (!row.id) errors.push(`Dòng ${n}: thiếu ID.`);
    else if (ids.has(row.id)) errors.push(`Dòng ${n}: ID bị trùng (${row.id}).`);
    ids.add(row.id);
    if (!row.name) errors.push(`Dòng ${n}: thiếu tên món.`);
    if (!categories.has(row.category)) errors.push(`Dòng ${n}: danh mục không hợp lệ.`);
    if (row.status && !STATUSES.has(row.status)) errors.push(`Dòng ${n}: trạng thái không hợp lệ.`);
    if (!row.status) row.status = "pending";
    if (row.price.trim()) {
      if (!/^\d+$/.test(row.price.trim()) || !Number.isSafeInteger(Number(row.price)) || Number(row.price) <= 0) errors.push(`Dòng ${n}: giá phải là số nguyên dương hoặc để trống.`);
      else row.price = String(Number(row.price));
    } else row.price = "";
    if (row.stt.trim()) {
      if (!/^\d+$/.test(row.stt.trim()) || Number(row.stt) < 1) errors.push(`Dòng ${n}: STT phải là số nguyên dương.`);
      else if (orders.has(Number(row.stt))) errors.push(`Dòng ${n}: STT bị trùng.`);
      else { orders.add(Number(row.stt)); row.stt = String(Number(row.stt)); }
    } else row.stt = String(n);
    if (row.image && (!row.image.startsWith("./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/") || !/^[.\/a-zA-Z0-9_-]+\.jpg$/.test(row.image) || row.image.includes(".."))) errors.push(`Dòng ${n}: đường dẫn ảnh phải là JPG cục bộ trong thư mục ảnh menu.`);
    for (const key of ["description", "ingredients", "cooking_method", "unit", "note"]) {
      if (row[key].length > 5000) errors.push(`Dòng ${n}: ${key} vượt quá 5.000 ký tự.`);
    }
    return row;
  });
  if (!errors.length && root) {
    for (const row of rows) {
      if (row.image && !fs.existsSync(path.resolve(root, row.image.slice(2)))) errors.push(`Không tìm thấy ảnh của ${row.name}: ${row.image}`);
    }
  }
  return { rows, errors };
}

function formatStamp(date = new Date()) {
  const pad = value => String(value).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}-${String(date.getMilliseconds()).padStart(3, "0")}`;
}

function createServer({ root = __dirname } = {}) {
  const projectRoot = path.resolve(root);
  const dataDir = path.join(projectRoot, "data");
  const backupDir = path.join(dataDir, "backups");
  const bbqBackupDir = path.join(dataDir, "bbq-backups");
  const listeners = { food: new Set(), bbq: new Set() };
  const writeQueues = { food: Promise.resolve(), bbq: Promise.resolve() };
  fs.mkdirSync(backupDir, { recursive: true });
  fs.mkdirSync(bbqBackupDir, { recursive: true });

  function withWriteLock(menuId, task) {
    const key = menuId === "bbq" ? "bbq" : "food";
    const run = writeQueues[key].then(task, task);
    writeQueues[key] = run.catch(() => {});
    return run;
  }

  function menuFiles(menuId) {
    const bbq = menuId === "bbq";
    return {
      csvPath: path.join(dataDir, bbq ? "bbq-menu.csv" : "menu.csv"),
      backupDir: bbq ? bbqBackupDir : backupDir,
      categories: bbq ? BBQ_CATEGORIES : CATEGORIES,
      prefix: bbq ? "bbq-menu" : "menu"
    };
  }

  async function readMenu(menuId = "food") {
    const files = menuFiles(menuId);
    const text = await fs.promises.readFile(files.csvPath, "utf8");
    const checked = validateRows(csvToObjects(text), projectRoot, files.categories);
    if (checked.errors.length) throw new Error(checked.errors.join(" "));
    return { rows: checked.rows, revision: crypto.createHash("sha256").update(text, "utf8").digest("hex") };
  }

  async function backupCurrent(menuId = "food") {
    const files = menuFiles(menuId);
    const contents = await fs.promises.readFile(files.csvPath);
    const stamp = formatStamp();
    for (let attempt = 0; attempt < 25; attempt += 1) {
      const suffix = attempt === 0 ? "" : `-${attempt}`;
      const name = `${files.prefix}-${stamp}${suffix}.csv`;
      const target = path.join(files.backupDir, name);
      try {
        await fs.promises.writeFile(target, contents, { flag: "wx" });
        return name;
      } catch (error) {
        if (error.code !== "EEXIST" || attempt === 24) throw error;
      }
    }
  }

  async function writeCsv(contents, menuId = "food") {
    const files = menuFiles(menuId);
    const temp = path.join(dataDir, `.${files.prefix}-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.tmp`);
    try {
      await fs.promises.writeFile(temp, contents, { encoding: "utf8", flag: "wx" });
      for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
          await fs.promises.rename(temp, files.csvPath);
          return;
        } catch (error) {
          const transient = ["EPERM", "EACCES", "EBUSY"].includes(error.code);
          if (!transient || attempt === 4) throw error;
          await new Promise(resolve => setTimeout(resolve, 35 * (attempt + 1)));
        }
      }
    } catch (error) {
      await fs.promises.rm(temp, { force: true });
      throw error;
    }
  }

  function broadcast(revision, menuId = "food") {
    const payload = `event: menu-updated\ndata: ${JSON.stringify({ revision })}\n\n`;
    for (const response of [...listeners[menuId]]) {
      try {
        if (response.destroyed || response.writableEnded) {
          listeners[menuId].delete(response);
          continue;
        }
        response.write(payload);
      } catch {
        listeners[menuId].delete(response);
      }
    }
  }

  function sendJson(response, status, value) {
    const body = JSON.stringify(value);
    response.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "content-length": Buffer.byteLength(body) });
    response.end(body);
  }

  async function readBody(request) {
    const chunks = []; let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > MAX_BODY) throw Object.assign(new Error("Yêu cầu vượt quá 2 MB."), { status: 413 });
      chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString("utf8");
  }

  async function handleApi(request, response, url) {
    const remote = request.socket.remoteAddress || "";
    if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(remote)) return sendJson(response, 403, { error: "Chỉ cho phép kết nối local." });
    const menuId = url.pathname.startsWith("/api/bbq/") ? "bbq" : "food";
    const apiPath = menuId === "bbq" ? url.pathname.replace("/api/bbq", "/api") : url.pathname;
    const files = menuFiles(menuId);
    if (request.method === "GET" && apiPath === "/api/health") return sendJson(response, 200, { ok: true, localOnly: true });
    if (request.method === "GET" && apiPath === "/api/menu") {
      const menu = await readMenu(menuId);
      return sendJson(response, 200, menu);
    }
    if (request.method === "GET" && apiPath === "/api/backups") {
      const prefix = menuId === "bbq" ? "bbq-menu" : "menu";
      const names = (await fs.promises.readdir(files.backupDir)).filter(name =>
        name.startsWith(`${prefix}-`) && /^[-\d]+\.csv$/.test(name.slice(prefix.length + 1))
      ).sort().reverse();
      return sendJson(response, 200, { backups: names });
    }
    if (request.method === "GET" && apiPath === "/api/events") {
      response.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", connection: "keep-alive" });
      response.write(": connected\n\n"); listeners[menuId].add(response);
      request.on("close", () => listeners[menuId].delete(response));
      return;
    }
    if (request.method === "GET" && apiPath === "/api/menu.csv") {
      const contents = await fs.promises.readFile(files.csvPath);
      const filename = menuId === "bbq" ? "bbq-menu.csv" : "menu.csv";
      response.writeHead(200, { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename=${filename}`, "cache-control": "no-store", "content-length": contents.length });
      response.end(contents); return;
    }
    if (request.method !== "POST") return sendJson(response, 404, { error: "Không tìm thấy API." });
    const origin = request.headers.origin;
    if (origin && ![`http://127.0.0.1:${request.headers.host?.split(":").pop()}`, `http://localhost:${request.headers.host?.split(":").pop()}`].includes(origin)) return sendJson(response, 403, { error: "Origin không được phép." });
    const bodyText = await readBody(request);
    let payload;
    try { payload = JSON.parse(bodyText || "{}"); }
    catch { return sendJson(response, 400, { error: "JSON không hợp lệ." }); }

    if (apiPath === "/api/save" || apiPath === "/api/import") {
      let rows;
      if (apiPath === "/api/save") rows = payload.rows;
      else {
        if (typeof payload.csv !== "string") return sendJson(response, 400, { error: "Thiếu nội dung CSV." });
        try { rows = csvToObjects(payload.csv); }
        catch (error) { return sendJson(response, 400, { errors: [error.message] }); }
      }
      const checked = validateRows(rows, projectRoot, files.categories);
      if (checked.errors.length) return sendJson(response, 400, { errors: checked.errors });
      const output = serializeCsv(checked.rows);
      return withWriteLock(menuId, async () => {
        const backup = await backupCurrent(menuId);
        await writeCsv(output, menuId);
        const revision = crypto.createHash("sha256").update(output, "utf8").digest("hex");
        broadcast(revision, menuId);
        return sendJson(response, 200, { ok: true, backup, revision, count: checked.rows.length });
      });
    }

    if (apiPath === "/api/backup") {
      return withWriteLock(menuId, async () => {
        const backup = await backupCurrent(menuId);
        return sendJson(response, 200, { ok: true, backup });
      });
    }

    if (apiPath === "/api/restore") {
      const name = String(payload.backup || "");
      if (!name.startsWith(`${files.prefix}-`) || !/^[-\d]+\.csv$/.test(name.slice(files.prefix.length + 1)) || path.basename(name) !== name) return sendJson(response, 400, { error: "Tên bản sao lưu không hợp lệ." });
      const source = path.join(files.backupDir, name);
      let contents;
      try { contents = await fs.promises.readFile(source, "utf8"); }
      catch { return sendJson(response, 404, { error: "Không tìm thấy bản sao lưu." }); }
      let rows;
      try { rows = csvToObjects(contents); }
      catch (error) { return sendJson(response, 400, { errors: [error.message] }); }
      const checked = validateRows(rows, projectRoot, files.categories);
      if (checked.errors.length) return sendJson(response, 400, { errors: checked.errors });
      return withWriteLock(menuId, async () => {
        const currentBackup = await backupCurrent(menuId);
        const output = serializeCsv(checked.rows);
        await writeCsv(output, menuId);
        const revision = crypto.createHash("sha256").update(output, "utf8").digest("hex");
        broadcast(revision, menuId);
        return sendJson(response, 200, { ok: true, backup: currentBackup, revision, count: checked.rows.length });
      });
    }
    return sendJson(response, 404, { error: "Không tìm thấy API." });
  }

  const mime = {
    ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8",
    ".csv": "text/csv; charset=utf-8", ".json": "application/json; charset=utf-8", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
    ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json"
  };

  const server = http.createServer(async (request, response) => {
    response.setHeader("x-content-type-options", "nosniff");
    response.setHeader("referrer-policy", "same-origin");
    try {
      const url = new URL(request.url, "http://127.0.0.1");
      if (url.pathname.startsWith("/api/")) return await handleApi(request, response, url);
      if (request.method !== "GET" && request.method !== "HEAD") return sendJson(response, 405, { error: "Chỉ GET và API POST được hỗ trợ." });
      let pathname;
      try { pathname = decodeURIComponent(url.pathname); }
      catch { response.writeHead(400).end("Bad path"); return; }
      if (pathname === "/") pathname = "/index.html";
      const lowerPath = pathname.toLowerCase();
      if (
        ["/server.js", "/start.bat", "/verify-ui.js", "/.htaccess", "/.gitignore"].includes(lowerPath)
        || lowerPath.startsWith("/.git/")
        || lowerPath.startsWith("/data/backups/")
        || lowerPath.startsWith("/data/bbq-backups/")
        || lowerPath.startsWith("/tests/")
        || lowerPath.startsWith("/supabase/")
        || lowerPath.startsWith("/scripts/")
        || /\.bak/i.test(lowerPath)
      ) { response.writeHead(404).end("Not found"); return; }
      const target = path.resolve(projectRoot, `.${pathname}`);
      if (!target.startsWith(`${projectRoot}${path.sep}`)) { response.writeHead(403).end("Forbidden"); return; }
      let stat;
      try { stat = await fs.promises.stat(target); }
      catch { response.writeHead(404).end("Not found"); return; }
      if (!stat.isFile()) { response.writeHead(404).end("Not found"); return; }
      response.writeHead(200, { "content-type": mime[path.extname(target).toLowerCase()] || "application/octet-stream", "cache-control": "no-store", "content-length": stat.size });
      if (request.method === "HEAD") response.end();
      else fs.createReadStream(target).pipe(response);
    } catch (error) {
      if (!response.headersSent) sendJson(response, error.status || 500, { error: error.status ? error.message : "Lỗi máy chủ local.", detail: process.env.NODE_ENV === "development" ? error.message : undefined });
      else response.destroy();
    }
  });
  return server;
}

if (require.main === module) {
  const host = "127.0.0.1";
  const port = Number(process.env.PORT || 8765);
  const server = createServer({ root: __dirname });
  server.on("error", error => {
    if (error.code === "EADDRINUSE") console.error(`Cổng ${port} đang được dùng. Dừng server LONG ĐẠT MA cũ trước khi chạy Node server.`);
    else console.error(error.message);
    process.exitCode = 1;
  });
  server.listen(port, host, () => console.log(`LONG ĐẠT MA local server: http://${host}:${port}/`));
}

module.exports = { REQUIRED_COLUMNS, parseCsv, csvToObjects, serializeCsv, validateRows, createServer };
