const mongoose = require("mongoose");

const jobApplicationSchema = new mongoose.Schema(
    {
        job: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Job",
            required: true
        },
        applicant: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        status: {
            type: String,
            enum: ["Applied", "Reviewing", "Shortlisted", "Rejected"],
            default: "Applied"
        },
        coverNote: {
            type: String,
            trim: true
        }
    },
    { timestamps: true }
);

// Prevent duplicate applications for the same job by the same user
jobApplicationSchema.index({ job: 1, applicant: 1 }, { unique: true });

module.exports = mongoose.model("JobApplication", jobApplicationSchema);
