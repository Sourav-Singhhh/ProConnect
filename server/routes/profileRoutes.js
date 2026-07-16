const express = require("express");
const mongoose = require("mongoose");
const verifyToken = require("../middleware/authMiddleware");
const User = require("../models/User");
const Experience = require("../models/Experience");
const Education = require("../models/Education");
const Certification = require("../models/Certification");
const Achievement = require("../models/Achievement");
const UserLanguage = require("../models/UserLanguage");
const Recommendation = require("../models/Recommendation");
const Notification = require("../models/Notification");

const router = express.Router();

// Helper to convert YYYY-MM string to Date object (first day of UTC month)
function parseMonthStringToDate(monthStr) {
    if (!monthStr || typeof monthStr !== "string") return null;
    const regex = /^(\d{4})-(\d{2})$/;
    const match = monthStr.match(regex);
    if (!match) return null;
    const year = parseInt(match[1], 10);
    const month = parseInt(match[2], 10);
    if (month < 1 || month > 12) return null;
    return new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
}

// Helper to normalize language names
function normalizeLanguageName(name) {
    if (!name || typeof name !== "string") return null;
    const clean = name.normalize("NFKC").trim().replace(/\s+/g, " ");
    if (!clean) return null;
    return {
        displayName: clean,
        normalizedName: clean.toLowerCase()
    };
}

// -------------------------------------------------------------
// EXPERIENCE ENDPOINTS
// -------------------------------------------------------------

// POST /api/profile/experience
router.post("/experience", verifyToken, async (req, res) => {
    try {
        const { title, company, employmentType, location, locationType, startMonth, endMonth, currentlyWorking, description } = req.body;

        // Invariants checking
        if (!title || !title.trim() || !company || !company.trim() || !employmentType || !startMonth) {
            return res.status(400).json({
                error: "EXPERIENCE_REQUIRED_FIELD",
                message: "Required fields are missing."
            });
        }

        const validEmploymentTypes = ["full_time", "part_time", "self_employed", "freelance", "internship", "trainee"];
        if (!validEmploymentTypes.includes(employmentType)) {
            return res.status(400).json({
                error: "EXPERIENCE_INVALID_EMPLOYMENT_TYPE",
                message: "Invalid employment type value."
            });
        }

        if (locationType && !["onsite", "hybrid", "remote"].includes(locationType)) {
            return res.status(400).json({
                error: "EXPERIENCE_INVALID_LOCATION_TYPE",
                message: "Invalid location type value."
            });
        }

        const parsedStart = parseMonthStringToDate(startMonth);
        if (!parsedStart) {
            return res.status(400).json({
                error: "EXPERIENCE_INVALID_START_MONTH",
                message: "Invalid start month format."
            });
        }

        const currentUTC = new Date();
        const currentYear = currentUTC.getUTCFullYear();
        const currentMonth = currentUTC.getUTCMonth();
        const parsedStartYear = parsedStart.getUTCFullYear();
        const parsedStartMonth = parsedStart.getUTCMonth();

        if (parsedStartYear > currentYear || (parsedStartYear === currentYear && parsedStartMonth > currentMonth)) {
            return res.status(400).json({
                error: "EXPERIENCE_FUTURE_START_MONTH",
                message: "Start month cannot be in the future."
            });
        }

        let parsedEnd = null;
        if (currentlyWorking) {
            if (endMonth) {
                return res.status(400).json({
                    error: "EXPERIENCE_CURRENT_END_DATE_CONFLICT",
                    message: "End month must be empty when currently working."
                });
            }
        } else {
            if (!endMonth) {
                return res.status(400).json({
                    error: "EXPERIENCE_END_DATE_REQUIRED",
                    message: "End month is required."
                });
            }
            parsedEnd = parseMonthStringToDate(endMonth);
            if (!parsedEnd) {
                return res.status(400).json({
                    error: "EXPERIENCE_INVALID_END_MONTH",
                    message: "Invalid end month format."
                });
            }
            if (parsedEnd < parsedStart) {
                return res.status(400).json({
                    error: "EXPERIENCE_INVALID_DATE_RANGE",
                    message: "End month cannot be before start month."
                });
            }
        }

        const experience = await Experience.create({
            user: req.userId,
            title: title.trim(),
            company: company.trim(),
            employmentType,
            location: location ? location.trim() : undefined,
            locationType: locationType || undefined,
            startDate: parsedStart,
            endDate: parsedEnd,
            currentlyWorking: !!currentlyWorking,
            description: description ? description.trim() : undefined
        });

        res.status(201).json(experience);
    } catch (error) {
        console.error("Create experience error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// PATCH /api/profile/experience/:experienceId
router.patch("/experience/:experienceId", verifyToken, async (req, res) => {
    try {
        const { experienceId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(experienceId)) {
            return res.status(400).json({
                error: "INVALID_EXPERIENCE_ID",
                message: "Invalid experience ID format."
            });
        }

        const { title, company, employmentType, location, locationType, startMonth, endMonth, currentlyWorking, description } = req.body;

        // Validation checks on updates
        if (title !== undefined && (!title || !title.trim())) {
            return res.status(400).json({
                error: "EXPERIENCE_REQUIRED_FIELD",
                message: "Required fields are missing."
            });
        }
        if (company !== undefined && (!company || !company.trim())) {
            return res.status(400).json({
                error: "EXPERIENCE_REQUIRED_FIELD",
                message: "Required fields are missing."
            });
        }
        if (employmentType !== undefined) {
            const validEmploymentTypes = ["full_time", "part_time", "self_employed", "freelance", "internship", "trainee"];
            if (!validEmploymentTypes.includes(employmentType)) {
                return res.status(400).json({
                    error: "EXPERIENCE_INVALID_EMPLOYMENT_TYPE",
                    message: "Invalid employment type value."
                });
            }
        }
        if (locationType && !["onsite", "hybrid", "remote"].includes(locationType)) {
            return res.status(400).json({
                error: "EXPERIENCE_INVALID_LOCATION_TYPE",
                message: "Invalid location type value."
            });
        }

        // Fetch to check date ranges chronologically
        const existing = await Experience.findOne({ _id: experienceId, user: req.userId });
        if (!existing) {
            return res.status(404).json({
                error: "EXPERIENCE_NOT_FOUND",
                message: "Experience record not found."
            });
        }

        let parsedStart = existing.startDate;
        if (startMonth !== undefined) {
            parsedStart = parseMonthStringToDate(startMonth);
            if (!parsedStart) {
                return res.status(400).json({
                    error: "EXPERIENCE_INVALID_START_MONTH",
                    message: "Invalid start month format."
                });
            }
            const currentUTC = new Date();
            const currentYear = currentUTC.getUTCFullYear();
            const currentMonth = currentUTC.getUTCMonth();
            const parsedStartYear = parsedStart.getUTCFullYear();
            const parsedStartMonth = parsedStart.getUTCMonth();

            if (parsedStartYear > currentYear || (parsedStartYear === currentYear && parsedStartMonth > currentMonth)) {
                return res.status(400).json({
                    error: "EXPERIENCE_FUTURE_START_MONTH",
                    message: "Start month cannot be in the future."
                });
            }
        }

        let parsedEnd = existing.endDate;
        const isCurrentlyWorking = currentlyWorking !== undefined ? !!currentlyWorking : existing.currentlyWorking;

        if (isCurrentlyWorking) {
            if (endMonth) {
                return res.status(400).json({
                    error: "EXPERIENCE_CURRENT_END_DATE_CONFLICT",
                    message: "End month must be empty when currently working."
                });
            }
            parsedEnd = null;
        } else {
            if (endMonth !== undefined) {
                if (!endMonth) {
                    return res.status(400).json({
                        error: "EXPERIENCE_END_DATE_REQUIRED",
                        message: "End month is required."
                    });
                }
                parsedEnd = parseMonthStringToDate(endMonth);
                if (!parsedEnd) {
                    return res.status(400).json({
                        error: "EXPERIENCE_INVALID_END_MONTH",
                        message: "Invalid end month format."
                    });
                }
            } else if (existing.currentlyWorking && currentlyWorking === false) {
                // Flipped currentlyWorking to false without supplying endMonth
                return res.status(400).json({
                    error: "EXPERIENCE_END_DATE_REQUIRED",
                    message: "End month is required."
                });
            }
            
            if (parsedEnd && parsedEnd < parsedStart) {
                return res.status(400).json({
                    error: "EXPERIENCE_INVALID_DATE_RANGE",
                    message: "End month cannot be before start month."
                });
            }
        }

        // Apply updates
        const updates = {};
        if (title !== undefined) updates.title = title.trim();
        if (company !== undefined) updates.company = company.trim();
        if (employmentType !== undefined) updates.employmentType = employmentType;
        if (location !== undefined) updates.location = location ? location.trim() : undefined;
        if (locationType !== undefined) updates.locationType = locationType || undefined;
        updates.startDate = parsedStart;
        updates.endDate = parsedEnd;
        updates.currentlyWorking = isCurrentlyWorking;
        if (description !== undefined) updates.description = description ? description.trim() : undefined;

        const updated = await Experience.findOneAndUpdate(
            { _id: experienceId, user: req.userId },
            { $set: updates },
            { new: true, runValidators: true }
        );

        res.json(updated);
    } catch (error) {
        console.error("Update experience error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// DELETE /api/profile/experience/:experienceId
router.delete("/experience/:experienceId", verifyToken, async (req, res) => {
    try {
        const { experienceId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(experienceId)) {
            return res.status(400).json({
                error: "INVALID_EXPERIENCE_ID",
                message: "Invalid experience ID format."
            });
        }

        const deleted = await Experience.findOneAndDelete({ _id: experienceId, user: req.userId });
        if (!deleted) {
            return res.status(404).json({
                error: "EXPERIENCE_NOT_FOUND",
                message: "Experience record not found."
            });
        }

        res.json({ message: "Experience record deleted successfully" });
    } catch (error) {
        console.error("Delete experience error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// -------------------------------------------------------------
// EDUCATION ENDPOINTS
// -------------------------------------------------------------

// POST /api/profile/education
router.post("/education", verifyToken, async (req, res) => {
    try {
        const { institution, degree, fieldOfStudy, startYear, endYear, currentlyStudying, grade, description } = req.body;

        if (!institution || !institution.trim() || !degree || !degree.trim() || startYear === undefined) {
            return res.status(400).json({
                error: "EDUCATION_REQUIRED_FIELD",
                message: "Required fields are missing."
            });
        }

        const sYear = parseInt(startYear, 10);
        const currentYear = new Date().getUTCFullYear();
        if (isNaN(sYear) || sYear < 1900 || sYear > currentYear + 10) {
            return res.status(400).json({
                error: "EDUCATION_INVALID_START_YEAR",
                message: "Invalid start year range."
            });
        }

        let eYear = null;
        if (currentlyStudying) {
            if (endYear !== undefined && endYear !== null && endYear !== "") {
                eYear = parseInt(endYear, 10);
                if (isNaN(eYear) || eYear < sYear) {
                    return res.status(400).json({
                        error: "EDUCATION_INVALID_END_YEAR",
                        message: "Expected end year cannot be before start year."
                    });
                }
            }
        } else {
            if (endYear === undefined || endYear === null || endYear === "") {
                return res.status(400).json({
                    error: "EDUCATION_END_YEAR_REQUIRED",
                    message: "End year is required."
                });
            }
            eYear = parseInt(endYear, 10);
            if (isNaN(eYear) || eYear < sYear) {
                return res.status(400).json({
                    error: "EDUCATION_INVALID_YEAR_RANGE",
                    message: "End year cannot be before start year."
                });
            }
        }

        const education = await Education.create({
            user: req.userId,
            institution: institution.trim(),
            degree: degree.trim(),
            fieldOfStudy: fieldOfStudy ? fieldOfStudy.trim() : undefined,
            startYear: sYear,
            endYear: eYear,
            currentlyStudying: !!currentlyStudying,
            grade: grade ? grade.trim() : undefined,
            description: description ? description.trim() : undefined
        });

        res.status(201).json(education);
    } catch (error) {
        console.error("Create education error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// PATCH /api/profile/education/:educationId
router.patch("/education/:educationId", verifyToken, async (req, res) => {
    try {
        const { educationId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(educationId)) {
            return res.status(400).json({
                error: "INVALID_EDUCATION_ID",
                message: "Invalid education ID format."
            });
        }

        const { institution, degree, fieldOfStudy, startYear, endYear, currentlyStudying, grade, description } = req.body;

        if (institution !== undefined && (!institution || !institution.trim())) {
            return res.status(400).json({
                error: "EDUCATION_REQUIRED_FIELD",
                message: "Required fields are missing."
            });
        }
        if (degree !== undefined && (!degree || !degree.trim())) {
            return res.status(400).json({
                error: "EDUCATION_REQUIRED_FIELD",
                message: "Required fields are missing."
            });
        }

        const existing = await Education.findOne({ _id: educationId, user: req.userId });
        if (!existing) {
            return res.status(404).json({
                error: "EDUCATION_NOT_FOUND",
                message: "Education record not found."
            });
        }

        let sYear = existing.startYear;
        if (startYear !== undefined) {
            sYear = parseInt(startYear, 10);
            const currentYear = new Date().getUTCFullYear();
            if (isNaN(sYear) || sYear < 1900 || sYear > currentYear + 10) {
                return res.status(400).json({
                    error: "EDUCATION_INVALID_START_YEAR",
                    message: "Invalid start year range."
                });
            }
        }

        let eYear = existing.endYear;
        const isCurrentlyStudying = currentlyStudying !== undefined ? !!currentlyStudying : existing.currentlyStudying;

        if (isCurrentlyStudying) {
            if (endYear !== undefined && endYear !== null && endYear !== "") {
                eYear = parseInt(endYear, 10);
                if (isNaN(eYear) || eYear < sYear) {
                    return res.status(400).json({
                        error: "EDUCATION_INVALID_END_YEAR",
                        message: "Expected end year cannot be before start year."
                    });
                }
            } else {
                eYear = null;
            }
        } else {
            if (endYear !== undefined && endYear !== null && endYear !== "") {
                eYear = parseInt(endYear, 10);
                if (isNaN(eYear) || eYear < sYear) {
                    return res.status(400).json({
                        error: "EDUCATION_INVALID_YEAR_RANGE",
                        message: "End year cannot be before start year."
                    });
                }
            } else if (existing.currentlyStudying && currentlyStudying === false) {
                return res.status(400).json({
                    error: "EDUCATION_END_YEAR_REQUIRED",
                    message: "End year is required."
                });
            }
        }

        const updates = {};
        if (institution !== undefined) updates.institution = institution.trim();
        if (degree !== undefined) updates.degree = degree.trim();
        if (fieldOfStudy !== undefined) updates.fieldOfStudy = fieldOfStudy ? fieldOfStudy.trim() : undefined;
        updates.startYear = sYear;
        updates.endYear = eYear;
        updates.currentlyStudying = isCurrentlyStudying;
        if (grade !== undefined) updates.grade = grade ? grade.trim() : undefined;
        if (description !== undefined) updates.description = description ? description.trim() : undefined;

        const updated = await Education.findOneAndUpdate(
            { _id: educationId, user: req.userId },
            { $set: updates },
            { new: true, runValidators: true }
        );

        res.json(updated);
    } catch (error) {
        console.error("Update education error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// DELETE /api/profile/education/:educationId
router.delete("/education/:educationId", verifyToken, async (req, res) => {
    try {
        const { educationId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(educationId)) {
            return res.status(400).json({
                error: "INVALID_EDUCATION_ID",
                message: "Invalid education ID format."
            });
        }

        const deleted = await Education.findOneAndDelete({ _id: educationId, user: req.userId });
        if (!deleted) {
            return res.status(404).json({
                error: "EDUCATION_NOT_FOUND",
                message: "Education record not found."
            });
        }

        res.json({ message: "Education record deleted successfully" });
    } catch (error) {
        console.error("Delete education error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// -------------------------------------------------------------
// TIMELINE READ ENDPOINT
// -------------------------------------------------------------

// GET /api/profile/timeline/:userId
router.get("/timeline/:userId", verifyToken, async (req, res) => {
    try {
        const { userId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({
                error: "INVALID_USER_ID",
                message: "Invalid user ID format."
            });
        }

        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                error: "USER_NOT_FOUND",
                message: "User not found."
            });
        }

        // Fetch experience and education in parallel
        const [experience, education] = await Promise.all([
            Experience.find({ user: userId }).sort({ currentlyWorking: -1, startDate: -1, _id: 1 }),
            Education.find({ user: userId }).sort({ currentlyStudying: -1, startYear: -1, _id: 1 })
        ]);

        res.json({ experience, education });
    } catch (error) {
        console.error("Fetch timeline error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// -------------------------------------------------------------
// CERTIFICATION ENDPOINTS
// -------------------------------------------------------------

// POST /api/profile/certification
router.post("/certification", verifyToken, async (req, res) => {
    try {
        if (!Object.prototype.hasOwnProperty.call(req.body, "doesNotExpire") || typeof req.body.doesNotExpire !== "boolean") {
            return res.status(400).json({
                error: "CERTIFICATION_INVALID_EXPIRATION_FLAG",
                message: "doesNotExpire must be a boolean."
            });
        }

        const { name, issuingOrganization, issueMonth, doesNotExpire, expirationMonth, credentialId, credentialUrl } = req.body;

        if (!name || !name.trim() || !issuingOrganization || !issuingOrganization.trim() || !issueMonth) {
            return res.status(400).json({
                error: "CERTIFICATION_REQUIRED_FIELD",
                message: "Required fields are missing."
            });
        }

        const parsedIssue = parseMonthStringToDate(issueMonth);
        if (!parsedIssue) {
            return res.status(400).json({
                error: "CERTIFICATION_INVALID_ISSUE_MONTH",
                message: "Invalid issue month format."
            });
        }

        const currentUTC = new Date();
        const currentYear = currentUTC.getUTCFullYear();
        const currentMonth = currentUTC.getUTCMonth();
        const parsedIssueYear = parsedIssue.getUTCFullYear();
        const parsedIssueMonth = parsedIssue.getUTCMonth();

        if (parsedIssueYear > currentYear || (parsedIssueYear === currentYear && parsedIssueMonth > currentMonth)) {
            return res.status(400).json({
                error: "CERTIFICATION_FUTURE_ISSUE_MONTH",
                message: "Issue month cannot be in the future."
            });
        }

        let parsedExpiration = null;
        if (doesNotExpire) {
            if (expirationMonth !== undefined && expirationMonth !== null && expirationMonth !== "") {
                return res.status(400).json({
                    error: "CERTIFICATION_CURRENT_EXPIRATION_CONFLICT",
                    message: "Expiration month must be empty when certification does not expire."
                });
            }
        } else {
            if (expirationMonth !== undefined && expirationMonth !== null && expirationMonth !== "") {
                parsedExpiration = parseMonthStringToDate(expirationMonth);
                if (!parsedExpiration) {
                    return res.status(400).json({
                        error: "CERTIFICATION_INVALID_EXPIRATION_MONTH",
                        message: "Invalid expiration month format."
                    });
                }
                if (parsedExpiration < parsedIssue) {
                    return res.status(400).json({
                        error: "CERTIFICATION_EXPIRATION_BEFORE_ISSUE",
                        message: "Expiration month cannot be before issue month."
                    });
                }
            }
        }

        let normalizedUrl = "";
        if (Object.prototype.hasOwnProperty.call(req.body, "credentialUrl") && req.body.credentialUrl !== null) {
            if (typeof req.body.credentialUrl !== "string") {
                return res.status(400).json({
                    error: "CERTIFICATION_INVALID_URL",
                    message: "Invalid credential URL."
                });
            }
            const trimmedUrl = req.body.credentialUrl.trim();
            if (trimmedUrl !== "") {
                try {
                    const parsedUrl = new URL(trimmedUrl);
                    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
                        return res.status(400).json({
                            error: "CERTIFICATION_INVALID_URL",
                            message: "Invalid credential URL."
                        });
                    }
                    normalizedUrl = trimmedUrl;
                } catch (e) {
                    return res.status(400).json({
                        error: "CERTIFICATION_INVALID_URL",
                        message: "Invalid credential URL."
                    });
                }
            }
        }

        const certification = await Certification.create({
            user: req.userId,
            name: name.trim(),
            issuingOrganization: issuingOrganization.trim(),
            issueDate: parsedIssue,
            expirationDate: parsedExpiration,
            doesNotExpire,
            credentialId: credentialId ? credentialId.trim() : "",
            credentialUrl: normalizedUrl
        });

        res.status(201).json(certification);
    } catch (error) {
        console.error("Create certification error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// PATCH /api/profile/certification/:certificationId
router.patch("/certification/:certificationId", verifyToken, async (req, res) => {
    try {
        const { certificationId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(certificationId)) {
            return res.status(400).json({
                error: "INVALID_CERTIFICATION_ID",
                message: "Invalid certification ID format."
            });
        }

        if (Object.prototype.hasOwnProperty.call(req.body, "doesNotExpire") && typeof req.body.doesNotExpire !== "boolean") {
            return res.status(400).json({
                error: "CERTIFICATION_INVALID_EXPIRATION_FLAG",
                message: "doesNotExpire must be a boolean."
            });
        }

        const existing = await Certification.findOne({ _id: certificationId, user: req.userId });
        if (!existing) {
            return res.status(404).json({
                error: "CERTIFICATION_NOT_FOUND",
                message: "Certification not found."
            });
        }

        // Validate explicitly supplied request properties types
        if (req.body.name !== undefined && (typeof req.body.name !== "string" || !req.body.name.trim())) {
            return res.status(400).json({
                error: "CERTIFICATION_REQUIRED_FIELD",
                message: "Required fields are missing."
            });
        }
        if (req.body.issuingOrganization !== undefined && (typeof req.body.issuingOrganization !== "string" || !req.body.issuingOrganization.trim())) {
            return res.status(400).json({
                error: "CERTIFICATION_REQUIRED_FIELD",
                message: "Required fields are missing."
            });
        }

        // Merge state
        const merged = {
            name: req.body.name !== undefined ? req.body.name.trim() : existing.name,
            issuingOrganization: req.body.issuingOrganization !== undefined ? req.body.issuingOrganization.trim() : existing.issuingOrganization,
            doesNotExpire: req.body.doesNotExpire !== undefined ? req.body.doesNotExpire : existing.doesNotExpire,
            credentialId: req.body.credentialId !== undefined ? (typeof req.body.credentialId === "string" ? req.body.credentialId.trim() : "") : existing.credentialId,
            credentialUrl: existing.credentialUrl
        };

        if (req.body.issueMonth !== undefined) {
            const parsedIssue = parseMonthStringToDate(req.body.issueMonth);
            if (!parsedIssue) {
                return res.status(400).json({
                    error: "CERTIFICATION_INVALID_ISSUE_MONTH",
                    message: "Invalid issue month format."
                });
            }
            const currentUTC = new Date();
            const currentYear = currentUTC.getUTCFullYear();
            const currentMonth = currentUTC.getUTCMonth();
            const parsedIssueYear = parsedIssue.getUTCFullYear();
            const parsedIssueMonth = parsedIssue.getUTCMonth();

            if (parsedIssueYear > currentYear || (parsedIssueYear === currentYear && parsedIssueMonth > currentMonth)) {
                return res.status(400).json({
                    error: "CERTIFICATION_FUTURE_ISSUE_MONTH",
                    message: "Issue month cannot be in the future."
                });
            }
            merged.issueDate = parsedIssue;
        } else {
            merged.issueDate = existing.issueDate;
        }

        // Expiration logic on merged state
        if (merged.doesNotExpire) {
            if (req.body.expirationMonth !== undefined && req.body.expirationMonth !== null && req.body.expirationMonth !== "") {
                return res.status(400).json({
                    error: "CERTIFICATION_CURRENT_EXPIRATION_CONFLICT",
                    message: "Expiration month must be empty when certification does not expire."
                });
            }
            merged.expirationDate = null;
        } else {
            if (req.body.expirationMonth !== undefined) {
                if (req.body.expirationMonth === null || req.body.expirationMonth === "") {
                    merged.expirationDate = null;
                } else {
                    const parsedExpiration = parseMonthStringToDate(req.body.expirationMonth);
                    if (!parsedExpiration) {
                        return res.status(400).json({
                            error: "CERTIFICATION_INVALID_EXPIRATION_MONTH",
                            message: "Invalid expiration month format."
                        });
                    }
                    if (parsedExpiration < merged.issueDate) {
                        return res.status(400).json({
                            error: "CERTIFICATION_EXPIRATION_BEFORE_ISSUE",
                            message: "Expiration month cannot be before issue month."
                        });
                    }
                    merged.expirationDate = parsedExpiration;
                }
            } else {
                // If it doesn't expire, keep existing but check date boundaries if issueMonth changed
                merged.expirationDate = existing.expirationDate;
                if (merged.expirationDate && merged.expirationDate < merged.issueDate) {
                    return res.status(400).json({
                        error: "CERTIFICATION_EXPIRATION_BEFORE_ISSUE",
                        message: "Expiration month cannot be before issue month."
                    });
                }
            }
        }

        // Credential URL validation in PATCH
        if (Object.prototype.hasOwnProperty.call(req.body, "credentialUrl")) {
            if (req.body.credentialUrl === null || req.body.credentialUrl === "") {
                merged.credentialUrl = "";
            } else {
                if (typeof req.body.credentialUrl !== "string") {
                    return res.status(400).json({
                        error: "CERTIFICATION_INVALID_URL",
                        message: "Invalid credential URL."
                    });
                }
                const trimmedUrl = req.body.credentialUrl.trim();
                if (trimmedUrl === "") {
                    merged.credentialUrl = "";
                } else {
                    try {
                        const parsedUrl = new URL(trimmedUrl);
                        if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
                            return res.status(400).json({
                                error: "CERTIFICATION_INVALID_URL",
                                message: "Invalid credential URL."
                            });
                        }
                        merged.credentialUrl = trimmedUrl;
                    } catch (e) {
                        return res.status(400).json({
                            error: "CERTIFICATION_INVALID_URL",
                            message: "Invalid credential URL."
                        });
                    }
                }
            }
        }

        const updated = await Certification.findOneAndUpdate(
            { _id: certificationId, user: req.userId },
            { $set: merged },
            { new: true, runValidators: true }
        );

        res.json(updated);
    } catch (error) {
        console.error("Update certification error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// DELETE /api/profile/certification/:certificationId
router.delete("/certification/:certificationId", verifyToken, async (req, res) => {
    try {
        const { certificationId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(certificationId)) {
            return res.status(400).json({
                error: "INVALID_CERTIFICATION_ID",
                message: "Invalid certification ID format."
            });
        }

        const deleted = await Certification.findOneAndDelete({ _id: certificationId, user: req.userId });
        if (!deleted) {
            return res.status(404).json({
                error: "CERTIFICATION_NOT_FOUND",
                message: "Certification not found."
            });
        }

        res.json({ message: "Certification deleted successfully" });
    } catch (error) {
        console.error("Delete certification error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// GET /api/profile/certifications/:userId
router.get("/certifications/:userId", verifyToken, async (req, res) => {
    try {
        const { userId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({
                error: "INVALID_USER_ID",
                message: "Invalid user ID format."
            });
        }

        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                error: "USER_NOT_FOUND",
                message: "User not found."
            });
        }

        const certifications = await Certification.find({ user: userId }).sort({ issueDate: -1, _id: 1 });
        res.json({ certifications });
    } catch (error) {
        console.error("Fetch certifications error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// -------------------------------------------------------------
// ACHIEVEMENT ENDPOINTS
// -------------------------------------------------------------

// POST /api/profile/achievement
router.post("/achievement", verifyToken, async (req, res) => {
    try {
        const { title, issuer, achievementType, issueMonth, description, credentialUrl } = req.body;

        if (!title || !title.trim() || !issuer || !issuer.trim() || !achievementType || !issueMonth) {
            return res.status(400).json({
                error: "ACHIEVEMENT_REQUIRED_FIELD",
                message: "Required fields are missing."
            });
        }

        const validTypes = ["award", "honor", "competition", "hackathon", "scholarship", "recognition", "publication", "other"];
        if (!validTypes.includes(achievementType)) {
            return res.status(400).json({
                error: "ACHIEVEMENT_INVALID_TYPE",
                message: "Invalid achievement type value."
            });
        }

        const parsedDate = parseMonthStringToDate(issueMonth);
        if (!parsedDate) {
            return res.status(400).json({
                error: "ACHIEVEMENT_INVALID_ISSUE_MONTH",
                message: "Invalid issue month format."
            });
        }

        const now = new Date();
        const currentYear = now.getUTCFullYear();
        const currentMonth = now.getUTCMonth();
        const parsedYear = parsedDate.getUTCFullYear();
        const parsedMonth = parsedDate.getUTCMonth();
        if (parsedYear > currentYear || (parsedYear === currentYear && parsedMonth > currentMonth)) {
            return res.status(400).json({
                error: "ACHIEVEMENT_FUTURE_ISSUE_MONTH",
                message: "Issue month cannot be in the future."
            });
        }

        let trimmedUrl = "";
        if (credentialUrl) {
            trimmedUrl = credentialUrl.trim();
            if (trimmedUrl !== "") {
                try {
                    const parsedUrl = new URL(trimmedUrl);
                    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
                        return res.status(400).json({
                            error: "ACHIEVEMENT_INVALID_URL",
                            message: "Invalid credential URL."
                        });
                    }
                } catch (e) {
                    return res.status(400).json({
                        error: "ACHIEVEMENT_INVALID_URL",
                        message: "Invalid credential URL."
                    });
                }
            }
        }

        const newAchievement = await Achievement.create({
            user: req.userId,
            title: title.trim(),
            issuer: issuer.trim(),
            achievementType,
            issueDate: parsedDate,
            description: description ? description.trim() : "",
            credentialUrl: trimmedUrl
        });

        res.status(201).json(newAchievement);
    } catch (error) {
        console.error("Create achievement error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// PATCH /api/profile/achievement/:achievementId
router.patch("/achievement/:achievementId", verifyToken, async (req, res) => {
    try {
        const { achievementId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(achievementId)) {
            return res.status(400).json({
                error: "INVALID_ACHIEVEMENT_ID",
                message: "Invalid achievement ID format."
            });
        }

        const { title, issuer, achievementType, issueMonth, description, credentialUrl } = req.body;
        const updatePayload = {};

        if (title !== undefined) {
            if (!title || !title.trim()) {
                return res.status(400).json({
                    error: "ACHIEVEMENT_REQUIRED_FIELD",
                    message: "Required fields are missing."
                });
            }
            updatePayload.title = title.trim();
        }

        if (issuer !== undefined) {
            if (!issuer || !issuer.trim()) {
                return res.status(400).json({
                    error: "ACHIEVEMENT_REQUIRED_FIELD",
                    message: "Required fields are missing."
                });
            }
            updatePayload.issuer = issuer.trim();
        }

        if (achievementType !== undefined) {
            const validTypes = ["award", "honor", "competition", "hackathon", "scholarship", "recognition", "publication", "other"];
            if (!validTypes.includes(achievementType)) {
                return res.status(400).json({
                    error: "ACHIEVEMENT_INVALID_TYPE",
                    message: "Invalid achievement type value."
                });
            }
            updatePayload.achievementType = achievementType;
        }

        if (issueMonth !== undefined) {
            const parsedDate = parseMonthStringToDate(issueMonth);
            if (!parsedDate) {
                return res.status(400).json({
                    error: "ACHIEVEMENT_INVALID_ISSUE_MONTH",
                    message: "Invalid issue month format."
                });
            }

            const now = new Date();
            const currentYear = now.getUTCFullYear();
            const currentMonth = now.getUTCMonth();
            const parsedYear = parsedDate.getUTCFullYear();
            const parsedMonth = parsedDate.getUTCMonth();
            if (parsedYear > currentYear || (parsedYear === currentYear && parsedMonth > currentMonth)) {
                return res.status(400).json({
                    error: "ACHIEVEMENT_FUTURE_ISSUE_MONTH",
                    message: "Issue month cannot be in the future."
                });
            }
            updatePayload.issueDate = parsedDate;
        }

        if (description !== undefined) {
            updatePayload.description = description ? description.trim() : "";
        }

        if (credentialUrl !== undefined) {
            const trimmedUrl = credentialUrl ? credentialUrl.trim() : "";
            if (trimmedUrl === "") {
                updatePayload.credentialUrl = "";
            } else {
                try {
                    const parsedUrl = new URL(trimmedUrl);
                    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
                        return res.status(400).json({
                            error: "ACHIEVEMENT_INVALID_URL",
                            message: "Invalid credential URL."
                        });
                    }
                    updatePayload.credentialUrl = trimmedUrl;
                } catch (e) {
                    return res.status(400).json({
                        error: "ACHIEVEMENT_INVALID_URL",
                        message: "Invalid credential URL."
                    });
                }
            }
        }

        const updated = await Achievement.findOneAndUpdate(
            { _id: achievementId, user: req.userId },
            { $set: updatePayload },
            { new: true, runValidators: true }
        );

        if (!updated) {
            return res.status(404).json({
                error: "ACHIEVEMENT_NOT_FOUND",
                message: "Achievement not found."
            });
        }

        res.json(updated);
    } catch (error) {
        console.error("Update achievement error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// DELETE /api/profile/achievement/:achievementId
router.delete("/achievement/:achievementId", verifyToken, async (req, res) => {
    try {
        const { achievementId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(achievementId)) {
            return res.status(400).json({
                error: "INVALID_ACHIEVEMENT_ID",
                message: "Invalid achievement ID format."
            });
        }

        const deleted = await Achievement.findOneAndDelete({ _id: achievementId, user: req.userId });
        if (!deleted) {
            return res.status(404).json({
                error: "ACHIEVEMENT_NOT_FOUND",
                message: "Achievement not found."
            });
        }

        res.json({ message: "Achievement deleted successfully" });
    } catch (error) {
        console.error("Delete achievement error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// GET /api/profile/achievements/:userId
router.get("/achievements/:userId", verifyToken, async (req, res) => {
    try {
        const { userId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({
                error: "INVALID_USER_ID",
                message: "Invalid user ID format."
            });
        }

        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                error: "USER_NOT_FOUND",
                message: "User not found."
            });
        }

        const achievements = await Achievement.find({ user: userId }).sort({ issueDate: -1, _id: 1 });
        res.json({ achievements });
    } catch (error) {
        console.error("Fetch achievements error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// -------------------------------------------------------------
// USER LANGUAGE ENDPOINTS
// -------------------------------------------------------------

// POST /api/profile/language
router.post("/language", verifyToken, async (req, res) => {
    try {
        const { name, proficiency } = req.body;

        if (!name || !name.trim() || !proficiency) {
            return res.status(400).json({
                error: "USER_LANGUAGE_REQUIRED_FIELD",
                message: "Required fields are missing."
            });
        }

        const validProficiencies = ["native_bilingual", "full_professional", "professional_working", "limited_working", "elementary"];
        if (!validProficiencies.includes(proficiency)) {
            return res.status(400).json({
                error: "USER_LANGUAGE_INVALID_PROFICIENCY",
                message: "Invalid language proficiency."
            });
        }

        const norm = normalizeLanguageName(name);
        if (!norm) {
            return res.status(400).json({
                error: "USER_LANGUAGE_INVALID_NAME",
                message: "Invalid language name."
            });
        }

        if (norm.displayName.length > 100) {
            return res.status(400).json({
                error: "USER_LANGUAGE_INVALID_NAME",
                message: "Language name too long."
            });
        }

        const existing = await UserLanguage.findOne({ user: req.userId, normalizedName: norm.normalizedName });
        if (existing) {
            return res.status(409).json({
                error: "USER_LANGUAGE_DUPLICATE",
                message: "This language is already added to your profile."
            });
        }

        try {
            const newLanguage = await UserLanguage.create({
                user: req.userId,
                displayName: norm.displayName,
                normalizedName: norm.normalizedName,
                proficiency
            });
            res.status(201).json(newLanguage);
        } catch (error) {
            if (error.code === 11000) {
                return res.status(409).json({
                    error: "USER_LANGUAGE_DUPLICATE",
                    message: "This language is already added to your profile."
                });
            }
            throw error;
        }
    } catch (error) {
        console.error("Create language error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// PATCH /api/profile/language/:languageId
router.patch("/language/:languageId", verifyToken, async (req, res) => {
    try {
        const { languageId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(languageId)) {
            return res.status(400).json({
                error: "INVALID_USER_LANGUAGE_ID",
                message: "Invalid user language ID format."
            });
        }

        const { name, proficiency } = req.body;
        const updatePayload = {};

        if (name !== undefined) {
            if (!name || typeof name !== "string") {
                return res.status(400).json({
                    error: "USER_LANGUAGE_INVALID_NAME",
                    message: "Invalid language name."
                });
            }
            const norm = normalizeLanguageName(name);
            if (!norm) {
                return res.status(400).json({
                    error: "USER_LANGUAGE_INVALID_NAME",
                    message: "Invalid language name."
                });
            }
            if (norm.displayName.length > 100) {
                return res.status(400).json({
                    error: "USER_LANGUAGE_INVALID_NAME",
                    message: "Language name too long."
                });
            }
            updatePayload.displayName = norm.displayName;
            updatePayload.normalizedName = norm.normalizedName;
        }

        if (proficiency !== undefined) {
            if (typeof proficiency !== "string") {
                return res.status(400).json({
                    error: "USER_LANGUAGE_INVALID_PROFICIENCY",
                    message: "Invalid language proficiency."
                });
            }
            const validProficiencies = ["native_bilingual", "full_professional", "professional_working", "limited_working", "elementary"];
            if (!validProficiencies.includes(proficiency)) {
                return res.status(400).json({
                    error: "USER_LANGUAGE_INVALID_PROFICIENCY",
                    message: "Invalid language proficiency."
                });
            }
            updatePayload.proficiency = proficiency;
        }

        // Pre-read for rename duplicate checks and IDOR ownership check
        const currentDoc = await UserLanguage.findOne({ _id: languageId, user: req.userId });
        if (!currentDoc) {
            return res.status(404).json({
                error: "USER_LANGUAGE_NOT_FOUND",
                message: "Language not found."
            });
        }

        if (updatePayload.normalizedName !== undefined && updatePayload.normalizedName !== currentDoc.normalizedName) {
            const existing = await UserLanguage.findOne({
                user: req.userId,
                normalizedName: updatePayload.normalizedName,
                _id: { $ne: languageId }
            });
            if (existing) {
                return res.status(409).json({
                    error: "USER_LANGUAGE_DUPLICATE",
                    message: "This language is already added to your profile."
                });
            }
        }

        try {
            const updated = await UserLanguage.findOneAndUpdate(
                { _id: languageId, user: req.userId },
                { $set: updatePayload },
                { new: true, runValidators: true }
            );
            res.json(updated);
        } catch (error) {
            if (error.code === 11000) {
                return res.status(409).json({
                    error: "USER_LANGUAGE_DUPLICATE",
                    message: "This language is already added to your profile."
                });
            }
            throw error;
        }
    } catch (error) {
        console.error("Update language error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// DELETE /api/profile/language/:languageId
router.delete("/language/:languageId", verifyToken, async (req, res) => {
    try {
        const { languageId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(languageId)) {
            return res.status(400).json({
                error: "INVALID_USER_LANGUAGE_ID",
                message: "Invalid user language ID format."
            });
        }

        const deleted = await UserLanguage.findOneAndDelete({ _id: languageId, user: req.userId });
        if (!deleted) {
            return res.status(404).json({
                error: "USER_LANGUAGE_NOT_FOUND",
                message: "Language not found."
            });
        }

        res.json({ message: "Language deleted successfully" });
    } catch (error) {
        console.error("Delete language error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// GET /api/profile/languages/:userId
router.get("/languages/:userId", verifyToken, async (req, res) => {
    try {
        const { userId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({
                error: "INVALID_USER_ID",
                message: "Invalid user ID format."
            });
        }

        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                error: "USER_NOT_FOUND",
                message: "User not found."
            });
        }

        const languages = await UserLanguage.find({ user: userId });

        const rankMap = {
            native_bilingual: 5,
            full_professional: 4,
            professional_working: 3,
            limited_working: 2,
            elementary: 1
        };

        languages.sort((a, b) => {
            const rankA = rankMap[a.proficiency] || 0;
            const rankB = rankMap[b.proficiency] || 0;
            if (rankA !== rankB) return rankB - rankA;
            if (a.normalizedName < b.normalizedName) return -1;
            if (a.normalizedName > b.normalizedName) return 1;
            const idA = String(a._id);
            const idB = String(b._id);
            if (idA < idB) return -1;
            if (idA > idB) return 1;
            return 0;
        });

        const responsePayload = languages.map(item => ({
            _id: item._id,
            user: item.user,
            displayName: item.displayName,
            proficiency: item.proficiency,
            createdAt: item.createdAt,
            updatedAt: item.updatedAt
        }));

        res.json({ languages: responsePayload });
    } catch (error) {
        console.error("Fetch languages error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// -----------------------------------------------------------------------------
// RECOMMENDATION ENDPOINTS
// -------------------------------------------------------------

// POST /api/profile/recommendation/request
router.post("/recommendation/request", verifyToken, async (req, res) => {
    try {
        const { writerId, requestMessage, relationship } = req.body;

        if (!writerId || !relationship) {
            return res.status(400).json({
                error: "RECOMMENDATION_REQUIRED_FIELD",
                message: "Required fields are missing."
            });
        }

        if (!mongoose.Types.ObjectId.isValid(writerId)) {
            return res.status(400).json({
                error: "INVALID_USER_ID",
                message: "Invalid user ID format."
            });
        }

        if (String(writerId) === String(req.userId)) {
            return res.status(400).json({
                error: "RECOMMENDATION_SELF",
                message: "You cannot request a recommendation from yourself."
            });
        }

        const validRelationships = ["manager", "colleague", "team_lead", "client", "mentor", "professor", "recruiter", "other"];
        if (!validRelationships.includes(relationship)) {
            return res.status(400).json({
                error: "RECOMMENDATION_INVALID_RELATIONSHIP",
                message: "Invalid relationship type."
            });
        }

        // Connection Check
        const requesterUser = await User.findById(req.userId);
        if (!requesterUser || !requesterUser.connections.map(String).includes(String(writerId))) {
            return res.status(400).json({
                error: "RECOMMENDATION_NOT_CONNECTED",
                message: "You can only request recommendations from your connections."
            });
        }

        // Check for duplicate pending requests
        const existingPending = await Recommendation.findOne({
            requester: req.userId,
            writer: writerId,
            status: "pending"
        });
        if (existingPending) {
            return res.status(409).json({
                error: "RECOMMENDATION_DUPLICATE_PENDING",
                message: "You already have a pending recommendation request with this connection."
            });
        }

        const newRequest = await Recommendation.create({
            requester: req.userId,
            writer: writerId,
            status: "pending",
            requestMessage: requestMessage || "",
            relationship
        });

        // Send notification & deduplicate
        const existingNotif = await Notification.findOne({
            recipient: writerId,
            actor: req.userId,
            type: "recommendation_request",
            read: false
        });
        if (!existingNotif) {
            await Notification.create({
                recipient: writerId,
                actor: req.userId,
                type: "recommendation_request"
            });
        }

        res.status(201).json(newRequest);
    } catch (error) {
        console.error("Request recommendation error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// POST /api/profile/recommendation/respond/:recommendationId
router.post("/recommendation/respond/:recommendationId", verifyToken, async (req, res) => {
    try {
        const { recommendationId } = req.params;
        const { content, relationship } = req.body;

        if (!content || !content.trim()) {
            return res.status(400).json({
                error: "RECOMMENDATION_CONTENT_REQUIRED",
                message: "Recommendation content is required."
            });
        }

        if (!mongoose.Types.ObjectId.isValid(recommendationId)) {
            return res.status(400).json({
                error: "INVALID_RECOMMENDATION_ID",
                message: "Invalid recommendation ID format."
            });
        }

        const rec = await Recommendation.findOne({
            _id: recommendationId,
            writer: req.userId,
            status: "pending"
        });

        if (!rec) {
            return res.status(404).json({
                error: "RECOMMENDATION_NOT_FOUND",
                message: "Pending recommendation request not found."
            });
        }

        const updates = {
            status: "completed",
            content: content.trim(),
            completedAt: new Date()
        };

        if (relationship) {
            const validRelationships = ["manager", "colleague", "team_lead", "client", "mentor", "professor", "recruiter", "other"];
            if (validRelationships.includes(relationship)) {
                updates.relationship = relationship;
            }
        }

        const updated = await Recommendation.findByIdAndUpdate(
            recommendationId,
            { $set: updates },
            { new: true }
        );

        // Send notification & deduplicate
        const existingNotif = await Notification.findOne({
            recipient: rec.requester,
            actor: req.userId,
            type: "recommendation_completed",
            read: false
        });
        if (!existingNotif) {
            await Notification.create({
                recipient: rec.requester,
                actor: req.userId,
                type: "recommendation_completed"
            });
        }

        res.json(updated);
    } catch (error) {
        console.error("Respond recommendation error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// POST /api/profile/recommendation/give
router.post("/recommendation/give", verifyToken, async (req, res) => {
    try {
        const { recipientId, content, relationship } = req.body;

        if (!recipientId || !content || !content.trim() || !relationship) {
            return res.status(400).json({
                error: "RECOMMENDATION_REQUIRED_FIELD",
                message: "Required fields are missing."
            });
        }

        if (!mongoose.Types.ObjectId.isValid(recipientId)) {
            return res.status(400).json({
                error: "INVALID_USER_ID",
                message: "Invalid user ID format."
            });
        }

        if (String(recipientId) === String(req.userId)) {
            return res.status(400).json({
                error: "RECOMMENDATION_SELF",
                message: "You cannot write a recommendation for yourself."
            });
        }

        const validRelationships = ["manager", "colleague", "team_lead", "client", "mentor", "professor", "recruiter", "other"];
        if (!validRelationships.includes(relationship)) {
            return res.status(400).json({
                error: "RECOMMENDATION_INVALID_RELATIONSHIP",
                message: "Invalid relationship type."
            });
        }

        // Connection Check
        const writerUser = await User.findById(req.userId);
        if (!writerUser || !writerUser.connections.map(String).includes(String(recipientId))) {
            return res.status(400).json({
                error: "RECOMMENDATION_NOT_CONNECTED",
                message: "You can only write recommendations for your connections."
            });
        }

        // Option B Check: Detect pending request and complete it instead
        const pendingRequest = await Recommendation.findOne({
            requester: recipientId,
            writer: req.userId,
            status: "pending"
        });

        if (pendingRequest) {
            pendingRequest.status = "completed";
            pendingRequest.content = content.trim();
            pendingRequest.relationship = relationship;
            pendingRequest.completedAt = new Date();
            await pendingRequest.save();

            // Notify & deduplicate
            const existingNotif = await Notification.findOne({
                recipient: recipientId,
                actor: req.userId,
                type: "recommendation_completed",
                read: false
            });
            if (!existingNotif) {
                await Notification.create({
                    recipient: recipientId,
                    actor: req.userId,
                    type: "recommendation_completed"
                });
            }

            return res.json(pendingRequest);
        }

        // Else directly create
        const newRec = await Recommendation.create({
            requester: recipientId,
            writer: req.userId,
            status: "completed",
            content: content.trim(),
            relationship,
            completedAt: new Date(),
            visible: false // defaults to false
        });

        // Notify & deduplicate
        const existingNotif = await Notification.findOne({
            recipient: recipientId,
            actor: req.userId,
            type: "recommendation_completed",
            read: false
        });
        if (!existingNotif) {
            await Notification.create({
                recipient: recipientId,
                actor: req.userId,
                type: "recommendation_completed"
            });
        }

        res.status(201).json(newRec);
    } catch (error) {
        console.error("Give recommendation error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// PATCH /api/profile/recommendation/visibility/:recommendationId
router.patch("/recommendation/visibility/:recommendationId", verifyToken, async (req, res) => {
    try {
        const { recommendationId } = req.params;
        const { visible } = req.body;

        if (visible === undefined || typeof visible !== "boolean") {
            return res.status(400).json({
                error: "RECOMMENDATION_INVALID_VISIBILITY",
                message: "Visibility parameter must be a boolean."
            });
        }

        if (!mongoose.Types.ObjectId.isValid(recommendationId)) {
            return res.status(400).json({
                error: "INVALID_RECOMMENDATION_ID",
                message: "Invalid recommendation ID format."
            });
        }

        const rec = await Recommendation.findOne({
            _id: recommendationId,
            requester: req.userId
        });

        if (!rec) {
            return res.status(404).json({
                error: "RECOMMENDATION_NOT_FOUND",
                message: "Recommendation not found."
            });
        }

        rec.visible = visible;
        await rec.save();

        res.json(rec);
    } catch (error) {
        console.error("Visibility toggle error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// PATCH /api/profile/recommendation/edit/:recommendationId
router.patch("/recommendation/edit/:recommendationId", verifyToken, async (req, res) => {
    try {
        const { recommendationId } = req.params;
        const { content, relationship } = req.body;

        if (!mongoose.Types.ObjectId.isValid(recommendationId)) {
            return res.status(400).json({
                error: "INVALID_RECOMMENDATION_ID",
                message: "Invalid recommendation ID format."
            });
        }

        const rec = await Recommendation.findOne({
            _id: recommendationId,
            writer: req.userId,
            status: "completed"
        });

        if (!rec) {
            return res.status(404).json({
                error: "RECOMMENDATION_NOT_FOUND",
                message: "Recommendation not found."
            });
        }

        const updates = {};
        if (content !== undefined) {
            if (!content || !content.trim()) {
                return res.status(400).json({
                    error: "RECOMMENDATION_CONTENT_REQUIRED",
                    message: "Recommendation content is required."
                });
            }
            updates.content = content.trim();
        }

        if (relationship !== undefined) {
            const validRelationships = ["manager", "colleague", "team_lead", "client", "mentor", "professor", "recruiter", "other"];
            if (!validRelationships.includes(relationship)) {
                return res.status(400).json({
                    error: "RECOMMENDATION_INVALID_RELATIONSHIP",
                    message: "Invalid relationship type."
                });
            }
            updates.relationship = relationship;
        }

        const updated = await Recommendation.findByIdAndUpdate(
            recommendationId,
            { $set: updates },
            { new: true }
        );

        res.json(updated);
    } catch (error) {
        console.error("Edit recommendation error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// GET /api/profile/recommendations/pending
router.get("/recommendations/pending", verifyToken, async (req, res) => {
    try {
        const list = await Recommendation.find({
            writer: req.userId,
            status: "pending"
        })
            .populate("requester", "name headline avatar")
            .sort({ createdAt: -1 });

        res.json({ pending: list });
    } catch (error) {
        console.error("Fetch pending recommendations error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// GET /api/profile/recommendations/given/:userId
router.get("/recommendations/given/:userId", verifyToken, async (req, res) => {
    try {
        const { userId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({
                error: "INVALID_USER_ID",
                message: "Invalid user ID format."
            });
        }

        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                error: "USER_NOT_FOUND",
                message: "User not found."
            });
        }

        const query = { writer: userId, status: "completed" };

        const list = await Recommendation.find(query)
            .populate("requester", "name headline avatar")
            .sort({ completedAt: -1, _id: 1 });

        res.json({ recommendations: list });
    } catch (error) {
        console.error("Fetch given recommendations error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// GET /api/profile/recommendations/:userId
router.get("/recommendations/:userId", verifyToken, async (req, res) => {
    try {
        const { userId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({
                error: "INVALID_USER_ID",
                message: "Invalid user ID format."
            });
        }

        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({
                error: "USER_NOT_FOUND",
                message: "User not found."
            });
        }

        const query = { requester: userId, status: "completed" };
        if (String(req.userId) !== String(userId)) {
            query.visible = true;
        }

        const list = await Recommendation.find(query)
            .populate("writer", "name headline avatar")
            .sort({ completedAt: -1, _id: 1 });

        res.json({ recommendations: list });
    } catch (error) {
        console.error("Fetch recommendations error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

// DELETE /api/profile/recommendation/:recommendationId
router.delete("/recommendation/:recommendationId", verifyToken, async (req, res) => {
    try {
        const { recommendationId } = req.params;
        if (!mongoose.Types.ObjectId.isValid(recommendationId)) {
            return res.status(400).json({
                error: "INVALID_RECOMMENDATION_ID",
                message: "Invalid recommendation ID format."
            });
        }

        const deleted = await Recommendation.findOneAndDelete({
            _id: recommendationId,
            $or: [{ writer: req.userId }, { requester: req.userId }]
        });

        if (!deleted) {
            return res.status(404).json({
                error: "RECOMMENDATION_NOT_FOUND",
                message: "Recommendation not found."
            });
        }

        res.json({ message: "Recommendation deleted successfully" });
    } catch (error) {
        console.error("Delete recommendation error:", error);
        res.status(500).json({
            error: "SERVER_ERROR",
            message: "Server error"
        });
    }
});

module.exports = router;
