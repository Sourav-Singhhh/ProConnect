import { useEffect, useState, useRef } from "react";
import { api } from "../api";
import Icon from "./Icon";

export default function ExperienceSection({ userId, isOwnProfile }) {
  const [experiences, setExperiences] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // Form states
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [employmentType, setEmploymentType] = useState("full_time");
  const [location, setLocation] = useState("");
  const [locationType, setLocationType] = useState("onsite");
  const [startMonth, setStartMonth] = useState("");

  const activeElementRef = useRef(null);

  useEffect(() => {
    if (modalOpen) {
      activeElementRef.current = document.activeElement;
      const handleKeyDown = (e) => {
        if (e.key === "Escape") setModalOpen(false);
      };
      window.addEventListener("keydown", handleKeyDown);
      return () => {
        window.removeEventListener("keydown", handleKeyDown);
      };
    } else {
      if (activeElementRef.current && typeof activeElementRef.current.focus === "function") {
        activeElementRef.current.focus();
        activeElementRef.current = null;
      }
    }
  }, [modalOpen]);
  const [endMonth, setEndMonth] = useState("");
  const [currentlyWorking, setCurrentlyWorking] = useState(false);
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState("");

  const loadExperiences = async () => {
    setLoading(true);
    try {
      const data = await api(`/api/profile/timeline/${userId}`);
      setExperiences(data.experience || []);
    } catch (err) {
      setError("Failed to load experience timeline.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadExperiences();
  }, [userId]);

  const openAddModal = () => {
    setEditingItem(null);
    setTitle("");
    setCompany("");
    setEmploymentType("full_time");
    setLocation("");
    setLocationType("onsite");
    setStartMonth("");
    setEndMonth("");
    setCurrentlyWorking(false);
    setDescription("");
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setTitle(item.title);
    setCompany(item.company);
    setEmploymentType(item.employmentType);
    setLocation(item.location || "");
    setLocationType(item.locationType || "onsite");
    setStartMonth(item.startDate ? item.startDate.substring(0, 7) : "");
    setEndMonth(item.endDate ? item.endDate.substring(0, 7) : "");
    setCurrentlyWorking(!!item.currentlyWorking);
    setDescription(item.description || "");
    setFormError("");
    setModalOpen(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !company.trim() || !employmentType || !startMonth) {
      return setFormError("Please fill in all required fields.");
    }
    if (!currentlyWorking && !endMonth) {
      return setFormError("End month is required.");
    }

    setActionLoading(true);
    setFormError("");

    const payload = {
      title: title.trim(),
      company: company.trim(),
      employmentType,
      location: location.trim() || undefined,
      locationType,
      startMonth,
      endMonth: currentlyWorking ? undefined : endMonth,
      currentlyWorking,
      description: description.trim() || undefined
    };

    try {
      if (editingItem) {
        await api(`/api/profile/experience/${editingItem._id}`, {
          method: "PATCH",
          body: JSON.stringify(payload)
        });
      } else {
        await api("/api/profile/experience", {
          method: "POST",
          body: JSON.stringify(payload)
        });
      }
      setModalOpen(false);
      await loadExperiences();
    } catch (err) {
      try {
        const body = JSON.parse(err.message);
        setFormError(body.message || "Failed to save experience.");
      } catch (pe) {
        setFormError(err.message || "Failed to save experience.");
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async (id) => {
    setActionLoading(true);
    try {
      await api(`/api/profile/experience/${id}`, {
        method: "DELETE"
      });
      setConfirmDeleteId(null);
      await loadExperiences();
    } catch (err) {
      setError(err.message || "Failed to delete experience.");
    } finally {
      setActionLoading(false);
    }
  };

  const formatEmploymentType = (type) => {
    const map = {
      full_time: "Full-time",
      part_time: "Part-time",
      self_employed: "Self-employed",
      freelance: "Freelance",
      internship: "Internship",
      trainee: "Trainee"
    };
    return map[type] || type;
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${months[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
  };

  return (
    <section className="card publicSection">
      <div className="sectionHeaderWithAction" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <div>
          <span className="eyebrow">CAREER</span>
          <h2 style={{ margin: 0 }}>Experience</h2>
        </div>
        {isOwnProfile && (
          <button type="button" className="button secondary compact headerActionBtn" onClick={openAddModal} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <Icon name="plus" size={15} /> Add Experience
          </button>
        )}
      </div>

      {loading ? (
        <p className="muted small">Loading experience timeline...</p>
      ) : error ? (
        <p className="danger small">{error}</p>
      ) : experiences.length === 0 ? (
        <p className="muted">No experience added yet. Highlight your professional background.</p>
      ) : (
        <div className="professionalCards">
          {experiences.map((exp) => (
            <article className="professionalCard" key={exp._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ display: "flex", gap: "14px" }}>
                <div className="cardBadge workBadge">WORK</div>
                <div>
                  <h3 style={{ margin: "0 0 4px", fontSize: "16px" }}>{exp.company}</h3>
                  <strong style={{ fontSize: "14px", color: "#334155" }}>
                    {exp.title} · <span className="muted small" style={{ fontWeight: 400 }}>{formatEmploymentType(exp.employmentType)}</span>
                  </strong>
                  <p className="muted small" style={{ margin: "4px 0" }}>
                    {formatDate(exp.startDate)} – {exp.currentlyWorking ? "Present" : formatDate(exp.endDate)}
                    {exp.location && ` · ${exp.location}`}
                    {exp.locationType && ` (${exp.locationType})`}
                  </p>
                  {exp.description && (
                    <p style={{ margin: "8px 0 0", fontSize: "13px", color: "#475569", lineHeight: "1.5", whiteSpace: "pre-line" }}>
                      {exp.description}
                    </p>
                  )}
                </div>
              </div>

              {isOwnProfile && (
                <div className="actionButtons" style={{ display: "flex", gap: "8px", marginLeft: "16px" }}>
                  <button type="button" className="iconButton small" onClick={() => openEditModal(exp)} aria-label="Edit item">
                    ✎
                  </button>
                  {confirmDeleteId === exp._id ? (
                    <div style={{ display: "flex", gap: "4px", alignItems: "center" }}>
                      <button type="button" className="button dangerAction smallBtn" onClick={() => handleDelete(exp._id)} disabled={actionLoading}>
                        Yes
                      </button>
                      <button type="button" className="button secondary smallBtn" onClick={() => setConfirmDeleteId(null)}>
                        No
                      </button>
                    </div>
                  ) : (
                    <button type="button" className="iconButton small delete" onClick={() => setConfirmDeleteId(exp._id)} aria-label="Delete item">
                      ✕
                    </button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* Modal Overlay */}
      {modalOpen && (
        <div
          className="modalOverlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="experience-modal-title"
          style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(15, 23, 42, 0.6)", zIndex: 1000, display: "grid", placeItems: "center", padding: "16px" }}
        >
          <div className="card modalContent" style={{ width: "100%", maxWidth: "520px", padding: "24px", borderRadius: "16px", maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h3 id="experience-modal-title" style={{ margin: 0, fontSize: "18px" }}>{editingItem ? "Edit Experience" : "Add Experience"}</h3>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close dialog" style={{ border: 0, background: "transparent", fontSize: "20px", color: "#94a3b8", cursor: "pointer" }}>✕</button>
            </div>

            {formError && (
              <div className="error" style={{ marginBottom: "16px", padding: "12px", background: "#fef2f2", color: "#991b1b", borderRadius: "8px", fontSize: "13px" }}>
                {formError}
              </div>
            )}

            <form onSubmit={handleFormSubmit} style={{ display: "grid", gap: "14px" }} className="professionalForm">
              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Job Title *
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Software Engineer" required autoFocus />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Company Name *
                <input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="e.g. Google" required />
              </label>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  Employment Type *
                  <select value={employmentType} onChange={(e) => setEmploymentType(e.target.value)} style={{ width: "100%", padding: "10px", border: "1px solid #dce3ed", borderRadius: "8px" }}>
                    <option value="full_time">Full-time</option>
                    <option value="part_time">Part-time</option>
                    <option value="self_employed">Self-employed</option>
                    <option value="freelance">Freelance</option>
                    <option value="internship">Internship</option>
                    <option value="trainee">Trainee</option>
                  </select>
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  Location Type (Optional)
                  <select value={locationType} onChange={(e) => setLocationType(e.target.value)} style={{ width: "100%", padding: "10px", border: "1px solid #dce3ed", borderRadius: "8px" }}>
                    <option value="onsite">On-site</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="remote">Remote</option>
                  </select>
                </label>
              </div>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Location (Optional)
                <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. New York, NY" />
              </label>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", alignItems: "end" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  Start Month *
                  <input type="month" value={startMonth} onChange={(e) => setStartMonth(e.target.value)} required />
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  End Month
                  <input type="month" value={endMonth} onChange={(e) => setEndMonth(e.target.value)} disabled={currentlyWorking} required={!currentlyWorking} />
                </label>
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "13px", fontWeight: "600", marginTop: "4px" }}>
                <input
                  type="checkbox"
                  checked={currentlyWorking}
                  onChange={(e) => {
                    const val = e.target.checked;
                    setCurrentlyWorking(val);
                    if (val) {
                      setEndMonth("");
                    }
                  }}
                />
                I am currently working in this role
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Description (Optional)
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe your responsibilities, key achievements, and skills..." maxLength="2000" style={{ minHeight: "100px" }} />
              </label>

              <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "10px" }}>
                <button type="button" className="button secondary" onClick={() => setModalOpen(false)} disabled={actionLoading}>
                  Cancel
                </button>
                <button type="submit" className="button primary" disabled={actionLoading}>
                  {actionLoading ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
