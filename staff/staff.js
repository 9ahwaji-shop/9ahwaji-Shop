/**
 * 9ahwaji Staff App — Live Product CRUD, Site Copy Editor, Asset Upload & Settings
 */

(() => {
  const IS_GH_PAGES = /\.github\.io$/i.test(window.location.hostname);
  const IS_CLOUD_LIVE = IS_GH_PAGES && Boolean(window.FirebaseLive);
  const GH_OWNER = IS_GH_PAGES ? window.location.hostname.split(".")[0] : "9ahwaji-shop";
  const GH_REPO = IS_GH_PAGES ? window.location.pathname.split("/").filter(Boolean)[0] || "9ahwaji-Shop" : "9ahwaji-Shop";
  const TOKEN_KEY = "9ahwaji_staff_token_v1";
  const GH_PAT_KEY = "9ahwaji_gh_pat_v1";
  const GH_STORE_OVERRIDE_KEY = "9ahwaji_gh_store_override_v1";
  const STATIC_REVIEWS_KEY = "9ahwaji_store_reviews_v1";
  const STATIC_USERS_KEY = "9ahwaji_static_users_v1";
  const STATIC_ORDERS_KEY = "9ahwaji_static_orders_v1";
  const CLOUD_IMG_PLACEHOLDER =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='64' viewBox='0 0 64 64'%3E%3Crect fill='%2311131A' width='64' height='64'/%3E%3C/svg%3E";
  let ghStoreSha = "";
  const uploadedPreviewMap = new Map();
  const cloudAssetLabels = new Map();
  let activeUploadPromise = null;
  let modalSessionId = 0;
  let saveQueue = Promise.resolve();
  let failedLoginAttempts = 0;
  let loginLockoutUntil = 0;
  let idleCheckTimer = null;
  const syncChannel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("9ahwaji_live_sync") : null;

  if (IS_CLOUD_LIVE) {
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem("9ahwaji_gh_pw_hash_v1");
    } catch {
      // Ignore storage errors
    }
  }

  function broadcastSync(type, payload = null) {
    if (!syncChannel) return;
    try {
      syncChannel.postMessage({ type, payload, at: Date.now() });
    } catch {
      // Ignore BroadcastChannel errors
    }
  }

  function pickNewerStore(a, b) {
    if (!a) return b;
    if (!b) return a;
    const ta = a.updatedAt ? Date.parse(a.updatedAt) || 0 : 0;
    const tb = b.updatedAt ? Date.parse(b.updatedAt) || 0 : 0;
    return tb > ta ? b : a;
  }

  function generateDataJsSource(store) {
    return [
      "/**",
      " * 9ahwaji Store — Catalog & Configuration (Auto-synced from Staff App)",
      " */",
      "",
      `const STORE_CONFIG = ${JSON.stringify(store.config || {}, null, 2)};`,
      "",
      `const TRANSLATIONS = ${JSON.stringify(store.translations || {}, null, 2)};`,
      "",
      `const FEATURED_SLIDES = ${JSON.stringify(store.featuredSlides || [], null, 2)};`,
      "",
      `const DIAMOND_PACKS = ${JSON.stringify(store.diamonds || [], null, 2)};`,
      "",
      `const REDEEM_CODES = ${JSON.stringify(store.codes || [], null, 2)};`,
      "",
      `const SKINS_AND_MORE = ${JSON.stringify(store.skins || [], null, 2)};`,
      "",
      `const FAQS = ${JSON.stringify(store.faqs || [], null, 2)};`,
      ""
    ].join("\n");
  }

  const state = {
    token: IS_CLOUD_LIVE ? (sessionStorage.getItem(TOKEN_KEY) || "") : (localStorage.getItem(TOKEN_KEY) || ""),
    role: IS_CLOUD_LIVE ? (window.FirebaseLive.getStaffRole() || "") : "owner",
    loginRole: "admin",
    data: null,
    assets: [],
    users: [],
    orders: [],
    reviews: [],
    auditLogs: [],
    activeTab: "products",
    catFilter: "all",
    search: "",
    editLang: "en"
  };

  function isOwner() {
    if (!IS_CLOUD_LIVE) return true;
    return state.role === "owner" && window.FirebaseLive.isOwnerSession();
  }

  const TEXT_FIELD_GROUPS = [
    {
      title: "Barre d'Annonce & Hero",
      fields: [
        { key: "announcement", label: "Bandeau en haut du site (Announcement Bar)", multiline: false },
        { key: "hero_badge", label: "Badge Hero (au-dessus du titre)", multiline: false },
        { key: "hero_title_1", label: "Titre Hero — Partie 1 (Blanc)", multiline: false },
        { key: "hero_title_2", label: "Titre Hero — Partie 2 (Or)", multiline: false },
        { key: "hero_subtitle", label: "Sous-titre Hero (Description principale)", multiline: true },
        { key: "hero_cta_2026", label: "Bouton CTA 1 (FF 2026)", multiline: false },
        { key: "hero_cta_2019", label: "Bouton CTA 2 (FF 2019)", multiline: false },
        { key: "hero_cta_skins", label: "Bouton CTA 3 (Skinet & Armes)", multiline: false }
      ]
    },
    {
      title: "Carte Commande Rapide & Stats Hero",
      fields: [
        { key: "quick_title", label: "Titre Carte Commande Rapide", multiline: false },
        { key: "quick_sub", label: "Sous-titre Carte Commande Rapide", multiline: false },
        { key: "quick_btn", label: "Texte Bouton WhatsApp Rapide", multiline: false },
        { key: "stat_delivery", label: "Stat 1 — Valeur (ex: 1–5 Min)", multiline: false },
        { key: "stat_delivery_label", label: "Stat 1 — Label", multiline: false },
        { key: "stat_safe", label: "Stat 2 — Valeur (ex: UID Barka)", multiline: false },
        { key: "stat_safe_label", label: "Stat 2 — Label", multiline: false },
        { key: "stat_orders", label: "Stat 3 — Valeur (ex: FF 19 & 26)", multiline: false },
        { key: "stat_orders_label", label: "Stat 3 — Label", multiline: false },
        { key: "stat_support", label: "Stat 4 — Valeur (ex: 24/7)", multiline: false },
        { key: "stat_support_label", label: "Stat 4 — Label", multiline: false }
      ]
    },
    {
      title: "Catégories, Spotlight & Avis",
      fields: [
        { key: "sec_cats_eyebrow", label: "Catégories — Surtitre", multiline: false },
        { key: "sec_cats_title", label: "Catégories — Titre Principal", multiline: false },
        { key: "sec_cats_desc", label: "Catégories — Description", multiline: true },
        { key: "cat_d26_title", label: "Catégorie FF 2026 — Titre", multiline: false },
        { key: "cat_d26_desc", label: "Catégorie FF 2026 — Description", multiline: false },
        { key: "cat_d19_title", label: "Catégorie FF 2019 — Titre", multiline: false },
        { key: "cat_d19_desc", label: "Catégorie FF 2019 — Description", multiline: false },
        { key: "cat_vip_title", label: "Catégorie VIP — Titre", multiline: false },
        { key: "cat_montage_title", label: "Catégorie Montage — Titre", multiline: false },
        { key: "cat_montage_desc", label: "Catégorie Montage — Description", multiline: false },
        { key: "cat_skins_title", label: "Catégorie Skinet OG — Titre", multiline: false },
        { key: "cat_weapons_title", label: "Catégorie Armes — Titre", multiline: false },
        { key: "cat_megaluck_title", label: "Catégorie MegaLuck — Titre", multiline: false },
        { key: "cat_codes_title", label: "Catégorie Codet — Titre", multiline: false },
        { key: "sec_featured_eyebrow", label: "Spotlight — Surtitre", multiline: false },
        { key: "sec_featured_title", label: "Spotlight — Titre", multiline: false },
        { key: "sec_featured_desc", label: "Spotlight — Description", multiline: true },
        { key: "sec_reviews_title", label: "Avis Clients — Titre", multiline: false },
        { key: "sec_reviews_desc", label: "Avis Clients — Description", multiline: true },
        { key: "sec_faq_title", label: "FAQ — Titre", multiline: false }
      ]
    },
    {
      title: "Paiement WhatsApp, Étapes & Footer",
      fields: [
        { key: "sec_how_title", label: "Section Paiement — Titre", multiline: false },
        { key: "sec_how_desc", label: "Section Paiement — Description", multiline: true },
        { key: "step1_title", label: "Étape 1 — Titre", multiline: false },
        { key: "step1_desc", label: "Étape 1 — Description", multiline: true },
        { key: "step2_title", label: "Étape 2 — Titre", multiline: false },
        { key: "step2_desc", label: "Étape 2 — Description", multiline: true },
        { key: "step3_title", label: "Étape 3 — Titre", multiline: false },
        { key: "step3_desc", label: "Étape 3 — Description", multiline: true },
        { key: "wa_card_badge", label: "Desk WhatsApp — Badge En Ligne", multiline: false },
        { key: "wa_card_title", label: "Desk WhatsApp — Titre", multiline: false },
        { key: "wa_card_desc", label: "Desk WhatsApp — Description", multiline: true },
        { key: "footer_desc", label: "Footer — Description du Store", multiline: true },
        { key: "footer_rights", label: "Footer — Copyright", multiline: false }
      ]
    }
  ];

  // =========================================================================
  // Helpers & API Client
  // =========================================================================
  function toast(msg, isError = false) {
    const wrap = document.getElementById("staff-toasts");
    const el = document.createElement("div");
    el.className = `toast ${isError ? "error" : ""}`;
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity 200ms";
      setTimeout(() => el.remove(), 220);
    }, 3000);
  }

  function escapeHtml(str) {
    return String(str || "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }

  function isCloudImg(src) {
    return Boolean(window.FirebaseLive && window.FirebaseLive.isFsImageRef(src));
  }

  function fsImgAttr(src) {
    return isCloudImg(src) ? ` data-fs-img="${escapeHtml(String(src))}"` : "";
  }

  function hydrateCloudImages(root = document) {
    if (window.FirebaseLive) window.FirebaseLive.hydrateImages(root);
  }

  function assetUrl(src) {
    const val = String(src || "").trim();
    if (!val) return "/assets/logo.jpg";
    if (isCloudImg(val)) return val;
    if (/^(https?:|data:)/i.test(val)) return val;
    if (val.startsWith("../")) return val.slice(2);
    if (val.startsWith("./")) return val.slice(1);
    if (val.startsWith("/")) return val;
    if (val === "logo.jpg") return "/assets/logo.jpg";
    return `/${val}`;
  }

  function toRawGitHubAssetUrl(src) {
    if (!IS_GH_PAGES) return "";
    const val = String(src || "").trim();
    if (!val || isCloudImg(val) || /^(https?:|data:)/i.test(val)) return "";
    const clean = assetUrl(val);
    if (!clean.startsWith("/assets/")) return "";
    return `https://raw.githubusercontent.com/${GH_OWNER}/${GH_REPO}/main${clean}`;
  }

  function previewAssetUrl(src) {
    const clean = assetUrl(src);
    if (isCloudImg(clean)) {
      return window.FirebaseLive.getCachedImage(clean) || uploadedPreviewMap.get(clean) || CLOUD_IMG_PLACEHOLDER;
    }
    if (uploadedPreviewMap.has(clean)) return uploadedPreviewMap.get(clean);
    if (!IS_GH_PAGES || /^(https?:|data:)/i.test(clean)) return clean;
    return `..${clean}`;
  }

  function setPreviewImage(imgEl, src) {
    if (!imgEl) return;
    const clean = assetUrl(src);
    delete imgEl.dataset.ghFallbackTried;
    imgEl.dataset.rawSrc = clean;
    if (isCloudImg(clean)) {
      const cached = window.FirebaseLive.getCachedImage(clean) || uploadedPreviewMap.get(clean);
      if (cached) {
        imgEl.removeAttribute("data-fs-img");
        imgEl.src = cached;
      } else {
        imgEl.setAttribute("data-fs-img", clean);
        imgEl.src = CLOUD_IMG_PLACEHOLDER;
        hydrateCloudImages(imgEl.parentElement || document);
      }
      return;
    }
    imgEl.removeAttribute("data-fs-img");
    imgEl.src = previewAssetUrl(clean);
  }

  function setModalImageField(url, displayLabel = "") {
    const inp = document.getElementById("p-image");
    const preview = document.getElementById("p-img-preview");
    if (!inp || !preview) return;
    const raw = String(url || "").trim();
    if (/^data:image\//i.test(raw)) {
      inp.dataset.dataUrl = raw;
      inp.value = displayLabel || "[Image uploadée ✓]";
      delete preview.dataset.ghFallbackTried;
      preview.removeAttribute("data-fs-img");
      preview.dataset.rawSrc = "";
      preview.src = raw;
    } else {
      const clean = assetUrl(raw || "/assets/logo.jpg");
      inp.dataset.dataUrl = "";
      inp.value = clean;
      setPreviewImage(preview, clean);
    }
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Impossible de lire le fichier image."));
      reader.readAsDataURL(file);
    });
  }

  async function compressImageFile(file, maxDim = 960, quality = 0.82) {
    const rawDataUrl = await readFileAsDataUrl(file);
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Format d'image non supporté par votre navigateur."));
      el.src = rawDataUrl;
    });

    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 0;
    if (!w || !h) throw new Error("Image vide ou corrompue.");

    // Keep small crisp PNG/WEBP/GIF as-is if already lightweight and reasonably sized
    if (/^data:image\/(png|webp|gif);base64,/i.test(rawDataUrl) && rawDataUrl.length <= 160000 && w <= maxDim && h <= maxDim) {
      return rawDataUrl;
    }

    const renderJpeg = (limit, q) => {
      const scale = Math.min(1, limit / Math.max(w, h));
      const tw = Math.max(1, Math.round(w * scale));
      const th = Math.max(1, Math.round(h * scale));
      const canvas = document.createElement("canvas");
      canvas.width = tw;
      canvas.height = th;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#0C0F14";
      ctx.fillRect(0, 0, tw, th);
      ctx.drawImage(img, 0, 0, tw, th);
      return canvas.toDataURL("image/jpeg", q);
    };

    let out = renderJpeg(Math.min(maxDim, 820), quality);
    if (out.length > 260000) {
      out = renderJpeg(640, 0.72);
    }
    if (out.length > 310000) {
      out = renderJpeg(520, 0.62);
    }
    return out;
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

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function base64ToUtf8(b64) {
    const bin = atob(String(b64 || "").replace(/\s/g, ""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8").decode(bytes);
  }

  function getGhPat() {
    return (localStorage.getItem(GH_PAT_KEY) || "").trim();
  }

  async function ghFetch(endpoint, options = {}, tokenOverride = null) {
    const tok = tokenOverride !== null ? tokenOverride : getGhPat();
    const headers = {
      Accept: "application/vnd.github+json",
      ...(options.headers || {})
    };
    if (tok) headers["Authorization"] = `Bearer ${tok}`;
    if (options.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    const res = await fetch(`https://api.github.com${endpoint}`, { ...options, headers, cache: "no-store" });
    const json = await res.json().catch(() => ({}));
    return { res, json };
  }

  function collectAssetsFromStore(store) {
    const set = new Set(["/assets/logo.jpg"]);
    if (store) {
      ["diamonds", "codes", "skins", "featuredSlides"].forEach((k) => {
        (store[k] || []).forEach((it) => {
          if (it && it.image && !/^data:/i.test(it.image)) set.add(assetUrl(it.image));
        });
      });
    }
    return Array.from(set).sort();
  }

  async function ghApi(url, options = {}) {
    const method = (options.method || "GET").toUpperCase();
    const body = options.body ? JSON.parse(options.body) : {};

    if (url === "/api/auth/login" && method === "POST") {
      if (!IS_CLOUD_LIVE) {
        throw new Error("Service d'authentification sécurisée indisponible.");
      }
      const sess = await window.FirebaseLive.signInStaff(body.password, body.role || "admin");
      return { ok: true, token: `fb_${sess.role}_session`, role: sess.role };
    }

    if (url === "/api/auth/check") {
      if (!IS_CLOUD_LIVE) return { authenticated: false, role: "" };
      const authenticated = await window.FirebaseLive.checkStaffAuth();
      return { authenticated, role: authenticated ? window.FirebaseLive.getStaffRole() : "" };
    }

    if (url === "/api/auth/password" && method === "POST") {
      if (!IS_CLOUD_LIVE) {
        throw new Error("Service d'authentification sécurisée indisponible.");
      }
      await window.FirebaseLive.changeStaffPassword(body.currentPassword, body.newPassword);
      return { ok: true, token: "fb_owner_session", role: "owner" };
    }

    if (url === "/api/staff/audit" && method === "GET") {
      if (!IS_CLOUD_LIVE || !isOwner()) return { logs: [] };
      const logs = await window.FirebaseLive.listAuditLogs();
      return { logs };
    }

    if (url === "/api/store" && method === "GET") {
      if (IS_CLOUD_LIVE) {
        try {
          const cloudCatalog = await window.FirebaseLive.getCatalog();
          if (cloudCatalog && typeof cloudCatalog === "object") {
            try {
              localStorage.setItem(GH_STORE_OVERRIDE_KEY, JSON.stringify(cloudCatalog));
            } catch {
              // Ignore localStorage quota
            }
            return cloudCatalog;
          }
        } catch {
          // Fall through to static JSON fallback if offline
        }
      }

      const pat = getGhPat();
      let remoteStore = null;

      const fetches = [
        fetch(`../data/store-data.json?t=${Date.now()}`, { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch(`https://raw.githubusercontent.com/${GH_OWNER}/${GH_REPO}/main/data/store-data.json?t=${Date.now()}`, { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      ];

      if (pat) {
        fetches.push(
          (async () => {
            const { res, json } = await ghFetch(`/repos/${GH_OWNER}/${GH_REPO}/contents/data/store-data.json?ref=main`);
            if (!res.ok) return null;
            ghStoreSha = json.sha || "";
            let text = "";
            if (json.content) {
              text = base64ToUtf8(json.content);
            } else if (json.sha) {
              const blob = await ghFetch(`/repos/${GH_OWNER}/${GH_REPO}/git/blobs/${json.sha}`);
              if (blob.res.ok) text = base64ToUtf8(blob.json.content);
            }
            return text ? JSON.parse(text.replace(/^\uFEFF/, "")) : null;
          })().catch(() => null)
        );
      }

      const candidates = await Promise.all(fetches);
      candidates.forEach((c) => {
        if (c && typeof c === "object") remoteStore = pickNewerStore(remoteStore, c);
      });

      try {
        const localRaw = localStorage.getItem(GH_STORE_OVERRIDE_KEY);
        if (localRaw) {
          const localObj = JSON.parse(localRaw);
          if (localObj && typeof localObj === "object") {
            remoteStore = pickNewerStore(remoteStore, localObj);
          }
        }
      } catch {
        // Ignore corrupt local override
      }

      if (!remoteStore) throw new Error("Impossible de charger le catalogue du Store.");
      return remoteStore;
    }

    if (url === "/api/store" && (method === "PUT" || method === "POST")) {
      const storePayload = body && body.__wrapped ? body.data : body;
      const scope = body && body.__wrapped ? body.scope : "products";
      const auditMeta = body && body.__wrapped ? body.auditMeta : null;
      const updated = { ...storePayload, updatedAt: new Date().toISOString() };
      const pat = getGhPat();

      if (IS_CLOUD_LIVE) {
        const saved = await window.FirebaseLive.saveCatalog(updated, scope, auditMeta);
        try {
          localStorage.setItem(GH_STORE_OVERRIDE_KEY, JSON.stringify(saved));
        } catch {
          // Ignore localStorage quota
        }
        broadcastSync("store_updated", saved);
        return { ok: true, updatedAt: saved.updatedAt, pushedCloud: true };
      }

      try {
        localStorage.setItem(GH_STORE_OVERRIDE_KEY, JSON.stringify(updated));
      } catch {
        if (!pat) {
          throw new Error("Mémoire locale pleine pour les images — connectez GitHub Sync dans Paramètres pour stocker des images illimitées.");
        }
      }
      broadcastSync("store_updated", updated);

      if (!pat) {
        return { ok: true, updatedAt: updated.updatedAt, localOnly: true };
      }

      const storeJsonStr = JSON.stringify(updated, null, 2) + "\n";
      const dataJsStr = generateDataJsSource(updated);

      // Atomic 1-commit update of BOTH data/store-data.json AND data/data.js via Git Data API
      const pushAtomicDualCommit = async () => {
        const refRes = await ghFetch(`/repos/${GH_OWNER}/${GH_REPO}/git/ref/heads/main`);
        if (!refRes.res.ok || !refRes.json.object || !refRes.json.object.sha) return { ok: false, status: refRes.res.status, msg: refRes.json.message };
        const baseCommitSha = refRes.json.object.sha;

        const commitRes = await ghFetch(`/repos/${GH_OWNER}/${GH_REPO}/git/commits/${baseCommitSha}`);
        if (!commitRes.res.ok || !commitRes.json.tree) return { ok: false, status: commitRes.res.status, msg: commitRes.json.message };
        const baseTreeSha = commitRes.json.tree.sha;

        const [jsonBlob, jsBlob] = await Promise.all([
          ghFetch(`/repos/${GH_OWNER}/${GH_REPO}/git/blobs`, {
            method: "POST",
            body: JSON.stringify({ content: utf8ToBase64(storeJsonStr), encoding: "base64" })
          }),
          ghFetch(`/repos/${GH_OWNER}/${GH_REPO}/git/blobs`, {
            method: "POST",
            body: JSON.stringify({ content: utf8ToBase64(dataJsStr), encoding: "base64" })
          })
        ]);
        if (!jsonBlob.res.ok || !jsBlob.res.ok) {
          return { ok: false, status: jsonBlob.res.status || jsBlob.res.status, msg: jsonBlob.json.message || jsBlob.json.message };
        }

        const treeRes = await ghFetch(`/repos/${GH_OWNER}/${GH_REPO}/git/trees`, {
          method: "POST",
          body: JSON.stringify({
            base_tree: baseTreeSha,
            tree: [
              { path: "data/store-data.json", mode: "100644", type: "blob", sha: jsonBlob.json.sha },
              { path: "data/data.js", mode: "100644", type: "blob", sha: jsBlob.json.sha }
            ]
          })
        });
        if (!treeRes.res.ok) return { ok: false, status: treeRes.res.status, msg: treeRes.json.message };

        const newCommit = await ghFetch(`/repos/${GH_OWNER}/${GH_REPO}/git/commits`, {
          method: "POST",
          body: JSON.stringify({
            message: "Live catalog update from 9ahwaji Staff App",
            tree: treeRes.json.sha,
            parents: [baseCommitSha]
          })
        });
        if (!newCommit.res.ok) return { ok: false, status: newCommit.res.status, msg: newCommit.json.message };

        const patchRef = await ghFetch(`/repos/${GH_OWNER}/${GH_REPO}/git/refs/heads/main`, {
          method: "PATCH",
          body: JSON.stringify({ sha: newCommit.json.sha, force: false })
        });
        if (!patchRef.res.ok) return { ok: false, status: patchRef.res.status, msg: patchRef.json.message };

        ghStoreSha = jsonBlob.json.sha;
        return { ok: true };
      };

      let pushed = await pushAtomicDualCommit();
      if (!pushed.ok && (pushed.status === 409 || pushed.status === 422)) {
        pushed = await pushAtomicDualCommit();
      }
      if (!pushed.ok) {
        // Fallback to single-file Contents API PUT on store-data.json
        const contentB64 = utf8ToBase64(storeJsonStr);
        const cur = await ghFetch(`/repos/${GH_OWNER}/${GH_REPO}/contents/data/store-data.json?ref=main`);
        if (cur.res.ok && cur.json.sha) ghStoreSha = cur.json.sha;
        const result = await ghFetch(`/repos/${GH_OWNER}/${GH_REPO}/contents/data/store-data.json`, {
          method: "PUT",
          body: JSON.stringify({
            message: "Update store catalog from Online Staff App",
            content: contentB64,
            sha: ghStoreSha,
            branch: "main"
          })
        });
        if (!result.res.ok) {
          throw new Error(result.json.message || pushed.msg || `Erreur publication GitHub (${result.res.status})`);
        }
        if (result.json.content && result.json.content.sha) ghStoreSha = result.json.content.sha;
      }
      return { ok: true, updatedAt: updated.updatedAt, pushedGitHub: true };
    }

    if (url === "/api/store/reset" && method === "POST") {
      localStorage.removeItem(GH_STORE_OVERRIDE_KEY);
      let fresh = null;
      const results = await Promise.all([
        fetch(`https://raw.githubusercontent.com/${GH_OWNER}/${GH_REPO}/main/data/store-data.json?t=${Date.now()}`, { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch(`../data/store-data.json?t=${Date.now()}`, { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      ]);
      results.forEach((c) => {
        if (c && typeof c === "object") fresh = pickNewerStore(fresh, c);
      });
      if (!fresh) throw new Error("Impossible de recharger le catalogue live.");
      if (IS_CLOUD_LIVE) {
        if (!isOwner()) {
          throw new Error("Accès refusé : seul 9ahwaji (Owner) peut réinitialiser le catalogue.");
        }
        fresh = await window.FirebaseLive.saveCatalog(fresh, "full", {
          action: "reset_catalog",
          target: "Catalogue Complet",
          details: "Réinitialisation complète par 9ahwaji Owner"
        });
      }
      broadcastSync("store_reset", fresh);
      return { ok: true, data: fresh };
    }

    if (url === "/api/assets" && method === "GET") {
      const cloudRefs = [];
      if (IS_CLOUD_LIVE) {
        try {
          const cloudList = await window.FirebaseLive.listCloudImages();
          cloudList.forEach((c) => {
            cloudRefs.push(c.ref);
            cloudAssetLabels.set(c.ref, c.filename || "Photo Cloud");
          });
        } catch {
          // Ignore cloud gallery listing errors
        }
      }
      let staticImgs = [];
      try {
        const { res, json } = await ghFetch(`/repos/${GH_OWNER}/${GH_REPO}/contents/assets?ref=main`);
        if (res.ok && Array.isArray(json)) {
          staticImgs = json
            .filter((f) => f.type === "file" && /\.(jpe?g|png|webp|gif)$/i.test(f.name))
            .map((f) => `/assets/${f.name}`)
            .sort();
        }
      } catch {
        // Fallback below
      }
      if (!staticImgs.length) staticImgs = collectAssetsFromStore(state.data).filter((u) => !isCloudImg(u));
      const merged = Array.from(new Set([...cloudRefs, ...staticImgs]));
      return { assets: merged };
    }

    if (url === "/api/upload" && method === "POST") {
      const dataUrl = String(body.dataUrl || "");
      const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp|gif);base64,(.+)$/i);
      if (!match) throw new Error("Format d'image invalide (JPG, PNG, WEBP, GIF uniquement)");

      if (IS_CLOUD_LIVE) {
        const uploaded = await window.FirebaseLive.uploadImage(body.filename || "product.jpg", dataUrl);
        uploadedPreviewMap.set(uploaded.url, dataUrl);
        cloudAssetLabels.set(uploaded.url, body.filename || "Photo Cloud");
        return uploaded;
      }

      const pat = getGhPat();
      if (!pat) {
        return { ok: true, url: dataUrl, previewUrl: dataUrl, isDataUrl: true };
      }
      const extMap = { jpeg: ".jpg", jpg: ".jpg", png: ".png", webp: ".webp", gif: ".gif" };
      const ext = extMap[match[1].toLowerCase()] || ".jpg";
      const baseRaw =
        String(body.filename || "product")
          .replace(/\.[^.]+$/, "")
          .replace(/[^a-zA-Z0-9_-]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 40) || "product";
      const safeName = `${baseRaw}-${Date.now()}${ext}`;
      const { res, json } = await ghFetch(`/repos/${GH_OWNER}/${GH_REPO}/contents/assets/${safeName}`, {
        method: "PUT",
        body: JSON.stringify({
          message: `Upload product image ${safeName}`,
          content: match[2],
          branch: "main"
        })
      });
      if (!res.ok) throw new Error(json.message || "Erreur upload image sur GitHub.");
      const uploadedPath = `/assets/${safeName}`;
      uploadedPreviewMap.set(uploadedPath, dataUrl);
      return { ok: true, url: uploadedPath, previewUrl: dataUrl };
    }

    if (url === "/api/staff/reviews" && method === "GET") {
      if (IS_CLOUD_LIVE) {
        try {
          const reviews = await window.FirebaseLive.listReviews();
          return { reviews };
        } catch {
          // Fallback to localStorage
        }
      }
      try {
        const list = JSON.parse(localStorage.getItem(STATIC_REVIEWS_KEY) || "[]");
        return { reviews: Array.isArray(list) ? list : [] };
      } catch {
        return { reviews: [] };
      }
    }

    if (url === "/api/staff/reviews" && method === "DELETE") {
      if (IS_CLOUD_LIVE && body.id) {
        await window.FirebaseLive.deleteReview(body.id);
        broadcastSync("reviews_updated");
        return { ok: true };
      }
      try {
        const list = JSON.parse(localStorage.getItem(STATIC_REVIEWS_KEY) || "[]");
        const next = (Array.isArray(list) ? list : []).filter((r) => r.id !== body.id);
        localStorage.setItem(STATIC_REVIEWS_KEY, JSON.stringify(next));
        broadcastSync("reviews_updated");
      } catch {
        // Ignore
      }
      return { ok: true };
    }

    if (url === "/api/staff/users" && method === "GET") {
      try {
        const list = JSON.parse(localStorage.getItem(STATIC_USERS_KEY) || "[]");
        return { users: Array.isArray(list) ? list : [] };
      } catch {
        return { users: [] };
      }
    }

    if (url === "/api/staff/orders" && method === "GET") {
      if (IS_CLOUD_LIVE) {
        try {
          const orders = await window.FirebaseLive.listOrders();
          return { orders };
        } catch {
          // Fallback to localStorage
        }
      }
      try {
        const map = new Map();
        const direct = JSON.parse(localStorage.getItem(STATIC_ORDERS_KEY) || "[]");
        (Array.isArray(direct) ? direct : []).forEach((o) => {
          if (o && o.orderId) map.set(o.orderId, o);
        });
        const users = JSON.parse(localStorage.getItem(STATIC_USERS_KEY) || "[]");
        (Array.isArray(users) ? users : []).forEach((u) => {
          (u.orders || []).forEach((o) => {
            if (o && o.orderId && !map.has(o.orderId)) {
              map.set(o.orderId, { ...o, customerName: u.name, customerContact: u.identifier });
            }
          });
        });
        const orders = Array.from(map.values()).sort(
          (a, b) => (Date.parse(b.createdAt || 0) || 0) - (Date.parse(a.createdAt || 0) || 0)
        );
        return { orders };
      } catch {
        return { orders: [] };
      }
    }

    if (url === "/api/staff/orders" && method === "PUT") {
      const orderId = String(body.orderId || "").trim();
      const docId = String(body.docId || "").trim();
      const status = String(body.status || "En attente");
      if (IS_CLOUD_LIVE && docId) {
        await window.FirebaseLive.updateOrderStatus(docId, status);
        broadcastSync("orders_updated");
        return { ok: true };
      }
      try {
        const direct = JSON.parse(localStorage.getItem(STATIC_ORDERS_KEY) || "[]");
        if (Array.isArray(direct)) {
          direct.forEach((o) => {
            if (o && o.orderId === orderId) o.status = status;
          });
          localStorage.setItem(STATIC_ORDERS_KEY, JSON.stringify(direct));
        }
        const users = JSON.parse(localStorage.getItem(STATIC_USERS_KEY) || "[]");
        if (Array.isArray(users)) {
          users.forEach((u) => {
            (u.orders || []).forEach((o) => {
              if (o && o.orderId === orderId) o.status = status;
            });
          });
          localStorage.setItem(STATIC_USERS_KEY, JSON.stringify(users));
        }
        broadcastSync("orders_updated");
      } catch {
        // Ignore storage error
      }
      return { ok: true };
    }

    if (url === "/api/staff/orders" && method === "DELETE") {
      const orderId = String(body.orderId || "").trim();
      const docId = String(body.docId || "").trim();
      if (IS_CLOUD_LIVE && docId) {
        await window.FirebaseLive.deleteOrder(docId);
        broadcastSync("orders_updated");
        return { ok: true };
      }
      try {
        const direct = JSON.parse(localStorage.getItem(STATIC_ORDERS_KEY) || "[]");
        if (Array.isArray(direct)) {
          localStorage.setItem(STATIC_ORDERS_KEY, JSON.stringify(direct.filter((o) => o && o.orderId !== orderId)));
        }
        const users = JSON.parse(localStorage.getItem(STATIC_USERS_KEY) || "[]");
        if (Array.isArray(users)) {
          users.forEach((u) => {
            if (Array.isArray(u.orders)) u.orders = u.orders.filter((o) => o && o.orderId !== orderId);
          });
          localStorage.setItem(STATIC_USERS_KEY, JSON.stringify(users));
        }
        broadcastSync("orders_updated");
      } catch {
        // Ignore storage error
      }
      return { ok: true };
    }

    return { ok: true };
  }

  async function api(url, options = {}) {
    if (IS_GH_PAGES) {
      return ghApi(url, options);
    }
    const headers = { ...(options.headers || {}) };
    if (state.token) headers["Authorization"] = `Bearer ${state.token}`;
    if (options.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    const res = await fetch(url, { ...options, headers, cache: "no-store" });
    const json = await res.json().catch(() => ({}));
    if (res.status === 401 && url !== "/api/auth/login") {
      logout();
      throw new Error("Session expirée. Veuillez vous reconnecter.");
    }
    if (!res.ok) {
      throw new Error(json.error || `Erreur serveur (${res.status})`);
    }
    return json;
  }

  async function persistStore(successMsg = "Modifications publiées sur le Store ✓", scope = "products", auditMeta = null) {
    if (scope !== "products" && !isOwner()) {
      throw new Error("Accès refusé : permission réservée à 9ahwaji (Owner).");
    }
    const run = async () => {
      const payload = IS_CLOUD_LIVE
        ? { __wrapped: true, data: state.data, scope, auditMeta }
        : state.data;
      const res = await api("/api/store", {
        method: "PUT",
        body: JSON.stringify(payload)
      });
      if (res.updatedAt) {
        state.data.updatedAt = res.updatedAt;
        updateSyncTimestamp();
      }
      if (!IS_GH_PAGES) {
        broadcastSync("store_updated", state.data);
      }
      if (res.pushedCloud || res.pushedGitHub) {
        toast(`${successMsg} (En direct pour TOUS les clients ✓)`);
      } else if (res.localOnly) {
        toast(`${successMsg} (Local uniquement)`);
      } else {
        toast(successMsg);
      }
    };
    saveQueue = saveQueue.then(run, run);
    return saveQueue;
  }

  function updateSyncTimestamp() {
    const el = document.getElementById("sync-timestamp");
    if (!el) return;
    if (state.data && state.data.updatedAt) {
      const d = new Date(state.data.updatedAt);
      el.textContent = `Dernière mise à jour : ${d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`;
    } else {
      el.textContent = "Connecté au Store Live";
    }
  }

  // =========================================================================
  // Auth Flow
  // =========================================================================
  async function checkAuthAndBoot() {
    if (window.location.protocol === "file:") {
      showLogin();
      const errEl = document.getElementById("login-error");
      if (errEl) {
        errEl.textContent = "Lancez scripts/start-localhost.bat puis ouvrez http://localhost:3000/staff";
      }
      document.querySelectorAll('a[href="../"]').forEach((a) => a.setAttribute("href", "../index.html"));
      return;
    }
    if (state.token || (IS_CLOUD_LIVE && window.FirebaseLive.getStaffRole())) {
      try {
        const chk = await api("/api/auth/check");
        if (chk.authenticated) {
          if (chk.role) state.role = chk.role;
          if (!state.token) state.token = `fb_${state.role || "admin"}_session`;
          await enterApp();
          return;
        }
      } catch {
        // Fall through to login screen
      }
    }
    showLogin();
  }

  function showLogin() {
    if (idleCheckTimer) {
      clearInterval(idleCheckTimer);
      idleCheckTimer = null;
    }
    document.getElementById("login-screen").classList.remove("hidden");
    document.getElementById("app-shell").classList.add("hidden");
  }

  function logout(reasonMsg = "") {
    if (IS_CLOUD_LIVE) {
      window.FirebaseLive.signOutStaff();
      sessionStorage.removeItem(TOKEN_KEY);
    } else if (state.token && !IS_GH_PAGES) {
      fetch("/api/auth/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${state.token}` }
      }).catch(() => {});
    }
    state.token = "";
    state.role = "";
    state.auditLogs = [];
    localStorage.removeItem(TOKEN_KEY);
    showLogin();
    if (reasonMsg) toast(reasonMsg, true);
  }

  function applyRolePermissions() {
    const owner = isOwner();
    const roleBadge = document.getElementById("topbar-role-badge");
    if (roleBadge) {
      roleBadge.textContent = owner ? "OWNER • 9AHWAJI" : "ADMIN • PRODUITS";
      roleBadge.classList.toggle("role-owner", owner);
      roleBadge.classList.toggle("role-admin", !owner);
    }
    document.querySelectorAll("[data-owner-only]").forEach((el) => {
      el.classList.toggle("hidden", !owner);
    });
    if (!owner && (state.activeTab === "texts" || state.activeTab === "settings")) {
      switchTab("products");
    }
  }

  function startIdleWatcher() {
    if (!IS_CLOUD_LIVE) return;
    if (idleCheckTimer) clearInterval(idleCheckTimer);
    idleCheckTimer = setInterval(async () => {
      if (!state.token) return;
      const ok = await window.FirebaseLive.checkStaffAuth();
      if (!ok) {
        logout("Session verrouillée automatiquement après inactivité.");
      }
    }, 60000);
  }

  async function enterApp() {
    document.getElementById("login-screen").classList.add("hidden");
    document.getElementById("app-shell").classList.remove("hidden");
    applyRolePermissions();
    startIdleWatcher();
    try {
      await loadAllData();
    } catch (err) {
      toast(err.message || "Erreur chargement des données", true);
    }
  }

  async function loadAllData() {
    const [store, assetsRes, usersRes, ordersRes, reviewsRes, auditRes] = await Promise.all([
      api("/api/store"),
      api("/api/assets"),
      api("/api/staff/users").catch(() => ({ users: [] })),
      api("/api/staff/orders").catch(() => ({ orders: [] })),
      api("/api/staff/reviews").catch(() => ({ reviews: [] })),
      isOwner() ? api("/api/staff/audit").catch(() => ({ logs: [] })) : Promise.resolve({ logs: [] })
    ]);
    state.data = store;
    state.assets = assetsRes.assets || [];
    state.users = usersRes.users || [];
    state.orders = ordersRes.orders || [];
    state.reviews = reviewsRes.reviews || [];
    state.auditLogs = auditRes.logs || [];
    updateSyncTimestamp();
    renderAll();
  }

  // =========================================================================
  // Unified Product List Helpers
  // =========================================================================
  function getUnifiedProducts() {
    if (!state.data) return [];
    const list = [];
    (state.data.diamonds || []).forEach((item) => {
      list.push({
        bucket: "diamonds",
        sectionKey: item.special ? "diamonds_special" : item.era === "FF 2019" ? "diamonds_2019" : "diamonds_2026",
        sectionLabel: item.special ? "VIP / Recharge Spéciale" : `Diamonds ${item.era}`,
        item
      });
    });
    (state.data.codes || []).forEach((item) => {
      list.push({
        bucket: "codes",
        sectionKey: "codes",
        sectionLabel: "Codet & Combos",
        item
      });
    });
    (state.data.skins || []).forEach((item) => {
      const map = {
        og2019: "Skinet OG",
        weapons: "Armes Atributées",
        megaluck: "MegaLuck",
        passes: "Passes & VIP",
        montage: "Montage"
      };
      list.push({
        bucket: "skins",
        sectionKey: item.subcat || "og2019",
        sectionLabel: map[item.subcat] || "Skinet",
        item
      });
    });
    return list;
  }

  function isProductFeatured(id) {
    return (state.data.featuredSlides || []).some((s) => s.productId === id);
  }

  function setProductFeatured(item, enable) {
    if (!Array.isArray(state.data.featuredSlides)) state.data.featuredSlides = [];
    const idx = state.data.featuredSlides.findIndex((s) => s.productId === item.id);
    if (enable && idx === -1) {
      state.data.featuredSlides.unshift({
        productId: item.id,
        eyebrow: `FEATURED • ${item.era}`,
        title: item.name,
        subtitle: item.desc || "Disponible maintenant sur 9ahwaji Store via WhatsApp.",
        badge: item.rarity || item.badge || item.bonus || "HOT DROP",
        badgeClass: item.rarityClass || "rarity-gold",
        image: item.image,
        mediaMode: item.mediaMode || "cover"
      });
    } else if (enable && idx !== -1) {
      state.data.featuredSlides[idx] = {
        ...state.data.featuredSlides[idx],
        title: item.name,
        subtitle: item.desc || state.data.featuredSlides[idx].subtitle,
        badge: item.rarity || item.badge || item.bonus || state.data.featuredSlides[idx].badge,
        badgeClass: item.rarityClass || state.data.featuredSlides[idx].badgeClass,
        image: item.image,
        mediaMode: item.mediaMode || "cover"
      };
    } else if (!enable && idx !== -1) {
      state.data.featuredSlides.splice(idx, 1);
    }
  }

  // =========================================================================
  // Render Everything
  // =========================================================================
  function renderAll() {
    applyRolePermissions();
    renderStats();
    renderProducts();
    renderOrders();
    if (isOwner()) {
      renderTextEditor();
      renderAuditLogs();
    }
    renderReviewsAndFaqs();
    renderSettings();
  }

  function renderAuditLogs() {
    const list = document.getElementById("staff-audit-list");
    if (!list) return;
    if (!isOwner()) {
      list.innerHTML = "";
      return;
    }
    const logs = Array.isArray(state.auditLogs) ? state.auditLogs : [];
    if (!logs.length) {
      list.innerHTML = `<div class="mini-editor-card" style="color:var(--muted);text-align:center;">Aucune activité enregistrée pour le moment.</div>`;
      return;
    }
    list.innerHTML = logs
      .map((l) => {
        const isOwn = l.actorRole === "owner";
        const when = l.createdAt
          ? new Date(l.createdAt).toLocaleString([], { dateStyle: "short", timeStyle: "medium" })
          : "";
        return `
        <div class="audit-row">
          <div class="audit-row-main">
            <div class="audit-row-top">
              <span class="tag-mini ${isOwn ? "tag-gold" : "tag-cyan"}">${isOwn ? "OWNER" : "ADMIN"}</span>
              <strong>${escapeHtml(l.action || "action")}</strong>
              ${l.target ? `<span class="tag-mini">${escapeHtml(l.target)}</span>` : ""}
            </div>
            ${l.details ? `<span class="prod-sub">${escapeHtml(l.details)}</span>` : ""}
          </div>
          <span class="audit-row-time">${escapeHtml(when)}</span>
        </div>
      `;
      })
      .join("");
  }

  function renderOrders() {
    const badge = document.getElementById("sb-count-orders");
    const orders = Array.isArray(state.orders) ? state.orders : [];
    const pendingCount = orders.filter((o) => (o.status || "En attente") === "En attente").length;
    if (badge) badge.textContent = pendingCount || orders.length;

    const list = document.getElementById("staff-orders-list");
    if (!list) return;
    const cur = (state.data && state.data.config && state.data.config.currency) || "DT";

    if (!orders.length) {
      list.innerHTML = `<div class="card-box" style="text-align:center;color:var(--muted);">Aucune commande reçue pour le moment. Dès qu'un client commande sur le Store, elle apparaîtra ici en direct.</div>`;
      return;
    }

    list.innerHTML = orders
      .map((o) => {
        const st = o.status || "En attente";
        const stClass = st === "Livrée" ? "st-done" : st === "Annulée" ? "st-cancel" : "st-pending";
        const dateStr = o.createdAt ? new Date(o.createdAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" }) : "";
        return `
        <article class="order-card" data-order-id="${escapeHtml(o.orderId)}" data-order-doc-id="${escapeHtml(o._docId || "")}">
          <div class="order-card-top">
            <div class="order-id-group">
              <strong>${escapeHtml(o.orderId)}</strong>
              <span class="tag-mini tag-gold">${escapeHtml(o.era || "FF 2026")}</span>
              <span class="tag-mini">${escapeHtml(o.payment || "WhatsApp")}</span>
              <span class="muted" style="margin:0;font-size:0.75rem;">${escapeHtml(dateStr)}</span>
            </div>
            <div class="order-total">${Number(o.total || 0)} ${escapeHtml(cur)}</div>
          </div>

          <div class="order-meta">
            <span>Client : <strong>${escapeHtml(o.customerName || "Invité")}</strong>${o.customerContact ? ` (${escapeHtml(o.customerContact)})` : ""}</span>
            <span>UID : <strong>${escapeHtml(o.uid || "—")}</strong></span>
            ${o.note ? `<span>Note : <strong>${escapeHtml(o.note)}</strong></span>` : ""}
          </div>

          <div class="order-items-box">
            ${(o.items || []).map((it) => `<div>• ${escapeHtml(it)}</div>`).join("") || "Article non spécifié"}
          </div>

          <div class="order-card-actions">
            <div class="row-actions">
              <button type="button" class="icon-btn" data-copy-uid="${escapeHtml(o.uid || "")}">Copier UID</button>
              ${isOwner() ? `<button type="button" class="icon-btn danger" data-del-order="${escapeHtml(o.orderId)}" data-order-doc-id="${escapeHtml(o._docId || "")}">Supprimer</button>` : ""}
            </div>
            <select class="order-status-select ${stClass}" data-order-status="${escapeHtml(o.orderId)}" data-order-doc-id="${escapeHtml(o._docId || "")}" aria-label="Statut commande">
              <option value="En attente" ${st === "En attente" ? "selected" : ""}>En attente</option>
              <option value="Livrée" ${st === "Livrée" ? "selected" : ""}>Livrée</option>
              <option value="Annulée" ${st === "Annulée" ? "selected" : ""}>Annulée</option>
            </select>
          </div>
        </article>
      `;
      })
      .join("");
  }

  function renderStats() {
    const dCount = (state.data.diamonds || []).length;
    const cCount = (state.data.codes || []).length;
    const sCount = (state.data.skins || []).length;
    const total = dCount + cCount + sCount;
    const featCount = (state.data.featuredSlides || []).length;

    document.getElementById("sb-count-products").textContent = total;
    document.getElementById("stat-total").textContent = total;
    document.getElementById("stat-diamonds").textContent = dCount;
    document.getElementById("stat-codes").textContent = cCount;
    document.getElementById("stat-skins").textContent = sCount;
    document.getElementById("stat-featured").textContent = featCount;
  }

  function renderProducts() {
    const container = document.getElementById("staff-products-list");
    const q = state.search.trim().toLowerCase();
    const cur = state.data.config.currency || "DT";

    const rows = getUnifiedProducts().filter((entry) => {
      const { bucket, sectionKey, item } = entry;
      if (state.catFilter === "hidden") {
        if (!item.hidden) return false;
      } else if (state.catFilter === "diamonds_2026") {
        if (bucket !== "diamonds" || item.special || item.era === "FF 2019") return false;
      } else if (state.catFilter === "diamonds_2019") {
        if (bucket !== "diamonds" || item.era !== "FF 2019") return false;
      } else if (state.catFilter === "vip") {
        const isVipDiamond = bucket === "diamonds" && Boolean(item.special) && item.era !== "FF 2019";
        const isPassSkin = bucket === "skins" && item.subcat === "passes";
        if (!isVipDiamond && !isPassSkin) return false;
      } else if (state.catFilter === "diamonds") {
        if (bucket !== "diamonds") return false;
      } else if (state.catFilter === "codes") {
        if (bucket !== "codes") return false;
      } else if (state.catFilter !== "all") {
        if (bucket !== "skins" || item.subcat !== state.catFilter) return false;
      }

      if (!q) return true;
      return (
        (item.name || "").toLowerCase().includes(q) ||
        (item.era || "").toLowerCase().includes(q) ||
        String(item.price).includes(q) ||
        entry.sectionLabel.toLowerCase().includes(q)
      );
    });

    if (!rows.length) {
      container.innerHTML = `<div class="card-box" style="text-align:center;color:var(--muted);">Aucun produit ne correspond à votre recherche.</div>`;
      return;
    }

    container.innerHTML = rows
      .map(({ bucket, sectionLabel, item }) => {
        const featured = isProductFeatured(item.id);
        const promoTag = item.oldPrice && Number(item.oldPrice) > Number(item.price)
          ? `<span class="tag-mini tag-red">PROMO ${Number(item.oldPrice)}→${Number(item.price)}</span>`
          : "";
        const rechTag = item.priceRecharge
          ? `<span class="tag-mini tag-gold">Oor/Org: ${Number(item.priceRecharge)} ${escapeHtml(cur)}</span>`
          : "";
        return `
        <div class="prod-row ${item.hidden ? "is-hidden" : ""}" data-bucket="${bucket}" data-id="${escapeHtml(item.id)}">
          <div class="prod-thumb">
            <img src="${escapeHtml(previewAssetUrl(item.image))}"${fsImgAttr(item.image)} data-raw-src="${escapeHtml(assetUrl(item.image))}" alt="${escapeHtml(item.name)}" loading="lazy" decoding="async" />
          </div>

          <div class="prod-info">
            <div class="prod-title-line">
              <h4>${escapeHtml(item.name)}</h4>
              <span class="tag-mini tag-purple">${escapeHtml(sectionLabel)}</span>
              <span class="tag-mini ${item.era === "FF 2019" ? "tag-gold" : "tag-cyan"}">${escapeHtml(item.era)}</span>
              ${rechTag}
              ${promoTag}
              ${item.hidden ? `<span class="tag-mini tag-red">MASQUÉ</span>` : ""}
              ${item.inStock === false ? `<span class="tag-mini tag-gold">SUR COMMANDE</span>` : ""}
            </div>
            <p class="prod-sub">${escapeHtml(item.desc || item.bonus || item.codePreview || "")}</p>
          </div>

          <div class="inline-price">
            <input type="number" step="0.5" min="0" value="${Number(item.price)}" data-quick-price="${escapeHtml(item.id)}" aria-label="Prix" />
            <span>${escapeHtml(cur)}</span>
            <button type="button" class="inline-save-btn" data-save-price="${escapeHtml(item.id)}" data-bucket="${bucket}" title="Enregistrer prix">✓</button>
          </div>

          <div class="row-actions">
            <button type="button" class="icon-btn ${featured ? "active-star" : ""}" data-toggle-star="${escapeHtml(item.id)}" data-bucket="${bucket}" title="Spotlight Carousel">★</button>
            <button type="button" class="icon-btn" data-toggle-hide="${escapeHtml(item.id)}" data-bucket="${bucket}" title="${item.hidden ? "Afficher" : "Masquer"}">${item.hidden ? "Afficher" : "Masquer"}</button>
            <button type="button" class="icon-btn" data-edit-prod="${escapeHtml(item.id)}" data-bucket="${bucket}">Modifier</button>
            ${isOwner() ? `<button type="button" class="icon-btn danger" data-del-prod="${escapeHtml(item.id)}" data-bucket="${bucket}" title="Supprimer">×</button>` : ""}
          </div>
        </div>
      `;
      })
      .join("");
    hydrateCloudImages(container);
  }

  function renderTextEditor() {
    const wrap = document.getElementById("text-editor-groups");
    const dict = (state.data.translations && state.data.translations[state.editLang]) || {};
    const isRtl = state.editLang === "ar";

    wrap.innerHTML = TEXT_FIELD_GROUPS.map(
      (grp) => `
      <section class="card-box">
        <h4>${escapeHtml(grp.title)}</h4>
        ${grp.fields
          .map((f) => {
            const val = dict[f.key] || "";
            if (f.multiline) {
              return `
                <div class="field">
                  <label for="txt-${f.key}">${escapeHtml(f.label)}</label>
                  <textarea id="txt-${f.key}" data-text-key="${f.key}" rows="2" dir="${isRtl ? "rtl" : "ltr"}">${escapeHtml(val)}</textarea>
                </div>
              `;
            }
            return `
              <div class="field">
                <label for="txt-${f.key}">${escapeHtml(f.label)}</label>
                <input type="text" id="txt-${f.key}" data-text-key="${f.key}" value="${escapeHtml(val)}" dir="${isRtl ? "rtl" : "ltr"}" />
              </div>
            `;
          })
          .join("")}
      </section>
    `
    ).join("");
  }

  function renderReviewsAndFaqs() {
    const usersCountEl = document.getElementById("sb-count-users");
    if (usersCountEl) usersCountEl.textContent = (state.users || []).length;

    const reviewsList = document.getElementById("staff-reviews-list");
    if (reviewsList) {
      if (!state.reviews || !state.reviews.length) {
        reviewsList.innerHTML = `<div class="mini-editor-card" style="color:var(--muted);text-align:center;">Aucun avis client pour le moment.</div>`;
      } else {
        reviewsList.innerHTML = state.reviews
          .map(
            (r) => `
          <div class="mini-editor-card">
            <div class="mini-editor-head">
              <strong>${escapeHtml(r.name)} (${Number(r.rating) || 5}★)</strong>
              ${isOwner() ? `<button type="button" class="icon-btn danger" data-del-review="${escapeHtml(r.id)}">Supprimer</button>` : ""}
            </div>
            <div class="prod-sub">${escapeHtml(r.comment)}</div>
            ${r.item ? `<div class="prod-sub" style="margin-top:4px;color:var(--gold);">${escapeHtml(r.item)}</div>` : ""}
          </div>
        `
          )
          .join("");
      }
    }

    const usersList = document.getElementById("staff-users-list");
    if (usersList) {
      if (!state.users || !state.users.length) {
        usersList.innerHTML = `<div class="mini-editor-card" style="color:var(--muted);text-align:center;">Aucun client inscrit pour le moment.</div>`;
      } else {
        usersList.innerHTML = state.users
          .map(
            (u) => `
          <div class="mini-editor-card">
            <div class="mini-editor-head">
              <strong>${escapeHtml(u.name)}</strong>
              <span class="tag-mini tag-gold">${(u.orders || []).length} cmd</span>
            </div>
            <div class="prod-sub">Contact : ${escapeHtml(u.identifier)} • UID : ${escapeHtml(u.uid || "Non défini")}</div>
          </div>
        `
          )
          .join("");
      }
    }

    const faqList = document.getElementById("staff-faqs-list");
    faqList.innerHTML = (state.data.faqs || [])
      .map(
        (f, i) => `
      <div class="mini-editor-card" data-faq-idx="${i}">
        <div class="mini-editor-head">
          <strong>Question #${i + 1}</strong>
          <button type="button" class="icon-btn danger" data-del-faq="${i}">Supprimer</button>
        </div>
        <div class="field"><label>Question</label><input type="text" data-faq-field="q" value="${escapeHtml(f.q)}" /></div>
        <div class="field"><label>Réponse</label><textarea rows="2" data-faq-field="a">${escapeHtml(f.a)}</textarea></div>
      </div>
    `
      )
      .join("");
  }

  function renderSettings() {
    const cfg = state.data.config || {};
    document.getElementById("cfg-brand").value = cfg.brandName || "9ahwaji Store";
    document.getElementById("cfg-wa-display").value = cfg.whatsappDisplay || "+216 27 844 449";
    document.getElementById("cfg-currency").value = cfg.currency || "DT";
    document.getElementById("cfg-delivery").value = cfg.deliveryTime || "1 – 5 min";

    const pf = cfg.portfolio || {};
    const pfUrlEl = document.getElementById("pf-cfg-url");
    if (pfUrlEl) pfUrlEl.value = pf.portfolioUrl || "";
    const sbPfLink = document.getElementById("sidebar-portfolio-link");
    if (sbPfLink) {
      if (pf.portfolioUrl) {
        sbPfLink.href = pf.portfolioUrl;
        sbPfLink.classList.remove("hidden");
      } else {
        sbPfLink.classList.add("hidden");
      }
    }
    const pfName = document.getElementById("pf-cfg-name");
    if (pfName) {
      pfName.value = pf.creatorName || "9AHWAJI X";
      document.getElementById("pf-cfg-ig").value =
        pf.instagramUrl || "https://www.instagram.com/mohamedxixi1?cnvx=MXQ3N2hpM3NrYmR6NQ%3D%3D&utm_source=qr";
      document.getElementById("pf-cfg-tt").value = pf.tiktokUrl || "https://www.tiktok.com/@mohamedxixi";
      const dcEl = document.getElementById("pf-cfg-dc");
      if (dcEl) dcEl.value = pf.discordUrl || "https://discord.gg/ZfwSKbhXDu";
      document.getElementById("pf-cfg-yt").value = pf.youtubeUrl || "https://www.youtube.com/@9ahawajiyt";
      document.getElementById("pf-cfg-fb").value =
        pf.facebookUrl || "https://www.facebook.com/mohamed.ksiksi001?mibextid=wwXIfr&mibextid=wwXIfr";
    }
    if (IS_GH_PAGES) {
      const ghBox = document.getElementById("gh-sync-box");
      const ghStatus = document.getElementById("gh-sync-status");
      const banner = document.getElementById("gh-mode-banner");
      const bannerText = document.getElementById("gh-mode-banner-text");
      const bannerBtn = document.getElementById("gh-banner-connect-btn");
      if (ghBox) ghBox.classList.remove("hidden");

      if (IS_CLOUD_LIVE) {
        if (ghStatus) {
          ghStatus.textContent = `Cloud Live Firebase Actif ✓ — Sécurité RBAC serveur : Admins limités aux produits/prix/photos/commandes ; Paramètres, WhatsApp, Textes & Audit réservés à 9ahwaji Owner.`;
        }
        if (banner) {
          banner.classList.remove("hidden");
          banner.classList.add("is-connected");
        }
        if (bannerText) {
          bannerText.textContent = isOwner()
            ? `Session 9ahwaji Owner Active ✓ — Accès Complet (Produits, Photos, Paramètres, Sécurité & Journal d'Audit).`
            : `Session Admin Active ✓ — Modifications Produits, Prix, Photos & Commandes en direct (Paramètres & WhatsApp verrouillés par 9ahwaji).`;
        }
        if (bannerBtn) bannerBtn.classList.add("hidden");
      } else {
        const connected = Boolean(getGhPat());
        if (ghStatus) {
          ghStatus.textContent = connected
            ? `Connecté à ${GH_OWNER}/${GH_REPO} ✓ — chaque modification est publiée en direct pour tous les clients.`
            : `Mode local actif : ajoutez un token GitHub une seule fois pour publier automatiquement pour tous les visiteurs.`;
        }
        if (banner) {
          banner.classList.remove("hidden");
          banner.classList.toggle("is-connected", connected);
        }
        if (bannerText) {
          bannerText.textContent = connected
            ? `Sync GitHub Live Actif (${GH_OWNER}/${GH_REPO}) ✓ — Chaque modification s'applique immédiatement sur le Store pour tous les clients.`
            : `Mode Local uniquement (cet appareil) — Connectez votre token GitHub 1 fois pour que vos modifications s'appliquent à TOUS les clients.`;
        }
        if (bannerBtn) bannerBtn.classList.toggle("hidden", connected);
      }
    }
  }

  // =========================================================================
  // Product Modal (Add / Edit)
  // =========================================================================
  function formatAssetLabel(url) {
    if (cloudAssetLabels.has(url)) {
      const raw = cloudAssetLabels.get(url);
      return raw.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").slice(0, 28) || "Photo Cloud";
    }
    const file = String(url || "").split("/").pop() || "";
    return file
      .replace(/\.[^.]+$/, "")
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function renderAssetGallery(selectedUrl) {
    const gal = document.getElementById("asset-gallery");
    const normalizedSelected = /^data:/i.test(String(selectedUrl || "")) ? "" : assetUrl(selectedUrl);
    gal.innerHTML = state.assets
      .filter((u) => u && !/^data:/i.test(u))
      .map(
        (url) => `
      <button type="button" class="gallery-item ${normalizedSelected && assetUrl(url) === normalizedSelected ? "selected" : ""}" data-pick-asset="${escapeHtml(assetUrl(url))}" title="${escapeHtml(formatAssetLabel(url))}">
        <img src="${escapeHtml(previewAssetUrl(url))}"${fsImgAttr(url)} data-raw-src="${escapeHtml(assetUrl(url))}" alt="${escapeHtml(formatAssetLabel(url))}" loading="lazy" decoding="async" />
        <span>${escapeHtml(formatAssetLabel(url))}</span>
      </button>
    `
      )
      .join("");
    hydrateCloudImages(gal);
  }

  function openProductModal(bucket = null, id = null) {
    modalSessionId += 1;
    activeUploadPromise = null;
    const isEdit = Boolean(bucket && id);
    let item = null;
    if (isEdit) {
      item = (state.data[bucket] || []).find((p) => p.id === id);
      if (!item) return;
    }

    document.getElementById("prod-modal-title").textContent = isEdit ? `Modifier : ${item.name}` : "Ajouter un Nouveau Produit";
    document.getElementById("p-id").value = isEdit ? item.id : "";
    document.getElementById("p-orig-bucket").value = isEdit ? bucket : "";

    let sectionVal = "og2019";
    if (isEdit) {
      if (bucket === "diamonds") {
        sectionVal = item.special ? "diamonds_special" : item.era === "FF 2019" ? "diamonds_2019" : "diamonds_2026";
      } else if (bucket === "codes") {
        sectionVal = "codes";
      } else {
        sectionVal = item.subcat || "og2019";
      }
    }

    document.getElementById("p-section").value = sectionVal;
    document.getElementById("p-era").value = isEdit ? item.era || "FF 2019" : "FF 2019";
    document.getElementById("p-name").value = isEdit ? item.name || "" : "";
    document.getElementById("p-price").value = isEdit ? Number(item.price) : 25;
    document.getElementById("p-price-recharge").value = isEdit && item.priceRecharge ? Number(item.priceRecharge) : "";
    document.getElementById("p-old-price").value = isEdit && item.oldPrice ? Number(item.oldPrice) : "";
    document.getElementById("p-tag").value = isEdit ? item.tag || "" : "";
    document.getElementById("p-badge").value = isEdit ? item.rarity || item.badge || item.bonus || "" : "NOUVEAU";
    document.getElementById("p-badge-color").value = isEdit ? item.rarityClass || "rarity-gold" : "rarity-gold";
    document.getElementById("p-media-mode").value = isEdit ? item.mediaMode || "cover" : "cover";
    document.getElementById("p-amount").value = isEdit ? item.amount || "" : "";
    document.getElementById("p-code-preview").value = isEdit ? item.codePreview || "" : "";
    document.getElementById("p-desc").value = isEdit ? item.desc || "" : "";
    document.getElementById("p-specs").value = isEdit && Array.isArray(item.specs) ? item.specs.join("\n") : "";

    const imgUrl = isEdit ? item.image || "/assets/logo.jpg" : state.assets[0] || "/assets/logo.jpg";
    setModalImageField(imgUrl, isEdit && /^data:image\//i.test(imgUrl) ? "[Image locale enregistrée ✓]" : "");
    renderAssetGallery(imgUrl);
    document.getElementById("asset-gallery").classList.add("hidden");
    const submitBtn = document.getElementById("prod-submit-btn");
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Enregistrer & Publier";
    }

    document.getElementById("p-visible").checked = isEdit ? !item.hidden : true;
    document.getElementById("p-instock").checked = isEdit ? item.inStock !== false : true;
    document.getElementById("p-spotlight").checked = isEdit ? isProductFeatured(item.id) : false;

    const advEl = document.getElementById("prod-advanced");
    if (advEl) advEl.open = false;

    document.getElementById("prod-modal-backdrop").classList.add("open");
    document.getElementById("prod-modal-backdrop").setAttribute("aria-hidden", "false");
  }

  function closeProductModal() {
    document.getElementById("prod-modal-backdrop").classList.remove("open");
    document.getElementById("prod-modal-backdrop").setAttribute("aria-hidden", "true");
  }

  async function handleSaveProduct(e) {
    e.preventDefault();
    if (activeUploadPromise) {
      try {
        await activeUploadPromise;
      } catch {
        // Upload error was already toasted
      }
    }
    const existingId = document.getElementById("p-id").value.trim();
    const origBucket = document.getElementById("p-orig-bucket").value.trim();
    const section = document.getElementById("p-section").value;

    let targetBucket = "skins";
    let subcat = section;
    let special = false;
    if (section.startsWith("diamonds")) {
      targetBucket = "diamonds";
      special = section === "diamonds_special";
    } else if (section === "codes") {
      targetBucket = "codes";
    }

    const name = document.getElementById("p-name").value.trim();
    const era = document.getElementById("p-era").value;
    const price = parseFloat(document.getElementById("p-price").value);
    const priceRechRaw = document.getElementById("p-price-recharge").value.trim();
    const priceRecharge = priceRechRaw ? parseFloat(priceRechRaw) : null;
    const oldPriceRaw = document.getElementById("p-old-price").value.trim();
    const oldPrice = oldPriceRaw ? parseFloat(oldPriceRaw) : null;
    const badge = document.getElementById("p-badge").value.trim();
    const rarityClass = document.getElementById("p-badge-color").value;
    const mediaMode = document.getElementById("p-media-mode").value;
    const tag = document.getElementById("p-tag").value;
    const amount = document.getElementById("p-amount").value.trim();
    const codePreview = document.getElementById("p-code-preview").value.trim();
    const desc = document.getElementById("p-desc").value.trim();
    const specs = document
      .getElementById("p-specs")
      .value.split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const pImgEl = document.getElementById("p-image");
    const rawImgInput = pImgEl.value.trim();
    const image =
      pImgEl.dataset.dataUrl && rawImgInput.startsWith("[Image")
        ? pImgEl.dataset.dataUrl
        : assetUrl(rawImgInput || "/assets/logo.jpg");
    const hidden = !document.getElementById("p-visible").checked;
    const inStock = document.getElementById("p-instock").checked;
    const spotlight = document.getElementById("p-spotlight").checked;

    if (!name || Number.isNaN(price)) {
      toast("Veuillez indiquer un nom et un prix valide.", true);
      return;
    }

    const id = existingId || `prod-${Date.now().toString(36)}`;
    const existingItem =
      existingId && origBucket ? (state.data[origBucket] || []).find((p) => p.id === existingId) : null;
    const record = {
      id,
      era,
      name,
      price,
      image,
      mediaMode,
      desc,
      hidden,
      inStock
    };
    if (priceRecharge && priceRecharge > 0) record.priceRecharge = priceRecharge;
    if (oldPrice && oldPrice > price) record.oldPrice = oldPrice;
    if (tag) record.tag = tag;
    if (specs.length) record.specs = specs;
    if (existingItem && Array.isArray(existingItem.apps) && existingItem.apps.length) {
      record.apps = [...existingItem.apps];
    }

    if (targetBucket === "diamonds") {
      record.category = "diamonds";
      record.special = special;
      record.amount = amount || name;
      record.bonus = badge || "Instant";
    } else if (targetBucket === "codes") {
      record.category = "codes";
      record.badge = badge || "INSTANT CODE";
      record.codePreview = codePreview || `9HWJ-${id.slice(-4).toUpperCase()}-XXXX`;
    } else {
      record.subcat = subcat;
      record.rarity = badge || "RARE";
      record.rarityClass = rarityClass;
      if (!record.specs) record.specs = [`Version : ${era}`, "Livraison rapide via WhatsApp"];
    }

    // Remove from old bucket if category changed
    if (existingId && origBucket && origBucket !== targetBucket) {
      state.data[origBucket] = (state.data[origBucket] || []).filter((p) => p.id !== existingId);
    }

    if (!Array.isArray(state.data[targetBucket])) state.data[targetBucket] = [];
    const idx = state.data[targetBucket].findIndex((p) => p.id === id);
    if (idx >= 0) {
      state.data[targetBucket][idx] = record;
    } else {
      state.data[targetBucket].unshift(record);
    }

    setProductFeatured(record, spotlight && !hidden);

    const submitBtn = document.getElementById("prod-submit-btn");
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Publication...";
    }
    try {
      await persistStore(
        existingId ? `"${name}" mis à jour partout ✓` : `"${name}" ajouté au Store ✓`,
        "products",
        {
          action: existingId ? "edit_product" : "add_product",
          target: name,
          details: `Prix: ${price} ${state.data.config.currency || "DT"} | Image: ${image.slice(0, 48)}`
        }
      );
      closeProductModal();
      renderStats();
      renderProducts();
    } catch (err) {
      toast(err.message, true);
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Enregistrer & Publier";
      }
    }
  }

  // =========================================================================
  // Tab Switching & Events
  // =========================================================================
  function switchTab(tab) {
    if (!isOwner() && (tab === "texts" || tab === "settings")) {
      toast("Accès réservé à 9ahwaji (Owner).", true);
      tab = "products";
    }
    state.activeTab = tab;
    const titles = {
      products: "Produits & Prix",
      orders: "Commandes, Avis & Clients",
      texts: "Textes & FAQ",
      settings: "Paramètres & Sécurité"
    };
    document.getElementById("topbar-title").textContent = titles[tab] || "Staff App";

    document.querySelectorAll(".nav-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tab);
    });
    document.querySelectorAll(".panel").forEach((p) => {
      p.classList.toggle("active", p.id === `panel-${tab}`);
    });

    if (tab === "settings" && state.token && isOwner()) {
      api("/api/staff/audit")
        .then((res) => {
          state.auditLogs = res.logs || [];
          renderAuditLogs();
        })
        .catch(() => {});
    }

    if (tab === "orders" && state.token) {
      Promise.all([
        api("/api/staff/orders").catch(() => ({ orders: state.orders })),
        api("/api/staff/users").catch(() => ({ users: state.users })),
        api("/api/staff/reviews").catch(() => ({ reviews: state.reviews }))
      ]).then(([oRes, uRes, rRes]) => {
        state.orders = oRes.orders || [];
        state.users = uRes.users || [];
        state.reviews = rRes.reviews || [];
        renderOrders();
        renderReviewsAndFaqs();
      });
    }
  }

  function bindEvents() {
    // Track activity to keep session alive while actively working
    if (IS_CLOUD_LIVE) {
      let lastTouch = 0;
      const bumpActivity = () => {
        if (!state.token || Date.now() - lastTouch < 15000) return;
        lastTouch = Date.now();
        window.FirebaseLive.touchSession();
      };
      document.addEventListener("pointerdown", bumpActivity, { passive: true });
      document.addEventListener("keydown", bumpActivity, { passive: true });
    }

    // Login Role Selector (Admin vs 9ahwaji Owner)
    const roleSelector = document.getElementById("login-role-selector");
    if (roleSelector) {
      roleSelector.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-login-role]");
        if (!btn) return;
        state.loginRole = btn.dataset.loginRole === "owner" ? "owner" : "admin";
        roleSelector.querySelectorAll("[data-login-role]").forEach((b) => {
          const active = b.dataset.loginRole === state.loginRole;
          b.classList.toggle("active", active);
          b.setAttribute("aria-selected", String(active));
        });
        const lbl = document.getElementById("login-label");
        const sub = document.getElementById("login-subtitle");
        if (lbl) lbl.textContent = state.loginRole === "owner" ? "Mot de passe 9ahwaji (Owner)" : "Mot de passe Admin";
        if (sub) {
          sub.textContent =
            state.loginRole === "owner"
              ? "Accès Propriétaire 9ahwaji : Contrôle Total, Paramètres, Sécurité & Audit."
              : "Accès Admin : gérer les produits, prix, photos et commandes.";
        }
        const errEl = document.getElementById("login-error");
        if (errEl) errEl.textContent = "";
        const pwEl = document.getElementById("login-password");
        if (pwEl) pwEl.focus();
      });
    }

    // Login with brute-force cooldown guard
    document.getElementById("login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const pwEl = document.getElementById("login-password");
      const errEl = document.getElementById("login-error");
      const submitBtn = document.getElementById("login-submit-btn");
      errEl.textContent = "";

      const now = Date.now();
      if (loginLockoutUntil > now) {
        const secs = Math.ceil((loginLockoutUntil - now) / 1000);
        errEl.textContent = `Trop de tentatives échouées. Patientez ${secs}s.`;
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Vérification...";
      }
      try {
        const res = await api("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ password: pwEl.value, role: state.loginRole })
        });
        failedLoginAttempts = 0;
        loginLockoutUntil = 0;
        state.token = res.token;
        state.role = res.role || state.loginRole;
        if (IS_CLOUD_LIVE) {
          sessionStorage.setItem(TOKEN_KEY, res.token);
        } else {
          localStorage.setItem(TOKEN_KEY, res.token);
        }
        pwEl.value = "";
        await enterApp();
        toast(isOwner() ? "Bienvenue 9ahwaji (Owner) ✓" : "Connexion Admin réussie ✓");
      } catch (err) {
        failedLoginAttempts += 1;
        if (failedLoginAttempts >= 5) {
          loginLockoutUntil = Date.now() + 60000;
          failedLoginAttempts = 0;
          errEl.textContent = "Trop de tentatives. Verrouillé 60 secondes par sécurité.";
        } else {
          errEl.textContent = err.message;
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Se connecter";
        }
      }
    });

    document.getElementById("logout-btn").addEventListener("click", () => logout());

    // Navigation Tabs
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // Topbar actions
    document.getElementById("quick-add-product-btn").addEventListener("click", () => openProductModal());
    const forceRefreshBtn = document.getElementById("force-refresh-btn");
    if (forceRefreshBtn) {
      forceRefreshBtn.addEventListener("click", async () => {
        try {
          toast("Synchronisation en cours...");
          await loadAllData();
          toast("Catalogue synchronisé ✓");
        } catch (err) {
          toast(err.message || "Erreur synchronisation", true);
        }
      });
    }
    document.getElementById("copy-store-url-btn").addEventListener("click", async () => {
      const storeUrl = new URL("../", window.location.href).href;
      const ok = await copyToClipboard(storeUrl);
      toast(ok ? `Lien copié : ${storeUrl}` : storeUrl);
    });

    // Category filter & search
    document.getElementById("staff-cat-filters").addEventListener("click", (e) => {
      const chip = e.target.closest("[data-cat]");
      if (!chip) return;
      state.catFilter = chip.dataset.cat;
      document.querySelectorAll("#staff-cat-filters .chip").forEach((c) => c.classList.toggle("active", c === chip));
      renderProducts();
    });

    document.getElementById("staff-search").addEventListener("input", (e) => {
      state.search = e.target.value;
      renderProducts();
    });

    // Product Row Delegated Actions
    document.getElementById("staff-products-list").addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target.matches("[data-quick-price]")) {
        e.preventDefault();
        const row = e.target.closest(".prod-row");
        const saveBtn = row && row.querySelector("[data-save-price]");
        if (saveBtn) saveBtn.click();
      }
    });

    document.getElementById("staff-products-list").addEventListener("click", async (e) => {
      const savePriceBtn = e.target.closest("[data-save-price]");
      if (savePriceBtn) {
        const id = savePriceBtn.dataset.savePrice;
        const bucket = savePriceBtn.dataset.bucket;
        const input = document.querySelector(`[data-quick-price="${CSS.escape(id)}"]`);
        const val = parseFloat(input.value);
        if (Number.isNaN(val) || val < 0) return toast("Prix invalide", true);
        const target = (state.data[bucket] || []).find((p) => p.id === id);
        if (!target) return;
        target.price = val;
        if (target.oldPrice && Number(target.oldPrice) <= val) delete target.oldPrice;
        if (isProductFeatured(id)) setProductFeatured(target, true);
        try {
          await persistStore(`Prix de "${target.name}" → ${val} ${state.data.config.currency} ✓`, "products", {
            action: "quick_price",
            target: target.name,
            details: `Nouveau prix: ${val} ${state.data.config.currency}`
          });
          renderProducts();
        } catch (err) {
          toast(err.message, true);
        }
        return;
      }

      const starBtn = e.target.closest("[data-toggle-star]");
      if (starBtn) {
        const id = starBtn.dataset.toggleStar;
        const bucket = starBtn.dataset.bucket;
        const target = (state.data[bucket] || []).find((p) => p.id === id);
        if (!target) return;
        const next = !isProductFeatured(id);
        setProductFeatured(target, next);
        try {
          await persistStore(next ? `"${target.name}" ajouté au Spotlight ✓` : `"${target.name}" retiré du Spotlight`, "products", {
            action: "toggle_spotlight",
            target: target.name,
            details: next ? "Ajouté au Spotlight" : "Retiré du Spotlight"
          });
          renderStats();
          renderProducts();
        } catch (err) {
          toast(err.message, true);
        }
        return;
      }

      const hideBtn = e.target.closest("[data-toggle-hide]");
      if (hideBtn) {
        const id = hideBtn.dataset.toggleHide;
        const bucket = hideBtn.dataset.bucket;
        const target = (state.data[bucket] || []).find((p) => p.id === id);
        if (!target) return;
        target.hidden = !target.hidden;
        if (target.hidden) setProductFeatured(target, false);
        try {
          await persistStore(target.hidden ? `"${target.name}" masqué du Store` : `"${target.name}" visible sur le Store ✓`, "products", {
            action: "toggle_visibility",
            target: target.name,
            details: target.hidden ? "Masqué" : "Visible"
          });
          renderStats();
          renderProducts();
        } catch (err) {
          toast(err.message, true);
        }
        return;
      }

      const editBtn = e.target.closest("[data-edit-prod]");
      if (editBtn) {
        openProductModal(editBtn.dataset.bucket, editBtn.dataset.editProd);
        return;
      }

      const delBtn = e.target.closest("[data-del-prod]");
      if (delBtn) {
        if (!isOwner()) return toast("Suppression réservée à 9ahwaji (Owner).", true);
        const id = delBtn.dataset.delProd;
        const bucket = delBtn.dataset.bucket;
        const target = (state.data[bucket] || []).find((p) => p.id === id);
        if (!target) return;
        if (!confirm(`Supprimer définitivement "${target.name}" du store ?`)) return;
        state.data[bucket] = (state.data[bucket] || []).filter((p) => p.id !== id);
        setProductFeatured(target, false);
        try {
          await persistStore(`"${target.name}" supprimé ✓`, "products", {
            action: "delete_product",
            target: target.name,
            details: "Produit supprimé par Owner"
          });
          renderStats();
          renderProducts();
        } catch (err) {
          toast(err.message, true);
        }
      }
    });

    // Automatic GitHub Raw fallback for newly uploaded /assets/* images before Pages finishes rebuilding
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

    // Product Modal controls
    document.getElementById("prod-modal-close").addEventListener("click", closeProductModal);
    document.getElementById("prod-cancel-btn").addEventListener("click", closeProductModal);
    document.getElementById("prod-modal-backdrop").addEventListener("click", (e) => {
      if (e.target.id === "prod-modal-backdrop") closeProductModal();
    });
    document.getElementById("prod-form").addEventListener("submit", handleSaveProduct);

    document.getElementById("p-section").addEventListener("change", (e) => {
      const sec = e.target.value;
      const eraEl = document.getElementById("p-era");
      const modeEl = document.getElementById("p-media-mode");
      const isNew = !document.getElementById("p-id").value.trim();
      if (eraEl) {
        if (sec === "diamonds_2026" || sec === "diamonds_special") eraEl.value = "FF 2026";
        else if (sec === "diamonds_2019" || sec === "og2019" || sec === "weapons") eraEl.value = "FF 2019";
        else if (sec === "montage") eraEl.value = "Montage";
        else eraEl.value = "FF 2019 & 2026";
      }
      if (isNew && modeEl) {
        modeEl.value = sec.startsWith("diamonds") || sec === "passes" ? "contain" : "cover";
      }
    });

    document.getElementById("p-image").addEventListener("input", (e) => {
      e.target.dataset.dataUrl = "";
      setPreviewImage(document.getElementById("p-img-preview"), e.target.value.trim() || "/assets/logo.jpg");
    });

    document.getElementById("toggle-gallery-btn").addEventListener("click", () => {
      document.getElementById("asset-gallery").classList.toggle("hidden");
    });

    document.getElementById("asset-gallery").addEventListener("click", (e) => {
      const item = e.target.closest("[data-pick-asset]");
      if (!item) return;
      const url = item.dataset.pickAsset;
      setModalImageField(url);
      renderAssetGallery(url);
    });

    // Direct Image Upload (with automatic compression & upload lock so Save never drops the new image)
    document.getElementById("p-image-file").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const submitBtn = document.getElementById("prod-submit-btn");
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Upload image...";
      }

      const mySession = modalSessionId;
      const uploadTask = (async () => {
        try {
          toast("Optimisation & upload de l'image...");
          const compressedDataUrl = await compressImageFile(file);
          if (mySession !== modalSessionId) return;
          // Show instant visual preview right away
          const preview = document.getElementById("p-img-preview");
          if (preview) {
            delete preview.dataset.ghFallbackTried;
            preview.src = compressedDataUrl;
          }

          const res = await api("/api/upload", {
            method: "POST",
            body: JSON.stringify({ filename: file.name, dataUrl: compressedDataUrl })
          });
          if (mySession !== modalSessionId) return;
          if (res.url) {
            if (!/^data:/i.test(res.url)) {
              uploadedPreviewMap.set(assetUrl(res.url), res.previewUrl || compressedDataUrl);
              if (!state.assets.includes(res.url)) state.assets.unshift(res.url);
            }
            setModalImageField(res.url, `[Image uploadée : ${file.name}]`);
            renderAssetGallery(res.url);
            toast("Image prête ✓ Cliquez sur Enregistrer & Publier");
          }
        } catch (err) {
          if (mySession === modalSessionId) {
            toast(err.message || "Erreur lors de l'upload de l'image.", true);
          }
        } finally {
          e.target.value = "";
          if (mySession === modalSessionId && submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = "Enregistrer & Publier";
          }
          if (activeUploadPromise === uploadTask) activeUploadPromise = null;
        }
      })();

      activeUploadPromise = uploadTask;
    });

    // Text Editor Language Switch & Save
    document.getElementById("text-lang-bar").addEventListener("click", (e) => {
      const chip = e.target.closest("[data-edit-lang]");
      if (!chip) return;
      // Save current edits in memory before switching
      collectCurrentTextsIntoState();
      state.editLang = chip.dataset.editLang;
      document.querySelectorAll("#text-lang-bar .chip").forEach((c) => c.classList.toggle("active", c === chip));
      renderTextEditor();
    });

    document.getElementById("save-texts-btn").addEventListener("click", async () => {
      collectCurrentTextsIntoState();
      try {
        await persistStore(`Textes (${state.editLang.toUpperCase()}) publiés sur le Store ✓`, "settings", {
          action: "update_texts",
          target: `Langue ${state.editLang.toUpperCase()}`,
          details: "Mise à jour textes du Store"
        });
      } catch (err) {
        toast(err.message, true);
      }
    });

    // Orders Controls
    const refOrdersBtn = document.getElementById("refresh-orders-btn");
    if (refOrdersBtn) {
      refOrdersBtn.addEventListener("click", async () => {
        try {
          const res = await api("/api/staff/orders");
          state.orders = res.orders || [];
          renderOrders();
          toast("Commandes actualisées ✓");
        } catch (err) {
          toast(err.message, true);
        }
      });
    }

    const ordersListEl = document.getElementById("staff-orders-list");
    if (ordersListEl) {
      ordersListEl.addEventListener("change", async (e) => {
        const sel = e.target.closest("[data-order-status]");
        if (!sel) return;
        const orderId = sel.dataset.orderStatus;
        const docId = sel.dataset.orderDocId || "";
        const status = sel.value;
        try {
          await api("/api/staff/orders", {
            method: "PUT",
            body: JSON.stringify({ orderId, docId, status })
          });
          const target = state.orders.find((o) => (docId ? o._docId === docId : o.orderId === orderId));
          if (target) target.status = status;
          renderOrders();
          toast(`Commande ${orderId} → ${status} ✓`);
        } catch (err) {
          toast(err.message, true);
        }
      });

      ordersListEl.addEventListener("click", async (e) => {
        const copyBtn = e.target.closest("[data-copy-uid]");
        if (copyBtn) {
          const uid = copyBtn.dataset.copyUid;
          if (uid) {
            await copyToClipboard(uid);
            toast(`UID copié : ${uid}`);
          }
          return;
        }
        const delBtn = e.target.closest("[data-del-order]");
        if (delBtn) {
          const orderId = delBtn.dataset.delOrder;
          const docId = delBtn.dataset.orderDocId || "";
          if (!confirm(`Supprimer la commande ${orderId} ?`)) return;
          try {
            await api("/api/staff/orders", {
              method: "DELETE",
              body: JSON.stringify({ orderId, docId })
            });
            state.orders = state.orders.filter((o) => (docId ? o._docId !== docId : o.orderId !== orderId));
            renderOrders();
            toast(`Commande ${orderId} supprimée ✓`);
          } catch (err) {
            toast(err.message, true);
          }
        }
      });
    }

    // Reviews Moderation, Clients & FAQs
    const refReviewsBtn = document.getElementById("refresh-reviews-btn");
    if (refReviewsBtn) {
      refReviewsBtn.addEventListener("click", async () => {
        try {
          const res = await api("/api/staff/reviews");
          state.reviews = res.reviews || [];
          renderReviewsAndFaqs();
          toast("Avis clients actualisés ✓");
        } catch (err) {
          toast(err.message, true);
        }
      });
    }

    const staffReviewsList = document.getElementById("staff-reviews-list");
    if (staffReviewsList) {
      staffReviewsList.addEventListener("click", async (e) => {
        const delBtn = e.target.closest("[data-del-review]");
        if (!delBtn) return;
        const id = delBtn.dataset.delReview;
        if (!confirm("Supprimer cet avis client ?")) return;
        try {
          await api("/api/staff/reviews", {
            method: "DELETE",
            body: JSON.stringify({ id })
          });
          state.reviews = state.reviews.filter((r) => r.id !== id);
          renderReviewsAndFaqs();
          toast("Avis supprimé ✓");
        } catch (err) {
          toast(err.message, true);
        }
      });
    }

    // Clients & FAQs
    const refUsersBtn = document.getElementById("refresh-users-btn");
    if (refUsersBtn) {
      refUsersBtn.addEventListener("click", async () => {
        try {
          const res = await api("/api/staff/users");
          state.users = res.users || [];
          renderReviewsAndFaqs();
          toast("Liste des clients actualisée ✓");
        } catch (err) {
          toast(err.message, true);
        }
      });
    }

    document.getElementById("add-faq-btn").addEventListener("click", () => {
      collectReviewsAndFaqsIntoState();
      if (!Array.isArray(state.data.faqs)) state.data.faqs = [];
      state.data.faqs.push({
        q: "Nouvelle question ?",
        a: "Réponse claire pour vos clients."
      });
      renderReviewsAndFaqs();
    });

    document.getElementById("staff-faqs-list").addEventListener("click", (e) => {
      const del = e.target.closest("[data-del-faq]");
      if (!del) return;
      collectReviewsAndFaqsIntoState();
      if (!Array.isArray(state.data.faqs)) state.data.faqs = [];
      state.data.faqs.splice(Number(del.dataset.delFaq), 1);
      renderReviewsAndFaqs();
    });

    document.getElementById("save-reviews-btn").addEventListener("click", async () => {
      collectReviewsAndFaqsIntoState();
      try {
        await persistStore("FAQ publiée sur le Store ✓", "settings", {
          action: "update_faq",
          target: "FAQ Store",
          details: `${(state.data.faqs || []).length} questions publiées`
        });
      } catch (err) {
        toast(err.message, true);
      }
    });

    // Audit Logs Refresh (Owner Only)
    const refAuditBtn = document.getElementById("refresh-audit-btn");
    if (refAuditBtn) {
      refAuditBtn.addEventListener("click", async () => {
        if (!isOwner()) return;
        try {
          const res = await api("/api/staff/audit");
          state.auditLogs = res.logs || [];
          renderAuditLogs();
          toast("Journal d'audit actualisé ✓");
        } catch (err) {
          toast(err.message, true);
        }
      });
    }

    // Settings Form
    document.getElementById("settings-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const brandName = document.getElementById("cfg-brand").value.trim();
      const waDisp = document.getElementById("cfg-wa-display").value.trim();
      const waRaw = waDisp.replace(/[^0-9]/g, "");
      const currency = document.getElementById("cfg-currency").value.trim() || "DT";
      const deliveryTime = document.getElementById("cfg-delivery").value.trim() || "1 – 5 min";

      if (waRaw.length < 8) return toast("Numéro WhatsApp invalide", true);

      const oldWaDisp = (state.data.config.whatsappDisplay || "").trim();
      state.data.config.brandName = brandName;
      state.data.config.whatsappDisplay = waDisp;
      state.data.config.whatsappNumberRaw = waRaw;
      state.data.config.currency = currency;
      state.data.config.deliveryTime = deliveryTime;

      // Propagate new WhatsApp number across all translations & FAQs automatically
      if (oldWaDisp && oldWaDisp !== waDisp) {
        Object.keys(state.data.translations || {}).forEach((lng) => {
          const dict = state.data.translations[lng];
          if (!dict) return;
          Object.keys(dict).forEach((k) => {
            if (typeof dict[k] === "string" && dict[k].includes(oldWaDisp)) {
              dict[k] = dict[k].split(oldWaDisp).join(waDisp);
            }
          });
        });
        (state.data.faqs || []).forEach((f) => {
          if (f && typeof f.q === "string") f.q = f.q.split(oldWaDisp).join(waDisp);
          if (f && typeof f.a === "string") f.a = f.a.split(oldWaDisp).join(waDisp);
        });
      }

      try {
        await persistStore("Paramètres du Store enregistrés et appliqués partout ✓", "settings", {
          action: "update_config",
          target: brandName,
          details: `WhatsApp: ${waDisp} | Devise: ${currency}`
        });
        renderProducts();
        renderTextEditor();
        renderReviewsAndFaqs();
      } catch (err) {
        toast(err.message, true);
      }
    });

    // Portfolio & Socials Form
    const pfForm = document.getElementById("portfolio-form");
    if (pfForm) {
      pfForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        state.data.config.portfolio = {
          ...(state.data.config.portfolio || {}),
          portfolioUrl: (document.getElementById("pf-cfg-url")?.value || "").trim(),
          creatorName: document.getElementById("pf-cfg-name").value.trim() || "9AHWAJI X",
          instagramUrl: document.getElementById("pf-cfg-ig").value.trim(),
          tiktokUrl: document.getElementById("pf-cfg-tt").value.trim(),
          discordUrl: (document.getElementById("pf-cfg-dc")?.value || "").trim(),
          youtubeUrl: document.getElementById("pf-cfg-yt").value.trim(),
          facebookUrl: document.getElementById("pf-cfg-fb").value.trim()
        };
        try {
          await persistStore("Portfolio & Réseaux Sociaux publiés ✓", "settings", {
            action: "update_socials",
            target: "Portfolio & Réseaux",
            details: "Liens sociaux mis à jour"
          });
          renderSettings();
        } catch (err) {
          toast(err.message, true);
        }
      });
    }

    // Password Change (Owner Only)
    document.getElementById("password-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!isOwner()) return toast("Réservé à 9ahwaji (Owner).", true);
      const currentPassword = document.getElementById("pw-current").value;
      const newPassword = document.getElementById("pw-new").value;
      try {
        const res = await api("/api/auth/password", {
          method: "POST",
          body: JSON.stringify({ currentPassword, newPassword })
        });
        if (res.token) {
          state.token = res.token;
          if (IS_CLOUD_LIVE) {
            sessionStorage.setItem(TOKEN_KEY, res.token);
          } else {
            localStorage.setItem(TOKEN_KEY, res.token);
          }
        }
        document.getElementById("pw-current").value = "";
        document.getElementById("pw-new").value = "";
        toast("Mot de passe Owner mis à jour ✓");
      } catch (err) {
        toast(err.message, true);
      }
    });

    // Optional GitHub Sync PAT (GitHub Pages Online Mode)
    const ghPatForm = document.getElementById("gh-pat-form");
    if (ghPatForm) {
      ghPatForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const inp = document.getElementById("gh-pat-input");
        const tok = (inp?.value || "").trim();
        if (!tok) return toast("Collez votre token GitHub.", true);
        try {
          const { res, json } = await ghFetch(`/repos/${GH_OWNER}/${GH_REPO}`, {}, tok);
          if (res.status === 401) {
            throw new Error("Token GitHub expiré ou invalide (401). Créez un nouveau token.");
          }
          if (!res.ok) {
            throw new Error(`Accès refusé sur ${GH_OWNER}/${GH_REPO} (${res.status}). Sélectionnez le repo 9ahwaji-Shop.`);
          }
          if (json.permissions && json.permissions.push === false) {
            throw new Error("Activez la permission Contents: Read and write sur votre token GitHub.");
          }
          localStorage.setItem(GH_PAT_KEY, tok);
          inp.value = "";
          renderSettings();
          if (state.data) {
            await persistStore("GitHub Sync activé et modifications publiées pour tous ✓");
          } else {
            toast("GitHub Sync activé ✓ Toutes vos modifications seront publiées en direct !");
          }
        } catch (err) {
          toast(err.message, true);
        }
      });
    }
    const ghBannerBtn = document.getElementById("gh-banner-connect-btn");
    if (ghBannerBtn) {
      ghBannerBtn.addEventListener("click", () => {
        switchTab("settings");
        const inp = document.getElementById("gh-pat-input");
        if (inp) {
          inp.scrollIntoView({ behavior: "smooth", block: "center" });
          setTimeout(() => inp.focus(), 250);
        }
      });
    }
    const ghPatClear = document.getElementById("gh-pat-clear-btn");
    if (ghPatClear) {
      ghPatClear.addEventListener("click", () => {
        localStorage.removeItem(GH_PAT_KEY);
        ghStoreSha = "";
        renderSettings();
        toast("GitHub Sync déconnecté");
      });
    }

    // Export JSON Backup
    document.getElementById("export-json-btn").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state.data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `9ahwaji-store-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });

    // Reset Catalog
    document.getElementById("reset-store-btn").addEventListener("click", async () => {
      const msg = IS_CLOUD_LIVE
        ? "Réinitialiser tous les produits et textes aux valeurs d'origine sur le Store Live ?"
        : IS_GH_PAGES
        ? "Recharger la dernière version publiée sur GitHub et effacer les brouillons locaux ?"
        : "Réinitialiser tous les produits et textes aux valeurs d'origine ?";
      if (!confirm(msg)) return;
      try {
        const res = await api("/api/store/reset", { method: "POST" });
        state.data = res.data;
        renderAll();
        toast(IS_CLOUD_LIVE ? "Catalogue réinitialisé et publié en direct ✓" : IS_GH_PAGES ? "Catalogue synchronisé avec GitHub ✓" : "Catalogue réinitialisé ✓");
      } catch (err) {
        toast(err.message, true);
      }
    });

    // Auto-sync Staff App when orders/reviews arrive from Storefront or another tab updates data
    if (syncChannel) {
      syncChannel.addEventListener("message", (e) => {
        if (!state.token || !e.data) return;
        const modalOpen = document.getElementById("prod-modal-backdrop").classList.contains("open");
        if (e.data.type === "orders_updated" || e.data.type === "reviews_updated") {
          Promise.all([
            api("/api/staff/orders").catch(() => ({ orders: state.orders })),
            api("/api/staff/reviews").catch(() => ({ reviews: state.reviews })),
            api("/api/staff/users").catch(() => ({ users: state.users }))
          ]).then(([oRes, rRes, uRes]) => {
            state.orders = oRes.orders || [];
            state.reviews = rRes.reviews || [];
            state.users = uRes.users || [];
            renderOrders();
            renderReviewsAndFaqs();
          });
        } else if ((e.data.type === "store_updated" || e.data.type === "store_reset") && e.data.payload && !modalOpen) {
          state.data = e.data.payload;
          updateSyncTimestamp();
          renderAll();
        }
      });
    }

    window.addEventListener("storage", (e) => {
      if (!state.token) return;
      if (e.key === STATIC_ORDERS_KEY || e.key === STATIC_USERS_KEY || e.key === STATIC_REVIEWS_KEY) {
        Promise.all([
          api("/api/staff/orders").catch(() => ({ orders: state.orders })),
          api("/api/staff/reviews").catch(() => ({ reviews: state.reviews })),
          api("/api/staff/users").catch(() => ({ users: state.users }))
        ]).then(([oRes, rRes, uRes]) => {
          state.orders = oRes.orders || [];
          state.reviews = rRes.reviews || [];
          state.users = uRes.users || [];
          renderOrders();
          renderReviewsAndFaqs();
        });
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeProductModal();
    });
  }

  function collectCurrentTextsIntoState() {
    if (!state.data.translations[state.editLang]) state.data.translations[state.editLang] = {};
    document.querySelectorAll("[data-text-key]").forEach((el) => {
      const key = el.getAttribute("data-text-key");
      state.data.translations[state.editLang][key] = el.value;
    });
  }

  function collectReviewsAndFaqsIntoState() {
    const faqCards = document.querySelectorAll("#staff-faqs-list [data-faq-idx]");
    if (faqCards.length || document.getElementById("staff-faqs-list").children.length === 0) {
      state.data.faqs = Array.from(faqCards).map((card) => ({
        q: card.querySelector('[data-faq-field="q"]').value.trim(),
        a: card.querySelector('[data-faq-field="a"]').value.trim()
      }));
    }
  }

  bindEvents();
  checkAuthAndBoot();
})();
