/**
 * server/config.js
 *
 * Centralised configuration loaded from environment variables.
 *
 * Rules:
 *  - JWT_SECRET MUST be set via an env-var in production; the server
 *    will exit with a non-zero code if it is missing.
 *  - CORS_ORIGIN accepts a comma-separated list of allowed origins so
 *    that multiple client origins (e.g. staging + production) can be
 *    whitelisted without opening a wildcard.
 *  - All defaults are development-safe and intentionally not suitable
 *    for production use.
 */

const isProduction = process.env.NODE_ENV === "production";

// ── JWT Secret ──────────────────────────────────────────────────────────────
let JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
    if (isProduction) {
        console.error(
            "FATAL: JWT_SECRET environment variable is not set. " +
            "Generate one with: node -e \"console.log(require('crypto').randomBytes(64).toString('hex'))\" " +
            "and add it to your environment."
        );
        process.exit(1);
    }
    // Development only — never use in production
    JWT_SECRET = "dev-only-insecure-secret-please-set-JWT_SECRET-env-var";
    console.warn(
        "[config] WARNING: JWT_SECRET not set. Using insecure development default. " +
        "Set JWT_SECRET in your .env file."
    );
}

// ── CORS Origins ─────────────────────────────────────────────────────────────
// Parse a comma-separated list into an array so both cors() and socket.io
// can accept multiple origins without opening a wildcard.
const rawCorsOrigin = process.env.CORS_ORIGIN;
let CORS_ORIGINS;

if (rawCorsOrigin) {
    CORS_ORIGINS = rawCorsOrigin
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean);
} else {
    // Default to Vite's dev-server port; safe for development only
    CORS_ORIGINS = ["http://localhost:5173"];
    if (isProduction) {
        console.warn(
            "[config] WARNING: CORS_ORIGIN not set. Defaulting to http://localhost:5173 " +
            "which is NOT suitable for production. Set CORS_ORIGIN in your environment."
        );
    }
}

// ── Client URL ──────────────────────────────────────────────────────────────
// Used for constructing absolute URLs (e.g., password-reset emails, OAuth callbacks).
const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:5173";
if (!process.env.CLIENT_URL && isProduction) {
    console.warn(
        "[config] WARNING: CLIENT_URL not set. Defaulting to http://localhost:5173 " +
        "which is NOT suitable for production. Set CLIENT_URL in your environment."
    );
}

module.exports = {
    JWT_SECRET,
    CORS_ORIGINS,
    CLIENT_URL,
    MONGODB_URI: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/proconnect",
    PORT: process.env.PORT || 5000,
    NODE_ENV: process.env.NODE_ENV || "development",
    isProduction
};
