import { useEffect, useState, useRef } from "react";
import { api } from "../api";
import Icon from "./Icon";
import Toast from "./Toast";

export default function CertificationSection({ userId, isOwnProfile }) {
  const [certifications, setCertifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // Form states
  const [name, setName] = useState("");
  const [issuingOrganization, setIssuingOrganization] = useState("");
  const [issueMonth, setIssueMonth] = useState("");
  const [doesNotExpire, setDoesNotExpire] = useState(false);
  const [expirationMonth, setExpirationMonth] = useState("");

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
  const [credentialId, setCredentialId] = useState("");
  const [credentialUrl, setCredentialUrl] = useState("");
  const [formError, setFormError] = useState("");
  const [toast, setToast] = useState(null);

  const loadCertifications = async () => {
    setLoading(true);
    try {
      const data = await api(`/api/profile/certifications/${userId}`);
      setCertifications(data.certifications || []);
      setError("");
    } catch (err) {
      setError("Failed to load certifications.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCertifications();
  }, [userId]);

  const openAddModal = () => {
    setEditingItem(null);
    setName("");
    setIssuingOrganization("");
    setIssueMonth("");
    setDoesNotExpire(false);
    setExpirationMonth("");
    setCredentialId("");
    setCredentialUrl("");
    setFormError("");
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setName(item.name);
    setIssuingOrganization(item.issuingOrganization);
    
    // Convert Dates (UTC month first day) back to YYYY-MM
    const formatToYYYYMM = (dateStr) => {
      if (!dateStr) return "";
      const d = new Date(dateStr);
      const year = d.getUTCFullYear();
      const month = String(d.getUTCMonth() + 1).padStart(2, "0");
      return `${year}-${month}`;
    };

    setIssueMonth(formatToYYYYMM(item.issueDate));
    setDoesNotExpire(!!item.doesNotExpire);
    setExpirationMonth(formatToYYYYMM(item.expirationDate));
    setCredentialId(item.credentialId || "");
    setCredentialUrl(item.credentialUrl || "");
    setFormError("");
    setModalOpen(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !issuingOrganization.trim() || !issueMonth) {
      return setFormError("Please fill in all required fields.");
    }
    if (!doesNotExpire && !expirationMonth) {
      // Optional, so no error here
    }

    setActionLoading(true);
    setFormError("");

    const payload = {
      name: name.trim(),
      issuingOrganization: issuingOrganization.trim(),
      issueMonth,
      doesNotExpire,
      expirationMonth: (doesNotExpire || !expirationMonth) ? null : expirationMonth,
      credentialId: credentialId.trim() || undefined,
      credentialUrl: credentialUrl.trim() || null
    };

    try {
      if (editingItem) {
        await api(`/api/profile/certification/${editingItem._id}`, {
          method: "PATCH",
          body: JSON.stringify(payload)
        });
        setToast({ message: "Certification updated successfully", kind: "success" });
      } else {
        await api("/api/profile/certification", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        setToast({ message: "Certification added successfully", kind: "success" });
      }
      setModalOpen(false);
      await loadCertifications();
    } catch (err) {
      try {
        const body = JSON.parse(err.message);
        setFormError(body.message || "Failed to save certification.");
      } catch (pe) {
        setFormError(err.message || "Failed to save certification.");
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async (id) => {
    setActionLoading(true);
    try {
      await api(`/api/profile/certification/${id}`, {
        method: "DELETE"
      });
      setConfirmDeleteId(null);
      setToast({ message: "Certification deleted successfully", kind: "success" });
      await loadCertifications();
    } catch (err) {
      setError(err.message || "Failed to delete certification.");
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

  return (
    <section className="card publicSection">
      <div className="sectionHeaderWithAction" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <div>
          <span className="eyebrow">CREDENTIALS</span>
          <h2 style={{ margin: 0 }}>Licenses & Certifications</h2>
        </div>
        {isOwnProfile && (
          <button type="button" className="button secondary compact headerActionBtn" onClick={openAddModal} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <Icon name="plus" size={15} /> Add Certification
          </button>
        )}
      </div>

      {loading ? (
        <p className="muted small">Loading certifications...</p>
      ) : error ? (
        <p className="danger small">{error}</p>
      ) : certifications.length === 0 ? (
        <p className="muted">No certifications added yet. Showcase your professional credentials.</p>
      ) : (
        <div className="professionalCards">
          {certifications.map((cert) => (
            <article className="professionalCard" key={cert._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ display: "flex", gap: "14px" }}>
                <div className="cardBadge">CERT</div>
                <div>
                  <h3 style={{ margin: "0 0 4px", fontSize: "16px" }}>{cert.name}</h3>
                  <strong style={{ fontSize: "14px", color: "#334155" }}>
                    {cert.issuingOrganization}
                  </strong>
                  <p className="muted small" style={{ margin: "4px 0" }}>
                    Issued: {formatMonthDate(cert.issueDate)}
                    {cert.doesNotExpire ? " · No Expiration Date" : cert.expirationDate ? ` · Expires: ${formatMonthDate(cert.expirationDate)}` : ""}
                  </p>
                  {cert.credentialId && (
                    <p className="muted small" style={{ margin: "2px 0 0", fontSize: "12px" }}>
                      Credential ID: {cert.credentialId}
                    </p>
                  )}
                  {cert.credentialUrl && (
                    <a
                      href={cert.credentialUrl}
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
                  <button type="button" className="iconButton small" onClick={() => openEditModal(cert)} aria-label="Edit item">
                    ✎
                  </button>
                  {confirmDeleteId === cert._id ? (
                    <div style={{ display: "flex", gap: "4px", alignItems: "center" }}>
                      <button type="button" className="button dangerAction smallBtn" onClick={() => handleDelete(cert._id)} disabled={actionLoading}>
                        Yes
                      </button>
                      <button type="button" className="button secondary smallBtn" onClick={() => setConfirmDeleteId(null)}>
                        No
                      </button>
                    </div>
                  ) : (
                    <button type="button" className="iconButton small delete" onClick={() => setConfirmDeleteId(cert._id)} aria-label="Delete item">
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
          aria-labelledby="certification-modal-title"
          style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(15, 23, 42, 0.6)", zIndex: 1000, display: "grid", placeItems: "center", padding: "16px" }}
        >
          <div className="card modalContent" style={{ width: "100%", maxWidth: "520px", padding: "24px", borderRadius: "16px", maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h3 id="certification-modal-title" style={{ margin: 0, fontSize: "18px" }}>{editingItem ? "Edit Certification" : "Add Certification"}</h3>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close dialog" style={{ border: 0, background: "transparent", fontSize: "20px", color: "#94a3b8", cursor: "pointer" }}>✕</button>
            </div>

            {formError && (
              <div className="error" style={{ marginBottom: "16px", padding: "12px", background: "#fef2f2", color: "#991b1b", borderRadius: "8px", fontSize: "13px" }}>
                {formError}
              </div>
            )}

            <form onSubmit={handleFormSubmit} style={{ display: "grid", gap: "14px" }} className="professionalForm">
              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Certification Name *
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. AWS Certified Solutions Architect" required autoFocus />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Issuing Organization *
                <input value={issuingOrganization} onChange={(e) => setIssuingOrganization(e.target.value)} placeholder="e.g. Amazon Web Services" required />
              </label>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  Issue Month *
                  <input type="month" value={issueMonth} onChange={(e) => setIssueMonth(e.target.value)} required />
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  Expiration Month
                  <input type="month" value={expirationMonth} onChange={(e) => setExpirationMonth(e.target.value)} disabled={doesNotExpire} />
                </label>
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "13px", fontWeight: "600", marginTop: "4px" }}>
                <input
                  type="checkbox"
                  checked={doesNotExpire}
                  onChange={(e) => {
                    const val = e.target.checked;
                    setDoesNotExpire(val);
                    if (val) {
                      setExpirationMonth("");
                    }
                  }}
                />
                This credential does not expire
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Credential ID
                <input value={credentialId} onChange={(e) => setCredentialId(e.target.value)} placeholder="e.g. ABC123" />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Credential URL
                <input value={credentialUrl} onChange={(e) => setCredentialUrl(e.target.value)} placeholder="e.g. https://example.com/verify" />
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
