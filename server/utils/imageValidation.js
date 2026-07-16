/**
 * server/utils/imageValidation.js
 *
 * Shared server-side validation for Base64-encoded image uploads.
 *
 * Why we validate on the server:
 *  - Images are stored as Base64 data URIs directly in MongoDB.
 *  - Without validation, a user can upload arbitrary binary data disguised
 *    as an image, store oversized payloads (approaching MongoDB's 16 MB
 *    document limit), or inject unexpected MIME types.
 *  - This function is the single source of truth used by all routes that
 *    accept image fields (profile avatar/cover, posts, projects).
 *
 * Usage:
 *   const { validateBase64Image } = require("../utils/imageValidation");
 *
 *   try {
 *       validateBase64Image(req.body.image);   // throws on invalid
 *   } catch (err) {
 *       return res.status(400).json({ error: "INVALID_IMAGE", message: err.message });
 *   }
 */

const ALLOWED_MIME_TYPES = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/webp"
];

const MAX_IMAGE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

// Regex validates the data URI prefix: data:<mime>;base64,
const DATA_URI_REGEX = /^data:(image\/[a-zA-Z+.-]+);base64,/;

/**
 * Validates a Base64-encoded image data URI.
 *
 * @param {string|undefined|null} base64Str - The raw value from req.body.
 * @throws {Error} With a user-friendly message if validation fails.
 * @returns {true} If the value is absent (empty/null → treated as "no image")
 *                 or passes all checks.
 */
function validateBase64Image(base64Str) {
    // Empty / absent images are allowed (callers decide if the field is required)
    if (!base64Str) return true;

    if (typeof base64Str !== "string") {
        throw new Error("Image must be a Base64-encoded string.");
    }

    const match = base64Str.match(DATA_URI_REGEX);
    if (!match) {
        throw new Error(
            "Invalid image format. Must be a valid Base64 data URI " +
            "(e.g. data:image/jpeg;base64,...)."
        );
    }

    const mimeType = match[1].toLowerCase();
    if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
        throw new Error(
            "Unsupported image type. Only JPEG, PNG, GIF, and WebP are allowed."
        );
    }

    // Estimate decoded byte size without actually decoding the full string.
    // Base64 encodes 3 bytes as 4 characters, so decoded size ≈ (len * 3) / 4.
    const base64Data = base64Str.slice(match[0].length);
    const estimatedBytes = (base64Data.length * 3) / 4;
    if (estimatedBytes > MAX_IMAGE_SIZE_BYTES) {
        throw new Error("Image must be smaller than 2 MB.");
    }

    return true;
}

module.exports = { validateBase64Image };
