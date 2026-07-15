const mongoose = require("mongoose");

const adminAuditLogSchema = new mongoose.Schema(
    {
        admin: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        action: {
            type: String,
            enum: ["report_status_changed", "content_removed", "user_suspended", "user_restored"],
            required: true
        },
        targetType: {
            type: String,
            enum: ["user", "post", "project", "job", "report"],
            required: true
        },
        targetId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true
        },
        report: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Report"
        },
        operationStatus: {
            type: String,
            enum: ["pending", "completed", "failed"],
            default: "completed"
        },
        metadata: {
            type: mongoose.Schema.Types.Mixed
        }
    },
    { timestamps: true }
);

// Indexes
adminAuditLogSchema.index({ operationStatus: 1, createdAt: -1 });
adminAuditLogSchema.index({ admin: 1, createdAt: -1 });
adminAuditLogSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });
adminAuditLogSchema.index({ action: 1, createdAt: -1 });

module.exports = mongoose.model("AdminAuditLog", adminAuditLogSchema);
