const mongoose = require("mongoose");

const certificationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160
    },
    issuingOrganization: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160
    },
    issueDate: {
      type: Date,
      required: true
    },
    expirationDate: {
      type: Date,
      default: null
    },
    doesNotExpire: {
      type: Boolean,
      required: true
    },
    credentialId: {
      type: String,
      trim: true,
      maxlength: 200,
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

certificationSchema.index({ user: 1, issueDate: -1, _id: 1 });

module.exports = mongoose.model("Certification", certificationSchema);
