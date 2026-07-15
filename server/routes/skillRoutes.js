const express = require("express");
const mongoose = require("mongoose");
const verifyToken = require("../middleware/authMiddleware");
const User = require("../models/User");
const Skill = require("../models/Skill");
const UserSkill = require("../models/UserSkill");
const SkillEndorsement = require("../models/SkillEndorsement");
const Notification = require("../models/Notification");
const {
    resolveOrCreateSkill,
    syncUserSkillsCache,
    acquireSkillsMutationLock,
    releaseSkillsMutationLock,
    assertSkillsMutationLock,
    classifyUserSkillPositionState,
    recoverIntendedUserSkillOrder,
    normalizeUserSkillPositions,
    ensureStructuredUserSkills,
    repairUserSkillsCacheIfDrifted
} = require("../services/skillService");

const router = express.Router();

// Helper to handle cache sync failure HTTP responses
async function tryCacheSync(userId, res, successPayload) {
    try {
        await syncUserSkillsCache(userId);
        return res.json(successPayload);
    } catch (err) {
        console.error(`ERROR: Cache synchronization failed for User ${userId}:`, err);
        return res.status(500).json({
            error: "CacheSyncError",
            message: "Skill structure updated successfully, but profile search index cache synchronization failed.",
            action: "DO_NOT_RETRY"
        });
    }
}

// POST /api/skills/user-skills - Add skill to profile
router.post("/user-skills", verifyToken, async (req, res) => {
    const crypto = require("crypto");
    const token = crypto.randomBytes(16).toString("hex");
    
    try {
        await acquireSkillsMutationLock(req.userId, token);
    } catch (err) {
        if (err.code === "SKILL_MUTATION_CONFLICT") {
            return res.status(409).json({
                error: "SKILL_MUTATION_CONFLICT",
                message: "Skills are currently being updated. Please refresh and try again."
            });
        }
        return res.status(500).send("Server error");
    }

    try {
        const { name } = req.body;
        if (!name || typeof name !== "string" || !name.trim()) {
            return res.status(400).send("Skill name is required");
        }

        // Enforce limit of 50 skills
        const currentSkillsCount = await UserSkill.countDocuments({ user: req.userId });
        if (currentSkillsCount >= 50) {
            return res.status(400).send("Maximum limit of 50 skills reached.");
        }

        // 1. Bootstrap legacy skills first, passing active token
        await ensureStructuredUserSkills(req.userId, token);

        // 2. Centralized position classification
        const existingSkills = await UserSkill.find({ user: req.userId });
        let classification = classifyUserSkillPositionState(existingSkills);

        if (classification === "CORRUPT") {
            return res.status(500).json({
                error: "CORRUPT_POSITION_STATE",
                message: "Corrupted position index state detected."
            });
        }

        if (classification === "RECOVERABLE_TEMPORARY" || classification === "RECOVERABLE_MIXED" || classification === "RECOVERABLE_FINAL_GAP") {
            await normalizeUserSkillPositions(req.userId, token);
            const reloaded = await UserSkill.find({ user: req.userId });
            classification = classifyUserSkillPositionState(reloaded);
            if (classification !== "CONTIGUOUS_FINAL") {
                return res.status(500).json({
                    error: "CORRUPT_POSITION_STATE",
                    message: "Corrupted position index state detected."
                });
            }
        }

        // 3. Resolve/create canonical Skill document
        const skillDoc = await resolveOrCreateSkill(name);

        // 4. Reject if the UserSkill already exists for this user (pre-check)
        const existing = await UserSkill.findOne({ user: req.userId, skill: skillDoc._id });
        if (existing) {
            return res.status(400).send("Skill already exists on your profile");
        }

        // 5. Assert lease ownership before write
        await assertSkillsMutationLock(req.userId, token);

        // 6. Allocate nextPosition
        const currentUserSkills = await UserSkill.find({ user: req.userId });
        const nextPosition = currentUserSkills.length;

        const userSkill = await UserSkill.create({
            user: req.userId,
            skill: skillDoc._id,
            position: nextPosition
        });

        // 7. Assert lease ownership
        await assertSkillsMutationLock(req.userId, token);

        // 8. Sync cache
        try {
            await syncUserSkillsCache(req.userId);
        } catch (syncErr) {
            console.error("Cache sync failed:", syncErr);
            return res.status(500).json({
                error: "CacheSyncError",
                message: "Skill added successfully, but search index synchronization failed.",
                action: "DO_NOT_RETRY"
            });
        }

        return res.json({
            message: "Skill added successfully",
            userSkillId: userSkill._id,
            name: skillDoc.name
        });
    } catch (error) {
        if (error.code === "SKILL_MUTATION_LOCK_LOST") {
            return res.status(409).json({
                error: "SKILL_MUTATION_CONFLICT",
                message: "Skills are currently being updated. Please refresh and try again."
            });
        }
        console.error("Add skill error:", error);
        return res.status(500).send("Server error");
    } finally {
        await releaseSkillsMutationLock(req.userId, token);
    }
});

// DELETE /api/skills/user-skills/:userSkillId - Delete skill from profile
router.delete("/user-skills/:userSkillId", verifyToken, async (req, res) => {
    const crypto = require("crypto");
    const token = crypto.randomBytes(16).toString("hex");

    try {
        await acquireSkillsMutationLock(req.userId, token);
    } catch (err) {
        if (err.code === "SKILL_MUTATION_CONFLICT") {
            return res.status(409).json({
                error: "SKILL_MUTATION_CONFLICT",
                message: "Skills are currently being updated. Please refresh and try again."
            });
        }
        return res.status(500).send("Server error");
    }

    try {
        const { userSkillId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(userSkillId)) {
            return res.status(400).send("Invalid user skill ID format");
        }

        // 1. Bootstrap legacy skills first, passing token
        await ensureStructuredUserSkills(req.userId, token);

        // 2. Verify ownership
        const userSkill = await UserSkill.findOne({ _id: userSkillId, user: req.userId });
        if (!userSkill) {
            return res.status(404).send("User skill not found");
        }

        // 3. Classify/heal current positions under the lease if required
        const existingSkills = await UserSkill.find({ user: req.userId });
        const classification = classifyUserSkillPositionState(existingSkills);
        if (classification === "CORRUPT") {
            return res.status(500).json({
                error: "CORRUPT_POSITION_STATE",
                message: "Corrupted position index state detected."
            });
        }
        if (classification !== "CONTIGUOUS_FINAL") {
            await normalizeUserSkillPositions(req.userId, token);
        }

        // 4. Assert lease ownership before destructive cleanup
        await assertSkillsMutationLock(req.userId, token);

        // 5. Find related Endorsements
        const endorsements = await SkillEndorsement.find({ userSkill: userSkillId }).select("_id");
        const endorsementIds = endorsements.map(e => e._id);

        // 6. Cascade delete notifications, endorsements, and UserSkill
        await Promise.all([
            Notification.deleteMany({ relatedEndorsement: { $in: endorsementIds } }),
            SkillEndorsement.deleteMany({ userSkill: userSkillId }),
            UserSkill.deleteOne({ _id: userSkillId })
        ]);

        // 7. Assert lease ownership
        await assertSkillsMutationLock(req.userId, token);

        // 8. Resequence remaining positions
        await normalizeUserSkillPositions(req.userId, token);

        // 9. Assert lease ownership
        await assertSkillsMutationLock(req.userId, token);

        // 10. Sync cache
        try {
            await syncUserSkillsCache(req.userId);
        } catch (syncErr) {
            console.error("Cache sync failed:", syncErr);
            return res.status(500).json({
                error: "CacheSyncError",
                message: "Skill deleted successfully, but search index synchronization failed.",
                action: "DO_NOT_RETRY"
            });
        }

        return res.json({
            message: "Skill deleted successfully"
        });
    } catch (error) {
        if (error.code === "SKILL_MUTATION_LOCK_LOST") {
            return res.status(409).json({
                error: "SKILL_MUTATION_CONFLICT",
                message: "Skills are currently being updated. Please refresh and try again."
            });
        }
        console.error("Delete skill error:", error);
        return res.status(500).send("Server error");
    } finally {
        await releaseSkillsMutationLock(req.userId, token);
    }
});

// POST /api/skills/user-skills/reorder - Reorder profile skills positions
router.post("/user-skills/reorder", verifyToken, async (req, res) => {
    const crypto = require("crypto");
    const token = crypto.randomBytes(16).toString("hex");

    try {
        await acquireSkillsMutationLock(req.userId, token);
    } catch (err) {
        if (err.code === "SKILL_MUTATION_CONFLICT") {
            return res.status(409).json({
                error: "SKILL_MUTATION_CONFLICT",
                message: "Skills are currently being updated. Please refresh and try again."
            });
        }
        return res.status(500).send("Server error");
    }

    try {
        const { reorderedIds } = req.body;
        if (!reorderedIds || !Array.isArray(reorderedIds)) {
            return res.status(400).send("reorderedIds array is required");
        }

        // 1. Bootstrap legacy skills first, passing token
        await ensureStructuredUserSkills(req.userId, token);

        // 2. Refetch current user skills and validate exact matching sets
        const currentSkills = await UserSkill.find({ user: req.userId });
        const currentIdsSet = new Set(currentSkills.map(us => us._id.toString()));
        const requestedIdsSet = new Set(reorderedIds);

        if (reorderedIds.length !== currentSkills.length ||
            requestedIdsSet.size !== reorderedIds.length ||
            currentIdsSet.size !== requestedIdsSet.size) {
            return res.status(409).json({
                error: "SKILL_REORDER_CONFLICT",
                message: "Skills changed during reordering. Please refresh and try again."
            });
        }

        for (const id of reorderedIds) {
            if (!currentIdsSet.has(id)) {
                return res.status(409).json({
                    error: "SKILL_REORDER_CONFLICT",
                    message: "Skills changed during reordering. Please refresh and try again."
                });
            }
        }

        const skillsMap = new Map(currentSkills.map(us => [us._id.toString(), us]));
        const intendedRows = reorderedIds.map(id => skillsMap.get(id));

        // 3. Assert lease ownership
        await assertSkillsMutationLock(req.userId, token);

        // 4. Run collision-safe normalizer with intendedRows order
        await normalizeUserSkillPositions(req.userId, token, intendedRows);

        // 5. Assert lease ownership
        await assertSkillsMutationLock(req.userId, token);

        // 6. Sync cache
        try {
            await syncUserSkillsCache(req.userId);
        } catch (syncErr) {
            console.error("Cache sync failed:", syncErr);
            return res.status(500).json({
                error: "CacheSyncError",
                message: "Skills reordered successfully, but search index synchronization failed.",
                action: "DO_NOT_RETRY"
            });
        }

        return res.json({
            message: "Skills reordered successfully"
        });
    } catch (error) {
        if (error.code === "SKILL_MUTATION_LOCK_LOST") {
            return res.status(409).json({
                error: "SKILL_MUTATION_CONFLICT",
                message: "Skills are currently being updated. Please refresh and try again."
            });
        }
        console.error("Reorder skills error:", error);
        return res.status(500).send("Server error");
    } finally {
        await releaseSkillsMutationLock(req.userId, token);
    }
});

// POST /api/skills/user-skills/:userSkillId/endorse - Endorse a skill
router.post("/user-skills/:userSkillId/endorse", verifyToken, async (req, res) => {
    try {
        const { userSkillId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(userSkillId)) {
            return res.status(400).send("Invalid user skill ID format");
        }

        const userSkill = await UserSkill.findById(userSkillId).populate("skill");
        if (!userSkill) {
            return res.status(404).send("User skill not found");
        }

        // 1. Block self-endorsement
        if (userSkill.user.toString() === req.userId) {
            return res.status(400).send("You cannot endorse your own skills");
        }

        // 2. Verify accepted connection
        const recipientUser = await User.findById(userSkill.user).select("connections");
        if (!recipientUser) {
            return res.status(404).send("Profile owner not found");
        }
        const isConnected = recipientUser.connections.some(id => id.toString() === req.userId);
        if (!isConnected) {
            return res.status(403).send("You must be connected to endorse this user's skills.");
        }

        // 3. Create endorsement record
        let endorsement;
        try {
            endorsement = await SkillEndorsement.create({
                userSkill: userSkillId,
                endorser: req.userId
            });
        } catch (err) {
            if (err.code === 11000) {
                return res.status(409).send("You have already endorsed this skill");
            }
            throw err;
        }

        // 4. Create Notification and emit realtime event
        try {
            const notification = await Notification.create({
                recipient: userSkill.user,
                actor: req.userId,
                type: "endorsement",
                relatedEndorsement: endorsement._id,
                metadata: {
                    skillName: userSkill.skill.name
                }
            });

            const populatedNotification = await Notification.findById(notification._id)
                .populate("actor", "name avatar");

            req.io.to(userSkill.user.toString()).emit("notification", populatedNotification);
        } catch (notifErr) {
            console.error("Non-critical notification creation failure on endorsement:", notifErr);
        }

        res.json({ message: "Skill endorsed successfully", endorsementId: endorsement._id });
    } catch (error) {
        console.error("Endorse skill error:", error);
        res.status(500).send("Server error");
    }
});

// DELETE /api/skills/user-skills/:userSkillId/endorsement - Remove an endorsement
router.delete("/user-skills/:userSkillId/endorsement", verifyToken, async (req, res) => {
    try {
        const { userSkillId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(userSkillId)) {
            return res.status(400).send("Invalid user skill ID format");
        }

        const endorsement = await SkillEndorsement.findOneAndDelete({
            userSkill: userSkillId,
            endorser: req.userId
        });

        if (!endorsement) {
            return res.status(404).send("Endorsement not found");
        }

        await Notification.deleteOne({ relatedEndorsement: endorsement._id });

        res.json({ message: "Endorsement removed successfully" });
    } catch (error) {
        console.error("Remove endorsement error:", error);
        res.status(500).send("Server error");
    }
});

// GET /api/skills/user-skills/:userSkillId/endorsers - Fetch paginated endorsers list
router.get("/user-skills/:userSkillId/endorsers", verifyToken, async (req, res) => {
    try {
        const { userSkillId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(userSkillId)) {
            return res.status(400).send("Invalid user skill ID format");
        }

        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;

        const [total, endorsements] = await Promise.all([
            SkillEndorsement.countDocuments({ userSkill: userSkillId }),
            SkillEndorsement.find({ userSkill: userSkillId })
                .populate("endorser", "name headline avatar")
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
        ]);

        const endorsers = endorsements.map(e => e.endorser).filter(Boolean);

        res.json({
            endorsers,
            pagination: {
                total,
                page,
                pages: Math.ceil(total / limit),
                limit
            }
        });
    } catch (error) {
        console.error("List endorsers error:", error);
        res.status(500).send("Server error");
    }
});

// GET /api/skills/profile/:userId - Fetch structured skills list for a profile
router.get("/profile/:userId", verifyToken, async (req, res) => {
    try {
        const { userId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).send("Invalid user ID format");
        }

        const profileUser = await User.findById(userId);
        if (!profileUser) {
            return res.status(404).send("User not found");
        }

        // 1. Bootstrap if skillsStructured === false
        if (!profileUser.skillsStructured) {
            try {
                await ensureStructuredUserSkills(profileUser, null);
            } catch (bootstrapErr) {
                if (bootstrapErr.code === "SKILL_MUTATION_CONFLICT") {
                    const activeSkills = await UserSkill.find({ user: userId }).sort({ position: 1 }).populate("skill");
                    if (activeSkills.length > 0) {
                        const skills = activeSkills.map(us => ({
                            userSkillId: us._id,
                            name: us.skill ? us.skill.name : "",
                            position: us.position,
                            endorsementCount: 0,
                            endorsedByMe: false
                        }));
                        return res.json({ skills });
                    }
                    return res.status(409).json({
                        error: "SKILL_MUTATION_CONFLICT",
                        message: "Skills are currently being updated. Please refresh and try again."
                    });
                }
                throw bootstrapErr;
            }
        }

        // 2. Query UserSkills
        let userSkills = await UserSkill.find({ user: userId }).populate("skill");
        let classification = classifyUserSkillPositionState(userSkills);

        if (classification === "CORRUPT") {
            console.error(`ERROR: Corrupted position state for user ${userId}`);
            return res.status(500).send("Corrupted position index state detected.");
        }

        let recoveredOrder = recoverIntendedUserSkillOrder(userSkills, classification);

        if (classification !== "CONTIGUOUS_FINAL") {
            const crypto = require("crypto");
            const token = crypto.randomBytes(16).toString("hex");
            let lockAcquired = false;

            try {
                await acquireSkillsMutationLock(userId, token);
                lockAcquired = true;
            } catch (lockErr) {
                console.log("Healing lease is busy, rendering recovered in-memory order.");
            }

            if (lockAcquired) {
                try {
                    userSkills = await UserSkill.find({ user: userId }).populate("skill");
                    classification = classifyUserSkillPositionState(userSkills);
                    if (classification === "CORRUPT") {
                        return res.status(500).send("Corrupted position index state detected.");
                    }
                    
                    const healedRows = await normalizeUserSkillPositions(userId, token);
                    userSkills = healedRows;
                    
                    try {
                        const skillsList = healedRows.map(us => us.skill.name);
                        await User.findByIdAndUpdate(userId, { $set: { skills: skillsList } });
                        profileUser.skills = skillsList;
                    } catch (cacheErr) {
                        console.error("Cache sync failed during healing:", cacheErr);
                    }
                } catch (healingErr) {
                    console.error(`ERROR: Healing write failed for user ${userId}:`, healingErr);
                    userSkills = recoveredOrder;
                } finally {
                    await releaseSkillsMutationLock(userId, token);
                }
            } else {
                userSkills = recoveredOrder;
            }
        } else {
            userSkills = recoveredOrder;
        }

        await repairUserSkillsCacheIfDrifted(profileUser, userSkills);

        const userSkillIds = userSkills.map(us => us._id);
        const aggregates = await SkillEndorsement.aggregate([
            { $match: { userSkill: { $in: userSkillIds } } },
            { $group: { _id: "$userSkill", count: { $sum: 1 } } }
        ]);

        const userEndorsements = await SkillEndorsement.find({
            userSkill: { $in: userSkillIds },
            endorser: req.userId
        }).select("userSkill");

        const countMap = {};
        aggregates.forEach(agg => {
            countMap[agg._id.toString()] = agg.count;
        });

        const myEndorsedSet = new Set(userEndorsements.map(e => e.userSkill.toString()));

        const skills = userSkills.map(us => {
            const usIdStr = us._id.toString();
            return {
                userSkillId: us._id,
                name: us.skill ? us.skill.name : "",
                position: us.position,
                endorsementCount: countMap[usIdStr] || 0,
                endorsedByMe: myEndorsedSet.has(usIdStr)
            };
        });

        res.json({ skills });
    } catch (error) {
        console.error("Fetch profile skills error:", error);
        res.status(500).send("Server error");
    }
});

module.exports = router;
