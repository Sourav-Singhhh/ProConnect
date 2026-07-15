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
    { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

userSchema.virtual("experience", {
    ref: "Experience",
    localField: "_id",
    foreignField: "user"
});

userSchema.virtual("education", {
    ref: "Education",
    localField: "_id",
    foreignField: "user"
});

userSchema.virtual("certifications", {
    ref: "Certification",
    localField: "_id",
    foreignField: "user"
});

const User = mongoose.model("User", userSchema);
module.exports = User;
