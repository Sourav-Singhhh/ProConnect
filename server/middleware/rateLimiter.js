const rateLimitStore = {};

const rateLimiter = ({ windowMs, max, message, keyPrefix = "" }) => {
    return (req, res, next) => {
        const ip = req.ip || req.headers["x-forwarded-for"] || req.socket.remoteAddress;
        const key = `${keyPrefix}:${ip}`;
        const now = Date.now();

        if (!rateLimitStore[key]) {
            rateLimitStore[key] = [];
        }

        // Filter out timestamps older than the window
        rateLimitStore[key] = rateLimitStore[key].filter(timestamp => now - timestamp < windowMs);

        if (rateLimitStore[key].length >= max) {
            return res.status(429).json({
                error: "TOO_MANY_REQUESTS",
                message: message || "Too many requests. Please try again later."
            });
        }

        rateLimitStore[key].push(now);
        next();
    };
};

module.exports = rateLimiter;
