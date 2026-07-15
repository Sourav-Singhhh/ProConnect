import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import Avatar from "../components/Avatar";
import Icon from "../components/Icon";
import ProfileSections from "../components/ProfileSections";
import SkillsExpertise from "../components/SkillsExpertise";
import { ProfileSkeleton } from "../components/Skeleton";
import Toast from "../components/Toast";

const edu = () => ({ school: "", degree: "", field: "" });
const exp = () => ({ company: "", title: "", startDate: "", endDate: "", description: "" });

export default function Profile() {
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState(null);
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);
  const [projects, setProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [projectsError, setProjectsError] = useState("");

  useEffect(() => {
    api("/api/users/my-profile")
      .then(d => {
        setProfile(d);
        setForm({
          ...d,
          skills: (d.skills || []).join(", "),
          education: d.education || [],
          experience: d.experience || [],
          socialLinks: d.socialLinks || { linkedin: "", github: "", portfolio: "" }
        });
      })
      .catch(e => setNotice({ message: e.message, kind: "error" }));
  }, []);

  // Fetch projects independently based on profile ID so failures do not block main profile load
  useEffect(() => {
    if (profile?._id) {
      setProjectsLoading(true);
      api(`/api/projects/user/${profile._id}`)
        .then(setProjects)
        .catch(err => setProjectsError(err.message))
        .finally(() => setProjectsLoading(false));
    }
  }, [profile?._id]);

  if (!profile || !form) return <ProfileSkeleton />;

  const completion = Math.round(
    [
      form.headline,
      form.bio,
      form.avatar,
      form.skills,
      form.education.length,
      form.experience.length,
      Object.values(form.socialLinks).some(Boolean)
    ].filter(Boolean).length / 7 * 100
  );

  const preview = {
    ...profile,
    ...form,
    skills: form.skills.split(",").map(x => x.trim()).filter(Boolean)
  };

  const changeImage = (e, key) => {
    const f = e.target.files?.[0];
    if (!f || f.size > 2 * 1024 * 1024) {
      return setNotice({ message: "Choose an image smaller than 2 MB.", kind: "error" });
    }
    const r = new FileReader();
    r.onload = () => setForm(v => ({ ...v, [key]: r.result }));
    r.readAsDataURL(f);
  };

  const save = async e => {
    e.preventDefault();
    setSaving(true);
    try {
      const d = await api("/api/users/my-profile", {
        method: "PUT",
        body: JSON.stringify(preview)
      });
      setProfile(d.user);
      setNotice({ message: "Profile saved.", kind: "success" });
    } catch (err) {
      setNotice({ message: err.message, kind: "error" });
    } finally {
      setSaving(false);
    }
  };

  const list = (key, i, field, val) =>
    setForm(v => ({
      ...v,
      [key]: v[key].map((x, n) => (n === i ? { ...x, [field]: val } : x))
    }));

  return (
    <>
      <div className="profilePage">
        <section className="card profileHero">
          <div
            className="profileCover"
            style={form.coverImage ? { backgroundImage: `url(${form.coverImage})`, backgroundSize: "cover" } : undefined}
          />
          <Avatar name={profile.name} src={form.avatar} size="xl" className="profileAvatar" />
          <div className="profileHeroContent">
            <h1>{profile.name}</h1>
            <p className="profileHeadline">{form.headline || "Add a professional headline"}</p>
            <p className="muted small">{profile.email}</p>
          </div>
          <div className="profileStats" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
            <div>
              <strong>{profile.connections?.length || 0}</strong>
              <span>Connections</span>
            </div>
            <div>
              <strong>{completion}%</strong>
              <span>Profile complete</span>
            </div>
            <div>
              <strong>{form.experience.length}</strong>
              <span>Experience</span>
            </div>
            <Link to="/analytics" className="profileStatLink" style={{ display: "grid", gap: "3px", padding: "17px", textDecoration: "none", color: "inherit", borderLeft: "1px solid #e9edf3" }}>
              <strong><Icon name="sparkles" size={18} style={{ color: "#2454d8" }} /></strong>
              <span style={{ color: "#2454d8", fontWeight: "700" }}>View Analytics</span>
            </Link>
          </div>
        </section>

        <ProfileSections user={preview} />
        <SkillsExpertise userId={profile._id} isOwnProfile={true} isConnected={false} />

        {/* Projects Section */}
        <section className="card publicSection">
          <div className="sectionHeaderWithAction" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
            <div>
              <span className="eyebrow">PORTFOLIO</span>
              <h2 style={{ margin: 0 }}>Projects</h2>
            </div>
            <a href="/projects" className="button secondary headerActionBtn" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
              <Icon name="code" size={16} /> Manage Projects
            </a>
          </div>

          {projectsLoading ? (
            <p className="muted small">Loading projects...</p>
          ) : projectsError ? (
            <p className="danger small">Failed to load projects: {projectsError}</p>
          ) : !projects.length ? (
            <div className="emptyStateSmall" style={{ textAlign: "center", padding: "20px 0" }}>
              <p className="muted small" style={{ margin: "0 0 10px 0" }}>No projects highlighted yet.</p>
              <a href="/projects" className="textLink small">Add your first project</a>
            </div>
          ) : (
            <div className="projectsGrid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "16px", marginTop: "12px" }}>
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

        <form className="card editProfile professionalForm" onSubmit={save}>
          <h2>Edit your profile</h2>
          <div className="imageFields">
            <label>
              Profile photo
              <input type="file" accept="image/*" onChange={e => changeImage(e, "avatar")} />
            </label>
            <label>
              Cover image
              <input type="file" accept="image/*" onChange={e => changeImage(e, "coverImage")} />
            </label>
          </div>
          <label>
            Headline
            <input value={form.headline || ""} onChange={e => setForm({ ...form, headline: e.target.value })} />
          </label>
          <label>
            About
            <textarea value={form.bio || ""} onChange={e => setForm({ ...form, bio: e.target.value })} />
          </label>
          <label>
            Skills
            <input value={form.skills} onChange={e => setForm({ ...form, skills: e.target.value })} />
          </label>
          <section className="formSection">
            <div className="formSectionHead">
              <h3>Education</h3>
              <button type="button" className="secondary" onClick={() => setForm(v => ({ ...v, education: [...v.education, edu()] }))}>
                Add
              </button>
            </div>
            {form.education.map((x, i) => (
              <div className="entryGrid" key={i}>
                <input placeholder="School" value={x.school} onChange={e => list("education", i, "school", e.target.value)} />
                <input placeholder="Degree" value={x.degree} onChange={e => list("education", i, "degree", e.target.value)} />
                <input placeholder="Field" value={x.field} onChange={e => list("education", i, "field", e.target.value)} />
                <button type="button" className="removeButton" onClick={() => setForm(v => ({ ...v, education: v.education.filter((_, n) => n !== i) }))}>
                  Remove
                </button>
              </div>
            ))}
          </section>
          <section className="formSection">
            <div className="formSectionHead">
              <h3>Experience</h3>
              <button type="button" className="secondary" onClick={() => setForm(v => ({ ...v, experience: [...v.experience, exp()] }))}>
                Add
              </button>
            </div>
            {form.experience.map((x, i) => (
              <div className="entryGrid" key={i}>
                <input placeholder="Company" value={x.company} onChange={e => list("experience", i, "company", e.target.value)} />
                <input placeholder="Role" value={x.title} onChange={e => list("experience", i, "title", e.target.value)} />
                <input placeholder="Start date" value={x.startDate} onChange={e => list("experience", i, "startDate", e.target.value)} />
                <button type="button" className="removeButton" onClick={() => setForm(v => ({ ...v, experience: v.experience.filter((_, n) => n !== i) }))}>
                  Remove
                </button>
              </div>
            ))}
          </section>
          <section className="formSection">
            <h3>Social links</h3>
            <div className="socialGrid">
              {["linkedin", "github", "portfolio"].map(k => (
                <input
                  key={k}
                  placeholder={`${k} URL`}
                  value={form.socialLinks[k] || ""}
                  onChange={e => setForm({ ...form, socialLinks: { ...form.socialLinks, [k]: e.target.value } })}
                />
              ))}
            </div>
          </section>
          <button className="primary" disabled={saving}>
            {saving ? "Saving…" : <><Icon name="sparkles" size={17} />Save profile</>}
          </button>
        </form>
      </div>
      <Toast message={notice?.message} kind={notice?.kind} onClose={() => setNotice(null)} />
    </>
  );
}
