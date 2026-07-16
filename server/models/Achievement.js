const mongoose = require("mongoose");

const achievementSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160
    },
    issuer: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160
    },
    achievementType: {
      type: String,
      required: true,
      enum: [
        "award",
        "honor",
        "competition",
        "hackathon",
        "scholarship",
        "recognition",
        "publication",
        "other"
      ]
    },
    issueDate: {
      type: Date,
      required: true
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: ""
    },
    credentialUrl: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: ""
    }
  },
  { timestamps: true }
);

achievementSchema.index({ user: 1, issueDate: -1, _id: 1 });

module.exports = mongoose.model("Achievement", achievementSchema);
