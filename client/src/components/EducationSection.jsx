import { useEffect, useState, useRef } from "react";
import { api } from "../api";
import Icon from "./Icon";

export default function EducationSection({ userId, isOwnProfile }) {
  const [educations, setEducations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // Form states
  const [institution, setInstitution] = useState("");
  const [degree, setDegree] = useState("");
  const [fieldOfStudy, setFieldOfStudy] = useState("");
  const [startYear, setStartYear] = useState("");
  const [endYear, setEndYear] = useState("");
  const [currentlyStudying, setCurrentlyStudying] = useState(false);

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
  const [grade, setGrade] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState("");

  const loadEducations = async () => {
    setLoading(true);
    try {
      const data = await api(`/api/profile/timeline/${userId}`);
      setEducations(data.education || []);
    } catch (err) {
      setError("Failed to load education timeline.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEducations();
  }, [userId]);

  const openAddModal = () => {
    setEditingItem(null);
    setInstitution("");
    setDegree("");
    setFieldOfStudy("");
    setStartYear("");
    setEndYear("");
    setCurrentlyStudying(false);
    setGrade("");
    setDescription("");
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setInstitution(item.institution);
    setDegree(item.degree);
    setFieldOfStudy(item.fieldOfStudy || "");
    setStartYear(item.startYear ? String(item.startYear) : "");
    setEndYear(item.endYear ? String(item.endYear) : "");
    setCurrentlyStudying(!!item.currentlyStudying);
    setGrade(item.grade || "");
    setDescription(item.description || "");
    setFormError("");
    setModalOpen(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (!institution.trim() || !degree.trim() || !startYear) {
      return setFormError("Please fill in all required fields.");
    }
    if (!currentlyStudying && !endYear) {
      return setFormError("End year is required.");
    }

    setActionLoading(true);
    setFormError("");

    const payload = {
      institution: institution.trim(),
      degree: degree.trim(),
      fieldOfStudy: fieldOfStudy.trim() || undefined,
      startYear: parseInt(startYear, 10),
      endYear: (currentlyStudying && !endYear) ? undefined : parseInt(endYear, 10),
      currentlyStudying,
      grade: grade.trim() || undefined,
      description: description.trim() || undefined
    };

    try {
      if (editingItem) {
        await api(`/api/profile/education/${editingItem._id}`, {
          method: "PATCH",
          body: JSON.stringify(payload)
        });
      } else {
        await api("/api/profile/education", {
          method: "POST",
          body: JSON.stringify(payload)
        });
      }
      setModalOpen(false);
      await loadEducations();
    } catch (err) {
      try {
        const body = JSON.parse(err.message);
        setFormError(body.message || "Failed to save education.");
      } catch (pe) {
        setFormError(err.message || "Failed to save education.");
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async (id) => {
    setActionLoading(true);
    try {
      await api(`/api/profile/education/${id}`, {
        method: "DELETE"
      });
      setConfirmDeleteId(null);
      await loadEducations();
    } catch (err) {
      setError(err.message || "Failed to delete education.");
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <section className="card publicSection">
      <div className="sectionHeaderWithAction" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <div>
          <span className="eyebrow">BACKGROUND</span>
          <h2 style={{ margin: 0 }}>Education</h2>
        </div>
        {isOwnProfile && (
          <button type="button" className="button secondary compact headerActionBtn" onClick={openAddModal} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <Icon name="plus" size={15} /> Add Education
          </button>
        )}
      </div>

      {loading ? (
        <p className="muted small">Loading education timeline...</p>
      ) : error ? (
        <p className="danger small">{error}</p>
      ) : educations.length === 0 ? (
        <p className="muted">No education added yet. Show your academic milestones.</p>
      ) : (
        <div className="professionalCards">
          {educations.map((edu) => (
            <article className="professionalCard" key={edu._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ display: "flex", gap: "14px" }}>
                <div className="cardBadge">EDU</div>
                <div>
                  <h3 style={{ margin: "0 0 4px", fontSize: "16px" }}>{edu.institution}</h3>
                  <strong style={{ fontSize: "14px", color: "#334155" }}>
                    {edu.degree}
                    {edu.fieldOfStudy && ` · ${edu.fieldOfStudy}`}
                  </strong>
                  <p className="muted small" style={{ margin: "4px 0" }}>
                    {edu.startYear} – {edu.currentlyStudying ? (edu.endYear ? `Expected ${edu.endYear}` : "Present") : edu.endYear}
                    {edu.grade && ` · Grade: ${edu.grade}`}
                  </p>
                  {edu.description && (
                    <p style={{ margin: "8px 0 0", fontSize: "13px", color: "#475569", lineHeight: "1.5", whiteSpace: "pre-line" }}>
                      {edu.description}
                    </p>
                  )}
                </div>
              </div>

              {isOwnProfile && (
                <div className="actionButtons" style={{ display: "flex", gap: "8px", marginLeft: "16px" }}>
                  <button type="button" className="iconButton small" onClick={() => openEditModal(edu)} aria-label="Edit item">
                    ✎
                  </button>
                  {confirmDeleteId === edu._id ? (
                    <div style={{ display: "flex", gap: "4px", alignItems: "center" }}>
                      <button type="button" className="button dangerAction smallBtn" onClick={() => handleDelete(edu._id)} disabled={actionLoading}>
                        Yes
                      </button>
                      <button type="button" className="button secondary smallBtn" onClick={() => setConfirmDeleteId(null)}>
                        No
                      </button>
                    </div>
                  ) : (
                    <button type="button" className="iconButton small delete" onClick={() => setConfirmDeleteId(edu._id)} aria-label="Delete item">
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
          aria-labelledby="education-modal-title"
          style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(15, 23, 42, 0.6)", zIndex: 1000, display: "grid", placeItems: "center", padding: "16px" }}
        >
          <div className="card modalContent" style={{ width: "100%", maxWidth: "520px", padding: "24px", borderRadius: "16px", maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h3 id="education-modal-title" style={{ margin: 0, fontSize: "18px" }}>{editingItem ? "Edit Education" : "Add Education"}</h3>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close dialog" style={{ border: 0, background: "transparent", fontSize: "20px", color: "#94a3b8", cursor: "pointer" }}>✕</button>
            </div>

            {formError && (
              <div className="error" style={{ marginBottom: "16px", padding: "12px", background: "#fef2f2", color: "#991b1b", borderRadius: "8px", fontSize: "13px" }}>
                {formError}
              </div>
            )}

            <form onSubmit={handleFormSubmit} style={{ display: "grid", gap: "14px" }} className="professionalForm">
              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                School / University *
                <input value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="e.g. Stanford University" required autoFocus />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Degree *
                <input value={degree} onChange={(e) => setDegree(e.target.value)} placeholder="e.g. Bachelor of Science" required />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Field of Study
                <input value={fieldOfStudy} onChange={(e) => setFieldOfStudy(e.target.value)} placeholder="e.g. Computer Science" />
              </label>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  Start Year *
                  <input type="number" min="1900" max={new Date().getFullYear() + 10} value={startYear} onChange={(e) => setStartYear(e.target.value)} placeholder="YYYY" required />
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  {currentlyStudying ? "Expected End Year" : "End Year"}
                  <input type="number" min="1900" max={new Date().getFullYear() + 20} value={endYear} onChange={(e) => setEndYear(e.target.value)} placeholder="YYYY" required={!currentlyStudying} />
                </label>
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "13px", fontWeight: "600", marginTop: "4px" }}>
                <input type="checkbox" checked={currentlyStudying} onChange={(e) => setCurrentlyStudying(e.target.checked)} />
                I am currently studying here
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Grade / GPA (Optional)
                <input value={grade} onChange={(e) => setGrade(e.target.value)} placeholder="e.g. 3.8 GPA, First Class" />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Description (Optional)
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe your extracurriculars, coursework, honors, or activities..." maxLength="2000" style={{ minHeight: "100px" }} />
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
