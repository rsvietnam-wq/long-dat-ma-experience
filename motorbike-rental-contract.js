"use strict";

(function (root) {
  const money = new Intl.NumberFormat("vi-VN");

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function amount(value) {
    const number = Number(value);
    return Number.isSafeInteger(number) && number >= 0 ? `${money.format(number)}₫` : "Pending confirmation";
  }

  function dateLabel(value) {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date.toLocaleString("vi-VN") : "Not provided";
  }

  function blank(value) {
    return value ? esc(value) : "Not provided";
  }

  function render(record, agreement = {}) {
    const period = `${esc(dateLabel(record.pickupAt))} – ${esc(dateLabel(record.returnAt))}`;
    const createdAt = esc(dateLabel(record.createdAt || new Date().toISOString()));
    const requestId = esc(record.id || "Not assigned");
    const days = record.days && record.days > 0 ? esc(record.days) : "Not provided";

    return `<article class="rental-contract">
      <header class="contract-header">
        <h1>MOTORBIKE RENTAL AGREEMENT</h1>
        <p class="contract-meta">Contract No: <strong>${requestId}</strong> · Prepared: ${createdAt}</p>
        <p class="contract-status">STATUS: DRAFT / PENDING HOST CONFIRMATION</p>
      </header>

      <section class="contract-section">
        <h2>1. HOST INFORMATION</h2>
        <table class="contract-table">
          <tr><th>Name</th><td>${blank(agreement.landlordName)}</td></tr>
          <tr><th>Address</th><td>${blank(agreement.landlordAddress)}</td></tr>
          <tr><th>Contact</th><td>${blank(agreement.landlordContact)}</td></tr>
        </table>
      </section>

      <section class="contract-section">
        <h2>2. GUEST INFORMATION</h2>
        <table class="contract-table">
          <tr><th>Full Name</th><td>${esc(record.guestName)}</td></tr>
          <tr><th>Phone / WhatsApp</th><td>${esc(record.contact)}</td></tr>
          <tr><th>Number of Riders</th><td>${esc(record.riders)}</td></tr>
        </table>
      </section>

      <section class="contract-section">
        <h2>3. MOTORBIKE DETAILS</h2>
        <table class="contract-table">
          <tr><th>Model</th><td>${esc(record.bikeName)} (${esc(record.bikeBrand)} ${esc(record.bikeModel)})</td></tr>
          <tr><th>Actual Vehicle Reference</th><td>${blank(agreement.vehicleReference)}</td></tr>
          <tr><th>License Plate</th><td>${blank(agreement.vehiclePlate)}</td></tr>
          <tr><th>Odometer at Handover</th><td>${blank(agreement.odometerStart)}</td></tr>
        </table>
        <p class="contract-note">Vehicle availability not confirmed by catalog. Actual vehicle to be confirmed by host.</p>
      </section>

      <section class="contract-section">
        <h2>4. RENTAL PERIOD</h2>
        <table class="contract-table">
          <tr><th>Pickup – Return</th><td>${period}</td></tr>
          <tr><th>Location</th><td>${esc(record.pickupLocation)}</td></tr>
          <tr><th>Billable Days</th><td>${days}</td></tr>
        </table>
      </section>

      <section class="contract-section">
        <h2>5. RENTAL PRICE</h2>
        <table class="contract-table">
          <tr><th>Rental Fee</th><td>${esc(amount(record.estimatedRental))}</td></tr>
          <tr><th>Delivery Fee (each way)</th><td>${esc(amount(record.deliveryFeeEach))}</td></tr>
          <tr><th>Total Delivery Fee</th><td>${esc(amount(record.estimatedDelivery))}</td></tr>
          <tr class="total"><th>Estimated Total</th><td>${esc(amount(record.estimatedTotal))}</td></tr>
        </table>
        <p class="contract-note">Pricing basis: ${esc(record.pricingBasis || "Pending confirmation")}. Final price subject to host confirmation.</p>
      </section>

      <section class="contract-section">
        <h2>6. DEPOSIT &amp; PAYMENT</h2>
        <table class="contract-table">
          <tr><th>Refundable Deposit</th><td>${esc(amount(record.estimatedDeposit))}</td></tr>
          <tr><th>Deposit Paid</th><td>${esc(amount(record.depositPaid))}</td></tr>
          <tr><th>Deposit Returned</th><td>${esc(amount(record.depositReturned))}</td></tr>
        </table>
        <p class="contract-note">Deposit reconciled after return. Deductions require reason, amount, and evidence.</p>
      </section>

      <section class="contract-section">
        <h2>7. TERMS &amp; CONDITIONS</h2>
        <div class="terms-grid">
          <div>
            <h3>Care, Damage &amp; Incidents</h3>
            <p>Renter must use vehicle lawfully and take reasonable care. Both parties record condition at handover/return. Accidents, loss, or damage require prompt notification, evidence preservation, and cooperation under applicable rules. No unagreed penalties.</p>
            <p>Traffic violations handled under applicable rules.</p>
          </div>
          <div>
            <h3>Late Return, Extension &amp; Cancellation</h3>
            <p><strong>Late Return:</strong> ${blank(agreement.lateReturnTerms)}</p>
            <p><strong>Cancellation:</strong> ${blank(agreement.cancellationTerms)}</p>
            <p>Extensions require prior host agreement and written price confirmation.</p>
          </div>
          <div>
            <h3>Deposit Refund &amp; Deductions</h3>
            <p>Deposit reconciled after return. Deductions must state reason, amount, and include evidence. Remaining balance refunded per confirmed agreement.</p>
          </div>
        </div>
        <h3>Handover &amp; Return Record</h3>
        <table class="contract-table handover-table">
          <thead>
            <tr><th>Item</th><th>At Handover</th><th>At Return</th></tr>
          </thead>
          <tbody>
            <tr><td>Body</td><td>__________</td><td>__________</td></tr>
            <tr><td>Accessories</td><td>__________</td><td>__________</td></tr>
            <tr><td>Documents</td><td>__________</td><td>__________</td></tr>
            <tr><td>Odometer</td><td>__________</td><td>__________</td></tr>
            <tr><td>Fuel</td><td>__________</td><td>__________</td></tr>
            <tr><td>Vehicle Photos</td><td>__________</td><td>__________</td></tr>
            <tr><td>Damage</td><td>—</td><td>__________</td></tr>
          </tbody>
        </table>
        <p class="contract-note">Additional terms: ${blank(agreement.otherTerms)}</p>
      </section>

      <section class="contract-section signatures-section">
        <h2>8. SIGNATURES</h2>
        <div class="contract-signatures">
          <div class="signature-block">
            <h3>HOST</h3>
            <p>Name: ____________________</p>
            <p>Signature: ____________________</p>
            <p>Date: ____________________</p>
          </div>
          <div class="signature-block">
            <h3>GUEST</h3>
            <p>Name: ${esc(record.guestName)}</p>
            <p>Signature: ____________________</p>
            <p>Date: ____________________</p>
          </div>
        </div>
      </section>

      <footer class="contract-footer">
        <p>This is a rental-request draft. It does not confirm availability, is not a signed agreement, and does not create a confirmed booking. The host must verify details and seek appropriate legal review before use.</p>
      </footer>
    </article>`;
  }

  function print(record, agreement = {}) {
    const printWindow = root.open("", "_blank");
    if (!printWindow) {
      if (!root.document?.querySelector("#rental-contract-preview")) return false;
      const body = root.document.body;
      const clearPrintMode = () => body.classList.remove("motorbike-contract-print-mode");
      body.classList.add("motorbike-contract-print-mode");
      root.addEventListener("afterprint", clearPrintMode, { once: true });
      root.print();
      return true;
    }
    const html = render(record, agreement);
    const suffix = String(record.id || "request").replace(/[^a-z0-9-]/gi, "-");
    printWindow.opener = null;
    printWindow.document.write(`<!doctype html><html lang="vi"><meta charset="utf-8"><title>rental-draft-${esc(suffix)}</title><style>
      @page { size: A4; margin: 20mm; }
      body { font: 12px/1.6 "Times New Roman", serif; color: #111; background: #fff; max-width: 210mm; margin: 0 auto; padding: 20mm; box-sizing: border-box; }
      .rental-contract { background: #fff; }
      .contract-header { text-align: center; border-bottom: 2px solid #111; padding-bottom: 16px; margin-bottom: 24px; }
      .contract-header h1 { font-size: 24px; font-weight: bold; margin: 0 0 8px; letter-spacing: 1px; }
      .contract-meta { font-size: 11px; color: #444; margin: 4px 0; }
      .contract-status { font-size: 11px; color: #8b4b22; font-weight: bold; margin: 8px 0 0; }
      .contract-section { margin-bottom: 20px; page-break-inside: avoid; }
      .contract-section h2 { font-size: 14px; font-weight: bold; border-bottom: 1px solid #111; padding-bottom: 4px; margin: 0 0 10px; color: #111; }
      .contract-section h3 { font-size: 12px; font-weight: bold; margin: 12px 0 4px; color: #333; }
      .contract-table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 8px; }
      .contract-table th, .contract-table td { padding: 6px 10px; border: 1px solid #ccc; vertical-align: top; }
      .contract-table th { width: 35%; background: #f5f5f5; font-weight: bold; color: #111; }
      .contract-table td { color: #111; }
      .contract-table .total th, .contract-table .total td { font-weight: bold; background: #f0f0f0; }
      .handover-table th, .handover-table td { text-align: center; }
      .handover-table th { background: #f5f5f5; }
      .terms-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-bottom: 12px; }
      .terms-grid > div { page-break-inside: avoid; }
      .contract-note { font-size: 10px; color: #666; font-style: italic; margin: 6px 0 0; }
      .contract-signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 30px; }
      .signature-block h3 { font-size: 13px; font-weight: bold; text-align: center; margin: 0 0 16px; padding-bottom: 8px; border-bottom: 1px solid #111; }
      .signature-block p { margin: 14px 0; font-size: 12px; }
      .contract-footer { margin-top: 30px; padding-top: 16px; border-top: 1px solid #ccc; font-size: 10px; color: #666; text-align: center; line-height: 1.6; }
      @media print { body { margin: 0; padding: 0; } .rental-contract { max-width: none; } }
    </style><body>${html}</body></html>`);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
    return true;
  }

  const api = Object.freeze({ render, print });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LDM_MOTORBIKE_CONTRACT = api;
})(globalThis);