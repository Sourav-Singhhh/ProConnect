const mongoose = require("mongoose");

const skillSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    normalizedName: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    }
});

module.exports = mongoose.model("Skill", skillSchema);
