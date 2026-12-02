const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const context = { window: {}, Intl, URLSearchParams };
vm.runInNewContext(fs.readFileSync("food-order.js", "utf8"), context);
const order = context.window.LDM_FOOD_ORDER;
const imageLibraryContext = { window: {} };
vm.runInNewContext(fs.readFileSync("assets/LONG_DAT_MA_FOOD_IMAGES/food-image-library.js", "utf8"), imageLibraryContext);
const menuContext = { window: { LONG_DAT_MA_FOOD_IMAGES: imageLibraryContext.window.LONG_DAT_MA_FOOD_IMAGES } };
vm.runInNewContext(fs.readFileSync("food-menu.js", "utf8"), menuContext);
const menuData = menuContext.window.LDM_FOOD_MENU;
const menu = [
  { id: "rice", name: "Cơm gà", price: 25000, unit: "phần", available: true },
  { id: "soup", name: "Canh rau", price: 18000, unit: "phần", available: true },
  { id: "sold", name: "Món hết", price: 10000, unit: "phần", available: false }
];

test("menu keeps every existing item ID and leaves unverified details pending", () => {
  const existingItems = menuData.items.filter(item => item.isNew !== true);
  assert.deepEqual(JSON.parse(JSON.stringify(existingItems.map(item => item.id))), [
    "ca-kho", "thit-kho", "ca-bong-kho", "canh-chua", "canh-bi", "canh-rau-ngot",
    "rau-luoc", "rau-xao", "dua-chua", "trung-chien", "dau-xao", "tom-rang",
    "combo-2", "combo-4", "combo-chay"
  ]);
  assert.ok(existingItems.every(item => item.nameConfirmed === false && item.description === null && item.ingredients === null && item.preparation === null && item.price === null && item.unit === null && item.available === null));
});

test("empty cart totals zero and formats Vietnamese đồng", () => {
  assert.equal(order.total([], menu), 0);
  assert.match(order.formatMoney(25000), /25\.000/);
  assert.match(order.formatMoney(25000), /₫/);
});

test("adding one and multiple items calculates line and cart totals", () => {
  let cart = order.add([], "rice", menu);
  assert.deepEqual(JSON.parse(JSON.stringify(cart)), [{ id: "rice", quantity: 1 }]);
  cart = order.add(cart, "rice", menu);
  cart = order.add(cart, "soup", menu);
  assert.equal(order.lineTotal(cart[0], menu), 50000);
  assert.equal(order.total(cart, menu), 68000);
});

test("quantity changes cannot go below one and removal updates total", () => {
  let cart = order.add([], "rice", menu);
  cart = order.changeQuantity(cart, "rice", -1);
  assert.equal(cart[0].quantity, 1);
  cart = order.changeQuantity(cart, "rice", 4);
  assert.equal(cart[0].quantity, 5);
  cart = order.remove(cart, "rice");
  assert.deepEqual(JSON.parse(JSON.stringify(cart)), []);
  assert.equal(order.total(cart, menu), 0);
});

test("sold-out or unknown items cannot be added", () => {
  assert.deepEqual(JSON.parse(JSON.stringify(order.add([], "sold", menu))), []);
  assert.deepEqual(JSON.parse(JSON.stringify(order.add([], "missing", menu))), []);
});

test("stored cart is restored safely and drops invalid or sold-out entries", () => {
  const storage = { getItem: () => JSON.stringify([{ id: "rice", quantity: 3 }, { id: "sold", quantity: 2 }, { id: "soup", quantity: 0 }]) };
  assert.deepEqual(JSON.parse(JSON.stringify(order.readCart(storage, menu))), [{ id: "rice", quantity: 3 }]);
  assert.deepEqual(JSON.parse(JSON.stringify(order.readCart({ getItem: () => "bad json" }, menu))), []);
});

test("WhatsApp message preserves Vietnamese, newlines, note and full order details", () => {
  const cart = [{ id: "rice", quantity: 2 }, { id: "soup", quantity: 1 }];
  const message = order.buildMessage({ name: "Nguyễn Ánh", stay: "Phòng 2 & vườn", time: "18:30", note: "Ít cay?\nGọi trước & cảm ơn!" }, cart, menu);
  assert.match(message, /Nguyễn Ánh/);
  assert.match(message, /Phòng 2 & vườn/);
  assert.match(message, /Cơm gà × 2/);
  assert.match(message, /Canh rau × 1/);
  assert.match(message, /Tổng tiền: 68\.000/);
  assert.doesNotMatch(message, /demo|GIÁ DEMO/i);
  assert.match(message, /Ít cay\?\nGọi trước & cảm ơn!/);
  const url = order.whatsappUrl("84903881230", message);
  assert.match(url, /^https:\/\/wa\.me\/84903881230\?text=/);
  assert.equal(new URL(url).searchParams.get("text"), message);
});

test("cart survives storage round-trip and unavailable storage is non-fatal", () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
  const cart = order.add([], "rice", menu);
  assert.equal(order.writeCart(storage, cart), true);
  assert.deepEqual(JSON.parse(JSON.stringify(order.readCart(storage, menu))), [{ id: "rice", quantity: 1 }]);
  assert.equal(order.writeCart({ setItem: () => { throw new Error("blocked"); } }, cart), false);
});

test("separate storage keys keep BBQ and home-food carts isolated", () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
  const homeCart = order.add([], "rice", menu);
  const bbqMenu = [{ id: "shrimp", name: "Tôm nướng", price: null, unit: null, available: null }];
  const bbqCart = order.add([], "shrimp", bbqMenu, 2);
  order.writeCart(storage, homeCart);
  order.writeCart(storage, bbqCart, "ldm-bbq-cart");
  assert.deepEqual(JSON.parse(JSON.stringify(order.readCart(storage, menu))), JSON.parse(JSON.stringify(homeCart)));
  assert.deepEqual(JSON.parse(JSON.stringify(order.readCart(storage, bbqMenu, "ldm-bbq-cart"))), JSON.parse(JSON.stringify(bbqCart)));
});

test("BBQ request message includes party details and does not invent an unconfirmed price", () => {
  const bbqMenu = [{ id: "shrimp", name: "Tôm nướng", price: null, unit: null, available: null }];
  const cart = order.add([], "shrimp", bbqMenu, 3);
  const message = order.buildMessage({
    partyRequest: true, name: "Khách BBQ", stay: "Phòng 2", date: "2026-12-10",
    time: "19:00", people: "8", location: "Sân vườn", note: "Không cay"
  }, cart, bbqMenu);
  assert.match(message, /yêu cầu đặt tiệc BBQ/);
  assert.match(message, /Ngày tổ chức: 2026-12-10/);
  assert.match(message, /Giờ tổ chức: 19:00/);
  assert.match(message, /Số người: 8/);
  assert.match(message, /Địa điểm setup: Sân vườn/);
  assert.match(message, /Giá: Chờ xác nhận/);
  assert.match(message, /Tổng tiền: Chờ xác nhận/);
  assert.match(message, /chưa phải xác nhận đặt tiệc/);
});

test("long notes and special characters are fully preserved in WhatsApp URL", () => {
  const note = "Dặn trước: ít cay & không hành!\n" + "xin cảm ơn ".repeat(900);
  const cart = [{ id: "rice", quantity: 1 }];
  const message = order.buildMessage({ name: "Khách thử", stay: "Phòng A&B", time: "19:00", note }, cart, menu);
  const url = order.whatsappUrl("84903881230", message);
  assert.equal(new URL(url).searchParams.get("text"), message);
  assert.ok(url.length > 7000);
});

test("pending-price items can be requested without inventing price or availability", () => {
  const pendingMenu = [{ id: "ca-kho", name: "Cá kho tộ", nameConfirmed: false, price: null, available: null }];
  const cart = order.add([], "ca-kho", pendingMenu, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(cart)), [{ id: "ca-kho", quantity: 2 }]);
  assert.equal(order.total(cart, pendingMenu), null);
  const message = order.buildMessage({ name: "Khách", stay: "Phòng 1", time: "18:00", note: "" }, cart, pendingMenu);
  assert.match(message, /Giá: Chờ cập nhật/);
  assert.match(message, /Tình trạng: Liên hệ để biết/);
  assert.match(message, /Tổng tiền: Chờ cập nhật/);
  assert.doesNotMatch(message, /89\.000|Còn món|Hết món/);
});

test("confirmed sold-out items remain excluded from add and cart restoration", () => {
  const soldOut = [{ id: "rice", name: "Cơm", price: 25000, available: false }];
  assert.deepEqual(JSON.parse(JSON.stringify(order.add([], "rice", soldOut))), []);
  const storage = { getItem: () => JSON.stringify([{ id: "rice", quantity: 1 }]) };
  assert.deepEqual(JSON.parse(JSON.stringify(order.readCart(storage, soldOut))), []);
});

test("a numeric price without a confirmed unit is not used as a subtotal", () => {
  const menuWithoutUnit = [{ id: "dish", name: "Món", price: 50000, available: true }];
  const cart = order.add([], "dish", menuWithoutUnit);
  assert.equal(order.lineTotal(cart[0], menuWithoutUnit), null);
  assert.equal(order.total(cart, menuWithoutUnit), null);
  const message = order.buildMessage({ name: "Khách", stay: "Phòng", time: "19:00", note: "" }, cart, menuWithoutUnit);
  assert.match(message, /Giá: Chờ cập nhật/);
  assert.match(message, /Tổng tiền: Chờ cập nhật/);
});

test("menu publishes fourteen priced dishes across six categories and preserves the original IDs", () => {
  const originalIds = [
    "ca-kho", "thit-kho", "ca-bong-kho", "canh-chua", "canh-bi", "canh-rau-ngot",
    "rau-luoc", "rau-xao", "dua-chua", "trung-chien", "dau-xao", "tom-rang",
    "combo-2", "combo-4", "combo-chay"
  ];
  const added = menuData.items.filter(item => item.isNew === true);
  assert.equal(menuData.categories.length, 6);
  assert.deepEqual(JSON.parse(JSON.stringify(menuData.items.slice(0, originalIds.length).map(item => item.id))), originalIds);
  assert.equal(added.length, 14);
  assert.ok(added.every(item => item.nameConfirmed === true && item.priceConfirmed === true && item.available === true));
  assert.ok(added.every(item => item.description && item.ingredients && item.preparation && item.price > 0 && item.unit && item.image));
  assert.ok(added.every(item => fs.existsSync(item.image.replace(/^\.\//, ""))));
  assert.equal(added.find(item => item.id === "banh-mi-op-la").image, "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/banh-mi-op-la.jpg");
  assert.equal(added.find(item => item.id === "dau-hu-sot-ca-chua").image, "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/dau-hu-sot-ca.jpg");
  assert.equal(added.find(item => item.id === "nuoc-dua-tuoi").image, "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/nuoc-dua-tuoi.jpg");
  assert.deepEqual(JSON.parse(JSON.stringify(added.map(item => item.price))), [
    100000, 120000, 85000, 55000, 60000, 55000, 40000, 55000, 65000, 55000, 35000, 30000, 30000, 40000
  ]);
});

test("all 29 menu items use unique existing JPGs from the food image library", () => {
  const paths = menuData.items.map(item => item.image);
  assert.equal(paths.length, 29);
  assert.equal(new Set(paths).size, 29);
  assert.ok(paths.every(image => typeof image === "string" && image.startsWith("./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/") && image.endsWith(".jpg")));
  assert.ok(paths.every(image => fs.existsSync(image.replace(/^\.\//, ""))));
});

test("official additions appear before legacy entries without changing either set of IDs", () => {
  const ordered = menuData.orderForDisplay(menuData.items);
  assert.equal(ordered.length, 29);
  assert.ok(ordered.slice(0, 14).every(item => item.isNew === true));
  assert.deepEqual(JSON.parse(JSON.stringify(ordered.slice(14).map(item => item.id))), [
    "ca-kho", "thit-kho", "ca-bong-kho", "canh-chua", "canh-bi", "canh-rau-ngot",
    "rau-luoc", "rau-xao", "dua-chua", "trung-chien", "dau-xao", "tom-rang",
    "combo-2", "combo-4", "combo-chay"
  ]);
});
