# USK — Environment Variables Reference

> **Security Rule**: Never commit `.env` or `.env.e2e` files to Git, and never use development defaults in production.

## Backend (`backend/.env`)

| Variable | Required | Default | Description |
|---|---|---|---|
| `NODE_ENV` | **Yes (Prod)** | `development` | Set to `production` to enforce strict CORS (`CLIENT_ORIGIN` required, dev defaults excluded) |
| `JWT_SECRET` | **Yes** | *(none — fatal if unset)* | High-entropy secret for signing/verifying JWT tokens |
| `CLIENT_ORIGIN` | **Yes (Prod)** | `""` | Comma-separated trusted HTTPS origins (wildcard `*` is rejected) |
| `PORT` / `BACKEND_PORT` | No | `5000` | Express HTTP listen port (`BACKEND_PORT` overrides `PORT`) |
| `DB_HOST` | **Yes** | `localhost` | MySQL host |
| `DB_PORT` | No | `3306` | MySQL port |
| `DB_NAME` | **Yes** | `vyapaar` | MySQL database/schema name |
| `DB_USER` | **Yes** | `root` | Least-privilege MySQL runtime user (`SELECT, INSERT, UPDATE, DELETE` in prod — never `root`) |
| `DB_PASSWORD` | **Yes** | `""` | MySQL user password |
| `DB_CONNECTION_LIMIT` | No | `10` | MySQL connection pool size |
| `DEMO_BUSINESS_ID` | No | `demo-business` | Default demo tenant ID (do not expose in production) |

## Optional Integrations (Blocked Without Credentials)
- Meta WhatsApp API credentials (required only if WhatsApp messaging is enabled).
- Google OAuth / Drive backup credentials (required only if Google Drive backup is enabled).
- SMTP / Nodemailer credentials (required for email OTP registration and password reset).

## Frontend (`frontend/.env` / Build-Time)
- `API_PROXY_TARGET` (dev/preview Vite proxy target, defaults to `http://127.0.0.1:5000`).
- `PLAYWRIGHT_BASE_URL`, `E2E_EMAIL`, `E2E_PASSWORD` (E2E test runner only; stored in git-ignored `frontend/.env.e2e`).
