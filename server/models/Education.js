const mongoose = require("mongoose");

const educationSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        institution: {
            type: String,
            required: true,
            trim: true,
            maxlength: 160
        },
        degree: {
            type: String,
            required: true,
            trim: true,
            maxlength: 160
        },
        fieldOfStudy: {
            type: String,
            trim: true,
            maxlength: 160
        },
        startYear: {
            type: Number,
            required: true
        },
        endYear: {
            type: Number
        },
        currentlyStudying: {
            type: Boolean,
            default: false
        },
        grade: {
            type: String,
            trim: true,
            maxlength: 80
        },
        description: {
            type: String,
            trim: true,
            maxlength: 2000
        }
    },
    { timestamps: true }
);

educationSchema.index({ user: 1, currentlyStudying: -1, startYear: -1, _id: 1 });

module.exports = mongoose.model("Education", educationSchema);
