import { useState, useEffect } from "react";
import { useParams, useNavigate, Link, useLocation } from "react-router-dom";
import { api } from "../api";
import Icon from "../components/Icon";
import Toast from "../components/Toast";
import ReportModal from "../components/ReportModal";
import Avatar from "../components/Avatar";

export default function ProjectDetails() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const source = searchParams.get("source") || "";

  const loggedUser = JSON.parse(localStorage.getItem("user") || "{}");
  const myId = loggedUser.id || loggedUser._id;

  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [commentText, setCommentText] = useState("");
  const [submittingComment, setSubmittingComment] = useState(false);
  const [togglingLike, setTogglingLike] = useState(false);
  const [notice, setNotice] = useState(null);
  const [isSaved, setIsSaved] = useState(false);

  // Inline delete confirmation state
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleteCommentId, setDeleteCommentId] = useState(null);
  const [reporting, setReporting] = useState(false);

  const fetchProject = async () => {
    try {
      const data = await api(`/api/projects/${projectId}?source=${source}`);
      setProject(data);
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    } finally {
      setLoading(false);
    }
  };

  const checkSavedStatus = async () => {
    try {
      const data = await api(`/api/saved/check/project/${projectId}`);
      setIsSaved(data.saved);
    } catch (err) {
      console.error("Failed to check project saved state", err);
    }
  };

  useEffect(() => {
    if (projectId) {
      fetchProject();
      checkSavedStatus();
    }
  }, [projectId]);

  const handleLike = async () => {
    if (togglingLike || !project) return;
    setTogglingLike(true);
    try {
      const data = await api(`/api/projects/${projectId}/like`, { method: "PUT" });
      setProject(prev => ({
        ...prev,
        likes: data.likes
      }));
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    } finally {
      setTogglingLike(false);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim() || submittingComment || !project) return;

    if (commentText.trim().length > 1000) {
      setNotice({ message: "Comment cannot exceed 1000 characters", kind: "error" });
      return;
    }

    setSubmittingComment(true);
    try {
      const res = await api(`/api/projects/${projectId}/comments`, {
        method: "POST",
        body: JSON.stringify({ text: commentText.trim() })
      });
      setCommentText("");
      setProject(prev => ({
        ...prev,
        comments: [...prev.comments, res.comment]
      }));
      setNotice({ message: "Comment posted.", kind: "success" });
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentId) => {
    try {
      await api(`/api/projects/${projectId}/comments/${commentId}`, { method: "DELETE" });
      setProject(prev => ({
        ...prev,
        comments: prev.comments.filter(c => c._id !== commentId)
      }));
      setNotice({ message: "Comment deleted.", kind: "success" });
      setDeleteCommentId(null);
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    }
  };

  const handleToggleSave = async () => {
    try {
      if (isSaved) {
        await api(`/api/saved/project/${projectId}`, { method: "DELETE" });
        setIsSaved(false);
        setNotice({ message: "Project removed from saved items.", kind: "success" });
      } else {
        await api("/api/saved", {
          method: "POST",
          body: JSON.stringify({ itemType: "project", itemId: projectId })
        });
        setIsSaved(true);
        setNotice({ message: "Project saved for later.", kind: "success" });
      }
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    }
  };

  const handleDeleteProject = async () => {
    try {
      await api(`/api/projects/${projectId}`, { method: "DELETE" });
      setNotice({ message: "Project deleted successfully.", kind: "success" });
      setTimeout(() => navigate("/projects"), 1000);
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    }
  };

  if (loading) {
    return <div className="card empty"><p>Loading project details...</p></div>;
  }

  if (!project) {
    return (
      <div className="card empty">
        <h3>Project not found</h3>
        <p>This project may have been removed or is temporarily unavailable.</p>
        <Link to="/projects" className="button primary" style={{ marginTop: "16px" }}>Back to Projects</Link>
      </div>
    );
  }

  const isOwner = String(project.owner?._id || project.owner) === String(myId);
  const userHasLiked = project.likes?.some(id => String(id) === String(myId));

  return (
    <>
      <div className="projectDetailsPage" style={{ maxWidth: "800px", margin: "0 auto", padding: "20px" }}>

        {/* Project Card Main Container */}
        <article className="card projectDetailsCard" style={{ display: "flex", flexDirection: "column", gap: "20px", position: "relative" }}>

          {/* Owner Info & Header */}
          <div className="projectDetailsHeader" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
              <Avatar name={project.owner?.name} src={project.owner?.avatar} size="md" />
              <div>
                <strong style={{ display: "block", fontSize: "15px" }}>
                  <Link to={`/profile/${project.owner?._id}`} className="textLink">{project.owner?.name}</Link>
                </strong>
                <span className="muted small">{project.owner?.headline || "ProConnect member"}</span>
              </div>
            </div>

            {/* Edit / Delete Controls for owner, or Report for non-owner */}
            {isOwner ? (
              <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                {deleteConfirm ? (
                  <div className="inlineDeleteConfirm" style={{ display: "flex", alignItems: "center", gap: "8px", background: "#fef2f2", padding: "6px 12px", borderRadius: "6px", border: "1px solid #fee2e2" }}>
                    <span style={{ fontSize: "12px", color: "#991b1b", fontWeight: "500" }}>Delete project?</span>
                    <button
                      className="dangerAction smallBtn"
                      style={{ padding: "4px 8px", background: "#dc2626", color: "white", border: "none", borderRadius: "4px", fontSize: "11px", cursor: "pointer" }}
                      onClick={handleDeleteProject}
                    >
                      Yes
                    </button>
                    <button
                      className="secondary smallBtn"
                      style={{ padding: "4px 8px", fontSize: "11px" }}
                      onClick={() => setDeleteConfirm(false)}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <>
                    <Link to="/projects" className="button secondary smallBtn">Edit</Link>
                    <button className="dangerAction smallBtn" onClick={() => setDeleteConfirm(true)}>Delete</button>
                  </>
                )}
              </div>
            ) : (
              <button
                className="button secondary compact"
                onClick={() => setReporting(true)}
                style={{ color: "#dc2626", border: "1px solid #fee2e2", padding: "6px 12px", fontSize: "13px", height: "34px", display: "inline-flex", alignItems: "center" }}
              >
                <Icon name="flag" size={14} style={{ marginRight: "4px" }} /> Report
              </button>
            )}
          </div>

          {/* Project Image */}
          {project.image && (
            <div className="projectDetailsImage" style={{ width: "100%", maxHeight: "360px", overflow: "hidden", borderRadius: "8px", border: "1px solid #edf0f5" }}>
              <img src={project.image} alt={project.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            </div>
          )}

          {/* Content Block */}
          <div className="projectDetailsContent">
            <h1 style={{ margin: "0 0 12px 0", fontSize: "24px" }}>{project.title}</h1>

            {/* Tag List */}
            <div className="skills" style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "16px" }}>
              {project.technologies?.map(t => (
                <span className="tag" key={t} style={{ fontSize: "12px", padding: "3px 10px", background: "#f3f4f6", borderRadius: "6px", fontWeight: "500" }}>{t}</span>
              ))}
            </div>

            <p style={{ whiteSpace: "pre-wrap", fontSize: "15px", lineHeight: "1.6", color: "#374151" }}>
              {project.description}
            </p>
          </div>

          {/* Action Row & Links */}
          <div className="projectDetailsActionsRow" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #edf0f5", borderBottom: "1px solid #edf0f5", padding: "12px 0", margin: "10px 0" }}>
            <div style={{ display: "flex", gap: "16px" }}>
              <button
                type="button"
                className={`likeBtn ${userHasLiked ? "liked" : ""}`}
                onClick={handleLike}
                style={{ background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", fontSize: "14px", color: userHasLiked ? "#dc2626" : "#4b5563", fontWeight: "600" }}
              >
                <Icon name="heart" size={20} stroke={2.1} />
                <span>{userHasLiked ? "Liked" : "Like"} ({project.likes?.length || 0})</span>
              </button>
              <span style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "14px", color: "#4b5563" }}>
                <Icon name="comment" size={20} />
                <span>Comments ({project.comments?.length || 0})</span>
              </span>
              <button
                type="button"
                onClick={handleToggleSave}
                style={{ background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px", fontSize: "14px", color: isSaved ? "#2454d8" : "#4b5563", fontWeight: "600" }}
              >
                <Icon name="bookmark" size={20} fill={isSaved ? "currentColor" : "none"} stroke={2.1} />
                <span>{isSaved ? "Saved" : "Save"}</span>
              </button>
            </div>

            <div style={{ display: "flex", gap: "12px" }}>
              {project.githubUrl && (
                <a href={project.githubUrl} target="_blank" rel="noreferrer" className="button secondary smallBtn" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <Icon name="link" size={15} /> GitHub
                </a>
              )}
              {project.liveUrl && (
                <a href={project.liveUrl} target="_blank" rel="noreferrer" className="button primary smallBtn" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <Icon name="link" size={15} /> Live Demo
                </a>
              )}
            </div>
          </div>

          {/* Comments Section */}
          <div className="commentsSection" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <h3>Comments</h3>

            <div className="commentsList" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {project.comments?.length === 0 ? (
                <p className="muted small">No comments yet. Start the conversation!</p>
              ) : (
                project.comments.map(c => {
                  const commentAuthorId = String(c.user?._id || c.user);
                  const isCommentAuthor = commentAuthorId === String(myId);
                  const isProjectOwner = String(project.owner?._id || project.owner) === String(myId);
                  const canDeleteComment = isCommentAuthor || isProjectOwner;

                  return (
                    <div className="commentItem" key={c._id} style={{ display: "flex", gap: "12px", background: "#f9fafb", padding: "12px", borderRadius: "8px", border: "1px solid #f3f4f6" }}>
                      <Avatar name={c.user?.name} src={c.user?.avatar} size="xs" />
                      <div style={{ flex: 1 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <strong>{c.user?.name || "User"}</strong>

                          {/* Delete Comment button */}
                          {canDeleteComment && (
                            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                              {deleteCommentId === c._id ? (
                                <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                                  <button
                                    className="dangerAction"
                                    style={{ border: "none", background: "none", fontSize: "11px", cursor: "pointer", color: "#dc2626", fontWeight: "600" }}
                                    onClick={() => handleDeleteComment(c._id)}
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    style={{ border: "none", background: "none", fontSize: "11px", cursor: "pointer", color: "#6b7280" }}
                                    onClick={() => setDeleteCommentId(null)}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  style={{ border: "none", background: "none", cursor: "pointer", color: "#9ca3af" }}
                                  onClick={() => setDeleteCommentId(c._id)}
                                  title="Delete Comment"
                                  aria-label="Delete Comment"
                                >
                                  ×
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                        <p style={{ margin: "4px 0 0 0", fontSize: "14px", color: "#374151" }}>{c.text}</p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Comment Composer */}
            <form className="commentForm" onSubmit={handleAddComment} style={{ display: "flex", gap: "12px", marginTop: "10px", alignItems: "center" }}>
              <input
                type="text"
                placeholder="Add a comment to this showcase..."
                value={commentText}
                onChange={e => setCommentText(e.target.value)}
                required
                style={{ flex: 1, padding: "10px 14px", borderRadius: "6px", border: "1px solid #d1d5db" }}
              />
              <button className="primary" disabled={submittingComment || !commentText.trim()} style={{ padding: "10px 16px" }}>
                {submittingComment ? "Posting..." : <><Icon name="send" size={16} /> Comment</>}
              </button>
            </form>
          </div>

        </article>
      </div>
      {reporting && (
        <ReportModal
          targetType="project"
          targetId={projectId}
          onClose={() => setReporting(false)}
          onSuccess={(msg) => setNotice({ message: msg, kind: "success" })}
        />
      )}
      <Toast message={notice?.message} kind={notice?.kind} onClose={() => setNotice(null)} />
    </>
  );
};
