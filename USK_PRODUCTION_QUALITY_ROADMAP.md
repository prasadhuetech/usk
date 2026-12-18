# USK — Production Quality Roadmap

## Completed (Verified)
1. Eliminated unauthenticated `401` API burst on `/login` (`33 -> 0`).
2. Fixed cross-tenant `ON DUPLICATE KEY UPDATE` ownership vulnerabilities across all `10` core & secondary routers.
3. Hardened production CORS (`backend/src/config/cors.js`, `3/3` tests pass).
4. Verified Purchase (`₹200`), Sale (`₹118`, `18%` GST, `₹50` partial payment, `₹68` balance), Sale & Purchase stock reversals (`15 -> 20 -> 0`), and double-delete idempotency in Playwright (`8/8` pass).
5. Verified live MySQL backup & separate-schema restore (`37/37` tables, exact row-count parity).

## Remaining Items
1. **External Integration (BLOCKED)**: Configure live Meta WhatsApp API credentials to unblock the `3` `sendMetaWhatsAppMessage` integration tests.
2. **Bundle Splitting (LOW)**: Split `Reports.jsx` (`546 kB`) and dynamically import `jspdf`/`xlsx` (`docs` `822 kB`) only on export click.
3. **Full Backend Regression Sweep (MEDIUM)**: Maintain `tests` CI gate running `cors.test.js`, `bankAccountsRouter.test.js`, `gst*.test.js`, and Playwright E2E on every release.
