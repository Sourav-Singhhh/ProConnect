const express = require("express");
const mongoose = require("mongoose");
const Notification = require("../models/Notification");
const verifyToken = require("../middleware/authMiddleware");
const validateObjectId = require("../middleware/validateObjectId");

const router = express.Router();

// GET /api/notifications - Fetch authenticated user's notifications
// HIGH FIX #5 & #6: Added validation + defensive checks
router.get("/", verifyToken, async (req, res) => {
    try {
        // Defensive validation: verify req.userId is valid ObjectId
        // (verifyToken already sets it, but defensive programming)
        if (!mongoose.Types.ObjectId.isValid(req.userId)) {
            return res.status(400).json({ error: "INVALID_USER_ID", message: "Invalid user ID" });
        }

        const notifications = await Notification.find({ recipient: req.userId })
            .populate("actor", "name headline avatar")
            .populate("relatedPost", "content")
            .populate("relatedJob", "title")
            .populate("relatedProject", "title")
            .sort({ createdAt: -1 });
        res.json(notifications);
    } catch (error) {
        console.error("Error fetching notifications:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// GET /api/notifications/unread-count - Fetch unread notification count
// HIGH FIX #5: Added validation
router.get("/unread-count", verifyToken, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.userId)) {
            return res.status(400).json({ error: "INVALID_USER_ID", message: "Invalid user ID" });
        }

        const count = await Notification.countDocuments({ recipient: req.userId, isRead: false });
        res.json({ count });
    } catch (error) {
        console.error("Error fetching unread count:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// PUT /api/notifications/mark-all-read - Mark all notifications as read
router.put("/mark-all-read", verifyToken, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.userId)) {
            return res.status(400).json({ error: "INVALID_USER_ID", message: "Invalid user ID" });
        }

        await Notification.updateMany({ recipient: req.userId, isRead: false }, { isRead: true });
        res.json({ message: "All notifications marked as read" });
    } catch (error) {
        console.error("Error marking all notifications as read:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// PUT /api/notifications/:notificationId/read - Mark one notification as read
router.put("/:notificationId/read", verifyToken, validateObjectId("notificationId"), async (req, res) => {
    try {
        const notification = await Notification.findOneAndUpdate(
            { _id: req.params.notificationId, recipient: req.userId },
            { isRead: true },
            { new: true }
        );
        if (!notification) {
            return res.status(404).json({ error: "NOTIFICATION_NOT_FOUND", message: "Notification not found" });
        }
        res.json({ message: "Notification marked as read", notification });
    } catch (error) {
        console.error("Error marking notification as read:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

module.exports = router;
