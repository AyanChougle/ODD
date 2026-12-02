function closeLaunchBanner() {
  const banner = document.getElementById("launch-banner");
  if (banner) banner.style.display = "none";
  sessionStorage.setItem("odd_hide_banner", "true");
}

function closeCartDrawer() {
  const backdrop = document.getElementById("cart-backdrop");
  const drawer = document.getElementById("cart-drawer");
  if (backdrop) backdrop.classList.remove("open");
  if (drawer) drawer.classList.remove("open");
  document.body.classList.remove("drawer-open");
}

/* ==========================================================================
   ODD Perfume — Shared Global JavaScript Engine
   Handles: Cart persistence, drawer state, header timer, search modal, toasts
   ========================================================================== */

const PRODUCTS = {
  phantom: {
    id: "phantom",
    name: "Phantom",
    fullName: "ODD Phantom",
    tagline: "Unseen. Unforgotten. Undeniable.",
    price: 1999,
    originalPrice: null,
    notes: "Oud · Saffron · Benzoin",
    bottleImage: "Phantom-lifestyle.webp",
    carouselImage: "Phantom Single bottle.webp",
    notesList: ["Oud", "Saffron", "Benzoin"],
    intensity: "5/5",
    warmth: "5/5",
    freshness: "1/5",
    sweetness: "3/5",
    occasion: "Late nights, formal dinners, winter evenings",
    themeColor: "#E6C27A",
    bgColor: "#110E0A",
    textColor: "#000000",
  },
  lucid: {
    id: "lucid",
    name: "Lucid",
    fullName: "ODD Lucid",
    tagline: "Clear Mind. Sharp Presence.",
    price: 1599,
    originalPrice: null,
    notes: "Vanilla · Birch · Black pepper",
    bottleImage: "Lucid-lifestyle.webp",
    carouselImage: "Lucid single bottle.webp",
    notesList: ["Vanilla", "Birch", "Black pepper"],
    intensity: "4/5",
    warmth: "2/5",
    freshness: "4/5",
    sweetness: "3/5",
    occasion: "Office, daytime meetings, summer",
    themeColor: "#7AE6B2",
    bgColor: "#0A110E",
    textColor: "#000000",
  },
  "first-move": {
    id: "first-move",
    name: "First Move",
    fullName: "ODD First Move",
    tagline: "Make your presence felt instantly.",
    price: 1899,
    originalPrice: null,
    notes: "Bergamot · Ginger · Amber",
    bottleImage: "First Move-lifestyle.webp",
    carouselImage: "First Move single bottle.webp",
    notesList: ["Bergamot", "Ginger", "Amber"],
    intensity: "3/5",
    warmth: "2/5",
    freshness: "5/5",
    sweetness: "1/5",
    occasion: "Dates, evenings out, anytime you need confidence",
    themeColor: "#E67A7A",
    bgColor: "#110A0A",
    textColor: "#ffffff",
  },
  hamper: {
    id: "hamper",
    name: "The Trio Gift Hamper",
    fullName: "ODD Trio Gift Hamper",
    tagline: "The Complete Trio. Ready to Gift.",
    price: 4999,
    originalPrice: null,
    notes: "Phantom · Lucid · First Move (3 × 100ml)",
    bottleImage: "Trio Gift Hamper.webp",
    carouselImage: "Trio Gift Hamper.webp",
    notesList: ["Phantom 100ml", "Lucid 100ml", "First Move 100ml"],
    intensity: "Full Wardrobe",
    warmth: "Versatile",
    freshness: "Day & Night",
    sweetness: "Balanced",
    occasion: "Luxury gifting, celebrations, collectors, every mood",
    themeColor: "#C57B48",
    bgColor: "#141110",
    textColor: "#ffffff",
  },
};

function readStorageJSON(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value == null ? fallback : value;
  } catch {
    return fallback;
  }
}

// Hydrate PRODUCTS and STORE_INVENTORY immediately from database & admin storage cache to eliminate any price discrepancy
try {
  const skuMap = {
    "ODD-PH-001": "phantom",
    "ODD-LC-003": "lucid",
    "ODD-FM-002": "first-move",
    "ODD-HM-004": "hamper",
  };

  // 1. Live admin inventory cache (set when admin updates prices in dashboard)
  const adminInv = readStorageJSON("odd_admin_inventory", null);
  if (adminInv && typeof adminInv === "object") {
    Object.entries(adminInv).forEach(([key, item]) => {
      const pid = skuMap[key] || key;
      if (PRODUCTS[pid] && item && item.price) {
        const pNum = Number(item.price);
        // Guard: Do not downgrade authoritative prices with obsolete legacy local cache values
        if (
          (pid === "phantom" && pNum === 1599) ||
          (pid === "first-move" && pNum === 1599) ||
          (pid === "hamper" && pNum === 4797)
        ) {
          // Keep authoritative price
        } else if (!isNaN(pNum) && pNum > 0) {
          PRODUCTS[pid].price = pNum;
          if (item.originalPrice != null && Number(item.originalPrice) > pNum) {
            PRODUCTS[pid].originalPrice = Number(item.originalPrice);
          }
        }
      }
    });
  }

  // 2. Synchronous cache from live API products
  const cachedProducts = readStorageJSON("odd_live_products", null);
  if (cachedProducts && typeof cachedProducts === "object") {
    Object.keys(cachedProducts).forEach((pid) => {
      if (PRODUCTS[pid] && cachedProducts[pid].price) {
        const pNum = Number(cachedProducts[pid].price);
        if (
          (pid === "phantom" && pNum === 1599) ||
          (pid === "first-move" && pNum === 1599) ||
          (pid === "hamper" && pNum === 4797)
        ) {
          // Keep authoritative price
        } else if (!isNaN(pNum) && pNum > 0) {
          PRODUCTS[pid].price = pNum;
          PRODUCTS[pid].originalPrice =
            cachedProducts[pid].originalPrice &&
            Number(cachedProducts[pid].originalPrice) > pNum
              ? Number(cachedProducts[pid].originalPrice)
              : null;
        }
      }
    });
  }
} catch (e) {}

function normalizeCouponCode(code) {
  const cleaned = String(code || "")
    .trim()
    .toUpperCase();
  return cleaned || null;
}

let cartState = readStorageJSON("odd_cart", [])
  .filter(
    (item) =>
      item &&
      PRODUCTS[item.id] &&
      Number.isInteger(Number(item.qty)) &&
      Number(item.qty) > 0,
  )
  .map((item) => ({ id: item.id, qty: Number(item.qty) }));
let appliedCoupon = normalizeCouponCode(
  localStorage.getItem("odd_coupon") || localStorage.getItem("odd_coupon_code"),
);
let ACTIVE_COUPONS = (function hydrateInitialCoupons() {
  const local =
    readStorageJSON("odd_coupons", null) ||
    readStorageJSON("odd_admin_coupons", []);
  return Array.isArray(local)
    ? local.filter((c) => c && c.active !== false)
    : [];
})();
let STORE_STATE_FROM_SERVER = false;
let COUPONS_SYNCED_FROM_SERVER = false;
let STORE_INVENTORY = {
  phantom: {
    sku: "ODD-PH-001",
    stock: 240,
    price: PRODUCTS["phantom"]?.price || 1999,
  },
  lucid: {
    sku: "ODD-LC-003",
    stock: 180,
    price: PRODUCTS["lucid"]?.price || 1599,
  },
  "first-move": {
    sku: "ODD-FM-002",
    stock: 0,
    price: PRODUCTS["first-move"]?.price || 1899,
  },
  hamper: {
    sku: "ODD-HM-004",
    stock: 50,
    price: PRODUCTS["hamper"]?.price || 4999,
  },
};

// Immediate hydration of inventory stock from admin cache
try {
  const adminInv = readStorageJSON("odd_admin_inventory", null);
  if (adminInv && typeof adminInv === "object") {
    const skuMap = {
      "ODD-PH-001": "phantom",
      "ODD-LC-003": "lucid",
      "ODD-FM-002": "first-move",
      "ODD-HM-004": "hamper",
    };
    Object.entries(adminInv).forEach(([key, item]) => {
      const pid = skuMap[key] || key;
      if (STORE_INVENTORY[pid] && item) {
        if (item.stock != null)
          STORE_INVENTORY[pid].stock = Math.max(0, Number(item.stock));
        if (item.price != null && Number(item.price) > 0) {
          const pNum = Number(item.price);
          if (
            (pid === "phantom" && pNum === 1599) ||
            (pid === "first-move" && pNum === 1599) ||
            (pid === "hamper" && pNum === 4797)
          ) {
            // Keep authoritative price
          } else {
            STORE_INVENTORY[pid].price = pNum;
          }
        }
      }
    });
  }
} catch (e) {}

function getGlobalShippingConfig() {
  const fallback = { enabled: true, standardRate: 50, freeThreshold: 0 };
  const raw = readStorageJSON("odd_admin_shipping", null);
  if (raw && typeof raw === "object") {
    return {
      enabled: raw.enabled !== false,
      standardRate: Math.max(0, Number(raw.standardRate ?? 50) || 0),
      freeThreshold: Math.max(0, Number(raw.freeThreshold ?? 0) || 0),
    };
  }
  return fallback;
}

function getGlobalShippingFee(subtotal) {
  const cfg = getGlobalShippingConfig();
  if (!cfg.enabled) return 0;
  if (cfg.freeThreshold > 0 && Number(subtotal) >= cfg.freeThreshold) return 0;
  return cfg.standardRate;
}

function getCartSubtotal() {
  if (!Array.isArray(cartState)) return 0;
  return cartState.reduce((sum, item) => {
    const prod = PRODUCTS[item.id];
    if (!prod) return sum;
    const qty = Math.min(25, Math.max(0, Number(item.qty) || 0));
    if (qty <= 0) return sum;
    const availability = getProductAvailability(item.id);
    const price = Number(availability.price ?? prod.price) || 0;
    return sum + price * qty;
  }, 0);
}

function saveAppliedCouponState(couponData) {
  if (!couponData || !couponData.code) {
    appliedCoupon = null;
    localStorage.removeItem("odd_coupon");
    localStorage.removeItem("odd_coupon_code");
    localStorage.removeItem("odd_coupon_discount");
    localStorage.removeItem("odd_coupon_meta");
    return;
  }
  const code = normalizeCouponCode(couponData.code);
  const discount = Math.max(
    0,
    Number(
      couponData.discount ??
        couponData.discountPercent ??
        couponData.discount_percent ??
        0,
    ),
  );
  const maxDiscount = Math.max(
    0,
    Number(couponData.maxDiscount ?? couponData.max_discount ?? 0),
  );
  const minSpend = Math.max(
    0,
    Number(couponData.minSpend ?? couponData.min_spend ?? 0),
  );
  appliedCoupon = code;
  localStorage.setItem("odd_coupon", code);
  localStorage.setItem("odd_coupon_code", code);
  localStorage.setItem("odd_coupon_discount", String(discount));
  localStorage.setItem(
    "odd_coupon_meta",
    JSON.stringify({ code, discount, maxDiscount, minSpend }),
  );
}

function resolveAppliedCoupon(subtotal) {
  const code = normalizeCouponCode(appliedCoupon);
  if (!code) {
    return {
      active: false,
      code: null,
      discountPercent: 0,
      discountAmount: 0,
      minSpend: 0,
      minSpendShortfall: 0,
    };
  }

  let record =
    ACTIVE_COUPONS.find(
      (c) => normalizeCouponCode(c.code) === code && c.active !== false,
    ) || null;
  if (!record) {
    const adminCoupons =
      readStorageJSON("odd_admin_coupons", null) ||
      readStorageJSON("odd_coupons", []);
    if (Array.isArray(adminCoupons)) {
      record =
        adminCoupons.find(
          (c) => normalizeCouponCode(c.code) === code && c.active !== false,
        ) || null;
    }
  }

  // If the server explicitly responded with the active coupon list and this code is no longer active, clear it
  if (!record && COUPONS_SYNCED_FROM_SERVER) {
    saveAppliedCouponState(null);
    return {
      active: false,
      code: null,
      discountPercent: 0,
      discountAmount: 0,
      minSpend: 0,
      minSpendShortfall: 0,
    };
  }

  // Before server sync finishes (or offline after validation), honor persisted validated coupon metadata
  if (!record) {
    const meta = readStorageJSON("odd_coupon_meta", null);
    const savedPct = Number(localStorage.getItem("odd_coupon_discount") || 0);
    if (
      meta &&
      normalizeCouponCode(meta.code) === code &&
      Number(meta.discount) > 0
    ) {
      record = meta;
    } else if (savedPct > 0) {
      record = { code, discount: savedPct, maxDiscount: 0, minSpend: 0 };
    } else if (COUPONS_SYNCED_FROM_SERVER) {
      saveAppliedCouponState(null);
      return {
        active: false,
        code: null,
        discountPercent: 0,
        discountAmount: 0,
        minSpend: 0,
        minSpendShortfall: 0,
      };
    } else {
      return {
        active: false,
        code: null,
        discountPercent: 0,
        discountAmount: 0,
        minSpend: 0,
        minSpendShortfall: 0,
      };
    }
  }

  const discountPercent = Math.max(
    0,
    Number(
      record.discount ?? record.discountPercent ?? record.discount_percent ?? 0,
    ),
  );
  const minSpend = Math.max(
    0,
    Number(record.minSpend ?? record.min_spend ?? 0),
  );
  const maxDiscount = Math.max(
    0,
    Number(record.maxDiscount ?? record.max_discount ?? 0),
  );
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);

  if (minSpend > 0 && safeSubtotal < minSpend) {
    return {
      active: true,
      code: normalizeCouponCode(record.code) || code,
      discountPercent,
      discountAmount: 0,
      minSpend,
      minSpendShortfall: minSpend - safeSubtotal,
    };
  }

  let discountAmount = Math.round(safeSubtotal * (discountPercent / 100));
  if (maxDiscount > 0 && discountAmount > maxDiscount) {
    discountAmount = maxDiscount;
  }

  return {
    active: true,
    code: normalizeCouponCode(record.code) || code,
    discountPercent,
    discountAmount,
    minSpend,
    minSpendShortfall: 0,
  };
}

// Function to synchronize all price tags, cards, CTA buttons, and modal elements
function syncAllPriceElementsUI() {
  // 1. Update all .product-detail-price[data-product] containers
  document
    .querySelectorAll(".product-detail-price[data-product]")
    .forEach((element) => {
      const pid = element.dataset.product;
      const product = PRODUCTS[pid];
      if (!product || !product.price) return;

      const currentPrice = Number(product.price);
      const originalPrice =
        product.originalPrice != null &&
        Number(product.originalPrice) > currentPrice
          ? Number(product.originalPrice)
          : null;

      if (originalPrice && originalPrice > currentPrice) {
        const discount = Math.round(
          ((originalPrice - currentPrice) / originalPrice) * 100,
        );
        if (discount >= 1) {
          element.innerHTML = `<span class="price-current">₹ ${currentPrice.toLocaleString("en-IN")}</span> <span class="price-original">₹ ${originalPrice.toLocaleString("en-IN")}</span> <span class="price-discount-pill">-${discount}%</span>`;
          return;
        }
      }

      // No discount set or originalPrice <= currentPrice:
      // Completely HIDE strikethrough and discount pill! Show ONLY the clean selling price.
      element.innerHTML = `<span class="price-current">₹ ${currentPrice.toLocaleString("en-IN")}</span>`;
    });

  // 2. Update Hero "Pick of the day" price on index.html
  const heroPickPrice = document.querySelector(".hero-pick-price");
  if (heroPickPrice) {
    const fmPrice = PRODUCTS["first-move"]?.price || 1599;
    heroPickPrice.innerHTML = `&#8377;${Number(fmPrice).toLocaleString("en-IN")}`;
  }

  // 3. Update "Add to Cart — ₹..." CTA buttons on product pages
  document.querySelectorAll(".product-add-btn").forEach((btn) => {
    let pid = btn.dataset.productBtn;
    if (!pid) {
      const path = (window.location.pathname || "").toLowerCase();
      if (path.includes("first-move")) pid = "first-move";
      else if (path.includes("lucid")) pid = "lucid";
      else if (path.includes("phantom")) pid = "phantom";
      else if (path.includes("hamper")) pid = "hamper";
    }
    if (pid && PRODUCTS[pid] && PRODUCTS[pid].price) {
      const stock = STORE_INVENTORY[pid]?.stock ?? 0;
      if (stock <= 0) {
        btn.innerHTML = "Out of Stock";
        btn.disabled = true;
      } else {
        btn.innerHTML = `Add to Cart &mdash; &#8377;${Number(PRODUCTS[pid].price).toLocaleString("en-IN")}`;
        btn.disabled = false;
      }
    }
  });

  // 4. Update related product cards on product pages
  document.querySelectorAll(".product-related-card").forEach((card) => {
    const href = (card.getAttribute("href") || "").toLowerCase();
    let pid = null;
    if (href.includes("first-move")) pid = "first-move";
    else if (href.includes("lucid")) pid = "lucid";
    else if (href.includes("phantom")) pid = "phantom";
    else if (href.includes("hamper")) pid = "hamper";
    if (pid && PRODUCTS[pid] && PRODUCTS[pid].price) {
      const bTag = card.querySelector("b");
      if (bTag) {
        bTag.textContent = `₹${Number(PRODUCTS[pid].price).toLocaleString("en-IN")} · Discover →`;
      }
    }
  });

  // 5. Update quiz button on find-your-scent.html
  const quizBtn = document.getElementById("quiz-add-btn");
  if (quizBtn) {
    const p = PRODUCTS["phantom"]?.price || 1599;
    quizBtn.textContent = `Add Match To Cart — ₹ ${Number(p).toLocaleString("en-IN")}`;
  }

  // 6. Update Quick View modal price if open
  const qvPrice = document.getElementById("qv-price");
  if (
    qvPrice &&
    typeof currentQvId !== "undefined" &&
    PRODUCTS[currentQvId] &&
    PRODUCTS[currentQvId].price
  ) {
    qvPrice.innerHTML = `&#8377; ${Number(PRODUCTS[currentQvId].price).toLocaleString("en-IN")}`;
  }
}
window.syncAllPriceElementsUI = syncAllPriceElementsUI;

// Sync live inventory, prices, coupons, banner, and shipping settings directly from authoritative backend
let isSyncingInventory = false;
let lastSyncTimestamp = 0;

async function syncInventoryFromApi() {
  if (isSyncingInventory) return;
  if (Date.now() - lastSyncTimestamp < 3000) return;
  isSyncingInventory = true;
  lastSyncTimestamp = Date.now();
  try {
    const [prodRes, coupRes, bannerRes, shipRes] = await Promise.all([
      fetch("/api/products").catch(() => null),
      fetch("/api/coupons/active").catch(() => null),
      fetch("/api/settings/banner").catch(() => null),
      fetch("/api/settings/shipping").catch(() => null),
    ]);

    if (prodRes && prodRes.ok) {
      const data = await prodRes.json();
      const products = Array.isArray(data.products)
        ? data.products
        : Array.isArray(data)
          ? data
          : [];
      products.forEach((p) => {
        const pid = p.id;
        const numPrice = Number(p.price);
        const numOrig =
          p.originalPrice != null && Number(p.originalPrice) > numPrice
            ? Number(p.originalPrice)
            : null;
        if (STORE_INVENTORY[pid]) {
          STORE_INVENTORY[pid].stock = Math.max(0, Number(p.stock));
          if (!isNaN(numPrice) && numPrice > 0)
            STORE_INVENTORY[pid].price = numPrice;
        }
        if (PRODUCTS[pid]) {
          if (!isNaN(numPrice) && numPrice > 0) {
            PRODUCTS[pid].price = numPrice;
            PRODUCTS[pid].originalPrice = numOrig;
          }
          if (p.soldCount != null) {
            PRODUCTS[pid].soldCount = Math.max(0, Number(p.soldCount) || 0);
          }
        }
      });
      if (data && typeof data.bestSellerId === "string" && data.bestSellerId) {
        window.__ODD_BEST_SELLER_ID = data.bestSellerId;
      }
      try {
        localStorage.setItem("odd_live_products", JSON.stringify(PRODUCTS));
        const inv = readStorageJSON("odd_admin_inventory", {}) || {};
        const skuMapInv = {
          phantom: "ODD-PH-001",
          lucid: "ODD-LC-003",
          "first-move": "ODD-FM-002",
          hamper: "ODD-HM-004",
        };
        products.forEach((p) => {
          const sku = p.sku || skuMapInv[p.id] || p.id;
          inv[sku] = {
            sku: sku,
            name: p.name,
            stock: Math.max(0, Number(p.stock)),
            price: Number(p.price),
          };
        });
        localStorage.setItem("odd_admin_inventory", JSON.stringify(inv));
      } catch (e) {}
      syncAllPriceElementsUI();
      if (typeof syncStockStatusUI === "function") syncStockStatusUI();
      if (typeof updateCartUI === "function") updateCartUI();
      if (typeof renderCheckoutSummary === "function") renderCheckoutSummary();
      try {
        window.dispatchEvent(
          new CustomEvent("odd:products-hydrated", {
            detail: { bestSellerId: window.__ODD_BEST_SELLER_ID || null, products },
          }),
        );
      } catch (e) {}
    }

    if (shipRes && shipRes.ok) {
      const sData = await shipRes.json().catch(() => null);
      if (sData && typeof sData === "object") {
        try {
          localStorage.setItem("odd_admin_shipping", JSON.stringify(sData));
        } catch (e) {}
      }
    }

    if (coupRes && coupRes.ok) {
      const cData = await coupRes.json();
      if (Array.isArray(cData.coupons)) {
        COUPONS_SYNCED_FROM_SERVER = true;
        ACTIVE_COUPONS = cData.coupons.filter((c) => c && c.active !== false);
        try {
          localStorage.setItem("odd_coupons", JSON.stringify(ACTIVE_COUPONS));
          if (appliedCoupon) {
            const matched = ACTIVE_COUPONS.find(
              (c) =>
                normalizeCouponCode(c.code) ===
                normalizeCouponCode(appliedCoupon),
            );
            if (matched) saveAppliedCouponState(matched);
          }
        } catch (e) {}
      }
    }

    if (bannerRes && bannerRes.ok) {
      const bData = await bannerRes.json();
      if (bData && typeof bData === "object") {
        const bannerEl = document.getElementById("launch-banner");
        if (bannerEl) {
          if (
            bData.active === false ||
            sessionStorage.getItem("odd_hide_banner") === "true"
          ) {
            bannerEl.style.display = "none";
            document.documentElement.style.setProperty(
              "--banner-height",
              "0px",
            );
          } else {
            bannerEl.style.display = "";
            const textNode = bannerEl.querySelector(".banner-text");
            if (textNode && bData.text) {
              const codeStr = bData.code
                ? `<code class="coupon-tag" id="banner-code">${escapeHTML(bData.code)}</code>`
                : "";
              textNode.innerHTML = `${escapeHTML(bData.text)} ${codeStr}`;
            }
            const copyBtn = bannerEl.querySelector(".banner-btn");
            if (copyBtn && bData.code) {
              copyBtn.setAttribute(
                "onclick",
                `copyCouponCode('${escapeHTML(bData.code)}')`,
              );
            }
          }
        }
      }
    }

    if (typeof updateCartUI === "function") updateCartUI();
    if (typeof renderCheckoutSummary === "function") renderCheckoutSummary();
  } catch (e) {
  } finally {
    isSyncingInventory = false;
  }
}
if (typeof window !== "undefined") {
  syncInventoryFromApi();
}

document.addEventListener("DOMContentLoaded", () => {
  syncAllPriceElementsUI();
  if (typeof initScrollSpy === "function") initScrollSpy();
  initCountdownTimer();
  updateCartUI();
  if (typeof initScrollReveals === "function") initScrollReveals();
  if (typeof initEditorialMotion === "function") initEditorialMotion();
  syncInventoryFromApi();
  if (typeof syncStockStatusUI === "function") syncStockStatusUI();

  [
    ["cart-page-coupon-input", "page"],
    ["cart-coupon-input", "drawer"],
    ["coupon-input-drawer", "drawer"],
  ].forEach(([id, src]) => {
    const el = document.getElementById(id);
    if (el && !el.dataset.enterBound) {
      el.dataset.enterBound = "true";
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          applyCartCoupon(src);
        }
      });
    }
  });
});

function initCountdownTimer() {
  let totalSeconds = 6 * 86400 + 14 * 3600 + 22 * 60 + 45;
  const timerElem = document.getElementById("timer-val");
  if (!timerElem) return;

  setInterval(() => {
    if (totalSeconds <= 0) return;
    totalSeconds--;
    const d = Math.floor(totalSeconds / 86400);
    const h = Math.floor((totalSeconds % 86400) / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    timerElem.innerText = `${d}d ${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
  }, 1000);
}

function closeBanner() {
  const banner = document.getElementById("launch-banner");
  if (banner) banner.style.display = "none";
  document.getElementById("site-header").style.top = "0";
  document.documentElement.style.setProperty("--banner-height", "0px");
}

function copyCouponCode(code) {
  navigator.clipboard
    .writeText(code)
    .then(() => {
      showToast(`Copied promo code "${code}" to clipboard.`);
    })
    .catch(() => {
      showToast(`Promo code is ${code}`);
    });
}

function toggleMobileNav() {
  const drawer = document.getElementById("mobile-nav");
  if (drawer) drawer.classList.toggle("open");
}

function toggleCartDrawer() {
  const backdrop = document.getElementById("cart-backdrop");
  const drawer = document.getElementById("cart-drawer");
  if (backdrop && drawer) {
    const willOpen = !drawer.classList.contains("open");
    backdrop.classList.toggle("open", willOpen);
    drawer.classList.toggle("open", willOpen);
    document.body.classList.toggle("drawer-open", willOpen);
    if (willOpen) updateCartUI();
  }
}

function getProductAvailability(productId) {
  const authoritativePrice =
    PRODUCTS[productId]?.price || STORE_INVENTORY[productId]?.price;
  try {
    const localInv = JSON.parse(localStorage.getItem("odd_admin_inventory"));
    if (localInv && typeof localInv === "object") {
      const skuMap = {
        phantom: "ODD-PH-001",
        lucid: "ODD-LC-003",
        "first-move": "ODD-FM-002",
        hamper: "ODD-HM-004",
      };
      const sku = skuMap[productId] || productId;
      if (localInv[sku]) {
        const liveStock = Math.max(0, Number(localInv[sku].stock ?? 0));
        let livePrice = Number(localInv[sku].price);
        if (
          !livePrice ||
          (productId === "phantom" && livePrice === 1599) ||
          (productId === "first-move" && livePrice === 1599) ||
          (productId === "hamper" && livePrice === 4797)
        ) {
          livePrice = authoritativePrice || 1599;
        }
        if (STORE_INVENTORY[productId]) {
          STORE_INVENTORY[productId].stock = liveStock;
          STORE_INVENTORY[productId].price = livePrice;
        }
        return { stock: liveStock, price: livePrice, available: liveStock > 0 };
      }
    }
  } catch (e) {}

  const state = STORE_INVENTORY[productId];
  if (!state)
    return { stock: 0, price: authoritativePrice || 1599, available: false };
  const s = Math.max(0, Number(state.stock) || 0);
  const p = Math.max(0, Number(state.price || authoritativePrice) || 1599);
  return { stock: s, price: p, available: s > 0 };
}

function trackMetaFunnelEvent(eventName, customData = {}, eventIdOverride = "") {
  const eventId =
    eventIdOverride ||
    `odd_${eventName}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  if (typeof window.fbq === "function") {
    window.fbq("track", eventName, customData, { eventID: eventId });
  }

  try {
    fetch("/api/meta/capi/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        eventName,
        eventId,
        customData,
        eventSourceUrl: window.location.href,
      }),
    }).catch(() => {});
  } catch (_) {}

  return eventId;
}
window.trackMetaFunnelEvent = trackMetaFunnelEvent;

function addToCart(productId) {
  const prod = PRODUCTS[productId];
  if (!prod) return;
  const availability = getProductAvailability(productId);
  const stock = availability.stock;
  const existing = cartState.find((item) => item.id === productId);
  if (stock <= 0) {
    showToast(
      `${prod.name} is currently out of stock. It cannot be added to your Cart.`,
    );
    syncStockStatusUI();
    return;
  }
  if (existing && existing.qty >= stock) {
    showToast(`Maximum available quantity reached for ${prod.name}.`);
    return;
  }
  prod.price = availability.price;

  /* Stock is authoritative on the server when the server is running; the client
       check is immediate UX, while checkout validates stock again atomically. */
  const existingItem = cartState.find((item) => item.id === productId);
  if (existingItem) {
    existingItem.qty += 1;
  } else {
    cartState.push({ id: productId, qty: 1 });
  }

  saveCart();
  updateCartUI();
  showToast(`Added ${prod.name} to your Cart.`);

  const addedItem = cartState.find((i) => i.id === productId);
  const cartValue = cartState.reduce((sum, i) => {
    const itemPrice =
      getProductAvailability(i.id).price ||
      (PRODUCTS[i.id] ? PRODUCTS[i.id].price : 0);
    return sum + Number(itemPrice) * (Number(i.qty) || 1);
  }, 0);
  const numItems = cartState.reduce((sum, i) => sum + (Number(i.qty) || 1), 0);
  trackMetaFunnelEvent("AddToCart", {
    content_ids: [productId],
    content_name: prod.fullName || prod.name,
    content_type: "product",
    contents: [
      {
        id: productId,
        quantity: addedItem ? Number(addedItem.qty) || 1 : 1,
        item_price: Number(prod.price) || 0,
      },
    ],
    num_items: numItems,
    value: cartValue,
    currency: "INR",
  });

  const drawer = document.getElementById("cart-drawer");
  if (drawer && !drawer.classList.contains("open")) {
    toggleCartDrawer();
  }
}

function updateCartQty(productId, delta) {
  const item = cartState.find((i) => i.id === productId);
  if (!item) return;
  const nextQty = item.qty + Number(delta);
  const stock = getProductAvailability(productId).stock;
  if (nextQty > stock) {
    showToast(
      stock
        ? `Maximum order limit reached.`
        : "This perfume is currently out of stock.",
    );
    return;
  }
  item.qty = nextQty;
  if (item.qty <= 0) cartState = cartState.filter((i) => i.id !== productId);
  saveCart();
  updateCartUI();
}

function removeFromCart(productId) {
  cartState = cartState.filter((i) => i.id !== productId);
  saveCart();
  updateCartUI();
  showToast("Item removed from Cart.");
}

function saveCart() {
  localStorage.setItem("odd_cart", JSON.stringify(cartState));
  if (appliedCoupon) {
    const code = normalizeCouponCode(appliedCoupon);
    localStorage.setItem("odd_coupon", code);
    localStorage.setItem("odd_coupon_code", code);
  } else {
    localStorage.removeItem("odd_coupon");
    localStorage.removeItem("odd_coupon_code");
    localStorage.removeItem("odd_coupon_discount");
    localStorage.removeItem("odd_coupon_meta");
  }
  document.dispatchEvent(
    new CustomEvent("odd:cart-updated", {
      detail: { items: cartState.length },
    }),
  );
}

function updateCartUI() {
  const countBadge = document.getElementById("cart-count");
  const drawerCount = document.getElementById("cart-drawer-count");
  const totalItems = Array.isArray(cartState)
    ? cartState.reduce((sum, i) => sum + (Number(i.qty) || 0), 0)
    : 0;
  if (countBadge) countBadge.innerText = totalItems;
  if (drawerCount) drawerCount.innerText = totalItems;

  try {
    renderCartPage();
  } catch (err) {
    console.error("Failed to render cart page:", err);
  }

  const cartItemsList =
    document.getElementById("cart-items") ||
    document.getElementById("cart-items-list");
  const cartEmpty = document.getElementById("cart-empty");
  const cartDrawer = document.getElementById("cart-drawer");
  const cartFooter =
    document.getElementById("cart-footer") ||
    cartDrawer?.querySelector(".cart-footer");
  let emptyState = cartEmpty;
  if (!emptyState && cartItemsList) {
    emptyState = cartItemsList.querySelector(".cart-empty-state");
    if (!emptyState) {
      emptyState = document.createElement("div");
      emptyState.className = "cart-empty-state";
      emptyState.innerHTML =
        '<span class="cart-empty-mark">ODD.</span><p>Your Cart is taking a breather.</p><span>Add a fragrance and it will show up here.</span><a href="shop.html">Explore More Products</a>';
      cartItemsList.appendChild(emptyState);
    }
  }

  if (!cartItemsList) return;

  if (cartState.length === 0) {
    if (emptyState) emptyState.style.display = "flex";
    if (cartFooter) cartFooter.style.display = "none";
    cartItemsList
      .querySelectorAll(".cart-item-single")
      .forEach((el) => el.remove());
    const subtotalEl = document.getElementById("cart-subtotal");
    if (subtotalEl) subtotalEl.textContent = "₹0";
    const discountRow = document.getElementById("cart-discount-row");
    if (discountRow) discountRow.style.display = "none";
    const appliedTag = document.getElementById("coupon-tag-applied");
    if (appliedTag) appliedTag.style.display = "none";
    const totalEl = document.getElementById("cart-total");
    if (totalEl) totalEl.textContent = "₹0";
    return;
  }

  if (emptyState) emptyState.style.display = "none";
  if (cartFooter) {
    cartFooter.style.display = "block";
    if (!cartFooter.querySelector(".cart-drawer-secondary-actions")) {
      const secondaryLinks = document.createElement("div");
      secondaryLinks.className = "cart-drawer-secondary-actions";
      secondaryLinks.innerHTML =
        '<a href="cart.html">View Full Cart</a><a href="shop.html">Explore More Products</a>';
      cartFooter.appendChild(secondaryLinks);
    }
  }

  let subtotal = 0;
  let itemsHtml = "";

  cartState.forEach((item) => {
    const prod = PRODUCTS[item.id];
    if (!prod) return;
    const availability = getProductAvailability(item.id);
    const price = Number(availability.price ?? prod.price);
    const stock = Number(availability.stock) || 0;
    const unavailable = stock <= 0 || item.qty > stock;
    const itemTotal = price * item.qty;
    subtotal += itemTotal;

    const drawerThumb = prod.carouselImage || prod.bottleImage || "Final-Logo-768x768.png";
    itemsHtml += `
      <div class="cart-item-single${unavailable ? " cart-item-unavailable" : ""}">
        <div class="cart-item-img">
          <img src="assets/images/${drawerThumb}?v=13.0" alt="${escapeHTML(prod.name)} perfume bottle" class="${item.id === "hamper" ? "is-cover" : ""}" width="60" height="60" loading="lazy">
        </div>
        <div class="cart-item-details">
          <h4>${prod.name}</h4>
          <div class="cart-item-price">₹${price.toLocaleString("en-IN")}${prod.originalPrice && Number(prod.originalPrice) > price ? ` <span style="font-size:0.75rem; text-decoration:line-through; color:var(--text-muted); margin-left:0.35rem;">₹${Number(prod.originalPrice).toLocaleString("en-IN")}</span>` : ""}</div>
          <div class="qty-controls">
            <button type="button" aria-label="Remove one ${prod.name}" onclick="updateCartQty('${item.id}', -1)">−</button>
            <span>${item.qty}</span>
            <button type="button" aria-label="Add one ${prod.name}" onclick="updateCartQty('${item.id}', 1)" ${unavailable || item.qty >= stock ? "disabled" : ""}>+</button>
          </div>
          ${unavailable ? `<small class="cart-item-stock-warning">${stock <= 0 ? "Out of stock. Remove this item before checkout." : "Maximum available quantity selected."}</small>` : ""}
        </div>
        <button type="button" class="cart-item-remove" aria-label="Remove ${prod.name}" onclick="removeFromCart('${item.id}')">&times;</button>
      </div>
    `;
  });

  const oldItems = cartItemsList.querySelectorAll(".cart-item-single");
  oldItems.forEach((el) => el.remove());
  cartItemsList.insertAdjacentHTML("beforeend", itemsHtml);

  const couponInfo = resolveAppliedCoupon(subtotal);
  const discountAmount = couponInfo.discountAmount;
  const appliedTag = document.getElementById("coupon-tag-applied");
  const appliedName = document.getElementById("applied-code-name");
  if (couponInfo.active) {
    if (appliedTag) appliedTag.style.display = "flex";
    if (appliedName) {
      appliedName.textContent =
        couponInfo.minSpendShortfall > 0
          ? `${couponInfo.code} (Add ₹${couponInfo.minSpendShortfall.toLocaleString("en-IN")} for ${couponInfo.discountPercent}% OFF)`
          : `${couponInfo.code} (${couponInfo.discountPercent}% OFF)`;
    }
  } else {
    if (appliedTag) appliedTag.style.display = "none";
  }

  const shippingCfg = getGlobalShippingConfig();
  const shippingFee = getGlobalShippingFee(subtotal);
  const grandTotal = Math.max(0, subtotal - discountAmount + shippingFee);

  const shippingBanner = cartDrawer?.querySelector(".free-shipping-banner");
  if (shippingBanner) {
    const bannerSpan = shippingBanner.querySelector("span");
    const fillBar = shippingBanner.querySelector(".shipping-progress .fill");
    if (shippingFee <= 0 || !shippingCfg.enabled) {
      if (bannerSpan)
        bannerSpan.textContent = "Free Express Shipping Unlocked Across India";
      if (fillBar) fillBar.style.width = "100%";
    } else if (shippingCfg.freeThreshold > 0) {
      const remaining = Math.max(0, shippingCfg.freeThreshold - subtotal);
      const pct = Math.min(
        100,
        Math.round((subtotal / shippingCfg.freeThreshold) * 100),
      );
      if (bannerSpan)
        bannerSpan.textContent = `Add ₹${remaining.toLocaleString("en-IN")} more for Free Shipping`;
      if (fillBar) fillBar.style.width = `${pct}%`;
    } else {
      if (bannerSpan)
        bannerSpan.textContent = `Flat Shipping: ₹${shippingFee.toLocaleString("en-IN")} Across India`;
      if (fillBar) fillBar.style.width = "100%";
    }
  }

  const subElem = document.getElementById("cart-subtotal");
  if (subElem) subElem.textContent = `₹${subtotal.toLocaleString("en-IN")}`;

  const discountRow = document.getElementById("cart-discount-row");
  if (discountRow) {
    if (discountAmount > 0) {
      discountRow.style.display = "flex";
      const discElem = document.getElementById("cart-discount");
      if (discElem)
        discElem.textContent = `-₹${discountAmount.toLocaleString("en-IN")}`;
    } else {
      discountRow.style.display = "none";
    }
  }

  const shippingRow = document.getElementById("cart-shipping-row");
  const shippingVal = document.getElementById("cart-shipping-fee");
  if (shippingVal) {
    shippingVal.textContent =
      shippingFee > 0 ? `₹${shippingFee.toLocaleString("en-IN")}` : "FREE";
    shippingVal.style.color = shippingFee > 0 ? "" : "#2E7D32";
    if (shippingRow) shippingRow.style.display = "flex";
  }

  const totElem = document.getElementById("cart-total");
  if (totElem) totElem.textContent = `₹${grandTotal.toLocaleString("en-IN")}`;
}

function renderCartPage() {
  const container = document.getElementById("cart-page-items");
  if (!container) return;
  if (!container.dataset.cartActionsBound) {
    container.dataset.cartActionsBound = "true";
    container.addEventListener("click", (event) => {
      const qtyButton = event.target.closest("[data-cart-page-qty]");
      const removeButton = event.target.closest("[data-cart-page-remove]");
      if (qtyButton) {
        event.preventDefault();
        updateCartQty(
          qtyButton.dataset.productId,
          Number(qtyButton.dataset.cartPageQty),
        );
      } else if (removeButton) {
        event.preventDefault();
        removeFromCart(removeButton.dataset.cartPageRemove);
      }
    });
  }
  const subtotalEl = document.getElementById("cart-page-subtotal");
  const discountRow = document.getElementById("cart-page-discount-row");
  const discountEl = document.getElementById("cart-page-discount");
  const totalEl = document.getElementById("cart-page-total");
  const pageCouponTag = document.getElementById("cart-page-coupon-tag");
  const pageAppliedCode = document.getElementById(
    "cart-page-applied-code-name",
  );
  const checkoutLink = document.getElementById("cart-page-checkout");
  const totalsBox = document.getElementById("cart-page-totals");
  const flowCheckoutLink = document.getElementById("cart-flow-checkout-link");
  const items = Array.isArray(cartState)
    ? cartState.filter((item) => PRODUCTS[item.id] && Number(item.qty) > 0)
    : [];
  if (!items.length) {
    if (totalsBox) totalsBox.style.display = "none";
    if (flowCheckoutLink) {
      flowCheckoutLink.setAttribute("aria-disabled", "true");
      flowCheckoutLink.style.opacity = "0.5";
      flowCheckoutLink.style.pointerEvents = "none";
    }
    container.innerHTML =
      '<div class="cart-page-empty"><span class="cart-empty-mark">ODD.</span><h2>Your Cart is taking a breather.</h2><p>Add a fragrance and it will appear here.</p><a class="btn btn-primary" href="shop.html">Explore More Products</a></div>';
    if (subtotalEl) subtotalEl.textContent = "₹0";
    if (discountRow) {
      discountRow.hidden = true;
      discountRow.style.display = "none";
    }
    if (pageCouponTag) pageCouponTag.style.display = "none";
    const cartPageShip = document.getElementById("cart-page-shipping");
    if (cartPageShip) cartPageShip.textContent = "₹0";
    if (totalEl) totalEl.textContent = "₹0";
    if (checkoutLink) {
      checkoutLink.setAttribute("aria-disabled", "true");
      checkoutLink.classList.add("is-disabled");
    }
  } else {
    if (totalsBox) totalsBox.style.display = "block";
    if (flowCheckoutLink) {
      flowCheckoutLink.removeAttribute("aria-disabled");
      flowCheckoutLink.style.opacity = "";
      flowCheckoutLink.style.pointerEvents = "";
    }
    let subtotal = 0;
    let unavailable = false;
    container.innerHTML = items
      .map((item) => {
        const product = PRODUCTS[item.id];
        const stockState = getProductAvailability(item.id);
        const price = Number(stockState.price ?? product.price);
        const stock = Number(stockState.stock) || 0;
        const qty = Math.min(25, Number(item.qty));
        const lineTotal = price * qty;
        subtotal += lineTotal;
        const out = stock <= 0 || qty > stock;
        if (out) unavailable = true;
        const detailHref =
          item.id === "first-move"
            ? "products-odd-first-move.html"
            : `products-odd-${item.id}.html`;
        const thumbFile =
          product.carouselImage ||
          product.bottleImage ||
          "Final-Logo-768x768.png";
        const isCoverThumb = item.id === "hamper";
        return `<article class="cart-page-line${out ? " is-unavailable" : ""}">
        <a href="${detailHref}" class="cart-page-product-image" aria-label="View ${escapeHTML(product.name)}"><img src="assets/images/${thumbFile}?v=13.0" alt="ODD ${escapeHTML(product.name)}" class="${isCoverThumb ? "is-cover" : ""}" width="96" height="112" loading="lazy"></a>
        <div class="cart-page-product-copy"><a href="${detailHref}">${escapeHTML(product.name)}</a><span>${item.id === "hamper" ? "3 × 100 ml Gift Set" : "100 ml Eau de Parfum"} &middot; ₹${price.toLocaleString("en-IN")} each</span>
          <div class="cart-page-qty"><button type="button" data-cart-page-qty="-1" data-product-id="${item.id}" aria-label="Remove one ${escapeHTML(product.name)}">&minus;</button><span aria-live="polite">Qty ${qty}</span><button type="button" data-cart-page-qty="1" data-product-id="${item.id}" aria-label="Add one ${escapeHTML(product.name)}" ${out || qty >= stock ? "disabled" : ""}>+</button><button type="button" class="cart-page-remove" data-cart-page-remove="${item.id}">Remove</button></div>
          ${out ? `<small class="cart-page-stock-warning">${stock <= 0 ? "Currently out of stock. Remove this item to continue." : "Maximum available quantity selected."}</small>` : ""}</div>
        <strong class="cart-page-line-total">₹${lineTotal.toLocaleString("en-IN")}</strong>
      </article>`;
      })
      .join("");
    const couponInfo = resolveAppliedCoupon(subtotal);
    const discount = couponInfo.discountAmount;
    const shipping = getGlobalShippingFee(subtotal);
    if (subtotalEl)
      subtotalEl.textContent = `₹${subtotal.toLocaleString("en-IN")}`;
    if (pageCouponTag) {
      if (couponInfo.active) {
        pageCouponTag.style.display = "flex";
        if (pageAppliedCode) {
          pageAppliedCode.textContent =
            couponInfo.minSpendShortfall > 0
              ? `${couponInfo.code} (Add ₹${couponInfo.minSpendShortfall.toLocaleString("en-IN")} for ${couponInfo.discountPercent}% OFF)`
              : `${couponInfo.code} (${couponInfo.discountPercent}% OFF)`;
        }
      } else {
        pageCouponTag.style.display = "none";
      }
    }
    if (discountRow) {
      discountRow.hidden = discount <= 0;
      discountRow.style.display = discount > 0 ? "flex" : "none";
    }
    if (discountEl)
      discountEl.textContent = `−₹${discount.toLocaleString("en-IN")}`;
    const cartPageShip = document.getElementById("cart-page-shipping");
    if (cartPageShip) {
      cartPageShip.textContent =
        shipping > 0 ? `₹${shipping.toLocaleString("en-IN")}` : "FREE";
      cartPageShip.style.color = shipping > 0 ? "" : "#2E7D32";
    }
    if (totalEl)
      totalEl.textContent = `₹${Math.max(0, subtotal - discount + shipping).toLocaleString("en-IN")}`;
    if (checkoutLink) {
      checkoutLink.setAttribute("aria-disabled", String(unavailable));
      checkoutLink.classList.toggle("is-disabled", unavailable);
    }
  }
  const exploreEl = document.getElementById("cart-explore-more");
  if (exploreEl) {
    const inCartIds = new Set(items.map((i) => i.id));
    const allIds = Object.keys(PRODUCTS);
    const availableOthers = allIds.filter((pid) => {
      if (inCartIds.has(pid)) return false;
      const avail = getProductAvailability(pid);
      return Number(avail.stock) > 0;
    });
    const shelfIds = (availableOthers.length ? availableOthers : allIds.filter((pid) => Number(getProductAvailability(pid).stock) > 0)).slice(0, 3);
    if (shelfIds.length) {
      exploreEl.style.display = "block";
      exploreEl.innerHTML = `
        <div class="cart-explore-header">
          <h2>${items.length ? "Explore More Products" : "Explore Our Collection"}</h2>
          <a href="shop.html">View All Fragrances &rarr;</a>
        </div>
        <div class="cart-explore-grid">
          ${shelfIds
            .map((pid) => {
              const p = PRODUCTS[pid];
              const avail = getProductAvailability(pid);
              const price = Number(avail.price ?? p.price);
              const detailHref = pid === "first-move" ? "products-odd-first-move.html" : `products-odd-${pid}.html`;
              const imgFile = p.carouselImage || p.bottleImage || "Final-Logo-768x768.png";
              const isCover = pid === "hamper";
              return `
                <article class="cart-explore-card">
                  <a href="${detailHref}" class="cart-explore-media" aria-label="View ${escapeHTML(p.name)}">
                    <img src="assets/images/${imgFile}?v=13.0" alt="ODD ${escapeHTML(p.name)}" class="${isCover ? "is-cover" : ""}" loading="lazy">
                  </a>
                  <div class="cart-explore-body">
                    <a href="${detailHref}" class="cart-explore-title">${escapeHTML(p.name)}</a>
                    <div class="cart-explore-meta">${escapeHTML(p.notes || "")}</div>
                    <div class="cart-explore-footer">
                      <span class="cart-explore-price">₹${price.toLocaleString("en-IN")}</span>
                      <button type="button" class="cart-explore-add-btn" onclick="addToCart('${pid}')">+ Add</button>
                    </div>
                  </div>
                </article>
              `;
            })
            .join("")}
        </div>
      `;
    } else {
      exploreEl.style.display = "none";
    }
  }
  if (checkoutLink && !checkoutLink.dataset.guardBound) {
    checkoutLink.dataset.guardBound = "true";
    checkoutLink.addEventListener("click", (event) => {
      if (checkoutLink.getAttribute("aria-disabled") === "true") {
        event.preventDefault();
        showToast(
          "Remove unavailable items or adjust their quantities before checkout.",
        );
      }
    });
  }
}

async function applyCartCoupon(source) {
  const drawerInput =
    document.getElementById("cart-coupon-input") ||
    document.getElementById("coupon-input-drawer");
  const pageInput = document.getElementById("cart-page-coupon-input");
  const input =
    source === "page" && pageInput
      ? pageInput
      : drawerInput && drawerInput.value.trim()
        ? drawerInput
        : pageInput && pageInput.value.trim()
          ? pageInput
          : drawerInput || pageInput;
  if (!input) return;
  const code = normalizeCouponCode(input.value);
  if (!code) {
    showToast("Please enter a promo code.");
    input.focus();
    return;
  }

  const subtotal = getCartSubtotal();
  const customerSession = readStorageJSON("odd_customer_session", null);
  const customerEmail = String(customerSession?.email || "")
    .trim()
    .toLowerCase();

  try {
    const res = await fetch("/api/coupons/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, subtotal, email: customerEmail }),
    });
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      throw new Error("API unavailable in static preview");
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.valid) {
      const normalized = normalizeCouponCode(data.code || code);
      const matched = ACTIVE_COUPONS.find(
        (c) => normalizeCouponCode(c.code) === normalized,
      );
      const couponPayload = {
        code: normalized,
        discount: Number(data.discountPercent || matched?.discount || 0),
        maxDiscount: Number(matched?.maxDiscount ?? matched?.max_discount ?? 0),
        minSpend: Number(matched?.minSpend ?? matched?.min_spend ?? 0),
      };
      if (!matched) {
        ACTIVE_COUPONS.push(couponPayload);
      }
      saveAppliedCouponState(couponPayload);
      saveCart();
      input.value = "";
      if (drawerInput && drawerInput !== input) drawerInput.value = "";
      if (pageInput && pageInput !== input) pageInput.value = "";
      updateCartUI();
      if (typeof renderCheckoutSummary === "function") renderCheckoutSummary();
      showToast(
        `Code ${normalized} applied: ${couponPayload.discount}% discount!`,
      );
      return;
    } else {
      showToast(data.error || "Invalid or expired promo code.");
      return;
    }
  } catch (e) {
    // Fallback to cached/seeded active coupons when backend is unreachable or previewing via static Live Server
    try {
      const localCoupons = [
        ...(Array.isArray(readStorageJSON("odd_admin_coupons", null))
          ? readStorageJSON("odd_admin_coupons", [])
          : []),
        ...(Array.isArray(readStorageJSON("odd_coupons", null))
          ? readStorageJSON("odd_coupons", [])
          : []),
        ...(Array.isArray(ACTIVE_COUPONS) ? ACTIVE_COUPONS : []),
        {
          code: "LAUNCH20",
          discount: 20,
          maxDiscount: 500,
          minSpend: 0,
          active: true,
        },
      ];
      const bannerCode = normalizeCouponCode(
        document.getElementById("banner-code")?.textContent,
      );
      if (bannerCode && !localCoupons.some((c) => normalizeCouponCode(c?.code) === bannerCode)) {
        localCoupons.push({
          code: bannerCode,
          discount: 20,
          maxDiscount: 500,
          minSpend: 0,
          active: true,
        });
      }
      const found = localCoupons.find(
        (c) => normalizeCouponCode(c?.code) === code && c?.active !== false,
      );
      if (found) {
        const minSpend = Number(found.minSpend ?? found.min_spend ?? 0);
        if (minSpend > 0 && subtotal < minSpend) {
          showToast(
            `Minimum order of ₹${minSpend.toLocaleString("en-IN")} required for ${found.code}.`,
          );
          return;
        }
        saveAppliedCouponState(found);
        saveCart();
        input.value = "";
        if (drawerInput && drawerInput !== input) drawerInput.value = "";
        if (pageInput && pageInput !== input) pageInput.value = "";
        updateCartUI();
        if (typeof renderCheckoutSummary === "function")
          renderCheckoutSummary();
        const pct = Number(
          found.discount ?? found.discountPercent ?? found.discount_percent ?? 0,
        );
        showToast(
          pct > 0
            ? `Code ${normalizeCouponCode(found.code)} applied: ${pct}% discount!`
            : `Code ${normalizeCouponCode(found.code)} applied!`,
        );
        return;
      }
    } catch (err) {}
    showToast("Invalid or expired promo code.");
  }
}

function removeCartCoupon() {
  saveAppliedCouponState(null);
  saveCart();
  updateCartUI();
  if (typeof renderCheckoutSummary === "function") renderCheckoutSummary();
  showToast("Coupon removed.");
}

function applyCoupon() {
  applyCartCoupon();
}
async function applyCouponFromBanner() {
  const code =
    normalizeCouponCode(
      document.getElementById("banner-code")?.textContent || "LAUNCH20",
    ) || "LAUNCH20";
  const subtotal = getCartSubtotal();
  const customerSession = readStorageJSON("odd_customer_session", null);
  const customerEmail = String(customerSession?.email || "")
    .trim()
    .toLowerCase();

  try {
    const res = await fetch("/api/coupons/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, subtotal, email: customerEmail }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.valid) {
      const normalized = normalizeCouponCode(data.code || code);
      const matched = ACTIVE_COUPONS.find(
        (c) => normalizeCouponCode(c.code) === normalized,
      );
      const couponPayload = {
        code: normalized,
        discount: Number(data.discountPercent || matched?.discount || 0),
        maxDiscount: Number(matched?.maxDiscount ?? matched?.max_discount ?? 0),
        minSpend: Number(matched?.minSpend ?? matched?.min_spend ?? 0),
      };
      if (!matched) ACTIVE_COUPONS.push(couponPayload);
      saveAppliedCouponState(couponPayload);
      saveCart();
      updateCartUI();
      if (typeof renderCheckoutSummary === "function") renderCheckoutSummary();
      showToast(
        `${normalized} applied! ${couponPayload.discount}% discount is ready for your order.`,
      );
      return;
    } else if (res.status >= 400 && data.error) {
      showToast(data.error);
      return;
    }
  } catch (e) {}

  const found = ACTIVE_COUPONS.find(
    (item) => normalizeCouponCode(item.code) === code && item.active !== false,
  );
  if (found) {
    saveAppliedCouponState(found);
    saveCart();
    updateCartUI();
    if (typeof renderCheckoutSummary === "function") renderCheckoutSummary();
    showToast(
      `${found.code} applied: ${found.discount || 20}% discount ready.`,
    );
  } else {
    saveAppliedCouponState({
      code,
      discount: 20,
      maxDiscount: 500,
      minSpend: 0,
    });
    saveCart();
    updateCartUI();
    if (typeof renderCheckoutSummary === "function") renderCheckoutSummary();
    showToast(`${code} applied: 20% discount ready.`);
  }
}

document.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || !event.target) return;
  const id = event.target.id;
  if (id === "cart-coupon-input" || id === "coupon-input-drawer") {
    event.preventDefault();
    applyCartCoupon("drawer");
  } else if (id === "cart-page-coupon-input") {
    event.preventDefault();
    applyCartCoupon("page");
  } else if (
    id === "chk-coupon-input" &&
    typeof applyCheckoutCoupon === "function"
  ) {
    event.preventDefault();
    applyCheckoutCoupon();
  }
});

function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.add("open");
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.remove("open");
}

function openSearchModal() {
  const modal = document.getElementById("search-modal");
  if (modal) {
    modal.classList.add("open");
    const input = modal.querySelector(".search-modal-input");
    if (input) {
      input.focus();
      handleSearchInput("");
    }
  }
}

function closeSearchModal() {
  const modal = document.getElementById("search-modal");
  if (modal) modal.classList.remove("open");
}

function handleSearchInput(query) {
  const resultsContainer = document.getElementById("search-modal-results");
  if (!resultsContainer) return;
  const q = (query || "").toLowerCase().trim();
  const matches = Object.values(PRODUCTS).filter(
    (p) =>
      p.name.toLowerCase().includes(q) ||
      p.notes.toLowerCase().includes(q) ||
      p.tagline.toLowerCase().includes(q) ||
      p.occasion.toLowerCase().includes(q),
  );
  if (!matches.length) {
    resultsContainer.innerHTML = `<div class="search-empty-state"><span>NO MATCHES</span><p>No fragrance found for “${escapeHTML(query)}”. Try a note like oud, citrus, tea or woods.</p></div>`;
    return;
  }
  resultsContainer.innerHTML = matches
    .map((product) => {
      const stock = getProductAvailability(product.id).stock;
      const detailLink =
        product.id === "first-move"
          ? "products-odd-first-move.html"
          : `products-odd-${product.id}.html`;
      const thumbImg = product.id === "hamper" ? (product.carouselImage || product.bottleImage) : product.bottleImage;
      const thumbClass = product.id === "hamper" ? ' class="is-cover"' : "";
      return `<article class="search-result-row"><a class="search-result-visual" href="${detailLink}"><img${thumbClass} src="assets/images/${thumbImg}?v=8.3" alt="ODD ${product.name}" width="60" height="60" style="aspect-ratio: 1 / 1;"></a><div class="search-result-copy"><a href="${detailLink}" class="search-result-name">${product.name}</a><p>${product.notes}</p><span class="search-stock ${stock > 0 ? "in-stock" : "out-stock"}"><i></i>${stock > 0 ? "In stock" : "Currently unavailable"}</span></div><div class="search-result-action"><strong>₹${product.price.toLocaleString("en-IN")}</strong><button type="button" class="search-add-btn" data-search-add="${product.id}" ${stock <= 0 ? "disabled" : ""}>${stock > 0 ? "Add to Cart" : "Out of stock"}</button></div></article>`;
    })
    .join("");
  resultsContainer.querySelectorAll("[data-search-add]").forEach((button) =>
    button.addEventListener("click", () => {
      closeSearchModal();
      addToCart(button.dataset.searchAdd);
    }),
  );
}
function handleEmailSignup(event) {
  event?.preventDefault();
  const form = event?.currentTarget;
  const input = form?.querySelector('input[type="email"]');
  if (!input || !input.checkValidity()) {
    input?.reportValidity();
    return;
  }
  const email = input.value.trim();

  fetch("/api/newsletter/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ email }),
  })
    .then((res) => res.json())
    .then((data) => {
      showToast(
        data.message || "Thank you for subscribing to ODD Fragrance Notes.",
      );
      if (form) form.reset();
    })
    .catch(() => {
      showToast("Thank you for subscribing to ODD Fragrance Notes.");
      if (form) form.reset();
    });
}

function escapeHTML(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ],
  );
}
const escapeHtml = escapeHTML;

function initScrollReveals() {
  const observer = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          obs.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.1, rootMargin: "0px 0px -50px 0px" },
  );
  document
    .querySelectorAll(".reveal-on-scroll, .product-card, .compare-card, .story-grid > *, .stat-col")
    .forEach((el, idx) => {
      el.classList.add("reveal-on-scroll");
      el.style.setProperty("--reveal-delay", `${Math.min(idx % 4, 3) * 70}ms`);
      observer.observe(el);
    });
}

function initEditorialMotion() {
  // Architectural header scroll-progress hairline
  const header = document.getElementById("site-header");
  if (header && !document.getElementById("odd-scroll-progress")) {
    const line = document.createElement("div");
    line.id = "odd-scroll-progress";
    line.className = "odd-scroll-progress";
    line.setAttribute("aria-hidden", "true");
    header.appendChild(line);

    let ticking = false;
    const updateBar = () => {
      ticking = false;
      const doc = document.documentElement;
      const scrollMax = Math.max(1, doc.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, window.scrollY / scrollMax));
      line.style.transform = `scaleX(${ratio})`;
    };
    window.addEventListener(
      "scroll",
      () => {
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(updateBar);
        }
      },
      { passive: true },
    );
    updateBar();
  }

  // Interactive cursor specular sheen on architectural cards + Magnetic Cursor & Bento Micro-Click buttons
  const btnSelector =
    ".btn, .btn-pill-orange, .btn-pill-glass, .hero-bestseller-cart-btn, .hero-bestseller-link-btn, .cart-explore-add-btn, .banner-btn, .cart-trigger-btn, .qv-add-btn, .qv-buy-btn, .compare-buy-btn, .search-add-btn, .footer-whatsapp-btn";

  if (window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
    let activeMagBtn = null;
    const resetMag = (btn) => {
      if (!btn) return;
      btn.style.setProperty("--mag-x", "0px");
      btn.style.setProperty("--mag-y", "0px");
    };

    document.addEventListener(
      "pointermove",
      (e) => {
        const card = e.target.closest(".product-card, .cart-explore-card, .compare-card");
        if (card) {
          const rect = card.getBoundingClientRect();
          const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
          const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
          card.style.setProperty("--mx", `${x.toFixed(1)}%`);
          card.style.setProperty("--my", `${y.toFixed(1)}%`);
        }

        const btn = e.target.closest(btnSelector);
        if (activeMagBtn && activeMagBtn !== btn) {
          resetMag(activeMagBtn);
          activeMagBtn = null;
        }
        if (btn && !btn.disabled && btn.getAttribute("aria-disabled") !== "true") {
          activeMagBtn = btn;
          const r = btn.getBoundingClientRect();
          const relX = (e.clientX - r.left) / Math.max(1, r.width);
          const relY = (e.clientY - r.top) / Math.max(1, r.height);
          const pullX = Math.max(-5, Math.min(5, (relX - 0.5) * 10));
          const pullY = Math.max(-4, Math.min(4, (relY - 0.5) * 8));
          btn.style.setProperty("--mag-x", `${pullX.toFixed(2)}px`);
          btn.style.setProperty("--mag-y", `${pullY.toFixed(2)}px`);
          btn.style.setProperty("--bx", `${(relX * 100).toFixed(1)}%`);
          btn.style.setProperty("--by", `${(relY * 100).toFixed(1)}%`);
        }
      },
      { passive: true },
    );

    document.addEventListener("pointerleave", () => {
      if (activeMagBtn) {
        resetMag(activeMagBtn);
        activeMagBtn = null;
      }
    });
  }

  // Bento Micro-Click tactile detent on pointer/touch press
  document.addEventListener(
    "pointerdown",
    (e) => {
      const btn = e.target.closest(btnSelector);
      if (!btn || btn.disabled || btn.getAttribute("aria-disabled") === "true") return;
      btn.classList.add("is-bento-pressed");
      const release = () => {
        btn.classList.remove("is-bento-pressed");
        window.removeEventListener("pointerup", release);
        window.removeEventListener("pointercancel", release);
      };
      window.addEventListener("pointerup", release, { passive: true });
      window.addEventListener("pointercancel", release, { passive: true });
      setTimeout(release, 180);
    },
    { passive: true },
  );
}

function showToast(message) {
  const normalized = String(message ?? "").trim();
  if (!normalized) return;

  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    container.className = "toast-container";
    document.body.appendChild(container);
  }

  // Deduplicate identical active toast messages so double-calls never stack twice
  const existing = [...container.querySelectorAll(".toast")].find(
    (node) => node.dataset.toastMsg === normalized,
  );
  if (existing) {
    if (existing._hideTimer) clearTimeout(existing._hideTimer);
    if (existing._removeTimer) clearTimeout(existing._removeTimer);
    existing.style.opacity = "1";
    existing.style.transform = "translateY(0)";
    existing._hideTimer = setTimeout(() => {
      existing.style.opacity = "0";
      existing.style.transform = "translateY(20px)";
      existing._removeTimer = setTimeout(() => existing.remove(), 300);
    }, 3000);
    return;
  }

  const toast = document.createElement("div");
  toast.className = "toast";
  toast.dataset.toastMsg = normalized;
  toast.innerText = normalized;
  container.appendChild(toast);

  // Trigger reflow
  void toast.offsetWidth;
  toast.style.opacity = "1";
  toast.style.transform = "translateY(0)";

  toast._hideTimer = setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(20px)";
    toast._removeTimer = setTimeout(() => toast.remove(), 300);
  }, 3000);
}

document.addEventListener("DOMContentLoaded", () => {
  initScrollReveals();
});

// --- Dynamic Stock UI Sync Across All Pages ---
function syncStockStatusUI() {
  Object.keys(PRODUCTS).forEach((productId) => {
    const product = PRODUCTS[productId];
    const stock = getProductAvailability(productId).stock;
    const out = stock <= 0;
    const addButtons = [...document.querySelectorAll("[onclick]")].filter(
      (button) => {
        const handler = button.getAttribute("onclick") || "";
        return (
          handler.includes(`addToCart('${productId}')`) ||
          handler.includes(`buyNow('${productId}')`)
        );
      },
    );
    addButtons.forEach((button) => {
      button.disabled = out;
      button.setAttribute("aria-disabled", String(out));
      button.classList.toggle("is-out-of-stock", out);
      if (!button.dataset.originalText)
        button.dataset.originalText = button.textContent.trim();
      button.textContent = out ? "Out of stock" : button.dataset.originalText;
    });
    const file =
      productId === "first-move"
        ? "products-odd-first-move.html"
        : `products-odd-${productId}.html`;
    const productPage = location.pathname.toLowerCase().endsWith(file);
    if (productPage) {
      const button = document.querySelector(".product-add-btn");
      if (button) {
        button.disabled = out;
        button.textContent = out
          ? "Out of stock"
          : `Add to Cart — ₹${product.price.toLocaleString("en-IN")}`;
      }
      const priceBlock = document.querySelector(".product-detail-price");
      let status = document.getElementById("product-stock-status");
      if (!status && priceBlock) {
        status = document.createElement("span");
        status.id = "product-stock-status";
        status.className = "product-stock-status";
        priceBlock.insertAdjacentElement("afterend", status);
      }
      if (status) {
        status.textContent = out
          ? "Currently out of stock"
          : "Available · Ready to ship";
        status.classList.toggle("out-stock", out);
      }
    }
    document
      .querySelectorAll(`.product-card[data-product="${productId}"]`)
      .forEach((card) => {
        const button = card.querySelector('[onclick*="addToCart"]');
        if (button) {
          button.disabled = out;
          button.textContent = out
            ? "Out of stock"
            : button.dataset.originalText || "Add to Cart";
        }
        let badge = card.querySelector(".stock-state-badge");
        if (out && !badge) {
          badge = document.createElement("span");
          badge.className = "stock-state-badge";
          badge.textContent = "Out of stock";
          card.querySelector(".product-door-container")?.appendChild(badge);
        }
        if (!out) badge?.remove();
      });
    document
      .querySelectorAll(
        `.carousel-slide [onclick*="addToCart('${productId}')"]`,
      )
      .forEach((button) => {
        button.disabled = out;
        button.textContent = out
          ? "Out of stock"
          : button.dataset.originalText || "Add to Cart";
        const slide = button.closest(".carousel-slide");
        let badge = slide?.querySelector(".carousel-stock-badge");
        if (slide && out && !badge) {
          badge = document.createElement("span");
          badge.className = "carousel-stock-badge";
          badge.textContent = "Currently unavailable";
          slide.querySelector(".slide-image-box")?.appendChild(badge);
        }
        if (!out) badge?.remove();
      });
    if (typeof currentQvId !== "undefined" && currentQvId === productId) {
      const add = document.querySelector(".qv-add-btn");
      if (add) {
        add.disabled = out;
        add.textContent = out ? "Out of stock" : "Add to cart";
      }
      const buy = document.querySelector(".qv-buy-btn");
      if (buy) {
        buy.disabled = out;
        buy.textContent = out ? "Out of stock" : "Buy now";
      }
      const stockBadge = document.querySelector(".qv-stock-badge");
      if (stockBadge) {
        stockBadge.classList.toggle("out-of-stock", out);
        stockBadge.innerHTML = out
          ? '<span class="qv-stock-dot"></span> Currently out of stock'
          : '<span class="qv-stock-dot"></span> Available · Ready to ship';
      }
    }
  });
}

async function refreshStoreState() {
  try {
    // Static host mode: load state from localStorage (set by admin dashboard)
    const localInv = JSON.parse(localStorage.getItem("odd_admin_inventory"));
    if (localInv) {
      const skuMap = {
        "ODD-PH-001": "phantom",
        "ODD-LC-003": "lucid",
        "ODD-FM-002": "first-move",
        "ODD-HM-004": "hamper",
      };
      Object.entries(localInv).forEach(([key, item]) => {
        const pid = skuMap[key] || key;
        if (STORE_INVENTORY[pid]) {
          STORE_INVENTORY[pid].stock = Number(item.stock);
          STORE_INVENTORY[pid].price = Number(item.price);
        }
        if (PRODUCTS[pid]) {
          PRODUCTS[pid].price = Number(item.price);
        }
      });
    }

    const localCoupons = JSON.parse(
      localStorage.getItem("odd_admin_coupons") ||
        localStorage.getItem("odd_coupons") ||
        "null",
    );
    if (localCoupons && Array.isArray(localCoupons)) {
      ACTIVE_COUPONS = localCoupons.filter((c) => c.active !== false);
    }

    // Sync banner settings from admin
    const localBanner = JSON.parse(
      localStorage.getItem("odd_admin_banner") || "null",
    );
    const bannerEl = document.getElementById("launch-banner");
    if (bannerEl && localBanner) {
      if (
        localBanner.active === false ||
        sessionStorage.getItem("odd_hide_banner") === "true"
      ) {
        bannerEl.style.display = "none";
        document.documentElement.style.setProperty("--banner-height", "0px");
      } else {
        bannerEl.style.display = "";
        const textNode = bannerEl.querySelector(".banner-text");
        if (textNode && localBanner.text) {
          const codeStr = localBanner.code
            ? `<code class="coupon-tag" id="banner-code">${escapeHTML(localBanner.code)}</code>`
            : "";
          textNode.innerHTML = `${escapeHTML(localBanner.text)} ${codeStr}`;
        }
        const copyBtn = bannerEl.querySelector(".banner-btn");
        if (copyBtn && localBanner.code) {
          copyBtn.setAttribute(
            "onclick",
            `copyCouponCode('${escapeHTML(localBanner.code)}')`,
          );
        }
      }
    }

    // Update UI elements across product cards, hero, CTA buttons, and modal
    syncAllPriceElementsUI();
    updateCartUI();
    syncStockStatusUI();
    await syncInventoryFromApi();
  } catch (e) {
    syncStockStatusUI();
  }
}

document.addEventListener("DOMContentLoaded", () => {
  syncStockStatusUI();
  refreshStoreState();
});

window.addEventListener("storage", (e) => {
  if (
    e.key === "odd_admin_inventory" ||
    e.key === "odd_orders" ||
    e.key === "odd_admin_coupons" ||
    e.key === "odd_admin_shipping" ||
    e.key === "odd_coupons"
  ) {
    try {
      const adminInv = readStorageJSON("odd_admin_inventory", null);
      if (adminInv && typeof adminInv === "object") {
        const skuMap = {
          "ODD-PH-001": "phantom",
          "ODD-LC-003": "lucid",
          "ODD-FM-002": "first-move",
          "ODD-HM-004": "hamper",
        };
        Object.entries(adminInv).forEach(([key, item]) => {
          const pid = skuMap[key] || key;
          if (PRODUCTS[pid] && item && item.price) {
            const pNum = Number(item.price);
            if (
              (pid === "phantom" && pNum === 1599) ||
              (pid === "first-move" && pNum === 1599) ||
              (pid === "hamper" && pNum === 4797)
            ) {
              // Keep authoritative price
            } else if (!isNaN(pNum) && pNum > 0) {
              PRODUCTS[pid].price = pNum;
              if (
                item.originalPrice != null &&
                Number(item.originalPrice) > pNum
              ) {
                PRODUCTS[pid].originalPrice = Number(item.originalPrice);
              }
            }
          }
          if (STORE_INVENTORY[pid] && item) {
            if (item.stock != null)
              STORE_INVENTORY[pid].stock = Math.max(0, Number(item.stock));
            if (item.price != null && Number(item.price) > 0) {
              const pNum = Number(item.price);
              if (
                (pid === "phantom" && pNum === 1599) ||
                (pid === "first-move" && pNum === 1599) ||
                (pid === "hamper" && pNum === 4797)
              ) {
                // Keep authoritative price
              } else {
                STORE_INVENTORY[pid].price = pNum;
              }
            }
          }
        });
      }
    } catch (_) {}
    syncAllPriceElementsUI();
    updateCartUI();
    syncStockStatusUI();
    if (typeof renderCheckoutSummary === "function") renderCheckoutSummary();
  }
  if (
    e.key === "odd_coupon" ||
    e.key === "odd_coupon_code" ||
    e.key === "odd_coupon_discount" ||
    e.key === "odd_coupon_meta"
  ) {
    appliedCoupon = normalizeCouponCode(
      localStorage.getItem("odd_coupon") ||
        localStorage.getItem("odd_coupon_code"),
    );
    updateCartUI();
    if (typeof renderCheckoutSummary === "function") renderCheckoutSummary();
  }
  if (e.key === "odd_cart") {
    cartState = readStorageJSON("odd_cart", [])
      .filter(
        (item) =>
          item &&
          PRODUCTS[item.id] &&
          Number.isInteger(Number(item.qty)) &&
          Number(item.qty) > 0,
      )
      .map((item) => ({ id: item.id, qty: Number(item.qty) }));
    updateCartUI();
    if (typeof renderCheckoutSummary === "function") renderCheckoutSummary();
  }
});

window.addEventListener("odd:inventory-updated", () => {
  refreshStoreState();
  syncStockStatusUI();
});

function initScrollSpy() {
  const sections = [
    { id: "story", link: "index.html#story" },
    { id: "comparison", link: "index.html#comparison" },
    { id: "showcase", link: "index.html#showcase" },
    { id: "hero-top", link: "index.html" }, // fallback for top
  ];

  window.addEventListener("scroll", () => {
    let current = "";
    const scrollPos = window.scrollY + 200; // offset

    // Check from bottom to top
    for (let s of sections) {
      if (s.id === "hero-top") {
        if (scrollPos < 500) {
          current = s.link;
          break;
        }
        continue;
      }
      const el = document.getElementById(s.id);
      if (el && el.offsetTop <= scrollPos) {
        current = s.link;
        break;
      }
    }

    if (current) {
      document.querySelectorAll(".main-nav-link").forEach((a) => {
        if (a.getAttribute("href") === current) {
          a.classList.add("active");
        } else {
          // don't remove if it's an external link like shop.html that shouldn't be active anyway
          if (
            a.getAttribute("href") !== "shop.html" ||
            current === "shop.html"
          ) {
            a.classList.remove("active");
          }
        }
      });
    }
  });
}

/* ==========================================================================
   QUICK VIEW & ACCOUNT MODAL JS ENGINE
   ========================================================================== */

let currentQvId = "phantom";
let currentQvQty = 1;

function openQuickView(productId) {
  const targetId = productId || "phantom";
  const prod =
    typeof PRODUCTS !== "undefined" && PRODUCTS[targetId]
      ? PRODUCTS[targetId]
      : {
          id: targetId,
          name: targetId.charAt(0).toUpperCase() + targetId.slice(1),
          price: 899,
          notes: "Luxury Perfume",
          bottleImage:
            targetId === "lucid"
              ? "Lucid-lifestyle.webp"
              : targetId === "first-move"
                ? "First Move-lifestyle.webp"
                : targetId === "hamper"
                  ? "Trio Gift Hamper.webp"
                  : "Phantom-lifestyle.webp",
        };

  currentQvId = targetId;
  currentQvQty = 1;

  const modal = document.getElementById("quick-view-modal");
  if (!modal) {
    if (typeof addToCart === "function") addToCart(targetId);
    return;
  }

  const title = modal.querySelector(".qv-title");
  if (title) title.innerText = prod.name;

  const price = modal.querySelector(".qv-price");
  if (price) {
    const avail = getProductAvailability(targetId);
    const livePrice = Number(avail.price || prod.price || 1999);
    const origPrice =
      prod.originalPrice != null && Number(prod.originalPrice) > livePrice
        ? Number(prod.originalPrice)
        : null;
    if (origPrice && origPrice > livePrice) {
      const discount = Math.round(((origPrice - livePrice) / origPrice) * 100);
      price.innerHTML = `<span class="price-current">&#8377; ${livePrice.toLocaleString("en-IN")}</span> <span class="price-original">&#8377; ${origPrice.toLocaleString("en-IN")}</span> <span class="price-discount-pill">-${discount}%</span>`;
    } else {
      price.innerHTML = `&#8377; ${livePrice.toLocaleString("en-IN")}`;
    }
  }

  const img = modal.querySelector(".quick-view-bottle-img");
  if (img) img.src = "assets/images/" + prod.bottleImage + "?v=13.0";

  const brand = modal.querySelector(".qv-brand");
  if (brand) brand.innerText = "ODD PERFUME · " + (prod.notes || "");

  const link = modal.querySelector(".qv-full-details-link");
  if (link) link.href = "products-odd-" + targetId + ".html";

  const qtyEl = document.getElementById("qv-qty");
  if (qtyEl) qtyEl.innerText = "1";

  // Synchronize stock state on modal open
  const avail = getProductAvailability(targetId);
  const out = Number(avail.stock) <= 0;
  const addBtn = modal.querySelector(".qv-add-btn");
  if (addBtn) {
    addBtn.disabled = out;
    addBtn.textContent = out ? "Out of stock" : "Add to cart";
  }
  const buyBtn = modal.querySelector(".qv-buy-btn");
  if (buyBtn) {
    buyBtn.disabled = out;
    buyBtn.textContent = out ? "Out of stock" : "Buy now";
  }
  const stockBadge = modal.querySelector(".qv-stock-badge");
  if (stockBadge) {
    stockBadge.classList.toggle("out-of-stock", out);
    stockBadge.innerHTML = out
      ? '<span class="qv-stock-dot"></span> Currently out of stock'
      : '<span class="qv-stock-dot"></span> Available · Ready to ship';
  }

  modal.classList.add("open");
  modal.style.display = "flex";
  modal.style.opacity = "1";
  modal.style.visibility = "visible";
  document.body.classList.add("drawer-open");
}

function closeQuickView() {
  const modal = document.getElementById("quick-view-modal");
  if (modal) {
    modal.classList.remove("open");
    modal.style.display = "none";
    modal.style.opacity = "0";
    modal.style.visibility = "hidden";
  }
  document.body.classList.remove("drawer-open");
}

function updateQvQty(delta) {
  currentQvQty = Math.max(1, currentQvQty + delta);
  const qtyEl = document.getElementById("qv-qty");
  if (qtyEl) qtyEl.innerText = currentQvQty;
}

function addQvToCart() {
  if (typeof addToCart === "function") {
    for (let i = 0; i < currentQvQty; i++) {
      addToCart(currentQvId);
    }
  }
  closeQuickView();
  if (typeof toggleCartDrawer === "function") toggleCartDrawer();
}

function buyNow(productId) {
  const availability =
    typeof getProductAvailability === "function"
      ? getProductAvailability(productId)
      : { stock: 0 };
  if (!availability || Number(availability.stock) <= 0) {
    if (typeof addToCart === "function") addToCart(productId);
    return;
  }
  if (typeof addToCart === "function") addToCart(productId);
  window.location.href = "checkout.html";
}

function buyNowQv() {
  if (typeof addToCart === "function") {
    for (let i = 0; i < currentQvQty; i++) {
      addToCart(currentQvId);
    }
  }
  closeQuickView();
  window.location.href = "checkout.html";
}

function showAddAddressModal() {
  const modal = document.getElementById("edit-address-modal");
  if (modal) {
    modal.classList.add("open");
    modal.style.display = "flex";
  } else {
    if (typeof showToast === "function") showToast("Address manager ready.");
  }
}

function hideAddAddressModal() {
  const modal = document.getElementById("edit-address-modal");
  if (modal) {
    modal.classList.remove("open");
    modal.style.display = "none";
  }
}

function hideEditAddressModal() {
  hideAddAddressModal();
}

function setDefaultAddress(btn) {
  if (typeof showToast === "function")
    showToast("Default shipping address updated.");
}

function checkAdminAccountRole() {
  const session = localStorage.getItem("odd_admin_session");
  const role = localStorage.getItem("odd_role");
  const isAdmin = session || role === "admin";

  if (isAdmin) {
    const nav = document.querySelector(".acc-nav");
    if (nav && !document.getElementById("acc-admin-btn")) {
      const btn = document.createElement("a");
      btn.id = "acc-admin-btn";
      btn.href = "admin.html";
      btn.className = "acc-nav-link";
      btn.style.background = "var(--brand-orange, #E86B32)";
      btn.style.color = "#FFFFFF";
      btn.style.marginTop = "1rem";
      btn.style.fontWeight = "700";
      btn.style.boxSizing = "border-box";
      btn.style.width = "100%";
      btn.style.textAlign = "center";
      btn.textContent = "Go to Admin Portal";
      nav.appendChild(btn);
    }

    // Inject into Desktop Header
    const desktopNav = document.querySelector(".main-desktop-nav");
    if (desktopNav && !document.getElementById("header-admin-btn")) {
      const btn = document.createElement("a");
      btn.id = "header-admin-btn";
      btn.href = "admin.html";
      btn.className = "main-nav-link";
      btn.style.color = "var(--brand-orange, #E86B32)";
      btn.style.fontWeight = "700";
      btn.textContent = "Admin Portal";
      desktopNav.appendChild(btn);
    }

    // Inject into Mobile Drawer
    const mobileDrawerContent = document.querySelector(
      ".mobile-nav-drawer .drawer-content",
    );
    if (mobileDrawerContent && !document.getElementById("mobile-admin-btn")) {
      const btn = document.createElement("a");
      btn.id = "mobile-admin-btn";
      btn.href = "admin.html";
      btn.style.color = "var(--brand-orange, #E86B32)";
      btn.style.fontWeight = "700";
      btn.textContent = "Admin Portal";

      // Insert before the footer
      const footer = mobileDrawerContent.querySelector(".drawer-footer");
      if (footer) {
        mobileDrawerContent.insertBefore(btn, footer);
      } else {
        mobileDrawerContent.appendChild(btn);
      }
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  checkAdminAccountRole();
  initProductGallerySwipe();
  initProductImageLightbox();
  initProductCardInteractions();

  // Meta Pixel + CAPI ViewContent on product detail pages
  const detailTitle = document.querySelector(".product-detail-title");
  const detailPriceEl = document.querySelector(".product-detail-price[data-product]");
  if (detailTitle && detailPriceEl) {
    const pid = detailPriceEl.getAttribute("data-product");
    const prod = PRODUCTS[pid];
    if (prod) {
      const avail = getProductAvailability(pid);
      trackMetaFunnelEvent("ViewContent", {
        content_ids: [pid],
        content_name: prod.fullName || prod.name,
        content_type: "product",
        value: Number(avail.price || prod.price) || 0,
        currency: "INR",
      });
    }
  }
});

let currentProductSlide = 0;

function switchProductSlide(index) {
  const galleryBox = document.getElementById("productGallery");
  const slider = document.getElementById("gallerySlider");
  if (!slider) return;
  const slides = slider.querySelectorAll(".product-gallery-slide");
  if (!slides.length) return;
  const targetIdx = Math.max(0, Math.min(slides.length - 1, index));
  currentProductSlide = targetIdx;

  if (galleryBox) {
    galleryBox.classList.toggle("is-secondary", targetIdx === 1);
  }

  const dots = document.querySelectorAll(".gallery-dot");
  dots.forEach((d, i) => d.classList.toggle("active", i === targetIdx));
  const btns = document.querySelectorAll(".product-gallery-thumb-btn");
  btns.forEach((b, i) => b.classList.toggle("active", i === targetIdx));
}
window.switchProductSlide = switchProductSlide;

function stepProductSlide(delta) {
  const slider = document.getElementById("gallerySlider");
  if (!slider) return;
  const slides = slider.querySelectorAll(".product-gallery-slide");
  if (!slides.length) return;
  const nextIdx = (currentProductSlide + delta + slides.length) % slides.length;
  switchProductSlide(nextIdx);
}
window.stepProductSlide = stepProductSlide;

function initProductGallerySwipe() {
  const galleryBox = document.getElementById("productGallery");
  const slider = document.getElementById("gallerySlider");
  if (!slider) return;
  const slides = slider.querySelectorAll(".product-gallery-slide");
  if (slides.length <= 1) return;

  if (
    galleryBox &&
    window.matchMedia &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches
  ) {
    galleryBox.addEventListener("mouseenter", () => {
      const dots = document.querySelectorAll(".gallery-dot");
      dots.forEach((d, i) => d.classList.toggle("active", i === 1));
      currentProductSlide = 1;
    });
    galleryBox.addEventListener("mouseleave", () => {
      switchProductSlide(0);
    });
  }

  let startX = 0;
  let startY = 0;
  let isPointerDown = false;
  let isSwiping = false;

  // Touch Swipe
  slider.addEventListener(
    "touchstart",
    (e) => {
      if (!e.touches.length) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      isSwiping = true;
    },
    { passive: true },
  );

  slider.addEventListener(
    "touchmove",
    (e) => {
      if (!isSwiping || !e.touches.length) return;
      const currentX = e.touches[0].clientX;
      const currentY = e.touches[0].clientY;
      const diffX = currentX - startX;
      const diffY = currentY - startY;

      if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 10) {
        // Horizontal swipe gesture in progress
      }
    },
    { passive: true },
  );

  slider.addEventListener(
    "touchend",
    (e) => {
      if (!isSwiping || !e.changedTouches.length) return;
      isSwiping = false;
      const endX = e.changedTouches[0].clientX;
      const endY = e.changedTouches[0].clientY;
      const diffX = endX - startX;
      const diffY = endY - startY;

      if (Math.abs(diffX) > 35 && Math.abs(diffX) > Math.abs(diffY)) {
        if (diffX < 0) {
          stepProductSlide(1); // Swipe left -> next
        } else {
          stepProductSlide(-1); // Swipe right -> prev
        }
      }
    },
    { passive: true },
  );

  // Mouse Drag Swipe for Desktop
  slider.addEventListener("mousedown", (e) => {
    isPointerDown = true;
    startX = e.clientX;
    startY = e.clientY;
  });

  window.addEventListener("mouseup", (e) => {
    if (!isPointerDown) return;
    isPointerDown = false;
    const diffX = e.clientX - startX;
    const diffY = e.clientY - startY;
    if (Math.abs(diffX) > 40 && Math.abs(diffX) > Math.abs(diffY)) {
      if (diffX < 0) {
        stepProductSlide(1);
      } else {
        stepProductSlide(-1);
      }
    }
  });

  // Keep button states in sync with scroll/snap
  slider.addEventListener(
    "scroll",
    () => {
      const width = slider.clientWidth || 1;
      const idx = Math.round(slider.scrollLeft / width);
      if (idx !== currentProductSlide && idx >= 0) {
        currentProductSlide = idx;
        const dots = document.querySelectorAll(".gallery-dot");
        dots.forEach((d, i) => d.classList.toggle("active", i === idx));
        const btns = document.querySelectorAll(".product-gallery-thumb-btn");
        btns.forEach((b, i) => b.classList.toggle("active", i === idx));
      }
    },
    { passive: true },
  );
}
window.initProductGallerySwipe = initProductGallerySwipe;

/* ==========================================================================
   PRODUCT IMAGE DETAIL LIGHTBOX & ZOOM ENGINE
   ========================================================================== */
let activeLightboxIndex = 0;
let lightboxImages = [];

function openProductImageModal(index = 0) {
  const slides = document.querySelectorAll(".product-gallery-slide img");
  if (!slides.length) return;

  lightboxImages = Array.from(slides).map((img, i) => {
    return {
      src: img.currentSrc || img.src,
      alt: img.alt || `ODD Perfume View ${i + 1}`,
      title: img.closest(".product-gallery-slide")?.id === "slide-lifestyle"
        ? "Scent Atmosphere & Lifestyle"
        : "Luxury Bottle & Packaging",
    };
  });

  let modal = document.getElementById("product-image-lightbox");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "product-image-lightbox";
    modal.className = "product-lightbox-backdrop";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", "Product Image Detail View");
    modal.innerHTML = `
      <div class="product-lightbox-content">
        <button type="button" class="product-lightbox-close" aria-label="Close detail view" onclick="closeProductImageModal()">&times;</button>
        <div class="product-lightbox-stage" id="lightbox-stage">
          <img id="lightbox-main-img" src="" alt="ODD Perfume Detail View" class="product-lightbox-main-img">
          <div class="product-lightbox-hint">Click image to toggle 2× zoom</div>
        </div>
        <div class="product-lightbox-footer">
          <div class="product-lightbox-caption" id="lightbox-caption">ODD Perfume</div>
          <div class="product-lightbox-nav">
            <button type="button" class="product-lightbox-btn" onclick="stepLightboxImage(-1)" aria-label="Previous image">&larr;</button>
            <span class="product-lightbox-counter" id="lightbox-counter">1 / 2</span>
            <button type="button" class="product-lightbox-btn" onclick="stepLightboxImage(1)" aria-label="Next image">&rarr;</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeProductImageModal();
    });

    const stage = modal.querySelector("#lightbox-stage");
    stage.addEventListener("click", () => {
      stage.classList.toggle("is-zoomed");
      if (!stage.classList.contains("is-zoomed")) {
        const img = modal.querySelector("#lightbox-main-img");
        if (img) img.style.transformOrigin = "center center";
      }
    });

    stage.addEventListener("mousemove", (e) => {
      if (!stage.classList.contains("is-zoomed")) return;
      const rect = stage.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      const img = modal.querySelector("#lightbox-main-img");
      if (img) img.style.transformOrigin = `${x}% ${y}%`;
    });
  }

  activeLightboxIndex = Math.max(0, Math.min(lightboxImages.length - 1, index));
  updateLightboxView();

  modal.classList.add("is-open");
  document.body.classList.add("drawer-open");
}

function updateLightboxView() {
  const modal = document.getElementById("product-image-lightbox");
  if (!modal || !lightboxImages.length) return;

  const item = lightboxImages[activeLightboxIndex];
  const imgEl = modal.querySelector("#lightbox-main-img");
  const captionEl = modal.querySelector("#lightbox-caption");
  const counterEl = modal.querySelector("#lightbox-counter");
  const stage = modal.querySelector("#lightbox-stage");

  if (stage) stage.classList.remove("is-zoomed");
  if (imgEl) {
    imgEl.src = item.src;
    imgEl.alt = item.alt;
    imgEl.style.transformOrigin = "center center";
  }

  const prodTitle =
    document.querySelector(".product-detail-title")?.textContent?.trim() ||
    "ODD Perfume";
  if (captionEl) {
    captionEl.innerHTML = `<strong>${escapeHTML(prodTitle)}</strong> &mdash; <span style="font-size:0.9rem; color:rgba(255,255,255,0.75);">${escapeHTML(item.title)}</span>`;
  }
  const navEl = modal.querySelector(".product-lightbox-nav");
  if (navEl) {
    navEl.style.display = lightboxImages.length <= 1 ? "none" : "flex";
  }
  if (counterEl) {
    counterEl.textContent = `${activeLightboxIndex + 1} / ${lightboxImages.length}`;
  }
}

function stepLightboxImage(delta) {
  if (!lightboxImages.length) return;
  activeLightboxIndex =
    (activeLightboxIndex + delta + lightboxImages.length) % lightboxImages.length;
  updateLightboxView();
}

function closeProductImageModal() {
  const modal = document.getElementById("product-image-lightbox");
  if (modal) {
    modal.classList.remove("is-open");
    const stage = modal.querySelector("#lightbox-stage");
    if (stage) stage.classList.remove("is-zoomed");
  }
  document.body.classList.remove("drawer-open");
}

window.openProductImageModal = openProductImageModal;
window.closeProductImageModal = closeProductImageModal;
window.stepLightboxImage = stepLightboxImage;

window.addEventListener("keydown", (e) => {
  const modal = document.getElementById("product-image-lightbox");
  if (!modal || !modal.classList.contains("is-open")) return;
  if (e.key === "Escape") closeProductImageModal();
  if (e.key === "ArrowLeft") stepLightboxImage(-1);
  if (e.key === "ArrowRight") stepLightboxImage(1);
});

function initProductImageLightbox() {
  const slides = document.querySelectorAll(".product-gallery-slide");
  if (!slides.length) return;

  slides.forEach((slide, idx) => {
    slide.style.cursor = "pointer";
    slide.setAttribute("title", "Click to view product image");

    slide.addEventListener("click", (e) => {
      if (e.target.closest(".gallery-dots") || e.target.closest(".gallery-dot")) {
        return;
      }
      openProductImageModal(idx);
    });
  });
}
window.initProductImageLightbox = initProductImageLightbox;

function initProductCardInteractions() {
  const DETAIL_URLS = {
    phantom: "products-odd-phantom.html",
    lucid: "products-odd-lucid.html",
    "first-move": "products-odd-first-move.html",
    hamper: "products-odd-hamper.html",
  };

  const cards = document.querySelectorAll(".product-card[data-product]");
  if (!cards.length) return;

  cards.forEach((card) => {
    const prodId = card.getAttribute("data-product");
    const targetUrl = card.getAttribute("data-href") || DETAIL_URLS[prodId];
    const mediaBox = card.querySelector(".product-door-container");
    const dots = card.querySelectorAll(".card-media-dot");
    const hasSecondaryMedia = !card.classList.contains("is-single-media") && Boolean(card.querySelector(".door-img-secondary"));

    const setImageIndex = (index) => {
      if (!hasSecondaryMedia) return;
      const showSecondary = index === 1;
      card.classList.toggle("is-secondary", showSecondary);
      dots.forEach((d, idx) => d.classList.toggle("active", idx === (showSecondary ? 1 : 0)));
    };

    // Desktop hover syncs dots cleanly (CSS handles the crossfade under @media hover)
    if (hasSecondaryMedia && window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      card.addEventListener("mouseenter", () => {
        dots.forEach((d, idx) => d.classList.toggle("active", idx === 1));
      });
      card.addEventListener("mouseleave", () => {
        if (!card.dataset.pinnedTouch) {
          setImageIndex(0);
        }
      });
    }

    // Dot click switches image without triggering card navigation
    if (hasSecondaryMedia) {
      dots.forEach((dot, idx) => {
        dot.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          setImageIndex(idx);
        });
      });
    }

    // Touch swipe on mobile to toggle between primary and secondary images
    if (hasSecondaryMedia && mediaBox) {
      let startX = 0;
      let startY = 0;
      let isHorizontalSwipe = false;

      mediaBox.addEventListener(
        "touchstart",
        (e) => {
          if (!e.touches || !e.touches.length) return;
          startX = e.touches[0].clientX;
          startY = e.touches[0].clientY;
          isHorizontalSwipe = false;
        },
        { passive: true },
      );

      mediaBox.addEventListener(
        "touchmove",
        (e) => {
          if (!e.touches || !e.touches.length) return;
          const dx = e.touches[0].clientX - startX;
          const dy = e.touches[0].clientY - startY;
          if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) {
            isHorizontalSwipe = true;
          }
        },
        { passive: true },
      );

      mediaBox.addEventListener(
        "touchend",
        (e) => {
          if (!e.changedTouches || !e.changedTouches.length) return;
          const dx = e.changedTouches[0].clientX - startX;
          const dy = e.changedTouches[0].clientY - startY;
          if (isHorizontalSwipe || (Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy))) {
            card.dataset.justSwiped = String(Date.now());
            const currentlySecondary = card.classList.contains("is-secondary");
            if (dx < 0) {
              setImageIndex(1);
            } else if (dx > 0) {
              setImageIndex(0);
            } else {
              setImageIndex(currentlySecondary ? 0 : 1);
            }
          }
        },
        { passive: true },
      );
    }

    // Make the entire card clickable (excluding buttons, links, and recent swipes)
    if (targetUrl) {
      if (!card.hasAttribute("tabindex")) card.setAttribute("tabindex", "0");
      card.addEventListener("click", (e) => {
        if (e.target.closest("button, a, input, select, .card-actions, .card-media-dots")) {
          return;
        }
        const lastSwipe = Number(card.dataset.justSwiped || 0);
        if (Date.now() - lastSwipe < 450) {
          return;
        }
        window.location.href = targetUrl;
      });
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && e.target === card) {
          window.location.href = targetUrl;
        }
      });
    }
  });
}
window.initProductCardInteractions = initProductCardInteractions;

// Global Resilient Image Extension Fallback (webp <-> jpeg)
if (typeof window !== "undefined" && typeof document !== "undefined") {
  document.addEventListener(
    "error",
    function (e) {
      const target = e.target;
      if (target && target.tagName === "IMG" && target.src) {
        if (/\.webp(\?.*)?$/i.test(target.src) && !target.dataset.triedJpeg) {
          target.dataset.triedJpeg = "1";
          target.src = target.src.replace(/\.webp(\?.*)?$/i, ".jpeg$1");
        } else if (
          /\.jpeg(\?.*)?$/i.test(target.src) &&
          !target.dataset.triedWebp
        ) {
          target.dataset.triedWebp = "1";
          target.src = target.src.replace(/\.jpeg(\?.*)?$/i, ".webp$1");
        }
      }
    },
    true,
  );
}
