import Icon from "./Icon";

export default function ProfileSections({ user }) {
  const links = [
    ["LinkedIn", user.socialLinks?.linkedin],
    ["GitHub", user.socialLinks?.github],
    ["Portfolio", user.socialLinks?.portfolio]
  ].filter(([, url]) => url);

  return (
    <div className="publicSections profileSections">
      <section className="card publicSection">
        <span className="eyebrow">ABOUT</span>
        <h2>About</h2>
        <p className="bio publicBio">{user.bio || "This member has not added an introduction yet."}</p>
      </section>

      <section className="card publicSection">
        <span className="eyebrow">ELSEWHERE</span>
        <h2>Social links</h2>
        {links.length ? (
          <div className="socialButtons">
            {links.map(([label, url]) => (
              <a key={label} href={url} target="_blank" rel="noreferrer" className="socialButton">
                <Icon name="link" size={17} />
                {label}
                <span>↗</span>
              </a>
            ))}
          </div>
        ) : (
          <p className="muted">No links added yet.</p>
        )}
      </section>
    </div>
  );
}
