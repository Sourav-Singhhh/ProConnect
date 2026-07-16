const mongoose = require("mongoose");

const userLanguageSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    normalizedName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },
    proficiency: {
      type: String,
      required: true,
      enum: [
        "native_bilingual",
        "full_professional",
        "professional_working",
        "limited_working",
        "elementary"
      ]
    }
  },
  { timestamps: true }
);

// Compound index to guarantee uniqueness of spoken language per user
userLanguageSchema.index({ user: 1, normalizedName: 1 }, { unique: true });

module.exports = mongoose.model("UserLanguage", userLanguageSchema);
