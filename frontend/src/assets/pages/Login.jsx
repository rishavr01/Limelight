
import React, { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff, LockKeyhole, Mail, ArrowRight, ShieldCheck } from "lucide-react";
import { useAuth } from "../../context/session";
import "./Login.css";

const year = new Date().getFullYear();

const WORKSPACES = [
  { id: "erp", label: "ERP Portal", description: "Business management system" },
  { id: "website", label: "Website Administrator", description: "Website management centre" },
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const workspace = searchParams.get("portal") === "website" ? "website" : "erp";
  const isWebsite = workspace === "website";

  const [form, setForm] = useState({
    email: "",
    password: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [recovery, setRecovery] = useState(false);

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!form.email.trim() || !form.password) {
      setError("Please enter your email and password.");
      return;
    }

    try {
      setLoading(true);
      await login(form.email.trim(), form.password, isWebsite);
      navigate(isWebsite ? "/store-admin" : "/erp", { replace: true });
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        "Login failed. Please check your credentials."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <a href="/" className="login-home-link">← Back to website</a>
      <section className="login-brand-panel">
        <div className="login-brand-content">
          <div className="login-logo">
            <div className="login-logo-mark">L</div>
            <div>
              <h2>LIMELIGHT</h2>
              <span>ADVERTISING & MARKETING NETWORK</span>
            </div>
          </div>

          <div className="login-brand-message">
            <span className="login-eyebrow">LIMELIGHT ONE PLATFORM</span>
            <h1>One platform.<br />Complete control.</h1>
            <p>
              Manage your workforce, advertising projects, inventory,
              operations and business performance from one central platform.
            </p>
          </div>

          <div className="login-security-note">
            <ShieldCheck size={18} />
            <span>Secure access for authorised team members</span>
          </div>
        </div>
      </section>

      <section className="login-form-panel">
        <div className="login-form-container">
          <div className="login-mobile-brand">
            <div className="login-logo-mark">L</div>
            <span>LIMELIGHT</span>
          </div>

          <div className="login-heading">
            <span>WELCOME BACK</span>
            <h2>{isWebsite ? "Website administrator sign in" : "ERP portal sign in"}</h2>
            <p>Choose your workspace and enter your registered credentials.</p>
          </div>

          <div className="login-workspace-switch" role="tablist" aria-label="Select workspace">
            {WORKSPACES.map((ws) => (
              <button
                key={ws.id}
                type="button"
                disabled={loading}
                role="tab"
                aria-selected={workspace === ws.id}
                className={`login-workspace-option${workspace === ws.id ? " active" : ""}`}
                onClick={() => {
                  navigate(ws.id === "website" ? "/login?portal=website" : "/login", { replace: true });
                  setError("");
                  setRecovery(false);
                }}
              >
                <span className="login-workspace-label">{ws.label}</span>
                <span className="login-workspace-desc">{ws.description}</span>
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="login-form">
            <div className="login-field">
              <label htmlFor="email">Email address</label>
              <div className="login-input-wrap">
                <Mail size={18} />
                <input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="name@company.com"
                  value={form.email}
                  onChange={handleChange}
                  autoComplete="username"
                  required
                />
              </div>
            </div>

            <div className="login-field">
              <label htmlFor="password">Password</label>
              <div className="login-input-wrap">
                <LockKeyhole size={18} />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={form.password}
                  onChange={handleChange}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {error && (
              <div className="login-error" role="alert">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="login-submit"
              disabled={loading}
            >
              {loading ? "Signing in..." : `Sign in to ${isWebsite ? "Website Administration" : "ERP"}`}
              {!loading && <ArrowRight size={18} />}
            </button>

            {recovery && (
              <div className="login-error" role="status">
                Password recovery is not available by email. Contact a Limelight administrator to reset your account.
              </div>
            )}

            <div className="login-footer-actions">
              <button
                type="button"
                className="login-forgot"
                onClick={() => setRecovery(!recovery)}
              >
                {recovery ? "Hide help" : "Forgot password?"}
              </button>
              <a href="/" className="login-back-link">← Back to website</a>
            </div>
          </form>

          <div className="login-footer">
            <ShieldCheck size={15} />
            <span>Your account is protected by secure authentication.</span>
          </div>

          <p className="login-copyright">
            © {year} LIMELIGHT Advertising & Marketing Network
          </p>
        </div>
      </section>
    </main>
  );
}
