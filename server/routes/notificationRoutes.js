const express = require("express");
const Notification = require("../models/Notification");
const verifyToken = require("../middleware/authMiddleware");
const validateObjectId = require("../middleware/validateObjectId");

const router = express.Router();

// GET /api/notifications - Fetch authenticated user's notifications
router.get("/", verifyToken, async (req, res) => {
    try {
        const notifications = await Notification.find({ recipient: req.userId })
            .populate("actor", "name headline avatar")
            .populate("relatedPost", "content")
            .populate("relatedJob", "title")
            .populate("relatedProject", "title")
            .sort({ createdAt: -1 });
        res.json(notifications);
    } catch (error) {
        console.error("Error fetching notifications:", error);
        res.status(500).send("Server error");
    }
});

// GET /api/notifications/unread-count - Fetch unread notification count
router.get("/unread-count", verifyToken, async (req, res) => {
    try {
        const count = await Notification.countDocuments({ recipient: req.userId, isRead: false });
        res.json({ count });
    } catch (error) {
        console.error("Error fetching unread count:", error);
        res.status(500).send("Server error");
    }
});

// PUT /api/notifications/mark-all-read - Mark all notifications as read
router.put("/mark-all-read", verifyToken, async (req, res) => {
    try {
        await Notification.updateMany({ recipient: req.userId, isRead: false }, { isRead: true });
        res.json({ message: "All notifications marked as read" });
    } catch (error) {
        console.error("Error marking all notifications as read:", error);
        res.status(500).send("Server error");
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
            return res.status(404).send("Notification not found");
        }
        res.json({ message: "Notification marked as read", notification });
    } catch (error) {
        console.error("Error marking notification as read:", error);
        res.status(500).send("Server error");
    }
});

module.exports = router;
