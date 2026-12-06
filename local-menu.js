
"use strict";

(() => {
  const legacyIds = new Set([
    "ca-kho", "thit-kho", "ca-bong-kho", "canh-chua", "canh-bi",
    "canh-rau-ngot", "rau-luoc", "rau-xao", "dua-chua",
    "trung-chien", "dau-xao", "tom-rang",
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

  const existingItems = Array.isArray(window.LDM_FOOD_MENU?.items)
    ? window.LDM_FOOD_MENU.items.slice()
    : [];
  const apiModes = {};

  const menu = window.LDM_FOOD_MENU = {
    pendingLabel: "Chờ xác nhận",
    categories,
    localCategories: categories.slice(),
    items: existingItems,
    orderForDisplay(items) {
      return [...items].sort(
        (a, b) => Number(b.isNew === true) - Number(a.isNew === true)
      );
    }
  };

  function isLocalHostname() {
    return ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  }

  function sanitizeImagePath(raw) {
    const text = String(raw || "").trim().replace(/\\/g, "/");
    if (!text || /^(?:javascript|data|vbscript):/i.test(text) || text.includes("..")) {
      return null;
    }
    if (/^https?:\/\//i.test(text)) {
      return text;
    }
    return text.startsWith("./") ? text : `./${text.replace(/^\/+/, "")}`;
  }

  function parseCSV(text) {
    const rows = [];
    let row = [];
    let field = "";
    let quoted = false;

    text = String(text ?? "").replace(/^\uFEFF/, "");

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      const next = text[i + 1];

      if (quoted) {
        if (char === '"' && next === '"') {
          field += '"';
          i++;
        } else if (char === '"') {
          quoted = false;
        } else {
          field += char;
        }
      } else if (char === '"' && field === "") {
        quoted = true;
      } else if (char === ",") {
        row.push(field);
        field = "";
      } else if (char === "\n" || char === "\r") {
        if (char === "\r" && next === "\n") i++;
        row.push(field);
        if (row.some(value => value.trim() !== "")) rows.push(row);
        row = [];
        field = "";
      } else {
        field += char;
      }
    }

    if (quoted) {
      throw new Error("CSV có dấu ngoặc kép chưa đóng.");
    }

    row.push(field);
    if (row.some(value => value.trim() !== "")) rows.push(row);

    if (!rows.length) throw new Error("CSV menu is empty.");

    const headers = rows.shift().map(value => value.trim());
    for (const required of ["id", "name", "category"]) {
      if (!headers.includes(required)) {
        throw new Error(`CSV menu missing required column: ${required}`);
      }
    }

    return rows.map(values => {
      const record = {};
      headers.forEach((header, index) => {
        record[header] = (values[index] || "").trim();
      });
      return record;
    });
  }

  function normalizeRows(rows) {
    return rows
      .filter(row => row.id && row.status !== "hidden")
      .map(row => {
        const price = Number(row.price);
        const unit = row.unit ? row.unit.trim() : "";
        const validPrice = Number.isSafeInteger(price) && price > 0 && Boolean(unit);

        return {
          id: row.id,
          category: row.category,
          name: row.name,
          nameConfirmed: true,
          description: row.description || null,
          ingredients: row.ingredients || null,
          preparation: row.cooking_method || null,
          image: sanitizeImagePath(row.image),
          price: validPrice ? price : null,
          priceConfirmed: validPrice,
          unit: unit || null,
          availabilityStatus: row.status || "pending",
          available: row.status === "available"
            ? true
            : row.status === "sold_out"
              ? false
              : null,
          isPublished: true,
          isNew: !legacyIds.has(row.id)
        };
      });
  }

  function updateMenu(rows, target = menu, revision = null, menuId = "food") {
    const items = normalizeRows(rows);
    target.items.splice(0, target.items.length, ...items);

    window.dispatchEvent(new CustomEvent("ldm:local-menu-updated", {
      detail: { menuId, revision, count: items.length }
    }));

    return { revision, rows, count: items.length };
  }

  async function load(target = menu, menuId = "food") {
    const apiPath = menuId === "bbq" ? "/api/bbq/menu" : "/api/menu";
    const isLocal = isLocalHostname();

    if (isLocal) {
      try {
        const response = await fetch(apiPath, { cache: "no-store" });
        if (response.ok) {
          const data = await response.json();
          if (Array.isArray(data?.rows)) {
            apiModes[menuId] = true;
            return updateMenu(data.rows, target, data.revision, menuId);
          }
        }
      } catch (_) {
        // Fall back to static CSV when local server API is unavailable.
      }
      apiModes[menuId] = false;
    }

    const csvUrl = new URL(menuId === "bbq" ? "./data/bbq-menu.csv" : "./data/menu.csv", document.baseURI);
    const response = await fetch(csvUrl, { cache: "no-store" });

    if (!response.ok) {
      throw new Error(`Menu CSV returned ${response.status}: ${csvUrl}`);
    }

    const csv = await response.text();
    const rows = parseCSV(csv);

    return updateMenu(rows, target, null, menuId);
  }

  function connect(menuId = "food") {
    if (!isLocalHostname() || apiModes[menuId] === false || typeof EventSource === "undefined") {
      return null;
    }

    const eventKey = `__LDM_LOCAL_MENU_EVENTS_${menuId}`;
    if (window[eventKey]) {
      return window[eventKey];
    }

    const events = new EventSource(menuId === "bbq" ? "/api/bbq/events" : "/api/events");

    events.addEventListener("menu-updated", () => {
      load(menuId === "bbq" ? window.LDM_BBQ_MENU : menu, menuId).catch(error =>
        console.error(`Could not refresh ${menuId} menu.`, error.message)
      );
    });

    events.addEventListener("error", () => {
      if (events.readyState === EventSource.CLOSED) {
        events.close();
        delete window[eventKey];
      }
    });

    window[eventKey] = events;
    return events;
  }

  window.LDM_LOCAL_MENU = { load, connect };
})();
