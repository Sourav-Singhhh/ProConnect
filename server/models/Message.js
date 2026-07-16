const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
    {
        conversation: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Conversation",
            required: true
        },
        sender: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        recipient: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        text: {
            type: String,
            required: true,
            trim: true,
            maxlength: 2000
        },
        isRead: {
            type: Boolean,
            default: false
        }
    },
    { timestamps: true }
);

// Query optimization indexes
// Supports: GET /api/conversations/:id/messages (message history sorted by createdAt asc)
messageSchema.index({ conversation: 1, createdAt: 1 });
// Supports: GET /api/conversations/unread-count and PUT /:id/read (unread message queries)
messageSchema.index({ recipient: 1, isRead: 1 });

module.exports = mongoose.model("Message", messageSchema);
