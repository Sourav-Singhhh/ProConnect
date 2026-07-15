import { useState, useEffect } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { api } from "../api";
import Avatar from "../components/Avatar";
import Icon from "../components/Icon";
import Toast from "../components/Toast";
import ReportModal from "../components/ReportModal";

const relativeTime = (date) => {
  if (!date) return "";
  const minutes = Math.floor((Date.now() - new Date(date)) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
};

export default function Jobs() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") || "discover";

  // Data States
  const [jobs, setJobs] = useState([]);
  const [applications, setApplications] = useState([]);
  const [myPosts, setMyPosts] = useState([]);
  const [selectedJob, setSelectedJob] = useState(null);
  const [applicants, setApplicants] = useState([]);
  const [activeApplicantJobId, setActiveApplicantJobId] = useState(null);

  // Loading & Action States
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [notice, setNotice] = useState(null);
  const [savedJobs, setSavedJobs] = useState({});
  const [reportingJobId, setReportingJobId] = useState(null);

  // Filters State
  const [searchQuery, setSearchQuery] = useState("");
  const [workplaceFilter, setWorkplaceFilter] = useState("");
  const [employmentFilter, setEmploymentFilter] = useState("");

  // Post/Edit Form State
  const [isPosting, setIsPosting] = useState(false);
  const [editingJobId, setEditingJobId] = useState(null);
  const [form, setForm] = useState({
    title: "",
    company: "",
    location: "",
    workplaceType: "On-site",
    employmentType: "Full-time",
    description: "",
    skills: "",
    applicationDeadline: ""
  });

  // Apply Modal/Form State
  const [applyingJobId, setApplyingJobId] = useState(null);
  const [coverNote, setCoverNote] = useState("");
  const [deleteJobConfirmId, setDeleteJobConfirmId] = useState(null);

  const loggedUser = JSON.parse(localStorage.getItem("user") || "{}");
  const myId = loggedUser.id || loggedUser._id;

  // Load appropriate data based on active tab
  async function loadData() {
    setLoading(true);
    try {
      // Load saved jobs map independently
      api("/api/saved")
        .then(savedData => {
          const map = {};
          (savedData.jobs || []).forEach(x => { map[x._id] = true; });
          setSavedJobs(map);
        })
        .catch(err => console.error("Failed to fetch saved jobs mapping", err));

      if (activeTab === "discover") {
        // Query discoverable open jobs with current search/filter parameters
        let path = `/api/jobs?status=Open`;
        if (searchQuery) path += `&search=${encodeURIComponent(searchQuery)}`;
        if (workplaceFilter) path += `&workplaceType=${encodeURIComponent(workplaceFilter)}`;
        if (employmentFilter) path += `&employmentType=${encodeURIComponent(employmentFilter)}`;

        const data = await api(path);
        setJobs(data);
      } else if (activeTab === "applications") {
        const data = await api("/api/jobs/applications");
        setApplications(data);
      } else if (activeTab === "posts") {
        const data = await api("/api/jobs/created");
        setMyPosts(data);
      }
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
    setSelectedJob(null);
    setActiveApplicantJobId(null);
    setIsPosting(false);
    setEditingJobId(null);
  }, [activeTab, searchQuery, workplaceFilter, employmentFilter]);

  // Load applicants for a specific post
  async function loadApplicants(jobId) {
    try {
      const data = await api(`/api/jobs/${jobId}/applicants`);
      setApplicants(data);
      setActiveApplicantJobId(jobId);
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    }
  }

  // Create or Update Job Post
  async function handleFormSubmit(e) {
    e.preventDefault();
    if (!form.title.trim() || !form.company.trim() || !form.location.trim() || !form.description.trim()) {
      return setNotice({ message: "Please supply all required fields.", kind: "error" });
    }
    setActionLoading(true);
    try {
      if (editingJobId) {
        // Update Job
        await api(`/api/jobs/${editingJobId}`, {
          method: "PUT",
          body: JSON.stringify(form)
        });
        setNotice({ message: "Job post updated successfully.", kind: "success" });
        setEditingJobId(null);
      } else {
        // Create Job
        await api("/api/jobs", {
          method: "POST",
          body: JSON.stringify(form)
        });
        setNotice({ message: "Job post published successfully.", kind: "success" });
      }
      setIsPosting(false);
      setForm({
        title: "",
        company: "",
        location: "",
        workplaceType: "On-site",
        employmentType: "Full-time",
        description: "",
        skills: "",
        applicationDeadline: ""
      });
      loadData();
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    } finally {
      setActionLoading(false);
    }
  }

  // Apply to Job
  async function submitApplication(e) {
    e.preventDefault();
    if (!applyingJobId) return;
    setActionLoading(true);
    try {
      await api(`/api/jobs/${applyingJobId}/apply`, {
        method: "POST",
        body: JSON.stringify({ coverNote })
      });
      setNotice({ message: "Application submitted successfully!", kind: "success" });
      setApplyingJobId(null);
      setCoverNote("");

      // Update selected job state locally
      if (selectedJob && selectedJob._id === applyingJobId) {
        setSelectedJob(prev => ({ ...prev, hasApplied: true, applicationStatus: "Applied" }));
      }
      loadData();
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    } finally {
      setActionLoading(false);
    }
  }

  // Delete Job Post
  async function deleteJobPost(jobId) {
    try {
      await api(`/api/jobs/${jobId}`, { method: "DELETE" });
      setNotice({ message: "Job post deleted successfully.", kind: "success" });
      setDeleteJobConfirmId(null);
      loadData();
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    }
  }

  // Toggle Job Status (Open/Closed)
  async function toggleJobStatus(jobId, currentStatus) {
    const nextStatus = currentStatus === "Open" ? "Closed" : "Open";
    try {
      await api(`/api/jobs/${jobId}/status`, {
        method: "PUT",
        body: JSON.stringify({ status: nextStatus })
      });
      setNotice({ message: `Job post has been ${nextStatus === "Open" ? "reopened" : "closed"}.`, kind: "success" });
      loadData();
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    }
  }

  // Update Applicant Status (Reviewing, Shortlisted, Rejected)
  async function updateApplicantStatus(jobId, applicationId, nextStatus) {
    try {
      await api(`/api/jobs/${jobId}/applications/${applicationId}/status`, {
        method: "PUT",
        body: JSON.stringify({ status: nextStatus })
      });
      setNotice({ message: `Applicant status updated to ${nextStatus}.`, kind: "success" });
      loadApplicants(jobId);
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    }
  }

  async function toggleSaveJob(jobId) {
    const isSaved = savedJobs[jobId];
    try {
      if (isSaved) {
        await api(`/api/saved/job/${jobId}`, { method: "DELETE" });
        setSavedJobs(prev => ({ ...prev, [jobId]: false }));
        setNotice({ message: "Job removed from saved items.", kind: "success" });
      } else {
        await api("/api/saved", {
          method: "POST",
          body: JSON.stringify({ itemType: "job", itemId: jobId })
        });
        setSavedJobs(prev => ({ ...prev, [jobId]: true }));
        setNotice({ message: "Job saved for later.", kind: "success" });
      }
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    }
  }

  // Populate form for Editing
  function startEditing(job) {
    setForm({
      title: job.title,
      company: job.company,
      location: job.location,
      workplaceType: job.workplaceType,
      employmentType: job.employmentType,
      description: job.description,
      skills: job.skills?.join(", ") || "",
      applicationDeadline: job.applicationDeadline ? job.applicationDeadline.split("T")[0] : ""
    });
    setEditingJobId(job._id);
    setIsPosting(true);
  }

  return (
    <>
      <div className="sectionHead networkHead">
        <div>
          <span className="eyebrow">OPPORTUNITIES</span>
          <h1>Professional Opportunities</h1>
          <p className="muted">Discover your next career step or publish openings for candidates.</p>
        </div>
      </div>

      <div className="networkTabs" style={{ marginBottom: "24px" }}>
        <button
          className={activeTab === "discover" ? "active" : ""}
          onClick={() => setSearchParams({ tab: "discover" })}
        >
          Discover Jobs
        </button>
        <button
          className={activeTab === "applications" ? "active" : ""}
          onClick={() => setSearchParams({ tab: "applications" })}
        >
          My Applications
        </button>
        <button
          className={activeTab === "posts" ? "active" : ""}
          onClick={() => setSearchParams({ tab: "posts" })}
        >
          My Job Posts
        </button>
      </div>

      {/* DISCOVER JOBS TAB */}
      {activeTab === "discover" && (
        <div style={{ display: "grid", gridTemplateColumns: selectedJob ? "1fr 1fr" : "1fr", gap: "24px", alignItems: "start" }}>

          <div className="stack">
            {/* Search and Filters Bar */}
            <div className="card" style={{ display: "grid", gridTemplateColumns: "1fr auto auto", gap: "12px", padding: "16px" }}>
              <label className="networkSearch" style={{ width: "100%", border: "1px solid #dce3ed" }}>
                <Icon name="search" size={18} />
                <input
                  placeholder="Search job title or company..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                />
              </label>
              <select
                value={workplaceFilter}
                onChange={e => setWorkplaceFilter(e.target.value)}
                style={{ padding: "8px 12px", border: "1px solid #dce3ed", borderRadius: "10px", outline: "none", fontSize: "13px" }}
              >
                <option value="">Workplace: All</option>
                <option value="On-site">On-site</option>
                <option value="Hybrid">Hybrid</option>
                <option value="Remote">Remote</option>
              </select>
              <select
                value={employmentFilter}
                onChange={e => setEmploymentFilter(e.target.value)}
                style={{ padding: "8px 12px", border: "1px solid #dce3ed", borderRadius: "10px", outline: "none", fontSize: "13px" }}
              >
                <option value="">Type: All</option>
                <option value="Full-time">Full-time</option>
                <option value="Part-time">Part-time</option>
                <option value="Internship">Internship</option>
                <option value="Contract">Contract</option>
              </select>
            </div>

            {loading ? (
              <div className="card empty"><h3>Loading opportunities...</h3></div>
            ) : jobs.length === 0 ? (
              <div className="card empty">
                <div className="emptyIcon"><Icon name="briefcase" /></div>
                <h3>No jobs found</h3>
                <p>Try refining your search text or filter options.</p>
              </div>
            ) : (
              jobs.map(job => {
                const isSelected = selectedJob?._id === job._id;
                return (
                  <div
                    key={job._id}
                    className={`card post ${isSelected ? "selectedJobCard" : ""}`}
                    onClick={() => setSelectedJob(job)}
                    style={{ cursor: "pointer", transition: "border 0.2s" }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                      <div>
                        <h3 style={{ margin: "0 0 4px", fontSize: "17px", color: "#172033" }}>{job.title}</h3>
                        <strong style={{ fontSize: "14px", color: "#4f5b72" }}>{job.company}</strong>
                        <p className="muted small" style={{ margin: "4px 0 8px" }}>{job.location} · {job.workplaceType} · {job.employmentType}</p>
                      </div>
                      {job.hasApplied && (
                        <span className="statusTag applied" style={{ fontSize: "11px" }}>Applied</span>
                      )}
                    </div>
                    <div className="skills" style={{ justifyContent: "flex-start", margin: "0 0 12px" }}>
                      {job.skills?.slice(0, 4).map(skill => (
                        <span key={skill}>{skill}</span>
                      ))}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #f2f5fa", paddingTop: "8px" }}>
                      <span className="muted tiny">Posted {relativeTime(job.createdAt)}</span>
                      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); toggleSaveJob(job._id); }}
                          className="secondary compact"
                          style={{ padding: "6px", display: "flex", alignItems: "center", color: savedJobs[job._id] ? "#2454d8" : "#64748b" }}
                          title={savedJobs[job._id] ? "Saved" : "Save"}
                        >
                          <Icon name="bookmark" size={15} fill={savedJobs[job._id] ? "currentColor" : "none"} />
                        </button>
                        <button className="secondary compact" style={{ padding: "6px 12px", fontSize: "12px" }}>View Details</button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* JOB DETAILS PANEL */}
          {selectedJob && (
            <div className="card stack" style={{ position: "sticky", top: "94px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <h2 style={{ margin: "0 0 4px" }}>{selectedJob.title}</h2>
                  <h4 style={{ margin: "0 0 10px", color: "#2454d8" }}>{selectedJob.company}</h4>
                </div>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  {String(selectedJob.creator?._id || selectedJob.creator) !== String(myId) && (
                    <button
                      type="button"
                      onClick={() => setReportingJobId(selectedJob._id)}
                      style={{ border: 0, background: "transparent", cursor: "pointer", color: "#dc2626" }}
                      title="Report Job"
                    >
                      <Icon name="flag" size={19} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleSaveJob(selectedJob._id)}
                    style={{ border: 0, background: "transparent", cursor: "pointer", color: savedJobs[selectedJob._id] ? "#2454d8" : "#94a3b8" }}
                    title={savedJobs[selectedJob._id] ? "Saved" : "Save"}
                  >
                    <Icon name="bookmark" size={20} fill={savedJobs[selectedJob._id] ? "currentColor" : "none"} />
                  </button>
                  <button
                    onClick={() => setSelectedJob(null)}
                    style={{ border: 0, background: "transparent", fontSize: "20px", color: "#94a3b8" }}
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div className="jobsSummaryStats" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px", padding: "12px 0", borderTop: "1px solid #eef1f5", borderBottom: "1px solid #eef1f5", margin: "8px 0" }}>
                <div>
                  <span className="muted tiny" style={{ display: "block" }}>Location</span>
                  <strong style={{ fontSize: "13px" }}>{selectedJob.location}</strong>
                </div>
                <div>
                  <span className="muted tiny" style={{ display: "block" }}>Workplace Type</span>
                  <strong style={{ fontSize: "13px" }}>{selectedJob.workplaceType}</strong>
                </div>
                <div>
                  <span className="muted tiny" style={{ display: "block" }}>Job Type</span>
                  <strong style={{ fontSize: "13px" }}>{selectedJob.employmentType}</strong>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "10px", margin: "10px 0" }}>
                <Avatar name={selectedJob.creator?.name} src={selectedJob.creator?.avatar} size="sm" />
                <div>
                  <span className="muted tiny" style={{ display: "block" }}>Posted by</span>
                  <strong style={{ fontSize: "13px" }}>
                    <Link to={`/profile/${selectedJob.creator?._id}`}>{selectedJob.creator?.name}</Link>
                  </strong>
                </div>
              </div>

              <div style={{ margin: "12px 0" }}>
                <h4 style={{ margin: "0 0 6px" }}>Description</h4>
                <p className="muted small" style={{ whiteSpace: "pre-wrap", lineHeight: 1.6 }}>{selectedJob.description}</p>
              </div>

              <div style={{ margin: "12px 0" }}>
                <h4 style={{ margin: "0 0 6px" }}>Required Skills</h4>
                <div className="skills" style={{ justifyContent: "flex-start", margin: 0 }}>
                  {selectedJob.skills?.map(skill => (
                    <span key={skill}>{skill}</span>
                  ))}
                </div>
              </div>

              {selectedJob.applicationDeadline && (
                <p className="muted small" style={{ margin: "8px 0" }}>
                  <strong>Deadline:</strong> {new Date(selectedJob.applicationDeadline).toLocaleDateString()}
                </p>
              )}

              {/* APPLY CONTROLS */}
              {String(selectedJob.creator?._id || selectedJob.creator) === String(myId) ? (
                <div className="notice" style={{ textAlign: "center" }}>
                  You created this job posting.
                </div>
              ) : selectedJob.hasApplied ? (
                <div className="notice" style={{ textAlign: "center", background: "#eef8f0", color: "#25834d" }}>
                  Already Applied (Status: <strong>{selectedJob.applicationStatus}</strong>)
                </div>
              ) : selectedJob.status === "Closed" ? (
                <div className="error" style={{ textAlign: "center" }}>
                  This job opportunity has closed.
                </div>
              ) : selectedJob.applicationDeadline && new Date() > new Date(selectedJob.applicationDeadline) ? (
                <div className="error" style={{ textAlign: "center" }}>
                  The application deadline has passed.
                </div>
              ) : applyingJobId === selectedJob._id ? (
                <form onSubmit={submitApplication} style={{ display: "grid", gap: "10px", marginTop: "12px" }}>
                  <label className="small" style={{ fontWeight: 700 }}>
                    Add a short cover note (optional)
                    <textarea
                      placeholder="Why are you a good fit for this role?"
                      value={coverNote}
                      onChange={e => setCoverNote(e.target.value)}
                      maxLength="500"
                      style={{ minHeight: "80px", marginTop: "6px" }}
                    />
                  </label>
                  <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                    <button type="button" className="secondary compact" onClick={() => setApplyingJobId(null)}>Cancel</button>
                    <button type="submit" className="primary compact" disabled={actionLoading}>
                      {actionLoading ? "Submitting..." : "Submit Application"}
                    </button>
                  </div>
                </form>
              ) : (
                <button className="primary" style={{ marginTop: "12px" }} onClick={() => setApplyingJobId(selectedJob._id)}>
                  Apply Now
                </button>
              )}

            </div>
          )}

        </div>
      )}

      {/* MY APPLICATIONS TAB */}
      {activeTab === "applications" && (
        <div className="stack">
          {loading ? (
            <div className="card empty"><h3>Loading your applications...</h3></div>
          ) : applications.length === 0 ? (
            <div className="card empty">
              <div className="emptyIcon"><Icon name="briefcase" /></div>
              <h3>No applications submitted</h3>
              <p>Explore jobs and internships on the "Discover Jobs" tab to apply.</p>
            </div>
          ) : (
            applications.map(app => (
              <div key={app._id} className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <h3 style={{ margin: "0 0 4px", fontSize: "17px" }}>{app.job?.title}</h3>
                  <strong style={{ fontSize: "14px", color: "#4f5b72" }}>{app.job?.company}</strong>
                  <p className="muted small" style={{ margin: "4px 0 0" }}>
                    Applied on {new Date(app.createdAt).toLocaleDateString()} · {app.job?.location}
                  </p>
                  {app.coverNote && (
                    <p className="muted tiny" style={{ background: "#f8fafc", padding: "6px 10px", borderRadius: "8px", marginTop: "8px", fontStyle: "italic" }}>
                      Cover note: "{app.coverNote}"
                    </p>
                  )}
                </div>
                <div style={{ textAlign: "right" }}>
                  <span className={`statusTag ${app.status.toLowerCase()}`} style={{ marginRight: "10px" }}>
                    {app.status}
                  </span>
                  <button
                    className="secondary compact"
                    onClick={() => setSelectedJob({ ...app.job, hasApplied: true, applicationStatus: app.status })}
                  >
                    View Job details
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* MY JOB POSTS TAB */}
      {activeTab === "posts" && (
        <div style={{ display: "grid", gridTemplateColumns: activeApplicantJobId ? "1fr 1fr" : "1fr", gap: "24px", alignItems: "start" }}>

          <div className="stack">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
              <h2>My Opportunities</h2>
              {!isPosting && (
                <button className="primary" onClick={() => setIsPosting(true)}>
                  Post Opportunity
                </button>
              )}
            </div>

            {isPosting ? (
              <form className="card professionalForm" onSubmit={handleFormSubmit} style={{ display: "grid", gap: "14px" }}>
                <h3>{editingJobId ? "Edit Opportunity" : "Post Opportunity"}</h3>

                <label>Job Title *<input value={form.title} onChange={e => setForm({...form, title: e.target.value})} placeholder="e.g. Frontend Engineer, Product Intern" required /></label>
                <label>Company Name *<input value={form.company} onChange={e => setForm({...form, company: e.target.value})} placeholder="e.g. Google, Acme Corp" required /></label>
                <label>Location *<input value={form.location} onChange={e => setForm({...form, location: e.target.value})} placeholder="e.g. New York, NY, Remote" required /></label>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                  <label>Workplace Type *
                    <select value={form.workplaceType} onChange={e => setForm({...form, workplaceType: e.target.value})} style={{ width: "100%", padding: "12px 13px", border: "1px solid #dce3ed", borderRadius: "10px", outline: "none" }}>
                      <option value="On-site">On-site</option>
                      <option value="Hybrid">Hybrid</option>
                      <option value="Remote">Remote</option>
                    </select>
                  </label>
                  <label>Employment Type *
                    <select value={form.employmentType} onChange={e => setForm({...form, employmentType: e.target.value})} style={{ width: "100%", padding: "12px 13px", border: "1px solid #dce3ed", borderRadius: "10px", outline: "none" }}>
                      <option value="Full-time">Full-time</option>
                      <option value="Part-time">Part-time</option>
                      <option value="Internship">Internship</option>
                      <option value="Contract">Contract</option>
                    </select>
                  </label>
                </div>

                <label>Job Description *<textarea value={form.description} onChange={e => setForm({...form, description: e.target.value})} placeholder="Job responsibilities, requirements, and information..." maxLength="5000" style={{ minHeight: "150px" }} required /></label>
                <label>Required Skills (comma-separated)<input value={form.skills} onChange={e => setForm({...form, skills: e.target.value})} placeholder="e.g. React, Node.js, Python, Figma" /></label>
                <label>Application Deadline (optional)<input type="date" value={form.applicationDeadline} onChange={e => setForm({...form, applicationDeadline: e.target.value})} /></label>

                <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
                  <button type="button" className="secondary" onClick={() => { setIsPosting(false); setEditingJobId(null); }}>Cancel</button>
                  <button type="submit" className="primary" disabled={actionLoading}>
                    {actionLoading ? "Saving..." : "Save Opportunity"}
                  </button>
                </div>
              </form>
            ) : loading ? (
              <div className="card empty"><h3>Loading posts...</h3></div>
            ) : myPosts.length === 0 ? (
              <div className="card empty">
                <div className="emptyIcon"><Icon name="briefcase" /></div>
                <h3>No opportunities posted</h3>
                <p>Create a job or internship posting to start receiving applications.</p>
              </div>
            ) : (
              myPosts.map(job => (
                <div key={job._id} className="card">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div>
                      <h3 style={{ margin: "0 0 4px", fontSize: "17px" }}>{job.title}</h3>
                      <strong style={{ fontSize: "14px", color: "#4f5b72" }}>{job.company}</strong>
                      <p className="muted small" style={{ margin: "4px 0 0" }}>
                        {job.location} · {job.workplaceType} · {job.employmentType}
                      </p>
                    </div>
                    <span className={`statusTag ${job.status === "Open" ? "applied" : "rejected"}`}>
                      {job.status}
                    </span>
                  </div>

                  <div style={{ display: "flex", gap: "10px", marginTop: "16px", borderTop: "1px solid #f2f5fa", paddingTop: "12px", alignItems: "center" }}>
                    <button className="primary compact" onClick={() => loadApplicants(job._id)}>
                      View Applicants
                    </button>
                    <button className="secondary compact" onClick={() => startEditing(job)}>
                      Edit
                    </button>
                    <button className="secondary compact" onClick={() => toggleJobStatus(job._id, job.status)}>
                      {job.status === "Open" ? "Close Post" : "Open Post"}
                    </button>

                    {deleteJobConfirmId === job._id ? (
                      <div className="inlineDeleteConfirm" style={{ display: "flex", alignItems: "center", gap: "8px", background: "#fef2f2", padding: "6px 12px", borderRadius: "6px", border: "1px solid #fee2e2", marginLeft: "auto" }}>
                        <span style={{ fontSize: "12px", color: "#991b1b", fontWeight: "500" }}>Confirm Delete?</span>
                        <button
                          type="button"
                          className="dangerAction smallBtn"
                          style={{ padding: "4px 8px", background: "#dc2626", color: "white", border: "none", borderRadius: "4px", fontSize: "11px", cursor: "pointer" }}
                          onClick={() => deleteJobPost(job._id)}
                        >
                          Yes
                        </button>
                        <button
                          type="button"
                          className="secondary smallBtn"
                          style={{ padding: "4px 8px", fontSize: "11px" }}
                          onClick={() => setDeleteJobConfirmId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        className="secondary compact dangerActionBtn"
                        style={{ marginLeft: "auto", border: "1px solid #fecdd3", color: "#e11d48", background: "#fff5f5" }}
                        onClick={() => setDeleteJobConfirmId(job._id)}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* APPLICANTS MANAGEMENT WINDOW */}
          {activeApplicantJobId && (
            <div className="card stack" style={{ position: "sticky", top: "94px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #eef1f5", paddingBottom: "10px" }}>
                <div>
                  <h3 style={{ margin: 0 }}>Applicants list</h3>
                  <span className="muted tiny">Screen candidates and update application progress</span>
                </div>
                <button
                  onClick={() => { setActiveApplicantJobId(null); setApplicants([]); }}
                  style={{ border: 0, background: "transparent", fontSize: "20px", color: "#94a3b8" }}
                >
                  ✕
                </button>
              </div>

              <div style={{ overflowY: "auto", maxHeight: "500px", padding: "10px 0" }}>
                {applicants.length === 0 ? (
                  <div className="emptyState" style={{ padding: "30px 10px" }}>
                    <p>No applications received for this opportunity yet.</p>
                  </div>
                ) : (
                  applicants.map(app => (
                    <div key={app._id} className="suggestion" style={{ display: "flex", flexDirection: "column", gap: "10px", borderBottom: "1px solid #edf0f5", padding: "12px 0" }}>
                      <div style={{ display: "flex", gap: "10px", alignItems: "flex-start", width: "100%" }}>
                        <Avatar name={app.applicant?.name} src={app.applicant?.avatar} size="md" />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <strong style={{ fontSize: "14px" }}>
                            <Link to={`/profile/${app.applicant?._id}`} className="textLink">{app.applicant?.name}</Link>
                          </strong>
                          <p style={{ color: "#475569", fontSize: "12px", margin: "2px 0 0" }}>{app.applicant?.headline || "ProConnect user"}</p>
                          <span className="muted tiny">Applied: {new Date(app.createdAt).toLocaleDateString()}</span>
                        </div>
                        <span className={`statusTag ${app.status.toLowerCase()}`} style={{ fontSize: "11px" }}>
                          {app.status}
                        </span>
                      </div>

                      {app.coverNote && (
                        <div style={{ background: "#f8fafc", padding: "8px 12px", borderRadius: "8px", fontSize: "12px", color: "#475569", fontStyle: "italic" }}>
                          "{app.coverNote}"
                        </div>
                      )}

                      {app.applicant?.certifications && app.applicant.certifications.length > 0 && (
                        <div className="applicantCertifications" style={{ display: "flex", flexDirection: "column", gap: "6px", margin: "8px 0", padding: "10px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #edf2f7" }}>
                          <span style={{ fontSize: "11px", fontWeight: "700", color: "#64748b", textTransform: "uppercase", letterSpacing: "0.5px" }}>Certifications & Licenses:</span>
                          {app.applicant.certifications.map(cert => {
                            const issueDateStr = new Date(cert.issueDate).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
                            const expDateStr = cert.expirationDate ? new Date(cert.expirationDate).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }) : "";
                            return (
                              <div key={cert._id} style={{ fontSize: "13px", color: "#334155", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px" }}>
                                <strong>{cert.name}</strong>
                                <span style={{ color: "#94a3b8" }}>·</span>
                                <span>{cert.issuingOrganization}</span>
                                <span style={{ color: "#94a3b8" }}>·</span>
                                <span className="muted" style={{ fontSize: "12px" }}>
                                  Issued: {issueDateStr}
                                  {cert.doesNotExpire ? " · No Expiration Date" : cert.expirationDate ? ` · Expires: ${expDateStr}` : ""}
                                </span>
                                {cert.credentialUrl && (
                                  <>
                                    <span style={{ color: "#94a3b8" }}>·</span>
                                    <a href={cert.credentialUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: "12px", color: "#2454d8", textDecoration: "none", fontWeight: "600" }}>
                                      Verify ↗
                                    </a>
                                  </>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                        <span className="muted tiny" style={{ fontWeight: 700 }}>Action:</span>
                        <button
                          className="secondary compact"
                          style={{ padding: "4px 8px", fontSize: "11px" }}
                          onClick={() => updateApplicantStatus(activeApplicantJobId, app._id, "Reviewing")}
                        >
                          Reviewing
                        </button>
                        <button
                          className="secondary compact"
                          style={{ padding: "4px 8px", fontSize: "11px", background: "#ecfdf5", color: "#065f46" }}
                          onClick={() => updateApplicantStatus(activeApplicantJobId, app._id, "Shortlisted")}
                        >
                          Shortlist
                        </button>
                        <button
                          className="secondary compact"
                          style={{ padding: "4px 8px", fontSize: "11px", background: "#fef2f2", color: "#991b1b" }}
                          onClick={() => updateApplicantStatus(activeApplicantJobId, app._id, "Rejected")}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

        </div>
      )}
      {reportingJobId && (
        <ReportModal
          targetType="job"
          targetId={reportingJobId}
          onClose={() => setReportingJobId(null)}
          onSuccess={(msg) => setNotice({ message: msg, kind: "success" })}
        />
      )}
      <Toast message={notice?.message} kind={notice?.kind} onClose={() => setNotice(null)} />
    </>
  );
}
