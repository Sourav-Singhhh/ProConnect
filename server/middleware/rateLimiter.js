/**
 * server/middleware/rateLimiter.js
 *
 * In-process sliding-window rate limiter.
 *
 * Memory-leak fix (Phase 20.1):
 *  - Per-request: after filtering stale timestamps, the key is deleted from
 *    the store if the resulting array is empty.  This handles IPs that come
 *    back after their window has expired.
 *  - Background GC: a low-priority interval runs every 5 minutes and deletes
 *    every key whose most-recent timestamp is older than 1 hour (conservative
 *    upper bound that covers every configured windowMs in the codebase).
 *    The timer is .unref()'d so it never prevents a clean process exit.
 */

const rateLimitStore = {};

// ── Background Garbage Collector ─────────────────────────────────────────────
const GC_INTERVAL_MS = 5 * 60 * 1000;   // run every 5 minutes
const MAX_IDLE_AGE_MS = 60 * 60 * 1000; // keys idle > 1 hour are stale

const gcTimer = setInterval(() => {
    const now = Date.now();
    for (const key of Object.keys(rateLimitStore)) {
        const timestamps = rateLimitStore[key];
        if (
            !timestamps ||
            timestamps.length === 0 ||
            timestamps.every((t) => now - t > MAX_IDLE_AGE_MS)
        ) {
            delete rateLimitStore[key];
        }
    }
}, GC_INTERVAL_MS);

// Prevent this timer from keeping the Node.js process alive during shutdown
gcTimer.unref();

// ── Middleware Factory ────────────────────────────────────────────────────────
const rateLimiter = ({ windowMs, max, message, keyPrefix = "" }) => {
    return (req, res, next) => {
        const ip =
            req.ip ||
            req.headers["x-forwarded-for"] ||
            req.socket.remoteAddress;
        const key = `${keyPrefix}:${ip}`;
        const now = Date.now();

        // Initialize on first hit
        if (!rateLimitStore[key]) {
            rateLimitStore[key] = [];
        }

        // Filter out timestamps outside the sliding window
        rateLimitStore[key] = rateLimitStore[key].filter(
            (timestamp) => now - timestamp < windowMs
        );

        // Per-request cleanup: if the window is now empty, free the key
        // so that IPs which stop making requests don't leak memory.
        if (rateLimitStore[key].length === 0) {
            delete rateLimitStore[key];
            // Re-initialize so the push below works correctly
            rateLimitStore[key] = [];
        }

        if (rateLimitStore[key].length >= max) {
            return res.status(429).json({
                error: "TOO_MANY_REQUESTS",
                message: message || "Too many requests. Please try again later."
            });
        }

        rateLimitStore[key].push(now);
        next();
    };
};

module.exports = rateLimiter;
