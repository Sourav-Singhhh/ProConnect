module.exports = {
    JWT_SECRET: process.env.JWT_SECRET || "proconnectsecret",
    MONGODB_URI: process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/proconnect",
    PORT: process.env.PORT || 5000,
    CORS_ORIGIN: process.env.CORS_ORIGIN || "*"
};
