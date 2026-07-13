import { NavLink, useNavigate } from "react-router-dom";
import Avatar from "./Avatar";
import Icon from "./Icon";

export default function Navbar() {
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem("user") || "{}");

  function logout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
  }

  return (
    <nav className="navbar">
      <div className="navInner">
        <NavLink className="brand" to="/"><span className="brandMark">P</span><span>ProConnect</span></NavLink>
        <div className="navlinks">
          <NavLink to="/"><Icon name="home" size={18} /><span>Home</span></NavLink>
          <NavLink to="/network"><Icon name="network" size={18} /><span>My Network</span></NavLink>
          <NavLink to="/profile"><Icon name="user" size={18} /><span>Profile</span></NavLink>
          <button className="navIcon" title="Notifications coming soon" aria-label="Notifications"><Icon name="bell" size={19} /></button>
          <button className="userChip" onClick={() => navigate("/profile")} title="Open profile"><Avatar name={user.name} size="sm" /></button>
          <button className="logoutButton" onClick={logout}><Icon name="logout" size={16} /> <span>Logout</span></button>
        </div>
      </div>
    </nav>
  );
}
