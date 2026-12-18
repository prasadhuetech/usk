import test from "node:test";
import assert from "node:assert/strict";
import { resolveClientOrigins } from "./cors.js";

test("production requires explicit CLIENT_ORIGIN and excludes localhost/devtunnels defaults", () => {
  assert.throws(
    () => resolveClientOrigins({ NODE_ENV: "production", CLIENT_ORIGIN: "" }),
    /CLIENT_ORIGIN environment variable is required in production/
  );

  const origins = resolveClientOrigins({
    NODE_ENV: "production",
    CLIENT_ORIGIN: "https://app.usk.example.com/",
  });
  assert.deepEqual(origins, ["https://app.usk.example.com"]);
});

test("wildcard origin (*) is rejected in any environment", () => {
  assert.throws(
    () => resolveClientOrigins({ NODE_ENV: "production", CLIENT_ORIGIN: "*" }),
    /Wildcard \(\*\) is not permitted/
  );
  assert.throws(
    () => resolveClientOrigins({ NODE_ENV: "development", CLIENT_ORIGIN: "https://a.com, *" }),
    /Wildcard \(\*\) is not permitted/
  );
});

test("development preserves localhost defaults alongside CLIENT_ORIGIN", () => {
  const origins = resolveClientOrigins({ NODE_ENV: "development", CLIENT_ORIGIN: "https://staging.example.com" });
  assert.ok(origins.includes("https://staging.example.com"));
  assert.ok(origins.includes("https://ml0q45mm-5173.inc1.devtunnels.ms/"));
});
