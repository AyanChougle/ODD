/* Home Page JavaScript Logic */

const showcaseItems = ['phantom', 'lucid', 'first-move', 'hamper'];
let activeShowcaseIndex = 1;
let suppressSlideClickUntil = 0;

function getShowcaseTotal() {
  const slideCount = document.querySelectorAll('.carousel-slide').length;
  return slideCount > 0 ? slideCount : showcaseItems.length;
}

document.addEventListener('DOMContentLoaded', () => {
  updateShowcaseCarousel();
  initShowcaseSwipe();
  initHeroBestSellerCard();
  initHeroInteractiveCard();

  // Background video autoplay guarantee
  const heroVideo = document.getElementById('hero-bg-video');
  if (heroVideo) {
    heroVideo.muted = true;
    const playPromise = heroVideo.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        const triggerPlay = () => {
          heroVideo.play().catch(() => {});
        };
        window.addEventListener('click', triggerPlay, { once: true });
        window.addEventListener('touchstart', triggerPlay, { once: true });
        window.addEventListener('scroll', triggerPlay, { once: true });
      });
    }
  }
});

// --- 3D Perspective Showcase Carousel Engine ---
function rotateShowcase(direction) {
  const total = getShowcaseTotal();
  if (direction === 'next') {
    activeShowcaseIndex = (activeShowcaseIndex + 1) % total;
  } else if (direction === 'prev') {
    activeShowcaseIndex = (activeShowcaseIndex - 1 + total) % total;
  }
  updateShowcaseCarousel();
}

const SHOWCASE_PRODUCTS = ['phantom', 'lucid', 'first-move', 'hamper'];

function selectShowcaseSlide(index) {
  if (Date.now() < suppressSlideClickUntil) return;
  const parsed = Number(index);
  if (!Number.isFinite(parsed)) return;
  const total = getShowcaseTotal();
  const targetIdx = ((Math.round(parsed) % total) + total) % total;

  // If clicked slide is already active in center, clicking it goes into product details!
  if (targetIdx === activeShowcaseIndex) {
    const prod = SHOWCASE_PRODUCTS[targetIdx];
    if (prod) {
      window.location.href = `products-odd-${prod}.html`;
      return;
    }
  }

  activeShowcaseIndex = targetIdx;
  updateShowcaseCarousel();
}

function updateShowcaseCarousel() {
  const slides = document.querySelectorAll('.carousel-slide');
  if (!slides || slides.length === 0) return;

  const total = slides.length;
  activeShowcaseIndex = ((activeShowcaseIndex % total) + total) % total;

  // Seamless Luxury 4-Item Showcase Map:
  // Phantom (0) -> prev: First Move (2), next: Lucid (1) [Hamper hidden]
  // Lucid (1) -> prev: Phantom (0), next: First Move (2) [Hamper hidden]
  // First Move (2) -> prev: Lucid (1), next: Hamper (3) [Hamper showcased after perfumes]
  // Hamper (3) -> prev: First Move (2), next: Phantom (0) [Wraps back to start]
  let prevIdx, nextIdx;
  if (activeShowcaseIndex === 0) {
    prevIdx = 2; // First Move on left (all 3 perfumes displayed together)
    nextIdx = 1; // Lucid on right
  } else if (activeShowcaseIndex === 1) {
    prevIdx = 0; // Phantom on left
    nextIdx = 2; // First Move on right
  } else if (activeShowcaseIndex === 2) {
    prevIdx = 1; // Lucid on left
    nextIdx = 3; // Hamper on right (after perfumes)
  } else {
    prevIdx = 2; // First Move on left
    nextIdx = 0; // Phantom on right
  }

  slides.forEach((slide, idx) => {
    slide.classList.remove('active', 'prev', 'next');

    if (idx === activeShowcaseIndex) {
      slide.classList.add('active');
    } else if (idx === prevIdx) {
      slide.classList.add('prev');
    } else if (idx === nextIdx) {
      slide.classList.add('next');
    }
  });

  const dots = document.querySelectorAll('.carousel-dot');
  dots.forEach((dot, idx) => {
    const isActive = idx === activeShowcaseIndex;
    dot.classList.toggle('active', isActive);
    dot.style.background = isActive ? 'var(--brand-orange)' : '#ccc';
    dot.style.width = isActive ? '22px' : '8px';
    dot.style.borderRadius = isActive ? '999px' : '50%';
  });
}

function initShowcaseSwipe() {
  const viewport = document.querySelector('.carousel-viewport');
  if (!viewport) return;

  const SWIPE_THRESHOLD = 38;
  const AXIS_LOCK_DISTANCE = 10;

  let startX = 0;
  let startY = 0;
  let tracking = false;
  let lockedAxis = null; // 'x' | 'y' | null
  let activePointerId = null;
  let lastTouchEndTime = 0;

  const isInteractiveTarget = (target) => {
    if (!target || typeof target.closest !== 'function') return false;
    return Boolean(target.closest('.slide-actions, button, a, input, textarea, select'));
  };

  const beginSwipe = (clientX, clientY, target) => {
    if (isInteractiveTarget(target)) {
      tracking = false;
      return false;
    }
    startX = clientX;
    startY = clientY;
    tracking = true;
    lockedAxis = null;
    viewport.classList.add('is-swiping');
    return true;
  };

  const finishSwipe = (endX) => {
    if (!tracking) return;
    const dx = endX - startX;
    tracking = false;
    viewport.classList.remove('is-swiping');

    if (lockedAxis === 'x' || Math.abs(dx) >= SWIPE_THRESHOLD) {
      suppressSlideClickUntil = Date.now() + 180;
      if (dx <= -SWIPE_THRESHOLD) {
        rotateShowcase('next');
      } else if (dx >= SWIPE_THRESHOLD) {
        rotateShowcase('prev');
      }
    }
    lockedAxis = null;
  };

  // Native Touch Events for crisp mobile & tablet swiping
  viewport.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) {
      tracking = false;
      return;
    }
    beginSwipe(e.touches[0].clientX, e.touches[0].clientY, e.target);
  }, { passive: true });

  viewport.addEventListener('touchmove', (e) => {
    if (!tracking || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - startX;
    const dy = e.touches[0].clientY - startY;

    if (!lockedAxis && (Math.abs(dx) > AXIS_LOCK_DISTANCE || Math.abs(dy) > AXIS_LOCK_DISTANCE)) {
      lockedAxis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    if (lockedAxis === 'x' && e.cancelable) {
      e.preventDefault();
    }
  }, { passive: false });

  viewport.addEventListener('touchend', (e) => {
    lastTouchEndTime = Date.now();
    if (!tracking) return;
    const touch = e.changedTouches && e.changedTouches[0];
    finishSwipe(touch ? touch.clientX : startX);
  }, { passive: true });

  viewport.addEventListener('touchcancel', () => {
    tracking = false;
    lockedAxis = null;
    viewport.classList.remove('is-swiping');
  }, { passive: true });

  // Pointer / mouse drag fallback for tablet styluses and desktop trackpads/mice
  viewport.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || Date.now() - lastTouchEndTime < 400) return;
    if (e.button !== undefined && e.button !== 0) return;
    if (beginSwipe(e.clientX, e.clientY, e.target)) {
      activePointerId = e.pointerId;
    }
  });

  viewport.addEventListener('pointermove', (e) => {
    if (!tracking || e.pointerId !== activePointerId) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (!lockedAxis && (Math.abs(dx) > AXIS_LOCK_DISTANCE || Math.abs(dy) > AXIS_LOCK_DISTANCE)) {
      lockedAxis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
  });

  const endPointer = (e) => {
    if (e.pointerId !== activePointerId) return;
    activePointerId = null;
    finishSwipe(e.clientX);
  };

  viewport.addEventListener('pointerup', endPointer);
  viewport.addEventListener('pointercancel', () => {
    activePointerId = null;
    tracking = false;
    lockedAxis = null;
    viewport.classList.remove('is-swiping');
  });

  // Prevent native image drag from hijacking swipe gestures
  viewport.addEventListener('dragstart', (e) => {
    if (e.target && e.target.tagName === 'IMG') {
      e.preventDefault();
    }
  });
}

function resolveBestSellingPerfumeId() {
  const perfumeIds = ['phantom', 'lucid', 'first-move'];
  const inv = typeof STORE_INVENTORY !== 'undefined' ? STORE_INVENTORY : {};
  const prods = typeof PRODUCTS !== 'undefined' ? PRODUCTS : {};

  // 1. Prefer live database bestSellerId if hydrated from /api/products
  if (typeof window.__ODD_BEST_SELLER_ID === 'string' && perfumeIds.includes(window.__ODD_BEST_SELLER_ID)) {
    const id = window.__ODD_BEST_SELLER_ID;
    const stock = inv[id] ? Number(inv[id].stock) : 1;
    if (stock > 0) return { id, soldCount: Number(prods[id]?.soldCount || 0) };
  }

  // 2. Fallback: aggregate sales from hydrated PRODUCTS.soldCount or cached local orders
  const counts = { phantom: 0, lucid: 0, 'first-move': 0 };
  let hasApiCounts = false;
  perfumeIds.forEach((id) => {
    if (prods[id] && Number(prods[id].soldCount) > 0) {
      counts[id] = Number(prods[id].soldCount);
      hasApiCounts = true;
    }
  });

  if (!hasApiCounts) {
    try {
      const orders = JSON.parse(localStorage.getItem('odd_admin_orders') || '[]');
      if (Array.isArray(orders)) {
        orders.forEach((order) => {
          const st = String(order?.status || '').toLowerCase();
          if (st === 'cancelled') return;
          const items = Array.isArray(order?.items) ? order.items : [];
          items.forEach((item) => {
            const raw = String(item?.id || item?.sku || item?.name || '').toLowerCase();
            let pid = null;
            if (raw.includes('phantom') || raw.includes('ph-001')) pid = 'phantom';
            else if (raw.includes('lucid') || raw.includes('lc-003')) pid = 'lucid';
            else if (raw.includes('first') || raw.includes('fm-002')) pid = 'first-move';
            if (pid) counts[pid] += Math.max(1, Number(item?.qty || item?.quantity || 1));
          });
        });
      }
    } catch (e) {}
  }

  const inStock = perfumeIds.filter((id) => (inv[id] ? Number(inv[id].stock) > 0 : true));
  const pool = inStock.length ? inStock : perfumeIds;
  pool.sort((a, b) => (counts[b] - counts[a]) || (perfumeIds.indexOf(a) - perfumeIds.indexOf(b)));
  const topId = pool[0] || 'phantom';
  return { id: topId, soldCount: counts[topId] || 0 };
}

function renderHeroBestSellerCard() {
  const card = document.getElementById('hero-launch-interactive-card');
  if (!card || typeof PRODUCTS === 'undefined') return;

  const { id, soldCount } = resolveBestSellingPerfumeId();
  const prod = PRODUCTS[id] || PRODUCTS.phantom;
  if (!prod) return;

  const avail = typeof getProductAvailability === 'function'
    ? getProductAvailability(id)
    : { price: prod.price, stock: 1, isAvailable: true };

  const detailHref = `products-odd-${id}.html`;
  const imgFile = prod.carouselImage || prod.bottleImage || 'Phantom Single bottle.webp';
  const livePrice = Number(avail.price || prod.price || 1999);

  const imgEl = document.getElementById('hero-bestseller-img');
  const badgeEl = document.getElementById('hero-bestseller-badge');
  const notesEl = document.getElementById('hero-bestseller-notes');
  const nameEl = document.getElementById('hero-bestseller-name');
  const priceEl = document.getElementById('hero-bestseller-price');
  const taglineEl = document.getElementById('hero-bestseller-tagline');
  const cartBtn = document.getElementById('hero-bestseller-cart-btn');
  const linkEl = document.getElementById('hero-bestseller-link');
  const imgLinkEl = document.getElementById('hero-bestseller-img-link');

  if (imgEl) {
    imgEl.src = `assets/images/${imgFile}?v=10.0`;
    imgEl.alt = `ODD ${prod.name} — Best Selling Perfume`;
  }
  if (badgeEl) {
    badgeEl.textContent = soldCount > 0 ? `#1 BEST SELLER · ${soldCount} SOLD` : 'BEST SELLER · #1 PICK';
  }
  if (notesEl) notesEl.textContent = prod.notes || '';
  if (nameEl) nameEl.textContent = prod.name || 'Phantom';
  if (priceEl) priceEl.textContent = `₹${livePrice.toLocaleString('en-IN')}`;
  if (taglineEl) taglineEl.textContent = prod.tagline ? `"${prod.tagline}"` : '';
  if (linkEl) linkEl.href = detailHref;
  if (imgLinkEl) imgLinkEl.href = detailHref;
  if (cartBtn) {
    cartBtn.setAttribute('onclick', `addToCart('${id}')`);
    if (avail.isAvailable === false || avail.stock <= 0) {
      cartBtn.disabled = true;
      cartBtn.textContent = 'Out of Stock';
    } else {
      cartBtn.disabled = false;
      cartBtn.textContent = 'Add To Cart';
    }
  }
}

function initHeroBestSellerCard() {
  renderHeroBestSellerCard();
  window.addEventListener('odd:products-hydrated', renderHeroBestSellerCard);
}

// --- Editorial Launch Console Engine ---
// 3D Perspective Tilt & Specular Light Engine
function initHeroInteractiveCard() {
  const card = document.getElementById('hero-launch-interactive-card');
  const glow = document.getElementById('hero-card-glow');
  if (!card) return;

  const handleMouseMove = (e) => {
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const rotateX = ((y - centerY) / centerY) * -5;
    const rotateY = ((x - centerX) / centerX) * 5;

    card.style.transform = `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-3px)`;
    if (glow) {
      glow.style.opacity = '1';
      glow.style.background = `radial-gradient(circle at ${x}px ${y}px, rgba(230, 92, 43, 0.22) 0%, rgba(255, 255, 255, 0.05) 40%, transparent 70%)`;
    }
  };

  const handleMouseLeave = () => {
    card.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg) translateY(0)';
    if (glow) {
      glow.style.opacity = '0';
    }
  };

  card.addEventListener('mousemove', handleMouseMove);
  card.addEventListener('mouseleave', handleMouseLeave);
}

// Minimal Drop Alert Toggle & Subscription
function toggleHeroVipForm() {
  const drawer = document.getElementById('hero-vip-drawer');
  if (!drawer) return;
  const isOpen = drawer.classList.contains('open');
  drawer.classList.toggle('open', !isOpen);
  drawer.setAttribute('aria-hidden', isOpen ? 'true' : 'false');
  if (!isOpen) {
    const input = document.getElementById('hero-vip-email');
    if (input) setTimeout(() => input.focus(), 120);
  }
}

async function handleHeroVipSubmit(e) {
  if (e && e.preventDefault) e.preventDefault();
  const emailInput = document.getElementById('hero-vip-email');
  const btn = document.getElementById('hero-vip-btn');
  const msgEl = document.getElementById('hero-vip-msg');
  if (!emailInput || !msgEl) return;

  const email = emailInput.value.trim();
  if (!email || !email.includes('@')) {
    msgEl.textContent = 'Please enter a valid email address.';
    msgEl.className = 'hero-vip-feedback error';
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.textContent = '...';
  }

  try {
    const res = await fetch('/api/newsletter/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email, source: 'hero_launch_card' })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success) {
      msgEl.textContent = 'Access reserved. We will alert you at midnight.';
      msgEl.className = 'hero-vip-feedback success';
      emailInput.value = '';
    } else {
      msgEl.textContent = data.error || 'Access confirmed. You are on the first-access list.';
      msgEl.className = 'hero-vip-feedback success';
    }
  } catch (err) {
    msgEl.textContent = 'Registered. You will receive private drop access.';
    msgEl.className = 'hero-vip-feedback success';
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Notify Me';
    }
  }
}

// Global Exports
window.rotateShowcase = rotateShowcase;
window.selectShowcaseSlide = selectShowcaseSlide;
window.toggleHeroVipForm = toggleHeroVipForm;
window.handleHeroVipSubmit = handleHeroVipSubmit;
