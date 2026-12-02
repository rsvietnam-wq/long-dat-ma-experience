const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createServer, parseCsv, csvToObjects, serializeCsv, validateRows, REQUIRED_COLUMNS } = require("../server.js");

const scratch = process.env.TMPDIR || os.tmpdir();
const columns = [...REQUIRED_COLUMNS];
const sample = overrides => ({
  stt: "1", id: "sample-dish", name: "Món thử", category: "mon-viet",
  description: "", ingredients: "", cooking_method: "", price: "", unit: "",
  status: "pending", image: "", note: "", ...overrides
});
const bbqSample = overrides => ({
  stt: "1", id: "sample-bbq", name: "Món BBQ thử", category: "hai-san-nuong",
  description: "", ingredients: "", cooking_method: "", price: "", unit: "",
  status: "pending", image: "", note: "", ...overrides
});

async function withServer(run) {
  const root = fs.mkdtempSync(path.join(scratch, "ldm-menu-test-"));
  fs.mkdirSync(path.join(root, "data", "backups"), { recursive: true });
  fs.mkdirSync(path.join(root, "data", "bbq-backups"), { recursive: true });
  fs.writeFileSync(path.join(root, "data", "menu.csv"), serializeCsv([sample()], columns), "utf8");
  fs.writeFileSync(path.join(root, "data", "bbq-menu.csv"), serializeCsv([bbqSample()], columns), "utf8");
  const server = createServer({ root });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await run({ root, base }); }
  finally {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test("project CSV preserves all existing menu IDs and confirmed values", () => {
  const csv = fs.readFileSync(path.join(__dirname, "..", "data", "menu.csv"), "utf8");
  assert.ok(csv.startsWith("\uFEFF"));
  const rows = csvToObjects(csv);
  assert.equal(rows.length, 29);
  assert.deepEqual(rows.slice(14).map(row => row.id), [
    "ca-kho", "thit-kho", "ca-bong-kho", "canh-chua", "canh-bi", "canh-rau-ngot",
    "rau-luoc", "rau-xao", "dua-chua", "trung-chien", "dau-xao", "tom-rang", "combo-2", "combo-4", "combo-chay"
  ]);
  assert.equal(rows.filter(row => row.price).length, 14);
  assert.ok(rows.slice(14).every(row => row.price === "" && row.description === "" && row.ingredients === "" && row.cooking_method === ""));
  assert.equal(new Set(rows.map(row => row.image)).size, 29);
  assert.equal(validateRows(rows, path.join(__dirname, "..")).errors.length, 0);
});

test("BBQ CSV keeps all seven categories and validates current manager data", () => {
  const csv = fs.readFileSync(path.join(__dirname, "..", "data", "bbq-menu.csv"), "utf8");
  const rows = csvToObjects(csv);
  const categories = new Set(["hai-san-nuong", "thit-nuong", "mon-an-kem", "rau-salad", "nuoc-uong", "combo-bbq-party", "setup-tiec"]);
  assert.equal(rows.length, 9);
  assert.deepEqual(new Set(rows.map(row => row.category)), categories);
  assert.equal(validateRows(rows, path.join(__dirname, ".."), categories).errors.length, 0);
});

test("CSV codec handles BOM, escaped quotes, commas, and multiline fields", () => {
  const source = serializeCsv([sample({ description: "chua,\"ngon\"\nvà mới" })], columns);
  assert.ok(source.startsWith("\uFEFF"));
  assert.deepEqual(parseCsv(source), [columns, ["1", "sample-dish", "Món thử", "mon-viet", "chua,\"ngon\"\nvà mới", "", "", "", "", "pending", "", ""]]);
});

test("GET menu reads the CSV file as the single source of truth", async () => {
  await withServer(async ({ base }) => {
    const response = await fetch(`${base}/api/menu`);
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.deepEqual(result.rows.map(row => row.id), ["sample-dish"]);
  });
});

test("BBQ API persists its own CSV and backup without changing the home menu", async () => {
  await withServer(async ({ root, base }) => {
    const homeBefore = fs.readFileSync(path.join(root, "data", "menu.csv"));
    const bbqResponse = await fetch(`${base}/api/bbq/menu`);
    assert.equal(bbqResponse.status, 200);
    assert.deepEqual((await bbqResponse.json()).rows.map(row => row.id), ["sample-bbq"]);

    const updated = bbqSample({ name: "Tôm nướng BBQ", price: "120000", unit: "phần", status: "available" });
    const saveResponse = await fetch(`${base}/api/bbq/save`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ rows: [updated] })
    });
    assert.equal(saveResponse.status, 200);
    const saved = await saveResponse.json();
    assert.match(saved.backup, /^bbq-menu-.*\.csv$/);
    assert.match(fs.readFileSync(path.join(root, "data", "bbq-menu.csv"), "utf8"), /Tôm nướng BBQ/);
    assert.deepEqual(fs.readFileSync(path.join(root, "data", "menu.csv")), homeBefore);
    assert.deepEqual((await (await fetch(`${base}/api/backups`)).json()).backups, []);
    assert.deepEqual((await (await fetch(`${base}/api/bbq/backups`)).json()).backups, [saved.backup]);
  });
});

test("save validates IDs, creates a backup, and persists CSV with UTF-8 BOM", async () => {
  await withServer(async ({ root, base }) => {
    const row = sample({ name: "Món đã lưu", price: "45000", unit: "phần", status: "available" });
    const response = await fetch(`${base}/api/save`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ rows: [row] }) });
    assert.equal(response.status, 200);
    const saved = await response.json();
    assert.match(saved.backup, /^menu-.*\.csv$/);
    const csvPath = path.join(root, "data", "menu.csv");
    assert.ok(fs.readFileSync(csvPath, "utf8").startsWith("\uFEFF"));
    assert.match(fs.readFileSync(csvPath, "utf8"), /Món đã lưu/);
    assert.match(fs.readFileSync(path.join(root, "data", "backups", saved.backup), "utf8"), /Món thử/);
  });
});

test("duplicate IDs are rejected without changing the saved CSV", async () => {
  await withServer(async ({ root, base }) => {
    const before = fs.readFileSync(path.join(root, "data", "menu.csv"));
    const response = await fetch(`${base}/api/save`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ rows: [sample(), sample({ stt: "2", name: "Trùng ID" })] }) });
    assert.equal(response.status, 400);
    assert.match((await response.json()).errors.join(" "), /trùng/i);
    assert.deepEqual(fs.readFileSync(path.join(root, "data", "menu.csv")), before);
  });
});

test("restore writes a selected backup after first backing up the current menu", async () => {
  await withServer(async ({ root, base }) => {
    const backupResponse = await fetch(`${base}/api/backup`, { method: "POST" });
    const { backup } = await backupResponse.json();
    await fetch(`${base}/api/save`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ rows: [sample({ name: "Món mới" })] }) });
    const restoreResponse = await fetch(`${base}/api/restore`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ backup }) });
    assert.equal(restoreResponse.status, 200);
    const result = await (await fetch(`${base}/api/menu`)).json();
    assert.equal(result.rows[0].name, "Món thử");
    assert.ok(fs.readdirSync(path.join(root, "data", "backups")).length >= 2);
  });
});
