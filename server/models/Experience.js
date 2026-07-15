const mongoose = require("mongoose");

const experienceSchema = new mongoose.Schema(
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
            maxlength: 120
        },
        company: {
            type: String,
            required: true,
            trim: true,
            maxlength: 120
        },
        employmentType: {
            type: String,
            enum: ["full_time", "part_time", "self_employed", "freelance", "internship", "trainee"],
            required: true
        },
        location: {
            type: String,
            trim: true,
            maxlength: 160
        },
        locationType: {
            type: String,
            enum: ["onsite", "hybrid", "remote"]
        },
        startDate: {
            type: Date,
            required: true
        },
        endDate: {
            type: Date
        },
        currentlyWorking: {
            type: Boolean,
            default: false
        },
        description: {
            type: String,
            trim: true,
            maxlength: 2000
        }
    },
    { timestamps: true }
);

experienceSchema.index({ user: 1, currentlyWorking: -1, startDate: -1, _id: 1 });

module.exports = mongoose.model("Experience", experienceSchema);
