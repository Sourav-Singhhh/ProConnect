const User = require("../models/User");
const Skill = require("../models/Skill");
const UserSkill = require("../models/UserSkill");

const TEMP_POSITION_BASE = -1000000;

function normalizeSkillName(name) {
    if (!name) return "";
    return name.trim().replace(/\s+/g, " ").toLowerCase();
}

async function resolveOrCreateSkill(name) {
    if (!name) throw new Error("Skill name is required");
    const cleanedName = name.trim().replace(/\s+/g, " ");
    const normalizedName = cleanedName.toLowerCase();

    let skill = await Skill.findOne({ normalizedName });
    if (skill) return skill;

    try {
        skill = await Skill.create({ name: cleanedName, normalizedName });
    } catch (err) {
        if (err.code === 11000) {
            skill = await Skill.findOne({ normalizedName });
        } else {
            throw err;
        }
    }
    return skill;
}

async function syncUserSkillsCache(userId) {
    const userSkills = await UserSkill.find({ user: userId })
        .sort({ position: 1 })
        .populate("skill");
    const skillsList = userSkills.map(us => us.skill.name);
    await User.findByIdAndUpdate(userId, { $set: { skills: skillsList } });
}

async function acquireSkillsMutationLock(userId, token, ttlMs = 30000) {
    const expiresAt = new Date(Date.now() + ttlMs);
    const user = await User.findOneAndUpdate(
        {
            _id: userId,
            $or: [
                { "skillsMutationLock.token": null },
                { "skillsMutationLock.expiresAt": { $lt: new Date() } }
            ]
        },
        {
            $set: {
                "skillsMutationLock.token": token,
                "skillsMutationLock.expiresAt": expiresAt
            }
        },
        { returnDocument: "after" }
    );
    if (!user) {
        const error = new Error("Skills are currently being updated. Please refresh and try again.");
        error.code = "SKILL_MUTATION_CONFLICT";
        throw error;
    }
    return user;
}

async function releaseSkillsMutationLock(userId, token) {
    await User.updateOne(
        {
            _id: userId,
            "skillsMutationLock.token": token
        },
        {
            $set: {
                "skillsMutationLock.token": null,
                "skillsMutationLock.expiresAt": null
            }
        }
    );
}

async function assertSkillsMutationLock(userId, token) {
    const user = await User.findOne({
        _id: userId,
        "skillsMutationLock.token": token,
        "skillsMutationLock.expiresAt": { $gt: new Date() }
    });
    if (!user) {
        const error = new Error("The skill update could not be completed safely. Please refresh and try again.");
        error.code = "SKILL_MUTATION_LOCK_LOST";
        throw error;
    }
    return user;
}

function classifyUserSkillPositionState(userSkills) {
    if (userSkills.length === 0) return "CONTIGUOUS_FINAL";

    let hasTemporary = false;
    let hasFinal = false;
    let hasCorrupt = false;

    for (const us of userSkills) {
        const p = us.position;
        if (!Number.isInteger(p)) {
            return "CORRUPT";
        }
        if (p >= 0) {
            hasFinal = true;
        } else {
            const tempIndex = p - TEMP_POSITION_BASE;
            if (tempIndex >= 0 && tempIndex < userSkills.length) {
                hasTemporary = true;
            } else {
                hasCorrupt = true;
            }
        }
    }

    if (hasCorrupt) return "CORRUPT";

    if (hasFinal && !hasTemporary) {
        const sorted = [...userSkills].sort((a, b) => a.position - b.position);
        const seen = new Set();
        for (const us of sorted) {
            if (seen.has(us.position)) {
                return "CORRUPT";
            }
            seen.add(us.position);
        }
        for (let i = 0; i < sorted.length; i++) {
            if (sorted[i].position !== i) {
                return "RECOVERABLE_FINAL_GAP";
            }
        }
        return "CONTIGUOUS_FINAL";
    }

    if (hasTemporary && !hasFinal) {
        const derivedIndexes = userSkills.map(us => us.position - TEMP_POSITION_BASE);
        const uniqueIndexes = new Set(derivedIndexes);
        if (uniqueIndexes.size !== userSkills.length) {
            return "CORRUPT";
        }
        for (let i = 0; i < userSkills.length; i++) {
            if (!uniqueIndexes.has(i)) {
                return "CORRUPT";
            }
        }
        return "RECOVERABLE_TEMPORARY";
    }

    if (hasTemporary && hasFinal) {
        const uniqueIndexes = new Set();
        for (const us of userSkills) {
            const p = us.position;
            const derivedIdx = p >= 0 ? p : p - TEMP_POSITION_BASE;
            if (uniqueIndexes.has(derivedIdx)) {
                return "CORRUPT";
            }
            uniqueIndexes.add(derivedIdx);
        }
        for (let i = 0; i < userSkills.length; i++) {
            if (!uniqueIndexes.has(i)) {
                return "CORRUPT";
            }
        }
        return "RECOVERABLE_MIXED";
    }

    return "CORRUPT";
}

function recoverIntendedUserSkillOrder(userSkills, classification) {
    if (classification === "CONTIGUOUS_FINAL") {
        return [...userSkills].sort((a, b) => a.position - b.position);
    }
    
    if (classification === "RECOVERABLE_FINAL_GAP") {
        return [...userSkills].sort((a, b) => {
            if (a.position !== b.position) return a.position - b.position;
            return a._id.toString().localeCompare(b._id.toString());
        });
    }
    
    if (classification === "RECOVERABLE_TEMPORARY" || classification === "RECOVERABLE_MIXED") {
        const getIntendedIndex = (us) => {
            const p = us.position;
            return p >= 0 ? p : p - TEMP_POSITION_BASE;
        };

        return [...userSkills].sort((a, b) => {
            const idxA = getIntendedIndex(a);
            const idxB = getIntendedIndex(b);
            if (idxA !== idxB) return idxA - idxB;
            return a._id.toString().localeCompare(b._id.toString());
        });
    }

    throw new Error("Cannot recover order from corrupt position state");
}

async function normalizeUserSkillPositions(userId, leaseToken, intendedRows = null) {
    let finalRows = [];

    if (intendedRows !== null) {
        const refetchedRows = await UserSkill.find({ user: userId });
        
        for (const r of refetchedRows) {
            if (r.user.toString() !== userId.toString()) {
                const error = new Error("Skills are currently being updated. Please refresh and try again.");
                error.code = "SKILL_MUTATION_CONFLICT";
                throw error;
            }
        }

        const intendedIds = new Set(intendedRows.map(r => r._id.toString()));
        const databaseIds = new Set(refetchedRows.map(r => r._id.toString()));

        if (intendedIds.size !== intendedRows.length ||
            databaseIds.size !== refetchedRows.length ||
            intendedIds.size !== databaseIds.size) {
            const error = new Error("Skills are currently being updated. Please refresh and try again.");
            error.code = "SKILL_MUTATION_CONFLICT";
            throw error;
        }

        for (const id of intendedIds) {
            if (!databaseIds.has(id)) {
                const error = new Error("Skills are currently being updated. Please refresh and try again.");
                error.code = "SKILL_MUTATION_CONFLICT";
                throw error;
            }
        }

        for (const id of databaseIds) {
            if (!intendedIds.has(id)) {
                const error = new Error("Skills are currently being updated. Please refresh and try again.");
                error.code = "SKILL_MUTATION_CONFLICT";
                throw error;
            }
        }

        finalRows = intendedRows;
    } else {
        const refetchedRows = await UserSkill.find({ user: userId });
        const classification = classifyUserSkillPositionState(refetchedRows);
        if (classification === "CORRUPT") {
            throw new Error("Corrupted position index state detected.");
        }
        finalRows = recoverIntendedUserSkillOrder(refetchedRows, classification);
    }

    await assertSkillsMutationLock(userId, leaseToken);
    const tempBulkOps = finalRows.map((us, index) => ({
        updateOne: {
            filter: { _id: us._id, user: userId },
            update: { $set: { position: TEMP_POSITION_BASE + index } }
        }
    }));
    if (tempBulkOps.length > 0) {
        await UserSkill.bulkWrite(tempBulkOps);
    }

    await assertSkillsMutationLock(userId, leaseToken);
    const finalBulkOps = finalRows.map((us, index) => ({
        updateOne: {
            filter: { _id: us._id, user: userId },
            update: { $set: { position: index } }
        }
    }));
    if (finalBulkOps.length > 0) {
        await UserSkill.bulkWrite(finalBulkOps);
    }

    await assertSkillsMutationLock(userId, leaseToken);
    return await UserSkill.find({ user: userId }).sort({ position: 1 }).populate("skill");
}

async function ensureStructuredUserSkills(userOrId, leaseToken = null) {
    let user;
    if (typeof userOrId === "object" && userOrId !== null && typeof userOrId.save === "function") {
        user = userOrId;
    } else {
        user = await User.findById(userOrId);
    }
    if (!user) throw new Error("User not found");

    const userId = user._id;

    let localToken = null;
    let activeToken = leaseToken;
    if (!activeToken) {
        const crypto = require("crypto");
        localToken = crypto.randomBytes(16).toString("hex");
        await acquireSkillsMutationLock(userId, localToken);
        activeToken = localToken;
    }

    try {
        const freshUser = await User.findById(userId);
        if (freshUser.skillsStructured) {
            user.skillsStructured = true;
            user.skills = freshUser.skills;
            return freshUser;
        }

        const legacySkills = freshUser.skills || [];
        const deduplicated = [];
        const seen = new Set();
        for (const legacy of legacySkills) {
            const norm = normalizeSkillName(legacy);
            if (norm && !seen.has(norm)) {
                seen.add(norm);
                deduplicated.push(legacy.trim().replace(/\s+/g, " "));
            }
        }

        const existingSkills = await UserSkill.find({ user: userId }).populate("skill");
        const classification = classifyUserSkillPositionState(existingSkills);
        if (classification === "CORRUPT") {
            throw new Error("Corrupted position index state detected.");
        }

        const recoveredOrder = recoverIntendedUserSkillOrder(existingSkills, classification);

        const skillMap = new Map();
        for (const us of recoveredOrder) {
            if (us.skill && us.skill._id) {
                skillMap.set(us.skill._id.toString(), us);
            }
        }

        const legacyMappedRows = [];
        const consumedIds = new Set();

        for (const name of deduplicated) {
            const skillDoc = await resolveOrCreateSkill(name);
            const skillIdStr = skillDoc._id.toString();

            let userSkillRow = skillMap.get(skillIdStr);
            if (!userSkillRow) {
                userSkillRow = await UserSkill.create({
                    user: userId,
                    skill: skillDoc._id,
                    position: 999999
                });
            }
            legacyMappedRows.push(userSkillRow);
            consumedIds.add(userSkillRow._id.toString());
        }

        const unmatchedStructuredRows = recoveredOrder.filter(
            us => !consumedIds.has(us._id.toString())
        );

        const intendedRows = [
            ...legacyMappedRows,
            ...unmatchedStructuredRows
        ];

        await assertSkillsMutationLock(userId, activeToken);
        const finalRows = await normalizeUserSkillPositions(userId, activeToken, intendedRows);

        const skillsList = finalRows.map(us => us.skill.name);
        await User.findByIdAndUpdate(userId, { $set: { skills: skillsList } });

        const updatedUser = await User.findByIdAndUpdate(
            userId,
            { $set: { skillsStructured: true } },
            { new: true }
        );

        user.skillsStructured = true;
        if (updatedUser) {
            user.skills = updatedUser.skills;
        }
        return updatedUser;
    } finally {
        if (localToken) {
            await releaseSkillsMutationLock(userId, localToken);
        }
    }
}

async function repairUserSkillsCacheIfDrifted(user, userSkills, lockToken = null) {
    if (!user || !userSkills) return;

    const canonicalNames = userSkills.map(us => us.skill.name);
    const cacheNames = user.skills || [];
    let hasDrift = cacheNames.length !== canonicalNames.length;
    if (!hasDrift) {
        for (let i = 0; i < canonicalNames.length; i++) {
            if (canonicalNames[i] !== cacheNames[i]) {
                hasDrift = true;
                break;
            }
        }
    }

    if (hasDrift) {
        let localToken = null;
        let activeToken = lockToken;
        if (!activeToken) {
            const crypto = require("crypto");
            localToken = crypto.randomBytes(16).toString("hex");
            try {
                await acquireSkillsMutationLock(user._id, localToken);
                activeToken = localToken;
            } catch (err) {
                // If busy, skip repair for eventual consistency
                return;
            }
        }

        try {
            await User.findByIdAndUpdate(user._id, { $set: { skills: canonicalNames } });
            user.skills = canonicalNames;
        } catch (err) {
            console.error(`ERROR: Cache repair failed for User ${user._id}:`, err);
            throw err;
        } finally {
            if (localToken) {
                await releaseSkillsMutationLock(user._id, localToken);
            }
        }
    }
}

module.exports = {
    TEMP_POSITION_BASE,
    normalizeSkillName,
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
};
