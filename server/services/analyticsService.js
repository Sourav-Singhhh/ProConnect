const mongoose = require("mongoose");
const User = require("../models/User");
const AnalyticsEvent = require("../models/AnalyticsEvent");

// Helper to escape regex
function escapeRegex(text) {
    if (!text) return "";
    return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&");
}

// Source allow-list
const ALLOWED_SOURCES = ["direct", "search", "network", "feed", "project"];

function validateSource(source) {
    if (ALLOWED_SOURCES.includes(source)) {
        return source;
    }
    return "unknown";
}

/**
 * Service for recording professional engagement and visibility analytics
 */
const analyticsService = {
    /**
     * Records a profile view event.
     */
    async recordProfileView(viewerId, profileOwnerId, rawSource) {
        try {
            if (!viewerId || !profileOwnerId) return;
            if (String(viewerId) === String(profileOwnerId)) return;

            const source = validateSource(rawSource);
            const dayBucket = new Date().toISOString().split("T")[0];
            const dedupeKey = `profile_view:${viewerId}:${profileOwnerId}:${dayBucket}`;

            await AnalyticsEvent.create({
                user: profileOwnerId,
                eventType: "profile_view",
                viewer: viewerId,
                source,
                targetType: "profile",
                targetId: profileOwnerId,
                dedupeKey
            });
        } catch (err) {
            // Handle expected index collision (code 11000) silently, log unexpected
            if (err.code !== 11000) {
                console.error("Unexpected error in recordProfileView:", err);
            }
        }
    },

    /**
     * Records a project view event.
     */
    async recordProjectView(viewerId, project, rawSource) {
        try {
            if (!viewerId || !project) return;
            const projectOwnerId = project.owner?._id || project.owner;
            if (!projectOwnerId) return;
            if (String(viewerId) === String(projectOwnerId)) return;

            const source = validateSource(rawSource);
            const dayBucket = new Date().toISOString().split("T")[0];
            const dedupeKey = `project_view:${viewerId}:${project._id}:${dayBucket}`;

            await AnalyticsEvent.create({
                user: projectOwnerId,
                eventType: "project_view",
                viewer: viewerId,
                source,
                targetType: "project",
                targetId: project._id,
                dedupeKey
            });
        } catch (err) {
            if (err.code !== 11000) {
                console.error("Unexpected error in recordProjectView:", err);
            }
        }
    },

    /**
     * Validates candidate IDs and query, then batch records search appearances.
     */
    async recordSearchAppearances(viewerId, candidateIds, rawQuery) {
        try {
            if (!viewerId || !candidateIds || !Array.isArray(candidateIds) || candidateIds.length === 0) {
                return { count: 0 };
            }

            const trimmedQuery = rawQuery ? String(rawQuery).trim() : "";
            if (trimmedQuery.length < 2) {
                return { count: 0 };
            }

            // 1. Syntactic validation of ObjectIds
            const validObjectIds = [];
            for (const id of candidateIds) {
                if (mongoose.Types.ObjectId.isValid(id)) {
                    validObjectIds.push(new mongoose.Types.ObjectId(id));
                }
            }

            if (validObjectIds.length === 0) {
                return { count: 0 };
            }

            // 2. Validate that candidates exist and match search query criteria (excluding self)
            const regex = new RegExp(escapeRegex(trimmedQuery), "i");
            const matchingUsers = await User.find({
                _id: { $in: validObjectIds, $ne: viewerId },
                $or: [
                    { name: regex },
                    { headline: regex },
                    { bio: regex },
                    { skills: regex }
                ]
            }).select("_id");

            if (matchingUsers.length === 0) {
                return { count: 0 };
            }

            const dayBucket = new Date().toISOString().split("T")[0];
            const events = matchingUsers.map(user => {
                const candidateId = user._id;
                const dedupeKey = `search_appearance:${viewerId}:${candidateId}:${trimmedQuery.toLowerCase()}:${dayBucket}`;
                return {
                    user: candidateId,
                    eventType: "search_appearance",
                    viewer: viewerId,
                    source: "search",
                    targetType: "search",
                    targetId: candidateId,
                    metadata: trimmedQuery.toLowerCase(),
                    dedupeKey
                };
            });

            // 3. Batch operations with bulkWrite (ordered: false to skip duplicate errors and continue inserting others)
            const operations = events.map(event => ({
                updateOne: {
                    filter: { dedupeKey: event.dedupeKey },
                    update: { $setOnInsert: event },
                    upsert: true
                }
            }));

            const result = await AnalyticsEvent.bulkWrite(operations, { ordered: false });
            
            return {
                count: result.upsertedCount + result.modifiedCount
            };
        } catch (err) {
            // Check if it's a bulkWrite index collision
            if (err.name === "MongoBulkWriteError" || err.code === 11000) {
                // Expected duplicate key error (some or all writes were safely deduplicated)
                // Filter out non-11000 errors if present in writeErrors array
                if (err.writeErrors) {
                    const unexpectedErrors = err.writeErrors.filter(e => e.code !== 11000);
                    if (unexpectedErrors.length > 0) {
                        console.error("Unexpected bulkWrite errors in recordSearchAppearances:", unexpectedErrors);
                    }
                }
            } else {
                console.error("Unexpected system error in recordSearchAppearances:", err);
            }
            return { count: 0 };
        }
    }
};

module.exports = analyticsService;
