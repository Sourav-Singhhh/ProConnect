const mongoose = require("mongoose");

const analyticsEventSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        eventType: {
            type: String,
            enum: ["profile_view", "search_appearance", "project_view"],
            required: true
        },
        viewer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        source: {
            type: String,
            enum: ["direct", "search", "network", "feed", "project", "unknown"],
            default: "unknown"
        },
        targetType: {
            type: String,
            enum: ["profile", "project", "search"],
            required: true
        },
        targetId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true
        },
        metadata: {
            type: String
        },
        dedupeKey: {
            type: String,
            required: true
        }
    },
    { timestamps: true }
);

// Declare explicit unique index exactly once to prevent double-declaration
analyticsEventSchema.index(
    { dedupeKey: 1 },
    { unique: true }
);

analyticsEventSchema.index({ user: 1, eventType: 1, createdAt: 1 });
analyticsEventSchema.index({ targetType: 1, targetId: 1 });

module.exports = mongoose.model("AnalyticsEvent", analyticsEventSchema);
