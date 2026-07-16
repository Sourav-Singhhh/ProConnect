const express = require("express");
const Post = require("../models/Post");
const Notification = require("../models/Notification");
const SavedItem = require("../models/SavedItem");
const verifyToken = require("../middleware/authMiddleware");
const rateLimiter = require("../middleware/rateLimiter");
const validateObjectId = require("../middleware/validateObjectId");
const { validateBase64Image } = require("../utils/imageValidation");

const router = express.Router();

const postCreationLimiter = rateLimiter({
    windowMs: 60 * 1000,
    max: 10,
    message: "Too many posts created. Please try again in a minute.",
    keyPrefix: "create_post"
});

const postActionLimiter = rateLimiter({
    windowMs: 60 * 1000,
    max: 20,
    message: "Too many actions performed on posts. Please try again in a minute.",
    keyPrefix: "action_post"
});

router.post("/", verifyToken, postCreationLimiter, async (req, res) => {
    try {
        const { content, image } = req.body;
        if (!content || !content.trim()) {
            return res.status(400).json({ error: "BAD_REQUEST", message: "Post content is required" });
        }
        if (content.length > 5000) {
            return res.status(400).json({ error: "BAD_REQUEST", message: "Post content cannot exceed 5000 characters" });
        }

        // Validate image before writing to MongoDB
        if (image) {
            try {
                validateBase64Image(image);
            } catch (err) {
                return res.status(400).json({ error: "INVALID_IMAGE", message: err.message });
            }
        }

        const normalizedContent = content.trim().replace(/[ \t]+/g, " ");
        const newPost = new Post({ content: normalizedContent, image: image || "", author: req.userId });
        await newPost.save();
        await newPost.populate("author", "name headline");

        res.status(201).json({ message: "Post created successfully", post: newPost });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

router.get("/", verifyToken, async (req, res) => {
    try {
        const posts = await Post.find()
            .populate("author", "name headline")
            .populate("comments.user", "name headline")
            .sort({ createdAt: -1 })
            .lean(); // Query Optimization: read-only query
        res.json(posts);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

router.put("/:postId/like", verifyToken, validateObjectId("postId"), postActionLimiter, async (req, res) => {
    try {
        const post = await Post.findById(req.params.postId);
        if (!post) return res.status(404).json({ error: "POST_NOT_FOUND", message: "Post not found" });

        const alreadyLiked = post.likes.some((id) => id.toString() === req.userId);
        if (alreadyLiked) {
            post.likes = post.likes.filter((id) => id.toString() !== req.userId);
        } else {
            post.likes.push(req.userId);
        }

        await post.save();
        if (!alreadyLiked && post.author.toString() !== req.userId) {
            await Notification.create({
                recipient: post.author,
                actor: req.userId,
                type: "like",
                relatedPost: post._id
            });
        }
        res.json({ liked: !alreadyLiked, likesCount: post.likes.length, likes: post.likes });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

router.post("/:postId/comments", verifyToken, validateObjectId("postId"), postActionLimiter, async (req, res) => {
    try {
        const { text } = req.body;
        if (!text || !text.trim()) return res.status(400).json({ error: "BAD_REQUEST", message: "Comment is required" });
        if (text.length > 1000) return res.status(400).json({ error: "BAD_REQUEST", message: "Comment cannot exceed 1000 characters" });

        const normalizedComment = text.trim().replace(/[ \t]+/g, " ");

        const post = await Post.findById(req.params.postId);
        if (!post) return res.status(404).json({ error: "POST_NOT_FOUND", message: "Post not found" });

        post.comments.push({ user: req.userId, text: normalizedComment });
        await post.save();
        await post.populate("comments.user", "name headline");
        if (post.author.toString() !== req.userId) {
            await Notification.create({
                recipient: post.author,
                actor: req.userId,
                type: "comment",
                relatedPost: post._id
            });
        }
        res.status(201).json({
            message: "Comment added successfully",
            comment: post.comments[post.comments.length - 1]
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

router.put("/:postId", verifyToken, validateObjectId("postId"), async (req, res) => {
    try {
        const { content, image } = req.body;
        if (!content || !content.trim()) {
            return res.status(400).json({ error: "BAD_REQUEST", message: "Post content is required" });
        }
        if (content.length > 5000) {
            return res.status(400).json({ error: "BAD_REQUEST", message: "Post content cannot exceed 5000 characters" });
        }

        // Validate image before writing to MongoDB
        if (image) {
            try {
                validateBase64Image(image);
            } catch (err) {
                return res.status(400).json({ error: "INVALID_IMAGE", message: err.message });
            }
        }

        const post = await Post.findById(req.params.postId);
        if (!post) return res.status(404).json({ error: "POST_NOT_FOUND", message: "Post not found" });
        if (post.author.toString() !== req.userId) {
            return res.status(403).json({ error: "FORBIDDEN", message: "You can only edit your own posts" });
        }

        const normalizedContent = content.trim().replace(/[ \t]+/g, " ");
        post.content = normalizedContent;
        if (image !== undefined) post.image = image || "";
        await post.save();
        await post.populate("author", "name headline");
        res.json({ message: "Post updated successfully", post });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

router.delete("/:postId", verifyToken, validateObjectId("postId"), async (req, res) => {
    try {
        const post = await Post.findById(req.params.postId);
        if (!post) return res.status(404).json({ error: "POST_NOT_FOUND", message: "Post not found" });
        if (post.author.toString() !== req.userId) {
            return res.status(403).json({ error: "FORBIDDEN", message: "You can only delete your own posts" });
        }

        await Post.deleteOne({ _id: post._id });
        await Promise.all([
            SavedItem.deleteMany({ post: post._id }),
            Notification.deleteMany({ relatedPost: post._id })
        ]);
        res.json({ message: "Post deleted successfully" });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

module.exports = router;
