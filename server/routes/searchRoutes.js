const express = require("express");
const User = require("../models/User");
const Post = require("../models/Post");
const Project = require("../models/Project");
const Job = require("../models/Job");
const verifyToken = require("../middleware/authMiddleware");
const rateLimiter = require("../middleware/rateLimiter");

const router = express.Router();

// Rate limit: 30 search requests per minute per IP.
// Reuses existing sliding-window infrastructure; separate keyPrefix
// so search quota is independent of auth / post / message limits.
const searchLimiter = rateLimiter({
    windowMs: 60 * 1000,
    max: 30,
    keyPrefix: "search",
    message: "Too many search requests. Please wait a moment and try again."
});

// Helper to escape special regex characters safely
function escapeRegex(text) {
    if (!text) return "";
    return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&");
}

// GET /api/search
router.get("/", verifyToken, searchLimiter, async (req, res) => {
    try {
        const { q, type } = req.query;
        const trimmedQuery = q ? String(q).trim() : "";

        const results = {
            people: [],
            posts: [],
            projects: [],
            jobs: []
        };

        // Enforce search minimum query length of 2 characters
        if (trimmedQuery.length < 2) {
            return res.json(results);
        }

        const regex = new RegExp(escapeRegex(trimmedQuery), "i");
        const searchType = type || "all";

        const tasks = [];

        // 1. SEARCH PEOPLE
        if (searchType === "all" || searchType === "people") {
            tasks.push(
                User.find({
                    $or: [
                        { name: regex },
                        { headline: regex },
                        { bio: regex },
                        { skills: regex }
                    ]
                }, "-password")
                .limit(15)
                .then(data => { results.people = data; })
            );
        }

        // 2. SEARCH POSTS
        if (searchType === "all" || searchType === "posts") {
            tasks.push((async () => {
                // Find users matching name or headline to search posts by author
                const matchedUserIds = await User.find({
                    $or: [{ name: regex }, { headline: regex }]
                }).select("_id");

                const posts = await Post.find({
                    $or: [
                        { content: regex },
                        { author: { $in: matchedUserIds } }
                    ]
                })
                .populate("author", "name headline avatar")
                .populate("comments.user", "name headline avatar")
                .sort({ createdAt: -1 })
                .limit(15);

                results.posts = posts;
            })());
        }

        // 3. SEARCH PROJECTS
        if (searchType === "all" || searchType === "projects") {
            tasks.push((async () => {
                // Find users matching name to search projects by owner
                const matchedUserIds = await User.find({ name: regex }).select("_id");

                const projects = await Project.find({
                    $or: [
                        { title: regex },
                        { description: regex },
                        { technologies: regex },
                        { owner: { $in: matchedUserIds } }
                    ]
                })
                .populate("owner", "name headline avatar")
                .populate("comments.user", "name headline avatar")
                .sort({ createdAt: -1 })
                .limit(15);

                results.projects = projects;
            })());
        }

        // 4. SEARCH JOBS (Only Open jobs returned in global discovery)
        if (searchType === "all" || searchType === "jobs") {
            tasks.push(
                Job.find({
                    status: "Open",
                    $or: [
                        { title: regex },
                        { company: regex },
                        { location: regex },
                        { skills: regex },
                        { description: regex }
                    ]
                })
                .populate("creator", "name avatar headline")
                .sort({ createdAt: -1 })
                .limit(15)
                .then(data => { results.jobs = data; })
            );
        }

        await Promise.all(tasks);
        res.json(results);
    } catch (error) {
        console.error("Global search error:", error);
        res.status(500).send("Server error");
    }
});

module.exports = router;
