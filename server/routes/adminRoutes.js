const express = require("express");
const mongoose = require("mongoose");
const verifyToken = require("../middleware/authMiddleware");
const requireAdmin = require("../middleware/requireAdmin");
const validateObjectId = require("../middleware/validateObjectId");
const User = require("../models/User");
const Report = require("../models/Report");
const AdminAuditLog = require("../models/AdminAuditLog");
const moderationService = require("../services/moderationService");

const router = express.Router();

// GET /api/admin/overview - Operations statistics panel
router.get("/overview", verifyToken, requireAdmin, async (req, res) => {
    try {
        const [statusStats, suspendedCount, totalCount, recentReports] = await Promise.all([
            Report.aggregate([
                { $group: { _id: "$status", count: { $sum: 1 } } }
            ]),
            User.countDocuments({ accountStatus: "suspended" }),
            User.countDocuments(),
            Report.find().sort({ createdAt: -1 }).limit(5)
        ]);

        const summary = {
            pendingReports: 0,
            reviewedReports: 0,
            actionedReports: 0,
            dismissedReports: 0,
            suspendedUsers: suspendedCount,
            totalUsers: totalCount
        };

        statusStats.forEach(item => {
            if (item._id === "pending") summary.pendingReports = item.count;
            if (item._id === "reviewed") summary.reviewedReports = item.count;
            if (item._id === "actioned") summary.actionedReports = item.count;
            if (item._id === "dismissed") summary.dismissedReports = item.count;
        });

        // Batch polymorphic preview resolution for recent reports to avoid N+1 queries
        const targetGroupMap = { user: [], post: [], project: [], job: [] };
        recentReports.forEach(r => {
            targetGroupMap[r.targetType].push(r.targetId);
        });

        const [users, posts, projects, jobs] = await Promise.all([
            User.find({ _id: { $in: targetGroupMap.user } }).select("name headline avatar"),
            moderationService.resolveReportTarget("post", targetGroupMap.post),
            moderationService.resolveReportTarget("project", targetGroupMap.project),
            moderationService.resolveReportTarget("job", targetGroupMap.job)
        ]);

        // Map targets by ID in memory
        const targetsMap = {};
        if (users) users.forEach(u => { targetsMap[u._id.toString()] = u; });
        if (posts) (Array.isArray(posts) ? posts : [posts]).forEach(p => { if (p) targetsMap[p._id.toString()] = p; });
        if (projects) (Array.isArray(projects) ? projects : [projects]).forEach(pr => { if (pr) targetsMap[pr._id.toString()] = pr; });
        if (jobs) (Array.isArray(jobs) ? jobs : [jobs]).forEach(j => { if (j) targetsMap[j._id.toString()] = j; });

        const mappedReports = recentReports.map(r => {
            const tgtObj = targetsMap[r.targetId.toString()];
            return {
                ...r.toObject(),
                targetPreview: moderationService.buildTargetPreview(r.targetType, tgtObj)
            };
        });

        res.json({
            summary,
            recentReports: mappedReports
        });
    } catch (error) {
        console.error("GET overview error:", error);
        res.status(500).send("Server error");
    }
});

// GET /api/admin/reports - Moderation report queue list
router.get("/reports", verifyToken, requireAdmin, async (req, res) => {
    try {
        const { status, targetType, reason } = req.query;
        let page = parseInt(req.query.page, 10) || 1;
        let limit = parseInt(req.query.limit, 10) || 20;

        if (page < 1) page = 1;
        if (limit < 1) limit = 20;
        if (limit > 50) limit = 50;

        const filter = {};
        if (status) filter.status = status;
        if (targetType) filter.targetType = targetType;
        if (reason) filter.reason = reason;

        const [total, reports] = await Promise.all([
            Report.countDocuments(filter),
            Report.find(filter)
                .populate("reporter", "name email")
                .populate("targetOwner", "name email accountStatus")
                .sort({ createdAt: -1, _id: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
        ]);

        // Batch polymorphic preview resolution to avoid N+1 queries
        const targetGroupMap = { user: [], post: [], project: [], job: [] };
        reports.forEach(r => {
            targetGroupMap[r.targetType].push(r.targetId);
        });

        const [users, posts, projects, jobs] = await Promise.all([
            User.find({ _id: { $in: targetGroupMap.user } }).select("name headline avatar"),
            moderationService.resolveReportTarget("post", targetGroupMap.post),
            moderationService.resolveReportTarget("project", targetGroupMap.project),
            moderationService.resolveReportTarget("job", targetGroupMap.job)
        ]);

        const targetsMap = {};
        if (users) users.forEach(u => { targetsMap[u._id.toString()] = u; });
        
        // Ensure array formatting for polymorphic queries
        const ensureArray = (x) => {
            if (!x) return [];
            return Array.isArray(x) ? x : [x];
        };

        ensureArray(posts).forEach(p => { if (p) targetsMap[p._id.toString()] = p; });
        ensureArray(projects).forEach(pr => { if (pr) targetsMap[pr._id.toString()] = pr; });
        ensureArray(jobs).forEach(j => { if (j) targetsMap[j._id.toString()] = j; });

        const mappedReports = reports.map(r => {
            const tgtObj = targetsMap[r.targetId.toString()];
            return {
                ...r.toObject(),
                targetPreview: moderationService.buildTargetPreview(r.targetType, tgtObj)
            };
        });

        res.json({
            reports: mappedReports,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        console.error("GET reports error:", error);
        res.status(500).send("Server error");
    }
});

// GET /api/admin/reports/:reportId - Get single report details
router.get("/reports/:reportId", verifyToken, requireAdmin, validateObjectId("reportId"), async (req, res) => {
    try {
        const report = await Report.findById(req.params.reportId)
            .populate("reporter", "name email headline avatar")
            .populate("targetOwner", "name email accountStatus");

        if (!report) {
            return res.status(404).send("Report not found");
        }

        const target = await moderationService.resolveReportTarget(report.targetType, report.targetId);
        const targetPreview = moderationService.buildTargetPreview(report.targetType, target);

        res.json({
            ...report.toObject(),
            targetPreview
        });
    } catch (error) {
        console.error("GET report details error:", error);
        res.status(500).send("Server error");
    }
});

// PATCH /api/admin/reports/:reportId/status - Change status of a report (Audit-Intent Flow)
router.patch("/reports/:reportId/status", verifyToken, requireAdmin, validateObjectId("reportId"), async (req, res) => {
    try {
        const { status, resolutionNote } = req.body;
        const ALLOWED_STATUSES = ["reviewed", "dismissed", "actioned"];

        if (!ALLOWED_STATUSES.includes(status)) {
            return res.status(400).send("Invalid status transition");
        }

        if (["dismissed", "actioned"].includes(status) && (!resolutionNote || !resolutionNote.trim())) {
            return res.status(400).send("Resolution note is required to resolve a report");
        }

        const report = await Report.findById(req.params.reportId);
        if (!report) {
            return res.status(404).send("Report not found");
        }

        if (report.status === "actioned" || report.status === "dismissed") {
            return res.status(400).send("Cannot change the status of a terminal resolved report");
        }

        // 1. Create intent audit log in pending state
        const auditLog = new AdminAuditLog({
            admin: req.userId,
            action: "report_status_changed",
            targetType: "report",
            targetId: report._id,
            report: report._id,
            operationStatus: "pending",
            metadata: { oldStatus: report.status, newStatus: status }
        });
        await auditLog.save();

        try {
            // 2. Perform Report state update
            report.status = status;
            report.resolutionNote = resolutionNote ? resolutionNote.trim() : "";
            report.reviewedBy = req.userId;
            report.reviewedAt = new Date();

            // Clear activeReportKey if resolving report
            if (["dismissed", "actioned"].includes(status)) {
                report.activeReportKey = null;
            }

            await report.save();

            // 3. Finalize audit log operationStatus to completed
            auditLog.operationStatus = "completed";
            await auditLog.save();

            res.json({ message: "Report status updated successfully", report });
        } catch (updateErr) {
            // 4. Mark audit log as failed
            auditLog.operationStatus = "failed";
            auditLog.metadata = {
                ...auditLog.metadata,
                failureStage: "report_status_update",
                errorMessage: updateErr.message
            };
            await auditLog.save();

            console.error("Report status update failed:", updateErr);
            res.status(500).send("Failed to update report status");
        }
    } catch (error) {
        console.error("PATCH report status error:", error);
        res.status(500).send("Server error");
    }
});

// POST /api/admin/reports/:reportId/remove-content - Destruction moderation content removal (Ordered Flow)
router.post("/reports/:reportId/remove-content", verifyToken, requireAdmin, validateObjectId("reportId"), async (req, res) => {
    try {
        const { resolutionNote } = req.body;
        if (!resolutionNote || !resolutionNote.trim()) {
            return res.status(400).send("Resolution note is required for content removal");
        }

        const report = await Report.findById(req.params.reportId);
        if (!report) {
            return res.status(404).send("Report not found");
        }

        if (report.targetType === "user") {
            return res.status(400).send("Polymorphic user reports must be handled via suspension route");
        }

        if (report.status === "actioned") {
            return res.status(400).send("This report has already been actioned");
        }

        // 1. Create audit log intent in pending state
        const auditLog = new AdminAuditLog({
            admin: req.userId,
            action: "content_removed",
            targetType: report.targetType,
            targetId: report.targetId,
            report: report._id,
            operationStatus: "pending",
            metadata: { targetType: report.targetType, targetId: report.targetId }
        });
        await auditLog.save();

        let completedStages = [];
        try {
            // 2. Perform cascade deletions in ordered stages
            const cleanupResult = await moderationService.removeReportedContent(report.targetType, report.targetId);
            completedStages = cleanupResult.completedStages;

            // 3. Update report status to actioned and clear activeReportKey
            report.status = "actioned";
            report.activeReportKey = null;
            report.resolutionNote = resolutionNote.trim();
            report.reviewedBy = req.userId;
            report.reviewedAt = new Date();
            await report.save();

            // 4. Update AdminAuditLog to completed status
            auditLog.operationStatus = "completed";
            auditLog.metadata = { ...auditLog.metadata, completedStages };
            await auditLog.save();

            res.json({ message: "Content removed and report actioned successfully" });
        } catch (cleanupErr) {
            // 5. Update log to failed state
            auditLog.operationStatus = "failed";
            auditLog.metadata = {
                ...auditLog.metadata,
                failureStage: completedStages.includes("target_deleted") ? "report_action_update" : "cascade_deletions",
                errorMessage: cleanupErr.message,
                completedStages
            };
            await auditLog.save();

            console.error("Content removal flow failed:", cleanupErr);
            res.status(500).send("Content removal operation failed");
        }
    } catch (error) {
        console.error("POST remove content error:", error);
        res.status(500).send("Server error");
    }
});

// POST /api/admin/users/:userId/suspend - Suspend a user account (Compensating Rollback Flow)
router.post("/users/:userId/suspend", verifyToken, requireAdmin, validateObjectId("userId"), async (req, res) => {
    try {
        const { reason } = req.body;
        if (!reason || !reason.trim()) {
            return res.status(400).send("Suspension reason is required");
        }
        if (reason.trim().length > 1000) {
            return res.status(400).send("Suspension reason cannot exceed 1000 characters");
        }

        const user = await User.findById(req.params.userId);
        if (!user) {
            return res.status(404).send("User not found");
        }

        if (user._id.toString() === req.userId) {
            return res.status(400).send("Admins cannot suspend themselves");
        }

        if (user.role === "admin") {
            return res.status(400).send("Admins cannot suspend other admin accounts");
        }

        if (user.accountStatus === "suspended") {
            return res.status(400).send("User account is already suspended");
        }

        // 1. Capture previous state
        const oldState = {
            accountStatus: user.accountStatus,
            suspendedAt: user.suspendedAt,
            suspendedBy: user.suspendedBy,
            suspensionReason: user.suspensionReason
        };

        // 2. Perform document update
        user.accountStatus = "suspended";
        user.suspendedAt = new Date();
        user.suspendedBy = req.userId;
        user.suspensionReason = reason.trim();
        await user.save();

        // 3. Write completed Audit Log
        try {
            await AdminAuditLog.create({
                admin: req.userId,
                action: "user_suspended",
                targetType: "user",
                targetId: user._id,
                operationStatus: "completed",
                metadata: { reason: reason.trim() }
            });
        } catch (auditErr) {
            // 4. Rollback User state changes on log creation failure
            try {
                Object.assign(user, oldState);
                await user.save();
            } catch (rollbackErr) {
                console.error("CRITICAL: User suspension rollback failed for User ID:", user._id, rollbackErr);
                return res.status(500).send("Critical database inconsistency. Rollback failed. Action requires manual operational review.");
            }
            console.error("User suspension rolled back due to audit log error:", auditErr);
            return res.status(500).send("Audit log failure. Suspension rolled back.");
        }

        // 5. Evict Socket.io sessions room if successful
        try {
            const sockets = await req.io.in(user._id.toString()).fetchSockets();
            for (const socket of sockets) {
                socket.disconnect(true);
            }
        } catch (socketErr) {
            console.error("Non-critical Socket.IO disconnection failure for User ID:", user._id, socketErr);
        }

        res.json({ message: "User account suspended successfully", status: "suspended" });
    } catch (error) {
        console.error("POST user suspend error:", error);
        res.status(500).send("Server error");
    }
});

// POST /api/admin/users/:userId/restore - Restore a suspended user account (Compensating Rollback Flow)
router.post("/users/:userId/restore", verifyToken, requireAdmin, validateObjectId("userId"), async (req, res) => {
    try {
        const user = await User.findById(req.params.userId);
        if (!user) {
            return res.status(404).send("User not found");
        }

        if (user.accountStatus !== "suspended") {
            return res.status(400).send("User account is not currently suspended");
        }

        // 1. Capture previous suspended details
        const oldState = {
            accountStatus: user.accountStatus,
            suspendedAt: user.suspendedAt,
            suspendedBy: user.suspendedBy,
            suspensionReason: user.suspensionReason
        };

        // 2. Perform document update
        user.accountStatus = "active";
        user.suspendedAt = undefined;
        user.suspendedBy = undefined;
        user.suspensionReason = undefined;
        await user.save();

        // 3. Write completed Audit Log
        try {
            await AdminAuditLog.create({
                admin: req.userId,
                action: "user_restored",
                targetType: "user",
                targetId: user._id,
                operationStatus: "completed"
            });
        } catch (auditErr) {
            // 4. Rollback User state changes on log creation failure
            try {
                Object.assign(user, oldState);
                await user.save();
            } catch (rollbackErr) {
                console.error("CRITICAL: User restoration rollback failed for User ID:", user._id, rollbackErr);
                return res.status(500).send("Critical database inconsistency. Rollback failed. Action requires manual operational review.");
            }
            console.error("User restoration rolled back due to audit log error:", auditErr);
            return res.status(500).send("Audit log failure. Restoration rolled back.");
        }

        res.json({ message: "User account restored successfully", status: "active" });
    } catch (error) {
        console.error("POST user restore error:", error);
        res.status(500).send("Server error");
    }
});

// GET /api/admin/users/suspended - List suspended users (Paginated & Sanitized)
router.get("/users/suspended", verifyToken, requireAdmin, async (req, res) => {
    try {
        let page = parseInt(req.query.page, 10);
        let limit = parseInt(req.query.limit, 10);

        if (isNaN(page) || page < 1) page = 1;
        if (isNaN(limit) || limit < 1) limit = 20;
        if (limit > 50) limit = 50;

        const filter = { accountStatus: "suspended" };

        const [total, users] = await Promise.all([
            User.countDocuments(filter),
            User.find(filter)
                .select("_id name email suspendedAt suspensionReason")
                .sort({ suspendedAt: -1, _id: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
        ]);

        res.json({
            users,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        console.error("GET suspended users error:", error);
        res.status(500).send("Server error");
    }
});

module.exports = router;
