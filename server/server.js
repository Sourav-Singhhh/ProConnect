const express = require("express");
const mongoose = require("mongoose");
const http = require("http");
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const helmet = require("helmet");
const cors = require("cors");
const mongoSanitize = require("./middleware/mongoSanitize");

const { JWT_SECRET, MONGODB_URI, PORT, CORS_ORIGINS } = require("./config");

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const postRoutes = require("./routes/postRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const conversationRoutes = require("./routes/conversationRoutes");
const jobRoutes = require("./routes/jobRoutes");
const projectRoutes = require("./routes/projectRoutes");
const searchRoutes = require("./routes/searchRoutes");
const savedRoutes = require("./routes/savedRoutes");

const analyticsRoutes = require("./routes/analyticsRoutes");

const User = require("./models/User");
const reportRoutes = require("./routes/reportRoutes");
const adminRoutes = require("./routes/adminRoutes");
const skillRoutes = require("./routes/skillRoutes");
const profileRoutes = require("./routes/profileRoutes");

const app = express();
const server = http.createServer(app);

// ── Socket.IO ─────────────────────────────────────────────────────────────────
const io = new Server(server, {
    cors: {
        origin: CORS_ORIGINS,
        methods: ["GET", "POST", "PUT", "DELETE"]
    }
});

// Authenticate socket connections using the shared JWT secret and check accountStatus
io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
        return next(new Error("Authentication error: Token missing"));
    }
    try {
        const decoded = jwt.verify(token, JWT_SECRET);

        // Block connections from suspended users
        const user = await User.findById(decoded.userId).select("accountStatus");
        if (!user) {
            return next(new Error("Authentication error: User not found"));
        }
        if (user.accountStatus === "suspended") {
            return next(new Error("Authentication error: Account suspended"));
        }

        socket.userId = decoded.userId;
        next();
    } catch (err) {
        return next(new Error("Authentication error: Invalid token"));
    }
});

// Manage socket room joining on connection
io.on("connection", (socket) => {
    const userId = socket.userId;
    socket.join(userId.toString());

    socket.on("disconnect", () => {
        // Handle disconnect if needed
    });
});

// ── Database ──────────────────────────────────────────────────────────────────
mongoose
    .connect(MONGODB_URI)
    .then(() => console.log("MongoDB connected"))
    .catch((error) => console.log("MongoDB connection error:", error));

// ── Security Middleware ───────────────────────────────────────────────────────

// 1. Helmet: sets security-related HTTP response headers.
//    Protects against clickjacking (X-Frame-Options), MIME sniffing
//    (X-Content-Type-Options), XSS (X-XSS-Protection / CSP), and more.
app.use(
    helmet({
        // The app stores images as Base64 data URIs, so "data:" must be
        // permitted in img-src. Inline styles are used by React components.
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'"],
                imgSrc: ["'self'", "data:", "blob:"],
                connectSrc: ["'self'", "ws:", "wss:"],
                fontSrc: ["'self'"],
                objectSrc: ["'none'"],
                frameAncestors: ["'none'"],
                upgradeInsecureRequests: []
            }
        },
        // Disable COEP; it can break third-party integrations in certain setups.
        crossOriginEmbedderPolicy: false
    })
);

// 2. CORS: restrict cross-origin requests to the configured allow-list.
//    The wildcard "*" fallback from the original config has been removed.
app.use(
    cors({
        origin: CORS_ORIGINS,
        credentials: true,
        methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
        allowedHeaders: ["Content-Type", "Authorization"]
    })
);

// 3. Body parser — 5 MB limit preserved (required for Base64 image uploads).
app.use(express.json({ limit: "5mb" }));

// 4. NoSQL injection sanitisation: strips $ and . from request body, params,
//    query strings, and headers, preventing MongoDB operator injection attacks
//    (e.g. {"email": {"$gt": ""}} in login payloads).
//    Express 5 compatible — mutates read-only req.query in place instead of reassigning.
app.use(mongoSanitize());

// ── Inject Socket.IO instance into request context ────────────────────────────
app.use((req, res, next) => {
    req.io = io;
    next();
});

// ── Routes ────────────────────────────────────────────────────────────────────
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/posts", postRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/jobs", jobRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/saved", savedRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/skills", skillRoutes);
app.use("/api/profile", profileRoutes);

app.get("/", (req, res) => {
    res.send("ProConnect Server is Working");
});

// ── 404 Handler ───────────────────────────────────────────────────────────────
// Must be registered AFTER all routes. Returns JSON so API clients receive a
// consistent error format instead of the Express default HTML 404 page.
app.use((req, res) => {
    res.status(404).json({
        error: "NOT_FOUND",
        message: `The requested endpoint ${req.method} ${req.originalUrl} does not exist.`
    });
});

// ── Global Error Handler ──────────────────────────────────────────────────────
// Express 5 automatically forwards thrown errors to error-handling middleware.
// This four-argument handler is the last line of defence: it catches any error
// that propagates past a route handler and returns a sanitised JSON response
// without leaking stack traces to clients.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    console.error("[Global Error Handler]", err);

    // Honour status codes set on the error object (e.g. from http-errors)
    const status = typeof err.status === "number" ? err.status : 500;

    // Never expose internal stack traces or raw error messages to clients
    const message =
        status < 500
            ? err.message || "Request error"
            : "An unexpected server error occurred. Please try again later.";

    res.status(status).json({
        error: status < 500 ? "REQUEST_ERROR" : "SERVER_ERROR",
        message
    });
});

// ── Start ─────────────────────────────────────────────────────────────────────
server.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
