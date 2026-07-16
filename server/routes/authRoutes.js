const express = require("express");
const User = require("../models/User");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { JWT_SECRET } = require("../config");
const rateLimiter = require("../middleware/rateLimiter");

const router = express.Router();

// 15 minutes window, max 5 registration requests
const registerLimiter = rateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: "Too many registration attempts. Please try again in 15 minutes.",
    keyPrefix: "register"
});

// 5 minutes window, max 10 login requests
const loginLimiter = rateLimiter({
    windowMs: 5 * 60 * 1000,
    max: 10,
    message: "Too many login attempts. Please try again in 5 minutes.",
    keyPrefix: "login"
});

router.post("/register", registerLimiter, async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({ error: "BAD_REQUEST", message: "All fields are required" });
        }

        // NoSQL injection guard: reject non-string inputs (e.g. {"$gt": ""})
        if (typeof name !== "string" || typeof email !== "string" || typeof password !== "string") {
            return res.status(400).json({ error: "BAD_REQUEST", message: "Invalid input types" });
        }

        if (!email.includes("@")) {
            return res.status(400).json({ error: "BAD_REQUEST", message: "Write valid email address" });
        }
        if (password.length < 6) {
            return res.status(400).json({ error: "BAD_REQUEST", message: "Password should be at least 6 characters" });
        }

        const existingUser = await User.findOne({ email: email.toLowerCase() });
        if (existingUser) {
            return res.status(400).json({ error: "USER_ALREADY_EXISTS", message: "User with this email already exists" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = new User({ name, email, password: hashedPassword });
        await newUser.save();

        res.status(201).json({ message: "User registered successfully" });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

router.post("/login", loginLimiter, async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ error: "BAD_REQUEST", message: "Email and password are required" });
        }

        // NoSQL injection guard: reject non-string inputs (e.g. {"$gt": ""})
        if (typeof email !== "string" || typeof password !== "string") {
            return res.status(400).json({ error: "BAD_REQUEST", message: "Invalid input types" });
        }

        const user = await User.findOne({ email: email.toLowerCase() });
        if (!user) return res.status(400).json({ error: "USER_NOT_FOUND", message: "User not found" });

        const isPasswordCorrect = await bcrypt.compare(password, user.password);
        if (!isPasswordCorrect) return res.status(400).json({ error: "INCORRECT_PASSWORD", message: "Incorrect password" });

        const token = jwt.sign({ userId: user._id }, JWT_SECRET, { expiresIn: "1h" });

        res.json({
            message: "Login successful",
            token,
            user: { id: user._id, name: user.name, email: user.email, role: user.role }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

module.exports = router;
