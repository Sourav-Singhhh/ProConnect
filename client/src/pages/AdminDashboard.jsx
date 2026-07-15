import { useEffect, useState } from "react";
import { api } from "../api";
import Icon from "../components/Icon";
import Toast from "../components/Toast";
import Avatar from "../components/Avatar";

export default function AdminDashboard() {
  const [summary, setSummary] = useState(null);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null);

  // Filter States
  const [status, setStatus] = useState("");
  const [targetType, setTargetType] = useState("");
  const [reason, setReason] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Overlay / Selection States
  const [selectedReport, setSelectedReport] = useState(null);
  const [note, setNote] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  // Suspended Users Overlay directory state
  const [showSuspendedModal, setShowSuspendedModal] = useState(false);
  const [suspendedUsers, setSuspendedUsers] = useState([]);
  const [suspendedPage, setSuspendedPage] = useState(1);
  const [suspendedTotalPages, setSuspendedTotalPages] = useState(1);
  const [suspendedLoading, setSuspendedLoading] = useState(false);
  const [suspendedError, setSuspendedError] = useState(null);

  // Confirmation overlay state
  const [confirmAction, setConfirmAction] = useState(null); // { type, id, message }

  const loadDashboardData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [overviewData, queueData] = await Promise.all([
        api("/api/admin/overview"),
        api(`/api/admin/reports?status=${status}&targetType=${targetType}&reason=${reason}&page=${page}`)
      ]);
      setSummary(overviewData.summary);
      setReports(queueData.reports);
      setTotalPages(queueData.pagination.totalPages);
    } catch (err) {
      setError(err.message || "Failed to load dashboard data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, [status, targetType, reason, page]);

  const fetchSuspendedUsers = async () => {
    setSuspendedLoading(true);
    setSuspendedError(null);
    try {
      const data = await api(`/api/admin/users/suspended?page=${suspendedPage}`);
      setSuspendedUsers(data.users);
      setSuspendedTotalPages(data.pagination.totalPages);
      if (data.users.length === 0 && suspendedPage > 1) {
        setSuspendedPage(prev => prev - 1);
      }
    } catch (err) {
      setSuspendedError(err.message || "Failed to load suspended users.");
    } finally {
      setSuspendedLoading(false);
    }
  };

  useEffect(() => {
    if (showSuspendedModal) {
      fetchSuspendedUsers();
    }
  }, [suspendedPage, showSuspendedModal]);

  const handleAction = async (actionObj) => {
    if (actionLoading || !actionObj) return;
    const { type, id } = actionObj;
    setActionLoading(true);

    try {
      if (type === "reviewed" || type === "dismiss") {
        if (type === "dismiss" && !note.trim()) {
          setToast({ message: "Resolution note is required to resolve a report", kind: "error" });
          return;
        }
        const res = await api(`/api/admin/reports/${selectedReport._id}/status`, {
          method: "PATCH",
          body: JSON.stringify({
            status: type === "reviewed" ? "reviewed" : "dismissed",
            resolutionNote: note
          })
        });
        setToast({ message: res.message || "Report updated successfully", kind: "success" });
        setNote("");
        setSelectedReport(null);
      } else if (type === "remove") {
        if (!note.trim()) {
          setToast({ message: "Resolution note is required for content removal", kind: "error" });
          return;
        }
        const res = await api(`/api/admin/reports/${selectedReport._id}/remove-content`, {
          method: "POST",
          body: JSON.stringify({ resolutionNote: note })
        });
        setToast({ message: res.message || "Content removed successfully", kind: "success" });
        setNote("");
        setSelectedReport(null);
      } else if (type === "suspend") {
        if (!note.trim()) {
          setToast({ message: "Suspension reason is required", kind: "error" });
          return;
        }
        const res = await api(`/api/admin/users/${id}/suspend`, {
          method: "POST",
          body: JSON.stringify({ reason: note })
        });
        setToast({ message: res.message || "User account suspended", kind: "success" });
        setNote("");
        setSelectedReport(null);
      } else if (type === "restore") {
        const res = await api(`/api/admin/users/${id}/restore`, {
          method: "POST"
        });
        setToast({ message: res.message || "User account restored", kind: "success" });
        setSelectedReport(null);
      } else if (type === "restore_suspended_list") {
        const res = await api(`/api/admin/users/${id}/restore`, {
          method: "POST"
        });
        setToast({ message: res.message || "User account restored", kind: "success" });
        await fetchSuspendedUsers();
      }

      setConfirmAction(null);
      await loadDashboardData();
    } catch (err) {
      setToast({ message: err.message || "Failed to execute moderation action.", kind: "error" });
    } finally {
      setActionLoading(false);
    }
  };

  const myUser = JSON.parse(localStorage.getItem("user") || "{}");
  const myId = myUser.id || myUser._id;

  // 1. Initial loading state (unresolved overview)
  if (loading && !summary && !error) {
    return (
      <div style={{ maxWidth: "1000px", margin: "40px auto", padding: "0 16px", textAlign: "center" }}>
        <p className="muted" style={{ fontSize: "14px", fontWeight: "500" }}>Retrieving platform logs and operational overview...</p>
        <div className="skeleton" style={{ height: "140px", borderRadius: "16px", marginTop: "24px" }} />
      </div>
    );
  }

  // 2. Page-level Error / Access Denied state (failed initial load)
  if (error && !summary) {
    const isAccessDenied = error.toLowerCase().includes("access denied") || error.toLowerCase().includes("role required");
    return (
      <div style={{ maxWidth: "500px", margin: "80px auto", padding: "0 16px" }}>
        <div className="card" style={{ padding: "32px", borderRadius: "16px", border: "1px solid #fee2e2", background: "#fef2f2", textAlign: "center" }}>
          <div style={{ color: "#dc2626", marginBottom: "16px" }}>
            <Icon name="shield" size={48} />
          </div>
          <h2 style={{ fontSize: "20px", color: "#991b1b", margin: "0 0 8px" }}>
            {isAccessDenied ? "Access Denied" : "Error Loading Dashboard"}
          </h2>
          <p className="muted" style={{ fontSize: "14px", margin: "0 0 20px", lineHeight: "1.5" }}>
            {isAccessDenied 
              ? "You do not have permission to access admin operations." 
              : error
            }
          </p>
          {!isAccessDenied && (
            <button className="button primary" onClick={loadDashboardData}>
              Retry Connection
            </button>
          )}
        </div>
      </div>
    );
  }

  // 3. Authorized Dashboard (successful response)
  return (
    <div style={{ maxWidth: "1000px", margin: "0 auto", padding: "0 16px" }}>
      
      {/* Header */}
      <div className="sectionHead" style={{ marginBottom: "24px" }}>
        <span className="eyebrow">PLATFORM OPERATIONS</span>
        <h1 style={{ margin: "6px 0 4px", fontSize: "28px" }}>Trust & Moderation</h1>
        <p className="muted" style={{ margin: 0, fontSize: "14px" }}>
          Review reports, protect the community, and manage platform safety.
        </p>
      </div>

      {summary && (
        <div style={{ display: "grid", gap: "24px" }}>
          
          {/* Summary Cards */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "16px" }}>
            <div className="card" style={{ padding: "16px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
              <span className="muted tiny" style={{ fontWeight: 600 }}>PENDING REPORTS</span>
              <strong style={{ fontSize: "24px", display: "block", marginTop: "8px", color: summary.pendingReports > 0 ? "#dc2626" : "inherit" }}>
                {summary.pendingReports}
              </strong>
            </div>
            <div className="card" style={{ padding: "16px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
              <span className="muted tiny" style={{ fontWeight: 600 }}>ACTIONED REPORTS</span>
              <strong style={{ fontSize: "24px", display: "block", marginTop: "8px" }}>{summary.actionedReports}</strong>
            </div>
            <div className="card profileStatLink" onClick={() => { setShowSuspendedModal(true); setSuspendedPage(1); }} style={{ padding: "16px", borderRadius: "12px", border: "1px solid #e2e8f0", cursor: "pointer", transition: "background-color 0.2s" }}>
              <span className="muted tiny" style={{ fontWeight: 600 }}>SUSPENDED USERS</span>
              <strong style={{ fontSize: "24px", display: "block", marginTop: "8px", color: summary.suspendedUsers > 0 ? "#b45309" : "inherit" }}>
                {summary.suspendedUsers}
              </strong>
            </div>
            <div className="card" style={{ padding: "16px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
              <span className="muted tiny" style={{ fontWeight: 600 }}>TOTAL USERS</span>
              <strong style={{ fontSize: "24px", display: "block", marginTop: "8px" }}>{summary.totalUsers}</strong>
            </div>
          </div>

          {/* Filters Row */}
          <div className="card" style={{ padding: "16px", borderRadius: "12px", display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center" }}>
            <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "11px", fontWeight: "700" }}>
              STATUS
              <select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }} style={{ padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}>
                <option value="">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="reviewed">Reviewed</option>
                <option value="actioned">Actioned</option>
                <option value="dismissed">Dismissed</option>
              </select>
            </label>
            
            <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "11px", fontWeight: "700" }}>
              TARGET TYPE
              <select value={targetType} onChange={e => { setTargetType(e.target.value); setPage(1); }} style={{ padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}>
                <option value="">All Types</option>
                <option value="user">User Profile</option>
                <option value="post">Post</option>
                <option value="project">Project</option>
                <option value="job">Job</option>
              </select>
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontSize: "11px", fontWeight: "700" }}>
              REASON
              <select value={reason} onChange={e => { setReason(e.target.value); setPage(1); }} style={{ padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}>
                <option value="">All Reasons</option>
                <option value="spam">Spam</option>
                <option value="harassment">Harassment</option>
                <option value="misinformation">Misinformation</option>
                <option value="fraud">Fraud</option>
                <option value="inappropriate">Inappropriate</option>
                <option value="other">Other</option>
              </select>
            </label>

            <button className="button secondary compact" style={{ marginLeft: "auto", marginTop: "16px" }} onClick={loadDashboardData}>
              <Icon name="refresh" size={14} /> Refresh
            </button>
          </div>

          {/* Queue List */}
          {error ? (
            <div className="card empty danger">
              <h3>Error loading logs</h3>
              <p>{error}</p>
              <button className="button primary" onClick={loadDashboardData}>Retry</button>
            </div>
          ) : reports.length === 0 ? (
            <div className="card empty" style={{ padding: "40px" }}>
              <div className="emptyIcon"><Icon name="flag" size={24} /></div>
              <h3>Moderation queue empty</h3>
              <p className="muted small">No pending or actioned reports match the filters selected.</p>
            </div>
          ) : (
            <div style={{ display: "grid", gap: "12px" }}>
              {reports.map(r => (
                <div className="card" key={r._id} style={{ padding: "16px", borderRadius: "10px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px" }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "6px" }}>
                      <span className="tag" style={{ textTransform: "uppercase", fontSize: "10px", fontWeight: "700", background: "#f1f5f9" }}>
                        {r.targetType}
                      </span>
                      <span style={{ fontSize: "11px", color: "#64748b" }}>
                        Reason: <strong>{r.reason}</strong>
                      </span>
                      <span className={`tag tag-${r.status}`} style={{ textTransform: "capitalize", fontSize: "10px", padding: "2px 8px", borderRadius: "99px", background: r.status === "pending" ? "#fee2e2" : "#f1f5f9", color: r.status === "pending" ? "#991b1b" : "inherit" }}>
                        {r.status}
                      </span>
                    </div>

                    <strong style={{ display: "block", fontSize: "14px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {r.targetPreview?.title || "Deleted/Missing Content"}
                    </strong>
                    <p className="muted small" style={{ margin: "4px 0 0", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {r.details || "(No description details provided)"}
                    </p>
                    <span className="muted tiny" style={{ display: "block", marginTop: "6px" }}>
                      Reported on {new Date(r.createdAt).toLocaleString()} by {r.reporter?.name || "Anonymous"}
                    </span>
                  </div>

                  <button className="button secondary compact" onClick={() => { setSelectedReport(r); setNote(""); }}>
                    View Details
                  </button>
                </div>
              ))}

              {/* Pagination */}
              {totalPages > 1 && (
                <div style={{ display: "flex", gap: "10px", justifyContent: "center", marginTop: "12px" }}>
                  <button className="button secondary compact" disabled={page === 1} onClick={() => setPage(page - 1)}>Prev</button>
                  <span className="muted small" style={{ alignSelf: "center" }}>Page {page} of {totalPages}</span>
                  <button className="button secondary compact" disabled={page === totalPages} onClick={() => setPage(page + 1)}>Next</button>
                </div>
              )}
            </div>
          )}

        </div>
      )}

      {/* Details Panel Overlay */}
      {selectedReport && (
        <div className="modalOverlay" style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(15, 23, 42, 0.6)", zIndex: 1000, display: "grid", placeItems: "center", padding: "16px" }}>
          <div className="card modalContent" style={{ width: "100%", maxWidth: "600px", padding: "24px", borderRadius: "16px", maxHeight: "90vh", overflowY: "auto" }}>
            
            {/* Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", borderBottom: "1px solid #f1f5f9", paddingBottom: "12px" }}>
              <h3>Report Review</h3>
              <button onClick={() => { setSelectedReport(null); setNote(""); }} style={{ border: 0, background: "transparent", fontSize: "20px", color: "#94a3b8", cursor: "pointer" }}>✕</button>
            </div>

            <div style={{ display: "grid", gap: "14px", fontSize: "13px" }}>
              <div>
                <strong>Report ID:</strong> <span className="muted small">{selectedReport._id}</span>
              </div>
              <div>
                <strong>Reporter:</strong> <span className="muted small">{selectedReport.reporter?.name} ({selectedReport.reporter?.email || "N/A"})</span>
              </div>
              <div>
                <strong>Target Owner:</strong> <span className="muted small">{selectedReport.targetOwner?.name || "Unknown"} ({selectedReport.targetOwner?.email || "N/A"})</span>
              </div>
              <div>
                <strong>Target Type:</strong> <span className="tag" style={{ background: "#f1f5f9", fontSize: "10px", padding: "2px 6px" }}>{selectedReport.targetType}</span>
              </div>
              <div>
                <strong>Reason:</strong> <span className="muted small">{selectedReport.reason}</span>
              </div>
              {selectedReport.details && (
                <div>
                  <strong>Details provided:</strong>
                  <p style={{ background: "#f8fafc", padding: "10px", borderRadius: "8px", border: "1px solid #e2e8f0", margin: "4px 0" }}>{selectedReport.details}</p>
                </div>
              )}

              {/* Target Preview */}
              <div>
                <strong>Target Content Preview:</strong>
                {selectedReport.targetPreview ? (
                  <div style={{ background: "#fcfdff", border: "1px solid #e2e8f0", padding: "12px", borderRadius: "8px", marginTop: "4px" }}>
                    <strong style={{ fontSize: "14px", display: "block" }}>{selectedReport.targetPreview.title}</strong>
                    <p className="muted small" style={{ margin: "4px 0 0" }}>{selectedReport.targetPreview.description}</p>
                  </div>
                ) : (
                  <p className="danger small">Content is missing or was already deleted by owner.</p>
                )}
              </div>

              {/* Resolution Note text box */}
              {selectedReport.status !== "actioned" && selectedReport.status !== "dismissed" && (
                <label style={{ display: "flex", flexDirection: "column", gap: "4px", fontWeight: "600" }}>
                  Resolution / Suspension Reason
                  <textarea 
                    placeholder="Provide audit notes for this action..." 
                    value={note}
                    onChange={e => setNote(e.target.value)}
                    maxLength="1000"
                    style={{ minHeight: "80px", padding: "8px", borderRadius: "8px", border: "1px solid #cbd5e1" }}
                  />
                </label>
              )}

              {/* Actions Grid */}
              <div style={{ borderTop: "1px solid #f1f5f9", paddingTop: "16px", display: "flex", gap: "10px", flexWrap: "wrap", justifyContent: "flex-end" }}>
                
                {selectedReport.status === "pending" && (
                  <button className="button secondary compact" onClick={() => setConfirmAction({
                    type: "reviewed",
                    id: selectedReport._id,
                    message: "Are you sure you want to mark this report as reviewed? This updates report status to reviewed."
                  })} disabled={actionLoading}>
                    Mark Reviewed
                  </button>
                )}

                {selectedReport.status !== "dismissed" && selectedReport.status !== "actioned" && (
                  <button className="button secondary compact" onClick={() => setConfirmAction({
                    type: "dismiss",
                    id: selectedReport._id,
                    message: "Are you sure you want to dismiss this report? This will resolve the report as dismissed."
                  })} disabled={actionLoading || !note.trim()}>
                    Dismiss Report
                  </button>
                )}

                {selectedReport.targetType !== "user" && selectedReport.status !== "actioned" && selectedReport.targetPreview && (
                  <button className="button primary compact dangerAction" onClick={() => setConfirmAction({
                    type: "remove",
                    id: selectedReport._id,
                    message: "Are you sure you want to remove this content? This will permanently delete the content from the platform."
                  })} disabled={actionLoading || !note.trim()}>
                    Remove Content
                  </button>
                )}

                {selectedReport.status !== "dismissed" && selectedReport.status !== "actioned" && selectedReport.targetOwner && String(selectedReport.targetOwner._id || selectedReport.targetOwner) !== String(myId) && (
                  selectedReport.targetOwner.accountStatus === "suspended" ? (
                    <button className="button primary compact" onClick={() => setConfirmAction({
                      type: "restore",
                      id: selectedReport.targetOwner._id || selectedReport.targetOwner,
                      message: `Are you sure you want to restore the account of ${selectedReport.targetOwner.name}? This will change their status to active.`
                    })} disabled={actionLoading}>
                      Restore User
                    </button>
                  ) : (
                    <button className="button primary compact dangerAction" onClick={() => setConfirmAction({
                      type: "suspend",
                      id: selectedReport.targetOwner._id || selectedReport.targetOwner,
                      message: `Are you sure you want to suspend the account of ${selectedReport.targetOwner.name || "Target Owner"}? This will block their platform access.`
                    })} disabled={actionLoading || !note.trim()}>
                      Suspend User
                    </button>
                  )
                )}

              </div>
            </div>

          </div>
        </div>
      )}

      {/* Suspended Users Directory Overlay Modal */}
      {showSuspendedModal && (
        <div className="modalOverlay" style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(15, 23, 42, 0.6)", zIndex: 1000, display: "grid", placeItems: "center", padding: "16px" }}>
          <div className="card modalContent" style={{ width: "100%", maxWidth: "700px", padding: "24px", borderRadius: "16px", maxHeight: "90vh", display: "flex", flexDirection: "column" }}>
            
            {/* Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", borderBottom: "1px solid #f1f5f9", paddingBottom: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Icon name="shield" size={20} style={{ color: "#dc2626" }} />
                <h3 style={{ margin: 0 }}>Suspended Users Directory</h3>
              </div>
              <button onClick={() => setShowSuspendedModal(false)} style={{ border: 0, background: "transparent", fontSize: "20px", color: "#94a3b8", cursor: "pointer" }}>✕</button>
            </div>

            {/* Content */}
            <div style={{ flex: 1, overflowY: "auto", minHeight: "200px" }}>
              {suspendedLoading ? (
                <div style={{ textAlign: "center", padding: "40px" }}>
                  <p className="muted">Loading directory...</p>
                  <div className="skeleton" style={{ height: "100px", borderRadius: "8px", marginTop: "16px" }} />
                </div>
              ) : suspendedError ? (
                <div className="card empty danger" style={{ margin: "20px 0" }}>
                  <h3>Error loading directory</h3>
                  <p>{suspendedError}</p>
                  <button className="button primary compact" onClick={fetchSuspendedUsers}>Retry</button>
                </div>
              ) : suspendedUsers.length === 0 ? (
                <div style={{ textAlign: "center", padding: "40px 16px" }}>
                  <p className="muted">No suspended users currently registered on the platform.</p>
                </div>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px", textAlign: "left" }}>
                    <thead>
                      <tr style={{ borderBottom: "2px solid #f1f5f9", color: "#64748b", fontWeight: "600" }}>
                        <th style={{ padding: "10px 8px" }}>Name / Email</th>
                        <th style={{ padding: "10px 8px" }}>Suspended Date</th>
                        <th style={{ padding: "10px 8px" }}>Reason</th>
                        <th style={{ padding: "10px 8px", textAlign: "right" }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {suspendedUsers.map(user => (
                        <tr key={user._id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                          <td style={{ padding: "12px 8px" }}>
                            <strong style={{ display: "block" }}>{user.name}</strong>
                            <span className="muted tiny">{user.email}</span>
                          </td>
                          <td style={{ padding: "12px 8px" }} className="muted small">
                            {new Date(user.suspendedAt).toLocaleDateString()}
                          </td>
                          <td style={{ padding: "12px 8px" }} className="muted small">
                            {user.suspensionReason || "N/A"}
                          </td>
                          <td style={{ padding: "12px 8px", textAlign: "right" }}>
                            <button 
                              className="button primary compact" 
                              onClick={() => setConfirmAction({ 
                                type: "restore_suspended_list", 
                                id: user._id, 
                                message: `Are you sure you want to restore user ${user.name}? This will restore their account status to active.` 
                              })}
                            >
                              Restore User
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Footer Pagination */}
            {!suspendedLoading && !suspendedError && suspendedTotalPages > 1 && (
              <div style={{ display: "flex", gap: "10px", justifyContent: "center", borderTop: "1px solid #f1f5f9", paddingTop: "12px", marginTop: "12px" }}>
                <button className="button secondary compact" disabled={suspendedPage === 1} onClick={() => setSuspendedPage(prev => prev - 1)}>Prev</button>
                <span className="muted small" style={{ alignSelf: "center" }}>Page {suspendedPage} of {suspendedTotalPages}</span>
                <button className="button secondary compact" disabled={suspendedPage === suspendedTotalPages} onClick={() => setSuspendedPage(prev => prev + 1)}>Next</button>
              </div>
            )}

          </div>
        </div>
      )}

      {/* Reusable Confirmation Dialog Modal */}
      {confirmAction && (
        <div className="modalOverlay" style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(15, 23, 42, 0.7)", zIndex: 1100, display: "grid", placeItems: "center" }}>
          <div className="card modalContent" style={{ width: "100%", maxWidth: "380px", padding: "20px", borderRadius: "12px", textAlign: "center" }}>
            <h3>Confirm Action</h3>
            <p className="muted small" style={{ margin: "8px 0 20px" }}>
              {confirmAction.message || "Are you sure you want to perform this moderation step? This action will be logged in the admin audit history."}
            </p>
            <div style={{ display: "flex", gap: "8px", justifyContent: "center" }}>
              <button className="button secondary compact" onClick={() => setConfirmAction(null)}>Cancel</button>
              <button className="button primary compact dangerAction" onClick={() => handleAction(confirmAction)}>Confirm</button>
            </div>
          </div>
        </div>
      )}

      <Toast message={toast?.message} kind={toast?.kind} onClose={() => setToast(null)} />
    </div>
  );
}
