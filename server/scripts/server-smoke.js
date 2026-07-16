/**
 * Server startup + endpoint smoke test for Phase 20.1 fix.
 * Run: node scripts/server-smoke.js
 */

const { spawn } = require("child_process");
const http = require("http");
const path = require("path");

const PORT = "5099";
const serverPath = path.join(__dirname, "..", "server.js");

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

function request(method, urlPath, body) {
    return new Promise((resolve, reject) => {
        const payload = body ? JSON.stringify(body) : null;
        const req = http.request(
            {
                hostname: "127.0.0.1",
                port: PORT,
                path: urlPath,
                method,
                headers: payload
                    ? {
                          "Content-Type": "application/json",
                          "Content-Length": Buffer.byteLength(payload)
                      }
                    : {}
            },
            (res) => {
                let data = "";
                res.on("data", (chunk) => {
                    data += chunk;
                });
                res.on("end", () => resolve({ status: res.statusCode, body: data }));
            }
        );
        req.on("error", reject);
        if (payload) req.write(payload);
        req.end();
    });
}

function waitForServer(maxMs = 15000) {
    const started = Date.now();
    return new Promise((resolve, reject) => {
        const attempt = () => {
            request("GET", "/")
                .then(() => resolve())
                .catch(() => {
                    if (Date.now() - started > maxMs) {
                        reject(new Error("Server did not start in time"));
                    } else {
                        setTimeout(attempt, 300);
                    }
                });
        };
        attempt();
    });
}

async function main() {
    console.log("\n=== Server Smoke Test (Express 5 + mongoSanitize) ===\n");

    const child = spawn(process.execPath, [serverPath], {
        cwd: path.join(__dirname, ".."),
        env: { ...process.env, PORT },
        stdio: ["ignore", "pipe", "pipe"]
    });

    let stderr = "";
    child.stderr.on("data", (chunk) => {
        stderr += chunk.toString();
    });
    child.stdout.on("data", (chunk) => {
        process.stdout.write(`[server] ${chunk}`);
    });

    try {
        await waitForServer();
        assert(true, "Server starts without TypeError on mongoSanitize");

        const root = await request("GET", "/");
        assert(root.status === 200, "Root endpoint works");

        const login = await request("POST", "/api/auth/login", {
            email: { $gt: "" },
            password: "test"
        });
        assert(login.status !== 500, "Auth login survives malicious NoSQL body");

        const notFound = await request("GET", "/api/nonexistent");
        assert(notFound.status === 404, "404 JSON handler works");

        const search = await request("GET", "/api/search/users?q=test");
        assert(search.status !== 500, "Search route does not crash");

        const skills = await request("GET", "/api/skills");
        assert(skills.status !== 500, "Skills route does not crash");

        const jobs = await request("GET", "/api/jobs");
        assert(jobs.status !== 500, "Jobs route does not crash");

        const posts = await request("GET", "/api/posts");
        assert(posts.status !== 500, "Posts route does not crash");

        const maliciousQuery = await request(
            "GET",
            "/api/search/users?q=test&%24gt=x"
        );
        assert(maliciousQuery.status !== 500, "Malicious query string does not crash");
    } catch (err) {
        failed++;
        console.error(`  ✗ ${err.message}`);
        if (stderr) console.error(stderr);
    } finally {
        child.kill();
    }

    console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
    process.exit(failed > 0 ? 1 : 0);
}

main();
