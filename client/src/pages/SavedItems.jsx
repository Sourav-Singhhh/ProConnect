import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import Avatar from "../components/Avatar";
import Icon from "../components/Icon";
import Toast from "../components/Toast";

export default function SavedItems() {
  const [savedData, setSavedData] = useState({ posts: [], projects: [], jobs: [] });
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);
  const [activeTab, setActiveTab] = useState("posts");

  const loadSavedItems = async () => {
    setLoading(true);
    try {
      const data = await api("/api/saved");
      setSavedData({
        posts: data.posts || [],
        projects: data.projects || [],
        jobs: data.jobs || []
      });
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSavedItems();
  }, []);

  const handleRemove = async (itemType, itemId) => {
    const tabKey = itemType === "job" ? "jobs" : itemType + "s";
    const originalList = savedData[tabKey];

    // Optimistic UI state change
    setSavedData(prev => ({
      ...prev,
      [tabKey]: prev[tabKey].filter(item => item._id !== itemId)
    }));

    try {
      await api(`/api/saved/${itemType}/${itemId}`, { method: "DELETE" });
      setNotice({ message: "Removed from saved content.", kind: "success" });
    } catch (err) {
      // Rollback on failure
      setSavedData(prev => ({
        ...prev,
        [tabKey]: originalList
      }));
      setNotice({ message: err.message, kind: "error" });
    }
  };

  const tabs = [
    ["posts", "Saved Posts", savedData.posts.length],
    ["projects", "Saved Projects", savedData.projects.length],
    ["jobs", "Saved Jobs", savedData.jobs.length]
  ];

  return (
    <>
      <div className="savedItemsPage" style={{ maxWidth: "800px", margin: "0 auto", padding: "20px" }}>
        
        {/* Header Block */}
        <div className="savedHeader" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "24px" }}>
          <div>
            <span className="eyebrow">YOUR COLLECTION</span>
            <h1 style={{ margin: 0 }}>Saved Content</h1>
          </div>
        </div>

        {/* Tab Headers */}
        <div className="networkTabs" style={{ marginBottom: "24px" }}>
          {tabs.map(([key, label, count]) => (
            <button
              key={key}
              className={activeTab === key ? "active" : ""}
              onClick={() => setActiveTab(key)}
            >
              {label} <span style={{ marginLeft: "4px", fontSize: "12px", background: activeTab === key ? "#fff" : "#f1f3f9", color: activeTab === key ? "#2454d8" : "#4b5563", padding: "2px 6px", borderRadius: "8px" }}>{count}</span>
            </button>
          ))}
        </div>

        {/* Loading and Results Grid */}
        {loading ? (
          <div className="card empty"><h3>Loading saved items...</h3></div>
        ) : (
          <div className="savedResultsContainer">
            
            {/* SAVED POSTS TAB */}
            {activeTab === "posts" && (
              <div className="stack" style={{ gap: "16px" }}>
                {savedData.posts.length === 0 ? (
                  <div className="card empty" style={{ padding: "40px" }}>
                    <div className="emptyIcon"><Icon name="bookmark" size={32} /></div>
                    <h3>No saved posts</h3>
                    <p>Articles and posts you bookmark will be displayed here for later reading.</p>
                  </div>
                ) : (
                  savedData.posts.map(post => (
                    <article className="card post" key={post._id} style={{ position: "relative" }}>
                      <button 
                        className="bookmarkActionBtn active"
                        onClick={() => handleRemove("post", post._id)}
                        style={{ position: "absolute", top: "16px", right: "16px", background: "none", border: "none", cursor: "pointer", color: "#2454d8" }}
                        title="Remove Bookmark"
                      >
                        <Icon name="bookmark" size={19} fill="currentColor" />
                      </button>

                      <div style={{ display: "flex", gap: "10px", alignItems: "center", marginBottom: "12px" }}>
                        <Avatar name={post.author?.name} src={post.author?.avatar} size="sm" />
                        <div>
                          <strong><Link to={`/profile/${post.author?._id}`} className="textLink">{post.author?.name}</Link></strong>
                          <span className="muted small" style={{ display: "block" }}>{post.author?.headline}</span>
                        </div>
                      </div>

                      <p className="postContent">{post.content}</p>
                      {post.image && <img src={post.image} alt="Attachment" style={{ width: "100%", maxHeight: "300px", objectFit: "cover", borderRadius: "8px", marginTop: "10px" }} />}
                    </article>
                  ))
                )}
              </div>
            )}

            {/* SAVED PROJECTS TAB */}
            {activeTab === "projects" && (
              <div className="projectsGrid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "16px" }}>
                {savedData.projects.length === 0 ? (
                  <div className="card empty" style={{ padding: "40px", gridColumn: "1 / -1" }}>
                    <div className="emptyIcon"><Icon name="code" size={32} /></div>
                    <h3>No saved projects</h3>
                    <p>Highlight and bookmark professional portfolios you want to revisit later.</p>
                  </div>
                ) : (
                  savedData.projects.map(proj => (
                    <article className="projectCard" key={proj._id} style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "16px", border: "1px solid #edf0f5", borderRadius: "8px", background: "#fcfdff", position: "relative" }}>
                      <button 
                        className="bookmarkActionBtn active"
                        onClick={() => handleRemove("project", proj._id)}
                        style={{ position: "absolute", top: "16px", right: "16px", background: "none", border: "none", cursor: "pointer", color: "#2454d8", zIndex: 5 }}
                        title="Remove Bookmark"
                      >
                        <Icon name="bookmark" size={18} fill="currentColor" />
                      </button>

                      {proj.image && <img src={proj.image} alt={proj.title} style={{ width: "100%", height: "120px", objectFit: "cover", borderRadius: "6px" }} />}
                      <h3 style={{ margin: "4px 0 0" }}><Link to={`/projects/${proj._id}`} className="textLink">{proj.title}</Link></h3>
                      <span className="muted small">by {proj.owner?.name}</span>
                      <p className="muted small" style={{ margin: 0 }}>
                        {proj.description.length > 100 ? proj.description.substring(0, 100) + "..." : proj.description}
                      </p>
                      <div className="skills" style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                        {proj.technologies?.slice(0, 3).map(t => <span className="tag" key={t} style={{ fontSize: "10px" }}>{t}</span>)}
                      </div>
                    </article>
                  ))
                )}
              </div>
            )}

            {/* SAVED JOBS TAB */}
            {activeTab === "jobs" && (
              <div className="stack" style={{ gap: "16px" }}>
                {savedData.jobs.length === 0 ? (
                  <div className="card empty" style={{ padding: "40px" }}>
                    <div className="emptyIcon"><Icon name="briefcase" size={32} /></div>
                    <h3>No saved jobs</h3>
                    <p>Mark career and internship positions to apply to them later.</p>
                  </div>
                ) : (
                  savedData.jobs.map(job => (
                    <article className="card" key={job._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", position: "relative" }}>
                      <div>
                        <h3 style={{ margin: "0 0 4px", fontSize: "17px" }}>{job.title}</h3>
                        <strong style={{ fontSize: "14px", color: "#4f5b72" }}>{job.company}</strong>
                        <p className="muted small" style={{ margin: "4px 0 8px" }}>{job.location} · {job.workplaceType} · {job.employmentType}</p>
                        <div className="skills" style={{ display: "flex", gap: "6px" }}>
                          {job.skills?.slice(0, 4).map(s => <span className="tag" key={s} style={{ fontSize: "10px" }}>{s}</span>)}
                        </div>
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "10px" }}>
                        <button 
                          className="bookmarkActionBtn active"
                          onClick={() => handleRemove("job", job._id)}
                          style={{ background: "none", border: "none", cursor: "pointer", color: "#2454d8" }}
                          title="Remove Bookmark"
                        >
                          <Icon name="bookmark" size={19} fill="currentColor" />
                        </button>
                        <Link to={`/jobs`} className="button secondary compact" style={{ padding: "6px 12px", fontSize: "12px" }}>
                          Apply Opportunity
                        </Link>
                      </div>
                    </article>
                  ))
                )}
              </div>
            )}

          </div>
        )}

      </div>
      <Toast message={notice?.message} kind={notice?.kind} onClose={() => setNotice(null)} />
    </>
  );
}
