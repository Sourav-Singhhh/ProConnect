const mongoose = require("mongoose");

const skillEndorsementSchema = new mongoose.Schema(
    {
        userSkill: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "UserSkill",
            required: true
        },
        endorser: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        }
    },
    { timestamps: true }
);

skillEndorsementSchema.index({ userSkill: 1, endorser: 1 }, { unique: true });

module.exports = mongoose.model("SkillEndorsement", skillEndorsementSchema);
