import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import Icon from "../components/Icon";
import Toast from "../components/Toast";
import Avatar from "../components/Avatar";

export default function Projects() {
  const loggedUser = JSON.parse(localStorage.getItem("user") || "{}");
  const myId = loggedUser.id || loggedUser._id;

  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const [savedProjects, setSavedProjects] = useState({});
  
  // Inline delete confirmation state
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  // Form state
  const [isEditing, setIsEditing] = useState(false); // false for create mode, true for edit mode
  const [editProjectId, setEditProjectId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [technologies, setTechnologies] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [liveUrl, setLiveUrl] = useState("");
  const [image, setImage] = useState("");

  const loadProjects = async () => {
    setLoading(true);
    try {
      const data = await api(`/api/projects/user/${myId}`);
      setProjects(data);
      
      const savedData = await api("/api/saved");
      const map = {};
      (savedData.projects || []).forEach(x => { map[x._id] = true; });
      setSavedProjects(map);
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (myId) {
      loadProjects();
    }
  }, [myId]);

  const selectImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/") || file.size > 2 * 1024 * 1024) {
      setNotice({ message: "Choose an image smaller than 2 MB (JPEG, PNG, GIF, WEBP).", kind: "error" });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => setImage(reader.result);
    reader.readAsDataURL(file);
  };

  const handleOpenCreate = () => {
    setIsEditing(false);
    setEditProjectId(null);
    setTitle("");
    setDescription("");
    setTechnologies("");
    setGithubUrl("");
    setLiveUrl("");
    setImage("");
    setShowForm(true);
  };

  const handleOpenEdit = (p) => {
    setIsEditing(true);
    setEditProjectId(p._id);
    setTitle(p.title || "");
    setDescription(p.description || "");
    setTechnologies(p.technologies?.join(", ") || "");
    setGithubUrl(p.githubUrl || "");
    setLiveUrl(p.liveUrl || "");
    setImage(p.image || "");
    setShowForm(true);
  };

  const handleCloseForm = () => {
    setShowForm(false);
    setIsEditing(false);
    setEditProjectId(null);
  };

  const validateInputs = () => {
    if (!title.trim()) {
      setNotice({ message: "Title is required", kind: "error" });
      return false;
    }
    if (title.trim().length > 120) {
      setNotice({ message: "Title cannot exceed 120 characters", kind: "error" });
      return false;
    }
    if (!description.trim()) {
      setNotice({ message: "Description is required", kind: "error" });
      return false;
    }
    if (description.trim().length > 3000) {
      setNotice({ message: "Description cannot exceed 3000 characters", kind: "error" });
      return false;
    }

    const checkUrl = (url, fieldName) => {
      if (!url || !url.trim()) return true;
      try {
        const parsed = new URL(url.trim());
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
        return true;
      } catch (_) {
        return false;
      }
    };

    if (githubUrl && !checkUrl(githubUrl)) {
      setNotice({ message: "GitHub URL must be a valid http:// or https:// URL", kind: "error" });
      return false;
    }

    if (liveUrl && !checkUrl(liveUrl)) {
      setNotice({ message: "Live Demo URL must be a valid http:// or https:// URL", kind: "error" });
      return false;
    }

    return true;
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!validateInputs()) return;

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        technologies: technologies.split(",").map(t => t.trim()).filter(Boolean),
        githubUrl: githubUrl.trim(),
        liveUrl: liveUrl.trim(),
        image
      };

      if (isEditing) {
        await api(`/api/projects/${editProjectId}`, {
          method: "PUT",
          body: JSON.stringify(payload)
        });
        setNotice({ message: "Project updated successfully.", kind: "success" });
      } else {
        await api("/api/projects", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        setNotice({ message: "Project created successfully.", kind: "success" });
      }

      handleCloseForm();
      await loadProjects();
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api(`/api/projects/${id}`, { method: "DELETE" });
      setNotice({ message: "Project deleted successfully.", kind: "success" });
      setDeleteConfirmId(null);
      await loadProjects();
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    }
  };

  const toggleSaveProject = async (projId) => {
    const isSaved = savedProjects[projId];
    try {
      if (isSaved) {
        await api(`/api/saved/project/${projId}`, { method: "DELETE" });
        setSavedProjects(prev => ({ ...prev, [projId]: false }));
        setNotice({ message: "Project removed from saved items.", kind: "success" });
      } else {
        await api("/api/saved", {
          method: "POST",
          body: JSON.stringify({ itemType: "project", itemId: projId })
        });
        setSavedProjects(prev => ({ ...prev, [projId]: true }));
        setNotice({ message: "Project saved for later.", kind: "success" });
      }
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    }
  };

  return (
    <>
      <div className="projectsPage" style={{ maxWidth: "800px", margin: "0 auto", padding: "20px" }}>
        
        {/* Header Block */}
        <div className="projectsHeader" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "24px" }}>
          <div>
            <span className="eyebrow">PORTFOLIO WORKSPACE</span>
            <h1 style={{ margin: 0 }}>My Showcase Projects</h1>
          </div>
          {!showForm && (
            <button className="primary" onClick={handleOpenCreate}>
              <Icon name="code" size={17} /> Add Project
            </button>
          )}
        </div>

        {/* Create/Edit Form Card */}
        {showForm && (
          <form className="card professionalForm" onSubmit={handleSave} style={{ marginBottom: "24px", animation: "slideDown 0.2s ease-out" }}>
            <h2>{isEditing ? "Edit Project Details" : "Feature a New Project"}</h2>

            <label>
              Project Title *
              <input 
                type="text" 
                maxLength="120"
                placeholder="e.g. Real-Time Analytics Dashboard" 
                value={title} 
                onChange={e => setTitle(e.target.value)} 
                required 
              />
            </label>

            <label>
              Detailed Description *
              <textarea 
                maxLength="3000"
                rows="6"
                placeholder="Describe your project, your individual contributions, and development highlights..." 
                value={description} 
                onChange={e => setDescription(e.target.value)} 
                required 
              />
            </label>

            <label>
              Technologies & Languages (comma-separated)
              <input 
                type="text" 
                placeholder="e.g. React, Node.js, Socket.IO, MongoDB" 
                value={technologies} 
                onChange={e => setTechnologies(e.target.value)} 
              />
            </label>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
              <label>
                GitHub Repository URL
                <input 
                  type="text" 
                  placeholder="https://github.com/username/project" 
                  value={githubUrl} 
                  onChange={e => setGithubUrl(e.target.value)} 
                />
              </label>
              <label>
                Live Deployment URL
                <input 
                  type="text" 
                  placeholder="https://project-demo.com" 
                  value={liveUrl} 
                  onChange={e => setLiveUrl(e.target.value)} 
                />
              </label>
            </div>

            {/* Optional Image Input and Preview */}
            <div style={{ marginTop: "16px", marginBottom: "20px" }}>
              <span style={{ display: "block", fontSize: "14px", fontWeight: "600", color: "#374151", marginBottom: "6px" }}>Project Showcase Image</span>
              
              {image ? (
                <div className="imagePreviewContainer" style={{ position: "relative", width: "100%", height: "200px", borderRadius: "8px", overflow: "hidden", border: "1px solid #edf0f5" }}>
                  <img src={image} alt="Preview" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  <button 
                    type="button" 
                    className="removeImageBtn"
                    style={{ position: "absolute", top: "10px", right: "10px", padding: "6px 12px", background: "rgba(220, 38, 38, 0.9)", color: "white", border: "none", borderRadius: "4px", cursor: "pointer", fontSize: "12px", fontWeight: "600" }}
                    onClick={() => setImage("")}
                  >
                    Remove Image
                  </button>
                </div>
              ) : (
                <div className="imageDropzone" style={{ border: "2px dashed #d1d5db", borderRadius: "8px", padding: "20px", textAlign: "center", cursor: "pointer", background: "#fcfdff" }}>
                  <input 
                    type="file" 
                    accept="image/*" 
                    onChange={selectImage} 
                    style={{ display: "none" }} 
                    id="project-image-input" 
                  />
                  <label htmlFor="project-image-input" style={{ cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", color: "#6b7280" }}>
                    <Icon name="image" size={32} />
                    <span style={{ fontSize: "13px" }}>Click to upload showcase image (Max 2MB)</span>
                  </label>
                </div>
              )}
            </div>

            <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end", borderTop: "1px solid #edf0f5", paddingTop: "16px" }}>
              <button type="button" className="secondary" onClick={handleCloseForm}>Cancel</button>
              <button type="submit" className="primary" disabled={saving}>
                {saving ? "Saving..." : <><Icon name="sparkles" size={17} /> Save Project</>}
              </button>
            </div>
          </form>
        )}

        {/* Projects Listing */}
        {loading ? (
          <div className="card empty"><p>Loading your projects...</p></div>
        ) : (projects.length === 0 && !showForm) ? (
          <div className="card empty" style={{ padding: "40px 20px" }}>
            <div className="emptyIcon"><Icon name="code" size={32} /></div>
            <h3>No projects posted yet</h3>
            <p>Start highlighting your projects and skills to stand out to your professional circle.</p>
            <button className="primary" onClick={handleOpenCreate} style={{ marginTop: "16px" }}>
              Add Your First Project
            </button>
          </div>
        ) : (
          <div className="projectsListContainer" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {projects.map(p => (
              <article className="card projectItemCard" key={p._id} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                
                <div className="projectMainRow" style={{ display: "flex", gap: "20px" }}>
                  {p.image && (
                    <div style={{ width: "160px", height: "110px", flexShrink: 0, borderRadius: "6px", overflow: "hidden", border: "1px solid #edf0f5" }}>
                      <img src={p.image} alt={p.title} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    </div>
                  )}
                  <div style={{ flex: 1 }}>
                    <h3 style={{ margin: "0 0 6px 0", fontSize: "18px" }}>
                      <Link to={`/projects/${p._id}`} className="textLink">{p.title}</Link>
                    </h3>
                    <p className="muted small" style={{ margin: "0 0 10px 0" }}>
                      {p.description.length > 200 ? p.description.substring(0, 200) + "..." : p.description}
                    </p>
                    <div className="skills" style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                      {p.technologies?.map(t => (
                        <span className="tag" key={t} style={{ fontSize: "11px", padding: "2px 8px", background: "#f3f4f6", borderRadius: "4px" }}>{t}</span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="projectDivider" style={{ borderTop: "1px solid #edf0f5", margin: "4px 0" }} />

                <div className="projectControlsRow" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  
                  {/* Stats and Links */}
                  <div style={{ display: "flex", gap: "16px", fontSize: "13px", color: "#6b7280" }}>
                    <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                      <Icon name="heart" size={15} /> {p.likes?.length || 0}
                    </span>
                    <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                      <Icon name="comment" size={15} /> {p.comments?.length || 0}
                    </span>
                    <button 
                      type="button"
                      onClick={() => toggleSaveProject(p._id)} 
                      style={{ background: "none", border: "none", padding: 0, cursor: "pointer", display: "flex", alignItems: "center", gap: "4px", fontSize: "13px", color: savedProjects[p._id] ? "#2454d8" : "#6b7280" }}
                      title={savedProjects[p._id] ? "Saved" : "Save"}
                    >
                      <Icon name="bookmark" size={15} fill={savedProjects[p._id] ? "currentColor" : "none"} />
                      <span>{savedProjects[p._id] ? "Saved" : "Save"}</span>
                    </button>
                    {p.githubUrl && (
                      <a href={p.githubUrl} target="_blank" rel="noreferrer" className="textLink small" style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                        <Icon name="link" size={13} /> GitHub
                      </a>
                    )}
                    {p.liveUrl && (
                      <a href={p.liveUrl} target="_blank" rel="noreferrer" className="textLink small" style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                        <Icon name="link" size={13} /> Live Demo
                      </a>
                    )}
                  </div>

                  {/* Edit / Delete action control */}
                  <div style={{ display: "flex", gap: "10px", alignItems: "center" }}>
                    {deleteConfirmId === p._id ? (
                      <div className="inlineDeleteConfirm" style={{ display: "flex", alignItems: "center", gap: "8px", background: "#fef2f2", padding: "6px 12px", borderRadius: "6px", border: "1px solid #fee2e2" }}>
                        <span style={{ fontSize: "12px", color: "#991b1b", fontWeight: "500" }}>Confirm Delete?</span>
                        <button 
                          className="dangerAction smallBtn" 
                          style={{ padding: "4px 8px", background: "#dc2626", color: "white", border: "none", borderRadius: "4px", fontSize: "11px", cursor: "pointer" }}
                          onClick={() => handleDelete(p._id)}
                        >
                          Yes
                        </button>
                        <button 
                          className="secondary smallBtn" 
                          style={{ padding: "4px 8px", fontSize: "11px" }}
                          onClick={() => setDeleteConfirmId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <button className="secondary smallBtn" onClick={() => handleOpenEdit(p)}>
                          Edit
                        </button>
                        <button className="dangerAction smallBtn" onClick={() => setDeleteConfirmId(p._id)}>
                          Delete
                        </button>
                      </>
                    )}
                  </div>

                </div>

              </article>
            ))}
          </div>
        )}

      </div>
      <Toast message={notice?.message} kind={notice?.kind} onClose={() => setNotice(null)} />
    </>
  );
};
