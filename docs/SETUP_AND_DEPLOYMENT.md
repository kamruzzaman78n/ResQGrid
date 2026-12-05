# ResQGrid — Setup, PWA Installation & Deployment Guide

## 1. Architecture Overview

ResQGrid runs as a full-stack web application and installable Progressive Web App (PWA):
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Leaflet.js + OpenStreetMap, Chart.js, Lucide Icons, `vite-plugin-pwa`.
- **Backend**: Node.js + Express (`server.ts`), modular API routes (`/api/*`), `node:sqlite` relational persistence across 19 normalized tables (`data/resqgrid.db`), and server-side `@google/genai` Gemini integration.
- **Portable MySQL Schema**: A complete MySQL 8.0+ DDL script matching all 19 tables is provided in `database/resqgrid_mysql.sql`.

---

## 2. Local Development Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables (in AI Studio **Settings > Secrets**, or `.env` locally):
   - `GEMINI_API_KEY`: Google Gemini API key (required for AI Intelligence Center endpoints).
   - `ADMIN_PASSCODE` *(optional)*: Server-side passcode override for Super Admin login. If unset, use the inline **First-Run Super Admin Setup** form in the Sign In panel to claim the Super Admin account.
3. Start the full-stack server on port 3000:
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   npm start
   ```

---

## 3. MySQL / XAMPP Deployment Notes

If migrating the database layer to a standalone MySQL 8+ / MariaDB server (e.g. XAMPP):
1. Start **MySQL** in the XAMPP Control Panel and open **phpMyAdmin** (or `mysql` CLI).
2. Import `database/resqgrid_mysql.sql` to provision all 19 tables, foreign keys, indexes, and constraints.
3. Always deploy behind an **HTTPS reverse proxy** (Nginx / Caddy / Cloud Run TLS) in production so service workers, PWA installation, and Bearer token transport remain encrypted.

---

## 4. PWA Installation Instructions

### Windows & macOS (Google Chrome / Microsoft Edge)
1. Open ResQGrid over HTTPS (or `localhost`).
2. Click the **Install App** button in the ResQGrid workspace bar (or the browser address bar install icon).
3. ResQGrid opens in its own standalone application window.

### Android (Google Chrome)
1. Open ResQGrid in Chrome on Android.
2. Tap **Install App** in the interface or open Chrome's menu and choose **Add to Home screen / Install app**.
3. The ResQGrid icon appears on your home screen and launches in standalone mode.

### iPhone & iPad (iOS Safari)
1. Open ResQGrid in **Safari** (WebKit does not support automatic `beforeinstallprompt`).
2. Tap the **Share** button in the Safari toolbar.
3. Scroll down and tap **Add to Home Screen**, then confirm **Add**.
4. Tap **Install on iOS** inside ResQGrid at any time for this visual guide.

> **Offline Behavior**: The application shell, styles, scripts, and offline safety guide (`public/offline.html`) are cached for offline availability. Sensitive authenticated API responses and live map tiles require an active internet connection and are intentionally excluded from public service worker caches.

---

## 5. Verification Checklist

- [ ] **First-Run Admin & Auth**: Claim Super Admin or register General User / Volunteer / Relief Organization / Disaster Authority accounts; confirm password hashing and role redirection.
- [ ] **RBAC & Verification**: Verify pending Disaster Authorities and Relief Organizations from the Super Admin dashboard; confirm unverified accounts cannot perform restricted approvals.
- [ ] **Incident Lifecycle**: Submit an incident with coordinates and optional image attachment, verify it as Authority, and confirm audit trail + notification creation.
- [ ] **Resource Transactions**: Approve and allocate a resource request; confirm inventory decreases atomically and negative stock or duplicate allocations are rejected.
- [ ] **Disaster Simulation Lab**: Run hypothetical scenarios, verify shortage/shelter gap calculations, save and compare scenarios.
- [ ] **AI Intelligence Center**: Test Gemini classification, summarization, demand estimation, and historical analysis; verify all outputs carry advisory review notices.
- [ ] **PWA & Offline Mode**: Toggle network offline in DevTools to verify the offline banner and cached shell.
