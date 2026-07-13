const express = require("express");
const User = require("../models/User");
const verifyToken = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/my-profile", verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.userId)
            .select("-password")
            .populate("connections", "name headline");
        if (!user) return res.status(404).send("User not found");
        res.json(user);
    } catch (error) {
        console.error(error);
        res.status(500).send("Server error");
    }
});

router.put("/my-profile", verifyToken, async (req, res) => {
    try {
        const { headline, bio, skills, avatar, coverImage, education, experience, socialLinks } = req.body;
        const updates = {};
        if (headline !== undefined) updates.headline = headline;
        if (bio !== undefined) updates.bio = bio;
        if (skills !== undefined) updates.skills = skills;
        if (avatar !== undefined) updates.avatar = avatar;
        if (coverImage !== undefined) updates.coverImage = coverImage;
        if (education !== undefined) updates.education = education;
        if (experience !== undefined) updates.experience = experience;
        if (socialLinks !== undefined) updates.socialLinks = socialLinks;

        const user = await User.findByIdAndUpdate(req.userId, updates, {
            new: true,
            runValidators: true
        }).select("-password");

        if (!user) return res.status(404).send("User not found");
        res.json({ message: "Profile updated successfully", user });
    } catch (error) {
        console.error(error);
        res.status(500).send("Server error");
    }
});

router.get("/", verifyToken, async (req, res) => {
    try {
        const users = await User.find({ _id: { $ne: req.userId } })
            .select("name headline bio skills avatar connections")
            .sort({ name: 1 });
        res.json(users);
    } catch (error) {
        console.error(error);
        res.status(500).send("Server error");
    }
});

router.get("/:userId", verifyToken, async (req, res) => {
    try {
        const user = await User.findById(req.params.userId)
            .select("name headline bio skills avatar coverImage education experience socialLinks connections createdAt");
        if (!user) return res.status(404).send("User not found");
        res.json(user);
    } catch (error) {
        console.error(error);
        res.status(500).send("Server error");
    }
});

router.put("/:userId/connect", verifyToken, async (req, res) => {
    try {
        if (req.params.userId === req.userId) {
            return res.status(400).send("You cannot connect with yourself");
        }

        const currentUser = await User.findById(req.userId);
        const targetUser = await User.findById(req.params.userId);
        if (!targetUser) return res.status(404).send("User not found");

        const connected = currentUser.connections.some(
            (id) => id.toString() === targetUser._id.toString()
        );

        if (connected) {
            currentUser.connections.pull(targetUser._id);
            targetUser.connections.pull(currentUser._id);
        } else {
            currentUser.connections.push(targetUser._id);
            targetUser.connections.push(currentUser._id);
        }

        await Promise.all([currentUser.save(), targetUser.save()]);
        res.json({ connected: !connected, message: connected ? "Connection removed" : "Connected successfully" });
    } catch (error) {
        console.error(error);
        res.status(500).send("Server error");
    }
});

module.exports = router;
