import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import Avatar from "../components/Avatar";
import Icon from "../components/Icon";
import { FeedSkeleton } from "../components/Skeleton";
import Toast from "../components/Toast";
import ReportModal from "../components/ReportModal";

const relativeTime = (date) => {
  const minutes = Math.floor((Date.now() - new Date(date)) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
};

export default function Feed() {
  const [posts, setPosts] = useState([]);
  const [profile, setProfile] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [content, setContent] = useState("");
  const [postImage, setPostImage] = useState("");
  const [comments, setComments] = useState({});
  const [notice, setNotice] = useState(null);
  const [posting, setPosting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [openMenu, setOpenMenu] = useState(null);
  const [editing, setEditing] = useState(null);
  const [editContent, setEditContent] = useState("");
  const [reportingPostId, setReportingPostId] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [activeJobsCount, setActiveJobsCount] = useState(0);
  const [activeAppsCount, setActiveAppsCount] = useState(0);
  const [recommendedJobs, setRecommendedJobs] = useState([]);
  const [myProjectsCount, setMyProjectsCount] = useState(0);
  const [savedPosts, setSavedPosts] = useState({});
  const [deleteConfirmPostId, setDeleteConfirmPostId] = useState(null);

  async function load() {
    setLoading(true);
    try {
      const [feed, me, jobs, applications] = await Promise.all([
        api("/api/posts"),
        api("/api/users/my-profile"),
        api("/api/jobs"),
        api("/api/jobs/applications")
      ]);
      setPosts(feed);
      setProfile(me);
      setActiveJobsCount(jobs.length);
      setActiveAppsCount(applications.length);

      const filtered = jobs.filter(j => j.status === "Open" && String(j.creator?._id || j.creator) !== String(me._id));
      setRecommendedJobs(filtered.slice(0, 2));

      // Fetch smart recommendations independently
      api("/api/users/recommendations?limit=3")
        .then(res => {
          const mapped = (res.recommendations || []).map(r => ({
            ...r.user,
            mutualCount: r.mutualConnectionCount,
            mutualConnections: r.mutualConnections,
            reasons: r.reasons
          }));
          setSuggestions(mapped);
        })
        .catch(err => {
          console.error("Failed to fetch smart recommendations for sidebar", err);
        });

      // Fetch projects count independently so it cannot cause a dashboard load failure
      api(`/api/projects/user/${me._id || me.id}`)
        .then(projects => {
          setMyProjectsCount(projects ? projects.length : 0);
        })
        .catch(err => {
          console.error("Failed to fetch user projects count", err);
        });

      // Fetch saved posts mapping independently
      api("/api/saved")
        .then(savedData => {
          const postsMap = {};
          (savedData.posts || []).forEach(x => { postsMap[x._id] = true; });
          setSavedPosts(postsMap);
        })
        .catch(err => console.error("Failed to fetch saved posts mapping", err));

    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function selectPostImage(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 2 * 1024 * 1024) {
      setNotice({ message: "Choose an image smaller than 2 MB.", kind: "error" });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setPostImage(reader.result);
    reader.readAsDataURL(file);
  }

  async function createPost(e) {
    e.preventDefault();
    if (!content.trim()) return;
    setPosting(true);
    try {
      await api("/api/posts", {
        method: "POST",
        body: JSON.stringify({ content, image: postImage })
      });
      setContent("");
      setPostImage("");
      setNotice({ message: "Your update has been published.", kind: "success" });
      await load();
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    } finally {
      setPosting(false);
    }
  }

  async function toggleLike(id) {
    try {
      await api(`/api/posts/${id}/like`, { method: "PUT" });
      await load();
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    }
  }

  async function addComment(e, id) {
    e.preventDefault();
    const text = comments[id] || "";
    if (!text.trim()) return;
    try {
      await api(`/api/posts/${id}/comments`, {
        method: "POST",
        body: JSON.stringify({ text })
      });
      setComments({ ...comments, [id]: "" });
      await load();
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    }
  }

  async function saveEdit(e, id) {
    e.preventDefault();
    if (!editContent.trim()) return;
    setSavingEdit(true);
    try {
      await api(`/api/posts/${id}`, {
        method: "PUT",
        body: JSON.stringify({ content: editContent })
      });
      setEditing(null);
      setNotice({ message: "Your post has been updated.", kind: "success" });
      await load();
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    } finally {
      setSavingEdit(false);
    }
  }

  async function deletePost(id) {
    try {
      await api(`/api/posts/${id}`, { method: "DELETE" });
      setOpenMenu(null);
      setDeleteConfirmPostId(null);
      setNotice({ message: "Your post has been deleted.", kind: "success" });
      await load();
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    }
  }

  async function toggleSavePost(postId) {
    const isSaved = savedPosts[postId];
    try {
      if (isSaved) {
        await api(`/api/saved/post/${postId}`, { method: "DELETE" });
        setSavedPosts(prev => ({ ...prev, [postId]: false }));
        setNotice({ message: "Post removed from saved items.", kind: "success" });
      } else {
        await api("/api/saved", {
          method: "POST",
          body: JSON.stringify({ itemType: "post", itemId: postId })
        });
        setSavedPosts(prev => ({ ...prev, [postId]: true }));
        setNotice({ message: "Post saved for later.", kind: "success" });
      }
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    }
  }

  // Calculate profile completion percentage
  const completion = profile ? Math.round([
    profile.headline,
    profile.bio,
    profile.avatar,
    profile.skills?.length,
    profile.education?.length,
    profile.experience?.length,
    profile.socialLinks && Object.values(profile.socialLinks).some(Boolean)
  ].filter(Boolean).length / 7 * 100) : 0;

  // Build Recent Activity list
  const recentActivities = [];
  if (profile) {
    posts.forEach(post => {
      // 1. User's own posts
      if (post.author?._id === profile?._id) {
        recentActivities.push({
          text: <>You published a post update <em>"{post.content.length > 25 ? post.content.substring(0, 25) + "..." : post.content}"</em></>,
          time: relativeTime(post.createdAt),
          date: new Date(post.createdAt)
        });
      }
      // 2. User's comments
      post.comments?.forEach(comment => {
        if (comment.user?._id === profile?._id) {
          recentActivities.push({
            text: <>You commented on <strong>{post.author?.name || "a member"}</strong>'s post</>,
            time: relativeTime(comment.createdAt),
            date: new Date(comment.createdAt)
          });
        }
      });
      // 3. User's likes (exclude own posts)
      if (post.likes?.some(id => String(id) === String(profile?._id)) && post.author?._id !== profile?._id) {
        recentActivities.push({
          text: <>You liked <strong>{post.author?.name || "a member"}</strong>'s post</>,
          time: relativeTime(post.updatedAt || post.createdAt),
          date: new Date(post.updatedAt || post.createdAt)
        });
      }
    });
  }

  // Sort activities by date descending and limit to 4 items
  recentActivities.sort((a, b) => b.date - a.date);
  const latestActivities = recentActivities.slice(0, 4);

  return (
    <>
      <div className="feedLayout">
        <aside className="card miniProfile">
          <div className="profileCover" />
          <Avatar name={profile?.name} src={profile?.avatar} size="lg" className="miniProfileAvatar" />
          <h3>{profile?.name || "ProConnect member"}</h3>
          <p className="muted small">{profile?.headline || "Add a professional headline"}</p>

          <div className="profileCompletion">
            <div className="completionText">
              <span>Profile Strength</span>
              <strong>{completion}%</strong>
            </div>
            <div className="progressTrack">
              <span style={{ width: `${completion}%` }}></span>
            </div>
          </div>

          <div className="miniStat">
            <span>Connections</span>
            <strong>{profile?.connections?.length || 0}</strong>
          </div>
          <div className="miniStat">
            <span>Projects Showcase</span>
            <strong>{myProjectsCount}</strong>
          </div>
          <div className="miniStat">
            <span>Total Posts</span>
            <strong>{posts.filter(post => post.author?._id === profile?._id).length}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: "15px", borderTop: "1px solid #edf0f5", paddingTop: "12px", fontSize: "13px" }}>
            <Link className="textLink" to="/profile">View profile</Link>
            <Link className="textLink" to="/analytics" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
              <Icon name="sparkles" size={13} /> Analytics
            </Link>
          </div>
        </aside>

        <section className="feedColumn">
          <div className="feedIntro">
            <div>
              <span className="eyebrow">YOUR COMMUNITY</span>
              <h1>Good morning, {profile?.name?.split(" ")[0] || "there"}</h1>
            </div>
            <span className="onlineDot">Live feed</span>
          </div>

          <form className="card composer" onSubmit={createPost}>
            <div className="composerTop">
              <Avatar name={profile?.name} src={profile?.avatar}/>
              <textarea
                maxLength="1000"
                placeholder="Share a project, milestone or professional update…"
                value={content}
                onChange={e => setContent(e.target.value)}
              />
            </div>
            {postImage && (
              <div className="composerImagePreview">
                <img src={postImage} alt="Post preview"/>
                <button type="button" onClick={() => setPostImage("")}>Remove image</button>
              </div>
            )}
            <div className="composerFooter">
              <div className="composerTools">
                <label className="imageUpload">
                  <Icon name="image" size={17} /> Add image
                  <input type="file" accept="image/*" onChange={selectPostImage}/>
                </label>
                <span className="muted small">{content.length}/1000</span>
              </div>
              <button className="primary compact" disabled={posting || !content.trim()}>
                {posting ? "Publishing…" : <><Icon name="send" size={16} /> Post update</>}
              </button>
            </div>
          </form>

          {loading ? (
            <FeedSkeleton />
          ) : (
            <div className="stack">
              {posts.map(post => {
                const liked = post.likes?.some(id => String(id) === String(profile?._id));
                const isOwner = String(post.author?._id) === String(profile?._id);
                const isEditing = editing === post._id;

                return (
                  <article className="card post" key={post._id}>
                    <div className="postHeader">
                      <div className="personRow">
                        <Avatar name={post.author?.name} src={post.author?.avatar} />
                        <div>
                          <strong>{post.author?.name || "User"}</strong>
                          <div className="muted small">{post.author?.headline || "ProConnect member"}</div>
                          <div className="muted tiny">{relativeTime(post.createdAt)} · <span className="visibility">Public</span></div>
                        </div>
                      </div>
                      <div className="postMenu">
                        <button
                          className="iconButton"
                          onClick={() => setOpenMenu(openMenu === post._id ? null : post._id)}
                          aria-label="Post options"
                          aria-expanded={openMenu === post._id}
                        >
                          <Icon name="more" />
                        </button>
                        {openMenu === post._id && (
                          <div className="postDropdown" style={{ display: "flex", flexDirection: "column", minWidth: "150px" }}>
                            {isOwner ? (
                              <>
                                <button onClick={() => { setEditing(post._id); setEditContent(post.content); setOpenMenu(null); }}>
                                  Edit Post
                                </button>

                                {deleteConfirmPostId === post._id ? (
                                  <div className="inlineDeleteConfirm" style={{ display: "flex", flexDirection: "column", gap: "6px", background: "#fef2f2", padding: "8px", borderRadius: "6px", border: "1px solid #fee2e2", margin: "4px" }}>
                                    <span style={{ fontSize: "11px", color: "#991b1b", fontWeight: "600", textAlign: "center" }}>Delete post?</span>
                                    <div style={{ display: "flex", gap: "6px" }}>
                                      <button
                                        type="button"
                                        className="dangerAction smallBtn"
                                        style={{ padding: "4px 8px", background: "#dc2626", color: "white", border: "none", borderRadius: "4px", fontSize: "11px", cursor: "pointer", flex: 1 }}
                                        onClick={() => deletePost(post._id)}
                                      >
                                        Yes
                                      </button>
                                      <button
                                        type="button"
                                        className="secondary smallBtn"
                                        style={{ padding: "4px 8px", fontSize: "11px", flex: 1 }}
                                        onClick={() => setDeleteConfirmPostId(null)}
                                      >
                                        No
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <button className="dangerAction" onClick={() => setDeleteConfirmPostId(post._id)}>
                                    Delete Post
                                  </button>
                                )}
                              </>
                            ) : (
                              <button onClick={() => { setReportingPostId(post._id); setOpenMenu(null); }} style={{ color: "#dc2626" }}>
                                <Icon name="flag" size={14} style={{ marginRight: "6px", verticalAlign: "middle" }} /> Report Post
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    {isEditing ? (
                      <form className="editPostForm" onSubmit={e => saveEdit(e, post._id)}>
                        <textarea value={editContent} maxLength="1000" onChange={e => setEditContent(e.target.value)} />
                        <div>
                          <button type="button" className="secondary" onClick={() => setEditing(null)}>Cancel</button>
                          <button className="primary" disabled={savingEdit || !editContent.trim()}>
                            {savingEdit ? "Saving…" : "Save changes"}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <p className="postContent">{post.content}</p>
                        {post.image && <img className="postImage" src={post.image} alt="Attachment shared with this post"/>}
                      </>
                    )}
                    <div className="postMeta">
                      <span>{post.likes?.length || 0} {post.likes?.length === 1 ? "like" : "likes"}</span>
                      <span>{post.comments?.length || 0} comments</span>
                    </div>
                    <div className="postActions">
                      <button className={liked ? "liked" : ""} onClick={() => toggleLike(post._id)}>
                        <Icon name="heart" size={18} /> {liked ? "Liked" : "Like"}
                      </button>
                      <button><Icon name="comment" size={18} /> Comment</button>
                      <button className={savedPosts[post._id] ? "liked" : ""} onClick={() => toggleSavePost(post._id)}>
                        <Icon name="bookmark" size={18} fill={savedPosts[post._id] ? "currentColor" : "none"} /> {savedPosts[post._id] ? "Saved" : "Save"}
                      </button>
                    </div>
                    {post.comments?.map(comment => (
                      <div className="comment" key={comment._id}>
                        <Avatar name={comment.user?.name} src={comment.user?.avatar} size="xs" />
                        <div>
                          <strong>{comment.user?.name || "User"}</strong>
                          <span>{comment.text}</span>
                        </div>
                      </div>
                    ))}
                    <form className="commentForm" onSubmit={e => addComment(e, post._id)}>
                      <Avatar name={profile?.name} src={profile?.avatar} size="sm" />
                      <input
                        placeholder="Add a thoughtful comment…"
                        value={comments[post._id] || ""}
                        onChange={e => setComments({ ...comments, [post._id]: e.target.value })}
                      />
                      <button aria-label="Send comment"><Icon name="send" size={17} /></button>
                    </form>
                  </article>
                );
              })}
              {!posts.length && (
                <div className="card empty">
                  <div className="emptyIcon"><Icon name="sparkles" /></div>
                  <h3>Your network is ready</h3>
                  <p>Share the first update and start a conversation.</p>
                </div>
              )}
            </div>
          )}
        </section>

        <aside className="sideRail">
          <section className="card sideCard">
            <div className="sideHeading">
              <div>
                <span className="eyebrow">SUGGESTED FOR YOU</span>
                <h3>Grow your circle</h3>
              </div>
              <Icon name="network" size={20} />
            </div>
             {suggestions.length ? (
              suggestions.map(user => (
                <div className="suggestion" key={user._id}>
                  <Avatar name={user.name} src={user.avatar} size="sm" />
                  <div>
                    <strong><Link to={`/profile/${user._id}?source=feed`} className="textLink">{user.name}</Link></strong>
                    <p style={{ margin: "2px 0 0 0", fontSize: "12px", color: user.reasons && user.reasons[0] ? "#2454d8" : "#4b5563" }}>
                      {(user.reasons && user.reasons[0]) || user.headline || "ProConnect member"}
                    </p>
                    {user.mutualCount > 0 && (!user.reasons || user.reasons.length === 0) && (
                      <p className="mutuals" style={{ margin: "2px 0 0", fontSize: "10px" }}>
                        {user.mutualCount} mutual connection{user.mutualCount === 1 ? "" : "s"}
                      </p>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <p className="muted small">No new professional suggestions right now.</p>
            )}
            <a href="/network" className="textLink">See all suggestions</a>
          </section>

          <section className="card sideCard">
            <div className="sideHeading">
              <div>
                <span className="eyebrow">OPPORTUNITIES</span>
                <h3>Recommended Jobs</h3>
              </div>
              <Icon name="briefcase" size={20} />
            </div>
            <div className="jobsSummaryStats" style={{ display: "flex", gap: "12px", marginBottom: "12px", borderBottom: "1px solid #edf0f5", paddingBottom: "10px" }}>
              <div style={{ flex: 1, textAlign: "center" }}>
                <span className="muted tiny" style={{ display: "block" }}>Open Vacancies</span>
                <strong style={{ fontSize: "15px", color: "#2454d8" }}>{activeJobsCount}</strong>
              </div>
              <div style={{ flex: 1, textAlign: "center", borderLeft: "1px solid #edf0f5" }}>
                <span className="muted tiny" style={{ display: "block" }}>My Applications</span>
                <strong style={{ fontSize: "15px", color: "#2454d8" }}>{activeAppsCount}</strong>
              </div>
            </div>
            <div className="activityList">
              {recommendedJobs.length ? (
                recommendedJobs.map(job => (
                  <div className="activityItem" key={job._id} style={{ borderBottom: "1px solid #f3f6fa", paddingBottom: "8px" }}>
                    <span className="activityDot" style={{ background: "#10b981", boxShadow: "0 0 0 2px rgba(16, 185, 129, 0.2)" }}></span>
                    <div className="activityContent">
                      <strong style={{ fontSize: "13px", textAlign: "left" }}><Link to={`/jobs`}>{job.title}</Link></strong>
                      <span className="muted small" style={{ textAlign: "left" }}>{job.company} · {job.location}</span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="muted small">No new recommended opportunities right now.</p>
              )}
            </div>
            <Link to="/jobs" className="textLink" style={{ display: "inline-block", marginTop: "10px" }}>Explore Jobs</Link>
          </section>

          <section className="card sideCard">
            <div className="sideHeading">
              <div>
                <span className="eyebrow">YOUR ACTIVITY</span>
                <h3>Recent Activity</h3>
              </div>
              <Icon name="sparkles" size={20} />
            </div>
            <div className="activityList">
              {latestActivities.length ? (
                latestActivities.map((act, idx) => (
                  <div className="activityItem" key={idx}>
                    <span className="activityDot"></span>
                    <div className="activityContent">
                      <p>{act.text}</p>
                      <span className="muted tiny">{act.time}</span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="muted small">No recent activity. Post or comment to see updates here.</p>
              )}
            </div>
          </section>

          <section className="sideFooter">
            ProConnect · Professional networking<br />Built with focus and intention
          </section>
        </aside>
      </div>
      {reportingPostId && (
        <ReportModal
          targetType="post"
          targetId={reportingPostId}
          onClose={() => setReportingPostId(null)}
          onSuccess={(msg) => setNotice({ message: msg, kind: "success" })}
        />
      )}
      <Toast message={notice?.message} kind={notice?.kind} onClose={() => setNotice(null)} />
    </>
  );
}
