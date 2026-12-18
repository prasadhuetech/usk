const DEV_DEFAULT_CLIENT_ORIGINS = [
  "https://9hdxck8r-5173.inc1.devtunnels.ms",
  "https://ml0q45mm-5173.inc1.devtunnels.ms/",
  "http://127.0.0.1:5173",
  "http://localhost:5174",
  "http://127.0.0.1:5174",
];

/**
 * Resolves allowed CORS origins.
 * In production, localhost/devtunnels defaults are excluded and CLIENT_ORIGIN is required.
 * Wildcard (*) origins are always rejected because credentialed CORS is enabled.
 */
export function resolveClientOrigins(env = process.env) {
  const isProd = String(env.NODE_ENV || "").trim().toLowerCase() === "production";
  const configured = String(env.CLIENT_ORIGIN || "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  if (configured.includes("*")) {
    throw new Error("FATAL: Wildcard (*) is not permitted in CLIENT_ORIGIN when credentials are enabled.");
  }

  if (isProd && configured.length === 0) {
    throw new Error("FATAL: CLIENT_ORIGIN environment variable is required in production.");
  }

  const combined = isProd ? configured : [...configured, ...DEV_DEFAULT_CLIENT_ORIGINS];
  return combined.filter((origin, index, origins) => origins.indexOf(origin) === index);
}
