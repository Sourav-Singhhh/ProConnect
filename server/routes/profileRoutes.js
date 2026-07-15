const express = require("express");
const mongoose = require("mongoose");
const verifyToken = require("../middleware/authMiddleware");
const User = require("../models/User");
const Experience = require("../models/Experience");
const Education = require("../models/Education");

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

module.exports = router;
