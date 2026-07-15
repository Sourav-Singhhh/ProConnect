const jwt = require("jsonwebtoken");
const { JWT_SECRET } = require("../config");
const User = require("../models/User");

const verifyToken = async (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
        return res.status(401).send("Access denied");
    }

    const token = authHeader.split(" ")[1];

    if (!token) {
        return res.status(401).send("Token missing");
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.userId = decoded.userId;

        const user = await User.findById(req.userId).select("accountStatus");
        if (!user) {
            return res.status(401).send("User not found");
        }
        if (user.accountStatus === "suspended") {
            return res.status(403).json({ message: "Account suspended", code: "ACCOUNT_SUSPENDED" });
        }

        next();
    } catch (error) {
        return res.status(401).send("Invalid token");
    }
};

module.exports = verifyToken;