const express = require("express");
const mongoose = require("mongoose");
const SavedItem = require("../models/SavedItem");
const Post = require("../models/Post");
const Project = require("../models/Project");
const Job = require("../models/Job");
const verifyToken = require("../middleware/authMiddleware");

const router = express.Router();

// Helper to validate ObjectId format
function isValidObjectId(id) {
    return mongoose.Types.ObjectId.isValid(id);
}

// GET /api/saved - Retrieve grouped saved items
router.get("/", verifyToken, async (req, res) => {
    try {
        const savedItems = await SavedItem.find({ user: req.userId })
            .populate({
                path: "post",
                populate: { path: "author", select: "name headline avatar" }
            })
            .populate({
                path: "project",
                populate: { path: "owner", select: "name headline avatar" }
            })
            .populate({
                path: "job",
                populate: { path: "creator", select: "name headline avatar" }
            });

        const grouped = {
            posts: [],
            projects: [],
            jobs: []
        };

        savedItems.forEach(item => {
            if (item.itemType === "post" && item.post) {
                grouped.posts.push(item.post);
            } else if (item.itemType === "project" && item.project) {
                grouped.projects.push(item.project);
            } else if (item.itemType === "job" && item.job) {
                grouped.jobs.push(item.job);
            }
        });

        res.json(grouped);
    } catch (error) {
        console.error("Fetch saved items error:", error);
        res.status(500).send("Server error");
    }
});

// POST /api/saved - Bookmark a content item
router.post("/", verifyToken, async (req, res) => {
    try {
        const { itemType, itemId } = req.body;

        // 1. Validate itemType values
        if (!["post", "project", "job"].includes(itemType)) {
            return res.status(400).send("Invalid itemType. Must be 'post', 'project' or 'job'");
        }

        // 2. Validate MongoDB ObjectId format
        if (!itemId || !isValidObjectId(itemId)) {
            return res.status(400).send("Invalid itemId format");
        }

        // 3. Verify referenced content exists
        let exists = false;
        if (itemType === "post") {
            exists = await Post.exists({ _id: itemId });
        } else if (itemType === "project") {
            exists = await Project.exists({ _id: itemId });
        } else if (itemType === "job") {
            exists = await Job.exists({ _id: itemId });
        }

        if (!exists) {
            return res.status(404).send(`${itemType} not found`);
        }

        // 4. Application-level duplicate check
        const query = {
            user: req.userId,
            itemType,
            [itemType]: itemId
        };

        const existing = await SavedItem.findOne(query);
        if (existing) {
            return res.status(409).json({ message: "Item already saved" });
        }

        // 5. Create and save new bookmark
        const savedItem = new SavedItem({
            user: req.userId,
            itemType,
            [itemType]: itemId
        });

        await savedItem.save();
        res.status(201).json({ message: "Item saved successfully", savedItem });
    } catch (error) {
        console.error("Save item error:", error);
        res.status(500).send("Server error");
    }
});

// DELETE /api/saved/:itemType/:itemId - Remove a bookmark
router.delete("/:itemType/:itemId", verifyToken, async (req, res) => {
    try {
        const { itemType, itemId } = req.params;

        if (!["post", "project", "job"].includes(itemType)) {
            return res.status(400).send("Invalid itemType");
        }

        if (!isValidObjectId(itemId)) {
            return res.status(400).send("Invalid itemId format");
        }

        const deleteQuery = {
            user: req.userId,
            itemType,
            [itemType]: itemId
        };

        const result = await SavedItem.deleteOne(deleteQuery);
        if (result.deletedCount === 0) {
            return res.status(404).send("Saved item record not found");
        }

        res.json({ message: "Item removed from saved successfully" });
    } catch (error) {
        console.error("Remove saved item error:", error);
        res.status(500).send("Server error");
    }
});

// GET /api/saved/check/:itemType/:itemId - Check if a bookmark exists
router.get("/check/:itemType/:itemId", verifyToken, async (req, res) => {
    try {
        const { itemType, itemId } = req.params;

        if (!["post", "project", "job"].includes(itemType)) {
            return res.status(400).send("Invalid itemType");
        }

        if (!isValidObjectId(itemId)) {
            return res.status(400).send("Invalid itemId format");
        }

        const query = {
            user: req.userId,
            itemType,
            [itemType]: itemId
        };

        const existing = await SavedItem.findOne(query);
        res.json({ saved: !!existing });
    } catch (error) {
        console.error("Check saved item error:", error);
        res.status(500).send("Server error");
    }
});

module.exports = router;
