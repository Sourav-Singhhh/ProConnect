const express = require("express");
const Job = require("../models/Job");
const JobApplication = require("../models/JobApplication");
const Notification = require("../models/Notification");
const User = require("../models/User");
const SavedItem = require("../models/SavedItem");
const verifyToken = require("../middleware/authMiddleware");
const validateObjectId = require("../middleware/validateObjectId");

const router = express.Router();

// GET /api/jobs/created - Get jobs created by the authenticated user
router.get("/created", verifyToken, async (req, res) => {
    try {
        const jobs = await Job.find({ creator: req.userId }).sort({ createdAt: -1 });
        res.json(jobs);
    } catch (error) {
        console.error("Error fetching created jobs:", error);
        res.status(500).send("Server error");
    }
});

// GET /api/jobs/applications - Get current user's job applications
router.get("/applications", verifyToken, async (req, res) => {
    try {
        const applications = await JobApplication.find({ applicant: req.userId })
            .populate({
                path: "job",
                populate: { path: "creator", select: "name avatar headline" }
            })
            .sort({ createdAt: -1 });
        res.json(applications);
    } catch (error) {
        console.error("Error fetching job applications:", error);
        res.status(500).send("Server error");
    }
});

// GET /api/jobs - List/search jobs with filters
router.get("/", verifyToken, async (req, res) => {
    try {
        const filter = {};

        // Search in title or company
        if (req.query.search) {
            filter.$or = [
                { title: { $regex: req.query.search, $options: "i" } },
                { company: { $regex: req.query.search, $options: "i" } }
            ];
        }

        if (req.query.workplaceType) {
            filter.workplaceType = req.query.workplaceType;
        }

        if (req.query.employmentType) {
            filter.employmentType = req.query.employmentType;
        }

        if (req.query.status) {
            filter.status = req.query.status;
        } else {
            filter.status = "Open"; // Default to Open for discovery
        }

        if (req.query.skills) {
            const skillsArr = req.query.skills.split(",").map(s => s.trim().toLowerCase());
            filter.skills = { $in: skillsArr };
        }

        const jobs = await Job.find(filter)
            .populate("creator", "name avatar headline")
            .sort({ createdAt: -1 });

        // Add application status info for the current user
        const applications = await JobApplication.find({ applicant: req.userId });
        const appliedMap = new Map(applications.map(a => [a.job.toString(), a.status]));

        const results = jobs.map(job => {
            const hasApplied = appliedMap.has(job._id.toString());
            return {
                ...job.toObject(),
                hasApplied,
                applicationStatus: hasApplied ? appliedMap.get(job._id.toString()) : null
            };
        });

        res.json(results);
    } catch (error) {
        console.error("Error fetching jobs:", error);
        res.status(500).send("Server error");
    }
});

// GET /api/jobs/:jobId - Get a single job's details
router.get("/:jobId", verifyToken, validateObjectId("jobId"), async (req, res) => {
    try {
        const job = await Job.findById(req.params.jobId).populate("creator", "name avatar headline");
        if (!job) {
            return res.status(404).send("Job not found");
        }

        const application = await JobApplication.findOne({ job: job._id, applicant: req.userId });

        res.json({
            ...job.toObject(),
            hasApplied: !!application,
            applicationStatus: application ? application.status : null
        });
    } catch (error) {
        console.error("Error fetching job details:", error);
        res.status(500).send("Server error");
    }
});

// POST /api/jobs - Create a new job post
router.post("/", verifyToken, async (req, res) => {
    try {
        const { title, company, location, workplaceType, employmentType, description, skills, applicationDeadline } = req.body;

        if (!title || !company || !location || !workplaceType || !employmentType || !description || !skills) {
            return res.status(400).send("All required fields must be supplied");
        }

        let skillsArr = [];
        if (typeof skills === "string") {
            skillsArr = skills.split(",").map(s => s.trim()).filter(Boolean);
        } else if (Array.isArray(skills)) {
            skillsArr = skills.map(s => s.trim()).filter(Boolean);
        }

        const job = new Job({
            creator: req.userId,
            title: title.trim(),
            company: company.trim(),
            location: location.trim(),
            workplaceType,
            employmentType,
            description: description.trim(),
            skills: skillsArr,
            applicationDeadline: applicationDeadline ? new Date(applicationDeadline) : undefined
        });

        await job.save();
        res.status(201).json(job);
    } catch (error) {
        console.error("Error creating job:", error);
        res.status(500).send("Server error");
    }
});

// PUT /api/jobs/:jobId - Edit a job post
router.put("/:jobId", verifyToken, validateObjectId("jobId"), async (req, res) => {
    try {
        const job = await Job.findById(req.params.jobId);
        if (!job) {
            return res.status(404).send("Job not found");
        }

        if (job.creator.toString() !== req.userId.toString()) {
            return res.status(403).send("Unauthorized to edit this job post");
        }

        const { title, company, location, workplaceType, employmentType, description, skills, applicationDeadline } = req.body;

        if (title !== undefined) job.title = title.trim();
        if (company !== undefined) job.company = company.trim();
        if (location !== undefined) job.location = location.trim();
        if (workplaceType !== undefined) job.workplaceType = workplaceType;
        if (employmentType !== undefined) job.employmentType = employmentType;
        if (description !== undefined) job.description = description.trim();
        if (applicationDeadline !== undefined) job.applicationDeadline = applicationDeadline ? new Date(applicationDeadline) : undefined;
        
        if (skills !== undefined) {
            let skillsArr = [];
            if (typeof skills === "string") {
                skillsArr = skills.split(",").map(s => s.trim()).filter(Boolean);
            } else if (Array.isArray(skills)) {
                skillsArr = skills.map(s => s.trim()).filter(Boolean);
            }
            job.skills = skillsArr;
        }

        await job.save();
        res.json(job);
    } catch (error) {
        console.error("Error updating job:", error);
        res.status(500).send("Server error");
    }
});

// DELETE /api/jobs/:jobId - Delete a job post
router.delete("/:jobId", verifyToken, validateObjectId("jobId"), async (req, res) => {
    try {
        const job = await Job.findById(req.params.jobId);
        if (!job) {
            return res.status(404).send("Job not found");
        }

        if (job.creator.toString() !== req.userId.toString()) {
            return res.status(403).send("Unauthorized to delete this job post");
        }

        // Deletion Cleanup: Remove associated applications, notifications and saved items to avoid orphans
        await Promise.all([
            Job.deleteOne({ _id: job._id }),
            JobApplication.deleteMany({ job: job._id }),
            Notification.deleteMany({ relatedJob: job._id }),
            SavedItem.deleteMany({ job: job._id })
        ]);

        res.json({ message: "Job post and associated applications deleted successfully" });
    } catch (error) {
        console.error("Error deleting job:", error);
        res.status(500).send("Server error");
    }
});

// PUT /api/jobs/:jobId/status - Open/close a job post
router.put("/:jobId/status", verifyToken, validateObjectId("jobId"), async (req, res) => {
    try {
        const job = await Job.findById(req.params.jobId);
        if (!job) {
            return res.status(404).send("Job not found");
        }

        if (job.creator.toString() !== req.userId.toString()) {
            return res.status(403).send("Unauthorized to manage this job status");
        }

        const { status } = req.body;
        if (!["Open", "Closed"].includes(status)) {
            return res.status(400).send("Invalid status value");
        }

        job.status = status;
        await job.save();
        res.json(job);
    } catch (error) {
        console.error("Error updating job status:", error);
        res.status(500).send("Server error");
    }
});

// GET /api/jobs/:jobId/applicants - Get applicants for own job
router.get("/:jobId/applicants", verifyToken, validateObjectId("jobId"), async (req, res) => {
    try {
        const job = await Job.findById(req.params.jobId);
        if (!job) {
            return res.status(404).send("Job not found");
        }

        if (job.creator.toString() !== req.userId.toString()) {
            return res.status(403).send("Unauthorized to view applicants list");
        }

        const applications = await JobApplication.find({ job: job._id })
            .populate({
                path: "applicant",
                select: "name avatar headline skills",
                populate: [
                    { path: "education" },
                    { path: "experience" },
                    { path: "certifications" }
                ]
            })
            .sort({ createdAt: -1 });

        res.json(applications);
    } catch (error) {
        console.error("Error fetching applicants:", error);
        res.status(500).send("Server error");
    }
});

// POST /api/jobs/:jobId/apply - Apply to a job
router.post("/:jobId/apply", verifyToken, validateObjectId("jobId"), async (req, res) => {
    try {
        const { coverNote } = req.body;
        const job = await Job.findById(req.params.jobId);
        if (!job) {
            return res.status(404).send("Job not found");
        }

        // Verify user is not the job creator
        if (job.creator.toString() === req.userId.toString()) {
            return res.status(400).send("You cannot apply to your own job post");
        }

        // Verify job is Open
        if (job.status !== "Open") {
            return res.status(400).send("This job opportunity is closed");
        }

        // Verify deadline has not passed
        if (job.applicationDeadline && new Date() > new Date(job.applicationDeadline)) {
            return res.status(400).send("The application deadline has passed");
        }

        // Verify no duplicate application
        const existing = await JobApplication.findOne({ job: job._id, applicant: req.userId });
        if (existing) {
            return res.status(400).send("You have already applied to this job post");
        }

        const application = new JobApplication({
            job: job._id,
            applicant: req.userId,
            coverNote: coverNote ? coverNote.trim() : undefined
        });

        await application.save();

        // Notify job creator (do not self-notify)
        if (job.creator.toString() !== req.userId.toString()) {
            await Notification.create({
                recipient: job.creator,
                actor: req.userId,
                type: "job_application",
                relatedJob: job._id
            });
        }

        res.status(201).json(application);
    } catch (error) {
        console.error("Error applying to job:", error);
        res.status(500).send("Server error");
    }
});

// PUT /api/jobs/:jobId/applications/:applicationId/status - Update applicant status
router.put("/:jobId/applications/:applicationId/status", verifyToken, validateObjectId(["jobId", "applicationId"]), async (req, res) => {
    try {
        const { status } = req.body;
        if (!["Reviewing", "Shortlisted", "Rejected"].includes(status)) {
            return res.status(400).send("Invalid application status");
        }

        const job = await Job.findById(req.params.jobId);
        if (!job) {
            return res.status(404).send("Job not found");
        }

        if (job.creator.toString() !== req.userId.toString()) {
            return res.status(403).send("Unauthorized to update application status");
        }

        const application = await JobApplication.findById(req.params.applicationId);
        if (!application) {
            return res.status(404).send("Job application not found");
        }

        application.status = status;
        await application.save();

        // Notify applicant (do not self-notify)
        if (application.applicant.toString() !== req.userId.toString()) {
            await Notification.create({
                recipient: application.applicant,
                actor: req.userId,
                type: "application_status",
                relatedJob: job._id,
                metadata: {
                    applicationStatus: status
                }
            });
        }

        res.json(application);
    } catch (error) {
        console.error("Error updating application status:", error);
        res.status(500).send("Server error");
    }
});

module.exports = router;
