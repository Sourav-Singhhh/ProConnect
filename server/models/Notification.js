const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
    {
        recipient: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        actor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        type: {
            type: String,
            enum: ["connection_request", "connection_accepted", "like", "comment", "job_application", "application_status", "project_like", "project_comment", "endorsement", "recommendation_request", "recommendation_completed"],
            required: true
        },
        relatedPost: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Post"
        },
        relatedJob: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Job"
        },
        relatedProject: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Project"
        },
        relatedEndorsement: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "SkillEndorsement"
        },
        metadata: {
            applicationStatus: {
                type: String
            },
            skillName: {
                type: String
            }
        },
        isRead: {
            type: Boolean,
            default: false
        }
    },
    { timestamps: true }
);

// Query optimization indexes
// Supports: GET /api/notifications (notification feed sorted by createdAt desc)
notificationSchema.index({ recipient: 1, createdAt: -1 });
// Supports: GET /api/notifications/unread-count and PUT /mark-all-read
notificationSchema.index({ recipient: 1, isRead: 1 });

module.exports = mongoose.model("Notification", notificationSchema);
