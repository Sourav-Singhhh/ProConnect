const express = require("express");
const mongoose = require("mongoose");
const Conversation = require("../models/Conversation");
const Message = require("../models/Message");
const User = require("../models/User");
const verifyToken = require("../middleware/authMiddleware");
const validateObjectId = require("../middleware/validateObjectId");

const router = express.Router();

// GET /api/conversations - Fetch all conversations for user
// HIGH FIX #5: Added validation
router.get("/", verifyToken, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.userId)) {
            return res.status(400).json({ error: "INVALID_USER_ID", message: "Invalid user ID" });
        }

        const conversations = await Conversation.find({ participants: req.userId })
            .populate("participants", "name headline avatar")
            .populate("lastMessage")
            .sort({ updatedAt: -1 });

        res.json(conversations);
    } catch (error) {
        console.error("Error fetching conversations:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// POST /api/conversations - Create or fetch existing conversation
// MEDIUM FIX #8: Improved race condition handling with retry logic
router.post("/", verifyToken, async (req, res) => {
    try {
        const { participantId } = req.body;

        if (!participantId) {
            return res.status(400).json({ error: "PARTICIPANT_REQUIRED", message: "Participant ID is required" });
        }

        if (!mongoose.Types.ObjectId.isValid(participantId)) {
            return res.status(400).json({ error: "INVALID_PARTICIPANT_ID", message: "Invalid participant ID format" });
        }

        if (String(participantId) === String(req.userId)) {
            return res.status(400).json({ error: "CANNOT_MESSAGE_SELF", message: "You cannot message yourself" });
        }

        const participant = await User.findById(participantId);
        if (!participant) {
            return res.status(404).json({ error: "USER_NOT_FOUND", message: "Participant not found" });
        }

        const p1 = String(req.userId) < String(participantId) ? req.userId : participantId;
        const p2 = String(req.userId) < String(participantId) ? participantId : req.userId;

        let conversation = await Conversation.findOne({
            participants: { $all: [p1, p2] }
        })
            .populate("participants", "name avatar headline")
            .populate("lastMessage");

        if (!conversation) {
            try {
                conversation = await Conversation.create({ participants: [p1, p2] });
                conversation = await Conversation.findById(conversation._id)
                    .populate("participants", "name avatar headline")
                    .populate("lastMessage");
            } catch (err) {
                // MEDIUM FIX #8: Handle race condition with retry
                if (err.code === 11000) {
                    // Duplicate key error - conversation was created by another request
                    await new Promise(resolve => setTimeout(resolve, 50));
                    conversation = await Conversation.findOne({
                        participants: { $all: [p1, p2] }
                    })
                        .populate("participants", "name avatar headline")
                        .populate("lastMessage");

                    if (!conversation) {
                        throw new Error("Conversation creation race condition unresolved");
                    }
                } else {
                    throw err;
                }
            }
        }

        res.json(conversation);
    } catch (error) {
        console.error("Error creating/fetching conversation:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// GET /api/conversations/:conversationId - Get single conversation with messages
router.get("/:conversationId", verifyToken, validateObjectId("conversationId"), async (req, res) => {
    try {
        const conversation = await Conversation.findById(req.params.conversationId)
            .populate("participants", "name headline avatar")
            .populate({
                path: "lastMessage",
                populate: { path: "sender", select: "name avatar" }
            });

        if (!conversation) {
            return res.status(404).json({ error: "CONVERSATION_NOT_FOUND", message: "Conversation not found" });
        }

        if (!conversation.participants.some(p => p._id.toString() === req.userId)) {
            return res.status(403).json({ error: "UNAUTHORIZED", message: "You are not part of this conversation" });
        }

        res.json(conversation);
    } catch (error) {
        console.error("Error fetching conversation:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// POST /api/conversations/:conversationId/messages - Send message
// HIGH FIX #7: Added error handling for Socket.IO emission
router.post("/:conversationId/messages", verifyToken, validateObjectId("conversationId"), async (req, res) => {
    try {
        const { text } = req.body;

        if (!text || !text.trim()) {
            return res.status(400).json({ error: "TEXT_REQUIRED", message: "Message text is required" });
        }

        if (text.trim().length > 5000) {
            return res.status(400).json({ error: "TEXT_TOO_LONG", message: "Message cannot exceed 5000 characters" });
        }

        const conversation = await Conversation.findById(req.params.conversationId);
        if (!conversation) {
            return res.status(404).json({ error: "CONVERSATION_NOT_FOUND", message: "Conversation not found" });
        }

        if (!conversation.participants.some(p => p.toString() === req.userId)) {
            return res.status(403).json({ error: "UNAUTHORIZED", message: "You are not part of this conversation" });
        }

        const recipientId = conversation.participants.find(p => p.toString() !== req.userId);

        const message = await Message.create({
            conversation: conversation._id,
            sender: req.userId,
            recipient: recipientId,
            text: text.trim()
        });

        conversation.lastMessage = message._id;
        await conversation.save();

        // HIGH FIX #7: Socket.IO emission with proper error handling
        if (req.io && typeof req.io.to === 'function') {
            try {
                req.io.to(recipientId.toString()).emit("new_message", {
                    _id: message._id,
                    conversation: message.conversation,
                    sender: message.sender,
                    recipient: message.recipient,
                    text: message.text,
                    createdAt: message.createdAt,
                    isRead: message.isRead
                });
            } catch (socketErr) {
                // Non-blocking: message saved to DB, socket is just best-effort delivery
                console.error("Non-critical socket emission error:", socketErr.message);
            }
        }

        const populatedMessage = await Message.findById(message._id)
            .populate("sender", "name avatar")
            .populate("recipient", "name avatar");

        res.status(201).json(populatedMessage);
    } catch (error) {
        console.error("Error sending message:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// GET /api/conversations/:conversationId/messages - Fetch paginated messages
router.get("/:conversationId/messages", verifyToken, validateObjectId("conversationId"), async (req, res) => {
    try {
        const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
        const skip = Math.max(parseInt(req.query.skip, 10) || 0, 0);

        const conversation = await Conversation.findById(req.params.conversationId);
        if (!conversation) {
            return res.status(404).json({ error: "CONVERSATION_NOT_FOUND", message: "Conversation not found" });
        }

        if (!conversation.participants.some(p => p.toString() === req.userId)) {
            return res.status(403).json({ error: "UNAUTHORIZED", message: "You are not part of this conversation" });
        }

        const [messages, total] = await Promise.all([
            Message.find({ conversation: conversation._id })
                .populate("sender", "name avatar")
                .populate("recipient", "name avatar")
                .sort({ createdAt: -1 })
                .limit(limit)
                .skip(skip)
                .lean(),
            Message.countDocuments({ conversation: conversation._id })
        ]);

        res.json({ messages: messages.reverse(), total, limit, skip });
    } catch (error) {
        console.error("Error fetching messages:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// PUT /api/conversations/:conversationId/messages/:messageId/read - Mark message as read
router.put("/:conversationId/messages/:messageId/read", verifyToken, validateObjectId(["conversationId", "messageId"]), async (req, res) => {
    try {
        const message = await Message.findOneAndUpdate(
            { _id: req.params.messageId, recipient: req.userId },
            { isRead: true },
            { new: true }
        )
            .populate("sender", "name avatar")
            .populate("recipient", "name avatar");

        if (!message) {
            return res.status(404).json({ error: "MESSAGE_NOT_FOUND", message: "Message not found" });
        }

        res.json(message);
    } catch (error) {
        console.error("Error marking message as read:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

module.exports = router;
