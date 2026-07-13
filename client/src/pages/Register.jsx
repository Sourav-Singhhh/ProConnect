import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";

export default function Register() {
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function submit(e) {
    e.preventDefault(); setLoading(true); setError("");
    try {
      await api("/api/auth/register", { method: "POST", body: JSON.stringify(form) });
      navigate("/login");
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  return (
    <div className="authPage">
      <form className="authCard" onSubmit={submit}>
        <div className="logoMark">P</div><span className="authEyebrow">BUILD YOUR PROFESSIONAL PRESENCE</span>
        <h1>Join ProConnect</h1>
        <p className="muted">Build your network and share your work.</p>
        {error && <div className="error">{error}</div>}
        <label>Full name<input placeholder="Your full name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required /></label>
        <label>Email address<input type="email" placeholder="you@example.com" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} required /></label>
        <label>Password<input type="password" placeholder="At least 6 characters" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} required /></label>
        <button className="primary" disabled={loading}>{loading ? "Creating..." : "Create account"}</button>
        <p className="authSwitch">Already registered? <Link to="/login">Sign in</Link></p>
      </form>
    </div>
  );
}
