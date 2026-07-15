const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true },
        email: { type: String, required: true, unique: true, trim: true, lowercase: true },
        password: { type: String, required: true },
        headline: { type: String, default: "", trim: true },
        bio: { type: String, default: "", trim: true },
        skills: { type: [String], default: [] },
        avatar: { type: String, default: "" },
        coverImage: { type: String, default: "" },
        education: [{ school: String, degree: String, field: String, startYear: String, endYear: String }],
        experience: [{ company: String, title: String, startDate: String, endDate: String, description: String }],
        socialLinks: { linkedin: { type: String, default: "" }, github: { type: String, default: "" }, portfolio: { type: String, default: "" } },
        connections: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User"
            }
        ],
        role: {
            type: String,
            enum: ["user", "admin"],
            default: "user"
        },
        accountStatus: {
            type: String,
            enum: ["active", "suspended"],
            default: "active"
        },
        suspendedAt: {
            type: Date
        },
        suspendedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User"
        },
        suspensionReason: {
            type: String
        },
        skillsStructured: {
            type: Boolean,
            default: false
        },
        skillsMutationLock: {
            token: { type: String, default: null },
            expiresAt: { type: Date, default: null }
        }
    },
    { timestamps: true }
);

const User = mongoose.model("User", userSchema);
module.exports = User;
