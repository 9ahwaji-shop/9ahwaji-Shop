/**
 * 9ahwaji Store — Hardened Firebase Auth & Cloud Firestore Live Client (2-Tier RBAC + Audit Log)
 * Zero external SDK bloat, strict server-side Owner vs Admin split (catalog/settings vs catalog/products).
 * Project: kahwaji-store-live (eur3)
 */
(() => {
  const FB_API_KEY = "AIzaSyBvPYNqiO2AXyr543xhpOdMTyzxOej3ivg";
  const FB_PROJECT_ID = "kahwaji-store-live";
  const ROLE_EMAILS = {
    admin: "staff@9ahwajistore.tn",
    owner: "owner@9ahwajistore.tn"
  };
  const SESSION_KEY = "9ahwaji_fb_session_v2";
  const LEGACY_SESSION_KEY = "9ahwaji_fb_staff_session_v1";
  const IMG_CACHE_PREFIX = "9ahwaji_fs_img_";
  const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // Auto-lock after 30 min inactivity

  const FS_BASE = `https://firestore.googleapis.com/v1/projects/${FB_PROJECT_ID}/databases/(default)/documents`;
  const AUTH_BASE = "https://identitytoolkit.googleapis.com/v1";
  const TOKEN_URL = `https://securetoken.googleapis.com/v1/token?key=${FB_API_KEY}`;

  const memImgCache = new Map();
  const pendingImgLoads = new Map();

  // Scrub any legacy persistent localStorage token from v18
  try {
    localStorage.removeItem(LEGACY_SESSION_KEY);
  } catch {
    // Ignore
  }

  // ---- Firestore Value Converters ----
  function toFsVal(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === "boolean") return { booleanValue: v };
    if (typeof v === "number") {
      return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    }
    if (typeof v === "string") return { stringValue: v };
    if (Array.isArray(v)) {
      return { arrayValue: { values: v.map(toFsVal) } };
    }
    if (typeof v === "object") {
      const fields = {};
      Object.keys(v).forEach((k) => {
        if (v[k] !== undefined) fields[k] = toFsVal(v[k]);
      });
      return { mapValue: { fields } };
    }
    return { stringValue: String(v) };
  }

  function fromFsVal(fv) {
    if (!fv || typeof fv !== "object") return undefined;
    if ("stringValue" in fv) return fv.stringValue;
    if ("booleanValue" in fv) return fv.booleanValue;
    if ("integerValue" in fv) return Number(fv.integerValue);
    if ("doubleValue" in fv) return Number(fv.doubleValue);
    if ("nullValue" in fv) return null;
    if ("arrayValue" in fv) {
      return Array.isArray(fv.arrayValue.values) ? fv.arrayValue.values.map(fromFsVal) : [];
    }
    if ("mapValue" in fv) {
      return fromFsFields(fv.mapValue.fields || {});
    }
    return undefined;
  }

  function fromFsFields(fields) {
    const out = {};
    Object.keys(fields || {}).forEach((k) => {
      out[k] = fromFsVal(fields[k]);
    });
    return out;
  }

  function toFsDoc(obj) {
    const fields = {};
    Object.keys(obj || {}).forEach((k) => {
      if (obj[k] !== undefined) fields[k] = toFsVal(obj[k]);
    });
    return { fields };
  }

  // ---- Ephemeral Session Management (sessionStorage + 30-min Idle Lock) ----
  function readSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const sess = JSON.parse(raw);
      if (!sess || !sess.refreshToken || (sess.role !== "owner" && sess.role !== "admin")) {
        sessionStorage.removeItem(SESSION_KEY);
        return null;
      }
      if (sess.lastActiveAt && Date.now() - sess.lastActiveAt > IDLE_TIMEOUT_MS) {
        sessionStorage.removeItem(SESSION_KEY);
        return null;
      }
      return sess;
    } catch {
      return null;
    }
  }

  function writeSession(sess) {
    try {
      localStorage.removeItem(LEGACY_SESSION_KEY);
      if (!sess) {
        sessionStorage.removeItem(SESSION_KEY);
        return;
      }
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(sess));
    } catch {
      // Ignore storage error
    }
  }

  function touchSession() {
    const sess = readSession();
    if (!sess) return;
    sess.lastActiveAt = Date.now();
    writeSession(sess);
  }

  function getStaffRole() {
    const sess = readSession();
    return sess ? sess.role : "";
  }

  function isOwnerSession() {
    return getStaffRole() === "owner";
  }

  async function signInStaff(password, role = "admin") {
    const targetRole = role === "owner" ? "owner" : "admin";
    const email = ROLE_EMAILS[targetRole];
    const cleanPw = String(password || "").trim();
    if (!cleanPw) throw new Error("Mot de passe requis.");

    const res = await fetch(`${AUTH_BASE}/accounts:signInWithPassword?key=${FB_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password: cleanPw,
        returnSecureToken: true
      })
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const code = (json.error && json.error.message) || "";
      if (/INVALID_PASSWORD|INVALID_LOGIN_CREDENTIALS|EMAIL_NOT_FOUND/i.test(code)) {
        throw new Error("Mot de passe incorrect pour ce rôle.");
      }
      if (/TOO_MANY_ATTEMPTS/i.test(code)) {
        throw new Error("Compte temporairement verrouillé (trop de tentatives). Réessayez plus tard.");
      }
      throw new Error(code || "Erreur de connexion Cloud");
    }
    const expiresIn = Number(json.expiresIn || 3600) * 1000;
    const sess = {
      idToken: json.idToken,
      refreshToken: json.refreshToken,
      uid: json.localId,
      email: json.email,
      role: targetRole,
      expiresAt: Date.now() + expiresIn,
      lastActiveAt: Date.now()
    };
    writeSession(sess);
    logAudit("login", targetRole === "owner" ? "9ahwaji Owner" : "Admin Staff", "Connexion sécurisée").catch(() => {});
    return sess;
  }

  async function getFreshIdToken() {
    const sess = readSession();
    if (!sess || !sess.refreshToken) return "";
    if (sess.idToken && sess.expiresAt && Date.now() < sess.expiresAt - 90000) {
      sess.lastActiveAt = Date.now();
      writeSession(sess);
      return sess.idToken;
    }
    const res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(sess.refreshToken)}`
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.id_token) {
      writeSession(null);
      return "";
    }
    const next = {
      idToken: json.id_token,
      refreshToken: json.refresh_token || sess.refreshToken,
      uid: json.user_id || sess.uid,
      email: sess.email,
      role: sess.role,
      expiresAt: Date.now() + Number(json.expires_in || 3600) * 1000,
      lastActiveAt: Date.now()
    };
    writeSession(next);
    return next.idToken;
  }

  async function checkStaffAuth() {
    const tok = await getFreshIdToken();
    return Boolean(tok);
  }

  function signOutStaff() {
    writeSession(null);
  }

  async function changeStaffPassword(currentPassword, newPassword) {
    if (!isOwnerSession()) {
      throw new Error("Accès refusé : seul le propriétaire (9ahwaji) peut modifier le mot de passe.");
    }
    const nextPw = String(newPassword || "").trim();
    if (nextPw.length < 10) {
      throw new Error("Le mot de passe Owner doit contenir au moins 10 caractères.");
    }
    if (!/[A-Z]/.test(nextPw) || !/[a-z]/.test(nextPw) || !/[0-9]/.test(nextPw) || !/[^A-Za-z0-9]/.test(nextPw)) {
      throw new Error("Incluez majuscule, minuscule, chiffre et symbole (!@#$...).");
    }
    const sess = await signInStaff(currentPassword, "owner");
    const res = await fetch(`${AUTH_BASE}/accounts:update?key=${FB_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idToken: sess.idToken,
        password: nextPw,
        returnSecureToken: true
      })
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((json.error && json.error.message) || "Impossible de changer le mot de passe");
    }
    const nextSess = {
      idToken: json.idToken,
      refreshToken: json.refreshToken || sess.refreshToken,
      uid: json.localId || sess.uid,
      email: json.email || ROLE_EMAILS.owner,
      role: "owner",
      expiresAt: Date.now() + Number(json.expiresIn || 3600) * 1000,
      lastActiveAt: Date.now()
    };
    writeSession(nextSess);
    logAudit("password_change", "9ahwaji Owner", "Mot de passe Owner mis à jour").catch(() => {});
    return nextSess;
  }

  // ---- Firestore REST Helpers ----
  async function fsRequest(docPath, options = {}, requireStaffAuth = false) {
    const headers = { ...(options.headers || {}) };
    if (requireStaffAuth) {
      const idToken = await getFreshIdToken();
      if (!idToken) throw new Error("Session expirée ou verrouillée. Veuillez vous reconnecter.");
      headers["Authorization"] = `Bearer ${idToken}`;
    }
    if (options.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    const url = `${FS_BASE}${docPath}`;
    const res = await fetch(url, { ...options, headers, cache: "no-store" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 404 && (!options.method || options.method === "GET")) {
        return null;
      }
      if (res.status === 403) {
        throw new Error("Accès refusé par les règles de sécurité (Permission réservée à 9ahwaji Owner).");
      }
      const msg = (json.error && json.error.message) || `Erreur Cloud (${res.status})`;
      throw new Error(msg);
    }
    return json;
  }

  // ---- Immutable Security Audit Trail ----
  async function logAudit(action, target = "", details = "") {
    const role = getStaffRole();
    if (!role) return;
    const logId = `log_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const entry = {
      actorRole: role,
      action: String(action || "update").trim().slice(0, 40) || "update",
      target: String(target || "").trim().slice(0, 120),
      details: String(details || "").trim().slice(0, 300),
      createdAt: new Date().toISOString()
    };
    await fsRequest(
      `/audit_logs/${encodeURIComponent(logId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(toFsDoc(entry))
      },
      true
    );
    return entry;
  }

  async function listAuditLogs() {
    if (!isOwnerSession()) return [];
    const res = await fsRequest("/audit_logs?pageSize=60", {}, true);
    if (!res || !Array.isArray(res.documents)) return [];
    return res.documents
      .map((doc) => ({ id: doc.name.split("/").pop(), ...fromFsFields(doc.fields) }))
      .sort((a, b) => (Date.parse(b.createdAt || 0) || 0) - (Date.parse(a.createdAt || 0) || 0));
  }

  // ---- Split Least-Privilege Catalog CRUD (catalog/products + catalog/settings) ----
  function parseDocPayload(doc) {
    if (!doc || !doc.fields || !doc.fields.payload || !doc.fields.payload.stringValue) return null;
    try {
      const parsed = JSON.parse(doc.fields.payload.stringValue);
      if (doc.fields.updatedAt && doc.fields.updatedAt.stringValue) {
        parsed.updatedAt = doc.fields.updatedAt.stringValue;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  function pickMaxIso(a, b) {
    const ta = a ? Date.parse(a) || 0 : 0;
    const tb = b ? Date.parse(b) || 0 : 0;
    return tb > ta ? b : a;
  }

  async function getCatalog() {
    const [prodDoc, setDoc] = await Promise.all([
      fsRequest("/catalog/products").catch(() => null),
      fsRequest("/catalog/settings").catch(() => null)
    ]);
    const prod = parseDocPayload(prodDoc);
    const sett = parseDocPayload(setDoc);

    if (prod && sett) {
      return {
        config: sett.config || {},
        translations: sett.translations || {},
        faqs: Array.isArray(sett.faqs) ? sett.faqs : [],
        diamonds: Array.isArray(prod.diamonds) ? prod.diamonds : [],
        codes: Array.isArray(prod.codes) ? prod.codes : [],
        skins: Array.isArray(prod.skins) ? prod.skins : [],
        featuredSlides: Array.isArray(prod.featuredSlides) ? prod.featuredSlides : [],
        updatedAt: pickMaxIso(sett.updatedAt, prod.updatedAt) || new Date().toISOString()
      };
    }

    // Graceful fallback to legacy catalog/main if split docs are not yet present
    const legacyDoc = await fsRequest("/catalog/main").catch(() => null);
    const legacy = parseDocPayload(legacyDoc);
    if (!legacy && !prod && !sett) return null;

    return {
      ...(legacy || {}),
      ...(sett ? { config: sett.config, translations: sett.translations, faqs: sett.faqs } : {}),
      ...(prod
        ? {
            diamonds: prod.diamonds,
            codes: prod.codes,
            skins: prod.skins,
            featuredSlides: prod.featuredSlides
          }
        : {}),
      updatedAt:
        pickMaxIso(pickMaxIso(sett && sett.updatedAt, prod && prod.updatedAt), legacy && legacy.updatedAt) ||
        new Date().toISOString()
    };
  }

  async function saveProducts(storeObj, auditMeta = null) {
    const role = getStaffRole();
    if (!role) throw new Error("Session expirée. Veuillez vous reconnecter.");
    const updatedAt = new Date().toISOString();
    const slice = {
      diamonds: Array.isArray(storeObj.diamonds) ? storeObj.diamonds : [],
      codes: Array.isArray(storeObj.codes) ? storeObj.codes : [],
      skins: Array.isArray(storeObj.skins) ? storeObj.skins : [],
      featuredSlides: Array.isArray(storeObj.featuredSlides) ? storeObj.featuredSlides : [],
      updatedAt
    };
    const payload = JSON.stringify(slice);
    if (payload.length > 445000) {
      throw new Error("Catalogue produits trop volumineux — utilisez l'upload d'image intégré.");
    }
    await fsRequest(
      "/catalog/products",
      {
        method: "PATCH",
        body: JSON.stringify(toFsDoc({ payload, updatedAt, updatedBy: role }))
      },
      true
    );
    logAudit(
      (auditMeta && auditMeta.action) || "update_products",
      (auditMeta && auditMeta.target) || "Catalogue Produits",
      (auditMeta && auditMeta.details) || "Mise à jour produits / prix / photos"
    ).catch(() => {});
    return { ...storeObj, updatedAt };
  }

  async function saveSettings(storeObj, auditMeta = null) {
    if (!isOwnerSession()) {
      throw new Error("Accès refusé : seul 9ahwaji (Owner) peut modifier les paramètres, textes ou FAQ.");
    }
    const updatedAt = new Date().toISOString();
    const slice = {
      config: storeObj.config || {},
      translations: storeObj.translations || {},
      faqs: Array.isArray(storeObj.faqs) ? storeObj.faqs : [],
      updatedAt
    };
    const payload = JSON.stringify(slice);
    if (payload.length > 195000) {
      throw new Error("Paramètres trop volumineux.");
    }
    await fsRequest(
      "/catalog/settings",
      {
        method: "PATCH",
        body: JSON.stringify(toFsDoc({ payload, updatedAt }))
      },
      true
    );
    logAudit(
      (auditMeta && auditMeta.action) || "update_settings",
      (auditMeta && auditMeta.target) || "Paramètres / Textes",
      (auditMeta && auditMeta.details) || "Mise à jour configuration du Store"
    ).catch(() => {});
    return { ...storeObj, updatedAt };
  }

  async function saveCatalog(storeObj, scope = "products", auditMeta = null) {
    if (scope === "full") {
      if (!isOwnerSession()) {
        throw new Error("Accès refusé : opération réservée à 9ahwaji (Owner).");
      }
      await Promise.all([saveSettings(storeObj, auditMeta), saveProducts(storeObj, auditMeta)]);
      return { ...storeObj, updatedAt: new Date().toISOString() };
    }
    if (scope === "settings") {
      return saveSettings(storeObj, auditMeta);
    }
    return saveProducts(storeObj, auditMeta);
  }

  // ---- Cloud Images (fs://images/{imageId}) ----
  function isFsImageRef(src) {
    return typeof src === "string" && src.startsWith("fs://images/");
  }

  function extractImageId(ref) {
    return String(ref || "").replace(/^fs:\/\/images\//, "").replace(/[^a-zA-Z0-9_-]/g, "");
  }

  function getCachedImage(ref) {
    if (!isFsImageRef(ref)) return "";
    if (memImgCache.has(ref)) return memImgCache.get(ref);
    try {
      const s = sessionStorage.getItem(IMG_CACHE_PREFIX + extractImageId(ref));
      if (s) {
        memImgCache.set(ref, s);
        return s;
      }
    } catch {
      // Ignore sessionStorage quota
    }
    return "";
  }

  function cacheImage(ref, dataUrl) {
    if (!ref || !dataUrl) return;
    memImgCache.set(ref, dataUrl);
    try {
      sessionStorage.setItem(IMG_CACHE_PREFIX + extractImageId(ref), dataUrl);
    } catch {
      // Ignore sessionStorage quota
    }
  }

  async function uploadImage(filename, dataUrl) {
    const cleanName = String(filename || "product.jpg").slice(0, 120);
    if (!/^data:image\/(jpeg|jpg|png|webp|gif);base64,.+$/i.test(dataUrl) || dataUrl.length > 345000) {
      throw new Error("Image trop grande ou format non supporté.");
    }
    const imageId = `img_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const createdAt = new Date().toISOString();
    await fsRequest(
      `/images/${imageId}`,
      {
        method: "PATCH",
        body: JSON.stringify(toFsDoc({ dataUrl, filename: cleanName, createdAt }))
      },
      true
    );
    const ref = `fs://images/${imageId}`;
    cacheImage(ref, dataUrl);
    logAudit("upload_image", cleanName, `Image uploadée (${imageId})`).catch(() => {});
    return { ok: true, url: ref, previewUrl: dataUrl, imageId };
  }

  async function fetchImageDataUrl(ref) {
    if (!isFsImageRef(ref)) return ref;
    const cached = getCachedImage(ref);
    if (cached) return cached;
    if (pendingImgLoads.has(ref)) return pendingImgLoads.get(ref);

    const imageId = extractImageId(ref);
    const p = fsRequest(`/images/${imageId}`)
      .then((doc) => {
        const dataUrl = doc && doc.fields && doc.fields.dataUrl ? doc.fields.dataUrl.stringValue : "";
        if (dataUrl) cacheImage(ref, dataUrl);
        return dataUrl;
      })
      .catch(() => "")
      .finally(() => pendingImgLoads.delete(ref));

    pendingImgLoads.set(ref, p);
    return p;
  }

  async function listCloudImages() {
    try {
      const res = await fsRequest("/images?pageSize=60");
      if (!res || !Array.isArray(res.documents)) return [];
      return res.documents
        .map((doc) => {
          const id = doc.name.split("/").pop();
          const data = fromFsFields(doc.fields);
          const ref = `fs://images/${id}`;
          if (data.dataUrl) cacheImage(ref, data.dataUrl);
          return { ref, filename: data.filename || id, createdAt: data.createdAt || "" };
        })
        .sort((a, b) => (Date.parse(b.createdAt || 0) || 0) - (Date.parse(a.createdAt || 0) || 0));
    } catch {
      return [];
    }
  }

  function hydrateImages(root = document) {
    const imgs = (root || document).querySelectorAll("img[data-fs-img]");
    imgs.forEach((img) => {
      const ref = img.getAttribute("data-fs-img");
      if (!isFsImageRef(ref)) return;
      const cached = getCachedImage(ref);
      if (cached) {
        if (img.src !== cached) img.src = cached;
        img.removeAttribute("data-fs-img");
        return;
      }
      fetchImageDataUrl(ref).then((dataUrl) => {
        if (dataUrl && img.getAttribute("data-fs-img") === ref) {
          img.src = dataUrl;
          img.removeAttribute("data-fs-img");
        }
      });
    });
  }

  // ---- Reviews CRUD ----
  async function listReviews() {
    const res = await fsRequest("/reviews?pageSize=100");
    if (!res || !Array.isArray(res.documents)) return [];
    return res.documents
      .map((doc) => fromFsFields(doc.fields))
      .filter((r) => r && r.id)
      .sort((a, b) => (Date.parse(b.createdAt || 0) || 0) - (Date.parse(a.createdAt || 0) || 0));
  }

  async function createReview(entry) {
    const clean = {
      id: String(entry.id || `rev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`).slice(0, 64),
      name: String(entry.name || "").trim().slice(0, 40),
      item: String(entry.item || "").trim().slice(0, 80),
      rating: Math.max(1, Math.min(5, Math.round(Number(entry.rating) || 5))),
      comment: String(entry.comment || "").trim().slice(0, 360),
      verified: false,
      createdAt: entry.createdAt || new Date().toISOString()
    };
    await fsRequest(`/reviews/${encodeURIComponent(clean.id)}`, {
      method: "PATCH",
      body: JSON.stringify(toFsDoc(clean))
    });
    return clean;
  }

  async function deleteReview(reviewId) {
    if (!isOwnerSession()) {
      throw new Error("Accès refusé : seul 9ahwaji (Owner) peut supprimer un avis.");
    }
    await fsRequest(`/reviews/${encodeURIComponent(reviewId)}`, { method: "DELETE" }, true);
    logAudit("delete_review", reviewId, "Avis client supprimé").catch(() => {});
  }

  // ---- Orders CRUD ----
  async function createOrder(order) {
    const docId = `ord_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const eraRaw = String(order.era || "FF 2026").trim().slice(0, 30);
    const payRaw = String(order.payment || "WhatsApp").trim().slice(0, 60);
    const clean = {
      orderId: String(order.orderId || `#9HW-${Math.floor(1000 + Math.random() * 9000)}`).slice(0, 40),
      items: (Array.isArray(order.items) && order.items.length ? order.items : ["Store Order"])
        .slice(0, 30)
        .map((s) => String(s).slice(0, 140)),
      total: Math.max(0, Math.min(100000, Number(order.total) || 0)),
      uid: String(order.uid || "N/A").trim().slice(0, 30) || "N/A",
      ign: String(order.ign || "").trim().slice(0, 60),
      era: eraRaw.length >= 2 ? eraRaw : "FF 2026",
      payment: payRaw.length >= 2 ? payRaw : "WhatsApp",
      note: String(order.note || "").trim().slice(0, 300),
      customerName: String(order.customerName || order.ign || "Client Invité").trim().slice(0, 60) || "Client Invité",
      customerContact: String(order.customerContact || "").trim().slice(0, 80),
      status: "En attente",
      createdAt: order.createdAt || new Date().toISOString()
    };
    await fsRequest(`/orders/${encodeURIComponent(docId)}`, {
      method: "PATCH",
      body: JSON.stringify(toFsDoc(clean))
    });
    return { ...clean, _docId: docId };
  }

  async function listOrders() {
    const res = await fsRequest("/orders?pageSize=100", {}, true);
    if (!res || !Array.isArray(res.documents)) return [];
    return res.documents
      .map((doc) => ({ ...fromFsFields(doc.fields), _docId: doc.name.split("/").pop() }))
      .sort((a, b) => (Date.parse(b.createdAt || 0) || 0) - (Date.parse(a.createdAt || 0) || 0));
  }

  async function updateOrderStatus(docId, status) {
    const allowed = ["En attente", "Livrée", "Annulée"];
    const nextStatus = allowed.includes(status) ? status : "En attente";
    const updatedAt = new Date().toISOString();
    await fsRequest(
      `/orders/${encodeURIComponent(docId)}?updateMask.fieldPaths=status&updateMask.fieldPaths=updatedAt`,
      {
        method: "PATCH",
        body: JSON.stringify(toFsDoc({ status: nextStatus, updatedAt }))
      },
      true
    );
    logAudit("order_status", docId, `Statut → ${nextStatus}`).catch(() => {});
  }

  async function deleteOrder(docId) {
    if (!isOwnerSession()) {
      throw new Error("Accès refusé : seul 9ahwaji (Owner) peut supprimer une commande.");
    }
    await fsRequest(`/orders/${encodeURIComponent(docId)}`, { method: "DELETE" }, true);
    logAudit("delete_order", docId, "Commande supprimée").catch(() => {});
  }

  // Expose Clean Global API
  window.FirebaseLive = {
    projectId: FB_PROJECT_ID,
    idleTimeoutMs: IDLE_TIMEOUT_MS,
    signInStaff,
    checkStaffAuth,
    getStaffRole,
    isOwnerSession,
    touchSession,
    signOutStaff,
    changeStaffPassword,
    getCatalog,
    saveCatalog,
    saveProducts,
    saveSettings,
    logAudit,
    listAuditLogs,
    isFsImageRef,
    getCachedImage,
    cacheImage,
    uploadImage,
    fetchImageDataUrl,
    listCloudImages,
    hydrateImages,
    listReviews,
    createReview,
    deleteReview,
    createOrder,
    listOrders,
    updateOrderStatus,
    deleteOrder
  };
})();
