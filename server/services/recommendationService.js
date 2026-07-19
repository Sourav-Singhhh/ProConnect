const User = require("../models/User");
const ConnectionRequest = require("../models/ConnectionRequest");
const Project = require("../models/Project");
const Job = require("../models/Job");

// Normalization Helpers
const normalizeString = (val) => String(val || "").trim().toLowerCase();

const normalizeArray = (arr) => {
    if (!arr || !Array.isArray(arr)) return [];
    const normalized = arr
        .map(normalizeString)
        .filter(val => val.length > 0);
    return Array.from(new Set(normalized));
};

const getHeadlineKeywords = (headline) => {
    const stopWords = new Set([
        "a", "an", "the", "and", "or", "developer", "engineer", "professional", "student", "at", "in", "of", "for"
    ]);
    const clean = normalizeString(headline);
    const words = clean.split(/[^\w]+/).filter(word => word.length > 0 && !stopWords.has(word));
    return Array.from(new Set(words));
};

async function getRecommendations(userId, limit = 20) {
    // 1. Fetch Current User Profile
    const currentUser = await User.findById(userId).select("skills headline connections");
    if (!currentUser) {
        throw new Error("Current user not found");
    }

    // 2. Fetch Connection Requests involving current user
    const requests = await ConnectionRequest.find({
        $or: [
            { sender: userId },
            { recipient: userId }
        ]
    }).select("sender recipient");

    // 3. Build Excluded IDs Set
    const excludedUserIds = new Set();
    excludedUserIds.add(String(userId));
    if (currentUser.connections) {
        currentUser.connections.forEach(id => excludedUserIds.add(String(id)));
    }
    requests.forEach(r => {
        if (r.sender) excludedUserIds.add(String(r.sender));
        if (r.recipient) excludedUserIds.add(String(r.recipient));
    });

    // 4. Fetch Candidates
    const candidates = await User.find({
        _id: { $nin: Array.from(excludedUserIds) }
    }).select("name headline skills avatar connections");

    if (candidates.length === 0) {
        return { recommendations: [] };
    }

    // 5. Gather Projects & Jobs data
    const candidateIds = candidates.map(c => c._id);
    
    // Project technologies for current user + candidates in one query
    const projects = await Project.find({
        owner: { $in: [userId, ...candidateIds] }
    }).select("owner technologies");

    // Open jobs created by candidates in one query
    const jobs = await Job.find({
        creator: { $in: candidateIds },
        status: "Open"
    }).select("creator skills");

    // 6. Pre-calculate normalized profiles for current user
    const currentUserSkills = normalizeArray(currentUser.skills);
    const currentUserKeywords = getHeadlineKeywords(currentUser.headline);

    // Current user technologies Set
    const currentUserTechs = new Set();
    projects
        .filter(p => String(p.owner) === String(userId))
        .forEach(p => {
            normalizeArray(p.technologies).forEach(t => currentUserTechs.add(t));
        });

    // 7. Score Candidates
    const scoredCandidates = [];

    for (const candidate of candidates) {
        let skillsScore = 0;
        let mutualsScore = 0;
        let techsScore = 0;
        let headlineScore = 0;
        let jobsScore = 0;

        // Shared Skills
        const candidateSkills = normalizeArray(candidate.skills);
        const sharedSkills = candidateSkills.filter(s => currentUserSkills.includes(s));
        skillsScore = sharedSkills.length * 10;

        // Mutual Connections
        const candidateConnectionIds = (candidate.connections || []).map(String);
        const currentUserConnectionIds = new Set((currentUser.connections || []).map(String));
        const mutualIds = Array.from(new Set(candidateConnectionIds.filter(id => currentUserConnectionIds.has(id))));
        mutualsScore = mutualIds.length * 8;

        // Project Technologies
        const candidateProjects = projects.filter(p => String(p.owner) === String(candidate._id));
        const candidateTechs = new Set();
        candidateProjects.forEach(p => {
            normalizeArray(p.technologies).forEach(t => candidateTechs.add(t));
        });
        const sharedTechs = Array.from(candidateTechs).filter(t => currentUserTechs.has(t));
        techsScore = sharedTechs.length * 6;

        // Headline Keyword Similarity
        const candidateKeywords = getHeadlineKeywords(candidate.headline);
        const sharedKeywords = candidateKeywords.filter(k => currentUserKeywords.includes(k));
        headlineScore = sharedKeywords.length * 3;

        // Candidate Jobs Relevance
        const candidateJobs = jobs.filter(j => String(j.creator) === String(candidate._id));
        const jobSkills = new Set();
        candidateJobs.forEach(j => {
            normalizeArray(j.skills).forEach(s => jobSkills.add(s));
        });
        const sharedJobSkills = Array.from(jobSkills).filter(s => currentUserSkills.includes(s));
        jobsScore = sharedJobSkills.length * 2;

        const totalScore = skillsScore + mutualsScore + techsScore + headlineScore + jobsScore;

        if (totalScore >= 0) {
            // Build Positive Signals / Reasons
            const signals = [];
            if (sharedSkills.length > 0) {
                signals.push({
                    type: "skills",
                    score: skillsScore,
                    text: `${sharedSkills.length} shared skill${sharedSkills.length === 1 ? "" : "s"}`
                });
            }
            if (mutualIds.length > 0) {
                signals.push({
                    type: "mutuals",
                    score: mutualsScore,
                    text: `${mutualIds.length} mutual connection${mutualIds.length === 1 ? "" : "s"}`
                });
            }
            if (sharedTechs.length > 0) {
                const techDisplay = sharedTechs.slice(0, 2).map(t => {
                    // Try to retrieve original case from current user technologies list
                    const match = currentUser.skills?.find(orig => orig.toLowerCase() === t) || t;
                    return match;
                }).join(" and ");
                signals.push({
                    type: "projects",
                    score: techsScore,
                    text: `Uses ${techDisplay} in projects`
                });
            }
            if (sharedKeywords.length > 0) {
                signals.push({
                    type: "headline",
                    score: headlineScore,
                    text: "Similar professional interests"
                });
            }
            if (sharedJobSkills.length > 0) {
                signals.push({
                    type: "jobs",
                    score: jobsScore,
                    text: "Posts opportunities matching your skills"
                });
            }

            // Sort signals by score descending to get strongest reasons
            signals.sort((a, b) => b.score - a.score);
            const reasons = signals.slice(0, 3).map(sig => sig.text);

            scoredCandidates.push({
                candidate,
                totalScore,
                mutualConnectionCount: mutualIds.length,
                mutualIds,
                reasons
            });
        }
    }

    // 8. Sorting: score desc, mutuals count desc, id string asc
    scoredCandidates.sort((a, b) => {
        if (b.totalScore !== a.totalScore) {
            return b.totalScore - a.totalScore;
        }
        if (b.mutualConnectionCount !== a.mutualConnectionCount) {
            return b.mutualConnectionCount - a.mutualConnectionCount;
        }
        return String(a.candidate._id).localeCompare(String(b.candidate._id));
    });

    // Apply limit
    const limitedRecommendations = scoredCandidates.slice(0, limit);

    // 9. Fetch Mutual profile previews in single query
    const allMutualIds = new Set();
    limitedRecommendations.forEach(item => {
        item.mutualIds.forEach(id => allMutualIds.add(id));
    });

    const mutualProfiles = allMutualIds.size > 0
        ? await User.find({ _id: { $in: Array.from(allMutualIds) } }).select("name avatar")
        : [];

    const profileMap = {};
    mutualProfiles.forEach(u => {
        profileMap[String(u._id)] = {
            _id: u._id,
            name: u.name,
            avatar: u.avatar
        };
    });

    // 10. Format final output array
    const recommendations = limitedRecommendations.map(item => {
        const previews = item.mutualIds
            .map(id => profileMap[id])
            .filter(Boolean)
            .slice(0, 3);

        return {
            user: {
                _id: item.candidate._id,
                name: item.candidate.name,
                headline: item.candidate.headline,
                avatar: item.candidate.avatar,
                skills: item.candidate.skills
            },
            recommendationScore: item.totalScore,
            mutualConnectionCount: item.mutualConnectionCount,
            mutualConnections: previews,
            reasons: item.reasons
        };
    });

    return { recommendations };
}

module.exports = {
    getRecommendations
};
