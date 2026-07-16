const express = require("express");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const User = require("../models/User");
const verifyToken = require("../middleware/authMiddleware");
const rateLimiter = require("../middleware/rateLimiter");
const validateObjectId = require("../middleware/validateObjectId");

const router = express.Router();

// Light message limiter: 60 messages per minute per IP
const messageSendLimiter = rateLimiter({
    windowMs: 60 * 1000,
    max: 60,
    message: "Message rate limit exceeded. Please wait a moment.",
    keyPrefix: "send_message"
});

// GET /api/conversations/unread-count - Fetch total unread message count
router.get("/unread-count", verifyToken, async (req, res) => {
    try {
        const count = await Message.countDocuments({ recipient: req.userId, isRead: false });
        res.json({ count });
    } catch (error) {
        console.error("Error fetching unread messages count:", error);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// GET /api/conversations - Get current user's conversations
router.get("/", verifyToken, async (req, res) => {
    try {
        const conversations = await Conversation.find({ participants: req.userId })
            .populate("participants", "name avatar headline")
            .populate({
                path: "lastMessage",
                populate: { path: "sender", select: "name" }
            })
            .sort({ updatedAt: -1 })
            .lean(); // Query Optimization: read-only query
        res.json(conversations);
    } catch (error) {
        console.error("Error fetching conversations:", error);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// POST /api/conversations - Get or create a conversation with a connected user
router.post("/", verifyToken, validateObjectId("recipientId"), async (req, res) => {
    try {
        const { recipientId } = req.body;
        if (!recipientId) {
            return res.status(400).json({ error: "BAD_REQUEST", message: "Recipient ID is required" });
        }

        if (recipientId.toString() === req.userId.toString()) {
            return res.status(400).json({ error: "BAD_REQUEST", message: "You cannot create a conversation with yourself" });
        }

        // Verify that the users are connected
        const currentUser = await User.findById(req.userId);
        if (!currentUser) {
            return res.status(404).json({ error: "USER_NOT_FOUND", message: "Current user not found" });
        }

        const isConnected = currentUser.connections.some(id => id.toString() === recipientId.toString());
        if (!isConnected) {
            return res.status(403).json({ error: "FORBIDDEN", message: "You can only message connected users" });
        }

        // Normalize participants by sorting their IDs
        const p1 = req.userId.toString() < recipientId.toString() ? req.userId : recipientId;
        const p2 = req.userId.toString() < recipientId.toString() ? recipientId : req.userId;

        // Try to find existing conversation
        let conversation = await Conversation.findOne({ participants: [p1, p2] })
            .populate("participants", "name avatar headline")
            .populate("lastMessage");

        if (!conversation) {
            // Create new conversation
            try {
                conversation = await Conversation.create({ participants: [p1, p2] });
                conversation = await Conversation.findById(conversation._id).populate("participants", "name avatar headline");
            } catch (err) {
                // Handle rare race condition where unique index fails
                if (err.code === 11000) {
                    conversation = await Conversation.findOne({ participants: [p1, p2] })
                        .populate("participants", "name avatar headline")
                        .populate("lastMessage");
                } else {
                    throw err;
                }
            }
        }

        res.json(conversation);
    } catch (error) {
        console.error("Error creating/fetching conversation:", error);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// GET /api/conversations/:conversationId/messages - Get messages for an authorized conversation
router.get("/:conversationId/messages", verifyToken, validateObjectId("conversationId"), async (req, res) => {
    try {
        const conversation = await Conversation.findById(req.params.conversationId).lean();
        if (!conversation) {
            return res.status(404).json({ error: "CONVERSATION_NOT_FOUND", message: "Conversation not found" });
        }

        // Verify membership
        const isParticipant = conversation.participants.some(id => id.toString() === req.userId.toString());
        if (!isParticipant) {
            return res.status(403).json({ error: "FORBIDDEN", message: "Unauthorized access to this conversation" });
        }

        const messages = await Message.find({ conversation: req.params.conversationId })
            .sort({ createdAt: 1 })
            .lean(); // Query Optimization: read-only query
        res.json(messages);
    } catch (error) {
        console.error("Error fetching messages:", error);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// POST /api/conversations/:conversationId/messages - Send a message
router.post("/:conversationId/messages", verifyToken, validateObjectId("conversationId"), messageSendLimiter, async (req, res) => {
    try {
        const { text } = req.body;
        if (!text || !text.trim()) {
            return res.status(400).json({ error: "BAD_REQUEST", message: "Message text cannot be empty" });
        }
        if (text.length > 2000) {
            return res.status(400).json({ error: "BAD_REQUEST", message: "Message exceeds the 2000 character limit" });
        }

        const conversation = await Conversation.findById(req.params.conversationId);
        if (!conversation) {
            return res.status(404).json({ error: "CONVERSATION_NOT_FOUND", message: "Conversation not found" });
        }

        // Verify membership
        const isParticipant = conversation.participants.some(id => id.toString() === req.userId.toString());
        if (!isParticipant) {
            return res.status(403).json({ error: "FORBIDDEN", message: "Unauthorized access to this conversation" });
        }

        // Identify the recipient
        const recipientId = conversation.participants.find(id => id.toString() !== req.userId.toString());

        // Re-verify that users are still connected
        const currentUser = await User.findById(req.userId);
        const isConnected = currentUser.connections.some(id => id.toString() === recipientId.toString());
        if (!isConnected) {
            return res.status(403).json({ error: "FORBIDDEN", message: "You can only message connected users" });
        }

        // Create message
        const message = new Message({
            conversation: conversation._id,
            sender: req.userId,
            recipient: recipientId,
            text: text.trim()
        });

        await message.save();

        // Update conversation's lastMessage reference
        conversation.lastMessage = message._id;
        await conversation.save();

        // Emit through Socket.IO (if initialized and active)
        if (req.io) {
            req.io.to(recipientId.toString()).emit("new_message", message);
        }

        res.status(201).json(message);
    } catch (error) {
        console.error("Error sending message:", error);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// PUT /api/conversations/:conversationId/read - Mark messages as read
router.put("/:conversationId/read", verifyToken, validateObjectId("conversationId"), async (req, res) => {
    try {
        const conversation = await Conversation.findById(req.params.conversationId);
        if (!conversation) {
            return res.status(404).json({ error: "CONVERSATION_NOT_FOUND", message: "Conversation not found" });
        }

        // Verify membership
        const isParticipant = conversation.participants.some(id => id.toString() === req.userId.toString());
        if (!isParticipant) {
            return res.status(403).json({ error: "FORBIDDEN", message: "Unauthorized access to this conversation" });
        }

        // Mark only received messages as read
        await Message.updateMany(
            { conversation: conversation._id, recipient: req.userId, isRead: false },
            { isRead: true }
        );

        res.json({ message: "Messages marked as read" });
    } catch (error) {
        console.error("Error marking messages as read:", error);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

module.exports = router;
