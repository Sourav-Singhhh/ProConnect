const express = require("express");
const mongoose = require("mongoose");
const verifyToken = require("../middleware/authMiddleware");
const Report = require("../models/Report");
const moderationService = require("../services/moderationService");

const router = express.Router();

// POST /api/reports - File a platform trust and content moderation report
router.post("/", verifyToken, async (req, res) => {
    try {
        const { targetType, targetId, reason, details } = req.body;

        if (!targetType || !targetId || !reason) {
            return res.status(400).send("targetType, targetId, and reason are required");
        }

        const ALLOWED_TARGETS = ["user", "post", "project", "job"];
        if (!ALLOWED_TARGETS.includes(targetType)) {
            return res.status(400).send("Invalid targetType");
        }

        if (!mongoose.Types.ObjectId.isValid(targetId)) {
            return res.status(400).send("Invalid targetId format");
        }

        const ALLOWED_REASONS = ["spam", "harassment", "misinformation", "fraud", "inappropriate", "impersonation", "other"];
        if (!ALLOWED_REASONS.includes(reason)) {
            return res.status(400).send("Invalid report reason");
        }

        const trimmedDetails = details ? String(details).trim().substring(0, 1000) : "";

        // Verify target existence and resolve target owner
        const target = await moderationService.resolveReportTarget(targetType, targetId);
        if (!target) {
            return res.status(404).send("Reported content or profile not found");
        }

        const targetOwner = moderationService.resolveTargetOwner(targetType, target);
        if (!targetOwner) {
            return res.status(404).send("Reported content owner not found");
        }

        // Prevent self-reporting
        if (targetOwner.toString() === req.userId) {
            return res.status(400).send("You cannot report your own content or profile");
        }

        // Formulate activeReportKey
        const activeReportKey = `${req.userId}:${targetType}:${targetId}`;

        const report = new Report({
            reporter: req.userId,
            targetType,
            targetId,
            targetOwner,
            reason,
            details: trimmedDetails,
            activeReportKey
        });

        await report.save();

        res.status(201).json({
            message: "Report submitted successfully",
            reportId: report._id
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).send("You have already submitted an active report for this item");
        }
        console.error("Error submitting report:", error);
        res.status(500).send("Server error");
    }
});

module.exports = router;
