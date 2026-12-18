# USK — Production Deployment Guide

## 1. Architecture Overview
- **Frontend**: React + Vite SPA (`frontend/`), built to static assets (`frontend/dist/`).
- **Backend**: Node.js + Express REST API (`backend/src/index.js`), listening on `BACKEND_PORT` / `PORT` (default `5000`).
- **Database**: MySQL 8+ (`vyapaar` schema, 37 normalized tables).

---

## 2. Production Build & Startup Commands

### Frontend Build
`vite` and `@vitejs/plugin-react` are `devDependencies` in `frontend/package.json`, so **full dependencies (`npm ci`) are required** to build `frontend/dist/`:
```powershell
cd frontend
npm ci
npm run build
```
Serve `frontend/dist/` behind HTTPS (Nginx / Caddy / reverse proxy) and proxy `/api/*` to `http://127.0.0.1:5000`.

### Backend Runtime
```powershell
cd backend
npm ci --omit=dev
$env:NODE_ENV="production"
node src/index.js
```
> **Startup Enforcements**:
> - `backend/src/middleware/authMiddleware.js` throws `FATAL: JWT_SECRET environment variable is required` if `JWT_SECRET` is unset.
> - `backend/src/config/cors.js` (`resolveClientOrigins`) throws `FATAL: CLIENT_ORIGIN environment variable is required in production.` if `NODE_ENV=production` and `CLIENT_ORIGIN` is empty, excludes `localhost`/`devtunnels.ms` defaults in production, and always rejects wildcard `*`.

---

## 3. Production Database Permissions
- **Never use `root` in production.**
- **Schema Initialization / Migrations**: Use a dedicated admin/migration account (`CREATE`, `ALTER`, `INDEX`, `REFERENCES`) only during initial setup or schema upgrades (`initializeDatabaseSchema()`).
- **Application Runtime User**: Grant only least-privilege DML (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) on the production schema (`<DB_NAME>.*`).

---

## 4. Security & Deployment Hygiene
- Terminate TLS (HTTPS) at the reverse proxy before forwarding to Express.
- Never deploy `.env`, `.env.e2e`, `frontend/e2e/`, or backup `.sql`/`.usv` files to public web roots.
