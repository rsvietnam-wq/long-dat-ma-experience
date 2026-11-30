const client = window.supabase?.createClient
  ? window.supabase.createClient(window.LDM_SUPABASE_CONFIG.url, window.LDM_SUPABASE_CONFIG.publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    })
  : null;

const pendingLabel = window.LDM_FOOD_MENU?.pendingLabel || "Chờ cập nhật";
const bySortOrder = (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0);
const publicImageUrl = path => path && client
  ? client.storage.from(window.LDM_SUPABASE_CONFIG.mediaBucket).getPublicUrl(path).data.publicUrl
  : null;

window.LDM_PUBLIC_API = {
  client,
  async submitFoodOrder(guest, cart) {
    if (!client) return { error: new Error("Chưa tải được Supabase client.") };
    return client.rpc("submit_food_order", {
      p_customer_name: guest.name,
      p_guest_stay: guest.stay,
      p_requested_for: new Date(guest.time).toISOString(),
      p_note: guest.note || null,
      p_items: cart.map(line => ({ id: line.id, quantity: line.quantity }))
    });
  },
  async submitServiceRequest(request) {
    if (!client) return { error: new Error("Chưa tải được Supabase client.") };
    return client.rpc("submit_service_request", {
      p_customer_name: request.name,
      p_guest_stay: request.stay,
      p_requested_for: new Date(request.time).toISOString(),
      p_note: request.note || null,
      p_service_id: request.serviceId,
      p_party_size: request.partySize
    });
  }
};

window.LDM_PUBLIC_CATALOG = null;

async function refreshPublicData() {
  if (["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) return;
  if (!client || !window.LDM_FOOD_MENU) {
    window.dispatchEvent(new CustomEvent("ldm:data-error"));
    return;
  }

  const [categoriesResult, itemsResult, serviceCategoriesResult, servicesResult] = await Promise.all([
    client.from("categories").select("*").eq("is_published", true).order("sort_order"),
    client.from("menu_items").select("*").eq("is_published", true).order("sort_order"),
    client.from("service_categories").select("*").eq("is_published", true).order("sort_order"),
    client.from("services").select("*").eq("is_published", true).order("sort_order")
  ]);

  const failed = [categoriesResult, itemsResult, serviceCategoriesResult, servicesResult].find(result => result.error);
  if (failed) {
    console.warn("Long Dat Ma online catalog is not ready.", failed.error?.code || failed.error?.message);
    window.dispatchEvent(new CustomEvent("ldm:data-error"));
    return;
  }

  const foodCategories = (categoriesResult.data || []).sort(bySortOrder).map(row => ({
    id: row.id,
    name: row.name,
    image: null
  }));
  const foodItems = (itemsResult.data || []).sort(bySortOrder).map(row => {
    const availabilityStatus = row.availability || "pending";
    const priceIsConfirmed = row.price_confirmed === true && Number.isSafeInteger(row.price_vnd) && row.price_vnd > 0 && Boolean(row.unit?.trim());
    return {
      id: row.id,
      category: row.category_id,
      isPublished: true,
      name: row.name,
      nameConfirmed: row.name_confirmed === true,
      description: row.description || null,
      ingredients: row.ingredients || null,
      preparation: row.preparation || null,
      image: publicImageUrl(row.image_path),
      price: priceIsConfirmed ? row.price_vnd : null,
      unit: priceIsConfirmed ? row.unit : null,
      priceConfirmed: priceIsConfirmed,
      availabilityStatus,
      available: availabilityStatus === "available" ? true : availabilityStatus === "pending" ? null : false
    };
  });
  const onlineFoodIds = new Set(foodItems.map(item => item.id));
  for (const item of window.LDM_FOOD_MENU.items) {
    if (!onlineFoodIds.has(item.id)) {
      foodItems.push({ ...item, isPublished: false, availabilityStatus: "paused", available: false });
    }
  }
  const serviceCategories = (serviceCategoriesResult.data || []).sort(bySortOrder).map(row => ({
    id: row.id,
    name: row.name,
    tag: row.tag,
    icon: row.icon
  }));
  const serviceCategoryMap = new Map(serviceCategories.map(row => [row.id, row]));
  const services = (servicesResult.data || []).sort(bySortOrder).map(row => {
    const category = serviceCategoryMap.get(row.category_id) || {};
    const priceIsConfirmed = row.price_confirmed === true && Number.isSafeInteger(row.price_vnd) && row.price_vnd > 0 && Boolean(row.unit?.trim());
    return {
      id: row.id,
      cat: row.category_id,
      tag: category.tag || pendingLabel,
      icon: row.icon || category.icon || "✦",
      name: row.name,
      desc: row.description || pendingLabel,
      image: publicImageUrl(row.image_path),
      price: priceIsConfirmed ? `${new Intl.NumberFormat("vi-VN").format(row.price_vnd)} ₫ / ${row.unit}` : pendingLabel,
      status: row.status || "pending"
    };
  });

  window.LDM_FOOD_MENU.categories.splice(0, window.LDM_FOOD_MENU.categories.length, ...foodCategories);
  window.LDM_FOOD_MENU.items.splice(0, window.LDM_FOOD_MENU.items.length, ...foodItems);
  window.LDM_PUBLIC_CATALOG = { services, serviceCategories };
  window.dispatchEvent(new CustomEvent("ldm:supabase-data-updated", {
    detail: { services, serviceCategories }
  }));
}

window.LDM_REFRESH_PUBLIC_DATA = refreshPublicData;
refreshPublicData();
window.addEventListener("focus", refreshPublicData);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") refreshPublicData();
});
window.setInterval(refreshPublicData, 60000);
