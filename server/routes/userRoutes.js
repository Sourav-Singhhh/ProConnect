const express = require("express");
const mongoose = require("mongoose");
const User = require("../models/User");
const Post = require("../models/Post");
const Project = require("../models/Project");
const Job = require("../models/Job");
const JobApplication = require("../models/JobApplication");
const Message = require("../models/Message");
const Conversation = require("../models/Conversation");
const Notification = require("../models/Notification");
const ConnectionRequest = require("../models/ConnectionRequest");
const SavedItem = require("../models/SavedItem");
const verifyToken = require("../middleware/authMiddleware");
const validateObjectId = require("../middleware/validateObjectId");
const rateLimiter = require("../middleware/rateLimiter");
const recommendationService = require("../services/recommendationService");

const router = express.Router();

// HIGH FIX #6: Added rate limiting to connection requests
const connectionRequestLimiter = rateLimiter({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 50,
    message: "Too many connection requests. Please try again later.",
    keyPrefix: "connection_request"
});

// GET /api/users - Get all users (excluding self) for discovery
router.get("/", verifyToken, async (req, res) => {
    try {
        const users = await User.find({ _id: { $ne: req.userId }, accountStatus: "active" })
            .select("name headline bio skills avatar connections")
            .sort({ name: 1 })
            .lean();

        res.json({ users });
    } catch (error) {
        console.error("Error fetching users:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// GET /api/users/recommendations - Get personalized recommendations
router.get("/recommendations", verifyToken, async (req, res) => {
    try {
        const limit = Math.min(parseInt(req.query.limit, 10) || 10, 50);
        const recommendations = await recommendationService.getRecommendations(req.userId, limit);
        res.json({ recommendations });
    } catch (error) {
        console.error("Error fetching recommendations:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// GET /api/users/:userId - Get user profile by ID
router.get("/:userId", verifyToken, validateObjectId("userId"), async (req, res) => {
    try {
        const user = await User.findById(req.params.userId)
            .select("-password")
            .populate("experience")
            .populate("education")
            .populate("certifications");

        if (!user) {
            return res.status(404).json({ error: "USER_NOT_FOUND", message: "User not found" });
        }

        res.json(user);
    } catch (error) {
        console.error("Error fetching user:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// PUT /api/users/me - Update current user profile
router.put("/me", verifyToken, async (req, res) => {
    try {
        const { name, headline, bio, avatar, coverImage, socialLinks } = req.body;
        const updates = {};

        if (name !== undefined) {
            if (!name || !name.trim()) {
                return res.status(400).json({ error: "NAME_REQUIRED", message: "Name is required" });
            }
            updates.name = name.trim();
        }

        if (headline !== undefined) updates.headline = headline ? headline.trim() : "";
        if (bio !== undefined) updates.bio = bio ? bio.trim() : "";
        if (avatar !== undefined) updates.avatar = avatar || "";
        if (coverImage !== undefined) updates.coverImage = coverImage || "";
        if (socialLinks !== undefined) updates.socialLinks = socialLinks || {};

        const user = await User.findByIdAndUpdate(req.userId, { $set: updates }, { new: true, runValidators: true });

        res.json(user);
    } catch (error) {
        console.error("Error updating user:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// POST /api/users/:userId/connection-request - Send connection request
// HIGH FIX #6: Added rate limiting
router.post("/:userId/connection-request", verifyToken, connectionRequestLimiter, validateObjectId("userId"), async (req, res) => {
    try {
        const { userId } = req.params;

        if (String(userId) === String(req.userId)) {
            return res.status(400).json({ error: "CANNOT_CONNECT_SELF", message: "You cannot connect with yourself" });
        }

        const targetUser = await User.findById(userId);
        if (!targetUser) {
            return res.status(404).json({ error: "USER_NOT_FOUND", message: "User not found" });
        }

        // Check if already connected
        const currentUser = await User.findById(req.userId);
        if (currentUser.connections.includes(userId)) {
            return res.status(400).json({ error: "ALREADY_CONNECTED", message: "You are already connected with this user" });
        }

        // Check for existing pending request
        const existingRequest = await ConnectionRequest.findOne({
            $or: [
                { sender: req.userId, recipient: userId },
                { sender: userId, recipient: req.userId }
            ]
        });

        if (existingRequest) {
            return res.status(400).json({ error: "REQUEST_EXISTS", message: "Connection request already exists" });
        }

        const request = await ConnectionRequest.create({
            sender: req.userId,
            recipient: userId
        });

        // Notify recipient
        await Notification.create({
            recipient: userId,
            actor: req.userId,
            type: "connection_request"
        });

        res.status(201).json({ message: "Connection request sent", request });
    } catch (error) {
        console.error("Error sending connection request:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// PUT /api/users/:userId/accept-connection - Accept connection request
router.put("/:userId/accept-connection", verifyToken, validateObjectId("userId"), async (req, res) => {
    try {
        const { userId } = req.params;

        const request = await ConnectionRequest.findOne({
            sender: userId,
            recipient: req.userId,
            status: "pending"
        });

        if (!request) {
            return res.status(404).json({ error: "REQUEST_NOT_FOUND", message: "Connection request not found" });
        }

        request.status = "accepted";
        await request.save();

        // Add to both users' connections
        await User.updateOne({ _id: req.userId }, { $addToSet: { connections: userId } });
        await User.updateOne({ _id: userId }, { $addToSet: { connections: req.userId } });

        // Notify sender
        await Notification.create({
            recipient: userId,
            actor: req.userId,
            type: "connection_accepted"
        });

        res.json({ message: "Connection accepted", request });
    } catch (error) {
        console.error("Error accepting connection:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// DELETE /api/users/me - Delete account with cascade deletions
// MEDIUM FIX #9: Complete cascade delete on account deletion
router.delete("/me", verifyToken, async (req, res) => {
    try {
        const userId = req.userId;

        // MEDIUM FIX #9: Cascade delete all related documents
        await Promise.all([
            Post.deleteMany({ author: userId }),
            Project.deleteMany({ owner: userId }),
            Job.deleteMany({ creator: userId }),
            JobApplication.deleteMany({ applicant: userId }),
            Message.deleteMany({ $or: [{ sender: userId }, { recipient: userId }] }),
            Conversation.deleteMany({ participants: userId }),
            Notification.deleteMany({ $or: [{ recipient: userId }, { actor: userId }] }),
            ConnectionRequest.deleteMany({ $or: [{ sender: userId }, { recipient: userId }] }),
            SavedItem.deleteMany({ user: userId }),
            User.findByIdAndDelete(userId)
        ]);

        res.json({ message: "Account and all associated data deleted successfully" });
    } catch (error) {
        console.error("Error deleting user account:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

module.exports = router;
