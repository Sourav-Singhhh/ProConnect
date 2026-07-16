const express = require("express");
const mongoose = require("mongoose");
const http = require("http");
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const { JWT_SECRET, MONGODB_URI, PORT, CORS_ORIGIN } = require("./config");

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
const io = new Server(server, {
    cors: {
        origin: CORS_ORIGIN,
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

mongoose
    .connect(MONGODB_URI)
    .then(() => console.log("MongoDB connected"))
    .catch((error) => console.log("MongoDB connection error:", error));

app.use(express.json({ limit: "5mb" }));

// Expose Socket.IO io instance to the REST router request context
app.use((req, res, next) => {
    req.io = io;
    next();
});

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

server.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
