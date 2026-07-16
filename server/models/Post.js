const mongoose = require("mongoose");

const commentSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        text: {
            type: String,
            required: true,
            trim: true
        }
    },
    { timestamps: true }
);

const postSchema = new mongoose.Schema(
    {
        content: {
            type: String,
            required: true,
            trim: true
        },
        image: { type: String, default: "" },
        author: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        likes: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User"
            }
        ],
        comments: {
            type: [commentSchema],
            default: []
        }
    },
    { timestamps: true }
);

// Query optimization indexes
// Supports: GET /api/posts (feed sorted by createdAt desc)
postSchema.index({ createdAt: -1 });
// Supports: User profile posts query pattern
postSchema.index({ author: 1, createdAt: -1 });

const Post = mongoose.model("Post", postSchema);
module.exports = Post;
