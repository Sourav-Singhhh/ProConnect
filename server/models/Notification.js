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
            enum: ["connection_request", "connection_accepted", "like", "comment", "job_application", "application_status"],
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
        metadata: {
            applicationStatus: {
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

module.exports = mongoose.model("Notification", notificationSchema);
