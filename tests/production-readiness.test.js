const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { csvToObjects } = require("../server.js");

const root = path.resolve(__dirname, "..");
const pagesBase = "https://rsvietnam-wq.github.io/long-dat-ma-experience/";
const read = file => fs.readFileSync(path.join(root, file), "utf8");

test("BBQ static CSV and its images resolve under the GitHub Pages project path", async () => {
  const requests = [];
  const events = [];
  const context = {
    window: { dispatchEvent: event => events.push(event) },
    location: { hostname: "rsvietnam-wq.github.io" },
    document: { baseURI: pagesBase },
    URL,
    CustomEvent: class {
      constructor(type, options) { this.type = type; this.detail = options.detail; }
    },
    fetch: async (url, options) => {
      requests.push({ url: String(url), options });
      return { ok: true, status: 200, text: async () => read("data/bbq-menu.csv") };
    }
  };
  vm.runInNewContext(read("local-menu.js"), context);
  const target = { items: [] };
  const result = await context.window.LDM_LOCAL_MENU.load(target, "bbq");

  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, `${pagesBase}data/bbq-menu.csv`);
  assert.equal(requests[0].options.cache, "no-store");
  assert.equal(result.count, 9);
  assert.equal(target.items.length, 9);
  assert.equal(events[0].detail.menuId, "bbq");

  const rows = csvToObjects(read("data/bbq-menu.csv"));
  for (const row of rows) {
    const url = new URL(row.image, pagesBase);
    assert.ok(url.pathname.startsWith("/long-dat-ma-experience/assets/"));
    assert.ok(fs.existsSync(path.join(root, row.image.replace(/^\.\//, ""))), row.image);
  }
});

test("site and manager asset links remain relative to the GitHub Pages subpath", () => {
  for (const file of ["index.html", "bbq-manager.html", "menu-manager.html"]) {
    const html = read(file);
    const assets = [...html.matchAll(/\b(?:href|src)="([^"]+)"/g)].map(match => match[1]);
    for (const asset of assets) {
      if (/^(?:https?:|mailto:|#|data:)/i.test(asset)) continue;
      assert.ok(!asset.startsWith("/"), `${file} contains root-relative link ${asset}`);
      const url = new URL(asset, pagesBase);
      assert.ok(url.pathname.startsWith("/long-dat-ma-experience/"), `${file}: ${asset}`);
      const localPath = decodeURIComponent(url.pathname.slice("/long-dat-ma-experience/".length));
      if (path.extname(localPath)) assert.ok(fs.existsSync(path.join(root, localPath)), `${file}: missing ${asset}`);
    }
  }

  assert.match(read("menu-manager.js"), /<img src="\.\/\$\{esc\(path\.replace/);

  const bbqManager = read("bbq-manager.html");
  assert.match(bbqManager, /Cần local server có API để đọc và ghi/);
  assert.match(bbqManager, /GitHub Pages chỉ phục vụ tĩnh, không thể lưu CSV/);
  assert.match(bbqManager, /apiPrefix: "\/api\/bbq"/);
});

test("service worker versions and precaches BBQ manager dependencies and CSV images", () => {
  const sw = read("sw.js");
  const version = sw.match(/const CACHE = "([^"]+)"/)?.[1];
  const filesBlock = sw.match(/const FILES = \[([\s\S]*?)\n\];/)?.[1];
  assert.equal(version, "ldm-experience-v20");
  assert.ok(filesBlock);
  assert.match(sw, /cache\.addAll\(FILES\.map\(file => new Request\(new URL\(file, self\.registration\.scope\), \{ cache: "reload" \}\)\)\)/);
  const files = new Set([...filesBlock.matchAll(/"([^"]+)"/g)].map(match => match[1]));
  for (const file of [
    "./bbq-menu.js", "./bbq-manager.html", "./menu-manager.js",
    "./menu-manager.css", "./menu-manager-ui.css", "./data/menu.csv", "./data/bbq-menu.csv", "./icon-192.png"
  ]) {
    assert.ok(files.has(file), `missing service worker precache entry ${file}`);
  }
  for (const row of csvToObjects(read("data/bbq-menu.csv"))) {
    assert.ok(files.has(row.image), `missing BBQ image from precache: ${row.image}`);
  }
  const bbqModuleImages = [...read("bbq-menu.js").matchAll(/image: "(\.\/assets\/[^"]+)"/g)].map(match => match[1]);
  for (const image of bbqModuleImages) {
    const url = new URL(image, pagesBase);
    assert.ok(url.pathname.startsWith("/long-dat-ma-experience/assets/"), image);
    assert.ok(fs.existsSync(path.join(root, image.replace(/^\.\//, ""))), image);
  }
  for (const file of files) {
    const url = new URL(file, pagesBase);
    assert.ok(url.pathname.startsWith("/long-dat-ma-experience/"), file);
    assert.ok(fs.existsSync(path.join(root, decodeURIComponent(url.pathname.slice("/long-dat-ma-experience/".length)))), file);
  }
});

test("BBQ WhatsApp continues using the configured business number", () => {
  assert.match(read("config.js"), /whatsappNumber:\s*"84903881230"/);
  assert.match(read("app.js"), /order\.whatsappUrl\(window\.LDM_CONFIG\.whatsappNumber\|\|"84903881230",message\)/);
});
