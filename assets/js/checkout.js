'use strict';

/* ==========================================================================
   ODD Perfume — Hostinger Static Checkout & Order Integration Engine
   ========================================================================== */

const SKU_TO_ID = {
  'ODD-PH-001': 'phantom',
  'ODD-LC-003': 'lucid',
  'ODD-FM-002': 'first-move',
  'ODD-HM-004': 'hamper'
};

const ID_TO_SKU = {
  'phantom': 'ODD-PH-001',
  'lucid': 'ODD-LC-003',
  'first-move': 'ODD-FM-002',
  'hamper': 'ODD-HM-004'
};

function checkoutMoney(value) {
  return '₹' + Number(value || 0).toLocaleString('en-IN');
}

function checkoutEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
}

function getLiveInventory() {
  try {
    const inv = JSON.parse(localStorage.getItem('odd_admin_inventory'));
    return (inv && typeof inv === 'object') ? inv : {};
  } catch (e) {
    return {};
  }
}

// Synchronize live product stock, prices, and shipping config directly from backend
async function syncLiveProductsAndInventory() {
  try {
    const [res, shipRes] = await Promise.all([
      fetch('/api/products').catch(() => null),
      fetch('/api/settings/shipping').catch(() => null)
    ]);
    if (shipRes && shipRes.ok) {
      const sData = await shipRes.json().catch(() => null);
      if (sData && typeof sData === 'object') {
        localStorage.setItem('odd_admin_shipping', JSON.stringify(sData));
      }
    }
    if (res && res.ok) {
      const data = await res.json();
      const list = Array.isArray(data.products) ? data.products : (Array.isArray(data) ? data : []);
      const inv = getLiveInventory();
      list.forEach(p => {
        const sku = p.sku || ID_TO_SKU[p.id] || p.id;
        const fallbackPrice = (typeof PRODUCTS !== 'undefined' && PRODUCTS[p.id]?.price) ? PRODUCTS[p.id].price : 1599;
        const validPrice = Number(p.price) > 0 ? Number(p.price) : fallbackPrice;
        inv[sku] = {
          sku: sku,
          name: p.name,
          stock: Math.max(0, Number(p.stock ?? 0)),
          price: validPrice
        };
        if (typeof PRODUCTS !== 'undefined' && PRODUCTS[p.id]) {
          PRODUCTS[p.id].price = validPrice;
        }
      });
      localStorage.setItem('odd_admin_inventory', JSON.stringify(inv));
      if (typeof renderCheckoutSummary === 'function') {
        renderCheckoutSummary();
      }
    }
  } catch (e) {}
}
syncLiveProductsAndInventory();

function getProductAvailability(productId) {
  const inv = getLiveInventory();
  const sku = ID_TO_SKU[productId] || productId;
  
  if (inv && inv[sku]) {
    const item = inv[sku];
    return {
      stock: Math.max(0, Number(item.stock ?? 0)),
      name: item.name || productId,
      price: Number(item.price) > 0 ? Number(item.price) : undefined
    };
  }
  return { stock: 999, name: productId };
}

function getShippingFee(subtotal) {
  try {
    const raw = localStorage.getItem('odd_admin_shipping');
    if (raw) {
      const cfg = JSON.parse(raw);
      if (cfg.enabled === false) return 0;
      const thresh = Number(cfg.freeThreshold ?? 0);
      if (thresh > 0 && subtotal >= thresh) return 0;
      return Number(cfg.standardRate ?? 50);
    }
  } catch (e) {}
  return 50;
}

function initCustomerCheckoutSession() {
  try {
    const session = JSON.parse(localStorage.getItem('odd_customer_session') || 'null');
    if (session && session.email) {
      const banner = document.getElementById('checkout-account-banner');
      const userText = document.getElementById('chk-logged-in-user');
      if (banner && userText) {
        userText.textContent = `${session.name || 'Customer'} (${session.email})`;
        banner.style.display = 'block';
      }

      const fNameInput = document.getElementById('chk-fname');
      const lNameInput = document.getElementById('chk-lname');
      const emailInput = document.getElementById('chk-email');
      const phoneInput = document.getElementById('chk-phone');

      if (session.name) {
        const parts = session.name.split(' ');
        if (fNameInput && !fNameInput.value) fNameInput.value = parts[0] || '';
        if (lNameInput && !lNameInput.value) lNameInput.value = parts.slice(1).join(' ') || '';
      }
      if (emailInput && !emailInput.value) emailInput.value = session.email;
      if (phoneInput && !phoneInput.value && session.phone) phoneInput.value = session.phone;

      // Auto-populate delivery address if available
      (async () => {
        try {
          const aRes = await fetch('/api/customer/addresses', { credentials: 'include' });
          if (aRes.ok) {
            const aData = await aRes.json();
            const list = Array.isArray(aData.addresses) ? aData.addresses : [];
            const defAddr = list.find(a => a.isDefault) || list[0];
            if (defAddr) {
              const addrInput = document.getElementById('chk-address');
              const cityInput = document.getElementById('chk-city');
              const pinInput = document.getElementById('chk-pincode');
              if (addrInput && !addrInput.value) addrInput.value = defAddr.street || defAddr.address || '';
              if (cityInput && !cityInput.value) cityInput.value = defAddr.city || '';
              if (pinInput && !pinInput.value) pinInput.value = defAddr.pin || defAddr.pincode || '';
              if (typeof updateDeliveryAddressPreview === 'function') updateDeliveryAddressPreview();
            }
          }
        } catch (e) {}
      })();
    }
  } catch (e) {}
}

function signOutCustomerCheckout() {
  try {
    localStorage.removeItem('odd_customer_session');
  } catch (e) {}
  const banner = document.getElementById('checkout-account-banner');
  if (banner) banner.style.display = 'none';

  const fNameInput = document.getElementById('chk-fname');
  const lNameInput = document.getElementById('chk-lname');
  const emailInput = document.getElementById('chk-email');
  const phoneInput = document.getElementById('chk-phone');

  if (fNameInput) fNameInput.value = '';
  if (lNameInput) lNameInput.value = '';
  if (emailInput) emailInput.value = '';
  if (phoneInput) phoneInput.value = '';

  if (typeof showToast === 'function') {
    showToast('Signed out of customer account. You can now checkout as a guest.');
  }
}
window.signOutCustomerCheckout = signOutCustomerCheckout;

function getActiveCouponDetails() {
  const code = (localStorage.getItem('odd_coupon') || localStorage.getItem('odd_coupon_code') || '').trim().toUpperCase();
  if (!code) return null;

  let record = null;
  try {
    const activeList = (typeof ACTIVE_COUPONS !== 'undefined' && Array.isArray(ACTIVE_COUPONS)) ? ACTIVE_COUPONS : [];
    const pubCoupons = JSON.parse(localStorage.getItem('odd_coupons') || '[]');
    const adminCoupons = JSON.parse(localStorage.getItem('odd_admin_coupons') || '[]');
    record = activeList.find(c => String(c.code).toUpperCase() === code && c.active !== false)
      || pubCoupons.find(c => String(c.code).toUpperCase() === code && c.active !== false)
      || adminCoupons.find(c => String(c.code).toUpperCase() === code && c.active !== false)
      || null;
  } catch (e) {}

  let meta = null;
  try {
    meta = JSON.parse(localStorage.getItem('odd_coupon_meta') || 'null');
    if (meta && String(meta.code || '').toUpperCase() !== code) meta = null;
  } catch (e) {
    meta = null;
  }

  const savedDiscount = Number(localStorage.getItem('odd_coupon_discount') || 0);
  const discount = Number(record?.discount ?? record?.discountPercent ?? record?.discount_percent ?? meta?.discount ?? savedDiscount ?? 0);
  if (discount <= 0) return null;

  return {
    code,
    discount,
    maxDiscount: Math.max(0, Number(record?.maxDiscount ?? record?.max_discount ?? meta?.maxDiscount ?? 0)),
    minSpend: Math.max(0, Number(record?.minSpend ?? record?.min_spend ?? meta?.minSpend ?? 0))
  };
}

function computeCheckoutCouponDiscount(coupon, subtotal) {
  if (!coupon || !(coupon.discount > 0)) return { discountAmount: 0, minSpendShortfall: 0 };
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  const minSpend = Math.max(0, Number(coupon.minSpend || 0));
  if (minSpend > 0 && safeSubtotal < minSpend) {
    return { discountAmount: 0, minSpendShortfall: minSpend - safeSubtotal };
  }
  let discountAmount = Math.round(safeSubtotal * (coupon.discount / 100));
  const maxDiscount = Math.max(0, Number(coupon.maxDiscount || 0));
  if (maxDiscount > 0 && discountAmount > maxDiscount) {
    discountAmount = maxDiscount;
  }
  return { discountAmount, minSpendShortfall: 0 };
}

function renderCheckoutSummary() {
  const container = document.getElementById('chk-page-summary');
  if (!container) return;

  let cart = [];
  try {
    cart = (typeof cartState !== 'undefined' && Array.isArray(cartState))
      ? cartState
      : JSON.parse(localStorage.getItem('odd_cart') || '[]');
  } catch (e) {
    cart = [];
  }

  const summaryLinks = document.getElementById('chk-summary-links');

  if (!cart || cart.length === 0) {
    if (summaryLinks) summaryLinks.style.display = 'none';
    container.innerHTML = `
      <div class="checkout-empty-state">
        <span class="cart-empty-mark">ODD.</span>
        <p>Your Cart is currently empty. Add a fragrance to continue checkout.</p>
        <div class="checkout-empty-actions">
          <a href="shop.html" class="btn btn-primary btn-sm">Explore More Products</a>
          <a href="cart.html" class="btn btn-outline btn-sm">Back to Cart</a>
        </div>
      </div>
    `;
    
    const subtotalEl = document.getElementById('chk-page-subtotal');
    if (subtotalEl) subtotalEl.innerText = '₹0';
    const discRow = document.getElementById('chk-page-discount-row');
    if (discRow) discRow.style.display = 'none';
    const badge = document.getElementById('chk-coupon-applied-badge');
    if (badge) badge.style.display = 'none';
    const shippingEl = document.getElementById('chk-page-shipping');
    if (shippingEl) shippingEl.innerText = '₹0';
    const totalEl = document.getElementById('chk-page-total');
    if (totalEl) totalEl.innerText = '₹0';

    const submit = document.getElementById('checkout-submit');
    if (submit) {
      submit.disabled = true;
      submit.textContent = 'Your Cart is empty';
    }
    return;
  }

  if (summaryLinks) summaryLinks.style.display = 'flex';

  let subtotal = 0;
  let html = '';
  let hasUnavailable = false;

  cart.forEach(item => {
    const avail = getProductAvailability(item.id);
    const prod = (typeof PRODUCTS !== 'undefined' && PRODUCTS[item.id]) ? PRODUCTS[item.id] : null;
    const name = prod ? prod.name : (item.name || item.id);
    const price = Number(avail.price || prod?.price || item.price || 1599);
    const qty = Math.max(1, Number(item.qty) || 1);
    const total = price * qty;
    subtotal += total;

    const isOutOfStock = avail.stock <= 0 || qty > avail.stock;
    if (isOutOfStock) hasUnavailable = true;

    const detailHref = item.id === 'first-move' ? 'products-odd-first-move.html' : `products-odd-${item.id}.html`;
    const imgFile = prod?.carouselImage || prod?.bottleImage || 'Final-Logo-768x768.png';
    const isCoverThumb = item.id === 'hamper';

    html += `
      <div class="checkout-summary-item" style="${isOutOfStock ? 'opacity:0.65;' : ''}">
        <a href="${detailHref}" aria-label="View ${checkoutEscape(name)}">
          <img src="assets/images/${checkoutEscape(imgFile)}?v=13.0" alt="ODD ${checkoutEscape(name)}" class="${isCoverThumb ? 'is-cover' : ''}" width="64" height="72" loading="lazy">
        </a>
        <div class="checkout-summary-copy">
          <a href="${detailHref}">${checkoutEscape(name)}</a>
          <span>₹${price.toLocaleString('en-IN')} each ${isOutOfStock ? '<small style="color:#d32f2f; display:inline;">(Out of stock: ' + avail.stock + ' left)</small>' : ''}</span>
          <div class="checkout-summary-controls">
            <button type="button" data-chk-qty="-1" data-product-id="${checkoutEscape(item.id)}" aria-label="Decrease quantity of ${checkoutEscape(name)}">&minus;</button>
            <span>${qty}</span>
            <button type="button" data-chk-qty="1" data-product-id="${checkoutEscape(item.id)}" aria-label="Increase quantity of ${checkoutEscape(name)}" ${isOutOfStock || qty >= avail.stock ? 'disabled' : ''}>+</button>
            <button type="button" class="checkout-remove-btn" data-chk-remove="${checkoutEscape(item.id)}" aria-label="Remove ${checkoutEscape(name)}">Remove</button>
          </div>
        </div>
        <strong class="checkout-line-total" style="font-family:var(--font-mono);">₹${total.toLocaleString('en-IN')}</strong>
      </div>
    `;
  });

  container.innerHTML = html;

  if (!container.dataset.chkActionsBound) {
    container.dataset.chkActionsBound = 'true';
    container.addEventListener('click', (event) => {
      const qtyBtn = event.target.closest('[data-chk-qty]');
      const removeBtn = event.target.closest('[data-chk-remove]');
      if (qtyBtn) {
        event.preventDefault();
        const pid = qtyBtn.dataset.productId;
        const delta = Number(qtyBtn.dataset.chkQty);
        if (typeof updateCartQty === 'function') {
          updateCartQty(pid, delta);
        }
      } else if (removeBtn) {
        event.preventDefault();
        const pid = removeBtn.dataset.chkRemove;
        if (typeof removeFromCart === 'function') {
          removeFromCart(pid);
        }
      }
    });
  }

  // Coupon calculations
  const coupon = getActiveCouponDetails();
  const { discountAmount, minSpendShortfall } = computeCheckoutCouponDiscount(coupon, subtotal);

  const shippingFee = getShippingFee(subtotal);
  const finalTotal = Math.max(0, subtotal - discountAmount + shippingFee);

  // Update Subtotal
  const subtotalEl = document.getElementById('chk-page-subtotal');
  if (subtotalEl) subtotalEl.innerText = checkoutMoney(subtotal);

  // Update Discount Row & Badge
  const discRow = document.getElementById('chk-page-discount-row');
  const discEl = document.getElementById('chk-page-discount');
  const badge = document.getElementById('chk-coupon-applied-badge');
  const badgeText = document.getElementById('chk-applied-code-text');

  if (coupon && discountAmount > 0) {
    if (discRow) discRow.style.display = 'flex';
    if (discEl) discEl.innerText = '- ' + checkoutMoney(discountAmount);
    if (badge) badge.style.display = 'flex';
    if (badgeText) badgeText.innerText = `${coupon.code} (${coupon.discount}% OFF)`;
  } else if (coupon && minSpendShortfall > 0) {
    if (discRow) discRow.style.display = 'none';
    if (badge) badge.style.display = 'flex';
    if (badgeText) badgeText.innerText = `${coupon.code} (Add ${checkoutMoney(minSpendShortfall)} for ${coupon.discount}% OFF)`;
  } else {
    if (discRow) discRow.style.display = 'none';
    if (badge) badge.style.display = 'none';
  }

  // Update Shipping Fee Row
  const shippingEl = document.getElementById('chk-page-shipping');
  if (shippingEl) {
    if (shippingFee > 0) {
      shippingEl.innerText = checkoutMoney(shippingFee);
      shippingEl.style.color = 'var(--text-main)';
    } else {
      shippingEl.innerText = 'FREE';
      shippingEl.style.color = '#2E7D32';
    }
  }

  // Update Final Total
  const totalEl = document.getElementById('chk-page-total');
  if (totalEl) totalEl.innerText = checkoutMoney(finalTotal);

  // Update Submit Button
  const submit = document.getElementById('checkout-submit');
  if (submit) {
    if (hasUnavailable) {
      submit.disabled = true;
      submit.textContent = 'Remove Out of Stock Items';
    } else {
      submit.disabled = false;
      submit.textContent = 'Confirm Order (' + checkoutMoney(finalTotal) + ')';
    }
  }
}

async function applyCheckoutCoupon() {
  const input = document.getElementById('chk-coupon-input');
  if (!input) return;
  const code = input.value.trim().toUpperCase();
  if (!code) {
    if (typeof showToast === 'function') showToast('Please enter a coupon code.');
    input.focus();
    return;
  }

  const customerEmail = (
    document.getElementById('chk-email')?.value ||
    JSON.parse(localStorage.getItem('odd_customer_session') || '{}')?.email ||
    ''
  ).trim().toLowerCase();

  // Compute current cart subtotal
  let cart = [];
  try {
    cart = (typeof cartState !== 'undefined' && Array.isArray(cartState))
      ? cartState
      : JSON.parse(localStorage.getItem('odd_cart') || '[]');
  } catch (e) {
    cart = [];
  }
  let subtotal = 0;
  cart.forEach(item => {
    const prod = (typeof PRODUCTS !== 'undefined' && PRODUCTS[item.id]) ? PRODUCTS[item.id] : null;
    const price = prod ? prod.price : (item.price || 1599);
    subtotal += price * item.qty;
  });

  // Dynamic server verification
  try {
    const res = await fetch('/api/coupons/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, subtotal, email: customerEmail })
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error('API unavailable in static preview');
    }
    const data = await res.json();
    if (res.ok && data.valid) {
      const normalized = String(data.code || code).trim().toUpperCase();
      const matched = (typeof ACTIVE_COUPONS !== 'undefined' && Array.isArray(ACTIVE_COUPONS))
        ? ACTIVE_COUPONS.find(c => String(c.code).toUpperCase() === normalized)
        : null;
      const couponPayload = {
        code: normalized,
        discount: Number(data.discountPercent),
        maxDiscount: Number(matched?.maxDiscount ?? matched?.max_discount ?? 0),
        minSpend: Number(matched?.minSpend ?? matched?.min_spend ?? 0)
      };
      if (typeof saveAppliedCouponState === 'function') {
        saveAppliedCouponState(couponPayload);
      } else {
        localStorage.setItem('odd_coupon', normalized);
        localStorage.setItem('odd_coupon_code', normalized);
        localStorage.setItem('odd_coupon_discount', String(couponPayload.discount));
        localStorage.setItem('odd_coupon_meta', JSON.stringify(couponPayload));
      }
      input.value = '';
      renderCheckoutSummary();
      if (typeof updateCartUI === 'function') updateCartUI();
      if (typeof showToast === 'function') showToast(`Coupon ${normalized} applied: ${couponPayload.discount}% discount!`);
      return;
    } else {
      const err = data.error || 'Invalid or expired promo code.';
      if (typeof showToast === 'function') showToast(err);
      else alert(err);
      return;
    }
  } catch (err) {
    // Local storage / seeded fallback for offline or static preview mode
    let foundCoupon = null;
    try {
      const safeParse = (k) => {
        try {
          const v = JSON.parse(localStorage.getItem(k) || 'null');
          return Array.isArray(v) ? v : [];
        } catch { return []; }
      };
      const localPool = [
        ...safeParse('odd_admin_coupons'),
        ...safeParse('odd_coupons'),
        ...(typeof ACTIVE_COUPONS !== 'undefined' && Array.isArray(ACTIVE_COUPONS) ? ACTIVE_COUPONS : []),
        { code: 'LAUNCH20', discount: 20, maxDiscount: 500, minSpend: 0, active: true }
      ];
      foundCoupon = localPool.find(c => String(c?.code || '').trim().toUpperCase() === code && c?.active !== false) || null;
    } catch (e) {}

    const discount = foundCoupon ? Number(foundCoupon.discount || foundCoupon.discountPercent || foundCoupon.discount_percent || 0) : 0;
    const minSpend = Number(foundCoupon?.minSpend ?? foundCoupon?.min_spend ?? 0);
    if (foundCoupon && minSpend > 0 && subtotal < minSpend) {
      if (typeof showToast === 'function') showToast(`Minimum order of ₹${minSpend.toLocaleString('en-IN')} required for ${code}.`);
      return;
    }
    if (discount > 0) {
      const couponPayload = {
        code,
        discount,
        maxDiscount: Number(foundCoupon?.maxDiscount ?? foundCoupon?.max_discount ?? 0),
        minSpend
      };
      if (typeof saveAppliedCouponState === 'function') {
        saveAppliedCouponState(couponPayload);
      } else {
        localStorage.setItem('odd_coupon', code);
        localStorage.setItem('odd_coupon_code', code);
        localStorage.setItem('odd_coupon_discount', String(discount));
        localStorage.setItem('odd_coupon_meta', JSON.stringify(couponPayload));
      }
      input.value = '';
      renderCheckoutSummary();
      if (typeof updateCartUI === 'function') updateCartUI();
      if (typeof showToast === 'function') showToast(`Coupon ${code} applied: ${discount}% discount!`);
    } else {
      if (typeof showToast === 'function') showToast('Invalid or expired promo code.');
      else alert('Invalid or expired promo code.');
    }
  }
}

function removeCheckoutCoupon() {
  if (typeof saveAppliedCouponState === 'function') {
    saveAppliedCouponState(null);
  } else {
    localStorage.removeItem('odd_coupon');
    localStorage.removeItem('odd_coupon_code');
    localStorage.removeItem('odd_coupon_discount');
    localStorage.removeItem('odd_coupon_meta');
  }
  renderCheckoutSummary();
  if (typeof updateCartUI === 'function') updateCartUI();
  if (typeof showToast === 'function') showToast('Coupon removed.');
}

let _orderInProgress = false;
async function processPageOrder(e) {
  if (e) e.preventDefault();
  if (_orderInProgress) return;
  _orderInProgress = true;

  let cart = [];
  try {
    cart = (typeof cartState !== 'undefined' && Array.isArray(cartState))
      ? cartState
      : JSON.parse(localStorage.getItem('odd_cart') || '[]');
  } catch (e) {
    cart = [];
  }

  if (!cart || cart.length === 0) {
    if (typeof showToast === 'function') showToast('Your Cart is currently empty.');
    else alert('Your Cart is currently empty.');
    return;
  }

  const submitBtn = document.getElementById('checkout-submit');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Processing...';
  }

  // Stock check
  for (let item of cart) {
    const avail = getProductAvailability(item.id);
    if (avail.stock < item.qty) {
      const msg = `Error: ${avail.name} has only ${avail.stock} in stock. Please adjust your Cart.`;
      if (typeof showToast === 'function') showToast(msg);
      else alert(msg);
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Confirm & Place Order';
      }
      _orderInProgress = false;
      return;
    }
  }

  // Extract Form Inputs with fallback IDs
  const firstName = (
    document.getElementById('chk-fname')?.value ||
    document.getElementById('first-name')?.value ||
    ''
  ).trim();

  const lastName = (
    document.getElementById('chk-lname')?.value ||
    document.getElementById('last-name')?.value ||
    ''
  ).trim();

  const rawPhone = (
    document.getElementById('chk-phone')?.value ||
    document.getElementById('mobile')?.value ||
    document.getElementById('phone')?.value ||
    ''
  ).trim();

  const phoneCheck = isValidIndianPhone(rawPhone);
  const phone = phoneCheck.normalized || rawPhone;

  const email = (
    document.getElementById('chk-email')?.value ||
    document.getElementById('email')?.value ||
    ''
  ).trim();

  const address = (
    document.getElementById('chk-address')?.value ||
    document.getElementById('address')?.value ||
    document.getElementById('street')?.value ||
    ''
  ).trim();

  const city = (
    document.getElementById('chk-city')?.value ||
    document.getElementById('city')?.value ||
    ''
  ).trim();

  const pincode = (
    document.getElementById('chk-pincode')?.value ||
    document.getElementById('pincode')?.value ||
    ''
  ).trim();

  const method = (
    document.querySelector('input[name="payment"]:checked')?.value ||
    document.querySelector('input[name="payment-method"]:checked')?.value ||
    'razorpay'
  );

  const resetSubmitBtn = (msg, focusId) => {
    if (typeof showToast === 'function') showToast(msg);
    else alert(msg);
    if (focusId) document.getElementById(focusId)?.focus();
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Confirm & Place Order';
    }
    _orderInProgress = false;
  };

  if (!firstName) {
    resetSubmitBtn('Please enter your first name.', 'chk-fname');
    return;
  }
  if (!phoneCheck.valid) {
    setFieldValidationState('chk-phone', 'chk-phone-hint', false, phoneCheck.message);
    resetSubmitBtn(phoneCheck.message, 'chk-phone');
    return;
  }
  const emailCheck = isValidCheckoutEmail(email);
  if (!emailCheck.valid) {
    setFieldValidationState('chk-email', 'chk-email-hint', false, emailCheck.message);
    resetSubmitBtn(emailCheck.message, 'chk-email');
    return;
  }
  if (!address || address.length < 5) {
    resetSubmitBtn('Please enter your complete street address or area.', 'chk-address');
    return;
  }
  if (!city || city.length < 2) {
    resetSubmitBtn('Please enter your delivery city.', 'chk-city');
    return;
  }
  if (!/^\d{6}$/.test(pincode)) {
    resetSubmitBtn('Please enter a valid 6-digit Indian pincode.', 'chk-pincode');
    return;
  }

  // Check coupon usage limit against email before finalizing
  const coupon = getActiveCouponDetails();
  if (coupon && coupon.code && email) {
    try {
      const usages = JSON.parse(localStorage.getItem('odd_coupon_usages') || '[]');
      const alreadyUsed = usages.some(u => (u.coupon || '').toUpperCase() === coupon.code.toUpperCase() && String(u.email || '').toLowerCase() === email.toLowerCase());
      if (alreadyUsed) {
        alert(`Coupon ${coupon.code} has already been redeemed with ${email}. Please remove the coupon code to place this order.`);
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Confirm & Place Order';
        }
        _orderInProgress = false;
      return;
      }
    } catch (e) {}
  }

  // Derive clean sequential fallback order ID: ODD-00001, ODD-00002...
  const localOrders = JSON.parse(localStorage.getItem('odd_orders') || '[]');
  let maxLocalSeq = 0;
  localOrders.forEach(o => {
    const m = String(o.id).match(/^ODD-(\d{1,5})$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (!isNaN(n) && n > maxLocalSeq) maxLocalSeq = n;
    }
  });
  const fallbackOrderId = 'ODD-' + String(maxLocalSeq + 1).padStart(5, '0');
  const orderId = fallbackOrderId;

  // Subtotal & Shipping calculation
  let subtotal = 0;
  cart.forEach(item => {
    const prod = (typeof PRODUCTS !== 'undefined' && PRODUCTS[item.id]) ? PRODUCTS[item.id] : null;
    const price = prod ? prod.price : (item.price || 1599);
    subtotal += price * item.qty;
  });

  const { discountAmount } = computeCheckoutCouponDiscount(coupon, subtotal);
  const shippingFee = getShippingFee(subtotal);
  const finalTotal = Math.max(0, subtotal - discountAmount + shippingFee);

  // Razorpay Gateway Configuration (loaded dynamically from server)
  let activeRzpKeyId = '';
  let rzpConfig = { keyId: '', brandName: 'ODD Perfume', themeColor: '#E86B32', simulate: false };
  try {
    const pubRes = await fetch('/api/settings/razorpay-public');
    if (pubRes.ok) {
      const pubData = await pubRes.json();
      rzpConfig = Object.assign(rzpConfig, pubData || {});
      if (pubData && pubData.keyId) activeRzpKeyId = pubData.keyId;
    }
  } catch (e) {}

  if (method === 'razorpay') {
    const amountPaisa = Math.round(finalTotal * 100);

    if (typeof Razorpay !== 'undefined') {
      let rzpServerOrderId = null;
      let rzpErrorMsg = '';
      try {
        const orderCreateRes = await fetch('/api/payments/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount: finalTotal,
            receipt: 'rcpt_' + (orderId || Date.now())
          })
        });
        const createData = await orderCreateRes.json().catch(() => ({}));
        if (orderCreateRes.ok) {
          if (createData.orderId) {
            rzpServerOrderId = createData.orderId;
          }
          if (createData.keyId) {
            activeRzpKeyId = createData.keyId;
            rzpConfig.keyId = createData.keyId;
          }
        } else {
          rzpErrorMsg = createData.error || '';
        }
      } catch (e) {
        console.warn('Server Razorpay order creation check:', e);
      }

      if (!activeRzpKeyId) {
        const userNotice = rzpErrorMsg 
          ? `Online payment notice: ${rzpErrorMsg}. Please select Cash on Delivery (COD) or try again.` 
          : 'Online payment gateway is temporarily initializing. Please select Cash on Delivery (COD) or try again in a moment.';
        alert(userNotice);
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Confirm & Place Order';
        }
        _orderInProgress = false;
        return;
      }

      const options = {
        key: activeRzpKeyId,
        amount: amountPaisa,
        currency: 'INR',
        name: 'ODD Perfume',
        description: 'Fragrance Order ' + orderId,
        image: 'assets/images/Final-Logo-768x768.png?v=8.3',
        ...(rzpServerOrderId ? { order_id: rzpServerOrderId } : {}),
        handler: async function (response) {
          const paymentId = response.razorpay_payment_id || ('pay_' + Math.random().toString(36).substring(2, 12));
          if (response.razorpay_signature && response.razorpay_order_id) {
            try {
              const verifyRes = await fetch('/api/payments/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature
                })
              });
              const vData = await verifyRes.json();
              if (verifyRes.ok && vData.verified === false) {
                alert('Payment verification failed. Please contact store support.');
                if (submitBtn) {
                  submitBtn.disabled = false;
                  submitBtn.textContent = 'Confirm & Place Order';
                }
                _orderInProgress = false;
      return;
              }
            } catch (vErr) {
              console.warn('Signature verification check note:', vErr);
            }
          }

          await completeOrderPlacement(
            orderId, firstName, lastName, phone, email, address, city, pincode,
            'Razorpay Online (' + paymentId + ')',
            cart, shippingFee, paymentId, response.razorpay_order_id || rzpServerOrderId
          );
        },
        prefill: {
          name: (firstName + ' ' + lastName).trim(),
          email: email,
          contact: phone
        },
        theme: {
          color: rzpConfig.themeColor || '#E86B32'
        },
        modal: {
          ondismiss: function() {
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.textContent = 'Confirm & Place Order';
            }
            if (typeof showToast === 'function') showToast('Payment window closed.');
          }
        }
      };

      try {
        const rzp = new Razorpay(options);
        rzp.on('payment.failed', function (resp) {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Confirm & Place Order';
          }
          const failMsg = resp.error?.description || 'Transaction declined. Please try again.';
          alert('Razorpay payment failed: ' + failMsg);
        });
        rzp.open();
        return;
      } catch (err) {
        console.warn('Razorpay invocation exception:', err);
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Confirm & Place Order';
        }
      }
    }

    // Sandbox Simulation fallback only if explicitly enabled
    if (rzpConfig.simulate === true) {
      const simPaymentId = 'pay_sim_' + Math.random().toString(36).substring(2, 10).toUpperCase();
      await completeOrderPlacement(
        orderId, firstName, lastName, phone, email, address, city, pincode,
        'Razorpay Online (' + simPaymentId + ')',
        cart, shippingFee, simPaymentId, null
      );
      return;
    } else {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Confirm & Place Order';
      }
      alert('Razorpay gateway is not accessible. Please ensure you are connected to the internet.');
      return;
    }
  }

  // Complete COD placement
  await completeOrderPlacement(orderId, firstName, lastName, phone, email, address, city, pincode, 'Cash on Delivery (COD)', cart, shippingFee, null, null);
}

async function completeOrderPlacement(orderId, firstName, lastName, phone, email, address, city, pincode, paymentMethod, cart, shippingFee, razorpayPaymentId = null, razorpayOrderId = null) {
  const submitBtn = document.getElementById('checkout-submit') || document.getElementById('place-order-btn') || document.querySelector('button[type="submit"]');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Processing Order...';
  }

  const customerName = (firstName + ' ' + lastName).trim();
  const fullAddress = `${address}${city ? ', ' + city : ''}${pincode ? ' - ' + pincode : ''}`;
  const coupon = getActiveCouponDetails();
  const isPaid = paymentMethod.toLowerCase().includes('razorpay');

  // 1. Compute bill breakdown with coupon and shipping
  let subtotal = 0;
  cart.forEach(item => {
    const prod = (typeof PRODUCTS !== 'undefined' && PRODUCTS[item.id]) ? PRODUCTS[item.id] : null;
    const price = prod ? prod.price : (item.price || 1599);
    subtotal += price * item.qty;
  });

  const { discountAmount } = computeCheckoutCouponDiscount(coupon, subtotal);
  const finalShipping = (shippingFee != null) ? Number(shippingFee) : getShippingFee(subtotal);
  const finalTotal = Math.max(0, subtotal - discountAmount + finalShipping);

  // 2. Persist order directly into backend database (/api/orders)
  let assignedOrderId = orderId;
  let serverTotal = finalTotal;
  const purchaseMetaEventId = `odd_Purchase_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  try {
    const serverPayload = {
      customer: customerName,
      email: email,
      phone: phone,
      address: fullAddress,
      items: cart.map(it => ({
        sku: ID_TO_SKU[it.id] || it.id,
        id: it.id,
        qty: Number(it.qty) || 1
      })),
      paymentMethod: paymentMethod,
      couponCode: coupon ? coupon.code : null,
      razorpayOrderId: razorpayOrderId || null,
      razorpayPaymentId: razorpayPaymentId || null,
      metaEventId: purchaseMetaEventId,
      eventSourceUrl: window.location.href
    };

    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(serverPayload)
    });

    const resData = await res.json().catch(() => ({}));

    if (!res.ok) {
      const errMsg = resData.error || 'Failed to place order on server.';
      alert('Order Placement Error: ' + errMsg);
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Confirm & Place Order';
      }
      _orderInProgress = false;
      return;
    }

    if (resData.orderId) {
      assignedOrderId = resData.orderId;
    }
    if (resData.totalAmount != null) {
      serverTotal = resData.totalAmount;
    }
  } catch (netErr) {
    console.error('Backend /api/orders sync encountered network issue:', netErr);
    alert('We could not establish a connection to the store server to finalize your order. Please check your internet connection and try again.');
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Confirm & Place Order';
    }
    _orderInProgress = false;
      return;
  }

  // 3. Deduct Inventory from odd_admin_inventory (storefront local sync)
  const inv = getLiveInventory();
  cart.forEach(item => {
    const sku = ID_TO_SKU[item.id] || item.id;
    if (inv[sku]) {
      inv[sku].stock = Math.max(0, Number(inv[sku].stock) - item.qty);
      inv[sku].updated = new Date().toISOString().replace('T', ' ').substring(0, 16);
    }
  });
  localStorage.setItem('odd_admin_inventory', JSON.stringify(inv));

  try {
    window.dispatchEvent(new CustomEvent('odd:inventory-updated', { detail: inv }));
  } catch (e) {}

  // 4. Record coupon usage linked to customer email
  if (coupon && coupon.code) {
    try {
      const usages = JSON.parse(localStorage.getItem('odd_coupon_usages') || '[]');
      usages.unshift({
        coupon: coupon.code,
        email: email || 'guest@oddperfume.com',
        phone: phone || '',
        orderId: assignedOrderId,
        discount: discountAmount,
        date: new Date().toISOString()
      });
      localStorage.setItem('odd_coupon_usages', JSON.stringify(usages));
    } catch (e) {}
  }

  // 5. Save Order to odd_orders in localStorage
  const existingOrders = JSON.parse(localStorage.getItem('odd_orders') || '[]');

  const newOrder = {
    id: assignedOrderId,
    date: new Date().toISOString(),
    customer: customerName,
    phone: phone,
    email: email,
    address: fullAddress,
    items: cart.map(it => {
      const prod = (typeof PRODUCTS !== 'undefined' && PRODUCTS[it.id]) ? PRODUCTS[it.id] : null;
      const sku = ID_TO_SKU[it.id] || it.id;
      return {
        id: it.id,
        sku: sku,
        name: prod ? prod.name : (it.name || it.id),
        qty: Number(it.qty) || 1,
        price: prod ? prod.price : (it.price || 1599)
      };
    }),
    subtotal: subtotal,
    coupon: coupon ? coupon.code : null,
    discount: discountAmount,
    shipping: finalShipping,
    total: serverTotal,
    amount: serverTotal,
    status: 'Confirmed',
    paymentMethod: paymentMethod,
    paymentStatus: isPaid ? 'Paid' : 'Payment pending',
    gateway: isPaid ? 'Razorpay Live' : 'Cash on Delivery (COD)',
    razorpayPaymentId: razorpayPaymentId || (isPaid ? (paymentMethod.match(/pay_[a-zA-Z0-9]+/)?.[0] || null) : null),
    stockDeducted: true,
    createdAt: new Date().toISOString()
  };

  existingOrders.unshift(newOrder);
  localStorage.setItem('odd_orders', JSON.stringify(existingOrders));

  // 6. Clear Cart and Applied Coupon
  localStorage.setItem('odd_cart', '[]');
  if (typeof cartState !== 'undefined') cartState.length = 0;
  if (typeof saveAppliedCouponState === 'function') {
    saveAppliedCouponState(null);
  } else {
    localStorage.removeItem('odd_coupon');
    localStorage.removeItem('odd_coupon_code');
    localStorage.removeItem('odd_coupon_discount');
    localStorage.removeItem('odd_coupon_meta');
  }
  if (typeof updateCartUI === 'function') updateCartUI();

  // 7. Success UI Feedback & Redirect
  if (typeof window.fbq === 'function') {
    const purchaseContents = cart.map(it => {
      const prod = (typeof PRODUCTS !== 'undefined' && PRODUCTS[it.id]) ? PRODUCTS[it.id] : null;
      const itemPrice = prod ? Number(prod.price) : (Number(it.price) || 0);
      return {
        id: it.id,
        quantity: Number(it.qty) || 1,
        item_price: itemPrice
      };
    });
    const purchaseNumItems = cart.reduce((sum, it) => sum + (Number(it.qty) || 1), 0);
    window.fbq('track', 'Purchase', {
      transaction_id: assignedOrderId,
      value: Number(serverTotal) || 0,
      currency: 'INR',
      content_type: 'product',
      content_ids: cart.map(it => it.id),
      contents: purchaseContents,
      num_items: purchaseNumItems
    }, { eventID: purchaseMetaEventId });
  }
  const stepChk = document.getElementById('flow-step-checkout');
  const stepConf = document.getElementById('flow-step-confirm');
  if (stepChk) {
    stepChk.classList.remove('is-active');
    stepChk.classList.add('is-done');
  }
  if (stepConf) stepConf.classList.add('is-active');
  alert(`Order Confirmed! Order ID: ${assignedOrderId}\nPayment: ${paymentMethod}\nShipping: ₹${finalShipping}\nTotal Payable: ₹${serverTotal.toLocaleString('en-IN')}\nThank you for shopping with ODD Perfume.`);
  _orderInProgress = false;
  window.location.href = 'order-tracking.html?orderId=' + encodeURIComponent(assignedOrderId);
}

function normalizeIndianPhone(raw) {
  let digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits;
}

function isValidIndianPhone(raw) {
  const digits = normalizeIndianPhone(raw);
  if (digits.length !== 10) {
    return {
      valid: false,
      normalized: digits,
      message: `Enter a valid 10-digit mobile number (${digits.length}/10 digits).`
    };
  }
  return {
    valid: true,
    normalized: digits,
    message: 'Verified 10-digit mobile number'
  };
}

function isValidCheckoutEmail(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed || !trimmed.includes('@')) {
    return { valid: false, message: 'Email address must include @ and a valid domain.' };
  }
  const ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
  if (!ok) {
    return { valid: false, message: 'Please enter a valid email address (e.g. name@domain.com).' };
  }
  return { valid: true, message: 'Verified email format' };
}

function setFieldValidationState(inputId, hintId, isValid, message) {
  const input = document.getElementById(inputId);
  const hint = document.getElementById(hintId);
  if (input) {
    input.classList.toggle('is-valid', Boolean(isValid));
    input.classList.toggle('is-error', isValid === false);
  }
  if (hint) {
    hint.textContent = message || '';
    hint.className = 'chk-field-hint' + (isValid === true ? ' is-valid' : (isValid === false ? ' is-error' : ''));
  }
}

const BUILTIN_GEO_HUBS = [
  { area: 'Mahim', city: 'Mumbai', state: 'Maharashtra', pincode: '400016', keywords: 'mahim shitla devi shitala devi lady jamshedji lj road cadell road mumbai' },
  { area: 'Dadar', city: 'Mumbai', state: 'Maharashtra', pincode: '400014', keywords: 'dadar shivaji park tilak bridge mumbai' },
  { area: 'Matunga', city: 'Mumbai', state: 'Maharashtra', pincode: '400019', keywords: 'matunga kings circle five gardens mumbai' },
  { area: 'Wadala', city: 'Mumbai', state: 'Maharashtra', pincode: '400037', keywords: 'wadala antop hill kokri agar mumbai' },
  { area: 'Bandra East', city: 'Mumbai', state: 'Maharashtra', pincode: '400051', keywords: 'bandra east bkc kherwadi mumbai' },
  { area: 'Juhu', city: 'Mumbai', state: 'Maharashtra', pincode: '400049', keywords: 'juhu tara road vile parle west mumbai' },
  { area: 'Colaba', city: 'Mumbai', state: 'Maharashtra', pincode: '400005', keywords: 'colaba cuffe parade fort gateway mumbai' },
  { area: 'Andheri West', city: 'Mumbai', state: 'Maharashtra', pincode: '400053', keywords: 'andheri west lokhandwala versova mumbai' },
  { area: 'Andheri East', city: 'Mumbai', state: 'Maharashtra', pincode: '400069', keywords: 'andheri east chakala marol sahar mumbai' },
  { area: 'Bandra West', city: 'Mumbai', state: 'Maharashtra', pincode: '400050', keywords: 'bandra west pali hill carter road mumbai' },
  { area: 'Lower Parel', city: 'Mumbai', state: 'Maharashtra', pincode: '400013', keywords: 'lower parel worli peninsula mumbai' },
  { area: 'Powai', city: 'Mumbai', state: 'Maharashtra', pincode: '400076', keywords: 'powai hiranandani chandivali mumbai' },
  { area: 'Thane West', city: 'Thane', state: 'Maharashtra', pincode: '400601', keywords: 'thane west ghodbunder naupada' },
  { area: 'Vashi', city: 'Navi Mumbai', state: 'Maharashtra', pincode: '400703', keywords: 'vashi navi mumbai sector 17 palm beach' },
  { area: 'Koregaon Park', city: 'Pune', state: 'Maharashtra', pincode: '411001', keywords: 'koregaon park kp camp pune' },
  { area: 'Baner', city: 'Pune', state: 'Maharashtra', pincode: '411045', keywords: 'baner balewadi pashan pune' },
  { area: 'Connaught Place', city: 'New Delhi', state: 'Delhi', pincode: '110001', keywords: 'connaught place cp central delhi new delhi' },
  { area: 'South Extension', city: 'New Delhi', state: 'Delhi', pincode: '110049', keywords: 'south ex defence colony hauz khas delhi' },
  { area: 'DLF Cyber City', city: 'Gurugram', state: 'Haryana', pincode: '122002', keywords: 'gurugram gurgaon dlf phase cyber city' },
  { area: 'Sector 18', city: 'Noida', state: 'Uttar Pradesh', pincode: '201301', keywords: 'noida sector 18 atta film city' },
  { area: 'Koramangala', city: 'Bengaluru', state: 'Karnataka', pincode: '560034', keywords: 'koramangala bangalore bengaluru 4th block' },
  { area: 'Indiranagar', city: 'Bengaluru', state: 'Karnataka', pincode: '560038', keywords: 'indiranagar bangalore bengaluru 100 feet road' },
  { area: 'Whitefield', city: 'Bengaluru', state: 'Karnataka', pincode: '560066', keywords: 'whitefield itpl bangalore bengaluru' },
  { area: 'Banjara Hills', city: 'Hyderabad', state: 'Telangana', pincode: '500034', keywords: 'banjara hills jubilee hills hyderabad' },
  { area: 'Gachibowli', city: 'Hyderabad', state: 'Telangana', pincode: '500032', keywords: 'gachibowli hitech city madhapur hyderabad' },
  { area: 'T. Nagar', city: 'Chennai', state: 'Tamil Nadu', pincode: '600017', keywords: 't nagar thyagaraya nagar chennai' },
  { area: 'Adyar', city: 'Chennai', state: 'Tamil Nadu', pincode: '600020', keywords: 'adyar besant nagar chennai' },
  { area: 'Park Street', city: 'Kolkata', state: 'West Bengal', pincode: '700016', keywords: 'park street camac street kolkata' },
  { area: 'Salt Lake', city: 'Kolkata', state: 'West Bengal', pincode: '700091', keywords: 'salt lake bidhannagar sector v kolkata' },
  { area: 'Navrangpura', city: 'Ahmedabad', state: 'Gujarat', pincode: '380009', keywords: 'navrangpura cg road satellite ahmedabad' },
  { area: 'Adajan', city: 'Surat', state: 'Gujarat', pincode: '395009', keywords: 'adajan vesu pal surat' },
  { area: 'Malviya Nagar', city: 'Jaipur', state: 'Rajasthan', pincode: '302017', keywords: 'malviya nagar vaishali nagar jaipur' },
  { area: 'Sector 17', city: 'Chandigarh', state: 'Chandigarh', pincode: '160017', keywords: 'sector 17 chandigarh mohali' },
  { area: 'Gomti Nagar', city: 'Lucknow', state: 'Uttar Pradesh', pincode: '226010', keywords: 'gomti nagar hazratganj lucknow' },
  { area: 'Edappally', city: 'Kochi', state: 'Kerala', pincode: '682024', keywords: 'edappally mg road kochi ernakulam' }
];

const _geoLookupCache = new Map();

const GEO_STOPWORDS = new Set([
  'flat', 'room', 'floor', 'flr', 'building', 'bldg', 'apt', 'apartment',
  'road', 'rd', 'street', 'st', 'lane', 'ln', 'near', 'nr', 'opp', 'opposite',
  'behind', 'next', 'beside', 'wing', 'house', 'plot', 'shop', 'office', 'no', 'the'
]);

function extractGeoSearchKeyword(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const pinMatch = s.match(/\b\d{3,6}\b/);
  if (pinMatch && /^\d{6}$/.test(pinMatch[0])) return pinMatch[0];
  const tokens = s
    .split(/[\s,./-]+/)
    .map(t => t.trim())
    .filter(t => t.length >= 2 && !/^\d+$/.test(t) && !GEO_STOPWORDS.has(t.toLowerCase()));
  if (!tokens.length) return pinMatch ? pinMatch[0] : s;
  return tokens[tokens.length - 1];
}

function matchLocalGeoHubs(query) {
  const q = String(query || '').trim().toLowerCase();
  if (q.length < 2) return [];
  const tokens = q
    .split(/[\s,./-]+/)
    .map(t => t.trim())
    .filter(t => t.length >= 2 && !GEO_STOPWORDS.has(t));

  const scored = [];
  for (const item of BUILTIN_GEO_HUBS) {
    const areaL = item.area.toLowerCase();
    const cityL = item.city.toLowerCase();
    const stateL = item.state.toLowerCase();
    let score = 0;
    if (item.pincode === q) score = 100;
    else if (item.pincode.startsWith(q)) score = 90;
    else if (areaL.startsWith(q) || cityL.startsWith(q)) score = 80;
    else if (areaL.includes(q) || cityL.includes(q) || item.keywords.includes(q)) score = 60;
    else {
      for (let i = tokens.length - 1; i >= 0; i--) {
        const tok = tokens[i];
        if (item.pincode.startsWith(tok) || areaL.includes(tok) || cityL.includes(tok) || item.keywords.includes(tok) || stateL.includes(tok)) {
          score = Math.max(score, i === tokens.length - 1 ? 50 : 35);
        }
      }
    }
    if (score > 0) scored.push({ item, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 6).map(s => s.item);
}

function inferIndianCityFromPincode(pincode) {
  const p = String(pincode || '').trim();
  if (!/^\d{6}$/.test(p)) return '';
  if (p.startsWith('4006')) return 'Thane';
  if (p.startsWith('4007')) return 'Navi Mumbai';
  if (p.startsWith('400')) return 'Mumbai';
  if (p.startsWith('411')) return 'Pune';
  if (p.startsWith('110')) return 'New Delhi';
  if (p.startsWith('122')) return 'Gurugram';
  if (p.startsWith('2013')) return 'Noida';
  if (p.startsWith('560')) return 'Bengaluru';
  if (p.startsWith('500')) return 'Hyderabad';
  if (p.startsWith('600')) return 'Chennai';
  if (p.startsWith('700')) return 'Kolkata';
  if (p.startsWith('380')) return 'Ahmedabad';
  if (p.startsWith('395')) return 'Surat';
  if (p.startsWith('302')) return 'Jaipur';
  if (p.startsWith('160')) return 'Chandigarh';
  if (p.startsWith('226')) return 'Lucknow';
  if (p.startsWith('682')) return 'Kochi';
  return '';
}

async function fetchPostalSuggestions(query) {
  const q = String(query || '').trim();
  if (!q) return [];
  const cacheKey = q.toLowerCase();
  if (_geoLookupCache.has(cacheKey)) return _geoLookupCache.get(cacheKey);

  const localHits = matchLocalGeoHubs(q);
  const isSixPin = /^\d{6}$/.test(q);
  const isTextKeyword = !/^\d+$/.test(q) && q.length >= 3;
  if (!isSixPin && !isTextKeyword) return localHits;

  const seen = new Set();
  const combined = [];
  const pushHit = (hit) => {
    if (!hit || !hit.area || !hit.city || !/^\d{6}$/.test(String(hit.pincode || ''))) return;
    const key = `${hit.area}|${hit.street || ''}|${hit.pincode}`.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    combined.push(hit);
  };

  try {
    if (isSixPin) {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 3500) : null;
      const res = await fetch(`https://api.postalpincode.in/pincode/${encodeURIComponent(q)}`, ctrl ? { signal: ctrl.signal } : undefined);
      if (timer) clearTimeout(timer);
      if (res && res.ok) {
        const json = await res.json();
        const offices = Array.isArray(json) && json[0]?.Status === 'Success' && Array.isArray(json[0].PostOffice)
          ? json[0].PostOffice
          : [];
        for (const po of offices) {
          pushHit({
            area: String(po.Name || '').trim(),
            city: String(po.District || po.Division || po.Block || inferIndianCityFromPincode(q) || '').trim(),
            state: String(po.State || '').trim(),
            pincode: String(po.Pincode || '').trim()
          });
          if (combined.length >= 6) break;
        }
      }
    } else {
      // Query Photon OpenStreetMap Maps Geocoder first for real streets, landmarks & areas in India
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 3800) : null;
      const photonQuery = /\bindia\b/i.test(q) ? q : `${q}, India`;
      const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(photonQuery)}&limit=8&lang=en`;
      const res = await fetch(photonUrl, ctrl ? { signal: ctrl.signal } : undefined);
      if (timer) clearTimeout(timer);
      if (res && res.ok) {
        const json = await res.json();
        const features = Array.isArray(json?.features) ? json.features : [];
        for (const f of features) {
          const p = f?.properties || {};
          if (p.countrycode && String(p.countrycode).toUpperCase() !== 'IN') continue;
          if (p.country && String(p.country).toLowerCase() !== 'india') continue;
          const pincode = String(p.postcode || '').replace(/\D/g, '').slice(0, 6);
          if (!/^\d{6}$/.test(pincode)) continue;
          const rawCity = String(p.city || p.town || p.village || '').trim();
          const districtOrWard = String(p.district || p.county || '').trim();
          const cleanDistrict = /\bward\b/i.test(districtOrWard) ? '' : districtOrWard;
          const city = rawCity || inferIndianCityFromPincode(pincode) || cleanDistrict || String(p.state || '').trim();
          const street = String(p.street || '').trim();
          const name = String(p.name || p.locality || street || '').trim();
          const areaLabel = street && name && !name.toLowerCase().includes(street.toLowerCase())
            ? `${name}, ${street}`
            : (name || street);
          pushHit({
            area: areaLabel,
            street,
            city,
            state: String(p.state || '').trim(),
            pincode
          });
          if (combined.length >= 6) break;
        }
      }

      // Fallback to India Post postoffice search only if Photon returned nothing
      if (!combined.length && !localHits.length) {
        const kw = extractGeoSearchKeyword(q);
        if (kw && kw.length >= 3) {
          const ctrl2 = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const timer2 = ctrl2 ? setTimeout(() => ctrl2.abort(), 3200) : null;
          const res2 = await fetch(`https://api.postalpincode.in/postoffice/${encodeURIComponent(kw)}`, ctrl2 ? { signal: ctrl2.signal } : undefined);
          if (timer2) clearTimeout(timer2);
          if (res2 && res2.ok) {
            const json2 = await res2.json();
            const offices2 = Array.isArray(json2) && json2[0]?.Status === 'Success' && Array.isArray(json2[0].PostOffice)
              ? json2[0].PostOffice
              : [];
            for (const po of offices2) {
              pushHit({
                area: String(po.Name || '').trim(),
                city: String(po.District || po.Division || po.Block || '').trim(),
                state: String(po.State || '').trim(),
                pincode: String(po.Pincode || '').trim()
              });
              if (combined.length >= 6) break;
            }
          }
        }
      }
    }
  } catch (_) {}

  for (const h of localHits) {
    if (combined.length >= 6) break;
    pushHit(h);
  }
  const finalHits = combined.length ? combined : localHits;
  _geoLookupCache.set(cacheKey, finalHits);
  return finalHits;
}

function updateDeliveryAddressPreview() {
  const box = document.getElementById('chk-delivery-preview');
  if (!box) return;
  const addr = (document.getElementById('chk-address')?.value || '').trim();
  const city = (document.getElementById('chk-city')?.value || '').trim();
  const pin = (document.getElementById('chk-pincode')?.value || '').trim();
  if (!addr && !city && !pin) {
    box.hidden = true;
    return;
  }
  const locationTail = [city, pin].filter(Boolean).join(' — ');
  const fullLine = [addr, locationTail].filter(Boolean).join(', ');
  box.innerHTML = `<strong>Delivery Address &amp; Pincode</strong><span>${checkoutEscape(fullLine)}</span>`;
  box.hidden = false;
}

function initCheckoutLiveValidationAndGeo() {
  const phoneEl = document.getElementById('chk-phone');
  const emailEl = document.getElementById('chk-email');
  const addrEl = document.getElementById('chk-address');
  const cityEl = document.getElementById('chk-city');
  const pinEl = document.getElementById('chk-pincode');
  const suggestBox = document.getElementById('chk-geo-suggestions');

  if (phoneEl) {
    const syncPhone = (showIncompleteError) => {
      const val = phoneEl.value.trim();
      if (!val) {
        setFieldValidationState('chk-phone', 'chk-phone-hint', null, '');
        return;
      }
      const res = isValidIndianPhone(val);
      if (res.valid) {
        if (phoneEl.value.trim() !== res.normalized) phoneEl.value = res.normalized;
        setFieldValidationState('chk-phone', 'chk-phone-hint', true, res.message);
      } else if (showIncompleteError || normalizeIndianPhone(val).length > 10) {
        setFieldValidationState('chk-phone', 'chk-phone-hint', false, res.message);
      } else {
        setFieldValidationState('chk-phone', 'chk-phone-hint', null, `${normalizeIndianPhone(val).length}/10 digits`);
      }
    };
    phoneEl.addEventListener('input', () => syncPhone(false));
    phoneEl.addEventListener('blur', () => syncPhone(true));
    if (phoneEl.value.trim()) syncPhone(false);
  }

  if (emailEl) {
    const syncEmail = (showEmptyOrInvalid) => {
      const val = emailEl.value.trim();
      if (!val) {
        setFieldValidationState('chk-email', 'chk-email-hint', null, '');
        return;
      }
      const res = isValidCheckoutEmail(val);
      if (res.valid) setFieldValidationState('chk-email', 'chk-email-hint', true, res.message);
      else if (showEmptyOrInvalid) setFieldValidationState('chk-email', 'chk-email-hint', false, res.message);
      else setFieldValidationState('chk-email', 'chk-email-hint', null, 'Include @ and domain (e.g. name@gmail.com)');
    };
    emailEl.addEventListener('input', () => syncEmail(false));
    emailEl.addEventListener('blur', () => syncEmail(true));
    if (emailEl.value.trim()) syncEmail(false);
  }

  let geoTimer = null;
  const hideGeo = () => {
    if (suggestBox) suggestBox.hidden = true;
  };

  const renderGeoSuggestions = (items, queryLabel) => {
    if (!suggestBox) return;
    if (!items.length) {
      suggestBox.hidden = true;
      return;
    }
    suggestBox.innerHTML =
      `<div class="chk-geo-header">Matching Areas &amp; Pincodes (${checkoutEscape(queryLabel)})</div>` +
      items.map((item, idx) => `
        <button type="button" class="chk-geo-item" data-geo-idx="${idx}" role="option">
          <span class="chk-geo-item-main">
            <strong>${checkoutEscape(item.area)}</strong>
            <span>${checkoutEscape(item.city)}${item.state ? `, ${checkoutEscape(item.state)}` : ''}</span>
          </span>
          <span class="chk-geo-pin-pill">${checkoutEscape(item.pincode)}</span>
        </button>
      `).join('');
    suggestBox.hidden = false;

    suggestBox.querySelectorAll('.chk-geo-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const picked = items[Number(btn.dataset.geoIdx)];
        if (!picked) return;
        if (cityEl) cityEl.value = picked.city;
        if (pinEl) pinEl.value = picked.pincode;
        if (addrEl) {
          const cur = addrEl.value.trim();
          const areaLower = picked.area.toLowerCase();
          if (!cur) addrEl.value = picked.area;
          else if (!cur.toLowerCase().includes(areaLower)) {
            addrEl.value = cur.length < 18 && !/\d/.test(cur) ? picked.area : `${cur}, ${picked.area}`;
          }
        }
        hideGeo();
        updateDeliveryAddressPreview();
        if (typeof showToast === 'function') showToast(`Selected ${picked.area}, ${picked.city} (${picked.pincode})`);
      });
    });
  };

  const triggerGeoLookup = (rawQuery) => {
    const q = String(rawQuery || '').trim();
    clearTimeout(geoTimer);
    if (q.length < 2) {
      hideGeo();
      return;
    }
    const immediate = matchLocalGeoHubs(q);
    if (immediate.length) {
      renderGeoSuggestions(immediate, q);
    } else if (suggestBox && q.length >= 3) {
      suggestBox.innerHTML = `<div class="chk-geo-header">Searching areas &amp; pincodes for "${checkoutEscape(q)}"...</div>`;
      suggestBox.hidden = false;
    }
    geoTimer = setTimeout(async () => {
      const results = await fetchPostalSuggestions(q);
      renderGeoSuggestions(results, q);
    }, 220);
  };

  [addrEl, cityEl, pinEl].forEach(el => {
    if (!el) return;
    const handleGeoInput = () => {
      updateDeliveryAddressPreview();
      if (el === pinEl) {
        el.value = el.value.replace(/\D/g, '').slice(0, 6);
        if (el.value.length >= 2) triggerGeoLookup(el.value);
        else hideGeo();
      } else if (el === cityEl) {
        triggerGeoLookup(el.value);
      } else if (el === addrEl) {
        const rawAddr = el.value.trim();
        const pinInAddr = rawAddr.match(/\b\d{6}\b/);
        triggerGeoLookup(pinInAddr ? pinInAddr[0] : rawAddr);
      }
    };
    el.addEventListener('input', handleGeoInput);
    el.addEventListener('focus', () => {
      if (el.value.trim().length >= 2) handleGeoInput();
    });
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.chk-shipping-location-wrap')) hideGeo();
  });

  updateDeliveryAddressPreview();
}

document.addEventListener('DOMContentLoaded', () => {
  initCustomerCheckoutSession();
  initCheckoutLiveValidationAndGeo();
  renderCheckoutSummary();

  const chkCouponInput = document.getElementById('chk-coupon-input');
  if (chkCouponInput && !chkCouponInput.dataset.enterBound) {
    chkCouponInput.dataset.enterBound = 'true';
    chkCouponInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyCheckoutCoupon();
      }
    });
  }

  // Meta Pixel + CAPI InitiateCheckout event on checkout page load
  try {
    const checkoutCart = JSON.parse(localStorage.getItem('odd_cart') || '[]');
    if (Array.isArray(checkoutCart) && checkoutCart.length > 0) {
      let checkoutVal = 0;
      let checkoutItems = 0;
      const checkoutContents = checkoutCart.map(it => {
        const prod = (typeof PRODUCTS !== 'undefined' && PRODUCTS[it.id]) ? PRODUCTS[it.id] : null;
        const avail = (typeof getProductAvailability === 'function') ? getProductAvailability(it.id) : null;
        const unitPrice = Number((avail && avail.price) || (prod && prod.price) || it.price || 0);
        const qty = Number(it.qty) || 1;
        checkoutVal += unitPrice * qty;
        checkoutItems += qty;
        return { id: it.id, quantity: qty, item_price: unitPrice };
      });
      const icPayload = {
        content_ids: checkoutCart.map(it => it.id),
        contents: checkoutContents,
        num_items: checkoutItems,
        value: checkoutVal,
        currency: 'INR'
      };
      if (typeof window.trackMetaFunnelEvent === 'function') {
        window.trackMetaFunnelEvent('InitiateCheckout', icPayload);
      } else if (typeof window.fbq === 'function') {
        window.fbq('track', 'InitiateCheckout', icPayload);
      }
    }
  } catch (_) {}

  // Form submission handled by inline onsubmit in checkout.html (no duplicate listener)
});


// Keep checkout summary synchronized whenever cart changes in drawer or other tabs
document.addEventListener('odd:cart-updated', () => {
  if (typeof renderCheckoutSummary === 'function') {
    renderCheckoutSummary();
  }
});
