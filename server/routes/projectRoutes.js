const express = require("express");
const mongoose = require("mongoose");
const Project = require("../models/Project");
const Notification = require("../models/Notification");
const SavedItem = require("../models/SavedItem");
const verifyToken = require("../middleware/authMiddleware");
const validateObjectId = require("../middleware/validateObjectId");
const analyticsService = require("../services/analyticsService");

const router = express.Router();

// Helper to validate URLs
// LOW FIX #13: Added domain validation for project URLs
function validateProjectUrl(url, requireDomain = null) {
    if (!url || !url.trim()) return null;
    try {
        const parsed = new URL(url);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
            throw new Error("Invalid protocol");
        }
        if (requireDomain && !parsed.hostname.includes(requireDomain)) {
            throw new Error(`URL must be from ${requireDomain}`);
        }
        return parsed.href;
    } catch (e) {
        return false;
    }
}

// GET /api/projects - Get all projects (paginated)
router.get("/", verifyToken, async (req, res) => {
    try {
        const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);
        const skip = Math.max(parseInt(req.query.skip, 10) || 0, 0);

        const [projects, total] = await Promise.all([
            Project.find()
                .populate("owner", "name headline avatar")
                .populate("comments.user", "name avatar")
                .sort({ createdAt: -1 })
                .limit(limit)
                .skip(skip)
                .lean(),
            Project.countDocuments()
        ]);

        res.json({ projects, total, limit, skip });
    } catch (error) {
        console.error("Error fetching projects:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// GET /api/projects/:projectId - Get single project
router.get("/:projectId", verifyToken, validateObjectId("projectId"), async (req, res) => {
    try {
        const project = await Project.findById(req.params.projectId)
            .populate("owner", "name headline avatar")
            .populate("comments.user", "name avatar");

        if (!project) {
            return res.status(404).json({ error: "PROJECT_NOT_FOUND", message: "Project not found" });
        }

        // Record analytics view
        await analyticsService.recordProjectView(req.userId, project, "direct");

        res.json(project);
    } catch (error) {
        console.error("Error fetching project:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// POST /api/projects - Create project
router.post("/", verifyToken, async (req, res) => {
    try {
        const { title, description, imageUrl, tags, github, live } = req.body;

        if (!title || !title.trim() || !description || !description.trim()) {
            return res.status(400).json({ error: "REQUIRED_FIELDS", message: "Title and description are required" });
        }

        // LOW FIX #13: URL domain validation
        let githubUrl = null;
        if (github && github.trim()) {
            githubUrl = validateProjectUrl(github, "github.com");
            if (githubUrl === false) {
                return res.status(400).json({ error: "INVALID_GITHUB_URL", message: "Invalid GitHub URL format or domain" });
            }
        }

        let liveUrl = null;
        if (live && live.trim()) {
            liveUrl = validateProjectUrl(live);
            if (liveUrl === false) {
                return res.status(400).json({ error: "INVALID_LIVE_URL", message: "Invalid live URL format" });
            }
        }

        const project = await Project.create({
            owner: req.userId,
            title: title.trim(),
            description: description.trim(),
            imageUrl: imageUrl || "",
            tags: tags || [],
            github: githubUrl,
            live: liveUrl
        });

        const populatedProject = await Project.findById(project._id).populate("owner", "name headline avatar");
        res.status(201).json(populatedProject);
    } catch (error) {
        console.error("Error creating project:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// PUT /api/projects/:projectId - Edit project
router.put("/:projectId", verifyToken, validateObjectId("projectId"), async (req, res) => {
    try {
        const { title, description, imageUrl, tags, github, live } = req.body;

        const project = await Project.findById(req.params.projectId);
        if (!project) {
            return res.status(404).json({ error: "PROJECT_NOT_FOUND", message: "Project not found" });
        }

        if (project.owner.toString() !== req.userId) {
            return res.status(403).json({ error: "UNAUTHORIZED", message: "You can only edit your own projects" });
        }

        const updates = {};
        if (title !== undefined) updates.title = title.trim();
        if (description !== undefined) updates.description = description.trim();
        if (imageUrl !== undefined) updates.imageUrl = imageUrl || "";
        if (tags !== undefined) updates.tags = tags || [];

        if (github !== undefined) {
            if (github && github.trim()) {
                const githubUrl = validateProjectUrl(github, "github.com");
                if (githubUrl === false) {
                    return res.status(400).json({ error: "INVALID_GITHUB_URL", message: "Invalid GitHub URL format or domain" });
                }
                updates.github = githubUrl;
            } else {
                updates.github = null;
            }
        }

        if (live !== undefined) {
            if (live && live.trim()) {
                const liveUrl = validateProjectUrl(live);
                if (liveUrl === false) {
                    return res.status(400).json({ error: "INVALID_LIVE_URL", message: "Invalid live URL format" });
                }
                updates.live = liveUrl;
            } else {
                updates.live = null;
            }
        }

        const updated = await Project.findByIdAndUpdate(req.params.projectId, { $set: updates }, { new: true, runValidators: true }).populate("owner", "name headline avatar");

        res.json(updated);
    } catch (error) {
        console.error("Error updating project:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// DELETE /api/projects/:projectId - Delete project
router.delete("/:projectId", verifyToken, validateObjectId("projectId"), async (req, res) => {
    try {
        const project = await Project.findById(req.params.projectId);
        if (!project) {
            return res.status(404).json({ error: "PROJECT_NOT_FOUND", message: "Project not found" });
        }

        if (project.owner.toString() !== req.userId) {
            return res.status(403).json({ error: "UNAUTHORIZED", message: "You can only delete your own projects" });
        }

        await Promise.all([
            Project.deleteOne({ _id: project._id }),
            Notification.deleteMany({ relatedProject: project._id }),
            SavedItem.deleteMany({ project: project._id })
        ]);

        res.json({ message: "Project deleted successfully" });
    } catch (error) {
        console.error("Error deleting project:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// PUT /api/projects/:projectId/like - Toggle like
router.put("/:projectId/like", verifyToken, validateObjectId("projectId"), async (req, res) => {
    try {
        const project = await Project.findById(req.params.projectId);
        if (!project) {
            return res.status(404).json({ error: "PROJECT_NOT_FOUND", message: "Project not found" });
        }

        const alreadyLiked = project.likes.some(id => id.toString() === req.userId);
        if (alreadyLiked) {
            project.likes = project.likes.filter(id => id.toString() !== req.userId);
        } else {
            project.likes.push(req.userId);

            if (project.owner.toString() !== req.userId) {
                await Notification.create({
                    recipient: project.owner,
                    actor: req.userId,
                    type: "project_like",
                    relatedProject: project._id
                });
            }
        }

        await project.save();
        res.json({ liked: !alreadyLiked, likesCount: project.likes.length });
    } catch (error) {
        console.error("Error toggling like:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// POST /api/projects/:projectId/comments - Add comment
router.post("/:projectId/comments", verifyToken, validateObjectId("projectId"), async (req, res) => {
    try {
        const { text } = req.body;

        if (!text || !text.trim()) {
            return res.status(400).json({ error: "TEXT_REQUIRED", message: "Comment text is required" });
        }

        const project = await Project.findById(req.params.projectId);
        if (!project) {
            return res.status(404).json({ error: "PROJECT_NOT_FOUND", message: "Project not found" });
        }

        project.comments.push({ user: req.userId, text: text.trim() });
        await project.save();
        await project.populate("comments.user", "name avatar");

        if (project.owner.toString() !== req.userId) {
            await Notification.create({
                recipient: project.owner,
                actor: req.userId,
                type: "project_comment",
                relatedProject: project._id
            });
        }

        res.status(201).json({ message: "Comment added", comment: project.comments[project.comments.length - 1] });
    } catch (error) {
        console.error("Error adding comment:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

module.exports = router;
