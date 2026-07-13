const jwt = require("jsonwebtoken");

const verifyToken = (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
        return res.status(401).send("Access denied");
    }

    const token = authHeader.split(" ")[1];

    if (!token) {
        return res.status(401).send("Token missing");
    }

    try {
        const decoded = jwt.verify(token, "proconnectsecret");

        req.userId = decoded.userId;

        next();
    } catch (error) {
        return res.status(401).send("Invalid token");
    }
};

module.exports = verifyToken;