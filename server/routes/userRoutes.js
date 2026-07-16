const express = require("express");
const User = require("../models/User");
const ConnectionRequest = require("../models/ConnectionRequest");
const Notification = require("../models/Notification");
const verifyToken = require("../middleware/authMiddleware");
const validateObjectId = require("../middleware/validateObjectId");
const { getRecommendations } = require("../services/recommendationService");
const analyticsService = require("../services/analyticsService");
const { validateBase64Image } = require("../utils/imageValidation");

const router = express.Router();

router.get("/my-profile", verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId)
            .select("-password")
            .populate("connections", "name headline");
        if (!user) return res.status(404).send("User not found");
        res.json(user);
    } catch (error) {
        console.error(error);
        res.status(500).send("Server error");
    }
});

router.put("/my-profile", verifyToken, async (req, res) => {
    try {
        const { headline, bio, skills, avatar, coverImage, socialLinks } = req.body;
        const updates = {};
        if (headline !== undefined) updates.headline = headline;
        if (bio !== undefined) updates.bio = bio;
        if (skills !== undefined) updates.skills = skills;

        // Validate Base64 images before persisting to MongoDB
        if (avatar !== undefined) {
            try {
                validateBase64Image(avatar);
            } catch (err) {
                return res.status(400).json({ error: "INVALID_IMAGE", message: `Avatar: ${err.message}` });
            }
            updates.avatar = avatar;
        }
        if (coverImage !== undefined) {
            try {
                validateBase64Image(coverImage);
            } catch (err) {
                return res.status(400).json({ error: "INVALID_IMAGE", message: `Cover image: ${err.message}` });
            }
            updates.coverImage = coverImage;
        }

        if (socialLinks !== undefined) updates.socialLinks = socialLinks;

        const user = await User.findByIdAndUpdate(req.userId, updates, {
            new: true,
            runValidators: true
        }).select("-password");

        if (!user) return res.status(404).send("User not found");
        res.json({ message: "Profile updated successfully", user });
    } catch (error) {
        console.error(error);
        res.status(500).send("Server error");
    }
});

router.get("/", verifyToken, async (req, res) => {
    try {
        const users = await User.find({ _id: { $ne: req.userId } })
            .select("name headline bio skills avatar connections")
            .sort({ name: 1 });
        res.json(users);
    } catch (error) {
        console.error(error);
        res.status(500).send("Server error");
    }
});

router.get("/profile/:userId", verifyToken, validateObjectId("userId"), async (req, res) => {
    try {
        const user = await User.findById(req.params.userId)
            .select("name headline bio skills avatar coverImage education experience socialLinks connections createdAt");
        if (!user) return res.status(404).send("User not found");

        // Record profile view asynchronously and non-critically
        analyticsService.recordProfileView(req.userId, user._id, req.query.source).catch(err => {
            console.error("Non-critical profile view analytics error:", err);
        });

        res.json(user);
    } catch (error) {
        console.error(error);
        res.status(500).send("Server error");
    }
});

router.get("/network", verifyToken, async (req, res) => {
    try {
        const currentUser = await User.findById(req.userId).select("connections");
        const [incoming, sent] = await Promise.all([
            ConnectionRequest.find({ recipient: req.userId, status: "pending" }).populate("sender", "name headline skills avatar connections").sort({ createdAt: -1 }),
            ConnectionRequest.find({ sender: req.userId, status: "pending" }).populate("recipient", "name headline skills avatar connections").sort({ createdAt: -1 })
        ]);
        const excluded = new Set([req.userId, ...currentUser.connections.map(String), ...incoming.map(r => String(r.sender._id)), ...sent.map(r => String(r.recipient._id))]);
        const candidates = await User.find({ _id: { $nin: [...excluded] } }).select("name headline skills avatar connections").sort({ name: 1 }).limit(24);
        const myConnectionIds = new Set(currentUser.connections.map(String));
        const withMutuals = (person) => ({
            _id: person._id,
            name: person.name,
            headline: person.headline,
            skills: person.skills,
            avatar: person.avatar,
            mutualCount: (person.connections || []).filter(id => myConnectionIds.has(String(id))).length
        });
        res.json({
            suggestions: candidates.map(withMutuals),
            incoming: incoming.map(request => ({ _id: request._id, createdAt: request.createdAt, user: withMutuals(request.sender) })),
            sent: sent.map(request => ({ _id: request._id, createdAt: request.createdAt, user: withMutuals(request.recipient) })),
            connections: (await User.find({ _id: { $in: currentUser.connections } }).select("name headline skills avatar connections").sort({ name: 1 })).map(withMutuals)
        });
    } catch (error) {
        console.error(error);
        res.status(500).send("Server error");
    }
});

router.get("/recommendations", verifyToken, async (req, res) => {
    try {
        let limit = parseInt(req.query.limit, 10);
        if (isNaN(limit) || limit < 1) {
            limit = 20;
        } else if (limit > 50) {
            limit = 50;
        }
        const data = await getRecommendations(req.userId, limit);
        res.json(data);
    } catch (error) {
        console.error("GET recommendations error:", error);
        res.status(500).send("Server error");
    }
});

router.post("/:userId/connection-request", verifyToken, validateObjectId("userId"), async (req, res) => {
    try {
        if (req.params.userId === req.userId) return res.status(400).send("You cannot connect with yourself");
        const [currentUser, targetUser] = await Promise.all([User.findById(req.userId), User.findById(req.params.userId)]);
        if (!targetUser) return res.status(404).send("User not found");
        if (currentUser.connections.some(id => id.toString() === targetUser._id.toString())) return res.status(409).send("You are already connected");
        const existing = await ConnectionRequest.findOne({ $or: [{ sender: req.userId, recipient: targetUser._id }, { sender: targetUser._id, recipient: req.userId }] });
        if (existing) return res.status(409).send("A connection request already exists");
        await ConnectionRequest.create({ sender: req.userId, recipient: targetUser._id });
        if (req.userId.toString() !== targetUser._id.toString()) {
            await Notification.create({
                recipient: targetUser._id,
                actor: req.userId,
                type: "connection_request"
            });
        }
        res.status(201).json({ message: "Connection request sent" });
    } catch (error) { console.error(error); res.status(500).send("Server error"); }
});

router.delete("/:userId/connection-request", verifyToken, validateObjectId("userId"), async (req, res) => {
    try {
        const request = await ConnectionRequest.findOneAndDelete({ sender: req.userId, recipient: req.params.userId, status: "pending" });
        if (!request) return res.status(404).send("Outgoing request not found");
        res.json({ message: "Connection request cancelled" });
    } catch (error) { console.error(error); res.status(500).send("Server error"); }
});

router.put("/connection-requests/:requestId/accept", verifyToken, validateObjectId("requestId"), async (req, res) => {
    try {
        const request = await ConnectionRequest.findOne({ _id: req.params.requestId, recipient: req.userId, status: "pending" });
        if (!request) return res.status(404).send("Incoming request not found");
        const [currentUser, sender] = await Promise.all([User.findById(req.userId), User.findById(request.sender)]);
        if (!currentUser.connections.some(id => id.toString() === sender._id.toString())) { currentUser.connections.push(sender._id); sender.connections.push(currentUser._id); await Promise.all([currentUser.save(), sender.save()]); }
        await request.deleteOne();
        if (req.userId.toString() !== request.sender.toString()) {
            await Notification.create({
                recipient: request.sender,
                actor: req.userId,
                type: "connection_accepted"
            });
        }
        res.json({ message: "Connection request accepted" });
    } catch (error) { console.error(error); res.status(500).send("Server error"); }
});

router.delete("/connection-requests/:requestId", verifyToken, validateObjectId("requestId"), async (req, res) => {
    try {
        const request = await ConnectionRequest.findOneAndDelete({ _id: req.params.requestId, recipient: req.userId, status: "pending" });
        if (!request) return res.status(404).send("Incoming request not found");
        res.json({ message: "Connection request rejected" });
    } catch (error) { console.error(error); res.status(500).send("Server error"); }
});

router.delete("/:userId/connection", verifyToken, validateObjectId("userId"), async (req, res) => {
    try {
        const [currentUser, targetUser] = await Promise.all([User.findById(req.userId), User.findById(req.params.userId)]);
        if (!targetUser) return res.status(404).send("User not found");
        if (!currentUser.connections.some(id => id.toString() === targetUser._id.toString())) return res.status(404).send("Connection not found");
        currentUser.connections.pull(targetUser._id); targetUser.connections.pull(currentUser._id);
        await Promise.all([currentUser.save(), targetUser.save()]);
        res.json({ message: "Connection removed" });
    } catch (error) { console.error(error); res.status(500).send("Server error"); }
});

module.exports = router;
