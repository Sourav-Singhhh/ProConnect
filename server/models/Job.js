const mongoose = require("mongoose");

const jobSchema = new mongoose.Schema(
    {
        creator: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        title: {
            type: String,
            required: true,
            trim: true
        },
        company: {
            type: String,
            required: true,
            trim: true
        },
        location: {
            type: String,
            required: true,
            trim: true
        },
        workplaceType: {
            type: String,
            enum: ["On-site", "Hybrid", "Remote"],
            required: true
        },
        employmentType: {
            type: String,
            enum: ["Full-time", "Part-time", "Internship", "Contract"],
            required: true
        },
        description: {
            type: String,
            required: true,
            trim: true,
            maxlength: 5000
        },
        skills: {
            type: [String],
            required: true,
            default: []
        },
        applicationDeadline: {
            type: Date
        },
        status: {
            type: String,
            enum: ["Open", "Closed"],
            default: "Open"
        }
    },
    { timestamps: true }
);

// Query optimization indexes
// Supports: GET /api/jobs (job discovery with status filter, default "Open")
jobSchema.index({ status: 1, createdAt: -1 });
// Supports: GET /api/jobs/created (user's own job listings)
jobSchema.index({ creator: 1, createdAt: -1 });

module.exports = mongoose.model("Job", jobSchema);
