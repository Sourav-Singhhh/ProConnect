import { useState, useEffect, useRef } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import Avatar from "./Avatar";
import Icon from "./Icon";
import { api } from "../api";
import { getSocket } from "../socket";

const relativeTime = (date) => {
  const minutes = Math.floor((Date.now() - new Date(date)) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
};

export default function Navbar() {
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem("user") || "{}");

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const dropdownRef = useRef(null);

  const [searchText, setSearchText] = useState("");
  const [searchPreview, setSearchPreview] = useState(null);
  const [showPreview, setShowPreview] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const previewRef = useRef(null);

  useEffect(() => {
    if (searchText.trim().length < 2) {
      setSearchPreview(null);
      setSearchLoading(false);
      return;
    }
    setSearchLoading(true);
    const delayDebounce = setTimeout(async () => {
      try {
        const data = await api(`/api/search?q=${encodeURIComponent(searchText.trim())}&type=all`);
        setSearchPreview(data);
      } catch (err) {
        console.error("Navbar search error", err);
      } finally {
        setSearchLoading(false);
      }
    }, 400);
    return () => clearTimeout(delayDebounce);
  }, [searchText]);

  useEffect(() => {
    function handleClickOutsideSearch(event) {
      if (previewRef.current && !previewRef.current.contains(event.target)) {
        setShowPreview(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutsideSearch);
    return () => document.removeEventListener("mousedown", handleClickOutsideSearch);
  }, []);

  const handleSearchSubmit = (e) => {
    if (e.key === "Enter" && searchText.trim().length >= 2) {
      setShowPreview(false);
      setMobileSearchOpen(false);
      navigate(`/search?q=${encodeURIComponent(searchText.trim())}`);
    }
  };

  async function fetchUnreadCount() {
    try {
      const data = await api("/api/notifications/unread-count");
      setUnreadCount(data.count);
    } catch (err) {
      console.error("Failed to fetch unread count", err);
    }
  }

  async function fetchUnreadMessagesCount() {
    try {
      const data = await api("/api/conversations/unread-count");
      setUnreadMessagesCount(data.count);
    } catch (err) {
      console.error("Failed to fetch unread messages count", err);
    }
  }

  async function fetchNotifications() {
    setLoading(true);
    try {
      const data = await api("/api/notifications");
      setNotifications(data);
      const unread = data.filter(n => !n.isRead).length;
      setUnreadCount(unread);
    } catch (err) {
      console.error("Failed to fetch notifications", err);
    } finally {
      setLoading(false);
    }
  }

  // Fetch count on mount and set up lightweight polling every 15s
  useEffect(() => {
    fetchUnreadCount();
    fetchUnreadMessagesCount();

    const interval = setInterval(() => {
      fetchUnreadCount();
      fetchUnreadMessagesCount();
    }, 15000);

    return () => clearInterval(interval);
  }, []);

  // Set up socket listeners for real-time badge updates
  useEffect(() => {
    const socket = getSocket();
    if (socket) {
      const handleNewMessage = () => {
        fetchUnreadMessagesCount();
      };

      socket.on("new_message", handleNewMessage);

      return () => {
        socket.off("new_message", handleNewMessage);
      };
    }
  }, []);

  // Fetch detailed notifications when dropdown is opened
  useEffect(() => {
    if (isOpen) {
      fetchNotifications();
    }
  }, [isOpen]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function logout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
  }

  async function handleNotificationClick(n) {
    setIsOpen(false);
    try {
      if (!n.isRead) {
        await api(`/api/notifications/${n._id}/read`, { method: "PUT" });
        fetchUnreadCount();
      }
    } catch (err) {
      console.error("Failed to mark notification as read", err);
    }

    // Navigation
    if (n.type === "connection_request") {
      navigate("/network");
    } else if (n.type === "connection_accepted") {
      navigate(`/profile/${n.actor._id}`);
    } else if (n.type === "like" || n.type === "comment") {
      navigate("/");
    } else if (n.type === "job_application") {
      navigate("/jobs?tab=posts");
    } else if (n.type === "application_status") {
      navigate("/jobs?tab=applications");
    } else if (n.type === "project_like" || n.type === "project_comment") {
      navigate(`/projects/${n.relatedProject?._id || n.relatedProject}`);
    }
  }

  async function handleMarkAllRead(e) {
    e.stopPropagation();
    try {
      await api("/api/notifications/mark-all-read", { method: "PUT" });
      setUnreadCount(0);
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    } catch (err) {
      console.error("Failed to mark all as read", err);
    }
  }

  function getNotificationMessage(n) {
    const name = n.actor?.name || "Someone";
    switch (n.type) {
      case "connection_request":
        return <><strong>{name}</strong> sent you a connection request.</>;
      case "connection_accepted":
        return <><strong>{name}</strong> accepted your connection request.</>;
      case "like":
        return <><strong>{name}</strong> liked your post.</>;
      case "comment":
        return <><strong>{name}</strong> commented on your post.</>;
      case "job_application":
        return <><strong>{name}</strong> applied to your job post <strong>{n.relatedJob?.title || "opportunity"}</strong>.</>;
      case "application_status":
        return <><strong>{name}</strong> updated your application status for <strong>{n.relatedJob?.title || "opportunity"}</strong> to <strong>{n.metadata?.applicationStatus || "Reviewed"}</strong>.</>;
      case "project_like":
        return <><strong>{name}</strong> liked your project <strong>{n.relatedProject?.title || "project"}</strong>.</>;
      case "project_comment":
        return <><strong>{name}</strong> commented on your project <strong>{n.relatedProject?.title || "project"}</strong>.</>;
      default:
        return <>New activity from <strong>{name}</strong>.</>;
    }
  }

  return (
    <nav className="navbar">
      <div className="navInner">
        <NavLink className="brand" to="/"><span className="brandMark">P</span><span>ProConnect</span></NavLink>

        {/* Global Search Bar */}
        <div className={`navbarSearchContainer ${mobileSearchOpen ? "mobileOpen" : ""}`} ref={previewRef}>
          <div className="searchBarWrapper">
            <Icon name="search" size={17} className="searchIconPrefix" />
            <input
              type="text"
              placeholder="Search people, posts, projects, jobs..."
              value={searchText}
              onChange={e => { setSearchText(e.target.value); setShowPreview(true); }}
              onFocus={() => setShowPreview(true)}
              onKeyDown={handleSearchSubmit}
            />
            {searchText && (
              <button type="button" className="clearSearchBtn" onClick={() => setSearchText("")} aria-label="Clear Search">✕</button>
            )}
          </div>

          <button
            type="button"
            className="mobileSearchToggle"
            onClick={() => setMobileSearchOpen(!mobileSearchOpen)}
            title="Toggle search"
            aria-label="Toggle search"
          >
            <Icon name="search" size={20} />
          </button>

          {showPreview && searchText.trim().length >= 2 && (
            <div className="searchPreviewDropdown">
              {searchLoading ? (
                <div className="previewStatus">Searching...</div>
              ) : (
                <div className="previewResults">
                  {searchPreview?.people?.length > 0 && (
                    <div className="previewSection">
                      <span className="previewSectionTitle">People</span>
                      {searchPreview.people.slice(0, 3).map(p => (
                        <div key={p._id} className="previewItem" onClick={() => { setShowPreview(false); setMobileSearchOpen(false); navigate(`/profile/${p._id}?source=search`); }}>
                          <Avatar name={p.name} src={p.avatar} size="xs" />
                          <div className="previewItemMeta">
                            <strong>{p.name}</strong>
                            <span>{p.headline || "ProConnect member"}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {searchPreview?.projects?.length > 0 && (
                    <div className="previewSection">
                      <span className="previewSectionTitle">Projects</span>
                      {searchPreview.projects.slice(0, 2).map(proj => (
                        <div key={proj._id} className="previewItem" onClick={() => { setShowPreview(false); setMobileSearchOpen(false); navigate(`/projects/${proj._id}?source=search`); }}>
                          <Icon name="code" size={14} style={{ color: "#475569" }} />
                          <div className="previewItemMeta">
                            <strong>{proj.title}</strong>
                            <span>{proj.technologies?.slice(0, 3).join(", ")}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {searchPreview?.jobs?.length > 0 && (
                    <div className="previewSection">
                      <span className="previewSectionTitle">Jobs</span>
                      {searchPreview.jobs.slice(0, 2).map(j => (
                        <div key={j._id} className="previewItem" onClick={() => { setShowPreview(false); setMobileSearchOpen(false); navigate(`/jobs`); }}>
                          <Icon name="briefcase" size={14} style={{ color: "#475569" }} />
                          <div className="previewItemMeta">
                            <strong>{j.title}</strong>
                            <span>{j.company} · {j.location}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {searchPreview?.posts?.length > 0 && (
                    <div className="previewSection">
                      <span className="previewSectionTitle">Posts</span>
                      {searchPreview.posts.slice(0, 2).map(post => (
                        <div key={post._id} className="previewItem" onClick={() => { setShowPreview(false); setMobileSearchOpen(false); navigate(`/search?q=${encodeURIComponent(searchText.trim())}&type=posts`); }}>
                          <Icon name="message" size={14} style={{ color: "#475569" }} />
                          <div className="previewItemMeta">
                            <strong>{post.author?.name}</strong>
                            <span>{post.content.length > 50 ? post.content.substring(0, 50) + "..." : post.content}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div
                    className="seeAllResultsLink"
                    onClick={() => {
                      setShowPreview(false);
                      setMobileSearchOpen(false);
                      navigate(`/search?q=${encodeURIComponent(searchText.trim())}`);
                    }}
                  >
                    See all results for "{searchText.trim()}" →
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="navlinks">
          <NavLink to="/"><Icon name="home" size={18} /><span>Home</span></NavLink>
          {user.role === "admin" && (
            <NavLink to="/admin"><Icon name="shield" size={18} /><span>Admin</span></NavLink>
          )}
          <NavLink to="/network"><Icon name="network" size={18} /><span>My Network</span></NavLink>
          <NavLink to="/projects"><Icon name="folder" size={18} /><span>Projects</span></NavLink>
          <NavLink to="/jobs"><Icon name="briefcase" size={18} /><span>Jobs</span></NavLink>
          <NavLink to="/saved"><Icon name="bookmark" size={18} /><span>Saved</span></NavLink>
          <NavLink to="/profile"><Icon name="user" size={18} /><span>Profile</span></NavLink>

          <NavLink to="/messages" className="navIconContainer">
            <Icon name="message" size={18} />
            <span>Messages</span>
            {unreadMessagesCount > 0 && <span className="notificationBadge" style={{ right: "-2px" }}>{unreadMessagesCount}</span>}
          </NavLink>

          <div className="navIconContainer" ref={dropdownRef}>
            <button
              className="navIcon"
              onClick={() => setIsOpen(!isOpen)}
              title="Notifications"
              aria-label="Notifications"
            >
              <Icon name="bell" size={19} />
              {unreadCount > 0 && <span className="notificationBadge">{unreadCount}</span>}
            </button>

            {isOpen && (
              <div className="notificationsDropdown">
                <div className="notificationsHeader">
                  <h4>Notifications</h4>
                  {(unreadCount > 0 || notifications.some(n => !n.isRead)) && (
                    <button className="markAllReadBtn" onClick={handleMarkAllRead}>
                      Mark all as read
                    </button>
                  )}
                </div>

                <div className="notificationsList">
                  {loading ? (
                    <div className="notificationsEmpty"><p>Loading notifications...</p></div>
                  ) : notifications.length === 0 ? (
                    <div className="notificationsEmpty">
                      <h5>No notifications yet</h5>
                      <p>When people connect, like, or comment, they will appear here.</p>
                    </div>
                  ) : (
                    notifications.map(n => (
                      <div
                        key={n._id}
                        className={`notificationItem ${n.isRead ? "" : "unread"}`}
                        onClick={() => handleNotificationClick(n)}
                      >
                        <Avatar name={n.actor?.name} src={n.actor?.avatar} size="sm" />
                        <div className="notificationContent">
                          <p style={{ margin: 0 }}>{getNotificationMessage(n)}</p>
                          <div className="notificationMeta">
                            <span className="notificationTime">{relativeTime(n.createdAt)}</span>
                            {!n.isRead && <span className="unreadDot" />}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <button className="userChip" onClick={() => navigate("/profile")} title="Open profile"><Avatar name={user.name} size="sm" /></button>
          <button className="logoutButton" onClick={logout}><Icon name="logout" size={16} /> <span>Logout</span></button>
        </div>
      </div>
    </nav>
  );
}
