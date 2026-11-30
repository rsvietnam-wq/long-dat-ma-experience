"use strict";

(() => {
  const legacyIds = new Set([
    "ca-kho", "thit-kho", "ca-bong-kho", "canh-chua", "canh-bi", "canh-rau-ngot",
    "rau-luoc", "rau-xao", "dua-chua", "trung-chien", "dau-xao", "tom-rang",
    "combo-2", "combo-4", "combo-chay"
  ]);
  const categories = [
    { id: "mon-viet", name: "Món Việt", image: "./assets/menu/canh.svg" },
    { id: "mon-chay", name: "Món chay", image: "./assets/menu/rau.svg" },
    { id: "mon-sang", name: "Món sáng", image: "./assets/menu/combo.svg" },
    { id: "mon-chinh", name: "Món chính", image: "./assets/menu/kho.svg" },
    { id: "mon-nhe", name: "Món nhẹ", image: "./assets/menu/chien-xao.svg" },
    { id: "do-uong", name: "Đồ uống", image: "./assets/menu/combo.svg" }
  ];
  const menu = window.LDM_FOOD_MENU = {
    pendingLabel: "Chờ xác nhận", categories, localCategories: categories.slice(), items: [],
    orderForDisplay(items) { return [...items].sort((a, b) => Number(b.isNew === true) - Number(a.isNew === true)); }
  };

  async function load() {
    const response = await fetch("/api/menu", { cache: "no-store" });
    if (!response.ok) throw new Error(`Menu server returned ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data.rows)) throw new Error("Menu response is missing rows.");
    const items = data.rows.filter(row => row.status !== "hidden").map(row => {
      const available = row.status === "available" ? true : ["sold_out", "hidden"].includes(row.status) ? false : null;
      return {
        id: row.id,
        category: row.category,
        name: row.name,
        nameConfirmed: true,
        description: row.description || null,
        ingredients: row.ingredients || null,
        preparation: row.cooking_method || null,
        image: row.image ? `/${row.image.replace(/^\.\//, "")}` : null,
        price: row.price ? Number(row.price) : null,
        priceConfirmed: Boolean(row.price),
        unit: row.unit || null,
        availabilityStatus: row.status,
        available,
        isPublished: row.status !== "hidden",
        isNew: !legacyIds.has(row.id)
      };
    });
    menu.items.splice(0, menu.items.length, ...items);
    window.dispatchEvent(new CustomEvent("ldm:local-menu-updated", { detail: { revision: data.revision, count: items.length } }));
    return data;
  }

  function connect() {
    if (window.__LDM_LOCAL_MENU_EVENTS) return window.__LDM_LOCAL_MENU_EVENTS;
    const events = new EventSource("/api/events");
    events.addEventListener("menu-updated", () => load().catch(error => console.error("Could not refresh local menu.", error.message)));
    window.__LDM_LOCAL_MENU_EVENTS = events;
    return events;
  }

  window.LDM_LOCAL_MENU = { load, connect };
})();
