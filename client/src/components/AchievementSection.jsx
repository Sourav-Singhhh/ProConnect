import { useEffect, useState, useRef } from "react";
import { api } from "../api";
import Icon from "./Icon";
import Toast from "./Toast";

export default function AchievementSection({ userId, isOwnProfile }) {
  const [achievements, setAchievements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // Form states
  const [title, setTitle] = useState("");
  const [issuer, setIssuer] = useState("");
  const [achievementType, setAchievementType] = useState("award");
  const [issueMonth, setIssueMonth] = useState("");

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
  const [description, setDescription] = useState("");
  const [credentialUrl, setCredentialUrl] = useState("");
  const [formError, setFormError] = useState("");
  const [toast, setToast] = useState(null);

  const loadAchievements = async () => {
    setLoading(true);
    try {
      const data = await api(`/api/profile/achievements/${userId}`);
      setAchievements(data.achievements || []);
      setError("");
    } catch (err) {
      setError("Failed to load achievements.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAchievements();
  }, [userId]);

  const openAddModal = () => {
    setEditingItem(null);
    setTitle("");
    setIssuer("");
    setAchievementType("award");
    setIssueMonth("");
    setDescription("");
    setCredentialUrl("");
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setTitle(item.title || "");
    setIssuer(item.issuer || "");
    setAchievementType(item.achievementType || "award");
    
    // Convert UTC month first day back to YYYY-MM
    const formatToYYYYMM = (dateStr) => {
      if (!dateStr) return "";
      const d = new Date(dateStr);
      const year = d.getUTCFullYear();
      const month = String(d.getUTCMonth() + 1).padStart(2, "0");
      return `${year}-${month}`;
    };

    setIssueMonth(formatToYYYYMM(item.issueDate));
    setDescription(item.description || "");
    setCredentialUrl(item.credentialUrl || "");
    setFormError("");
    setModalOpen(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || !issuer.trim() || !achievementType || !issueMonth) {
      return setFormError("Please fill in all required fields.");
    }

    setActionLoading(true);
    setFormError("");

    const payload = {
      title: title.trim(),
      issuer: issuer.trim(),
      achievementType,
      issueMonth,
      description: description.trim() || undefined,
      credentialUrl: credentialUrl.trim() || ""
    };

    try {
      if (editingItem) {
        await api(`/api/profile/achievement/${editingItem._id}`, {
          method: "PATCH",
          body: JSON.stringify(payload)
        });
        setToast({ message: "Achievement updated successfully", kind: "success" });
      } else {
        await api("/api/profile/achievement", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        setToast({ message: "Achievement added successfully", kind: "success" });
      }
      setModalOpen(false);
      await loadAchievements();
    } catch (err) {
      try {
        const body = JSON.parse(err.message);
        setFormError(body.message || "Failed to save achievement.");
      } catch (pe) {
        setFormError(err.message || "Failed to save achievement.");
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async (id) => {
    setActionLoading(true);
    try {
      await api(`/api/profile/achievement/${id}`, {
        method: "DELETE"
      });
      setConfirmDeleteId(null);
      setToast({ message: "Achievement deleted successfully", kind: "success" });
      await loadAchievements();
    } catch (err) {
      setError(err.message || "Failed to delete achievement.");
    } finally {
      setActionLoading(false);
    }
  };

  const formatMonthDate = (dateStr) => {
    if (!dateStr) return "";
    const d = new Date(dateStr);
    return d.toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC"
    });
  };

  const typeLabels = {
    award: "Award",
    honor: "Honor",
    competition: "Competition",
    hackathon: "Hackathon",
    scholarship: "Scholarship",
    recognition: "Recognition",
    publication: "Publication",
    other: "Other"
  };

  return (
    <section className="card publicSection">
      <div className="sectionHeaderWithAction" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <div>
          <span className="eyebrow">ACCOMPLISHMENTS</span>
          <h2 style={{ margin: 0 }}>Achievements & Honors</h2>
        </div>
        {isOwnProfile && (
          <button type="button" className="button secondary compact headerActionBtn" onClick={openAddModal} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <Icon name="plus" size={15} /> Add Achievement
          </button>
        )}
      </div>

      {loading ? (
        <p className="muted small">Loading achievements...</p>
      ) : error ? (
        <p className="danger small">{error}</p>
      ) : achievements.length === 0 ? (
        <p className="muted">No achievements added yet. Highlight your awards, publications, and honors.</p>
      ) : (
        <div className="professionalCards">
          {achievements.map((item) => (
            <article className="professionalCard" key={item._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ display: "flex", gap: "14px" }}>
                <div className="cardBadge">ACH</div>
                <div>
                  <h3 style={{ margin: "0 0 4px", fontSize: "16px" }}>{item.title}</h3>
                  <strong style={{ fontSize: "14px", color: "#334155" }}>
                    {item.issuer} <span style={{ fontWeight: "normal", color: "#64748b" }}>• {typeLabels[item.achievementType] || item.achievementType}</span>
                  </strong>
                  <p className="muted small" style={{ margin: "4px 0" }}>
                    Issued: {formatMonthDate(item.issueDate)}
                  </p>
                  {item.description && (
                    <p style={{ fontSize: "13px", color: "#475569", marginTop: "6px", whiteSpace: "pre-line" }}>
                      {item.description}
                    </p>
                  )}
                  {item.credentialUrl && (
                    <a
                      href={item.credentialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="textLink small"
                      style={{ display: "inline-flex", alignItems: "center", gap: "4px", marginTop: "8px", fontSize: "13px", fontWeight: "600", color: "#2454d8", textDecoration: "none" }}
                    >
                      Show credential <Icon name="external-link" size={14} />
                    </a>
                  )}
                </div>
              </div>

              {isOwnProfile && (
                <div className="actionButtons" style={{ display: "flex", gap: "8px", marginLeft: "16px" }}>
                  <button type="button" className="iconButton small" onClick={() => openEditModal(item)} aria-label="Edit item">
                    ✎
                  </button>
                  {confirmDeleteId === item._id ? (
                    <div style={{ display: "flex", gap: "4px", alignItems: "center" }}>
                      <button type="button" className="button dangerAction smallBtn" onClick={() => handleDelete(item._id)} disabled={actionLoading}>
                        Yes
                      </button>
                      <button type="button" className="button secondary smallBtn" onClick={() => setConfirmDeleteId(null)}>
                        No
                      </button>
                    </div>
                  ) : (
                    <button type="button" className="iconButton small delete" onClick={() => setConfirmDeleteId(item._id)} aria-label="Delete item">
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
          aria-labelledby="achievement-modal-title"
          style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(15, 23, 42, 0.6)", zIndex: 1000, display: "grid", placeItems: "center", padding: "16px" }}
        >
          <div className="card modalContent" style={{ width: "100%", maxWidth: "520px", padding: "24px", borderRadius: "16px", maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h3 id="achievement-modal-title" style={{ margin: 0, fontSize: "18px" }}>{editingItem ? "Edit Achievement" : "Add Achievement"}</h3>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close dialog" style={{ border: 0, background: "transparent", fontSize: "20px", color: "#94a3b8", cursor: "pointer" }}>✕</button>
            </div>

            {formError && (
              <div className="error" style={{ marginBottom: "16px", padding: "12px", background: "#fef2f2", color: "#991b1b", borderRadius: "8px", fontSize: "13px" }}>
                {formError}
              </div>
            )}

            <form onSubmit={handleFormSubmit} style={{ display: "grid", gap: "14px" }} className="professionalForm">
              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Title *
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Winner - Smart India Hackathon" required autoFocus />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Issuer *
                <input value={issuer} onChange={(e) => setIssuer(e.target.value)} placeholder="e.g. Ministry of Education" required />
              </label>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  Achievement Type *
                  <select value={achievementType} onChange={(e) => setAchievementType(e.target.value)} required>
                    <option value="award">Award</option>
                    <option value="honor">Honor</option>
                    <option value="competition">Competition</option>
                    <option value="hackathon">Hackathon</option>
                    <option value="scholarship">Scholarship</option>
                    <option value="recognition">Recognition</option>
                    <option value="publication">Publication</option>
                    <option value="other">Other</option>
                  </select>
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  Issue Month *
                  <input type="month" value={issueMonth} onChange={(e) => setIssueMonth(e.target.value)} required />
                </label>
              </div>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Description (Optional)
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe the achievement and its context..." rows={3} />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Credential URL (Optional)
                <input value={credentialUrl} onChange={(e) => setCredentialUrl(e.target.value)} placeholder="e.g. https://example.com/certificate" />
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

      {toast && (
        <Toast
          message={toast.message}
          kind={toast.kind}
          onClose={() => setToast(null)}
        />
      )}
    </section>
  );
}
