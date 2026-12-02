const CACHE = "ldm-experience-v19";
const FILES = [
  "./", "./index.html", "./styles.css", "./food-order.css", "./food-detail.css", "./app.js",
  "./config.js", "./local-menu.js", "./food-order.js", "./food-menu.js", "./bbq-menu.js",
  "./bbq-manager.html", "./menu-manager.html", "./menu-manager.js", "./menu-manager.css", "./menu-manager-ui.css",
  "./data/bbq-menu.csv", "./manifest.webmanifest",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-image-library.js",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/banh-mi-op-la.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/dau-hu-sot-ca.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/nuoc-dua-tuoi.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/ca-kho-to.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/thit-kho-trung.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/ca-bong-kho-tieu.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/canh-chua-rau-vuon.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/canh-bi-xanh.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/canh-rau-ngot.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/rau-vuon-luoc.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/rau-theo-mua-xao-toi.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/dua-leo-ca-chua-vuon.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/trung-chien-hanh.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/dau-hu-xao-sa.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/tom-rang.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/combo-com-nha-2-nguoi.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/combo-com-nha-4-nguoi.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/combo-rau-vuon.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/ca-bien-kho-thom.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/ca-hap-gung-hanh.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/ga-kho-sa.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/dau-hu-kho-nam.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/rau-cu-xao-nam.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/chao-ca.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/bun-ca-kieu-nha.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/goi-cuon-tom-thit.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/bap-xao-hanh.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/nuoc-chanh-sa.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/nuoc-tac-mat-ong.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/tom-nuong.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/muc-nuong.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/ca-nuong.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/bun-cha.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/com-chien-hai-san.jpg",
  "./assets/LONG_DAT_MA_FOOD_IMAGES/food-images/goi-rau-vuon.jpg",
  "./assets/icon-192.png", "./assets/icon-512.png",
  "./assets/menu/kho.svg", "./assets/menu/canh.svg", "./assets/menu/rau.svg",
  "./assets/menu/chien-xao.svg", "./assets/menu/combo.svg"
];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll(FILES.map(file => new Request(new URL(file, self.registration.scope), { cache: "reload" })))
  ).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("ldm-experience-") && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const requestUrl = new URL(event.request.url);
  if (event.request.method !== "GET" || requestUrl.origin !== self.location.origin) return;
  if (requestUrl.pathname.startsWith("/api/")) return;
  if (/\/(admin(?:\.html)?|public-data\.js|supabase-config\.js|admin\.js)$/.test(requestUrl.pathname)) return;
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).catch(() => {
    if (event.request.mode === "navigate") return caches.match("./index.html");
    return Response.error();
  })));
});
