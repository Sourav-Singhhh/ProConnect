const express = require("express");
const mongoose = require("mongoose");
const verifyToken = require("../middleware/authMiddleware");
const Project = require("../models/Project");
const Post = require("../models/Post");
const AnalyticsEvent = require("../models/AnalyticsEvent");
const analyticsService = require("../services/analyticsService");
const rateLimiter = require("../middleware/rateLimiter");

const router = express.Router();

// HIGH FIX #6: Added rate limiting to analytics endpoints
const searchAppearanceLimiter = rateLimiter({
    windowMs: 60 * 1000, // 1 minute
    max: 20,
    message: "Too many search appearance requests. Please try again later.",
    keyPrefix: "analytics_search"
});

// Helper to calculate percentage change
function calculateChange(current, previous) {
    if (previous === 0 && current === 0) return 0;
    if (previous === 0 && current > 0) return 100;
    return Math.round(((current - previous) / previous) * 100);
}

// GET /api/analytics/overview
// HIGH FIX #5: Added validation for req.userId before aggregations
router.get("/overview", verifyToken, async (req, res) => {
    try {
        // HIGH FIX #5: Validate req.userId before MongoDB operations
        if (!mongoose.Types.ObjectId.isValid(req.userId)) {
            return res.status(400).json({ error: "INVALID_USER_ID", message: "Invalid user ID" });
        }

        const current30DaysStart = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        const previous30DaysStart = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);

        // MEDIUM FIX #10: Combined aggregation for efficiency
        const [stats, trendsRaw, projects, posts] = await Promise.all([
            // Single aggregation combining current/previous stats
            AnalyticsEvent.aggregate([
                {
                    $match: {
                        user: new mongoose.Types.ObjectId(req.userId),
                        createdAt: { $gte: previous30DaysStart }
                    }
                },
                {
                    $group: {
                        _id: {
                            period: {
                                $cond: [
                                    { $gte: ["$createdAt", current30DaysStart] },
                                    "current",
                                    "previous"
                                ]
                            },
                            type: "$eventType"
                        },
                        count: { $sum: 1 }
                    }
                }
            ]),
            AnalyticsEvent.aggregate([
                {
                    $match: {
                        user: new mongoose.Types.ObjectId(req.userId),
                        createdAt: { $gte: current30DaysStart }
                    }
                },
                {
                    $group: {
                        _id: {
                            date: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
                            type: "$eventType"
                        },
                        count: { $sum: 1 }
                    }
                }
            ]),
            Project.find({ owner: req.userId }),
            Post.find({ author: req.userId })
        ]);

        // Parse stats from combined aggregation
        const currentMap = { profile_view: 0, search_appearance: 0, project_view: 0 };
        const previousMap = { profile_view: 0, search_appearance: 0, project_view: 0 };

        stats.forEach(item => {
            if (item._id.period === 'current') {
                currentMap[item._id.type] = item.count;
            } else {
                previousMap[item._id.type] = item.count;
            }
        });

        // 1. Calculate engagement metrics
        let postLikes = 0;
        let postComments = 0;
        posts.forEach(p => {
            postLikes += p.likes?.length || 0;
            postComments += p.comments?.length || 0;
        });

        let projectLikes = 0;
        let projectComments = 0;
        projects.forEach(p => {
            projectLikes += p.likes?.length || 0;
            projectComments += p.comments?.length || 0;
        });

        const totalEngagement = postLikes + postComments + projectLikes + projectComments;

        // 2. Generate trends (exactly 30 UTC calendar day buckets including zero counts)
        const trends = {
            profileViews: [],
            searchAppearances: [],
            projectViews: []
        };
        const dateMap = {
            profile_view: {},
            search_appearance: {},
            project_view: {}
        };

        for (let i = 29; i >= 0; i--) {
            const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
            const dateStr = d.toISOString().split("T")[0];
            dateMap.profile_view[dateStr] = 0;
            dateMap.search_appearance[dateStr] = 0;
            dateMap.project_view[dateStr] = 0;
        }

        trendsRaw.forEach(item => {
            const dateStr = item._id.date;
            const type = item._id.type;
            if (dateMap[type] && dateMap[type][dateStr] !== undefined) {
                dateMap[type][dateStr] = item.count;
            }
        });

        Object.keys(dateMap.profile_view)
            .sort()
            .forEach(dateStr => {
                trends.profileViews.push({ date: dateStr, count: dateMap.profile_view[dateStr] });
                trends.searchAppearances.push({ date: dateStr, count: dateMap.search_appearance[dateStr] });
                trends.projectViews.push({ date: dateStr, count: dateMap.project_view[dateStr] });
            });

        // 3. Calculate Top Projects (Views + Likes * 2 + Comments * 3)
        const projectViewsRaw = await AnalyticsEvent.aggregate([
            {
                $match: {
                    user: new mongoose.Types.ObjectId(req.userId),
                    eventType: "project_view",
                    createdAt: { $gte: current30DaysStart }
                }
            },
            {
                $group: {
                    _id: "$targetId",
                    count: { $sum: 1 }
                }
            }
        ]);

        const projectViewsMap = {};
        projectViewsRaw.forEach(item => {
            projectViewsMap[String(item._id)] = item.count;
        });

        const scoredProjects = projects.map(p => {
            const views = projectViewsMap[String(p._id)] || 0;
            const likes = p.likes?.length || 0;
            const comments = p.comments?.length || 0;
            const engagementScore = views + likes * 2 + comments * 3;
            return {
                _id: p._id,
                title: p.title,
                views,
                likes,
                comments,
                engagementScore,
                createdAt: p.createdAt
            };
        });

        scoredProjects.sort((a, b) => {
            if (b.engagementScore !== a.engagementScore) {
                return b.engagementScore - a.engagementScore;
            }
            if (b.views !== a.views) {
                return b.views - a.views;
            }
            if (b.createdAt.getTime() !== a.createdAt.getTime()) {
                return b.createdAt.getTime() - a.createdAt.getTime();
            }
            return String(a._id).localeCompare(String(b._id));
        });

        const topProjects = scoredProjects.slice(0, 5);

        // 4. Calculate skill credibility aggregates
        const UserSkill = require("../models/UserSkill");
        const SkillEndorsement = require("../models/SkillEndorsement");

        const userSkills = await UserSkill.find({ user: req.userId }).populate("skill");
        const userSkillIds = userSkills.map(us => us._id);

        const aggregates = await SkillEndorsement.aggregate([
            { $match: { userSkill: { $in: userSkillIds } } },
            { $group: { _id: "$userSkill", count: { $sum: 1 } } }
        ]);

        const countMap = {};
        aggregates.forEach(agg => {
            countMap[agg._id.toString()] = agg.count;
        });

        let totalEndorsements = 0;
        let endorsedSkillsCount = 0;
        let bestUserSkill = null;
        let maxEndorsements = -1;

        userSkills.forEach(us => {
            const count = countMap[us._id.toString()] || 0;
            totalEndorsements += count;
            if (count > 0) {
                endorsedSkillsCount++;
            }

            if (count > 0) {
                if (count > maxEndorsements) {
                    maxEndorsements = count;
                    bestUserSkill = us;
                } else if (count === maxEndorsements && maxEndorsements > 0) {
                    if (us.position < bestUserSkill.position) {
                        bestUserSkill = us;
                    } else if (us.position === bestUserSkill.position) {
                        if (String(us._id).localeCompare(String(bestUserSkill._id)) < 0) {
                            bestUserSkill = us;
                        }
                    }
                }
            }
        });

        const topEndorsedSkill = bestUserSkill
            ? {
                  name: bestUserSkill.skill.name,
                  endorsements: maxEndorsements
              }
            : null;

        // 5. Construct final summary contract
        res.json({
            summary: {
                profileViews: currentMap.profile_view,
                profileViewsChange: calculateChange(currentMap.profile_view, previousMap.profile_view),
                searchAppearances: currentMap.search_appearance,
                searchAppearancesChange: calculateChange(currentMap.search_appearance, previousMap.search_appearance),
                projectViews: currentMap.project_view,
                projectViewsChange: calculateChange(currentMap.project_view, previousMap.project_view),
                totalEngagement
            },
            trends,
            topProjects,
            engagementBreakdown: {
                postLikes,
                postComments,
                projectLikes,
                projectComments
            },
            skillCredibility: {
                totalEndorsements,
                endorsedSkillsCount,
                topEndorsedSkill
            }
        });
    } catch (error) {
        console.error("Error generating analytics overview:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

// POST /api/analytics/search-appearances
// HIGH FIX #6: Added rate limiting to prevent abuse
router.post("/search-appearances", verifyToken, searchAppearanceLimiter, async (req, res) => {
    try {
        const { candidateIds, query } = req.body;

        if (!candidateIds || !Array.isArray(candidateIds)) {
            return res.status(400).json({ error: "CANDIDATE_IDS_REQUIRED", message: "candidateIds array is required" });
        }

        // Validate syntax of candidate IDs
        for (const id of candidateIds) {
            if (!mongoose.Types.ObjectId.isValid(id)) {
                return res.status(400).json({ error: "INVALID_CANDIDATE_ID", message: "Invalid candidateId format" });
            }
        }

        const result = await analyticsService.recordSearchAppearances(req.userId, candidateIds, query);
        res.json({
            message: "Search appearances recorded successfully",
            count: result.count
        });
    } catch (error) {
        console.error("Error in search-appearances endpoint:", error.message);
        res.status(500).json({ error: "SERVER_ERROR", message: "Server error" });
    }
});

module.exports = router;
