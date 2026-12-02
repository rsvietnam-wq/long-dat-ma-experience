const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const migrationPath = path.join(root, "supabase", "migrations", "20261129000100_initial_schema.sql");
const migrationExists = fs.existsSync(migrationPath);
const migration = migrationExists ? fs.readFileSync(migrationPath, "utf8") : "";
const expectedFoodIds = [
  "ca-kho", "thit-kho", "ca-bong-kho", "canh-chua", "canh-bi", "canh-rau-ngot",
  "rau-luoc", "rau-xao", "dua-chua", "trung-chien", "dau-xao", "tom-rang",
  "combo-2", "combo-4", "combo-chay"
];

test("Supabase migration exists and preserves all existing food IDs as pending", () => {
  assert.ok(migrationExists, "initial Supabase migration must exist");
  for (const id of expectedFoodIds) assert.ok(migration.includes(`'${id}'`), `missing existing ID ${id}`);
  assert.match(migration, /name_confirmed\s*,\s*description\s*,\s*ingredients\s*,\s*preparation\s*,\s*image_path\s*,\s*price_vnd/s);
  assert.match(migration, /null\s*,\s*null\s*,\s*false\s*,\s*'pending'\s*,\s*true/);
  assert.match(migration, /rsvietnam@gmail\.com/i);
});

test("migration contains required catalog, order, service, owner and audit tables", () => {
  assert.ok(migrationExists, "initial Supabase migration must exist");
  for (const table of ["admin_users", "categories", "menu_items", "orders", "order_items", "services", "service_categories", "audit_log"]) {
    assert.match(migration, new RegExp(`create table if not exists public\\.${table}\\b`, "i"), `missing ${table}`);
  }
});

test("orders are private and guest submission stores server-side price snapshots", () => {
  assert.ok(migrationExists, "initial Supabase migration must exist");
  assert.match(migration, /alter table public\.orders enable row level security/i);
  assert.match(migration, /create policy [\s\S]*?on public\.orders[\s\S]*?public\.is_admin\(\)/i);
  assert.match(migration, /create or replace function public\.submit_food_order[\s\S]*?security definer/i);
  assert.match(migration, /unit_price_vnd/i);
  assert.match(migration, /line_total_vnd/i);
  assert.match(migration, /revoke all on function public\.submit_food_order/i);
  assert.match(migration, /grant execute on function public\.submit_food_order[\s\S]*?to anon/i);
  assert.doesNotMatch(migration, /p_price_vnd|p_unit_price/i);
});

test("service requests are saved as orders with server-side service snapshots", () => {
  assert.ok(migrationExists, "initial Supabase migration must exist");
  assert.match(migration, /order_type text[^\n]*'food'[^\n]*'service'/i);
  assert.match(migration, /service_name_snapshot text/i);
  assert.match(migration, /create or replace function public\.submit_service_request[\s\S]*?security definer/i);
  assert.match(migration, /grant execute on function public\.submit_service_request[\s\S]*?to anon/i);
  assert.doesNotMatch(migration, /p_service_price|p_price_vnd/i);
});

test("migration grants owner-only catalog writes and does not contain destructive statements", () => {
  assert.ok(migrationExists, "initial Supabase migration must exist");
  assert.match(migration, /create or replace function public\.is_admin/i);
  assert.match(migration, /alter table public\.menu_items enable row level security/i);
  assert.match(migration, /menu_items_public_read[\s\S]*?exists\s*\([\s\S]*?public\.categories[\s\S]*?is_published/i);
  assert.match(migration, /to authenticated[\s\S]*?using\s*\(public\.is_admin\(\)\)[\s\S]*?with check\s*\(public\.is_admin\(\)\)/i);
  assert.match(migration, /storage\.buckets[\s\S]*?on conflict \(id\) do nothing/i);
  const sqlWithoutComments = migration.replace(/--[^\n]*/g, "");
  assert.doesNotMatch(sqlWithoutComments, /\b(drop table|drop policy|truncate|delete from public\.)\b/i);
});

test("admin page uses owner allowlist and requests OTP without allowing account creation", () => {
  const adminPath = path.join(root, "admin.js");
  const htmlPath = path.join(root, "admin.html");
  const configPath = path.join(root, "supabase-config.js");
  assert.ok(fs.existsSync(adminPath), "admin.js must exist");
  assert.ok(fs.existsSync(htmlPath), "admin.html must exist");
  const adminJs = fs.readFileSync(adminPath, "utf8");
  const adminHtml = fs.readFileSync(htmlPath, "utf8");
  const config = fs.readFileSync(configPath, "utf8");
  assert.match(config, /rsvietnam@gmail\.com/i);
  assert.match(adminJs, /signInWithOtp/);
  assert.match(adminJs, /shouldCreateUser\s*:\s*false/);
  assert.match(adminJs, /is_admin/);
  assert.match(adminJs, /if\s*\(!file\s*\|\|\s*!file\.name\)/);
  assert.doesNotMatch(adminHtml, /type=["']password["']/i);
  assert.match(adminHtml, /name=["']viewport["']/i);
});

test("local FOOD MENU uses CSV as its only catalog source and does not call Supabase", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const localMenu = fs.readFileSync(path.join(root, "local-menu.js"), "utf8");
  const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  assert.match(html, /local-menu\.js/);
  assert.doesNotMatch(html, /supabase-config\.js|public-data\.js|supabase-js/);
  assert.match(localMenu, /menuId === "bbq" \? "\/api\/bbq\/menu" : "\/api\/menu"/);
  assert.match(localMenu, /data\/bbq-menu\.csv/);
  assert.match(localMenu, /ldm:local-menu-updated/);
  assert.match(app, /LDM_LOCAL_MENU\.load\(foodData,"food"\)/);
  assert.match(app, /LDM_LOCAL_MENU\.load\(bbqData,"bbq"\)/);
  assert.match(app, /ldm-bbq-cart/);
  assert.match(fs.readFileSync(path.join(root, "bbq-manager.html"), "utf8"), /\/api\/bbq/);
  assert.doesNotMatch(app, /LDM_PUBLIC_API|submitFoodOrder|submitServiceRequest|ldm:supabase-data-updated/);
  assert.match(sw, /self\.skipWaiting\(\)/);
  assert.match(sw, /\/api\//);
});

test("BBQ menu includes the requested host-led content and anchored menu actions", () => {
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  assert.ok(app.includes("BBQ &amp; SEAFOOD NIGHT"));
  assert.ok(app.includes("Your Night. Your Party. Your Way."));
  assert.ok(app.includes("Một buổi tối của riêng bạn giữa khu vườn Hồ Tràm."));
  assert.ok(app.includes("DESIGN YOUR PARTY"));
  assert.ok(app.includes("EXPLORE THE MENU"));
  assert.ok(app.includes("TỐI NAY, MÌNH CÙNG MỞ TIỆC NHÉ!"));
  assert.ok(app.includes("Fresh Seafood"));
  assert.ok(app.includes("Full Party Service — Chuẩn bị và phục vụ trọn gói"));
  assert.ok(app.includes("“Bạn mang theo những người mình yêu quý. Phần còn lại, cứ để tôi chuẩn bị.”"));
  assert.ok(app.includes("LET'S PLAN MY PARTY"));
});
