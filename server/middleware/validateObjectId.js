const mongoose = require("mongoose");

const validateObjectId = (paramNames) => {
    const names = Array.isArray(paramNames) ? paramNames : [paramNames];
    return (req, res, next) => {
        for (const name of names) {
            // Check params, body, and query
            const id = req.params[name] || req.body[name] || req.query[name];
            if (id && !mongoose.Types.ObjectId.isValid(id)) {
                return res.status(400).json({
                    error: "INVALID_OBJECT_ID",
                    message: "Invalid identifier."
                });
            }
        }
        next();
    };
};

module.exports = validateObjectId;
