/**
 * 9ahwaji Store — Lightweight Firebase Auth & Cloud Firestore Live Client
 * Zero external SDK bloat (~6 KB), works synchronously across Storefront, Staff App & Portfolio.
 * Project: kahwaji-store-live (eur3)
 */
(() => {
  const FB_API_KEY = "AIzaSyBvPYNqiO2AXyr543xhpOdMTyzxOej3ivg";
  const FB_PROJECT_ID = "kahwaji-store-live";
  const STAFF_EMAIL = "staff@9ahwajistore.tn";
  const SESSION_KEY = "9ahwaji_fb_staff_session_v1";
  const IMG_CACHE_PREFIX = "9ahwaji_fs_img_";

  const FS_BASE = `https://firestore.googleapis.com/v1/projects/${FB_PROJECT_ID}/databases/(default)/documents`;
  const AUTH_BASE = "https://identitytoolkit.googleapis.com/v1";
  const TOKEN_URL = `https://securetoken.googleapis.com/v1/token?key=${FB_API_KEY}`;

  const memImgCache = new Map();
  const pendingImgLoads = new Map();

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

  // ---- Staff Auth Session Management ----
  function readSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function writeSession(sess) {
    if (!sess) {
      localStorage.removeItem(SESSION_KEY);
      return;
    }
    localStorage.setItem(SESSION_KEY, JSON.stringify(sess));
  }

  async function signInStaff(password) {
    const res = await fetch(`${AUTH_BASE}/accounts:signInWithPassword?key=${FB_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: STAFF_EMAIL,
        password: String(password || "").trim(),
        returnSecureToken: true
      })
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const code = (json.error && json.error.message) || "";
      if (/INVALID_PASSWORD|INVALID_LOGIN_CREDENTIALS|EMAIL_NOT_FOUND/i.test(code)) {
        throw new Error("Mot de passe incorrect");
      }
      if (/TOO_MANY_ATTEMPTS/i.test(code)) {
        throw new Error("Trop de tentatives. Réessayez dans quelques minutes.");
      }
      throw new Error(code || "Erreur de connexion Cloud");
    }
    const expiresIn = Number(json.expiresIn || 3600) * 1000;
    const sess = {
      idToken: json.idToken,
      refreshToken: json.refreshToken,
      uid: json.localId,
      email: json.email,
      expiresAt: Date.now() + expiresIn
    };
    writeSession(sess);
    return sess;
  }

  async function getFreshIdToken() {
    const sess = readSession();
    if (!sess || !sess.refreshToken) return "";
    if (sess.idToken && sess.expiresAt && Date.now() < sess.expiresAt - 90000) {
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
      email: sess.email || STAFF_EMAIL,
      expiresAt: Date.now() + Number(json.expires_in || 3600) * 1000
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
    const nextPw = String(newPassword || "").trim();
    if (nextPw.length < 6) {
      throw new Error("Le nouveau mot de passe doit contenir au moins 6 caractères");
    }
    const sess = await signInStaff(currentPassword);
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
      email: json.email || STAFF_EMAIL,
      expiresAt: Date.now() + Number(json.expiresIn || 3600) * 1000
    };
    writeSession(nextSess);
    return nextSess;
  }

  // ---- Firestore REST Helpers ----
  async function fsRequest(docPath, options = {}, requireStaffAuth = false) {
    const headers = { ...(options.headers || {}) };
    if (requireStaffAuth) {
      const idToken = await getFreshIdToken();
      if (!idToken) throw new Error("Session Staff expirée. Veuillez vous reconnecter.");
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
      const msg = (json.error && json.error.message) || `Erreur Cloud (${res.status})`;
      throw new Error(msg);
    }
    return json;
  }

  // ---- Catalog CRUD ----
  async function getCatalog() {
    const doc = await fsRequest("/catalog/main");
    if (!doc || !doc.fields || !doc.fields.payload || !doc.fields.payload.stringValue) return null;
    const parsed = JSON.parse(doc.fields.payload.stringValue);
    if (doc.fields.updatedAt && doc.fields.updatedAt.stringValue) {
      parsed.updatedAt = doc.fields.updatedAt.stringValue;
    }
    return parsed;
  }

  async function saveCatalog(storeObj) {
    const updatedAt = new Date().toISOString();
    const copy = { ...storeObj, updatedAt };
    const payload = JSON.stringify(copy);
    if (payload.length > 445000) {
      throw new Error("Catalogue trop volumineux — utilisez l'upload d'image intégré.");
    }
    await fsRequest(
      "/catalog/main",
      {
        method: "PATCH",
        body: JSON.stringify(toFsDoc({ payload, updatedAt }))
      },
      true
    );
    return copy;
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
    await fsRequest(`/reviews/${encodeURIComponent(reviewId)}`, { method: "DELETE" }, true);
  }

  // ---- Orders CRUD ----
  async function createOrder(order) {
    const docId = `ord_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const clean = {
      orderId: String(order.orderId || `#9HW-${Math.floor(1000 + Math.random() * 9000)}`).slice(0, 40),
      items: (Array.isArray(order.items) && order.items.length ? order.items : ["Store Order"])
        .slice(0, 30)
        .map((s) => String(s).slice(0, 140)),
      total: Math.max(0, Math.min(100000, Number(order.total) || 0)),
      uid: String(order.uid || "N/A").trim().slice(0, 30) || "N/A",
      ign: String(order.ign || "").trim().slice(0, 60),
      era: (String(order.era || "FF 2026").trim().slice(0, 30).length >= 2 ? String(order.era || "FF 2026").trim().slice(0, 30) : "FF 2026"),
      payment: (String(order.payment || "WhatsApp").trim().slice(0, 60).length >= 2 ? String(order.payment || "WhatsApp").trim().slice(0, 60) : "WhatsApp"),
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
  }

  async function deleteOrder(docId) {
    await fsRequest(`/orders/${encodeURIComponent(docId)}`, { method: "DELETE" }, true);
  }

  // Expose Clean Global API
  window.FirebaseLive = {
    projectId: FB_PROJECT_ID,
    signInStaff,
    checkStaffAuth,
    signOutStaff,
    changeStaffPassword,
    getCatalog,
    saveCatalog,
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
