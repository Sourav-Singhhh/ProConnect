import { useState, useEffect } from "react";
import { api } from "../api";
import Icon from "./Icon";

export default function ReportModal({ targetType, targetId, onClose, onSuccess }) {
  const [reason, setReason] = useState("spam");
  const [details, setDetails] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const previousActiveElement = document.activeElement;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (previousActiveElement && typeof previousActiveElement.focus === "function") {
        previousActiveElement.focus();
      }
    };
  }, [onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await api("/api/reports", {
        method: "POST",
        body: JSON.stringify({
          targetType,
          targetId,
          reason,
          details
        })
      });
      onSuccess(res.message || "Report submitted successfully.");
      onClose();
    } catch (err) {
      setError(err.message || "Failed to submit report.");
    } finally {
      setLoading(false);
    }
  };

  const REASONS = [
    { value: "spam", label: "Spam / Commercial Content" },
    { value: "harassment", label: "Harassment or Bullying" },
    { value: "misinformation", label: "Misinformation / Fake News" },
    { value: "fraud", label: "Fraud or Impersonation" },
    { value: "inappropriate", label: "Inappropriate or Offensive Material" },
    { value: "other", label: "Other" }
  ];

  return (
    <div
      className="modalOverlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(15, 23, 42, 0.6)", zIndex: 1000, display: "grid", placeItems: "center", padding: "16px" }}
    >
      <div className="card modalContent" style={{ width: "100%", maxWidth: "480px", padding: "24px", borderRadius: "16px", animation: "slideUp 0.2s ease-out" }}>
        
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Icon name="flag" size={18} style={{ color: "#dc2626" }} />
            <h3 id="modal-title" style={{ margin: 0, fontSize: "18px" }}>Submit Report</h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            style={{ border: 0, background: "transparent", fontSize: "20px", color: "#94a3b8", cursor: "pointer" }}
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="error" style={{ marginBottom: "16px", padding: "12px", background: "#fef2f2", color: "#991b1b", borderRadius: "8px", fontSize: "13px" }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "grid", gap: "16px" }}>
          
          <label style={{ display: "flex", flexDirection: "column", gap: "6px", fontWeight: "600", fontSize: "13px" }}>
            Reason for reporting
            <select 
              value={reason} 
              onChange={(e) => setReason(e.target.value)}
              autoFocus
              style={{ width: "100%", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", outline: "none", fontSize: "14px" }}
            >
              {REASONS.map(r => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: "6px", fontWeight: "600", fontSize: "13px" }}>
            Provide details (optional)
            <textarea 
              placeholder="Please explain why you are flagging this content..."
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength="1000"
              style={{ width: "100%", minHeight: "100px", padding: "10px", borderRadius: "8px", border: "1px solid #cbd5e1", outline: "none", fontSize: "14px", resize: "vertical" }}
            />
            <span style={{ fontSize: "11px", color: "#64748b", textAlign: "right" }}>
              {details.length} / 1000 characters
            </span>
          </label>

          {/* Action Buttons */}
          <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "8px" }}>
            <button type="button" className="button secondary" onClick={onClose} disabled={loading}>
              Cancel
            </button>
            <button type="submit" className="button primary dangerAction" disabled={loading} style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "#dc2626", borderColor: "#dc2626" }}>
              {loading ? "Submitting..." : <><Icon name="flag" size={14} /> Submit Report</>}
            </button>
          </div>

        </form>

      </div>
    </div>
  );
}
