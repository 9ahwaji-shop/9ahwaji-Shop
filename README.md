# 9ahwaji Store — Free Fire Storefront & Staff App

Live Storefront (GitHub Pages): **https://9ahwaji-shop.github.io/9ahwaji-Shop/**  
Official Portfolio: **https://9ahwaji-shop.github.io/9ahwaji/**

Standalone Free Fire gaming storefront (`/`) and password-protected Staff Admin App (`/staff`), engineered to run both statically on **GitHub Pages** and full-stack on **Node.js** (zero external dependencies).

## Features
- **8 Visual Store Categories**: FF 2026 Diamonds (ID), FF 2019 Diamonds (OG), VIP 7d/30d & Passes, Montage (Quality CC, Topaz Settings, Mobilador with inline SVG app logos), OG Skins & Bundles, Attributed Weapons, MegaLuck & Collabs, Codes & Weapon Combos.
- **Dual-Rate Pricing**: Instant toggle between `D17 / Flouci` and `Ooredoo / Orange` rates across cards, Express UID Top-Up, and Cart.
- **Real Customer Reviews (`#reviews`)**: Live 1–5 star rating breakdown and customer review form (persisted via `/api/reviews` on Node.js + `localStorage` fallback on GitHub Pages, with Staff moderation).
- **4 Languages**: English (`EN` default), Tunisian (`TN`), French (`FR`), Arabic (`AR` RTL).
- **Private Staff App (`/staff`)**: Product/price/promo CRUD, orders status tracking, customer reviews moderation, live site copy editor, FAQ & social settings.

## Project Structure
```
9ahwaji-store/
├── index.html          # Main Storefront entry (GitHub Pages + Node.js)
├── store/              # Storefront CSS & JS (styles.css, app.js)
├── staff/              # Private Staff Admin App (index.html, staff.css, staff.js)
├── server/             # Zero-dependency Node.js server (server.js)
├── data/               # Store catalog (data.js, store-data.json)
├── assets/             # Product, logo & Montage artwork
├── scripts/            # Windows localhost helper scripts
├── package.json
├── .nojekyll
└── .gitignore
```

## Run Locally (Store + Staff App)
```bash
npm start
# Storefront : http://localhost:3000
# Staff App  : http://localhost:3000/staff
```
Default initial Staff password: `9ahwaji2026` (override with `STAFF_PASSWORD` env var or change inside **Staff App -> Paramètres -> Sécurité**).
