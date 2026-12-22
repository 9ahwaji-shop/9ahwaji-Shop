# 9ahwaji Store — Gaming Storefront & Staff App

Standalone Free Fire gaming storefront (`/`) and password-protected Staff Admin App (`/staff`), powered by pure Node.js with zero external dependencies.

## Features
- **Storefront (`/`)**: 8 visual categories (FF 2026 Diamonds, FF 2019 OG, VIP 7d/30d & Passes, Montage with SVG app logos, OG Skins, Attributed Weapons, MegaLuck, Codes), dual-rate payment switcher (`D17 / Flouci` & `Ooredoo / Orange`), Express UID Top-Up, Cart with formatted WhatsApp checkout, Customer Login/Accounts, and 4 languages (`EN` default, `TN`, `FR`, `AR` RTL).
- **Private Staff App (`/staff`)**: Live CRUD for products, prices, dual rates, stock/visibility toggles, image upload, incoming orders tracking, site copy editor (all 4 languages), customer list, FAQ editor, and store/social settings.
- **Zero Dependencies**: Pure Node.js HTTP server (`server/server.js`) with built-in CORS on `GET /api/store` so the standalone `9ahwaji-portfolio` repo can sync live if desired.

## Structure
```
9ahwaji-store/
├── store/          # Public Storefront (index.html, styles.css, app.js)
├── staff/          # Private Staff App (index.html, staff.css, staff.js)
├── server/         # Zero-dependency Node.js backend (server.js)
├── data/           # Default catalog (data.js, store-data.json)
├── assets/         # Storefront & Montage imagery
├── scripts/        # Windows helper scripts
├── package.json
└── .gitignore
```

## Run Locally
```bash
npm start
# Storefront : http://localhost:3000
# Staff App  : http://localhost:3000/staff
```
Default initial Staff password: `9ahwaji2026` (override via `STAFF_PASSWORD` env var or change inside **Staff App -> Paramètres -> Sécurité**).

## Deploy (Render / Railway / VPS)
1. Push this folder to its own GitHub repository (e.g. `9ahwaji-store`).
2. Create a new **Web Service** on Render / Railway connected to that repository:
   - **Build Command**: *(leave empty)*
   - **Start Command**: `npm start`
   - **Environment Variable**: `STAFF_PASSWORD=your-strong-password`
3. Once your separate `9ahwaji-portfolio` site is deployed on GitHub Pages, paste its URL into **Staff App -> Paramètres -> URL du Portfolio** to link the Store navbar & footer directly to your Portfolio.

## Push to GitHub
```bash
cd 9ahwaji-store
git init -b main
git add .
git commit -m "Initial commit: 9ahwaji Store & Staff App"
git remote add origin https://github.com/<YOUR_USERNAME>/9ahwaji-store.git
git push -u origin main
```
