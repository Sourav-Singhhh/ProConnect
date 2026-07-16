import { useEffect, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { api } from "../api";
import Avatar from "../components/Avatar";
import Icon from "../components/Icon";
import { ProfileSkeleton } from "../components/Skeleton";
import ProfileSections from "../components/ProfileSections";
import ExperienceSection from "../components/ExperienceSection";
import EducationSection from "../components/EducationSection";
import CertificationSection from "../components/CertificationSection";
import AchievementSection from "../components/AchievementSection";
import LanguageSection from "../components/LanguageSection";
import RecommendationSection from "../components/RecommendationSection";
import SkillsExpertise from "../components/SkillsExpertise";
import Toast from "../components/Toast";
import ReportModal from "../components/ReportModal";

export default function PublicProfile() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const source = searchParams.get("source") || "";
  const [user, setUser] = useState(null);
  const [error, setError] = useState("");
  const [projects, setProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [projectsError, setProjectsError] = useState("");
  const [notice, setNotice] = useState(null);
  const [reporting, setReporting] = useState(false);

  const loggedUser = JSON.parse(localStorage.getItem("user") || "{}");
  const myId = loggedUser.id || loggedUser._id;

  useEffect(() => {
    api(`/api/users/profile/${userId}?source=${source}`)
      .then(setUser)
      .catch(e => setError(e.message));
  }, [userId, source]);

  useEffect(() => {
    if (userId) {
      setProjectsLoading(true);
      api(`/api/projects/user/${userId}`)
        .then(setProjects)
        .catch(err => setProjectsError(err.message))
        .finally(() => setProjectsLoading(false));
    }
  }, [userId]);

  if (error) return (
    <div className="card empty">
      <h3>Profile unavailable</h3>
      <p>{error}</p>
    </div>
  );

  if (!user) return <ProfileSkeleton />;

  // Verify connection to current user (can be User ID string or populated object with _id)
  const isConnected = user.connections?.some(
    id => String(id) === String(myId) || String(id?._id) === String(myId)
  );

  const isSelf = String(myId) === String(userId);

  async function startMessaging() {
    try {
      const conv = await api("/api/conversations", {
        method: "POST",
        body: JSON.stringify({ recipientId: userId })
      });
      navigate(`/messages?conversationId=${conv._id}`);
    } catch (err) {
      setNotice({ message: err.message || "Failed to start conversation", kind: "error" });
    }
  }

  return (
    <div className="publicProfile">
      <section className="card profileHero">
        <div
          className="profileCover"
          style={user.coverImage ? { backgroundImage: `url(${user.coverImage})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}
        />
        <Avatar name={user.name} src={user.avatar} size="xl" className="profileAvatar"/>
        <div className="profileHeroContent">
          <h1>{user.name}</h1>
          <p className="profileHeadline">{user.headline || "ProConnect member"}</p>
          <div style={{ display: "flex", gap: "10px", marginTop: "14px", flexWrap: "wrap" }}>
            {!isSelf && isConnected && (
              <button
                className="primary"
                style={{ display: "inline-flex", alignItems: "center" }}
                onClick={startMessaging}
              >
                <Icon name="message" size={17} style={{ marginRight: "6px" }} /> Message
              </button>
            )}
            {!isSelf && (
              <button
                className="button secondary compact"
                onClick={() => setReporting(true)}
                style={{ display: "inline-flex", alignItems: "center", color: "#dc2626", border: "1px solid #fee2e2", padding: "8px 14px", fontSize: "13px" }}
              >
                <Icon name="flag" size={15} style={{ marginRight: "6px" }} /> Report Profile
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="profileGrid">
        <div className="profileMainCol">
          <ProfileSections user={user} />
          <ExperienceSection userId={userId} isOwnProfile={isSelf} />
          <EducationSection userId={userId} isOwnProfile={isSelf} />

          {/* Projects Section */}
          <section className="card publicSection">
            <span className="eyebrow">PORTFOLIO</span>
            <h2>Projects</h2>

            {projectsLoading ? (
              <p className="muted small">Loading projects...</p>
            ) : projectsError ? (
              <p className="danger small">Failed to load projects: {projectsError}</p>
            ) : !projects.length ? (
              <p className="muted small">This member hasn't highlighted any projects yet.</p>
            ) : (
              <div className="projectsGrid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "16px", marginTop: "12px" }}>
                {projects.map(p => (
                  <article className="projectCard" key={p._id} style={{ display: "flex", flexDirection: "column", gap: "10px", padding: "16px", border: "1px solid #edf0f5", borderRadius: "8px", background: "#fcfdff" }}>
                    {p.image && <img src={p.image} alt={p.title} style={{ width: "100%", height: "140px", objectFit: "cover", borderRadius: "6px" }} />}
                    <h3 style={{ margin: 0 }}><a href={`/projects/${p._id}`} className="textLink">{p.title}</a></h3>
                    <p className="muted small" style={{ margin: 0 }}>{p.description.length > 120 ? p.description.substring(0, 120) + "..." : p.description}</p>
                    <div className="skills" style={{ display: "flex", flexWrap: "wrap", gap: "6px", margin: "4px 0" }}>
                      {p.technologies?.slice(0, 4).map(t => <span className="tag" key={t} style={{ fontSize: "10px", padding: "2px 8px", background: "#f1f3f9", borderRadius: "4px" }}>{t}</span>)}
                    </div>
                    <div className="projectCardFooter" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto", borderTop: "1px solid #f1f3f9", paddingTop: "8px", fontSize: "12px", color: "#6b7280" }}>
                      <div style={{ display: "flex", gap: "12px" }}>
                        <span><Icon name="heart" size={14} style={{ verticalAlign: "middle", marginRight: "4px" }} />{p.likes?.length || 0}</span>
                        <span><Icon name="comment" size={14} style={{ verticalAlign: "middle", marginRight: "4px" }} />{p.comments?.length || 0}</span>
                      </div>
                      <div style={{ display: "flex", gap: "10px" }}>
                        {p.githubUrl && <a href={p.githubUrl} target="_blank" rel="noreferrer" className="textLink small">GitHub</a>}
                        {p.liveUrl && <a href={p.liveUrl} target="_blank" rel="noreferrer" className="textLink small">Live Demo</a>}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <RecommendationSection userId={userId} isOwnProfile={isSelf} />
        </div>

        <div className="profileSideCol">
          <SkillsExpertise userId={userId} isOwnProfile={isSelf} isConnected={isConnected} />
          <CertificationSection userId={userId} isOwnProfile={isSelf} />
          <AchievementSection userId={userId} isOwnProfile={isSelf} />
          <LanguageSection userId={userId} isOwnProfile={isSelf} />
        </div>
      </div>

      {reporting && (
        <ReportModal
          targetType="user"
          targetId={userId}
          onClose={() => setReporting(false)}
          onSuccess={(msg) => setNotice({ message: msg, kind: "success" })}
        />
      )}
      <Toast message={notice?.message} kind={notice?.kind} onClose={() => setNotice(null)} />
    </div>
  );
}