/**
 * Regression verification for Express 5 mongoSanitize middleware.
 * Run: node scripts/verify-mongo-sanitize.js
 */

const express = require("express");
const mongoSanitize = require("../middleware/mongoSanitize");
const { sanitize, has } = require("../middleware/mongoSanitize");

let passed = 0;
let failed = 0;

function assert(condition, message) {
    if (condition) {
        passed++;
        console.log(`  ✓ ${message}`);
    } else {
        failed++;
        console.error(`  ✗ ${message}`);
    }
}

console.log("\n=== Unit tests: sanitize / has ===\n");

const malicious = { email: { $gt: "" }, "user.name": "evil" };
assert(has(malicious), "detects prohibited keys");
const cleaned = sanitize(JSON.parse(JSON.stringify(malicious)));
assert(!has(cleaned), "removes nested $ operator and dot keys");
assert(cleaned.email && typeof cleaned.email === "object", "preserves safe parent keys");

console.log("\n=== Express 5 integration: middleware does not throw ===\n");

const app = express();
app.use(express.json());
app.use(mongoSanitize());

app.post("/test-body", (req, res) => {
    res.json({ body: req.body });
});

app.get("/test-query", (req, res) => {
    res.json({ query: req.query });
});

const server = app.listen(0, async () => {
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    try {
        const bodyRes = await fetch(`${base}/test-body`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: { $gt: "" }, password: "secret" })
        });
        assert(bodyRes.ok, "POST with malicious body returns 200");
        const bodyJson = await bodyRes.json();
        assert(
            !bodyJson.body.email || !bodyJson.body.email.$gt,
            "malicious body keys stripped"
        );

        const queryRes = await fetch(
            `${base}/test-query?%24gt=&normal=value`
        );
        assert(queryRes.ok, "GET with malicious query returns 200");
        const queryJson = await queryRes.json();
        assert(queryJson.query.normal === "value", "normal query params preserved");
        assert(queryJson.query.$gt === undefined, "malicious query keys stripped");
    } catch (err) {
        failed++;
        console.error("  ✗ Integration test error:", err.message);
    } finally {
        server.close();
        console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
        process.exit(failed > 0 ? 1 : 0);
    }
});
