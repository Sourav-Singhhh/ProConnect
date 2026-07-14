const mongoose = require("mongoose");

const projectCommentSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },
        text: {
            type: String,
            required: true,
            maxlength: 1000,
            trim: true
        }
    },
    { timestamps: true }
);

const projectSchema = new mongoose.Schema(
    {
        owner: {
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
        description: {
            type: String,
            required: true,
            trim: true,
            maxlength: 3000
        },
        technologies: {
            type: [String],
            default: []
        },
        githubUrl: {
            type: String,
            default: ""
        },
        liveUrl: {
            type: String,
            default: ""
        },
        image: {
            type: String,
            default: ""
        },
        likes: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User"
            }
        ],
        comments: {
            type: [projectCommentSchema],
            default: []
        }
    },
    { timestamps: true }
);

const Project = mongoose.model("Project", projectSchema);
module.exports = Project;
