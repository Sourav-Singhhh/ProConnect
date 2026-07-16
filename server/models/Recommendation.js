const mongoose = require("mongoose");

const recommendationSchema = new mongoose.Schema(
  {
    requester: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    writer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    status: {
      type: String,
      required: true,
      enum: ["pending", "completed"],
      default: "pending"
    },
    requestMessage: {
      type: String,
      trim: true,
      maxlength: 500,
      default: ""
    },
    content: {
      type: String,
      trim: true,
      maxlength: 3000,
      default: ""
    },
    relationship: {
      type: String,
      required: true,
      enum: ["manager", "colleague", "team_lead", "client", "mentor", "professor", "recruiter", "other"]
    },
    visible: {
      type: Boolean,
      required: true,
      default: false
    },
    completedAt: {
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

// Prevent duplicate pending recommendation requests between same requester and writer
recommendationSchema.index(
  { requester: 1, writer: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: "pending" } }
);

// Performance search indexes
recommendationSchema.index({ requester: 1, status: 1, visible: 1, completedAt: -1 });
recommendationSchema.index({ writer: 1, status: 1, completedAt: -1 });

module.exports = mongoose.model("Recommendation", recommendationSchema);
