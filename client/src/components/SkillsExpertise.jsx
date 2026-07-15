import { useEffect, useState } from "react";
import { api } from "../api";
import Icon from "./Icon";
import Avatar from "./Avatar";
import Toast from "./Toast";

export default function SkillsExpertise({ userId, isOwnProfile, isConnected }) {
    const [skills, setSkills] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [newSkillName, setNewSkillName] = useState("");
    const [actionLoading, setActionLoading] = useState(false);
    const [notice, setNotice] = useState(null);

    // Endorsers modal state
    const [activeModal, setActiveModal] = useState(null); // { userSkillId, skillName }
    const [endorsers, setEndorsers] = useState([]);
    const [endorsersPage, setEndorsersPage] = useState(1);
    const [endorsersPages, setEndorsersPages] = useState(1);
    const [endorsersTotal, setEndorsersTotal] = useState(0);
    const [endorsersLoading, setEndorsersLoading] = useState(false);

    useEffect(() => {
        loadSkills();
    }, [userId]);

    const loadSkills = async () => {
        setLoading(true);
        setError("");
        try {
            const data = await api(`/api/skills/profile/${userId}`);
            setSkills(data.skills || []);
        } catch (err) {
            setError(err.message || "Failed to load skills.");
        } finally {
            setLoading(false);
        }
    };

    const handleMutationError = (err, defaultMessage) => {
        try {
            const errBody = JSON.parse(err.message);
            if (errBody) {
                if (errBody.error === "CacheSyncError" && errBody.action === "DO_NOT_RETRY") {
                    setNotice({
                        message: errBody.message,
                        kind: "warning"
                    });
                    loadSkills();
                    return true;
                }
                if (errBody.error === "SKILL_MUTATION_CONFLICT") {
                    setNotice({
                        message: "Skills are currently being updated. Please refresh and try again.",
                        kind: "error"
                    });
                    loadSkills();
                    return true;
                }
                if (errBody.error === "SKILL_REORDER_CONFLICT") {
                    setNotice({
                        message: "Skills changed during reordering. Please refresh and try again.",
                        kind: "error"
                    });
                    loadSkills();
                    return true;
                }
            }
        } catch (parseErr) {
            // ignore
        }
        setNotice({ message: err.message || defaultMessage, kind: "error" });
        return false;
    };

    const handleAddSkill = async (e) => {
        e.preventDefault();
        if (!newSkillName.trim() || actionLoading) return;
        setActionLoading(true);

        try {
            await api("/api/skills/user-skills", {
                method: "POST",
                body: JSON.stringify({ name: newSkillName })
            });
            setNewSkillName("");
            setNotice({ message: "Skill added successfully.", kind: "success" });
            await loadSkills();
        } catch (err) {
            handleMutationError(err, "Failed to add skill.");
        } finally {
            setActionLoading(false);
        }
    };

    const handleDeleteSkill = async (userSkillId) => {
        if (actionLoading) return;
        setActionLoading(true);

        try {
            await api(`/api/skills/user-skills/${userSkillId}`, {
                method: "DELETE"
            });
            setNotice({ message: "Skill removed successfully.", kind: "success" });
            await loadSkills();
        } catch (err) {
            handleMutationError(err, "Failed to delete skill.");
        } finally {
            setActionLoading(false);
        }
    };

    const handleReorder = async (index, direction) => {
        if (actionLoading) return;
        const targetIndex = direction === "up" ? index - 1 : index + 1;
        if (targetIndex < 0 || targetIndex >= skills.length) return;

        setActionLoading(true);
        const cloned = [...skills];
        // Swap
        const temp = cloned[index];
        cloned[index] = cloned[targetIndex];
        cloned[targetIndex] = temp;

        try {
            await api("/api/skills/user-skills/reorder", {
                method: "POST",
                body: JSON.stringify({
                    reorderedIds: cloned.map(s => s.userSkillId)
                })
            });
            await loadSkills();
        } catch (err) {
            handleMutationError(err, "Failed to reorder skills.");
        } finally {
            setActionLoading(false);
        }
    };

    const handleEndorseToggle = async (userSkill) => {
        if (actionLoading) return;
        setActionLoading(true);
        const { userSkillId, endorsedByMe } = userSkill;

        try {
            if (endorsedByMe) {
                await api(`/api/skills/user-skills/${userSkillId}/endorsement`, {
                    method: "DELETE"
                });
            } else {
                await api(`/api/skills/user-skills/${userSkillId}/endorse`, {
                    method: "POST"
                });
            }
            await loadSkills();
        } catch (err) {
            setNotice({ message: err.message || "Failed to update endorsement.", kind: "error" });
        } finally {
            setActionLoading(false);
        }
    };

    const openEndorsers = async (userSkillId, skillName, page = 1) => {
        setEndorsersLoading(true);
        setActiveModal({ userSkillId, skillName });
        try {
            const data = await api(`/api/skills/user-skills/${userSkillId}/endorsers?page=${page}&limit=5`);
            setEndorsers(data.endorsers || []);
            setEndorsersPage(data.pagination.page);
            setEndorsersPages(data.pagination.pages);
            setEndorsersTotal(data.pagination.total);
        } catch (err) {
            setNotice({ message: "Failed to load endorsers list.", kind: "error" });
        } finally {
            setEndorsersLoading(false);
        }
    };

    const closeEndorsers = () => {
        setActiveModal(null);
        setEndorsers([]);
    };

    if (loading) {
        return (
            <section className="card publicSection">
                <span className="eyebrow">EXPERTISE</span>
                <h2>Skills & Expertise</h2>
                <p className="muted small">Loading expertise logs...</p>
            </section>
        );
    }

    return (
        <>
            <section className="card publicSection">
                <span className="eyebrow">EXPERTISE</span>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
                    <h2 style={{ margin: 0 }}>Skills & Expertise</h2>
                </div>

                {error && <p className="danger small">{error}</p>}

                {isOwnProfile && (
                    <form onSubmit={handleAddSkill} style={{ display: "flex", gap: "10px", marginBottom: "20px" }}>
                        <input
                            type="text"
                            placeholder="Add a professional skill (e.g. React, Node.js, C++)"
                            value={newSkillName}
                            onChange={e => setNewSkillName(e.target.value)}
                            maxLength={50}
                            style={{ flex: 1, padding: "8px 12px", border: "1px solid #e2e8f0", borderRadius: "6px", fontSize: "14px" }}
                        />
                        <button type="submit" className="button primary compact" disabled={actionLoading || !newSkillName.trim()}>
                            Add Skill
                        </button>
                    </form>
                )}

                {!skills.length ? (
                    <p className="muted small" style={{ margin: 0 }}>No skills highlighted yet.</p>
                ) : (
                    <div style={{ display: "grid", gap: "12px" }}>
                        {skills.map((s, index) => (
                            <div
                                key={s.userSkillId}
                                style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    padding: "12px 16px",
                                    border: "1px solid #f1f3f9",
                                    borderRadius: "8px",
                                    background: "#fbfdff"
                                }}
                            >
                                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                                    <span style={{ fontWeight: "600", fontSize: "14px" }}>{s.name}</span>
                                    {s.endorsementCount > 0 && (
                                        <button
                                            type="button"
                                            className="textLink small"
                                            onClick={() => openEndorsers(s.userSkillId, s.name)}
                                            style={{
                                                background: "none",
                                                border: "none",
                                                padding: 0,
                                                cursor: "pointer",
                                                display: "inline-flex",
                                                alignItems: "center",
                                                gap: "4px"
                                            }}
                                        >
                                            <span
                                                style={{
                                                    fontSize: "11px",
                                                    fontWeight: "700",
                                                    padding: "2px 8px",
                                                    background: "#eef2ff",
                                                    color: "#3b82f6",
                                                    borderRadius: "12px"
                                                }}
                                            >
                                                {s.endorsementCount} {s.endorsementCount === 1 ? "endorsement" : "endorsements"}
                                            </span>
                                        </button>
                                    )}
                                </div>

                                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                                    {isOwnProfile ? (
                                        <>
                                            <button
                                                type="button"
                                                className="iconButton small"
                                                disabled={index === 0 || actionLoading}
                                                onClick={() => handleReorder(index, "up")}
                                                aria-label="Move Up"
                                                style={{ border: "1px solid #edf0f5", padding: "4px 8px" }}
                                            >
                                                ↑
                                            </button>
                                            <button
                                                type="button"
                                                className="iconButton small"
                                                disabled={index === skills.length - 1 || actionLoading}
                                                onClick={() => handleReorder(index, "down")}
                                                aria-label="Move Down"
                                                style={{ border: "1px solid #edf0f5", padding: "4px 8px" }}
                                            >
                                                ↓
                                            </button>
                                            <button
                                                type="button"
                                                className="removeButton small"
                                                onClick={() => handleDeleteSkill(s.userSkillId)}
                                                disabled={actionLoading}
                                                style={{ fontSize: "12px", padding: "4px 8px" }}
                                            >
                                                Remove
                                            </button>
                                        </>
                                    ) : (
                                        isConnected && (
                                            <button
                                                type="button"
                                                className={`button compact ${s.endorsedByMe ? "secondary" : "primary"}`}
                                                onClick={() => handleEndorseToggle(s)}
                                                disabled={actionLoading}
                                                style={{ fontSize: "12px", padding: "4px 12px", display: "inline-flex", alignItems: "center", gap: "4px" }}
                                            >
                                                <Icon name={s.endorsedByMe ? "check" : "sparkles"} size={13} />
                                                {s.endorsedByMe ? "Endorsed" : "Endorse"}
                                            </button>
                                        )
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            {/* Endorsers paginated directory modal */}
            {activeModal && (
                <div className="modalOverlay" style={{ zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <div className="modalCard" style={{ width: "100%", maxWidth: "420px", padding: "24px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
                            <h3 style={{ margin: 0 }}>Endorsers for {activeModal.skillName}</h3>
                            <button type="button" className="closeBtn" onClick={closeEndorsers} style={{ background: "none", border: "none", cursor: "pointer", fontSize: "18px" }}>×</button>
                        </div>

                        {endorsersLoading ? (
                            <p className="muted small">Loading endorsers...</p>
                        ) : !endorsers.length ? (
                            <p className="muted small">No endorsers yet.</p>
                        ) : (
                            <div style={{ display: "grid", gap: "12px" }}>
                                {endorsers.map(end => (
                                    <div key={end._id} style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                                        <Avatar name={end.name} src={end.avatar} size="md" />
                                        <div>
                                            <h4 style={{ margin: 0, fontSize: "14px" }}>
                                                <a href={`/profile/${end._id}`} className="textLink" onClick={closeEndorsers}>
                                                    {end.name}
                                                </a>
                                            </h4>
                                            <p className="muted small" style={{ margin: 0, fontSize: "12px" }}>{end.headline || "Professional Member"}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {endorsersPages > 1 && (
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "20px", fontSize: "12px" }}>
                                <button
                                    type="button"
                                    className="button secondary compact"
                                    disabled={endorsersPage === 1 || endorsersLoading}
                                    onClick={() => openEndorsers(activeModal.userSkillId, activeModal.skillName, endorsersPage - 1)}
                                >
                                    Previous
                                </button>
                                <span>Page {endorsersPage} of {endorsersPages}</span>
                                <button
                                    type="button"
                                    className="button secondary compact"
                                    disabled={endorsersPage === endorsersPages || endorsersLoading}
                                    onClick={() => openEndorsers(activeModal.userSkillId, activeModal.skillName, endorsersPage + 1)}
                                >
                                    Next
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            <Toast message={notice?.message} kind={notice?.kind} onClose={() => setNotice(null)} />
        </>
    );
}
