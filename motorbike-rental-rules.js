"use strict";

(function (root) {
  const DAY_MS = 24 * 60 * 60 * 1000;

  function rentalDays(pickupAt, returnAt, options = {}) {
    const pickup = typeof pickupAt === "number" ? pickupAt : Date.parse(pickupAt);
    const returned = typeof returnAt === "number" ? returnAt : Date.parse(returnAt);
    if (!Number.isFinite(pickup) || !Number.isFinite(returned)) throw new Error("Ngày, giờ nhận và trả xe chưa hợp lệ.");
    if (returned <= pickup) throw new Error("Thời gian trả xe phải sau thời gian nhận xe.");
    if (options.requireFuture && pickup < (options.now ?? Date.now())) throw new Error("Thời gian nhận xe phải ở hiện tại hoặc trong tương lai.");
    const days = Math.ceil((returned - pickup) / DAY_MS);
    if (days > 365) throw new Error("Thời gian thuê tối đa là 365 ngày cho mỗi yêu cầu.");
    return days;
  }

  function calculateEstimate(row, pickupAt, returnAt, options = {}) {
    const days = rentalDays(pickupAt, returnAt, options);
    const daily = Number(row.rate_daily);
    const twoToThree = Number(row.rate_2_3_days);
    const fourToSeven = Number(row.rate_4_7_days);
    const monthly = Number(row.rate_monthly);
    const deposit = Number(row.deposit);
    const deliveryFeeEach = Number(row.delivery_fee);
    const rates = [daily, twoToThree, fourToSeven, monthly, deposit];
    if (rates.some(value => !Number.isSafeInteger(value) || value <= 0)) {
      throw new Error("Thiếu bảng giá hoặc tiền cọc hợp lệ để tính dự kiến.");
    }
    if (!Number.isSafeInteger(deliveryFeeEach) || deliveryFeeEach < 0) {
      throw new Error("Thiếu phí giao nhận hợp lệ để tính dự kiến.");
    }

    let rental;
    let pricingBasis;
    if (days === 1) {
      rental = daily;
      pricingBasis = "Giá thuê 1 ngày";
    } else if (days <= 3) {
      rental = twoToThree * days;
      pricingBasis = "Đơn giá gói 2–3 ngày";
    } else if (days <= 7) {
      rental = fourToSeven * days;
      pricingBasis = "Đơn giá gói 4–7 ngày";
    } else {
      rental = Math.round(monthly * days / 30);
      pricingBasis = "Giá tháng quy đổi theo 30 ngày";
    }
    if (!Number.isSafeInteger(rental) || rental <= 0) throw new Error("Tổng tiền thuê dự kiến vượt giới hạn tính toán.");
    const deliveryFee = deliveryFeeEach * 2;
    const total = rental + deposit + deliveryFee;
    if (!Number.isSafeInteger(total)) throw new Error("Tổng tiền dự kiến vượt giới hạn tính toán.");
    return { days, rental, deposit, deliveryFeeEach, deliveryFee, total, pricingBasis };
  }

  const api = Object.freeze({ rentalDays, calculateEstimate });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LDM_MOTORBIKE_RENTAL_RULES = api;
})(globalThis);
