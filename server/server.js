/**
 * 9ahwaji Store — Storefront, Portfolio, Customer Auth & Staff App Backend Server
 * Pure Node.js — zero external dependencies.
 */

const http = require("http");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");
const ASSETS_DIR = path.join(ROOT, "assets");
const DATA_JS_PATH = path.join(DATA_DIR, "data.js");
const STORE_DATA_PATH = path.join(DATA_DIR, "store-data.json");
const STAFF_CONFIG_PATH = path.join(DATA_DIR, "staff-config.json");
const USERS_DATA_PATH = path.join(DATA_DIR, "users.json");
const ORDERS_DATA_PATH = path.join(DATA_DIR, "orders.json");
const REVIEWS_DATA_PATH = path.join(DATA_DIR, "reviews.json");

const DEFAULT_STAFF_PASSWORD = process.env.STAFF_PASSWORD || "9ahwaji2026";
const MAX_BODY_BYTES = 12 * 1024 * 1024;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, ""));
}

function atomicWriteJson(filePath, obj) {
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(3).toString("hex")}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(obj, null, 2), "utf8");
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup failure
    }
    throw err;
  }
}

function hashPassword(plain, salt) {
  return crypto.scryptSync(String(plain), salt, 32).toString("hex");
}

function verifyHash(plain, salt, expectedHex) {
  const candidate = hashPassword(plain, salt);
  const a = Buffer.from(candidate, "hex");
  const b = Buffer.from(expectedHex, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// =========================================================================
// Store Catalog Data (data.js defaults -> store-data.json persistence)
// =========================================================================
function loadDefaultStoreData() {
  const code = fs.readFileSync(DATA_JS_PATH, "utf8");
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(
    `${code}\n;globalThis.__EXPORT = { config: STORE_CONFIG, translations: TRANSLATIONS, featuredSlides: FEATURED_SLIDES, diamonds: DIAMOND_PACKS, codes: REDEEM_CODES, skins: SKINS_AND_MORE, faqs: FAQS };`,
    sandbox
  );
  return {
    ...sandbox.__EXPORT,
    updatedAt: new Date().toISOString()
  };
}

function normalizeImagePath(img) {
  if (!img || typeof img !== "string") return img;
  if (img === "logo.jpg" || img === "/logo.jpg") return "/assets/logo.jpg";
  if (img.startsWith("assets/")) return `/${img}`;
  return img;
}

function getStoreData() {
  if (!fs.existsSync(STORE_DATA_PATH)) {
    const defaults = loadDefaultStoreData();
    atomicWriteJson(STORE_DATA_PATH, defaults);
    return defaults;
  }
  try {
    const data = readJsonFile(STORE_DATA_PATH);
    let dirty = false;
    if ("reviews" in data) {
      delete data.reviews;
      dirty = true;
    }
    if (!data.config) data.config = {};
    if (!data.config.portfolio) {
      data.config.portfolio = loadDefaultStoreData().config.portfolio;
      dirty = true;
    } else if (!data.config.portfolio.discordUrl) {
      data.config.portfolio.discordUrl = "https://discord.gg/ZfwSKbhXDu";
      dirty = true;
    }
    ["featuredSlides", "diamonds", "codes", "skins"].forEach((bucket) => {
      if (Array.isArray(data[bucket])) {
        data[bucket].forEach((item) => {
          if (item && item.image) {
            const norm = normalizeImagePath(item.image);
            if (norm !== item.image) {
              item.image = norm;
              dirty = true;
            }
          }
        });
      }
    });
    if (data.translations) {
      const defaults = loadDefaultStoreData().translations;
      Object.keys(defaults).forEach((lng) => {
        if (!data.translations[lng]) {
          data.translations[lng] = defaults[lng];
          dirty = true;
          return;
        }
        // Migrate old fake stat (+14,500) cleanly & add missing auth/nav keys
        if (/14[\s,]?500/.test(String(data.translations[lng].stat_orders || ""))) {
          data.translations[lng].stat_orders = defaults[lng].stat_orders;
          data.translations[lng].stat_orders_label = defaults[lng].stat_orders_label;
          dirty = true;
        }
        Object.keys(defaults[lng]).forEach((k) => {
          if (data.translations[lng][k] === undefined) {
            data.translations[lng][k] = defaults[lng][k];
            dirty = true;
          }
        });
      });
    }
    if (dirty) atomicWriteJson(STORE_DATA_PATH, data);
    return data;
  } catch (err) {
    console.error("Failed reading store-data.json, regenerating defaults:", err.message);
    const defaults = loadDefaultStoreData();
    atomicWriteJson(STORE_DATA_PATH, defaults);
    return defaults;
  }
}

function writeDataJsMirror(store) {
  const code = [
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
  const tmpPath = `${DATA_JS_PATH}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, code, "utf8");
    fs.renameSync(tmpPath, DATA_JS_PATH);
  } catch {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup failure
    }
  }
}

function saveStoreData(payload) {
  const current = getStoreData();
  const next = {
    config: payload.config || current.config,
    translations: payload.translations || current.translations,
    featuredSlides: Array.isArray(payload.featuredSlides) ? payload.featuredSlides : current.featuredSlides,
    diamonds: Array.isArray(payload.diamonds) ? payload.diamonds : current.diamonds,
    codes: Array.isArray(payload.codes) ? payload.codes : current.codes,
    skins: Array.isArray(payload.skins) ? payload.skins : current.skins,
    faqs: Array.isArray(payload.faqs) ? payload.faqs : current.faqs,
    updatedAt: new Date().toISOString()
  };
  atomicWriteJson(STORE_DATA_PATH, next);
  writeDataJsMirror(next);
  return next;
}

// =========================================================================
// Staff Authentication
// =========================================================================
function getStaffConfig() {
  if (!fs.existsSync(STAFF_CONFIG_PATH)) {
    const salt = crypto.randomBytes(16).toString("hex");
    const cfg = {
      salt,
      passwordHash: hashPassword(DEFAULT_STAFF_PASSWORD, salt),
      tokens: []
    };
    atomicWriteJson(STAFF_CONFIG_PATH, cfg);
    return cfg;
  }
  try {
    const cfg = readJsonFile(STAFF_CONFIG_PATH);
    if (!Array.isArray(cfg.tokens)) cfg.tokens = [];
    return cfg;
  } catch {
    const salt = crypto.randomBytes(16).toString("hex");
    const cfg = {
      salt,
      passwordHash: hashPassword(DEFAULT_STAFF_PASSWORD, salt),
      tokens: []
    };
    atomicWriteJson(STAFF_CONFIG_PATH, cfg);
    return cfg;
  }
}

function issueStaffToken() {
  const cfg = getStaffConfig();
  const token = crypto.randomBytes(32).toString("hex");
  cfg.tokens = [...cfg.tokens.slice(-15), { token, createdAt: Date.now() }];
  atomicWriteJson(STAFF_CONFIG_PATH, cfg);
  return token;
}

function extractBearer(req) {
  const header = req.headers["authorization"] || "";
  if (!header.startsWith("Bearer ")) return "";
  return header.slice(7).trim();
}

function isStaffAuthorized(req) {
  const token = extractBearer(req);
  if (!token) return false;
  const cfg = getStaffConfig();
  const maxAgeMs = 30 * 24 * 60 * 60 * 1000;
  const now = Date.now();
  return cfg.tokens.some((entry) => entry.token === token && now - entry.createdAt < maxAgeMs);
}

// =========================================================================
// Customer Accounts (users.json)
// =========================================================================
function getUsersDb() {
  if (!fs.existsSync(USERS_DATA_PATH)) {
    const init = { users: [] };
    atomicWriteJson(USERS_DATA_PATH, init);
    return init;
  }
  try {
    const db = readJsonFile(USERS_DATA_PATH);
    if (!Array.isArray(db.users)) db.users = [];
    return db;
  } catch {
    const init = { users: [] };
    atomicWriteJson(USERS_DATA_PATH, init);
    return init;
  }
}

function sanitizeUser(u) {
  return {
    id: u.id,
    name: u.name,
    identifier: u.identifier,
    uid: u.uid || "",
    orders: Array.isArray(u.orders) ? u.orders : [],
    createdAt: u.createdAt
  };
}

function findUserByToken(req) {
  const token = extractBearer(req);
  if (!token) return null;
  const db = getUsersDb();
  const maxAgeMs = 60 * 24 * 60 * 60 * 1000;
  const now = Date.now();
  const user = db.users.find(
    (u) => Array.isArray(u.tokens) && u.tokens.some((t) => t.token === token && now - t.createdAt < maxAgeMs)
  );
  return user ? { db, user } : null;
}

// =========================================================================
// Unified Store Orders (orders.json — connects Storefront <-> Staff <-> Users)
// =========================================================================
function getOrdersDb() {
  if (!fs.existsSync(ORDERS_DATA_PATH)) {
    const init = { orders: [] };
    atomicWriteJson(ORDERS_DATA_PATH, init);
    return init;
  }
  try {
    const db = readJsonFile(ORDERS_DATA_PATH);
    if (!Array.isArray(db.orders)) db.orders = [];
    return db;
  } catch {
    const init = { orders: [] };
    atomicWriteJson(ORDERS_DATA_PATH, init);
    return init;
  }
}

function recordUnifiedOrder(body, foundUser) {
  const ordersDb = getOrdersDb();
  const entry = {
    orderId: String(body.orderId || `#9HW-${Math.floor(1000 + Math.random() * 9000)}`),
    items: Array.isArray(body.items) ? body.items.slice(0, 30).map((s) => String(s)) : [],
    total: Number(body.total) || 0,
    uid: String(body.uid || (foundUser ? foundUser.user.uid : "") || "").trim(),
    ign: String(body.ign || (foundUser ? foundUser.user.name : "") || "").trim(),
    era: String(body.era || "FF 2026").trim(),
    payment: String(body.payment || "WhatsApp").trim(),
    note: String(body.note || "").trim(),
    customerId: foundUser ? foundUser.user.id : null,
    customerName: foundUser ? foundUser.user.name : String(body.ign || "Client Invité").trim() || "Client Invité",
    customerContact: foundUser ? foundUser.user.identifier : "",
    status: "En attente",
    createdAt: new Date().toISOString()
  };

  ordersDb.orders.unshift(entry);
  ordersDb.orders = ordersDb.orders.slice(0, 300);
  atomicWriteJson(ORDERS_DATA_PATH, ordersDb);

  let updatedUser = null;
  if (foundUser) {
    if (entry.uid && !foundUser.user.uid) foundUser.user.uid = entry.uid;
    foundUser.user.orders = [entry, ...(foundUser.user.orders || [])].slice(0, 50);
    atomicWriteJson(USERS_DATA_PATH, foundUser.db);
    updatedUser = sanitizeUser(foundUser.user);
  }
  return { order: entry, user: updatedUser };
}

// =========================================================================
// Customer Reviews (reviews.json — real player reviews + Staff moderation)
// =========================================================================
function getReviewsDb() {
  if (!fs.existsSync(REVIEWS_DATA_PATH)) {
    const init = { reviews: [] };
    atomicWriteJson(REVIEWS_DATA_PATH, init);
    return init;
  }
  try {
    const db = readJsonFile(REVIEWS_DATA_PATH);
    if (!Array.isArray(db.reviews)) db.reviews = [];
    return db;
  } catch {
    const init = { reviews: [] };
    atomicWriteJson(REVIEWS_DATA_PATH, init);
    return init;
  }
}

// =========================================================================
// Helpers
// =========================================================================
function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
    "CDN-Cache-Control": "no-store",
    "Cloudflare-CDN-Cache-Control": "no-store",
    Pragma: "no-cache",
    ...extraHeaders
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8").trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function listAssets() {
  const results = [];
  if (fs.existsSync(ASSETS_DIR)) {
    fs.readdirSync(ASSETS_DIR)
      .filter((f) => /\.(jpe?g|png|webp|gif)$/i.test(f))
      .sort()
      .forEach((f) => results.push(`/assets/${f}`));
  }
  return results;
}

// =========================================================================
// HTTP Server
// =========================================================================
const server = http.createServer(async (req, res) => {
  try {
    let urlObj;
    let reqPath;
    try {
      urlObj = new URL(req.url || "/", "http://localhost");
      reqPath = decodeURIComponent(urlObj.pathname);
    } catch {
      res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("400 - Bad Request");
    }
    const method = (req.method || "GET").toUpperCase();

    // ---- Store Public API (CORS enabled for standalone Portfolio repo sync) ----
    if (reqPath === "/api/store" && method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type"
      });
      return res.end();
    }

    if (reqPath === "/api/store" && method === "GET") {
      return sendJson(res, 200, getStoreData(), { "Access-Control-Allow-Origin": "*" });
    }

    if (reqPath === "/api/assets" && method === "GET") {
      return sendJson(res, 200, { assets: listAssets() });
    }

    // ---- Public Customer Reviews API ----
    if (reqPath === "/api/reviews" && method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization"
      });
      return res.end();
    }

    if (reqPath === "/api/reviews" && method === "GET") {
      const db = getReviewsDb();
      return sendJson(res, 200, { reviews: db.reviews }, { "Access-Control-Allow-Origin": "*" });
    }

    if (reqPath === "/api/reviews" && method === "POST") {
      try {
        const body = await readJsonBody(req);
        const name = String(body.name || "").trim().slice(0, 40);
        const item = String(body.item || "").trim().slice(0, 60);
        const comment = String(body.comment || "").trim().slice(0, 360);
        const rating = Math.max(1, Math.min(5, Math.round(Number(body.rating) || 5)));
        if (name.length < 2 || comment.length < 6) {
          return sendJson(res, 400, { ok: false, error: "Please provide a name and review (at least 6 characters)." });
        }
        const foundUser = findUserByToken(req);
        const verified = Boolean(foundUser && Array.isArray(foundUser.user.orders) && foundUser.user.orders.length > 0);
        const entry = {
          id: `rev_${Date.now().toString(36)}_${crypto.randomBytes(2).toString("hex")}`,
          name,
          item,
          rating,
          comment,
          verified,
          createdAt: new Date().toISOString()
        };
        const db = getReviewsDb();
        db.reviews.unshift(entry);
        db.reviews = db.reviews.slice(0, 200);
        atomicWriteJson(REVIEWS_DATA_PATH, db);
        return sendJson(res, 201, { ok: true, review: entry }, { "Access-Control-Allow-Origin": "*" });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    // ---- Customer Auth & Orders API ----
    if (reqPath === "/api/users/check" && method === "GET") {
      const found = findUserByToken(req);
      return sendJson(res, 200, {
        authenticated: Boolean(found),
        user: found ? sanitizeUser(found.user) : null
      });
    }

    if (reqPath === "/api/users/logout" && method === "POST") {
      const token = extractBearer(req);
      const found = findUserByToken(req);
      if (found && token) {
        found.user.tokens = (found.user.tokens || []).filter((t) => t.token !== token);
        atomicWriteJson(USERS_DATA_PATH, found.db);
      }
      return sendJson(res, 200, { ok: true });
    }
  if (reqPath === "/api/users/register" && method === "POST") {
    try {
      const body = await readJsonBody(req);
      const name = String(body.name || "").trim();
      const identifier = String(body.identifier || "").trim().toLowerCase();
      const uid = String(body.uid || "").trim();
      const password = String(body.password || "");

      if (name.length < 2) return sendJson(res, 400, { ok: false, error: "Veuillez indiquer votre pseudo (min. 2 caractères)." });
      if (identifier.length < 4) return sendJson(res, 400, { ok: false, error: "Veuillez entrer un email ou numéro de téléphone valide." });
      if (password.length < 4) return sendJson(res, 400, { ok: false, error: "Le mot de passe doit contenir au moins 4 caractères." });

      const db = getUsersDb();
      if (db.users.some((u) => u.identifier === identifier)) {
        return sendJson(res, 409, { ok: false, error: "Un compte existe déjà avec cet email / téléphone." });
      }

      const salt = crypto.randomBytes(16).toString("hex");
      const token = crypto.randomBytes(32).toString("hex");
      const newUser = {
        id: `usr-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`,
        name,
        identifier,
        uid,
        salt,
        passwordHash: hashPassword(password, salt),
        tokens: [{ token, createdAt: Date.now() }],
        orders: [],
        createdAt: new Date().toISOString()
      };
      db.users.unshift(newUser);
      atomicWriteJson(USERS_DATA_PATH, db);
      return sendJson(res, 201, { ok: true, token, user: sanitizeUser(newUser) });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (reqPath === "/api/users/login" && method === "POST") {
    try {
      const body = await readJsonBody(req);
      const identifier = String(body.identifier || "").trim().toLowerCase();
      const password = String(body.password || "");
      const db = getUsersDb();
      const user = db.users.find((u) => u.identifier === identifier);
      if (!user || !verifyHash(password, user.salt, user.passwordHash)) {
        return sendJson(res, 401, { ok: false, error: "Email/téléphone ou mot de passe incorrect." });
      }
      const token = crypto.randomBytes(32).toString("hex");
      user.tokens = [...(user.tokens || []).slice(-10), { token, createdAt: Date.now() }];
      atomicWriteJson(USERS_DATA_PATH, db);
      return sendJson(res, 200, { ok: true, token, user: sanitizeUser(user) });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (reqPath === "/api/users/me" && method === "GET") {
    const found = findUserByToken(req);
    if (!found) return sendJson(res, 401, { ok: false, error: "Non connecté" });
    return sendJson(res, 200, { ok: true, user: sanitizeUser(found.user) });
  }

  if (reqPath === "/api/users/me" && method === "PUT") {
    const found = findUserByToken(req);
    if (!found) return sendJson(res, 401, { ok: false, error: "Session expirée" });
    try {
      const body = await readJsonBody(req);
      if (body.name && String(body.name).trim().length >= 2) {
        found.user.name = String(body.name).trim();
      }
      if (body.uid !== undefined) {
        found.user.uid = String(body.uid).trim();
      }
      atomicWriteJson(USERS_DATA_PATH, found.db);
      return sendJson(res, 200, { ok: true, user: sanitizeUser(found.user) });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

    // ---- Unified Store Order Intake (Guests & Logged-in Customers) ----
    if (reqPath === "/api/orders" && method === "POST") {
      try {
        const body = await readJsonBody(req);
        const found = findUserByToken(req);
        const result = recordUnifiedOrder(body, found);
        return sendJson(res, 201, { ok: true, order: result.order, user: result.user });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

    if (reqPath === "/api/users/orders" && method === "POST") {
      const found = findUserByToken(req);
      if (!found) return sendJson(res, 401, { ok: false, error: "Non connecté" });
      try {
        const body = await readJsonBody(req);
        const result = recordUnifiedOrder(body, found);
        return sendJson(res, 200, { ok: true, order: result.order, user: result.user });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: err.message });
      }
    }

  // ---- Staff Auth & Management API ----
  if (reqPath === "/api/auth/login" && method === "POST") {
    try {
      const body = await readJsonBody(req);
      const cfg = getStaffConfig();
      if (!verifyHash(body.password || "", cfg.salt, cfg.passwordHash)) {
        return sendJson(res, 401, { ok: false, error: "Mot de passe incorrect" });
      }
      return sendJson(res, 200, { ok: true, token: issueStaffToken() });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (reqPath === "/api/auth/check" && method === "GET") {
    return sendJson(res, 200, { authenticated: isStaffAuthorized(req) });
  }

  if (reqPath === "/api/auth/logout" && method === "POST") {
    const token = extractBearer(req);
    if (token) {
      const cfg = getStaffConfig();
      cfg.tokens = (cfg.tokens || []).filter((entry) => entry.token !== token);
      atomicWriteJson(STAFF_CONFIG_PATH, cfg);
    }
    return sendJson(res, 200, { ok: true });
  }

  if (reqPath === "/api/auth/password" && method === "POST") {
    if (!isStaffAuthorized(req)) return sendJson(res, 401, { ok: false, error: "Non autorisé" });
    try {
      const body = await readJsonBody(req);
      const cfg = getStaffConfig();
      const oldPw = String(body.currentPassword || "");
      const newPw = String(body.newPassword || "").trim();
      if (!verifyHash(oldPw, cfg.salt, cfg.passwordHash)) {
        return sendJson(res, 400, { ok: false, error: "Mot de passe actuel incorrect" });
      }
      if (newPw.length < 4) {
        return sendJson(res, 400, { ok: false, error: "Le nouveau mot de passe doit contenir au moins 4 caractères" });
      }
      const salt = crypto.randomBytes(16).toString("hex");
      cfg.salt = salt;
      cfg.passwordHash = hashPassword(newPw, salt);
      const token = crypto.randomBytes(32).toString("hex");
      cfg.tokens = [{ token, createdAt: Date.now() }];
      atomicWriteJson(STAFF_CONFIG_PATH, cfg);
      return sendJson(res, 200, { ok: true, token });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (reqPath === "/api/staff/users" && method === "GET") {
    if (!isStaffAuthorized(req)) return sendJson(res, 401, { ok: false, error: "Non autorisé" });
    const db = getUsersDb();
    return sendJson(res, 200, { users: db.users.map(sanitizeUser) });
  }

  if (reqPath === "/api/staff/reviews" && method === "GET") {
    if (!isStaffAuthorized(req)) return sendJson(res, 401, { ok: false, error: "Non autorisé" });
    const db = getReviewsDb();
    return sendJson(res, 200, { reviews: db.reviews });
  }

  if (reqPath === "/api/staff/reviews" && method === "DELETE") {
    if (!isStaffAuthorized(req)) return sendJson(res, 401, { ok: false, error: "Non autorisé" });
    try {
      const body = await readJsonBody(req);
      const id = String(body.id || "").trim();
      const db = getReviewsDb();
      db.reviews = db.reviews.filter((r) => r.id !== id);
      atomicWriteJson(REVIEWS_DATA_PATH, db);
      return sendJson(res, 200, { ok: true });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (reqPath === "/api/staff/orders" && method === "GET") {
    if (!isStaffAuthorized(req)) return sendJson(res, 401, { ok: false, error: "Non autorisé" });
    const db = getOrdersDb();
    return sendJson(res, 200, { orders: db.orders });
  }

  if (reqPath === "/api/staff/orders" && method === "PUT") {
    if (!isStaffAuthorized(req)) return sendJson(res, 401, { ok: false, error: "Non autorisé" });
    try {
      const body = await readJsonBody(req);
      const orderId = String(body.orderId || "").trim();
      const allowed = ["En attente", "Livrée", "Annulée"];
      const status = allowed.includes(body.status) ? body.status : "En attente";
      const ordersDb = getOrdersDb();
      const target = ordersDb.orders.find((o) => o.orderId === orderId);
      if (!target) return sendJson(res, 404, { ok: false, error: "Commande introuvable" });
      target.status = status;
      target.updatedAt = new Date().toISOString();
      atomicWriteJson(ORDERS_DATA_PATH, ordersDb);

      // Sync status into customer account order history too!
      if (target.customerId) {
        const usersDb = getUsersDb();
        const u = usersDb.users.find((x) => x.id === target.customerId);
        if (u && Array.isArray(u.orders)) {
          const uo = u.orders.find((x) => x.orderId === orderId);
          if (uo) {
            uo.status = status;
            atomicWriteJson(USERS_DATA_PATH, usersDb);
          }
        }
      }
      return sendJson(res, 200, { ok: true, order: target });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (reqPath === "/api/staff/orders" && method === "DELETE") {
    if (!isStaffAuthorized(req)) return sendJson(res, 401, { ok: false, error: "Non autorisé" });
    try {
      const body = await readJsonBody(req);
      const orderId = String(body.orderId || "").trim();
      const ordersDb = getOrdersDb();
      ordersDb.orders = ordersDb.orders.filter((o) => o.orderId !== orderId);
      atomicWriteJson(ORDERS_DATA_PATH, ordersDb);
      return sendJson(res, 200, { ok: true });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (reqPath === "/api/store" && (method === "PUT" || method === "POST")) {
    if (!isStaffAuthorized(req)) return sendJson(res, 401, { ok: false, error: "Session expirée. Reconnectez-vous." });
    try {
      const body = await readJsonBody(req);
      const saved = saveStoreData(body);
      return sendJson(res, 200, { ok: true, updatedAt: saved.updatedAt });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  if (reqPath === "/api/store/reset" && method === "POST") {
    if (!isStaffAuthorized(req)) return sendJson(res, 401, { ok: false, error: "Non autorisé" });
    try {
      const defaults = loadDefaultStoreData();
      atomicWriteJson(STORE_DATA_PATH, defaults);
      return sendJson(res, 200, { ok: true, data: defaults });
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: err.message });
    }
  }

  if (reqPath === "/api/upload" && method === "POST") {
    if (!isStaffAuthorized(req)) return sendJson(res, 401, { ok: false, error: "Non autorisé" });
    try {
      const body = await readJsonBody(req);
      const dataUrl = String(body.dataUrl || "");
      const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp|gif);base64,(.+)$/i);
      if (!match) {
        return sendJson(res, 400, { ok: false, error: "Format d'image invalide (JPG, PNG, WEBP uniquement)" });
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
      if (!fs.existsSync(ASSETS_DIR)) fs.mkdirSync(ASSETS_DIR, { recursive: true });
      const buf = Buffer.from(match[2], "base64");
      if (buf.length > 8 * 1024 * 1024) {
        return sendJson(res, 400, { ok: false, error: "Image trop grande (max 8 Mo)" });
      }
      fs.writeFileSync(path.join(ASSETS_DIR, safeName), buf);
      return sendJson(res, 200, { ok: true, url: `/assets/${safeName}` });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // ---- Block Private Backend Files & Folders from Static Access ----
  const lowerPath = reqPath.toLowerCase();
  if (
    lowerPath === "/server" ||
    lowerPath.startsWith("/server/") ||
    lowerPath === "/scripts" ||
    lowerPath.startsWith("/scripts/") ||
    lowerPath === "/data/staff-config.json" ||
    lowerPath === "/data/users.json" ||
    lowerPath === "/data/orders.json" ||
    lowerPath === "/data/reviews.json" ||
    lowerPath === "/data/store-data.json" ||
    lowerPath === "/staff-config.json" ||
    lowerPath === "/users.json" ||
    lowerPath === "/server.js" ||
    lowerPath === "/start-localhost.bat" ||
    lowerPath === "/open-staff.bat" ||
    lowerPath === "/readme.md"
  ) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Forbidden");
  }

  // Redirect /admin and /admin/ to /staff, and /store/ to / so relative assets always resolve cleanly
  if (reqPath === "/admin" || reqPath === "/admin/") {
    res.writeHead(302, { Location: "/staff", "Cache-Control": "no-store" });
    return res.end();
  }
  if (reqPath === "/store/") {
    res.writeHead(302, { Location: "/", "Cache-Control": "no-store" });
    return res.end();
  }

  // ---- Static Routes (Storefront + Private Staff App) ----
  const ROUTE_ALIASES = {
    "/": "/index.html",
    "/index.html": "/index.html",
    "/store": "/index.html",
    "/staff": "/staff/index.html",
    "/staff/": "/staff/index.html",
    "/staff.html": "/staff/index.html",
    "/favicon.ico": "/assets/logo.jpg",
    "/logo.jpg": "/assets/logo.jpg",
    "/styles.css": "/store/styles.css",
    "/app.js": "/store/app.js",
    "/data.js": "/data/data.js",
    "/staff.css": "/staff/staff.css",
    "/staff.js": "/staff/staff.js"
  };

  if (method !== "GET" && method !== "HEAD") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("405 - Method Not Allowed");
  }

  const safePath = ROUTE_ALIASES[reqPath] || reqPath;
  const fullPath = path.resolve(ROOT, "." + safePath);
  if (!fullPath.startsWith(ROOT + path.sep)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Forbidden");
  }

  fs.stat(fullPath, (statErr, stats) => {
    if (statErr || !stats.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("404 - Not Found");
    }
    const ext = path.extname(fullPath).toLowerCase();
    const isMedia = /\.(jpg|jpeg|png|webp|gif|svg|ico)$/.test(ext);
    const headers = isMedia
      ? {
          "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
          "Cache-Control": "public, max-age=3600"
        }
      : {
          "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
          "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
          "CDN-Cache-Control": "no-store",
          "Cloudflare-CDN-Cache-Control": "no-store",
          Pragma: "no-cache"
        };
    if (method === "HEAD") {
      res.writeHead(200, headers);
      return res.end();
    }
    fs.readFile(fullPath, (err, data) => {
      if (err) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end("404 - Not Found");
      }
      res.writeHead(200, headers);
      res.end(data);
    });
  });
  } catch (err) {
    console.error("Unhandled request error:", err.message);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
    }
    res.end(JSON.stringify({ ok: false, error: "Erreur interne du serveur" }));
  }
});

// Initialize persistence files on boot
getStoreData();
getStaffConfig();
getUsersDb();
getOrdersDb();
getReviewsDb();

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(`Port ${PORT} est déjà utilisé. Fermez l'autre fenêtre serveur ou changez PORT.`);
    process.exit(1);
  }
  console.error("Server error:", err.message);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`9ahwaji Storefront : http://localhost:${PORT}`);
  console.log(`9ahwaji Staff App  : http://localhost:${PORT}/staff`);
});
