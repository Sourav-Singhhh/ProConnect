import { useState, useEffect } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { api } from "../api";
import Avatar from "../components/Avatar";
import Icon from "../components/Icon";
import Toast from "../components/Toast";

export default function SearchResults() {
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get("q") || "";
  const activeTab = searchParams.get("tab") || "all";

  const [results, setResults] = useState({ people: [], posts: [], projects: [], jobs: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(null);

  // Keep a map of saved items to highlight bookmarked state
  const [savedMap, setSavedMap] = useState({ posts: {}, projects: {}, jobs: {} });

  const loadSavedState = async () => {
    try {
      const data = await api("/api/saved");
      const postsMap = {};
      const projectsMap = {};
      const jobsMap = {};
      (data.posts || []).forEach(x => { postsMap[x._id] = true; });
      (data.projects || []).forEach(x => { projectsMap[x._id] = true; });
      (data.jobs || []).forEach(x => { jobsMap[x._id] = true; });
      setSavedMap({ posts: postsMap, projects: projectsMap, jobs: jobsMap });
    } catch (err) {
      console.error("Failed to load saved items state", err);
    }
  };

  useEffect(() => {
    loadSavedState();
  }, []);

  useEffect(() => {
    if (q.trim().length < 2) {
      setResults({ people: [], posts: [], projects: [], jobs: [] });
      return;
    }
    
    setLoading(true);
    setError("");
    const typeQuery = activeTab === "all" ? "all" : activeTab.toLowerCase();
    
    api(`/api/search?q=${encodeURIComponent(q.trim())}&type=${typeQuery}`)
      .then(data => {
        setResults(data);
        if (data.people && data.people.length > 0) {
          const candidateIds = data.people.map(p => p._id);
          api("/api/analytics/search-appearances", {
            method: "POST",
            body: JSON.stringify({ candidateIds, query: q.trim() })
          }).catch(err => {
            console.error("Search appearance tracking failed:", err);
          });
        }
      })
      .catch(err => {
        setError(err.message || "Failed to retrieve search results.");
      })
      .finally(() => {
        setLoading(false);
      });
  }, [q, activeTab]);

  const toggleSave = async (itemType, itemId) => {
    const mapKey = itemType === "job" ? "jobs" : itemType + "s";
    const isSaved = savedMap[mapKey][itemId];
    try {
      if (isSaved) {
        await api(`/api/saved/${itemType}/${itemId}`, { method: "DELETE" });
        setSavedMap(prev => ({
          ...prev,
          [mapKey]: { ...prev[mapKey], [itemId]: false }
        }));
        setNotice({ message: "Removed from saved content.", kind: "success" });
      } else {
        await api("/api/saved", {
          method: "POST",
          body: JSON.stringify({ itemType, itemId })
        });
        setSavedMap(prev => ({
          ...prev,
          [mapKey]: { ...prev[mapKey], [itemId]: true }
        }));
        setNotice({ message: "Added to saved content.", kind: "success" });
      }
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    }
  };

  const setTab = (tabName) => {
    setSearchParams({ q, tab: tabName });
  };

  const tabs = [
    ["all", "All Results"],
    ["people", "People"],
    ["posts", "Posts"],
    ["projects", "Projects"],
    ["jobs", "Jobs"]
  ];

  return (
    <>
      <div className="searchResultsPage" style={{ maxWidth: "800px", margin: "0 auto", padding: "20px" }}>
        
        {/* Header Block */}
        <div className="searchHeaderBlock" style={{ marginBottom: "20px" }}>
          <span className="eyebrow">GLOBAL SEARCH DISCOVERY</span>
          <h1 style={{ margin: "0 0 6px" }}>Search Results</h1>
          {q.trim().length >= 2 ? (
            <p className="muted">Showing matches for "<strong>{q}</strong>"</p>
          ) : (
            <p className="danger">Please enter at least 2 characters to search.</p>
          )}
        </div>

        {/* Tab Headers */}
        <div className="networkTabs" style={{ marginBottom: "24px" }}>
          {tabs.map(([key, label]) => (
            <button
              key={key}
              className={activeTab === key ? "active" : ""}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* States: Loading, Error, Empty */}
        {loading ? (
          <div className="card empty"><h3>Searching ProConnect...</h3></div>
        ) : error ? (
          <div className="card empty danger"><h3>Search Error</h3><p>{error}</p></div>
        ) : q.trim().length < 2 ? (
          <div className="card empty">
            <div className="emptyIcon"><Icon name="search" size={32} /></div>
            <h3>Query too short</h3>
            <p>Write at least 2 characters in the search bar above.</p>
          </div>
        ) : (
          <div className="resultsContainer stack">
            
            {/* 1. PEOPLE CATEGORY */}
            {(activeTab === "all" || activeTab === "people") && (
              <div className="resultsSection">
                {activeTab === "all" && results.people.length > 0 && <h2>People</h2>}
                <div className="peopleGrid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "16px" }}>
                  {results.people.map(person => (
                    <article className="card personCard" key={person._id}>
                      <Avatar name={person.name} src={person.avatar} size="lg" />
                      <h3 style={{ margin: "10px 0 4px" }}>
                        <Link to={`/profile/${person._id}?source=search`} className="textLink">{person.name}</Link>
                      </h3>
                      <p className="personHeadline" style={{ minHeight: "36px", fontSize: "12px", color: "#64748b" }}>
                        {person.headline || "ProConnect Member"}
                      </p>
                      <Link to={`/profile/${person._id}?source=search`} className="button secondary compact" style={{ marginTop: "10px", width: "100%", textAlign: "center" }}>
                        View Profile
                      </Link>
                    </article>
                  ))}
                </div>
                {activeTab === "people" && results.people.length === 0 && (
                  <div className="card empty"><h3>No matches found in People</h3></div>
                )}
              </div>
            )}

            {/* 2. POSTS CATEGORY */}
            {(activeTab === "all" || activeTab === "posts") && (
              <div className="resultsSection" style={{ marginTop: activeTab === "all" && results.posts.length > 0 ? "24px" : "0" }}>
                {activeTab === "all" && results.posts.length > 0 && <h2>Posts</h2>}
                <div className="stack" style={{ gap: "16px" }}>
                  {results.posts.map(post => {
                    const isSaved = savedMap.posts[post._id];
                    return (
                      <article className="card post" key={post._id} style={{ position: "relative" }}>
                        <button 
                          className="bookmarkActionBtn"
                          onClick={() => toggleSave("post", post._id)}
                          style={{ position: "absolute", top: "16px", right: "16px", background: "none", border: "none", cursor: "pointer", color: isSaved ? "#2454d8" : "#94a3b8" }}
                          title={isSaved ? "Remove Bookmark" : "Bookmark Post"}
                        >
                          <Icon name="bookmark" size={19} fill={isSaved ? "currentColor" : "none"} />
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
                    );
                  })}
                </div>
                {activeTab === "posts" && results.posts.length === 0 && (
                  <div className="card empty"><h3>No matches found in Posts</h3></div>
                )}
              </div>
            )}

            {/* 3. PROJECTS CATEGORY */}
            {(activeTab === "all" || activeTab === "projects") && (
              <div className="resultsSection" style={{ marginTop: activeTab === "all" && results.projects.length > 0 ? "24px" : "0" }}>
                {activeTab === "all" && results.projects.length > 0 && <h2>Projects</h2>}
                <div className="projectsGrid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "16px" }}>
                  {results.projects.map(proj => {
                    const isSaved = savedMap.projects[proj._id];
                    return (
                      <article className="projectCard" key={proj._id} style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "16px", border: "1px solid #edf0f5", borderRadius: "8px", background: "#fcfdff", position: "relative" }}>
                        <button 
                          className="bookmarkActionBtn"
                          onClick={() => toggleSave("project", proj._id)}
                          style={{ position: "absolute", top: "16px", right: "16px", background: "none", border: "none", cursor: "pointer", color: isSaved ? "#2454d8" : "#94a3b8", zIndex: 5 }}
                          title={isSaved ? "Remove Bookmark" : "Bookmark Project"}
                        >
                          <Icon name="bookmark" size={18} fill={isSaved ? "currentColor" : "none"} />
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
                    );
                  })}
                </div>
                {activeTab === "projects" && results.projects.length === 0 && (
                  <div className="card empty"><h3>No matches found in Projects</h3></div>
                )}
              </div>
            )}

            {/* 4. JOBS CATEGORY */}
            {(activeTab === "all" || activeTab === "jobs") && (
              <div className="resultsSection" style={{ marginTop: activeTab === "all" && results.jobs.length > 0 ? "24px" : "0" }}>
                {activeTab === "all" && results.jobs.length > 0 && <h2>Jobs</h2>}
                <div className="stack" style={{ gap: "16px" }}>
                  {results.jobs.map(job => {
                    const isSaved = savedMap.jobs[job._id];
                    return (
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
                            className="bookmarkActionBtn"
                            onClick={() => toggleSave("job", job._id)}
                            style={{ background: "none", border: "none", cursor: "pointer", color: isSaved ? "#2454d8" : "#94a3b8" }}
                            title={isSaved ? "Remove Bookmark" : "Bookmark Job Opportunity"}
                          >
                            <Icon name="bookmark" size={19} fill={isSaved ? "currentColor" : "none"} />
                          </button>
                          <Link to={`/jobs`} className="button secondary compact" style={{ padding: "6px 12px", fontSize: "12px" }}>
                            View in Jobs
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </div>
                {activeTab === "jobs" && results.jobs.length === 0 && (
                  <div className="card empty"><h3>No matches found in Jobs</h3></div>
                )}
              </div>
            )}

            {/* If tab is 'All' and no results at all */}
            {activeTab === "all" && 
              results.people.length === 0 && 
              results.posts.length === 0 && 
              results.projects.length === 0 && 
              results.jobs.length === 0 && (
                <div className="card empty" style={{ padding: "40px" }}>
                  <div className="emptyIcon"><Icon name="search" size={32} /></div>
                  <h3>No matches found</h3>
                  <p>Try refining your search terms or checking another spelling.</p>
                </div>
            )}

          </div>
        )}

      </div>
      <Toast message={notice?.message} kind={notice?.kind} onClose={() => setNotice(null)} />
    </>
  );
}
