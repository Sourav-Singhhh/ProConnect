const User = require("../models/User");
const Post = require("../models/Post");
const Project = require("../models/Project");
const Job = require("../models/Job");
const JobApplication = require("../models/JobApplication");
const Notification = require("../models/Notification");
const SavedItem = require("../models/SavedItem");
const AnalyticsEvent = require("../models/AnalyticsEvent");

const moderationService = {
    async resolveReportTarget(targetType, targetId) {
        if (targetType === "user") {
            return await User.findById(targetId);
        } else if (targetType === "post") {
            return await Post.findById(targetId).populate("author", "name avatar headline");
        } else if (targetType === "project") {
            return await Project.findById(targetId).populate("owner", "name avatar headline");
        } else if (targetType === "job") {
            return await Job.findById(targetId).populate("creator", "name avatar headline");
        }
        return null;
    },

    resolveTargetOwner(targetType, target) {
        if (!target) return null;
        if (targetType === "user") return target._id;
        if (targetType === "post") return target.author?._id || target.author;
        if (targetType === "project") return target.owner?._id || target.owner;
        if (targetType === "job") return target.creator?._id || target.creator;
        return null;
    },

    buildTargetPreview(targetType, target) {
        if (!target) return null;
        if (targetType === "user") {
            return {
                title: target.name,
                description: target.headline || "ProConnect member"
            };
        } else if (targetType === "post") {
            return {
                title: `Post by ${target.author?.name || "Member"}`,
                description: target.content
            };
        } else if (targetType === "project") {
            return {
                title: target.title,
                description: target.description
            };
        } else if (targetType === "job") {
            return {
                title: `${target.title} at ${target.company}`,
                description: target.description
            };
        }
        return null;
    },

    /**
     * Executes ordered cascading deletes, reporting success stages.
     * Returns { completedStages }
     */
    async removeReportedContent(targetType, targetId) {
        const completedStages = [];

        if (targetType === "post") {
            await Post.deleteOne({ _id: targetId });
            completedStages.push("target_deleted");

            await Notification.deleteMany({ relatedPost: targetId });
            completedStages.push("notifications_deleted");

            await SavedItem.deleteMany({ post: targetId });
            completedStages.push("saved_items_deleted");

        } else if (targetType === "project") {
            await Project.deleteOne({ _id: targetId });
            completedStages.push("target_deleted");

            await Notification.deleteMany({ relatedProject: targetId });
            completedStages.push("notifications_deleted");

            await SavedItem.deleteMany({ project: targetId });
            completedStages.push("saved_items_deleted");

            await AnalyticsEvent.deleteMany({ 
                eventType: "project_view", 
                targetType: "project", 
                targetId 
            });
            completedStages.push("analytics_deleted");

        } else if (targetType === "job") {
            await Job.deleteOne({ _id: targetId });
            completedStages.push("target_deleted");

            await JobApplication.deleteMany({ job: targetId });
            completedStages.push("job_applications_deleted");

            await Notification.deleteMany({ relatedJob: targetId });
            completedStages.push("notifications_deleted");

            await SavedItem.deleteMany({ job: targetId });
            completedStages.push("saved_items_deleted");
        }

        return { completedStages };
    }
};

module.exports = moderationService;
