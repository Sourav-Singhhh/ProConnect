import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";

export default function Login() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [suspension, setSuspension] = useState(() => {
    const msg = sessionStorage.getItem("suspensionMessage");
    sessionStorage.removeItem("suspensionMessage");
    return msg;
  });
  const navigate = useNavigate();

  async function submit(e) {
    e.preventDefault();
    setLoading(true); setError("");
    try {
      const data = await api("/api/auth/login", { method: "POST", body: JSON.stringify(form) });
      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));
      navigate("/");
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  return (
    <div className="authPage">
      <form className="authCard" onSubmit={submit}>
        <div className="logoMark">P</div><span className="authEyebrow">PROFESSIONAL NETWORK</span>
        <h1>Welcome back</h1>
        <p className="muted">Sign in to your professional network.</p>
        {suspension && <div className="error" style={{ background: "#fee2e2", color: "#991b1b", border: "1px solid #fecaca" }}>{suspension}</div>}
        {error && <div className="error">{error}</div>}
        <label>Email address<input type="email" placeholder="you@example.com" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required /></label>
        <label>Password<input type="password" placeholder="Your password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} required /></label>
        <button className="primary" disabled={loading}>{loading ? "Signing in..." : "Sign in"}</button>
        <p className="authSwitch">New to ProConnect? <Link to="/register">Create account</Link></p>
      </form>
    </div>
  );
}
