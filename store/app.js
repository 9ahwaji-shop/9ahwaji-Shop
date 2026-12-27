/**
 * 9ahwaji Store — Interactive Storefront, Customer Accounts, Live API Sync & WhatsApp Checkout
 */

(() => {
  const STORAGE_CART_KEY = "9ahwaji_store_cart_v2";
  const STORAGE_LANG_KEY = "9ahwaji_store_lang_v2";
  const STORAGE_UID_KEY = "9ahwaji_store_uid_v1";
  const STORAGE_USER_TOKEN = "9ahwaji_user_token_v1";
  const STORAGE_REVIEWS_KEY = "9ahwaji_store_reviews_v1";

  const STAR_SVG_PATH = "M12 2.2l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.1l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.2z";

  const WA_SVG_SM = `<svg class="wa-icon wa-icon-sm" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.59 5.96L0 24l6.29-1.65a11.88 11.88 0 0 0 5.77 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.47-8.42zM12.07 21.8h-.01a9.87 9.87 0 0 1-5.04-1.38l-.36-.21-3.73.98.99-3.64-.24-.37a9.84 9.84 0 0 1-1.52-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.84 9.84 0 0 1 2.89 7c0 5.45-4.44 9.87-9.88 9.87zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.08-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.21 5.09 4.5.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z"/></svg>`;

  const storeData = {
    config: structuredCloneSafe(STORE_CONFIG),
    translations: structuredCloneSafe(TRANSLATIONS),
    featuredSlides: structuredCloneSafe(FEATURED_SLIDES),
    diamonds: structuredCloneSafe(DIAMOND_PACKS),
    codes: structuredCloneSafe(REDEEM_CODES),
    skins: structuredCloneSafe(SKINS_AND_MORE),
    faqs: structuredCloneSafe(FAQS)
  };

  function structuredCloneSafe(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  const state = {
    lang: localStorage.getItem(STORAGE_LANG_KEY) || "en",
    activeCategory: "",
    quickEra: "FF 2026",
    skinSubcat: "all",
    searchQuery: "",
    cart: loadCart(),
    checkoutEra: "FF 2026",
    pricingTier: "d17",
    checkoutPayment: storeData.config.paymentMethods[0].label,
    activeModalProduct: null,
    currentOrderId: null,
    carouselIndex: 0,
    carouselTimer: null,
    userToken: localStorage.getItem(STORAGE_USER_TOKEN) || "",
    user: null,
    reviews: [],
    reviewRating: 5
  };

  function loadCart() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_CART_KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveCart() {
    localStorage.setItem(STORAGE_CART_KEY, JSON.stringify(state.cart));
  }

  function t(key) {
    const dict = storeData.translations[state.lang] || {};
    const fallback = storeData.translations.en || storeData.translations.tn || {};
    return dict[key] || fallback[key] || key;
  }

  function formatNum(num) {
    const n = Number(num);
    return Number.isInteger(n) ? String(n) : n.toFixed(1);
  }

  function formatPrice(num) {
    return `${formatNum(num)} ${storeData.config.currency}`;
  }

  function getEffectivePrice(product, tier = state.pricingTier) {
    if (!product) return 0;
    if (tier === "recharge" && product.priceRecharge && Number(product.priceRecharge) > 0) {
      return Number(product.priceRecharge);
    }
    return Number(product.price);
  }

  function renderDualRateBar(product) {
    if (!product || !product.priceRecharge || Number(product.priceRecharge) === Number(product.price)) return "";
    const isRech = state.pricingTier === "recharge";
    return `
      <div class="dual-rate-note" dir="ltr">
        <span class="${!isRech ? "active-rate" : ""}">D17/Flouci: ${formatNum(product.price)} ${storeData.config.currency}</span>
        <span class="${isRech ? "active-rate" : ""}">Oor/Org: ${formatNum(product.priceRecharge)} ${storeData.config.currency}</span>
      </div>
    `;
  }

  const IS_FILE_MODE = window.location.protocol === "file:";
  const IS_GH_PAGES = /\.github\.io$/i.test(window.location.hostname);
  const IS_STATIC_HOST = IS_FILE_MODE || IS_GH_PAGES;
  const IS_CLOUD_LIVE = IS_GH_PAGES && Boolean(window.FirebaseLive);
  const GH_OWNER = IS_GH_PAGES ? window.location.hostname.split(".")[0] : "9ahwaji-shop";
  const GH_REPO = IS_GH_PAGES ? window.location.pathname.split("/").filter(Boolean)[0] || "9ahwaji-Shop" : "9ahwaji-Shop";
  const GH_STORE_OVERRIDE_KEY = "9ahwaji_gh_store_override_v1";
  const STATIC_USERS_KEY = "9ahwaji_static_users_v1";
  const STATIC_ORDERS_KEY = "9ahwaji_static_orders_v1";
  const CLOUD_IMG_PLACEHOLDER =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='64' viewBox='0 0 64 64'%3E%3Crect fill='%2311131A' width='64' height='64'/%3E%3C/svg%3E";
  const syncChannel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("9ahwaji_live_sync") : null;
  let lastGhApiProbe = 0;

  function isCloudImg(src) {
    return Boolean(window.FirebaseLive && window.FirebaseLive.isFsImageRef(src));
  }

  function fsImgAttr(src) {
    return isCloudImg(src) ? ` data-fs-img="${escapeHtml(String(src))}"` : "";
  }

  function hydrateCloudImages(root = document) {
    if (window.FirebaseLive) window.FirebaseLive.hydrateImages(root);
  }

  function broadcastSync(type, payload = null) {
    if (!syncChannel) return;
    try {
      syncChannel.postMessage({ type, payload, at: Date.now() });
    } catch {
      // Ignore BroadcastChannel errors
    }
  }

  function assetUrl(src) {
    const val = String(src || "").trim();
    if (!val) return "./assets/logo.jpg";
    if (isCloudImg(val)) return window.FirebaseLive.getCachedImage(val) || CLOUD_IMG_PLACEHOLDER;
    if (/^(https?:|data:)/i.test(val)) return val;
    if (val === "logo.jpg" || val === "/logo.jpg") return "./assets/logo.jpg";
    if (val.startsWith("../")) return `.${val.slice(2)}`;
    if (val.startsWith("./")) return val;
    if (val.startsWith("/")) return `.${val}`;
    return `./${val}`;
  }

  function toRawGitHubAssetUrl(src) {
    if (!IS_GH_PAGES) return "";
    const val = String(src || "").trim();
    if (!val || isCloudImg(val) || /^(https?:|data:)/i.test(val)) return "";
    const clean = assetUrl(val).replace(/^\.\//, "/");
    if (!clean.startsWith("/assets/")) return "";
    return `https://raw.githubusercontent.com/${GH_OWNER}/${GH_REPO}/main${clean}`;
  }

  function syncRouteLinks() {
    const pfUrl = (storeData.config.portfolio && storeData.config.portfolio.portfolioUrl || "").trim();
    document.querySelectorAll('[data-route="portfolio"]').forEach((a) => {
      const targetEl = a.parentElement && a.parentElement.tagName === "LI" ? a.parentElement : a;
      if (pfUrl) {
        a.setAttribute("href", pfUrl);
        a.setAttribute("target", "_blank");
        a.setAttribute("rel", "noopener noreferrer");
        targetEl.classList.remove("hidden");
      } else {
        targetEl.classList.add("hidden");
      }
    });
  }

  function openWhatsApp(url) {
    const win = window.open(url, "_blank", "noopener,noreferrer");
    if (!win) {
      const a = document.createElement("a");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  }

  function syncPricingTierUI() {
    document.querySelectorAll("#quick-pay-toggle [data-pay-tier]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.payTier === state.pricingTier);
    });
    document.querySelectorAll("#store-pay-tier-switch [data-pay-tier]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.payTier === state.pricingTier);
    });
    const ff26Base = visibleOnly(storeData.diamonds).filter((d) => d.era === "FF 2026" && !d.special && d.priceRecharge);
    const d17El = document.getElementById("rate-summary-d17");
    const recEl = document.getElementById("rate-summary-recharge");
    if (ff26Base.length && d17El && recEl) {
      d17El.textContent = `${ff26Base.map((d) => formatNum(d.price)).join(" • ")} ${storeData.config.currency}`;
      recEl.textContent = `${ff26Base.map((d) => formatNum(d.priceRecharge)).join(" • ")} ${storeData.config.currency}`;
    }
  }

  function setPricingTier(tier, syncCheckoutMethod = true) {
    state.pricingTier = tier === "recharge" ? "recharge" : "d17";
    if (syncCheckoutMethod && storeData.config.paymentMethods) {
      const currentMethod = storeData.config.paymentMethods.find((m) => m.label === state.checkoutPayment);
      const currentTier = currentMethod && currentMethod.tier ? currentMethod.tier : "d17";
      if (currentTier !== state.pricingTier) {
        const match = storeData.config.paymentMethods.find((m) => (m.tier || "d17") === state.pricingTier);
        if (match) state.checkoutPayment = match.label;
      }
    }
    syncPricingTierUI();
    populateQuickPacks();
    renderSpotlight();
    renderCatalog();
    renderPaymentPills();
    renderCart();
    if (state.activeModalProduct) {
      document.getElementById("modal-price").innerHTML = renderPriceHtml(
        getEffectivePrice(state.activeModalProduct),
        state.activeModalProduct.oldPrice
      );
      const modalDual = document.getElementById("modal-dual-rate");
      if (modalDual) modalDual.innerHTML = renderDualRateBar(state.activeModalProduct) || renderAppChipsHtml(state.activeModalProduct.apps);
    }
  }

  function renderPriceHtml(price, oldPrice) {
    const p = Number(price);
    const old = Number(oldPrice);
    if (old && old > p) {
      const pct = Math.round(((old - p) / old) * 100);
      return `
        <div class="price-tag">
          <span>${formatNum(p)}<small>${storeData.config.currency}</small></span>
          <span class="price-old">${formatNum(old)}</span>
          <span class="discount-badge">-${pct}%</span>
        </div>
      `;
    }
    return `<div class="price-tag"><span>${formatNum(p)}<small>${storeData.config.currency}</small></span></div>`;
  }

  function visibleOnly(list) {
    return (list || []).filter((item) => !item.hidden);
  }

  function getAllProducts() {
    return [...visibleOnly(storeData.diamonds), ...visibleOnly(storeData.codes), ...visibleOnly(storeData.skins)];
  }

  function findProductById(id) {
    return getAllProducts().find((p) => p.id === id);
  }

  function generateOrderId() {
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `#9HW-${rand}`;
  }

  function getStableOrderId() {
    if (!state.currentOrderId) {
      state.currentOrderId = generateOrderId();
    }
    return state.currentOrderId;
  }

  function buildWhatsAppUrl(message) {
    return `https://wa.me/${storeData.config.whatsappNumberRaw}?text=${encodeURIComponent(message)}`;
  }

  function syncConfigBindings() {
    const raw = storeData.config.whatsappNumberRaw;
    const disp = storeData.config.whatsappDisplay;
    const brand = (storeData.config.brandName || "9ahwaji Store").trim();
    const pf = storeData.config.portfolio || {};

    document.querySelectorAll("[data-wa-display]").forEach((el) => {
      el.textContent = disp;
    });

    document.querySelectorAll("[data-wa-link]").forEach((el) => {
      const msg = el.getAttribute("data-wa-text");
      el.href = msg ? `https://wa.me/${raw}?text=${encodeURIComponent(msg)}` : `https://wa.me/${raw}`;
    });

    // Sync Brand Name from Staff Settings
    if (brand) {
      const parts = brand.toUpperCase().split(/\s+/);
      const first = parts[0] || "9AHWAJI";
      const rest = parts.slice(1).join(" ") || "STORE";
      document.querySelectorAll("[data-brand-name]").forEach((el) => {
        el.innerHTML = `${escapeHtml(first)} <span>${escapeHtml(rest)}</span>`;
      });
    }

    // Sync Footer Social Links from Staff Portfolio Settings
    const socialMap = {
      instagram: pf.instagramUrl,
      tiktok: pf.tiktokUrl,
      discord: pf.discordUrl,
      youtube: pf.youtubeUrl,
      facebook: pf.facebookUrl
    };
    Object.entries(socialMap).forEach(([key, url]) => {
      if (!url) return;
      document.querySelectorAll(`[data-social="${key}"]`).forEach((a) => {
        a.href = url;
      });
    });

    syncRouteLinks();
  }

  function showToast(message, isError = false) {
    const container = document.getElementById("toast-container");
    if (!container) return;
    const toast = document.createElement("div");
    toast.className = `toast ${isError ? "toast-error" : ""}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(8px)";
      toast.style.transition = "all 200ms ease";
      setTimeout(() => toast.remove(), 220);
    }, 2800);
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fallback below
      }
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }

  function escapeHtml(str) {
    return String(str || "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }

  function renderSmartMedia(image, alt, mediaMode = "cover") {
    const src = escapeHtml(assetUrl(image));
    const rawAttr = escapeHtml(String(image || ""));
    return `<img src="${src}"${fsImgAttr(image)} data-raw-src="${rawAttr}" alt="${escapeHtml(alt)}" class="media-main" loading="lazy" decoding="async" />`;
  }

  // =========================================================================
  // Live Store Data Loader (/api/store)
  // =========================================================================
  function applyLiveStoreObject(live) {
    if (!live || typeof live !== "object") return;
    if (live.config) storeData.config = { ...storeData.config, ...live.config };
    if (live.translations) {
      Object.keys(live.translations).forEach((lng) => {
        storeData.translations[lng] = {
          ...(storeData.translations[lng] || {}),
          ...live.translations[lng]
        };
      });
    }
    if (Array.isArray(live.featuredSlides)) storeData.featuredSlides = live.featuredSlides;
    if (Array.isArray(live.diamonds)) storeData.diamonds = live.diamonds;
    if (Array.isArray(live.codes)) storeData.codes = live.codes;
    if (Array.isArray(live.skins)) storeData.skins = live.skins;
    if (Array.isArray(live.faqs)) storeData.faqs = live.faqs;

    if (storeData.config.paymentMethods && storeData.config.paymentMethods.length) {
      const exists = storeData.config.paymentMethods.some((m) => m.label === state.checkoutPayment);
      if (!exists) state.checkoutPayment = storeData.config.paymentMethods[0].label;
    }

    // Clamp Spotlight index if featured slides changed
    const activeSlides = getActiveSlides();
    if (state.carouselIndex >= activeSlides.length) state.carouselIndex = 0;

    // Live-refresh open Quick-View Modal if its product was edited or removed
    if (state.activeModalProduct) {
      const refreshed = findProductById(state.activeModalProduct.id);
      if (refreshed) {
        openProductModal(refreshed.id);
      } else {
        closeProductModal();
      }
    }
  }

  function pickNewerStore(a, b) {
    if (!a) return b;
    if (!b) return a;
    const ta = a.updatedAt ? Date.parse(a.updatedAt) || 0 : 0;
    const tb = b.updatedAt ? Date.parse(b.updatedAt) || 0 : 0;
    return tb > ta ? b : a;
  }

  async function loadLiveStoreData(forceFreshApi = false) {
    if (IS_FILE_MODE) return;
    try {
      let best = null;

      if (IS_STATIC_HOST) {
        if (IS_CLOUD_LIVE) {
          try {
            const cloudCatalog = await window.FirebaseLive.getCatalog();
            if (cloudCatalog && typeof cloudCatalog === "object") {
              applyLiveStoreObject(cloudCatalog);
              return;
            }
          } catch {
            // Fall back cleanly to static files / localStorage if offline
          }
        }

        try {
          const overrideRaw = localStorage.getItem(GH_STORE_OVERRIDE_KEY);
          if (overrideRaw) best = JSON.parse(overrideRaw);
        } catch {
          // Ignore malformed local override
        }

        const fetches = [
          fetch(`./data/store-data.json?t=${Date.now()}`, { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null)
        ];

        if (IS_GH_PAGES) {
          // Unlimited direct read from GitHub main branch (no 60 req/hr API rate limit)
          fetches.push(
            fetch(`https://raw.githubusercontent.com/${GH_OWNER}/${GH_REPO}/main/data/store-data.json?t=${Date.now()}`, {
              cache: "no-store"
            })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null)
          );

          // Also check instant 0-second GitHub Contents API (throttled to avoid hitting 60/hr IP limit)
          if (forceFreshApi || Date.now() - lastGhApiProbe > 25000) {
            lastGhApiProbe = Date.now();
            fetches.push(
              fetch(`https://api.github.com/repos/${GH_OWNER}/${GH_REPO}/contents/data/store-data.json?ref=main`, {
                headers: { Accept: "application/vnd.github.raw+json" },
                cache: "no-store"
              })
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null)
            );
          }
        }

        const results = await Promise.all(fetches);
        results.forEach((candidate) => {
          if (candidate && typeof candidate === "object") {
            best = pickNewerStore(best, candidate);
          }
        });
      } else {
        const res = await fetch("/api/store", { cache: "no-store" });
        if (res.ok) best = await res.json();
      }

      if (best) applyLiveStoreObject(best);
    } catch {
      // Gracefully keep data.js fallback
    }
  }

  // =========================================================================
  // Customer Authentication & Account System (/api/users/*)
  // =========================================================================
  function readStaticUsers() {
    try {
      const arr = JSON.parse(localStorage.getItem(STATIC_USERS_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function writeStaticUsers(users) {
    localStorage.setItem(STATIC_USERS_KEY, JSON.stringify(users));
  }

  function localStaticApi(url, options = {}) {
    const body = options.body ? JSON.parse(options.body) : {};
    const users = readStaticUsers();
    const current = state.userToken ? users.find((u) => u.token === state.userToken) : null;

    if (url === "/api/users/check") {
      return { authenticated: Boolean(current), user: current || null };
    }
    if (url === "/api/users/register") {
      const name = String(body.name || "").trim();
      const identifier = String(body.identifier || "").trim().toLowerCase();
      const uid = String(body.uid || "").trim();
      const password = String(body.password || "");
      if (!name || !identifier || password.length < 4) {
        throw new Error("Please fill all required fields (password min 4 chars).");
      }
      if (users.some((u) => u.identifier === identifier)) {
        throw new Error("An account with this email/phone already exists.");
      }
      const token = `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      const user = { id: `u_${Date.now().toString(36)}`, name, identifier, uid, password, token, orders: [] };
      users.push(user);
      writeStaticUsers(users);
      return { ok: true, token, user };
    }
    if (url === "/api/users/login") {
      const identifier = String(body.identifier || "").trim().toLowerCase();
      const password = String(body.password || "");
      const found = users.find((u) => u.identifier === identifier && u.password === password);
      if (!found) throw new Error("Invalid email/phone or password.");
      return { ok: true, token: found.token, user: found };
    }
    if (url === "/api/users/me" && options.method === "PUT") {
      if (!current) throw new Error("Session expired.");
      if (body.name) current.name = String(body.name).trim();
      current.uid = String(body.uid || "").trim();
      writeStaticUsers(users);
      return { ok: true, user: current };
    }
    if (url === "/api/users/logout") {
      return { ok: true };
    }
    if (url === "/api/orders" && options.method === "POST") {
      const orderEntry = {
        orderId: body.orderId,
        items: body.items || [],
        total: body.total || 0,
        uid: body.uid || "",
        ign: body.ign || "",
        era: body.era || "FF 2026",
        payment: body.payment || "WhatsApp",
        note: body.note || "",
        customerName: current ? current.name : String(body.ign || "Client Invité").trim() || "Client Invité",
        customerContact: current ? current.identifier : "",
        status: "En attente",
        createdAt: new Date().toISOString()
      };
      try {
        const list = JSON.parse(localStorage.getItem(STATIC_ORDERS_KEY) || "[]");
        const nextOrders = [orderEntry, ...(Array.isArray(list) ? list : [])].slice(0, 200);
        localStorage.setItem(STATIC_ORDERS_KEY, JSON.stringify(nextOrders));
      } catch {
        // Ignore storage error
      }
      if (IS_CLOUD_LIVE) {
        window.FirebaseLive.createOrder(orderEntry).catch(() => {});
      }
      if (current) {
        current.orders = Array.isArray(current.orders) ? current.orders : [];
        current.orders.unshift(orderEntry);
        if (current.orders.length > 30) current.orders.length = 30;
        writeStaticUsers(users);
        broadcastSync("orders_updated");
        return { ok: true, user: current };
      }
      broadcastSync("orders_updated");
      return { ok: true };
    }
    return { ok: true };
  }

  async function userApi(url, options = {}) {
    if (IS_STATIC_HOST) {
      return localStaticApi(url, options);
    }
    const headers = { ...(options.headers || {}) };
    if (state.userToken) headers["Authorization"] = `Bearer ${state.userToken}`;
    if (options.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    const res = await fetch(url, { ...options, headers, cache: "no-store" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || `Error (${res.status})`);
    return json;
  }

  async function restoreUserSession() {
    if (!state.userToken) {
      renderAuthUI();
      return;
    }
    try {
      const res = await userApi("/api/users/check");
      if (res.authenticated && res.user) {
        state.user = res.user;
        syncUserFieldsToForms();
      } else {
        clearUserSession();
      }
    } catch {
      clearUserSession();
    }
    renderAuthUI();
  }

  function clearUserSession() {
    state.user = null;
    state.userToken = "";
    localStorage.removeItem(STORAGE_USER_TOKEN);
    renderAuthUI();
  }

  function syncUserFieldsToForms() {
    if (!state.user) return;
    if (state.user.uid) persistUid(state.user.uid);
    const ignEl = document.getElementById("checkout-ign");
    if (ignEl && !ignEl.value && state.user.name) {
      ignEl.value = state.user.name;
    }
    const revNameEl = document.getElementById("review-name");
    if (revNameEl && !revNameEl.value && state.user.name) {
      revNameEl.value = state.user.name;
    }
  }

  function renderAuthUI() {
    const navBtn = document.getElementById("auth-open-btn");
    const navLbl = document.getElementById("auth-btn-label");
    const mobLbl = document.getElementById("mobile-auth-label");
    const cartBanner = document.getElementById("cart-auth-banner");
    const guestView = document.getElementById("auth-guest-view");
    const userView = document.getElementById("auth-user-view");

    if (state.user) {
      const shortName = state.user.name.slice(0, 14);
      if (navBtn) navBtn.classList.add("logged-in");
      if (navLbl) navLbl.textContent = shortName;
      if (mobLbl) mobLbl.textContent = shortName;
      if (cartBanner) cartBanner.classList.add("hidden");
      if (guestView) guestView.classList.add("hidden");
      if (userView) userView.classList.remove("hidden");

      document.getElementById("account-avatar").textContent = (state.user.name[0] || "U").toUpperCase();
      document.getElementById("account-name").textContent = state.user.name;
      document.getElementById("account-identifier").textContent = state.user.identifier;
      document.getElementById("profile-uid").value = state.user.uid || "";
      document.getElementById("profile-name").value = state.user.name || "";

      const ordersList = document.getElementById("account-orders-list");
      const orders = Array.isArray(state.user.orders) ? state.user.orders : [];
      if (!orders.length) {
        ordersList.innerHTML = `<div class="order-history-card" style="text-align:center;color:var(--text-muted);">${escapeHtml(t("auth_no_orders"))}</div>`;
      } else {
        ordersList.innerHTML = orders
          .map((o) => {
            const st = o.status || "En attente";
            const stClass = st === "Livrée" ? "status-done" : st === "Annulée" ? "status-cancel" : "status-pending";
            const statusMap = {
              en: { "En attente": "Pending", "Livrée": "Delivered", "Annulée": "Cancelled" },
              ar: { "En attente": "قيد الانتظار", "Livrée": "تم التسليم", "Annulée": "ملغي" }
            };
            const stLabel = (statusMap[state.lang] && statusMap[state.lang][st]) || st;
            return `
          <div class="order-history-card">
            <div class="order-history-top">
              <strong>${escapeHtml(o.orderId)}</strong>
              <span class="order-status ${stClass}">${escapeHtml(stLabel)}</span>
              <span>${formatPrice(o.total)}</span>
            </div>
            <div class="order-history-items">${escapeHtml((o.items || []).join(" • "))}</div>
            <div class="order-history-items" style="margin-top:3px;color:var(--text-dim);">UID: ${escapeHtml(o.uid)} • ${escapeHtml(o.payment || "WhatsApp")}</div>
          </div>
        `;
          })
          .join("");
      }
    } else {
      if (navBtn) navBtn.classList.remove("logged-in");
      if (navLbl) navLbl.textContent = t("nav_login");
      if (mobLbl) mobLbl.textContent = t("nav_login");
      if (cartBanner) cartBanner.classList.remove("hidden");
      if (guestView) guestView.classList.remove("hidden");
      if (userView) userView.classList.add("hidden");
    }
  }

  function openAuthModal(defaultTab = "login") {
    document.getElementById("auth-error").textContent = "";
    switchAuthTab(defaultTab);
    renderAuthUI();
    if (state.userToken && !IS_STATIC_HOST) {
      restoreUserSession();
    }
    document.getElementById("auth-modal-backdrop").classList.add("open");
    document.getElementById("auth-modal-backdrop").setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeAuthModal() {
    document.getElementById("auth-modal-backdrop").classList.remove("open");
    document.getElementById("auth-modal-backdrop").setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  function switchAuthTab(tab) {
    document.querySelectorAll(".auth-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.authTab === tab);
    });
    document.getElementById("store-login-form").classList.toggle("hidden", tab !== "login");
    document.getElementById("store-register-form").classList.toggle("hidden", tab !== "register");
    document.getElementById("auth-error").textContent = "";
  }

  async function recordStoreOrder(payload) {
    try {
      const res = await userApi("/api/orders", {
        method: "POST",
        keepalive: true,
        body: JSON.stringify({
          orderId: payload.orderId,
          items: payload.itemSummaries,
          total: payload.total,
          uid: payload.uid,
          ign: payload.ign,
          era: payload.era,
          payment: payload.pay,
          note: payload.note
        })
      });
      if (res.user) {
        state.user = res.user;
        renderAuthUI();
      }
    } catch {
      // Non-blocking — WhatsApp checkout still opens immediately
    }
  }

  // =========================================================================
  // Language Engine
  // =========================================================================
  function applyLanguage(lang) {
    if (!storeData.translations[lang]) lang = "en";
    state.lang = lang;
    localStorage.setItem(STORAGE_LANG_KEY, lang);

    const dict = storeData.translations[lang];
    document.documentElement.dir = dict.dir || "ltr";
    document.documentElement.lang = lang === "tn" ? "fr" : lang;

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (dict[key]) el.textContent = dict[key];
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const key = el.getAttribute("data-i18n-placeholder");
      if (dict[key]) el.setAttribute("placeholder", dict[key]);
    });

    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.lang === lang);
    });

    syncConfigBindings();
    syncPricingTierUI();
    renderAuthUI();
    renderSpotlight();
    renderCatalog();
    populateQuickPacks();
    renderPaymentPills();
    renderPaymentBadges();
    renderReviews();
    renderFaqs();
    renderCart();
  }

  // =========================================================================
  // Featured Drops Spotlight Carousel
  // =========================================================================
  function getActiveSlides() {
    return (storeData.featuredSlides || []).filter((s) => Boolean(findProductById(s.productId)));
  }

  function renderSpotlight() {
    const section = document.getElementById("featured");
    const stage = document.getElementById("spotlight-stage");
    const thumbs = document.getElementById("spotlight-thumbs");
    if (!stage || !thumbs) return;

    const slides = getActiveSlides();
    if (!slides.length) {
      if (section) section.style.display = "none";
      return;
    }
    if (section) section.style.display = "";

    if (state.carouselIndex >= slides.length) state.carouselIndex = 0;
    const slide = slides[state.carouselIndex];
    const product = findProductById(slide.productId);
    const title = slide.title || product.name;
    const subtitle = slide.subtitle || product.desc;
    const rawImg = product.image || slide.image;
    const img = escapeHtml(assetUrl(rawImg));
    const rawAttr = escapeHtml(String(rawImg || ""));
    const mode = product.mediaMode || slide.mediaMode || "cover";
    const isContain = mode === "contain";

    stage.innerHTML = `
      <div class="spotlight-visual ${isContain ? "media-contain" : ""}" data-open-modal="${slide.productId}">
        <img src="${img}"${fsImgAttr(rawImg)} data-raw-src="${rawAttr}" alt="${escapeHtml(title)}" class="media-main" decoding="async" />
        <span class="rarity-pill ${slide.badgeClass || product.rarityClass || "rarity-gold"}">${escapeHtml(slide.badge || product.rarity || "HOT")}</span>
      </div>
      <div class="spotlight-info">
        <span class="spotlight-eyebrow">${escapeHtml(slide.eyebrow || `FEATURED • ${product.era}`)}</span>
        <h3>${escapeHtml(title)}</h3>
        <p>${escapeHtml(subtitle)}</p>
        <div class="spotlight-price-bar">
          ${renderPriceHtml(getEffectivePrice(product), product.oldPrice)}
          <span class="delivery-chip">${t("badge_instant")}</span>
        </div>
        <div class="spotlight-actions">
          <button type="button" class="btn btn-whatsapp" data-buy-now="${slide.productId}">
            ${WA_SVG_SM} ${t("btn_buy_wa")}
          </button>
          <button type="button" class="btn btn-outline" data-open-modal="${slide.productId}">
            ${t("btn_details")}
          </button>
        </div>
      </div>
    `;

    thumbs.innerHTML = slides
      .map((s, idx) => {
        const p = findProductById(s.productId);
        const sTitle = s.title || (p ? p.name : "");
        const sRawImg = (p && p.image) || s.image || "";
        const sImg = escapeHtml(assetUrl(sRawImg));
        return `
      <button type="button" class="spotlight-thumb ${idx === state.carouselIndex ? "active" : ""}" data-slide-idx="${idx}" aria-label="${escapeHtml(sTitle)}">
        <img src="${sImg}"${fsImgAttr(sRawImg)} data-raw-src="${escapeHtml(String(sRawImg))}" alt="${escapeHtml(sTitle)}" loading="lazy" decoding="async" />
        <span>${escapeHtml(sTitle)}</span>
      </button>
    `;
      })
      .join("");
    hydrateCloudImages(document.getElementById("spotlight-carousel"));
  }

  function stepCarousel(delta) {
    const slides = getActiveSlides();
    if (!slides.length) return;
    state.carouselIndex = (state.carouselIndex + delta + slides.length) % slides.length;
    renderSpotlight();
  }

  function startCarouselAuto() {
    stopCarouselAuto();
    state.carouselTimer = setInterval(() => {
      stepCarousel(1);
    }, 6500);
  }

  function stopCarouselAuto() {
    if (state.carouselTimer) {
      clearInterval(state.carouselTimer);
      state.carouselTimer = null;
    }
  }

  // =========================================================================
  // Visual Store Categories & Drill-Down Catalog Renderer
  // =========================================================================
  const APP_LOGOS = {
    topaz: {
      name: "Topaz Video AI",
      short: "Topaz",
      svg: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" rx="7" fill="#0B1220"/><rect x="1" y="1" width="30" height="30" rx="6" fill="none" stroke="#38BDF8" stroke-opacity="0.65" stroke-width="1.5"/><path d="M7 9h18v4.2h-6.6V24h-4.8V13.2H7V9z" fill="#38BDF8"/><path d="M19.5 17.5L25 24h-5.5v-6.5z" fill="#E0F2FE"/></svg>`
    },
    pr: {
      name: "Premiere Pro",
      short: "Premiere Pro",
      svg: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" rx="7" fill="#00005B"/><rect x="1" y="1" width="30" height="30" rx="6" fill="none" stroke="#9999FF" stroke-opacity="0.7" stroke-width="1.5"/><text x="16" y="21.5" text-anchor="middle" fill="#9999FF" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="14.5" font-weight="800">Pr</text></svg>`
    },
    ae: {
      name: "After Effects",
      short: "After Effects",
      svg: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" rx="7" fill="#00005B"/><rect x="1" y="1" width="30" height="30" rx="6" fill="none" stroke="#9999FF" stroke-opacity="0.7" stroke-width="1.5"/><text x="16" y="21.5" text-anchor="middle" fill="#9999FF" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="14.5" font-weight="800">Ae</text></svg>`
    },
    capcut: {
      name: "CapCut",
      short: "CapCut",
      svg: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" rx="7" fill="#111318"/><rect x="1" y="1" width="30" height="30" rx="6" fill="none" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="1.5"/><path d="M8 10.5l16 11M24 10.5l-16 11" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round"/><rect x="8.5" y="11" width="10" height="10" rx="2.5" fill="none" stroke="#FFFFFF" stroke-width="2"/></svg>`
    },
    am: {
      name: "Alight Motion",
      short: "Alight Motion",
      svg: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" rx="7" fill="#071B1E"/><rect x="1" y="1" width="30" height="30" rx="6" fill="none" stroke="#2DD4BF" stroke-opacity="0.65" stroke-width="1.5"/><circle cx="16" cy="16" r="8.5" fill="none" stroke="#2DD4BF" stroke-width="2.2"/><circle cx="16" cy="16" r="4" fill="none" stroke="#99F6E4" stroke-width="2"/></svg>`
    },
    mobilador: {
      name: "Mobilador Setup",
      short: "Keyboard/Mouse",
      svg: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" rx="7" fill="#14120B"/><rect x="1" y="1" width="30" height="30" rx="6" fill="none" stroke="#FACC15" stroke-opacity="0.65" stroke-width="1.5"/><rect x="6" y="11" width="20" height="10" rx="2.5" fill="none" stroke="#FACC15" stroke-width="1.8"/><path d="M9.5 14.5h2M13.5 14.5h2M17.5 14.5h2M21.5 14.5h1M11 18h10" stroke="#FACC15" stroke-width="1.8" stroke-linecap="round"/></svg>`
    },
    ff: {
      name: "Free Fire",
      short: "Free Fire",
      svg: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" rx="7" fill="#18120B"/><rect x="1" y="1" width="30" height="30" rx="6" fill="none" stroke="#F59E0B" stroke-opacity="0.65" stroke-width="1.5"/><text x="16" y="21.5" text-anchor="middle" fill="#FACC15" font-family="Chakra Petch, Arial, sans-serif" font-size="14" font-weight="800">FF</text></svg>`
    },
    android: {
      name: "Android",
      short: "Android",
      svg: `<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" rx="7" fill="#0B1912"/><rect x="1" y="1" width="30" height="30" rx="6" fill="none" stroke="#22C55E" stroke-opacity="0.6" stroke-width="1.5"/><path d="M10 18a6 6 0 0 1 12 0H10z" fill="#22C55E"/><path d="M12.5 12.2l-1.5-2.2M19.5 12.2l1.5-2.2" stroke="#22C55E" stroke-width="1.6" stroke-linecap="round"/><circle cx="13.8" cy="15.7" r="0.9" fill="#0B1912"/><circle cx="18.2" cy="15.7" r="0.9" fill="#0B1912"/></svg>`
    }
  };

  function renderAppDockHtml(appIds) {
    if (!Array.isArray(appIds) || !appIds.length) return "";
    const tiles = appIds
      .map((id) => APP_LOGOS[id])
      .filter(Boolean)
      .map((a) => `<span class="app-tile" title="${escapeHtml(a.name)}">${a.svg}</span>`)
      .join("");
    return tiles ? `<div class="media-apps-dock">${tiles}</div>` : "";
  }

  function renderAppChipsHtml(appIds) {
    if (!Array.isArray(appIds) || !appIds.length) return "";
    const chips = appIds
      .map((id) => APP_LOGOS[id])
      .filter(Boolean)
      .map(
        (a) => `
      <span class="app-badge-chip" title="${escapeHtml(a.name)}">
        <span class="app-tile">${a.svg}</span>
        <span>${escapeHtml(a.short)}</span>
      </span>
    `
      )
      .join("");
    return chips ? `<div class="app-badges-row">${chips}</div>` : "";
  }

  function getCategoryDefs() {
    const diamonds = visibleOnly(storeData.diamonds);
    const codes = visibleOnly(storeData.codes);
    const skins = visibleOnly(storeData.skins);

    const hasVip7 = diamonds.some((d) => d.id === "vip-7j");
    const hasVip30 = diamonds.some((d) => d.id === "vip-30j");
    const d26Items = diamonds.filter((d) => !d.special && d.era !== "FF 2019");
    const d19Items = diamonds.filter((d) => d.era === "FF 2019");
    const vipItems = [
      ...diamonds.filter((d) => d.special && d.era !== "FF 2019"),
      ...skins.filter((s) => {
        if (s.subcat !== "passes") return false;
        if (s.id === "pass-weekly" && hasVip7) return false;
        if (s.id === "pass-monthly" && hasVip30) return false;
        return true;
      })
    ];
    const montageItems = skins.filter((s) => s.subcat === "montage");
    const ogItems = skins.filter((s) => s.subcat === "og2019");
    const weaponItems = skins.filter((s) => s.subcat === "weapons");
    const megaItems = skins.filter((s) => s.subcat === "megaluck");

    const pickCover = (items, fallbackImg, fallbackMode) => {
      const first = Array.isArray(items) && items.length ? items[0] : null;
      return {
        image: (first && first.image) || fallbackImg,
        mediaMode: (first && first.mediaMode) || fallbackMode
      };
    };

    const d26Cov = pickCover(d26Items, "/assets/recarga-misteriosa-diamonds.jpg", "contain");
    const d19FirstImg = d19Items[0] && d19Items[0].image;
    const d19IsDefault = !d19FirstImg || d19FirstImg === "/assets/ff2019-diamonds-150.jpg";
    const d19Cov = d19IsDefault
      ? { image: "/assets/ff2019-diamonds-pricelist.jpg", mediaMode: "contain" }
      : pickCover(d19Items, "/assets/ff2019-diamonds-pricelist.jpg", "contain");
    const vipCov = pickCover(vipItems, "/assets/skin-besta-graciosa.jpg", "contain");
    const monCov = pickCover(montageItems, "/assets/montage-quality-cc.jpg", "cover");
    const ogCov = pickCover(ogItems, "/assets/top-criminal-azul.jpg", "cover");
    const wepCov = pickCover(weaponItems, "/assets/ak-dragao-flamejante.jpg", "cover");
    const megCov = pickCover(megaItems, "/assets/megaluck-naruto.jpg", "cover");
    const codCov = pickCover(codes, "/assets/pack-trio-armes-or.jpg", "cover");

    return [
      {
        id: "diamonds-2026",
        title: t("cat_d26_title"),
        desc: t("cat_d26_desc"),
        image: d26Cov.image,
        mediaMode: d26Cov.mediaMode,
        cardType: "diamond",
        items: d26Items
      },
      {
        id: "diamonds-2019",
        title: t("cat_d19_title"),
        desc: t("cat_d19_desc"),
        image: d19Cov.image,
        mediaMode: d19Cov.mediaMode,
        cardType: "diamond",
        items: d19Items
      },
      {
        id: "vip-passes",
        title: t("cat_vip_title"),
        desc: t("cat_vip_desc"),
        image: vipCov.image,
        mediaMode: vipCov.mediaMode,
        cardType: "diamond",
        items: vipItems
      },
      {
        id: "montage",
        title: t("cat_montage_title"),
        desc: t("cat_montage_desc"),
        image: monCov.image,
        mediaMode: monCov.mediaMode,
        cardType: "skin",
        apps: ["topaz", "pr", "ae", "capcut", "am"],
        items: montageItems
      },
      {
        id: "og-skins",
        title: t("cat_skins_title"),
        desc: t("cat_skins_desc"),
        image: ogCov.image,
        mediaMode: ogCov.mediaMode,
        cardType: "skin",
        items: ogItems
      },
      {
        id: "weapons",
        title: t("cat_weapons_title"),
        desc: t("cat_weapons_desc"),
        image: wepCov.image,
        mediaMode: wepCov.mediaMode,
        cardType: "skin",
        items: weaponItems
      },
      {
        id: "megaluck",
        title: t("cat_megaluck_title"),
        desc: t("cat_megaluck_desc"),
        image: megCov.image,
        mediaMode: megCov.mediaMode,
        cardType: "skin",
        items: megaItems
      },
      {
        id: "codes",
        title: t("cat_codes_title"),
        desc: t("cat_codes_desc"),
        image: codCov.image,
        mediaMode: codCov.mediaMode,
        cardType: "code",
        items: codes
      }
    ];
  }

  function renderDiamondCardHtml(item) {
    const is2019 = item.era === "FF 2019";
    const tagHtml =
      item.tag === "popular"
        ? `<span class="promo-tag promo-popular">${t("badge_popular")}</span>`
        : item.tag === "best"
        ? `<span class="promo-tag promo-best">${t("badge_best_value")}</span>`
        : "";

    return `
      <article class="diamond-card ${is2019 ? "era-2019" : "era-2026"} ${item.special ? "is-special" : ""}">
        <div class="card-top-badges">
          <span class="era-badge ${item.special ? "era-badge-both" : is2019 ? "era-badge-2019" : "era-badge-2026"}">
            ${escapeHtml(item.era)}
          </span>
          ${tagHtml}
        </div>

        <div class="diamond-card-hero">
          <div class="diamond-thumb" data-open-modal="${item.id}" style="cursor:pointer;">
            <img src="${escapeHtml(assetUrl(item.image))}"${fsImgAttr(item.image)} data-raw-src="${escapeHtml(String(item.image || ""))}" alt="${escapeHtml(item.name)}" loading="lazy" decoding="async" />
          </div>
          <div class="diamond-meta">
            <h3>${escapeHtml(item.name)}</h3>
            <span class="bonus-pill">${escapeHtml(item.bonus || item.rarity || item.amount || "Instant")}</span>
          </div>
        </div>

        <div class="card-price-row">
          ${renderPriceHtml(getEffectivePrice(item), item.oldPrice)}
          ${item.inStock === false ? `<span class="stock-out-chip">On Order</span>` : `<span class="delivery-chip">${t("badge_instant")}</span>`}
        </div>
        ${renderDualRateBar(item)}

        <div class="card-actions">
          <button type="button" class="btn-card-add" data-add-cart="${item.id}">+ ${t("btn_add_cart")}</button>
          <button type="button" class="btn-card-wa" data-buy-now="${item.id}">
            ${WA_SVG_SM} ${t("btn_buy_wa")}
          </button>
        </div>
      </article>
    `;
  }

  function renderCodeCardHtml(item) {
    const eraClass =
      item.era === "FF 2019"
        ? "era-badge-2019"
        : item.era === "FF 2026"
        ? "era-badge-2026"
        : "era-badge-both";
    const isContain = item.mediaMode === "contain";

    return `
      <article class="code-card">
        <div class="code-banner ${isContain ? "media-contain" : ""}" data-open-modal="${item.id}">
          ${renderSmartMedia(item.image, item.name, item.mediaMode)}
          <div class="code-banner-badges">
            <span class="era-badge ${eraClass}">${escapeHtml(item.era)}</span>
            <span class="code-badge">${escapeHtml(item.badge || "CODE")}</span>
          </div>
        </div>

        <div class="code-card-body">
          <div class="code-title-wrap">
            <h3 data-open-modal="${item.id}">${escapeHtml(item.name)}</h3>
            <p class="code-desc">${escapeHtml(item.desc)}</p>
          </div>

          <div class="code-voucher-strip" dir="ltr">
            <span>${escapeHtml(item.codePreview || "9HWJ-CODE-XXXX")}</span>
            <span class="code-lock">${t("badge_code")}</span>
          </div>

          <div class="card-price-row">
            ${renderPriceHtml(getEffectivePrice(item), item.oldPrice)}
            ${item.inStock === false ? `<span class="stock-out-chip">On Order</span>` : `<span class="delivery-chip">${escapeHtml(storeData.config.deliveryTime)}</span>`}
          </div>
          ${renderDualRateBar(item)}

          <div class="card-actions">
            <button type="button" class="btn-card-add" data-add-cart="${item.id}">+ ${t("btn_add_cart")}</button>
            <button type="button" class="btn-card-wa" data-buy-now="${item.id}">
              ${WA_SVG_SM} ${t("btn_buy_wa")}
            </button>
          </div>
        </div>
      </article>
    `;
  }

  function renderSkinCardHtml(item) {
    const isContain = item.mediaMode === "contain";
    const specs = Array.isArray(item.specs) && item.specs.length
      ? item.specs
      : [item.bonus || item.codePreview || `Edition: ${item.era}`, `Delivery ${storeData.config.deliveryTime}`];

    return `
      <article class="skin-card">
        <div class="skin-media ${isContain ? "media-contain" : ""}" data-open-modal="${item.id}">
          ${renderSmartMedia(item.image, item.name, item.mediaMode)}
          <div class="skin-media-gradient"></div>
          <span class="rarity-pill ${item.rarityClass || "rarity-gold"}">${escapeHtml(item.rarity || item.badge || item.bonus || "RARE")}</span>
          <span class="skin-era-tag">${escapeHtml(item.era)}</span>
          ${renderAppDockHtml(item.apps)}
        </div>

        <div class="skin-body">
          <h3 data-open-modal="${item.id}">${escapeHtml(item.name)}</h3>
          ${renderAppChipsHtml(item.apps)}
          <ul class="skin-specs">
            ${specs.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}
          </ul>

          <div class="card-price-row">
            ${renderPriceHtml(getEffectivePrice(item), item.oldPrice)}
            <button type="button" class="btn-card-add" data-open-modal="${item.id}" style="padding:5px 10px;font-size:0.74rem;">${t("btn_details")}</button>
          </div>
          ${renderDualRateBar(item)}

          <div class="card-actions">
            <button type="button" class="btn-card-add" data-add-cart="${item.id}">+ ${t("btn_add_cart")}</button>
            <button type="button" class="btn-card-wa" data-buy-now="${item.id}">
              ${WA_SVG_SM} ${t("btn_buy_wa")}
            </button>
          </div>
        </div>
      </article>
    `;
  }

  function renderCatalog() {
    const catsGrid = document.getElementById("categories-grid");
    const detailWrap = document.getElementById("category-detail");
    const switcherBar = document.getElementById("cat-switcher-bar");
    const titleEl = document.getElementById("cat-detail-title");
    const descEl = document.getElementById("cat-detail-desc");
    const countEl = document.getElementById("cat-detail-count");
    const rateBar = document.getElementById("store-rate-bar");
    const subWrap = document.getElementById("cat-sub-filters");
    const prodGrid = document.getElementById("category-products-grid");
    if (!catsGrid || !detailWrap || !prodGrid) return;

    const categories = getCategoryDefs();
    const q = state.searchQuery.trim().toLowerCase();

    // Update active state on Navbar category links
    document.querySelectorAll("#nav-links [data-open-cat]").forEach((a) => {
      const catId = a.getAttribute("data-open-cat");
      a.classList.toggle("active", !q && catId === state.activeCategory);
    });

    // Always render the 6 Visual Category Cards (Overview)
    catsGrid.innerHTML = categories
      .map((cat) => {
        const prices = cat.items.map((i) => getEffectivePrice(i)).filter((n) => n > 0);
        const minPrice = prices.length ? Math.min(...prices) : 0;
        const isContain = cat.mediaMode === "contain";
        return `
          <button type="button" class="category-card" data-open-cat="${cat.id}">
            <div class="category-card-media ${isContain ? "media-contain" : ""}">
              ${renderSmartMedia(cat.image, cat.title, cat.mediaMode)}
              <div class="category-card-shade"></div>
              <span class="category-card-count">${cat.items.length} ${t("cat_items_unit")}</span>
              ${renderAppDockHtml(cat.apps)}
            </div>
            <div class="category-card-body">
              <h3>${escapeHtml(cat.title)}</h3>
              <p>${escapeHtml(cat.desc)}</p>
              <div class="category-card-foot">
                <span class="category-from-price">
                  ${minPrice ? `<small>${t("cat_from_price")}</small>${formatPrice(minPrice)}` : `${cat.items.length} ${t("cat_items_unit")}`}
                </span>
                <span class="category-open-chip">${t("cat_open_label")}</span>
              </div>
            </div>
          </button>
        `;
      })
      .join("");

    // Render compact Category Switcher pills inside Detail View
    if (switcherBar) {
      switcherBar.innerHTML = categories
        .map(
          (cat) => `
        <button type="button" class="cat-switch-pill ${!q && state.activeCategory === cat.id ? "active" : ""}" data-open-cat="${cat.id}" role="tab" aria-selected="${String(!q && state.activeCategory === cat.id)}">
          <span>${escapeHtml(cat.title)}</span>
        </button>
      `
        )
        .join("");
    }

    // Mode 1: Clean Category Overview (Default — NO long vertical product list!)
    if (!state.activeCategory && !q) {
      catsGrid.classList.remove("hidden");
      detailWrap.classList.add("hidden");
      hydrateCloudImages(catsGrid);
      return;
    }

    // Mode 2: Category Drill-Down OR Live Search View
    catsGrid.classList.add("hidden");
    detailWrap.classList.remove("hidden");

    if (q) {
      const seen = new Set();
      const pool = getAllProducts().filter((p) => {
        if (seen.has(p.id)) return false;
        seen.add(p.id);
        return (
          (p.name || "").toLowerCase().includes(q) ||
          (p.era || "").toLowerCase().includes(q) ||
          (p.rarity || "").toLowerCase().includes(q) ||
          (p.badge || "").toLowerCase().includes(q) ||
          (p.desc || "").toLowerCase().includes(q) ||
          (Array.isArray(p.specs) && p.specs.some((s) => String(s).toLowerCase().includes(q))) ||
          (Array.isArray(p.apps) &&
            p.apps.some((id) => {
              const a = APP_LOGOS[id];
              return id.toLowerCase().includes(q) || (a && a.name.toLowerCase().includes(q));
            }))
        );
      });

      titleEl.textContent = `${t("search_results_title")} : "${state.searchQuery.trim()}"`;
      descEl.textContent = `${pool.length} ${t("cat_items_unit")}`;
      countEl.textContent = `${pool.length} ${t("cat_items_unit")}`;
      if (subWrap) subWrap.classList.add("hidden");
      if (rateBar) rateBar.classList.toggle("hidden", !pool.some((p) => p.priceRecharge));
      prodGrid.classList.remove("mode-codes");

      if (!pool.length) {
        prodGrid.innerHTML = `<div class="empty-state">${t("search_empty_prefix")} "<strong>${escapeHtml(state.searchQuery)}</strong>". ${t("search_empty_suffix")}</div>`;
      } else {
        prodGrid.innerHTML = pool
          .map((item) => {
            if (item.category === "diamonds") return renderDiamondCardHtml(item);
            if (item.category === "codes") return renderCodeCardHtml(item);
            return renderSkinCardHtml(item);
          })
          .join("");
      }
      hydrateCloudImages(detailWrap);
      return;
    }

    const activeCat = categories.find((c) => c.id === state.activeCategory) || categories[0];
    let items = activeCat.items || [];

    if (subWrap) {
      if (activeCat.id === "diamonds-2019") {
        const regular19 = items.filter((i) => !i.special);
        const posterSrc = escapeHtml(assetUrl("/assets/ff2019-diamonds-pricelist.jpg"));
        subWrap.classList.remove("hidden");
        subWrap.innerHTML = `
          <div class="ff2019-poster-banner">
            <div class="ff2019-poster-thumb">
              <img src="${posterSrc}" data-raw-src="/assets/ff2019-diamonds-pricelist.jpg" alt="FF 2019 Diamonds Price List" loading="lazy" />
            </div>
            <div class="ff2019-poster-info">
              <div class="ff2019-poster-head">
                <span class="cat-apps-label">FF 2019 OFFICIAL RATES</span>
                <span class="delivery-chip">${t("badge_instant")}</span>
              </div>
              <div class="ff2019-rate-chips" dir="ltr">
                ${regular19
                  .map(
                    (it) => `
                  <button type="button" class="ff2019-rate-chip" data-open-modal="${escapeHtml(it.id)}">
                    <strong>${escapeHtml((it.amount || it.name).replace(/\s*Diamonds.*/i, ""))}</strong>
                    <span>${formatPrice(getEffectivePrice(it))}</span>
                  </button>
                `
                  )
                  .join("")}
              </div>
            </div>
          </div>
        `;
      } else if (activeCat.apps && activeCat.apps.length) {
        subWrap.classList.remove("hidden");
        subWrap.innerHTML = `
          <div class="cat-apps-showcase" style="width:100%;">
            <span class="cat-apps-label">APPS :</span>
            ${renderAppChipsHtml(activeCat.apps)}
          </div>
        `;
      } else if (activeCat.subfilters && activeCat.subfilters.length) {
        subWrap.classList.remove("hidden");
        subWrap.innerHTML = activeCat.subfilters
          .map((sf) => {
            const cnt = sf.id === "all" ? items.length : items.filter((i) => i.subcat === sf.id).length;
            return `
              <button type="button" class="filter-pill ${state.skinSubcat === sf.id ? "active" : ""}" data-subcat="${sf.id}">
                <span>${escapeHtml(sf.label)}</span>
                <em class="pill-count">${cnt}</em>
              </button>
            `;
          })
          .join("");
        if (state.skinSubcat !== "all") {
          items = items.filter((i) => i.subcat === state.skinSubcat);
        }
      } else {
        subWrap.classList.add("hidden");
      }
    }

    titleEl.textContent = activeCat.title;
    descEl.textContent = activeCat.desc;
    countEl.textContent = `${items.length} ${t("cat_items_unit")}`;

    if (rateBar) {
      const hasDual = items.some((i) => i.priceRecharge && Number(i.priceRecharge) !== Number(i.price));
      rateBar.classList.toggle("hidden", !hasDual);
    }

    prodGrid.classList.toggle("mode-codes", activeCat.cardType === "code");

    if (!items.length) {
      prodGrid.innerHTML = `<div class="empty-state">${t("search_empty_suffix")}</div>`;
      return;
    }

    prodGrid.innerHTML = items
      .map((item) => {
        if (activeCat.cardType === "diamond") return renderDiamondCardHtml(item);
        if (activeCat.cardType === "code") return renderCodeCardHtml(item);
        return renderSkinCardHtml(item);
      })
      .join("");
    hydrateCloudImages(detailWrap);
  }

  function openCategory(catId, shouldScroll = false) {
    state.activeCategory = catId || "";
    state.skinSubcat = "all";
    if (state.searchQuery) {
      state.searchQuery = "";
      const searchEl = document.getElementById("catalog-search");
      if (searchEl) searchEl.value = "";
    }
    if (catId === "diamonds-2019" || catId === "diamonds-2026") {
      const era = catId === "diamonds-2019" ? "FF 2019" : "FF 2026";
      state.quickEra = era;
      document.querySelectorAll("#quick-era-toggle .era-opt").forEach((b) => {
        b.classList.toggle("active", b.dataset.era === era);
      });
      populateQuickPacks();
    }
    renderCatalog();
    if (shouldScroll) {
      const sec = document.getElementById("categories");
      if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  // =========================================================================
  // Express Quick Order Widget & FAQ
  // =========================================================================
  function populateQuickPacks() {
    const select = document.getElementById("quick-pack");
    const prevVal = select.value;
    const packs = visibleOnly(storeData.diamonds).filter((p) => p.era === state.quickEra);
    select.innerHTML = packs
      .map((p) => `<option value="${p.id}">${escapeHtml(p.name)} — ${formatPrice(getEffectivePrice(p))}</option>`)
      .join("");

    if (packs.some((p) => p.id === prevVal)) {
      select.value = prevVal;
    } else {
      const popular = packs.find((p) => !p.special && p.tag === "popular") || packs[0];
      if (popular) select.value = popular.id;
    }
    updateQuickPrice();
  }

  function updateQuickPrice() {
    const select = document.getElementById("quick-pack");
    const priceEl = document.getElementById("quick-price-display");
    const pack = findProductById(select.value);
    const hasDual = Boolean(pack && pack.priceRecharge && Number(pack.priceRecharge) !== Number(pack.price));
    const quickPayToggle = document.getElementById("quick-pay-toggle");
    if (quickPayToggle && quickPayToggle.parentElement) {
      quickPayToggle.parentElement.classList.toggle("hidden", !hasDual);
    }
    if (pack) priceEl.textContent = formatPrice(getEffectivePrice(pack));
  }

  // =========================================================================
  // Real Customer Reviews (API /api/reviews on Node + localStorage on GitHub Pages)
  // =========================================================================
  function renderStarSvg(filled = true) {
    return `<svg class="star-svg ${filled ? "filled" : ""}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${STAR_SVG_PATH}"/></svg>`;
  }

  function renderStarsHtml(rating) {
    const r = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
    return [1, 2, 3, 4, 5].map((n) => renderStarSvg(n <= r)).join("");
  }

  function syncStarPicker() {
    const wrap = document.getElementById("review-stars-input");
    if (!wrap) return;
    wrap.querySelectorAll(".star-pick-btn").forEach((btn) => {
      const val = Number(btn.dataset.star || 0);
      const isActive = val <= state.reviewRating;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-checked", String(val === state.reviewRating));
      if (!btn.firstElementChild) {
        btn.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="${STAR_SVG_PATH}"/></svg>`;
      }
    });
  }

  function readLocalReviews() {
    try {
      const arr = JSON.parse(localStorage.getItem(STORAGE_REVIEWS_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  async function loadReviews() {
    if (IS_CLOUD_LIVE) {
      try {
        state.reviews = await window.FirebaseLive.listReviews();
        renderReviews();
        return;
      } catch {
        state.reviews = readLocalReviews();
        renderReviews();
        return;
      }
    }
    if (IS_STATIC_HOST) {
      state.reviews = readLocalReviews();
      renderReviews();
      return;
    }
    try {
      const res = await fetch("/api/reviews", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        state.reviews = Array.isArray(data.reviews) ? data.reviews : [];
      }
    } catch {
      state.reviews = readLocalReviews();
    }
    renderReviews();
  }

  function formatReviewDate(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleDateString(state.lang === "ar" ? "ar-TN" : state.lang === "fr" ? "fr-FR" : "en-US", {
        year: "numeric",
        month: "short",
        day: "numeric"
      });
    } catch {
      return "";
    }
  }

  function renderReviews() {
    const listEl = document.getElementById("reviews-list");
    const avgScoreEl = document.getElementById("reviews-avg-score");
    const avgStarsEl = document.getElementById("reviews-avg-stars");
    const countEl = document.getElementById("reviews-total-count");
    const barsEl = document.getElementById("reviews-bars");
    if (!listEl) return;

    syncStarPicker();

    const list = Array.isArray(state.reviews) ? state.reviews : [];
    const total = list.length;
    const avg = total ? list.reduce((s, r) => s + (Number(r.rating) || 5), 0) / total : 0;

    if (avgScoreEl) avgScoreEl.textContent = total ? avg.toFixed(1) : "—";
    if (avgStarsEl) avgStarsEl.innerHTML = renderStarsHtml(total ? Math.round(avg) : 0);
    if (countEl) countEl.textContent = `${total} ${t("reviews_count_unit")}`;

    if (barsEl) {
      barsEl.innerHTML = [5, 4, 3, 2, 1]
        .map((star) => {
          const cnt = list.filter((r) => Math.round(Number(r.rating) || 5) === star).length;
          const pct = total ? Math.round((cnt / total) * 100) : 0;
          return `
            <div class="rev-bar-row" dir="ltr">
              <span>${star}★</span>
              <div class="rev-bar-track"><div class="rev-bar-fill" style="width:${pct}%"></div></div>
              <span>${cnt}</span>
            </div>
          `;
        })
        .join("");
    }

    if (!total) {
      listEl.innerHTML = `
        <div class="reviews-empty-card">
          <h4>${escapeHtml(t("reviews_empty_title"))}</h4>
          <p>${escapeHtml(t("reviews_empty_desc"))}</p>
        </div>
      `;
      return;
    }

    listEl.innerHTML = list
      .slice(0, 30)
      .map((r) => {
        const initial = (String(r.name || "P").trim()[0] || "P").toUpperCase();
        const dateStr = formatReviewDate(r.createdAt);
        return `
          <article class="review-card">
            <div class="review-card-head">
              <div class="review-author-wrap">
                <span class="review-avatar" aria-hidden="true">${escapeHtml(initial)}</span>
                <div class="review-author-meta">
                  <div class="review-author-line">
                    <strong>${escapeHtml(r.name)}</strong>
                    ${r.verified ? `<span class="review-verified">${escapeHtml(t("reviews_verified_badge"))}</span>` : ""}
                  </div>
                  ${dateStr ? `<span class="review-date">${escapeHtml(dateStr)}</span>` : ""}
                </div>
              </div>
              <div class="stars-row" aria-label="${Number(r.rating) || 5} out of 5 stars">${renderStarsHtml(r.rating)}</div>
            </div>
            <p class="review-comment">${escapeHtml(r.comment)}</p>
            ${r.item ? `<span class="review-item-chip">${escapeHtml(r.item)}</span>` : ""}
          </article>
        `;
      })
      .join("");
  }

  function renderFaqs() {
    const list = document.getElementById("faq-list");
    if (!list) return;
    list.innerHTML = (storeData.faqs || [])
      .map(
        (f, i) => `
      <div class="faq-item ${i === 0 ? "open" : ""}">
        <button type="button" class="faq-q" aria-expanded="${i === 0 ? "true" : "false"}">
          <span>${escapeHtml(f.q)}</span>
          <span class="faq-chevron">+</span>
        </button>
        <p class="faq-a">${escapeHtml(f.a)}</p>
      </div>
    `
      )
      .join("");
  }

  // =========================================================================
  // Cart & WhatsApp Checkout Logic
  // =========================================================================
  function getPaymentLabel(m) {
    return (m.labels && m.labels[state.lang]) || m.label;
  }

  function renderPaymentBadges() {
    const wrap = document.getElementById("payment-badges");
    if (!wrap) return;
    wrap.innerHTML = (storeData.config.paymentMethods || [])
      .map((m) => `<span class="pay-badge">${escapeHtml(getPaymentLabel(m))}</span>`)
      .join("");
  }

  function renderPaymentPills() {
    const wrap = document.getElementById("checkout-pay-pills");
    wrap.innerHTML = (storeData.config.paymentMethods || [])
      .map(
        (m) => `
      <button type="button" class="choice-pill ${m.label === state.checkoutPayment ? "active" : ""}" data-pay="${escapeHtml(m.label)}">
        ${escapeHtml(getPaymentLabel(m))}
      </button>
    `
      )
      .join("");
  }

  function addToCart(productId, openDrawerAfter = false) {
    const product = findProductById(productId);
    if (!product) return;
    const existing = state.cart.find((c) => c.id === productId);
    if (existing) {
      existing.qty += 1;
    } else {
      state.cart.push({ id: productId, qty: 1 });
    }
    if (product.era === "FF 2019" || product.era === "FF 2026") {
      state.checkoutEra = product.era;
      syncCheckoutEraPills();
    }
    saveCart();
    renderCart();
    if (openDrawerAfter) {
      openCart();
    } else {
      showToast(`${product.name} — ${t("toast_added")}`);
    }
  }

  function updateQty(productId, delta) {
    const idx = state.cart.findIndex((c) => c.id === productId);
    if (idx === -1) return;
    state.cart[idx].qty += delta;
    if (state.cart[idx].qty <= 0) {
      state.cart.splice(idx, 1);
    }
    saveCart();
    renderCart();
  }

  function clearCart() {
    state.cart = [];
    state.currentOrderId = generateOrderId();
    saveCart();
    renderCart();
  }

  function getCartTotal() {
    return state.cart.reduce((sum, entry) => {
      const p = findProductById(entry.id);
      return sum + (p ? getEffectivePrice(p) * entry.qty : 0);
    }, 0);
  }

  function buildOrderPayload(customItems = null, customUid = null, customEra = null) {
    const orderId = customItems ? generateOrderId() : getStableOrderId();
    const items = customItems || state.cart;
    const uidInput = document.getElementById("checkout-uid");
    const ignInput = document.getElementById("checkout-ign");
    const noteInput = document.getElementById("checkout-note");

    const uid = (customUid !== null ? customUid : uidInput?.value || "").trim() || "[To be provided]";
    const ign = (ignInput?.value || (state.user ? state.user.name : "") || "").trim();
    const era = customEra || state.checkoutEra;
    const pay = state.checkoutPayment;
    const note = (noteInput?.value || "").trim();

    let total = 0;
    const itemSummaries = [];
    const lines = items
      .map((entry) => {
        const p = findProductById(entry.id);
        if (!p) return "";
        const unit = getEffectivePrice(p);
        const sub = unit * entry.qty;
        total += sub;
        itemSummaries.push(`${entry.qty}x ${p.name}`);
        return `• ${entry.qty}x ${p.name} [${p.era}] — ${formatPrice(sub)}`;
      })
      .filter(Boolean);

    const brand = (storeData.config.brandName || "9ahwaji Store").toUpperCase();
    const parts = [
      `*${brand} — NEW ORDER*`,
      `Order ID: ${orderId}`,
      `Edition: ${era}`,
      `Free Fire UID: *${uid}*`,
      ign ? `In-Game Name: ${ign}` : null,
      ``,
      `*Items:*`,
      ...lines,
      ``,
      `*Total: ${formatPrice(total)}*`,
      `Payment Method: ${pay}`,
      note ? `Note: ${note}` : null,
      ``,
      `Thank you ${storeData.config.brandName || "9ahwaji Store"}! Waiting for payment details.`
    ].filter((l) => l !== null);

    return { orderId, total, uid, ign, era, pay, note, itemSummaries, message: parts.join("\n") };
  }

  function updateWhatsAppPreview() {
    const pre = document.getElementById("wa-message-preview");
    if (!pre) return;
    if (!state.cart.length) {
      pre.textContent = "";
      return;
    }
    pre.textContent = buildOrderPayload().message;
  }

  function syncCheckoutEraPills() {
    document.querySelectorAll("#checkout-era-pills .choice-pill").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.val === state.checkoutEra);
    });
  }

  function renderCart() {
    const prevLen = state.cart.length;
    state.cart = state.cart.filter((entry) => Boolean(findProductById(entry.id)));
    if (state.cart.length !== prevLen) saveCart();

    const totalCount = state.cart.reduce((s, i) => s + i.qty, 0);
    const totalPriceStr = formatPrice(getCartTotal());
    document.getElementById("cart-count").textContent = totalCount;
    document.getElementById("cart-drawer-count").textContent = totalCount;

    const mobBar = document.getElementById("mobile-cart-bar");
    const mobCount = document.getElementById("mobile-cart-count");
    const mobTotal = document.getElementById("mobile-cart-total");
    if (mobBar && mobCount && mobTotal) {
      mobCount.textContent = totalCount;
      mobTotal.textContent = totalPriceStr;
      const hasItems = totalCount > 0;
      mobBar.classList.toggle("has-items", hasItems);
      mobBar.setAttribute("aria-hidden", String(!hasItems));
      document.body.classList.toggle("has-mobile-cart", hasItems);
    }

    const listEl = document.getElementById("cart-items");
    const formEl = document.getElementById("cart-checkout-form");
    const footerEl = document.getElementById("cart-footer");
    const clearBtn = document.getElementById("cart-clear-btn");

    if (!state.cart.length) {
      listEl.innerHTML = `
        <div class="cart-empty">
          <div class="cart-empty-icon"><img src="${assetUrl("/assets/logo.jpg")}" alt="9ahwaji Store" /></div>
          <h4>${t("cart_empty_title")}</h4>
          <p>${t("cart_empty_desc")}</p>
        </div>
      `;
      formEl.style.display = "none";
      footerEl.style.display = "none";
      clearBtn.style.display = "none";
      return;
    }

    formEl.style.display = "flex";
    footerEl.style.display = "flex";
    clearBtn.style.display = "inline-block";

    listEl.innerHTML = state.cart
      .map((entry) => {
        const p = findProductById(entry.id);
        if (!p) return "";
        return `
          <div class="cart-item">
            <img src="${escapeHtml(assetUrl(p.image))}"${fsImgAttr(p.image)} data-raw-src="${escapeHtml(String(p.image || ""))}" alt="${escapeHtml(p.name)}" class="cart-item-img" />
            <div class="cart-item-info">
              <h4 title="${escapeHtml(p.name)}">${escapeHtml(p.name)}</h4>
              <div class="cart-item-sub">
                <span>${escapeHtml(p.era)}</span>
                <span>•</span>
                <span class="cart-item-price">${formatPrice(getEffectivePrice(p) * entry.qty)}</span>
              </div>
            </div>
            <div class="qty-controls">
              <button type="button" class="qty-btn" data-qty-minus="${p.id}" aria-label="Decrease quantity">−</button>
              <span class="qty-val">${entry.qty}</span>
              <button type="button" class="qty-btn" data-qty-plus="${p.id}" aria-label="Increase quantity">+</button>
            </div>
          </div>
        `;
      })
      .join("");

    document.getElementById("cart-total-price").textContent = totalPriceStr;
    hydrateCloudImages(listEl);
    updateWhatsAppPreview();
  }

  function openCart() {
    document.getElementById("cart-drawer").classList.add("open");
    document.getElementById("cart-backdrop").classList.add("open");
    document.getElementById("cart-drawer").setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    updateWhatsAppPreview();
  }

  function closeCart() {
    document.getElementById("cart-drawer").classList.remove("open");
    document.getElementById("cart-backdrop").classList.remove("open");
    document.getElementById("cart-drawer").setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  // =========================================================================
  // Product Quick-View Modal
  // =========================================================================
  function openProductModal(productId) {
    const product = findProductById(productId);
    if (!product) return;
    state.activeModalProduct = product;

    const modalImg = document.getElementById("modal-img");
    const modalBlur = document.getElementById("modal-img-blur");
    const src = assetUrl(product.image);
    delete modalImg.dataset.ghFallbackTried;
    modalImg.dataset.rawSrc = String(product.image || "");
    if (isCloudImg(product.image)) {
      modalImg.setAttribute("data-fs-img", product.image);
    } else {
      modalImg.removeAttribute("data-fs-img");
    }
    modalImg.src = src;
    modalImg.alt = product.name;
    if (modalBlur) {
      delete modalBlur.dataset.ghFallbackTried;
      modalBlur.dataset.rawSrc = String(product.image || "");
      if (isCloudImg(product.image)) {
        modalBlur.setAttribute("data-fs-img", product.image);
      } else {
        modalBlur.removeAttribute("data-fs-img");
      }
      modalBlur.src = src;
    }
    hydrateCloudImages(document.getElementById("product-modal"));

    document.getElementById("modal-era").textContent = product.era;
    document.getElementById("modal-rarity").textContent = product.rarity || product.badge || product.bonus || "INSTANT";
    document.getElementById("modal-title").textContent = product.name;
    document.getElementById("modal-price").innerHTML = renderPriceHtml(getEffectivePrice(product), product.oldPrice);
    const modalDual = document.getElementById("modal-dual-rate");
    if (modalDual) modalDual.innerHTML = renderDualRateBar(product) || renderAppChipsHtml(product.apps);
    document.getElementById("modal-desc").textContent = product.desc || "";

    const specsList = document.getElementById("modal-specs");
    const specs =
      product.specs && product.specs.length
        ? product.specs
        : [
            `Edition: ${product.era}`,
            `Fast delivery: ${storeData.config.deliveryTime}`,
            `WhatsApp checkout: ${storeData.config.whatsappDisplay}`
          ];
    specsList.innerHTML = specs.map((s) => `<li>${escapeHtml(s)}</li>`).join("");

    const savedUid = (state.user && state.user.uid) || localStorage.getItem(STORAGE_UID_KEY) || "";
    document.getElementById("modal-uid").value = savedUid;

    document.getElementById("product-modal-backdrop").classList.add("open");
    document.getElementById("product-modal-backdrop").setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeProductModal() {
    document.getElementById("product-modal-backdrop").classList.remove("open");
    document.getElementById("product-modal-backdrop").setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    state.activeModalProduct = null;
  }

  function cleanUid(uid) {
    return String(uid || "").replace(/\s+/g, "").trim();
  }

  function persistUid(uid) {
    const clean = cleanUid(uid);
    if (clean) {
      localStorage.setItem(STORAGE_UID_KEY, clean);
      const q = document.getElementById("quick-uid");
      const c = document.getElementById("checkout-uid");
      const m = document.getElementById("modal-uid");
      if (q && q.value !== clean) q.value = clean;
      if (c && c.value !== clean) c.value = clean;
      if (m && m.value !== clean) m.value = clean;
      updateWhatsAppPreview();
    }
  }

  function validateUid(uid) {
    return /^[0-9]{6,15}$/.test(cleanUid(uid));
  }

  // =========================================================================
  // Scroll UX
  // =========================================================================
  function initScrollHelpers() {
    const topBtn = document.getElementById("back-to-top");
    if (topBtn) {
      window.addEventListener(
        "scroll",
        () => {
          topBtn.classList.toggle("visible", window.scrollY > 420);
        },
        { passive: true }
      );
      topBtn.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
  }

  // =========================================================================
  // Event Wiring
  // =========================================================================
  function bindEvents() {
    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.addEventListener("click", () => applyLanguage(btn.dataset.lang));
    });

    // Auth Modal & Account Controls
    document.getElementById("auth-open-btn").addEventListener("click", () => openAuthModal("login"));
    document.getElementById("mobile-auth-btn").addEventListener("click", () => {
      document.getElementById("mobile-nav").classList.remove("open");
      openAuthModal("login");
    });
    document.getElementById("cart-auth-banner").addEventListener("click", () => {
      closeCart();
      openAuthModal("login");
    });
    document.getElementById("auth-modal-close").addEventListener("click", closeAuthModal);
    document.getElementById("auth-modal-backdrop").addEventListener("click", (e) => {
      if (e.target.id === "auth-modal-backdrop") closeAuthModal();
    });

    document.querySelectorAll(".auth-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchAuthTab(btn.dataset.authTab));
    });

    document.getElementById("store-login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("auth-error");
      errEl.textContent = "";
      try {
        const res = await userApi("/api/users/login", {
          method: "POST",
          body: JSON.stringify({
            identifier: document.getElementById("login-identifier").value.trim(),
            password: document.getElementById("login-password").value
          })
        });
        state.userToken = res.token;
        state.user = res.user;
        localStorage.setItem(STORAGE_USER_TOKEN, res.token);
        syncUserFieldsToForms();
        renderAuthUI();
        document.getElementById("login-password").value = "";
        showToast(`Welcome ${res.user.name} ✓`);
        closeAuthModal();
      } catch (err) {
        errEl.textContent = err.message;
      }
    });

    document.getElementById("store-register-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("auth-error");
      errEl.textContent = "";
      try {
        const res = await userApi("/api/users/register", {
          method: "POST",
          body: JSON.stringify({
            name: document.getElementById("reg-name").value.trim(),
            identifier: document.getElementById("reg-identifier").value.trim(),
            uid: document.getElementById("reg-uid").value.trim(),
            password: document.getElementById("reg-password").value
          })
        });
        state.userToken = res.token;
        state.user = res.user;
        localStorage.setItem(STORAGE_USER_TOKEN, res.token);
        syncUserFieldsToForms();
        renderAuthUI();
        document.getElementById("reg-password").value = "";
        showToast(`Account created! Welcome ${res.user.name} ✓`);
        closeAuthModal();
      } catch (err) {
        errEl.textContent = err.message;
      }
    });

    document.getElementById("account-profile-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const uid = document.getElementById("profile-uid").value.trim();
        const name = document.getElementById("profile-name").value.trim();
        const res = await userApi("/api/users/me", {
          method: "PUT",
          body: JSON.stringify({ name, uid })
        });
        state.user = res.user;
        syncUserFieldsToForms();
        renderAuthUI();
        showToast("Profile saved ✓");
      } catch (err) {
        showToast(err.message, true);
      }
    });

    document.getElementById("auth-logout-btn").addEventListener("click", async () => {
      if (state.userToken && !IS_STATIC_HOST) {
        userApi("/api/users/logout", { method: "POST" }).catch(() => {});
      }
      clearUserSession();
      closeAuthModal();
      showToast("Signed out ✓");
    });

    // Spotlight Carousel Controls
    const prevBtn = document.getElementById("carousel-prev");
    const nextBtn = document.getElementById("carousel-next");
    const carouselEl = document.getElementById("spotlight-carousel");

    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        stepCarousel(-1);
        startCarouselAuto();
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        stepCarousel(1);
        startCarouselAuto();
      });
    }
    if (carouselEl) {
      carouselEl.addEventListener("mouseenter", stopCarouselAuto);
      carouselEl.addEventListener("mouseleave", startCarouselAuto);
      carouselEl.addEventListener("click", (e) => {
        const thumb = e.target.closest("[data-slide-idx]");
        if (thumb) {
          state.carouselIndex = Number(thumb.getAttribute("data-slide-idx"));
          renderSpotlight();
          startCarouselAuto();
        }
      });
    }

    // Mobile Menu
    const mobileBtn = document.getElementById("mobile-menu-btn");
    const mobileNav = document.getElementById("mobile-nav");
    mobileBtn.addEventListener("click", () => {
      const open = mobileNav.classList.toggle("open");
      mobileBtn.setAttribute("aria-expanded", String(open));
    });
    mobileNav.addEventListener("click", (e) => {
      if (e.target.closest("a")) {
        mobileNav.classList.remove("open");
        mobileBtn.setAttribute("aria-expanded", "false");
      }
    });

    // Category Back Button
    const catBackBtn = document.getElementById("cat-back-btn");
    if (catBackBtn) {
      catBackBtn.addEventListener("click", () => openCategory("", false));
    }

    // Sub-Category Filter Chips inside Category Detail View
    const catSubFilters = document.getElementById("cat-sub-filters");
    if (catSubFilters) {
      catSubFilters.addEventListener("click", (e) => {
        const pill = e.target.closest(".filter-pill");
        if (!pill) return;
        state.skinSubcat = pill.dataset.subcat || "all";
        renderCatalog();
      });
    }

    // Express Hero Widget
    document.getElementById("quick-era-toggle").addEventListener("click", (e) => {
      const btn = e.target.closest(".era-opt");
      if (!btn) return;
      state.quickEra = btn.dataset.era;
      document.querySelectorAll("#quick-era-toggle .era-opt").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      populateQuickPacks();
    });

    document.getElementById("quick-pack").addEventListener("change", updateQuickPrice);

    const quickPayToggle = document.getElementById("quick-pay-toggle");
    if (quickPayToggle) {
      quickPayToggle.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-pay-tier]");
        if (!btn) return;
        setPricingTier(btn.dataset.payTier);
      });
    }

    const storePaySwitch = document.getElementById("store-pay-tier-switch");
    if (storePaySwitch) {
      storePaySwitch.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-pay-tier]");
        if (!btn) return;
        setPricingTier(btn.dataset.payTier);
      });
    }

    document.getElementById("quick-order-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const uidEl = document.getElementById("quick-uid");
      const uid = cleanUid(uidEl.value);
      if (!validateUid(uid)) {
        uidEl.classList.add("input-error");
        uidEl.focus();
        showToast(t("toast_uid_error"), true);
        return;
      }
      uidEl.classList.remove("input-error");
      persistUid(uid);
      const packId = document.getElementById("quick-pack").value;
      if (!packId || !findProductById(packId)) {
        showToast("No pack available for this edition.", true);
        return;
      }
      const payload = buildOrderPayload([{ id: packId, qty: 1 }], uid, state.quickEra);
      recordStoreOrder(payload);
      showToast(t("toast_wa_opening"));
      openWhatsApp(buildWhatsAppUrl(payload.message));
    });

    // Global Live Catalog Search
    document.getElementById("catalog-search").addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderCatalog();
    });

    // Delegated Product & Category Actions
    document.addEventListener("click", (e) => {
      const catTrigger = e.target.closest("[data-open-cat]");
      if (catTrigger) {
        const catId = catTrigger.getAttribute("data-open-cat");
        const shouldScroll = catTrigger.tagName === "A" || catTrigger.classList.contains("category-card");
        if (catTrigger.tagName === "A") e.preventDefault();
        openCategory(catId, shouldScroll);
        return;
      }

      const addBtn = e.target.closest("[data-add-cart]");
      if (addBtn) {
        addToCart(addBtn.getAttribute("data-add-cart"), false);
        return;
      }

      const buyBtn = e.target.closest("[data-buy-now]");
      if (buyBtn) {
        addToCart(buyBtn.getAttribute("data-buy-now"), true);
        return;
      }

      const modalTrigger = e.target.closest("[data-open-modal]");
      if (modalTrigger) {
        openProductModal(modalTrigger.getAttribute("data-open-modal"));
        return;
      }

      const minusBtn = e.target.closest("[data-qty-minus]");
      if (minusBtn) {
        updateQty(minusBtn.getAttribute("data-qty-minus"), -1);
        return;
      }

      const plusBtn = e.target.closest("[data-qty-plus]");
      if (plusBtn) {
        updateQty(plusBtn.getAttribute("data-qty-plus"), 1);
        return;
      }

      const faqBtn = e.target.closest(".faq-q");
      if (faqBtn) {
        const item = faqBtn.closest(".faq-item");
        const isOpen = item.classList.toggle("open");
        faqBtn.setAttribute("aria-expanded", String(isOpen));
      }
    });

    // Cart Drawer Controls
    document.getElementById("cart-open-btn").addEventListener("click", openCart);
    const mobCartOpen = document.getElementById("mobile-cart-open");
    if (mobCartOpen) mobCartOpen.addEventListener("click", openCart);
    document.getElementById("cart-close-btn").addEventListener("click", closeCart);
    document.getElementById("cart-backdrop").addEventListener("click", closeCart);
    document.getElementById("cart-clear-btn").addEventListener("click", clearCart);

    document.getElementById("checkout-era-pills").addEventListener("click", (e) => {
      const pill = e.target.closest(".choice-pill");
      if (!pill) return;
      state.checkoutEra = pill.dataset.val;
      syncCheckoutEraPills();
      updateWhatsAppPreview();
    });

    document.getElementById("checkout-pay-pills").addEventListener("click", (e) => {
      const pill = e.target.closest(".choice-pill");
      if (!pill) return;
      state.checkoutPayment = pill.dataset.pay;
      const methodObj = (storeData.config.paymentMethods || []).find((m) => m.label === state.checkoutPayment);
      const nextTier = methodObj && methodObj.tier ? methodObj.tier : "d17";
      setPricingTier(nextTier, false);
      updateWhatsAppPreview();
    });

    ["checkout-uid", "checkout-ign", "checkout-note"].forEach((id) => {
      document.getElementById(id).addEventListener("input", (e) => {
        if (id === "checkout-uid") {
          e.target.classList.remove("input-error");
          if (validateUid(e.target.value)) persistUid(e.target.value);
        }
        updateWhatsAppPreview();
      });
    });

    document.getElementById("cart-whatsapp-submit").addEventListener("click", () => {
      if (!state.cart.length) return;
      const uidEl = document.getElementById("checkout-uid");
      const uid = cleanUid(uidEl.value);
      if (!validateUid(uid)) {
        uidEl.classList.add("input-error");
        uidEl.focus();
        showToast(t("toast_uid_error"), true);
        return;
      }
      persistUid(uid);
      const payload = buildOrderPayload();
      recordStoreOrder(payload);
      state.currentOrderId = generateOrderId();
      showToast(t("toast_wa_opening"));
      openWhatsApp(buildWhatsAppUrl(payload.message));
    });

    document.getElementById("cart-copy-msg-btn").addEventListener("click", async () => {
      if (!state.cart.length) return;
      const ok = await copyToClipboard(buildOrderPayload().message);
      showToast(ok ? t("toast_copied") : "Copy the text from the preview above.");
    });

    document.getElementById("copy-wa-btn").addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      const ok = await copyToClipboard(storeData.config.whatsappDisplay);
      if (ok) {
        btn.textContent = t("copied_num");
        showToast(`${storeData.config.whatsappDisplay} — ${t("copied_num")}`);
        setTimeout(() => {
          btn.textContent = t("btn_copy_num");
        }, 2200);
      } else {
        showToast(storeData.config.whatsappDisplay);
      }
    });

    // Product Modal Controls
    document.getElementById("modal-close-btn").addEventListener("click", closeProductModal);
    document.getElementById("product-modal-backdrop").addEventListener("click", (e) => {
      if (e.target.id === "product-modal-backdrop") closeProductModal();
    });

    document.getElementById("modal-add-cart").addEventListener("click", () => {
      if (!state.activeModalProduct) return;
      const uidVal = document.getElementById("modal-uid").value.trim();
      if (uidVal) persistUid(uidVal);
      addToCart(state.activeModalProduct.id, false);
      closeProductModal();
    });

    document.getElementById("modal-wa-buy").addEventListener("click", () => {
      if (!state.activeModalProduct) return;
      const uidEl = document.getElementById("modal-uid");
      const uid = cleanUid(uidEl.value);
      if (!validateUid(uid)) {
        uidEl.classList.add("input-error");
        uidEl.focus();
        showToast(t("toast_uid_error"), true);
        return;
      }
      uidEl.classList.remove("input-error");
      persistUid(uid);
      const payload = buildOrderPayload([{ id: state.activeModalProduct.id, qty: 1 }], uid, state.activeModalProduct.era);
      recordStoreOrder(payload);
      showToast(t("toast_wa_opening"));
      openWhatsApp(buildWhatsAppUrl(payload.message));
    });

    // Customer Review Form & Star Picker
    const starPicker = document.getElementById("review-stars-input");
    if (starPicker) {
      starPicker.addEventListener("click", (e) => {
        const btn = e.target.closest(".star-pick-btn");
        if (!btn) return;
        state.reviewRating = Math.max(1, Math.min(5, Number(btn.dataset.star) || 5));
        syncStarPicker();
      });
    }

    const reviewForm = document.getElementById("review-form");
    if (reviewForm) {
      reviewForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const nameEl = document.getElementById("review-name");
        const itemEl = document.getElementById("review-item");
        const commentEl = document.getElementById("review-comment");
        const name = (nameEl?.value || "").trim();
        const item = (itemEl?.value || "").trim();
        const comment = (commentEl?.value || "").trim();
        const rating = Math.max(1, Math.min(5, Number(state.reviewRating) || 5));

        if (name.length < 2 || comment.length < 6) {
          showToast(t("toast_review_error"), true);
          return;
        }

        if (IS_CLOUD_LIVE) {
          try {
            const created = await window.FirebaseLive.createReview({ name, item, rating, comment });
            state.reviews = [created, ...state.reviews].slice(0, 100);
            broadcastSync("reviews_updated");
            renderReviews();
            commentEl.value = "";
            state.reviewRating = 5;
            syncStarPicker();
            showToast(t("toast_review_saved"));
          } catch (err) {
            showToast(err.message || t("toast_review_error"), true);
          }
          return;
        }

        if (IS_STATIC_HOST) {
          const entry = {
            id: `rev_${Date.now().toString(36)}`,
            name: name.slice(0, 40),
            item: item.slice(0, 60),
            rating,
            comment: comment.slice(0, 360),
            verified: Boolean(state.user && Array.isArray(state.user.orders) && state.user.orders.length),
            createdAt: new Date().toISOString()
          };
          state.reviews = [entry, ...state.reviews].slice(0, 100);
          localStorage.setItem(STORAGE_REVIEWS_KEY, JSON.stringify(state.reviews));
          broadcastSync("reviews_updated");
          renderReviews();
          commentEl.value = "";
          state.reviewRating = 5;
          syncStarPicker();
          showToast(t("toast_review_saved"));
          return;
        }

        try {
          const res = await userApi("/api/reviews", {
            method: "POST",
            body: JSON.stringify({ name, item, rating, comment })
          });
          if (res.review) {
            state.reviews = [res.review, ...state.reviews].slice(0, 100);
          }
          renderReviews();
          commentEl.value = "";
          state.reviewRating = 5;
          syncStarPicker();
          showToast(t("toast_review_saved"));
        } catch (err) {
          showToast(err.message || t("toast_review_error"), true);
        }
      });
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeCart();
        closeProductModal();
        closeAuthModal();
      }
    });
  }

  // =========================================================================
  // Initialize App
  // =========================================================================
  async function init() {
    const savedUid = localStorage.getItem(STORAGE_UID_KEY);
    if (savedUid) {
      document.getElementById("quick-uid").value = savedUid;
      document.getElementById("checkout-uid").value = savedUid;
    }

    // Automatic GitHub Raw fallback for newly uploaded /assets/* images before Pages CDN rebuilds
    document.addEventListener(
      "error",
      (e) => {
        const img = e.target;
        if (!img || img.tagName !== "IMG") return;
        if (!IS_GH_PAGES || img.dataset.ghFallbackTried) return;
        const ghRaw = toRawGitHubAssetUrl(img.dataset.rawSrc || img.getAttribute("src") || "");
        if (ghRaw && img.src !== ghRaw) {
          img.dataset.ghFallbackTried = "1";
          img.src = ghRaw;
        }
      },
      true
    );

    bindEvents();
    initScrollHelpers();

    applyLanguage(state.lang);
    await Promise.all([loadLiveStoreData(), restoreUserSession(), loadReviews()]);
    applyLanguage(state.lang);
    startCarouselAuto();

    // Auto-sync live changes made in Staff App whenever returning to this tab or across open tabs
    let lastLiveSync = Date.now();
    const refreshOnReturn = async () => {
      if (IS_FILE_MODE || document.visibilityState === "hidden") return;
      if (Date.now() - lastLiveSync < 1500) return;
      lastLiveSync = Date.now();
      await Promise.all([loadLiveStoreData(), loadReviews(), state.userToken ? restoreUserSession() : Promise.resolve()]);
      applyLanguage(state.lang);
    };
    document.addEventListener("visibilitychange", refreshOnReturn);
    window.addEventListener("focus", refreshOnReturn);

    if (syncChannel) {
      syncChannel.addEventListener("message", async (e) => {
        if (!e.data) return;
        if (e.data.type === "store_updated" && e.data.payload) {
          applyLiveStoreObject(e.data.payload);
          applyLanguage(state.lang);
        } else if (e.data.type === "store_reset") {
          if (e.data.payload) {
            applyLiveStoreObject(e.data.payload);
          } else {
            await loadLiveStoreData(true);
          }
          applyLanguage(state.lang);
        } else if (e.data.type === "reviews_updated") {
          await loadReviews();
        } else if (e.data.type === "orders_updated" && state.userToken) {
          await restoreUserSession();
        }
      });
    }

    window.addEventListener("storage", async (e) => {
      if (e.key === GH_STORE_OVERRIDE_KEY) {
        if (e.newValue) {
          try {
            applyLiveStoreObject(JSON.parse(e.newValue));
            applyLanguage(state.lang);
          } catch {
            // Ignore malformed payload
          }
        } else {
          // Local override was cleared (Reset) — reload live published store
          await loadLiveStoreData(true);
          applyLanguage(state.lang);
        }
      } else if (e.key === STORAGE_REVIEWS_KEY) {
        loadReviews();
      } else if (e.key === STATIC_USERS_KEY && state.userToken) {
        restoreUserSession();
      }
    });
  }

  init();
})();
