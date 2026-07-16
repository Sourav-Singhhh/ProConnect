import { useEffect, useState, useRef } from "react";
import { api } from "../api";
import Icon from "./Icon";
import Toast from "./Toast";

export default function LanguageSection({ userId, isOwnProfile }) {
  const [languages, setLanguages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // Form states
  const [name, setName] = useState("");
  const [proficiency, setProficiency] = useState("elementary");
  const [formError, setFormError] = useState("");
  const [toast, setToast] = useState(null);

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

  const loadLanguages = async () => {
    setLoading(true);
    try {
      const data = await api(`/api/profile/languages/${userId}`);
      setLanguages(data.languages || []);
      setError("");
    } catch (err) {
      setError("Failed to load languages.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLanguages();
  }, [userId]);

  const openAddModal = () => {
    setEditingItem(null);
    setName("");
    setProficiency("elementary");
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setName(item.displayName || "");
    setProficiency(item.proficiency || "elementary");
    setFormError("");
    setModalOpen(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !proficiency) {
      return setFormError("Please fill in all required fields.");
    }

    setActionLoading(true);
    setFormError("");

    const payload = {
      name: name.trim(),
      proficiency
    };

    try {
      if (editingItem) {
        await api(`/api/profile/language/${editingItem._id}`, {
          method: "PATCH",
          body: JSON.stringify(payload)
        });
        setToast({ message: "Language updated successfully", kind: "success" });
      } else {
        await api("/api/profile/language", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        setToast({ message: "Language added successfully", kind: "success" });
      }
      setModalOpen(false);
      await loadLanguages();
    } catch (err) {
      try {
        const body = JSON.parse(err.message);
        setFormError(body.message || "Failed to save language.");
      } catch (pe) {
        setFormError(err.message || "Failed to save language.");
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async (id) => {
    setActionLoading(true);
    try {
      await api(`/api/profile/language/${id}`, {
        method: "DELETE"
      });
      setConfirmDeleteId(null);
      setToast({ message: "Language deleted successfully", kind: "success" });
      await loadLanguages();
    } catch (err) {
      setError(err.message || "Failed to delete language.");
    } finally {
      setActionLoading(false);
    }
  };

  const proficiencyLabels = {
    native_bilingual: "Native or Bilingual Proficiency",
    full_professional: "Full Professional Proficiency",
    professional_working: "Professional Working Proficiency",
    limited_working: "Limited Working Proficiency",
    elementary: "Elementary Proficiency"
  };

  return (
    <section className="card publicSection">
      <div className="sectionHeaderWithAction" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <div>
          <span className="eyebrow">COMMUNICATION</span>
          <h2 style={{ margin: 0 }}>Languages</h2>
        </div>
        {isOwnProfile && (
          <button type="button" className="button secondary compact headerActionBtn" onClick={openAddModal} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <Icon name="plus" size={15} /> Add Language
          </button>
        )}
      </div>

      {loading ? (
        <p className="muted small">Loading languages...</p>
      ) : error ? (
        <p className="danger small">{error}</p>
      ) : languages.length === 0 ? (
        <p className="muted">No languages added yet. Showcase your professional spoken language proficiencies.</p>
      ) : (
        <div className="professionalCards">
          {languages.map((item) => (
            <article className="professionalCard" key={item._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ display: "flex", gap: "14px" }}>
                <div className="cardBadge">LANG</div>
                <div>
                  <h3 style={{ margin: "0 0 4px", fontSize: "16px" }}>{item.displayName}</h3>
                  <strong style={{ fontSize: "14px", fontWeight: "normal", color: "#64748b" }}>
                    {proficiencyLabels[item.proficiency] || item.proficiency}
                  </strong>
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
          aria-labelledby="language-modal-title"
          style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(15, 23, 42, 0.6)", zIndex: 1000, display: "grid", placeItems: "center", padding: "16px" }}
        >
          <div className="card modalContent" style={{ width: "100%", maxWidth: "520px", padding: "24px", borderRadius: "16px", maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h3 id="language-modal-title" style={{ margin: 0, fontSize: "18px" }}>{editingItem ? "Edit Language" : "Add Language"}</h3>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close dialog" style={{ border: 0, background: "transparent", fontSize: "20px", color: "#94a3b8", cursor: "pointer" }}>✕</button>
            </div>

            {formError && (
              <div className="error" style={{ marginBottom: "16px", padding: "12px", background: "#fef2f2", color: "#991b1b", borderRadius: "8px", fontSize: "13px" }}>
                {formError}
              </div>
            )}

            <form onSubmit={handleFormSubmit} style={{ display: "grid", gap: "14px" }} className="professionalForm">
              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Language *
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. English" required autoFocus />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Proficiency *
                <select value={proficiency} onChange={(e) => setProficiency(e.target.value)} required>
                  <option value="native_bilingual">Native or Bilingual Proficiency</option>
                  <option value="full_professional">Full Professional Proficiency</option>
                  <option value="professional_working">Professional Working Proficiency</option>
                  <option value="limited_working">Limited Working Proficiency</option>
                  <option value="elementary">Elementary Proficiency</option>
                </select>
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
