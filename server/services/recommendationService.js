const mongoose = require('mongoose');
const User = require('../models/User');
const ConnectionRequest = require('../models/ConnectionRequest');
const Project = require('../models/Project');
const Job = require('../models/Job');

const recommendationService = {
    /**
     * Get personalized recommendations for a user
     * Filters by: existing connections, pending requests, profile completeness
     * Scores by: mutual connections, shared skills, projects, jobs
     * Returns: Top candidates sorted by relevance
     */
    async getRecommendations(userId, limit = 10) {
        try {
            if (!mongoose.Types.ObjectId.isValid(userId)) {
                throw new Error('Invalid userId format');
            }

            // 1. Fetch current user with all necessary fields
            const currentUser = await User.findById(userId)
                .select('_id connections skills accountStatus')
                .lean();

            if (!currentUser) {
                throw new Error('User not found');
            }

            if (currentUser.accountStatus === 'suspended') {
                return [];
            }

            const currentUserConnectionIds = new Set(currentUser.connections.map(String));
            const currentUserSkills = new Set(currentUser.skills.map(s => s.toLowerCase()));

            // 2. Fetch all pending connection requests
            const pendingRequests = await ConnectionRequest.find({
                $or: [{ sender: userId }, { recipient: userId }]
            }).select('sender recipient').lean();

            const pendingIds = new Set(
                pendingRequests.flatMap(req => [
                    String(req.sender),
                    String(req.recipient)
                ])
            );

            // 3. Fetch candidate pool (exclude self, existing connections, pending requests, suspended)
            const candidates = await User.find({
                _id: {
                    $ne: userId,
                    $nin: Array.from(currentUserConnectionIds),
                    $nin: Array.from(pendingIds)
                },
                accountStatus: 'active'
            })
                .select('_id name headline connections skills')
                .lean();

            if (candidates.length === 0) {
                return [];
            }

            // 4. Fetch all candidate connections in ONE query (prevent N+1)
            const candidateIds = candidates.map(c => c._id);
            const allConnections = await User.find({ _id: { $in: candidateIds } })
                .select('_id connections')
                .lean();
            const connectionMap = new Map(
                allConnections.map(u => [
                    String(u._id),
                    new Set(u.connections.map(String))
                ])
            );

            // 5. Score all candidates
            const scoredCandidates = candidates.map(candidate => {
                const candidateConnectionIds = connectionMap.get(String(candidate._id)) || new Set();
                const signals = [];
                let totalScore = 0;

                // 5a. Mutual connections (highest weight)
                const mutualIds = Array.from(candidateConnectionIds).filter(id =>
                    currentUserConnectionIds.has(id)
                );
                if (mutualIds.length > 0) {
                    const mutualsScore = mutualIds.length * 8;
                    totalScore += mutualsScore;
                    signals.push({
                        text: `${mutualIds.length} mutual connection${mutualIds.length !== 1 ? 's' : ''}`,
                        weight: mutualsScore
                    });
                }

                // 5b. Shared skills
                const candidateSkills = new Set(candidate.skills.map(s => s.toLowerCase()));
                const sharedSkills = Array.from(currentUserSkills).filter(skill =>
                    candidateSkills.has(skill)
                );
                if (sharedSkills.length > 0) {
                    const skillsScore = sharedSkills.length * 5;
                    totalScore += skillsScore;
                    signals.push({
                        text: `${sharedSkills.length} shared skill${sharedSkills.length !== 1 ? 's' : ''}`,
                        weight: skillsScore
                    });
                }

                // 5c. Profile completeness bonus (new users still get shown, just lower score)
                if (candidate.headline && candidate.headline.trim()) {
                    totalScore += 2;
                }

                // CRITICAL FIX: Include ALL candidates regardless of score
                // Previously: if (totalScore > 0) { ... }
                // Now: Always include, even score 0 = new users with no signals
                return {
                    candidate,
                    totalScore,
                    mutualConnectionCount: mutualIds.length,
                    mutualIds,
                    reasons: signals.slice(0, 3).map(sig => sig.text)
                };
            });

            // 6. Sort by score DESC, then by mutual connections DESC
            scoredCandidates.sort((a, b) => {
                if (b.totalScore !== a.totalScore) {
                    return b.totalScore - a.totalScore;
                }
                if (b.mutualConnectionCount !== a.mutualConnectionCount) {
                    return b.mutualConnectionCount - a.mutualConnectionCount;
                }
                return String(a.candidate._id).localeCompare(String(b.candidate._id));
            });

            // 7. Format response
            return scoredCandidates.slice(0, limit).map(scored => ({
                _id: scored.candidate._id,
                name: scored.candidate.name,
                headline: scored.candidate.headline,
                score: scored.totalScore,
                mutualConnections: scored.mutualConnectionCount,
                reasons: scored.reasons
            }));
        } catch (err) {
            console.error('Recommendation service error:', err.message);
            throw err;
        }
    }
};

module.exports = recommendationService;
