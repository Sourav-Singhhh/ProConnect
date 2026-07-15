const User = require("../models/User");

const requireAdmin = async (req, res, next) => {
    try {
        const user = await User.findById(req.userId).select("role accountStatus");
        if (!user) {
            return res.status(401).send("Access denied: User not found");
        }
        if (user.accountStatus === "suspended") {
            return res.status(403).json({ message: "Account suspended", code: "ACCOUNT_SUSPENDED" });
        }
        if (user.role !== "admin") {
            return res.status(403).send("Access denied: Admin role required");
        }
        next();
    } catch (error) {
        console.error("requireAdmin error:", error);
        res.status(500).send("Server error");
    }
};

module.exports = requireAdmin;
