const express = require("express");
const Post = require("../models/Post");
const Notification = require("../models/Notification");
const SavedItem = require("../models/SavedItem");
const verifyToken = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/", verifyToken, async (req, res) => {
    try {
        const { content, image } = req.body;
        if (!content || !content.trim()) {
            return res.status(400).send("Post content is required");
        }

        const newPost = new Post({ content, image: image || "", author: req.userId });
        await newPost.save();
        await newPost.populate("author", "name headline");

        res.status(201).json({ message: "Post created successfully", post: newPost });
    } catch (error) {
        console.error(error);
        res.status(500).send("Server error");
    }
});

router.get("/", verifyToken, async (req, res) => {
    try {
        const posts = await Post.find()
            .populate("author", "name headline")
            .populate("comments.user", "name headline")
            .sort({ createdAt: -1 });
        res.json(posts);
    } catch (error) {
        console.error(error);
        res.status(500).send("Server error");
    }
});

router.put("/:postId/like", verifyToken, async (req, res) => {
    try {
        const post = await Post.findById(req.params.postId);
        if (!post) return res.status(404).send("Post not found");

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
        res.status(500).send("Server error");
    }
});

router.post("/:postId/comments", verifyToken, async (req, res) => {
    try {
        const { text } = req.body;
        if (!text || !text.trim()) return res.status(400).send("Comment is required");

        const post = await Post.findById(req.params.postId);
        if (!post) return res.status(404).send("Post not found");

        post.comments.push({ user: req.userId, text });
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
        res.status(500).send("Server error");
    }
});

router.put("/:postId", verifyToken, async (req, res) => {
    try {
        const { content, image } = req.body;
        if (!content || !content.trim()) {
            return res.status(400).send("Post content is required");
        }

        const post = await Post.findById(req.params.postId);
        if (!post) return res.status(404).send("Post not found");
        if (post.author.toString() !== req.userId) {
            return res.status(403).send("You can only edit your own posts");
        }

        post.content = content.trim();
        if (image !== undefined) post.image = image || "";
        await post.save();
        await post.populate("author", "name headline");
        res.json({ message: "Post updated successfully", post });
    } catch (error) {
        console.error(error);
        res.status(500).send("Server error");
    }
});

router.delete("/:postId", verifyToken, async (req, res) => {
    try {
        const post = await Post.findById(req.params.postId);
        if (!post) return res.status(404).send("Post not found");
        if (post.author.toString() !== req.userId) {
            return res.status(403).send("You can only delete your own posts");
        }

        await Post.deleteOne({ _id: post._id });
        await Promise.all([
            SavedItem.deleteMany({ post: post._id }),
            Notification.deleteMany({ relatedPost: post._id })
        ]);
        res.json({ message: "Post deleted successfully" });
    } catch (error) {
        console.error(error);
        res.status(500).send("Server error");
    }
});

module.exports = router;
