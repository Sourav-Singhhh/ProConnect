const mongoose = require("mongoose");

const reportSchema = new mongoose.Schema(
    {
        reporter: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        targetType: {
            type: String,
            enum: ["user", "post", "project", "job"],
            required: true
        },
        targetId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true
        },
        targetOwner: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        reason: {
            type: String,
            enum: ["spam", "harassment", "misinformation", "fraud", "inappropriate", "impersonation", "other"],
            required: true
        },
        details: {
            type: String,
            trim: true,
            maxlength: 1000
        },
        status: {
            type: String,
            enum: ["pending", "reviewed", "actioned", "dismissed"],
            default: "pending"
        },
        activeReportKey: {
            type: String,
            default: null
        },
        reviewedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User"
        },
        reviewedAt: {
            type: Date
        },
        resolutionNote: {
            type: String,
            trim: true,
            maxlength: 1000
        }
    },
    { timestamps: true }
);

// Unique partial index to enforce duplicate report protection for pending/reviewed states
reportSchema.index(
    { activeReportKey: 1 },
    {
        unique: true,
        partialFilterExpression: {
            activeReportKey: { $type: "string" }
        }
    }
);

reportSchema.index({ status: 1, createdAt: -1 });
reportSchema.index({ targetOwner: 1, status: 1 });

module.exports = mongoose.model("Report", reportSchema);
