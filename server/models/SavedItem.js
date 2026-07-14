const mongoose = require("mongoose");

const savedItemSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        itemType: {
            type: String,
            enum: ["post", "project", "job"],
            required: true
        },
        post: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Post"
        },
        project: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Project"
        },
        job: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Job"
        }
    },
    { timestamps: true }
);

// Validate hook to check itemType references
savedItemSchema.pre("validate", function() {
    if (this.itemType === "post" && !this.post) {
        throw new Error("Saved item of type post must reference a post");
    }
    if (this.itemType === "project" && !this.project) {
        throw new Error("Saved item of type project must reference a project");
    }
    if (this.itemType === "job" && !this.job) {
        throw new Error("Saved item of type job must reference a job");
    }

    const setRefsCount = [this.post, this.project, this.job].filter(Boolean).length;
    if (setRefsCount !== 1) {
        throw new Error("Saved item must reference exactly one item");
    }
});

// Partial compound unique indexes for duplicate prevention
savedItemSchema.index(
    { user: 1, post: 1 },
    { unique: true, partialFilterExpression: { post: { $exists: true } } }
);
savedItemSchema.index(
    { user: 1, project: 1 },
    { unique: true, partialFilterExpression: { project: { $exists: true } } }
);
savedItemSchema.index(
    { user: 1, job: 1 },
    { unique: true, partialFilterExpression: { job: { $exists: true } } }
);

module.exports = mongoose.model("SavedItem", savedItemSchema);
