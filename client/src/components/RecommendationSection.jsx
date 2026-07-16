import { useEffect, useState, useRef } from "react";
import { api } from "../api";
import Icon from "./Icon";
import Toast from "./Toast";

export default function RecommendationSection({ userId, isOwnProfile }) {
  const [activeTab, setActiveTab] = useState("received");
  const [receivedRecs, setReceivedRecs] = useState([]);
  const [givenRecs, setGivenRecs] = useState([]);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [myConnections, setMyConnections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);

  // Modal controls
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [giveModalOpen, setGiveModalOpen] = useState(false);
  const [writeModalOpen, setWriteModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);

  const activeElementRef = useRef(null);

  useEffect(() => {
    const isAnyModalOpen = requestModalOpen || giveModalOpen || writeModalOpen || editModalOpen;
    if (isAnyModalOpen) {
      activeElementRef.current = document.activeElement;
      const handleKeyDown = (e) => {
        if (e.key === "Escape") {
          setRequestModalOpen(false);
          setGiveModalOpen(false);
          setWriteModalOpen(false);
          setEditModalOpen(false);
        }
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
  }, [requestModalOpen, giveModalOpen, writeModalOpen, editModalOpen]);

  // Form states
  const [targetConnectionId, setTargetConnectionId] = useState("");
  const [requestMessage, setRequestMessage] = useState("");
  const [relationship, setRelationship] = useState("colleague");
  const [content, setContent] = useState("");
  const [formError, setFormError] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  // References for writing/editing
  const [selectedPendingRequest, setSelectedPendingRequest] = useState(null);
  const [selectedEditRec, setSelectedEditRec] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const relationshipLabels = {
    manager: "Manager",
    colleague: "Colleague",
    team_lead: "Team Lead",
    client: "Client",
    mentor: "Mentor",
    professor: "Professor",
    recruiter: "Recruiter",
    other: "Other"
  };

  const loadData = async () => {
    setLoading(true);
    try {
      // 1. Fetch completed received recommendations
      const recData = await api(`/api/profile/recommendations/${userId}`);
      setReceivedRecs(recData.recommendations || []);

      if (isOwnProfile) {
        // 2. Fetch completed given recommendations
        const givenData = await api(`/api/profile/recommendations/given/${userId}`);
        setGivenRecs(givenData.recommendations || []);

        // 3. Fetch pending requests to write
        const pendingData = await api("/api/profile/recommendations/pending");
        setPendingRequests(pendingData.pending || []);

        // 4. Fetch my connections for dropdown lists
        const profileData = await api("/api/users/my-profile");
        setMyConnections(profileData.connections || []);
      }
      setError("");
    } catch (err) {
      setError("Failed to load recommendations.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [userId, isOwnProfile]);

  const openRequestModal = () => {
    setTargetConnectionId(myConnections[0]?._id || "");
    setRequestMessage("");
    setRelationship("colleague");
    setFormError("");
    setRequestModalOpen(true);
  };

  const openGiveModal = () => {
    setTargetConnectionId(myConnections[0]?._id || "");
    setContent("");
    setRelationship("colleague");
    setFormError("");
    setGiveModalOpen(true);
  };

  const openWriteModal = (reqItem) => {
    setSelectedPendingRequest(reqItem);
    setContent("");
    setRelationship(reqItem.relationship || "colleague");
    setFormError("");
    setWriteModalOpen(true);
  };

  const openEditModal = (recItem) => {
    setSelectedEditRec(recItem);
    setContent(recItem.content || "");
    setRelationship(recItem.relationship || "colleague");
    setFormError("");
    setEditModalOpen(true);
  };

  const handleRequestSubmit = async (e) => {
    e.preventDefault();
    if (!targetConnectionId || !relationship) {
      return setFormError("Please fill in all required fields.");
    }
    setActionLoading(true);
    setFormError("");
    try {
      await api("/api/profile/recommendation/request", {
        method: "POST",
        body: JSON.stringify({
          writerId: targetConnectionId,
          requestMessage,
          relationship
        })
      });
      setToast({ message: "Recommendation requested successfully", kind: "success" });
      setRequestModalOpen(false);
      await loadData();
    } catch (err) {
      try {
        const body = JSON.parse(err.message);
        setFormError(body.message || "Failed to request recommendation.");
      } catch {
        setFormError(err.message || "Failed to request recommendation.");
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleGiveSubmit = async (e) => {
    e.preventDefault();
    if (!targetConnectionId || !content.trim() || !relationship) {
      return setFormError("Please fill in all required fields.");
    }
    setActionLoading(true);
    setFormError("");
    try {
      await api("/api/profile/recommendation/give", {
        method: "POST",
        body: JSON.stringify({
          recipientId: targetConnectionId,
          content: content.trim(),
          relationship
        })
      });
      setToast({ message: "Recommendation submitted successfully", kind: "success" });
      setGiveModalOpen(false);
      await loadData();
    } catch (err) {
      try {
        const body = JSON.parse(err.message);
        setFormError(body.message || "Failed to submit recommendation.");
      } catch {
        setFormError(err.message || "Failed to submit recommendation.");
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleWriteSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim()) {
      return setFormError("Recommendation content is required.");
    }
    setActionLoading(true);
    setFormError("");
    try {
      await api(`/api/profile/recommendation/respond/${selectedPendingRequest._id}`, {
        method: "POST",
        body: JSON.stringify({
          content: content.trim(),
          relationship
        })
      });
      setToast({ message: "Recommendation written successfully", kind: "success" });
      setWriteModalOpen(false);
      await loadData();
    } catch (err) {
      try {
        const body = JSON.parse(err.message);
        setFormError(body.message || "Failed to submit recommendation.");
      } catch {
        setFormError(err.message || "Failed to submit recommendation.");
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim()) {
      return setFormError("Recommendation content is required.");
    }
    setActionLoading(true);
    setFormError("");
    try {
      await api(`/api/profile/recommendation/edit/${selectedEditRec._id}`, {
        method: "PATCH",
        body: JSON.stringify({
          content: content.trim(),
          relationship
        })
      });
      setToast({ message: "Recommendation updated successfully", kind: "success" });
      setEditModalOpen(false);
      await loadData();
    } catch (err) {
      try {
        const body = JSON.parse(err.message);
        setFormError(body.message || "Failed to update recommendation.");
      } catch {
        setFormError(err.message || "Failed to update recommendation.");
      }
    } finally {
      setActionLoading(false);
    }
  };

  const handleVisibilityToggle = async (id, currentVal) => {
    try {
      await api(`/api/profile/recommendation/visibility/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ visible: !currentVal })
      });
      setToast({ message: `Recommendation ${!currentVal ? "published" : "hidden"} successfully`, kind: "success" });
      await loadData();
    } catch (err) {
      setError(err.message || "Failed to update visibility.");
    }
  };

  const handleDelete = async (id) => {
    setActionLoading(true);
    try {
      await api(`/api/profile/recommendation/${id}`, {
        method: "DELETE"
      });
      setConfirmDeleteId(null);
      setToast({ message: "Recommendation deleted successfully", kind: "success" });
      await loadData();
    } catch (err) {
      setError(err.message || "Failed to delete recommendation.");
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <section className="card publicSection" style={{ marginTop: "16px" }}>
      <div className="sectionHeaderWithAction" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
        <div>
          <span className="eyebrow">ENDORSEMENTS</span>
          <h2 style={{ margin: 0 }}>Recommendations</h2>
        </div>
        {isOwnProfile && (
          <div style={{ display: "flex", gap: "8px" }}>
            <button type="button" className="button secondary compact" onClick={openRequestModal} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <Icon name="plus" size={15} /> Ask for recommendation
            </button>
            <button type="button" className="button primary compact" onClick={openGiveModal} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <Icon name="plus" size={15} /> Give recommendation
            </button>
          </div>
        )}
      </div>

      {isOwnProfile && (
        <div style={{ display: "flex", borderBottom: "1px solid #e2e8f0", marginBottom: "16px", gap: "24px" }}>
          <button
            type="button"
            style={{ padding: "8px 4px", background: "none", border: "none", borderBottom: activeTab === "received" ? "2px solid #2563eb" : "none", color: activeTab === "received" ? "#2563eb" : "#64748b", fontWeight: "600", cursor: "pointer" }}
            onClick={() => setActiveTab("received")}
          >
            Recommendations Received ({receivedRecs.length})
          </button>
          <button
            type="button"
            style={{ padding: "8px 4px", background: "none", border: "none", borderBottom: activeTab === "given" ? "2px solid #2563eb" : "none", color: activeTab === "given" ? "#2563eb" : "#64748b", fontWeight: "600", cursor: "pointer" }}
            onClick={() => setActiveTab("given")}
          >
            Recommendations Given ({givenRecs.length})
          </button>
          <button
            type="button"
            style={{ padding: "8px 4px", background: "none", border: "none", borderBottom: activeTab === "pending" ? "2px solid #2563eb" : "none", color: activeTab === "pending" ? "#2563eb" : "#64748b", fontWeight: "600", cursor: "pointer" }}
            onClick={() => setActiveTab("pending")}
          >
            Pending Requests ({pendingRequests.length})
          </button>
        </div>
      )}

      {loading ? (
        <p className="muted small">Loading recommendations...</p>
      ) : error ? (
        <p className="danger small">{error}</p>
      ) : (
        <div>
          {/* RECEIVED TAB */}
          {activeTab === "received" && (
            <div>
              {receivedRecs.length === 0 ? (
                <p className="muted small">No recommendations received yet.</p>
              ) : (
                <div style={{ display: "grid", gap: "16px" }}>
                  {receivedRecs.map((item) => (
                    <article className="professionalCard" key={item._id} style={{ padding: "16px", background: "#f8fafc", borderRadius: "8px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "8px" }}>
                        <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
                          {item.writer?.avatar ? (
                            <img src={item.writer.avatar} alt={item.writer.name} style={{ width: "40px", height: "40px", borderRadius: "50%", objectFit: "cover" }} />
                          ) : (
                            <div style={{ width: "40px", height: "40px", borderRadius: "50%", background: "#cbd5e1", display: "grid", placeItems: "center", fontWeight: "600" }}>
                              {item.writer?.name?.[0]}
                            </div>
                          )}
                          <div>
                            <h4 style={{ margin: 0, fontSize: "15px" }}>{item.writer?.name}</h4>
                            <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>{item.writer?.headline}</p>
                            <span style={{ fontSize: "11px", color: "#94a3b8" }}>
                              {relationshipLabels[item.relationship]} • Completed {new Date(item.completedAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>

                        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                          {isOwnProfile && (
                            <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", cursor: "pointer", color: "#64748b" }}>
                              <input
                                type="checkbox"
                                checked={item.visible}
                                onChange={() => handleVisibilityToggle(item._id, item.visible)}
                              />
                              Visible on profile
                            </label>
                          )}

                          {isOwnProfile && (
                            confirmDeleteId === item._id ? (
                              <div style={{ display: "flex", gap: "4px" }}>
                                <button type="button" className="button dangerAction smallBtn" onClick={() => handleDelete(item._id)} disabled={actionLoading}>Yes</button>
                                <button type="button" className="button secondary smallBtn" onClick={() => setConfirmDeleteId(null)}>No</button>
                              </div>
                            ) : (
                              <button type="button" className="iconButton small delete" onClick={() => setConfirmDeleteId(item._id)}>✕</button>
                            )
                          )}
                        </div>
                      </div>
                      <p style={{ margin: 0, fontSize: "14px", whiteSpace: "pre-line", color: "#334155" }}>{item.content}</p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* GIVEN TAB */}
          {activeTab === "given" && isOwnProfile && (
            <div>
              {givenRecs.length === 0 ? (
                <p className="muted small">No recommendations given yet.</p>
              ) : (
                <div style={{ display: "grid", gap: "16px" }}>
                  {givenRecs.map((item) => (
                    <article className="professionalCard" key={item._id} style={{ padding: "16px", background: "#f8fafc", borderRadius: "8px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "8px" }}>
                        <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
                          {item.requester?.avatar ? (
                            <img src={item.requester.avatar} alt={item.requester.name} style={{ width: "40px", height: "40px", borderRadius: "50%", objectFit: "cover" }} />
                          ) : (
                            <div style={{ width: "40px", height: "40px", borderRadius: "50%", background: "#cbd5e1", display: "grid", placeItems: "center", fontWeight: "600" }}>
                              {item.requester?.name?.[0]}
                            </div>
                          )}
                          <div>
                            <h4 style={{ margin: 0, fontSize: "15px" }}>{item.requester?.name}</h4>
                            <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>{item.requester?.headline}</p>
                            <span style={{ fontSize: "11px", color: "#94a3b8" }}>
                              {relationshipLabels[item.relationship]} • Completed {new Date(item.completedAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>

                        <div style={{ display: "flex", gap: "8px" }}>
                          <button type="button" className="iconButton small" onClick={() => openEditModal(item)}>✎</button>
                          {confirmDeleteId === item._id ? (
                            <div style={{ display: "flex", gap: "4px" }}>
                              <button type="button" className="button dangerAction smallBtn" onClick={() => handleDelete(item._id)} disabled={actionLoading}>Yes</button>
                              <button type="button" className="button secondary smallBtn" onClick={() => setConfirmDeleteId(null)}>No</button>
                            </div>
                          ) : (
                            <button type="button" className="iconButton small delete" onClick={() => setConfirmDeleteId(item._id)}>✕</button>
                          )}
                        </div>
                      </div>
                      <p style={{ margin: 0, fontSize: "14px", whiteSpace: "pre-line", color: "#334155" }}>{item.content}</p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* PENDING TAB */}
          {activeTab === "pending" && isOwnProfile && (
            <div>
              {pendingRequests.length === 0 ? (
                <p className="muted small">No pending recommendation requests.</p>
              ) : (
                <div style={{ display: "grid", gap: "16px" }}>
                  {pendingRequests.map((item) => (
                    <article className="professionalCard" key={item._id} style={{ padding: "16px", background: "#f8fafc", borderRadius: "8px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "8px" }}>
                        <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
                          {item.requester?.avatar ? (
                            <img src={item.requester.avatar} alt={item.requester.name} style={{ width: "40px", height: "40px", borderRadius: "50%", objectFit: "cover" }} />
                          ) : (
                            <div style={{ width: "40px", height: "40px", borderRadius: "50%", background: "#cbd5e1", display: "grid", placeItems: "center", fontWeight: "600" }}>
                              {item.requester?.name?.[0]}
                            </div>
                          )}
                          <div>
                            <h4 style={{ margin: 0, fontSize: "15px" }}>{item.requester?.name}</h4>
                            <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>{item.requester?.headline}</p>
                            <span style={{ fontSize: "11px", color: "#94a3b8" }}>
                              Requested {relationshipLabels[item.relationship]} • {new Date(item.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>

                        <div style={{ display: "flex", gap: "6px" }}>
                          <button type="button" className="button primary compact" onClick={() => openWriteModal(item)}>Write</button>
                          <button type="button" className="button dangerAction compact" onClick={() => handleDelete(item._id)}>Decline</button>
                        </div>
                      </div>
                      {item.requestMessage && (
                        <blockquote style={{ margin: "8px 0 0", paddingLeft: "10px", borderLeft: "3px solid #cbd5e1", fontSize: "13px", color: "#475569", fontStyle: "italic" }}>
                          "{item.requestMessage}"
                        </blockquote>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* REQUEST MODAL */}
      {requestModalOpen && (
        <div
          className="modalOverlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="request-modal-title"
          style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(15, 23, 42, 0.6)", zIndex: 1000, display: "grid", placeItems: "center", padding: "16px" }}
        >
          <div className="card modalContent" style={{ width: "100%", maxWidth: "520px", padding: "24px", borderRadius: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h3 id="request-modal-title" style={{ margin: 0 }}>Ask for Recommendation</h3>
              <button type="button" onClick={() => setRequestModalOpen(false)} aria-label="Close dialog" style={{ border: 0, background: "transparent", fontSize: "20px", cursor: "pointer" }}>✕</button>
            </div>
            {formError && <div className="error" style={{ marginBottom: "12px", color: "#b91c1c" }}>{formError}</div>}
            <form onSubmit={handleRequestSubmit} style={{ display: "grid", gap: "14px" }} className="professionalForm">
              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Choose Connection *
                <select value={targetConnectionId} onChange={(e) => setTargetConnectionId(e.target.value)} required autoFocus>
                  {myConnections.map(c => (
                    <option key={c._id} value={c._id}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Relationship *
                <select value={relationship} onChange={(e) => setRelationship(e.target.value)} required>
                  <option value="manager">Manager</option>
                  <option value="colleague">Colleague</option>
                  <option value="team_lead">Team Lead</option>
                  <option value="client">Client</option>
                  <option value="mentor">Mentor</option>
                  <option value="professor">Professor</option>
                  <option value="recruiter">Recruiter</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Message (Optional)
                <textarea value={requestMessage} onChange={(e) => setRequestMessage(e.target.value)} placeholder="Include a friendly message to your connection..." rows={3} maxLength={500} />
              </label>
              <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
                <button type="button" className="button secondary" onClick={() => setRequestModalOpen(false)} disabled={actionLoading}>Cancel</button>
                <button type="submit" className="button primary" disabled={actionLoading}>Request</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* GIVE MODAL */}
      {giveModalOpen && (
        <div
          className="modalOverlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="give-modal-title"
          style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(15, 23, 42, 0.6)", zIndex: 1000, display: "grid", placeItems: "center", padding: "16px" }}
        >
          <div className="card modalContent" style={{ width: "100%", maxWidth: "520px", padding: "24px", borderRadius: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h3 id="give-modal-title" style={{ margin: 0 }}>Give Recommendation</h3>
              <button type="button" onClick={() => setGiveModalOpen(false)} aria-label="Close dialog" style={{ border: 0, background: "transparent", fontSize: "20px", cursor: "pointer" }}>✕</button>
            </div>
            {formError && <div className="error" style={{ marginBottom: "12px", color: "#b91c1c" }}>{formError}</div>}
            <form onSubmit={handleGiveSubmit} style={{ display: "grid", gap: "14px" }} className="professionalForm">
              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Choose Connection *
                <select value={targetConnectionId} onChange={(e) => setTargetConnectionId(e.target.value)} required autoFocus>
                  {myConnections.map(c => (
                    <option key={c._id} value={c._id}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Relationship *
                <select value={relationship} onChange={(e) => setRelationship(e.target.value)} required>
                  <option value="manager">Manager</option>
                  <option value="colleague">Colleague</option>
                  <option value="team_lead">Team Lead</option>
                  <option value="client">Client</option>
                  <option value="mentor">Mentor</option>
                  <option value="professor">Professor</option>
                  <option value="recruiter">Recruiter</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Testimonial Content *
                <textarea value={content} onChange={(e) => setContent(e.target.value)} placeholder="Write something nice about this connection's skills..." rows={6} maxLength={3000} required />
              </label>
              <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
                <button type="button" className="button secondary" onClick={() => setGiveModalOpen(false)} disabled={actionLoading}>Cancel</button>
                <button type="submit" className="button primary" disabled={actionLoading}>Submit</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WRITE MODAL */}
      {writeModalOpen && (
        <div
          className="modalOverlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="write-modal-title"
          style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(15, 23, 42, 0.6)", zIndex: 1000, display: "grid", placeItems: "center", padding: "16px" }}
        >
          <div className="card modalContent" style={{ width: "100%", maxWidth: "520px", padding: "24px", borderRadius: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h3 id="write-modal-title" style={{ margin: 0 }}>Write Recommendation for {selectedPendingRequest?.requester?.name}</h3>
              <button type="button" onClick={() => setWriteModalOpen(false)} aria-label="Close dialog" style={{ border: 0, background: "transparent", fontSize: "20px", cursor: "pointer" }}>✕</button>
            </div>
            {formError && <div className="error" style={{ marginBottom: "12px", color: "#b91c1c" }}>{formError}</div>}
            <form onSubmit={handleWriteSubmit} style={{ display: "grid", gap: "14px" }} className="professionalForm">
              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Relationship *
                <select value={relationship} onChange={(e) => setRelationship(e.target.value)} required autoFocus>
                  <option value="manager">Manager</option>
                  <option value="colleague">Colleague</option>
                  <option value="team_lead">Team Lead</option>
                  <option value="client">Client</option>
                  <option value="mentor">Mentor</option>
                  <option value="professor">Professor</option>
                  <option value="recruiter">Recruiter</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Testimonial Content *
                <textarea value={content} onChange={(e) => setContent(e.target.value)} placeholder="Write something nice about this connection's skills..." rows={6} maxLength={3000} required />
              </label>
              <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
                <button type="button" className="button secondary" onClick={() => setWriteModalOpen(false)} disabled={actionLoading}>Cancel</button>
                <button type="submit" className="button primary" disabled={actionLoading}>Submit</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {editModalOpen && (
        <div
          className="modalOverlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-modal-title"
          style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(15, 23, 42, 0.6)", zIndex: 1000, display: "grid", placeItems: "center", padding: "16px" }}
        >
          <div className="card modalContent" style={{ width: "100%", maxWidth: "520px", padding: "24px", borderRadius: "16px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h3 id="edit-modal-title" style={{ margin: 0 }}>Edit Recommendation</h3>
              <button type="button" onClick={() => setEditModalOpen(false)} aria-label="Close dialog" style={{ border: 0, background: "transparent", fontSize: "20px", cursor: "pointer" }}>✕</button>
            </div>
            {formError && <div className="error" style={{ marginBottom: "12px", color: "#b91c1c" }}>{formError}</div>}
            <form onSubmit={handleEditSubmit} style={{ display: "grid", gap: "14px" }} className="professionalForm">
              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Relationship *
                <select value={relationship} onChange={(e) => setRelationship(e.target.value)} required autoFocus>
                  <option value="manager">Manager</option>
                  <option value="colleague">Colleague</option>
                  <option value="team_lead">Team Lead</option>
                  <option value="client">Client</option>
                  <option value="mentor">Mentor</option>
                  <option value="professor">Professor</option>
                  <option value="recruiter">Recruiter</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                Testimonial Content *
                <textarea value={content} onChange={(e) => setContent(e.target.value)} placeholder="Write something nice about this connection's skills..." rows={6} maxLength={3000} required />
              </label>
              <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
                <button type="button" className="button secondary" onClick={() => setEditModalOpen(false)} disabled={actionLoading}>Cancel</button>
                <button type="submit" className="button primary" disabled={actionLoading}>Update</button>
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
