const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const mongoSanitize = require("express-mongo-sanitize");
const dotenv = require("dotenv");
const mongoose = require("mongoose");
const http = require("http");
const socketIO = require("socket.io");
const jwt = require("jsonwebtoken");

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = socketIO(server, {
    cors: {
        origin: process.env.CORS_ORIGINS?.split(",") || ["http://localhost:3000"],
        credentials: true
    }
});

const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/proconnect";
const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";
const CORS_ORIGINS = process.env.CORS_ORIGINS?.split(",") || ["http://localhost:3000"];

// ============================================================================
// MIDDLEWARE SETUP
// ============================================================================

// Body parser
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Security middleware
app.use(helmet());

// CORS with restricted origins
app.use(
    cors({
        origin: CORS_ORIGINS,
        credentials: true
    })
);

// LOW FIX #16: HTTPS enforcement in production
if (process.env.NODE_ENV === "production") {
    app.use((req, res, next) => {
        if (req.header("x-forwarded-proto") !== "https") {
            res.redirect(`https://${req.header("host")}${req.url}`);
        } else {
            next();
        }
    });
}

// NoSQL injection prevention
app.use(mongoSanitize());

// ============================================================================
// MONGODB CONNECTION
// ============================================================================

mongoose
    .connect(MONGODB_URI, {
        useNewUrlParser: true,
        useUnifiedTopology: true
    })
    .then(() => {
        console.log("MongoDB connected successfully");
    })
    .catch(err => {
        console.error("MongoDB connection error:", err);
        process.exit(1);
    });

// ============================================================================
// SOCKET.IO SETUP
// ============================================================================

io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) {
        return next(new Error("Authentication error"));
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        socket.userId = decoded.userId;
        next();
    } catch (err) {
        next(new Error("Authentication error"));
    }
});

io.on("connection", socket => {
    console.log(`User ${socket.userId} connected`);

    socket.join(socket.userId);

    socket.on("disconnect", () => {
        console.log(`User ${socket.userId} disconnected`);
    });
});

// Attach io to request for real-time emissions
app.use((req, res, next) => {
    req.io = io;
    next();
});

// ============================================================================
// ROUTES SETUP
// ============================================================================

// Serve API routes
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/users", require("./routes/userRoutes"));
app.use("/api/posts", require("./routes/postRoutes"));
app.use("/api/projects", require("./routes/projectRoutes"));
app.use("/api/jobs", require("./routes/jobRoutes"));
app.use("/api/profile", require("./routes/profileRoutes"));
app.use("/api/skills", require("./routes/skillRoutes"));
app.use("/api/notifications", require("./routes/notificationRoutes"));
app.use("/api/conversations", require("./routes/conversationRoutes"));
app.use("/api/analytics", require("./routes/analyticsRoutes"));
app.use("/api/admin", require("./routes/adminRoutes"));

// LOW FIX #14: Swagger API documentation endpoint
const swaggerUi = require("swagger-ui-express");
const specs = require("./swagger");
app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(specs));

// Health check endpoint
app.get("/health", (req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// ============================================================================
// ERROR HANDLING
// ============================================================================

// Global error handler
app.use((err, req, res, next) => {
    const { sanitizeError } = require("./utils/errorSanitizer");
    console.error("Global error handler:", sanitizeError(err));

    const status = err.status || err.statusCode || 500;
    const message = process.env.NODE_ENV === "production" ? "Server error" : err.message;

    res.status(status).json({
        error: "SERVER_ERROR",
        message,
        ...(process.env.NODE_ENV !== "production" && { details: sanitizeError(err) })
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({ error: "NOT_FOUND", message: "Route not found" });
});

// ============================================================================
// SERVER STARTUP & GRACEFUL SHUTDOWN
// ============================================================================

const startServer = () => {
    server.listen(PORT, () => {
        console.log(`\n${'='.repeat(60)}`);
        console.log(`ProConnect Server Started Successfully`);
        console.log(`${'='.repeat(60)}`);
        console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
        console.log(`Port: ${PORT}`);
        console.log(`MongoDB: ${MONGODB_URI}`);
        console.log(`CORS Origins: ${CORS_ORIGINS.join(', ')}`);
        console.log(`API Docs: http://localhost:${PORT}/api/docs`);
        console.log(`${'='.repeat(60)}\n`);
    });
};

// Graceful shutdown handler
const gracefulShutdown = async (signal) => {
    console.log(`\nReceived ${signal}. Starting graceful shutdown...`);

    try {
        // Close new connections
        server.close(() => {
            console.log("HTTP server closed");
        });

        // Close Socket.IO
        io.close();
        console.log("Socket.IO closed");

        // Close MongoDB connection
        await mongoose.connection.close();
        console.log("MongoDB connection closed");

        console.log("Graceful shutdown completed");
        process.exit(0);
    } catch (err) {
        console.error("Error during graceful shutdown:", err);
        process.exit(1);
    }
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

process.on("uncaughtException", err => {
    console.error("Uncaught Exception:", err);
    process.exit(1);
});

process.on("unhandledRejection", reason => {
    console.error("Unhandled Rejection:", reason);
    process.exit(1);
});

// Start server
startServer();

module.exports = { app, server, io };
