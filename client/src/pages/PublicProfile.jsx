import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { api } from "../api";
import Avatar from "../components/Avatar";
import Icon from "../components/Icon";
import { ProfileSkeleton } from "../components/Skeleton";
import ProfileSections from "../components/ProfileSections";

export default function PublicProfile() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [error, setError] = useState("");
  
  const loggedUser = JSON.parse(localStorage.getItem("user") || "{}");
  const myId = loggedUser.id || loggedUser._id;

  useEffect(() => {
    api(`/api/users/profile/${userId}`)
      .then(setUser)
      .catch(e => setError(e.message));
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
      alert(err.message || "Failed to start conversation");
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
          {!isSelf && isConnected && (
            <button 
              className="primary" 
              style={{ marginTop: "14px", display: "inline-flex" }} 
              onClick={startMessaging}
            >
              <Icon name="message" size={17} /> Message
            </button>
          )}
        </div>
      </section>
      <ProfileSections user={user} />
    </div>
  );
}
