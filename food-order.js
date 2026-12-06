window.LDM_FOOD_ORDER = (() => {
  const formatMoney = value => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(value) + " ₫";
  const validItems = items => new Map(items.map(item => [item.id, item]));
  const hasPrice = item => Number.isSafeInteger(item?.price) && item.price > 0;
  const add = (cart, id, items, quantity = 1) => {
    const item = validItems(items).get(id);
    if (!item || item.available === false) return cart;
    const count = Math.max(1, Math.floor(Number(quantity)) || 1);
    const found = cart.find(line => line.id === id);
    return found
      ? cart.map(line => line.id === id ? { ...line, quantity: line.quantity + count } : line)
      : [...cart, { id, quantity: count }];
  };
  const changeQuantity = (cart, id, delta) => cart.map(line => line.id === id
    ? { ...line, quantity: Math.max(1, Math.floor(Number(line.quantity) + Number(delta)) || 1) }
    : line);
  const remove = (cart, id) => cart.filter(line => line.id !== id);
  const lineTotal = (line, items) => {
    const item = validItems(items).get(line.id);
    return hasPrice(item) && typeof item.unit === "string" && item.unit.trim()
      ? item.price * line.quantity
      : null;
  };
  const total = (cart, items) => {
    if (cart.some(line => lineTotal(line, items) === null)) return null;
    return cart.reduce((sum, line) => sum + lineTotal(line, items), 0);
  };
  const readCart = (storage, items, storageKey = "ldm-food-cart") => {
    try {
      const saved = JSON.parse(storage.getItem(storageKey) || "[]");
      if (!Array.isArray(saved)) return [];
      const available = validItems(items);
      return saved.filter(line => available.has(line.id) && available.get(line.id).available !== false && Number.isInteger(line.quantity) && line.quantity >= 1)
        .map(line => ({ id: line.id, quantity: line.quantity }));
    } catch (_) { return []; }
  };
  const writeCart = (storage, cart, storageKey = "ldm-food-cart") => {
    try { storage.setItem(storageKey, JSON.stringify(cart)); return true; }
    catch (_) { return false; }
  };
  const buildMessage = (guest, cart, items) => {
    const byId = validItems(items);
    const lines = [
      guest.partyRequest
        ? "Xin chào LONG ĐẠT MA, tôi muốn gửi yêu cầu đặt tiệc BBQ (chưa phải xác nhận đặt tiệc)."
        : "Xin chào LONG ĐẠT MA, tôi muốn gửi yêu cầu đặt món.",
      `Tên khách: ${guest.name}`,
      `Phòng / nơi lưu trú: ${guest.stay}`,
      ...(guest.partyRequest
        ? [`Ngày tổ chức: ${guest.date}`, `Giờ tổ chức: ${guest.time}`, `Số người: ${guest.people}`, `Địa điểm setup: ${guest.location}`]
        : [`Thời gian phục vụ: ${guest.time}`]),
      "",
      "CHI TIẾT MÓN:"
    ];
    cart.forEach(line => {
      const item = byId.get(line.id);
      if (!item) return;
      const itemName = item.name;
      const lineAmount = lineTotal(line, items);
      const price = lineAmount !== null
        ? `${formatMoney(item.price)} / ${item.unit} | Thành tiền: ${formatMoney(lineAmount)}`
        : `Giá: ${guest.partyRequest ? "Chờ xác nhận" : "Chờ cập nhật"}`;
      const availability = item.available === true ? "Còn món" : item.available === false ? "Hết món" : "Tình trạng: Liên hệ để biết";
      lines.push(`- ${itemName} × ${line.quantity} | ${price} | ${availability}`);
    });
    const orderTotal = total(cart, items);
    lines.push(`Tổng tiền: ${orderTotal === null ? (guest.partyRequest ? "Chờ xác nhận" : "Chờ cập nhật") : formatMoney(orderTotal)}`, "", `Ghi chú: ${guest.note || "Không có"}`, "", guest.partyRequest ? "Đây là yêu cầu đặt tiệc, chưa phải xác nhận đặt tiệc. Vui lòng kiểm tra và gửi tin nhắn WhatsApp." : "Vui lòng kiểm tra và gửi tin nhắn WhatsApp để đặt món.");
    return lines.join("\n");
  };
  const whatsappUrl = (phone, message) => {
    const cleanPhone = String(phone ?? "").replace(/\D/g, "");
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
  };
  return { formatMoney, add, changeQuantity, remove, lineTotal, total, readCart, writeCart, buildMessage, whatsappUrl };
})();
