const express = require("express");
const Project = require("../models/Project");
const Notification = require("../models/Notification");
const SavedItem = require("../models/SavedItem");
const verifyToken = require("../middleware/authMiddleware");
const validateObjectId = require("../middleware/validateObjectId");
const AnalyticsEvent = require("../models/AnalyticsEvent");
const analyticsService = require("../services/analyticsService");
const { validateBase64Image } = require("../utils/imageValidation");


const router = express.Router();

// GET /api/projects/user/:userId
router.get("/user/:userId", verifyToken, validateObjectId("userId"), async (req, res) => {
    try {
        const projects = await Project.find({ owner: req.params.userId })
            .populate("owner", "name headline avatar")
            .populate("comments.user", "name headline avatar")
            .sort({ createdAt: -1 });
        res.json(projects);
    } catch (error) {
        console.error("Error fetching user projects:", error);
        res.status(500).send("Server error");
    }
});

// GET /api/projects/:projectId
router.get("/:projectId", verifyToken, validateObjectId("projectId"), async (req, res) => {
    try {
        const project = await Project.findById(req.params.projectId)
            .populate("owner", "name headline avatar")
            .populate("comments.user", "name headline avatar");
        if (!project) {
            return res.status(404).send("Project not found");
        }

        // Record project view asynchronously and non-critically
        analyticsService.recordProjectView(req.userId, project, req.query.source).catch(err => {
            console.error("Non-critical project view analytics error:", err);
        });

        res.json(project);
    } catch (error) {
        console.error("Error fetching project:", error);
        res.status(500).send("Server error");
    }
});

// POST /api/projects
router.post("/", verifyToken, async (req, res) => {
    try {
        const { title, description, technologies, githubUrl, liveUrl, image } = req.body;

        if (!title || !title.trim()) {
            return res.status(400).send("Title is required");
        }
        if (title.trim().length > 120) {
            return res.status(400).send("Title cannot exceed 120 characters");
        }
        if (!description || !description.trim()) {
            return res.status(400).send("Description is required");
        }
        if (description.trim().length > 3000) {
            return res.status(400).send("Description cannot exceed 3000 characters");
        }

        try {
            validateBase64Image(image);
        } catch (validationError) {
            return res.status(400).send(validationError.message);
        }

        // Validate URLs
        if (githubUrl && githubUrl.trim()) {
            try {
                const parsed = new URL(githubUrl);
                if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error();
            } catch (_) {
                return res.status(400).send("Invalid GitHub URL. Must start with http:// or https://");
            }
        }
        if (liveUrl && liveUrl.trim()) {
            try {
                const parsed = new URL(liveUrl);
                if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error();
            } catch (_) {
                return res.status(400).send("Invalid Live Demo URL. Must start with http:// or https://");
            }
        }

        // Process technologies as an array of trimmed strings
        let techArray = [];
        if (Array.isArray(technologies)) {
            techArray = technologies.map(t => String(t).trim()).filter(Boolean);
        } else if (typeof technologies === "string") {
            techArray = technologies.split(",").map(t => t.trim()).filter(Boolean);
        }

        const project = new Project({
            owner: req.userId,
            title: title.trim(),
            description: description.trim(),
            technologies: techArray,
            githubUrl: (githubUrl || "").trim(),
            liveUrl: (liveUrl || "").trim(),
            image: image || ""
        });

        await project.save();
        await project.populate("owner", "name headline avatar");
        res.status(201).json({ message: "Project created successfully", project });
    } catch (error) {
        console.error("Error creating project:", error);
        res.status(500).send("Server error");
    }
});

// PUT /api/projects/:projectId
router.put("/:projectId", verifyToken, validateObjectId("projectId"), async (req, res) => {
    try {
        const project = await Project.findById(req.params.projectId);
        if (!project) {
            return res.status(404).send("Project not found");
        }
        if (project.owner.toString() !== req.userId) {
            return res.status(403).send("You can only edit your own projects");
        }

        const { title, description, technologies, githubUrl, liveUrl, image } = req.body;

        if (title !== undefined) {
            if (!title || !title.trim()) {
                return res.status(400).send("Title is required");
            }
            if (title.trim().length > 120) {
                return res.status(400).send("Title cannot exceed 120 characters");
            }
            project.title = title.trim();
        }

        if (description !== undefined) {
            if (!description || !description.trim()) {
                return res.status(400).send("Description is required");
            }
            if (description.trim().length > 3000) {
                return res.status(400).send("Description cannot exceed 3000 characters");
            }
            project.description = description.trim();
        }

        try {
            if (image !== undefined) validateBase64Image(image);
        } catch (validationError) {
            return res.status(400).send(validationError.message);
        }

        // Validate URLs
        if (githubUrl !== undefined && githubUrl && githubUrl.trim()) {
            try {
                const parsed = new URL(githubUrl);
                if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error();
            } catch (_) {
                return res.status(400).send("Invalid GitHub URL. Must start with http:// or https://");
            }
        }
        if (liveUrl !== undefined && liveUrl && liveUrl.trim()) {
            try {
                const parsed = new URL(liveUrl);
                if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error();
            } catch (_) {
                return res.status(400).send("Invalid Live Demo URL. Must start with http:// or https://");
            }
        }

        if (technologies !== undefined) {
            let techArray = [];
            if (Array.isArray(technologies)) {
                techArray = technologies.map(t => String(t).trim()).filter(Boolean);
            } else if (typeof technologies === "string") {
                techArray = technologies.split(",").map(t => t.trim()).filter(Boolean);
            }
            project.technologies = techArray;
        }

        if (githubUrl !== undefined) project.githubUrl = (githubUrl || "").trim();
        if (liveUrl !== undefined) project.liveUrl = (liveUrl || "").trim();
        if (image !== undefined) project.image = image || "";

        await project.save();
        await project.populate("owner", "name headline avatar");
        await project.populate("comments.user", "name headline avatar");
        res.json({ message: "Project updated successfully", project });
    } catch (error) {
        console.error("Error updating project:", error);
        res.status(500).send("Server error");
    }
});

// DELETE /api/projects/:projectId
router.delete("/:projectId", verifyToken, validateObjectId("projectId"), async (req, res) => {
    try {
        const project = await Project.findById(req.params.projectId);
        if (!project) {
            return res.status(404).send("Project not found");
        }
        if (project.owner.toString() !== req.userId) {
            return res.status(403).send("You can only delete your own projects");
        }

        await Project.deleteOne({ _id: project._id });
        // Cascading delete for related notifications, bookmarks, and scoped analytics events
        await Promise.all([
            Notification.deleteMany({ relatedProject: project._id }),
            SavedItem.deleteMany({ project: project._id }),
            AnalyticsEvent.deleteMany({
                eventType: "project_view",
                targetType: "project",
                targetId: project._id
            })
        ]).catch(err => {
            console.error("Project analytics or relation cleanup failed:", err);
        });

        res.json({ message: "Project deleted successfully" });
    } catch (error) {
        console.error("Error deleting project:", error);
        res.status(500).send("Server error");
    }
});

// PUT /api/projects/:projectId/like
router.put("/:projectId/like", verifyToken, validateObjectId("projectId"), async (req, res) => {
    try {
        const project = await Project.findById(req.params.projectId);
        if (!project) {
            return res.status(404).send("Project not found");
        }

        const alreadyLiked = project.likes.some(id => id.toString() === req.userId);
        if (alreadyLiked) {
            project.likes = project.likes.filter(id => id.toString() !== req.userId);
        } else {
            project.likes.push(req.userId);
        }

        await project.save();

        // Create notification ONLY when a like is newly ADDED, and the owner is not self
        if (!alreadyLiked && project.owner.toString() !== req.userId) {
            await Notification.create({
                recipient: project.owner,
                actor: req.userId,
                type: "project_like",
                relatedProject: project._id
            });
        }

        res.json({ liked: !alreadyLiked, likesCount: project.likes.length, likes: project.likes });
    } catch (error) {
        console.error("Error toggling like:", error);
        res.status(500).send("Server error");
    }
});

// POST /api/projects/:projectId/comments
router.post("/:projectId/comments", verifyToken, validateObjectId("projectId"), async (req, res) => {
    try {
        const { text } = req.body;
        if (!text || !text.trim()) {
            return res.status(400).send("Comment text is required");
        }
        if (text.trim().length > 1000) {
            return res.status(400).send("Comment text cannot exceed 1000 characters");
        }

        const project = await Project.findById(req.params.projectId);
        if (!project) {
            return res.status(404).send("Project not found");
        }

        project.comments.push({ user: req.userId, text: text.trim() });
        await project.save();
        await project.populate("comments.user", "name headline avatar");

        // Dispatch comment notification if commenter is not self
        if (project.owner.toString() !== req.userId) {
            await Notification.create({
                recipient: project.owner,
                actor: req.userId,
                type: "project_comment",
                relatedProject: project._id
            });
        }

        res.status(201).json({
            message: "Comment added successfully",
            comment: project.comments[project.comments.length - 1]
        });
    } catch (error) {
        console.error("Error adding comment:", error);
        res.status(500).send("Server error");
    }
});

// DELETE /api/projects/:projectId/comments/:commentId
router.delete("/:projectId/comments/:commentId", verifyToken, validateObjectId(["projectId", "commentId"]), async (req, res) => {
    try {
        const project = await Project.findById(req.params.projectId);
        if (!project) {
            return res.status(404).send("Project not found");
        }

        const comment = project.comments.id(req.params.commentId);
        if (!comment) {
            return res.status(404).send("Comment not found");
        }

        // Allow comment author OR project owner to delete the comment
        if (comment.user.toString() !== req.userId && project.owner.toString() !== req.userId) {
            return res.status(403).send("You are not authorized to delete this comment");
        }

        comment.deleteOne();
        await project.save();

        res.json({ message: "Comment deleted successfully" });
    } catch (error) {
        console.error("Error deleting comment:", error);
        res.status(500).send("Server error");
    }
});

module.exports = router;
