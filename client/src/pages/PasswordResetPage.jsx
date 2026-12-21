import { useState } from "react";
import { Link } from "react-router-dom";

export default function PasswordResetPage() {
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [feedback, setFeedback] = useState({ message: "", success: false });
  const [loading, setLoading] = useState(false);

  const handleRequestCode = async (event) => {
    event.preventDefault();
    setFeedback({ message: "", success: false });

    try {
      setLoading(true);
      const response = await fetch("/api/auth/request-password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not request a reset code.");

      setOtpSent(true);
      if (data.developmentOtp) setOtp(data.developmentOtp);
      setFeedback({ message: data.message, success: true });
    } catch (error) {
      setFeedback({ message: error.message || "Could not request a reset code.", success: false });
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    setFeedback({ message: "", success: false });

    if (password.length < 8 || password.length > 128) {
      setFeedback({ message: "Password must be between 8 and 128 characters.", success: false });
      return;
    }
    if (password !== confirmPassword) {
      setFeedback({ message: "Passwords do not match.", success: false });
      return;
    }

    try {
      setLoading(true);
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp, password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not reset your password.");

      setCompleted(true);
      setFeedback({ message: data.message, success: true });
    } catch (error) {
      setFeedback({ message: error.message || "Could not reset your password.", success: false });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="storefront-shell">
      <nav className="topbar">
        <div className="topbar-inner">
          <div className="brand-block">
            <span className="brand-mark">🌿</span>
            <div>
              <p style={{ margin: 0, fontSize: "0.78rem", fontWeight: 800, letterSpacing: "0.2em", color: "#2e7d32", textTransform: "uppercase" }}>PureHarvest</p>
              <h1>Password reset</h1>
            </div>
          </div>
        </div>
      </nav>

      <main className="storefront-main" style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "70vh" }}>
        <section className="cart-card" style={{ width: "100%", maxWidth: 430, padding: "28px" }}>
          <div style={{ marginBottom: "18px" }}>
            <h2 className="section-title">Reset your password</h2>
            <p className="section-subtitle">We’ll send a one-time reset code to your account email.</p>
          </div>

          {feedback.message && (
            <div role="status" style={{ marginBottom: "12px", background: feedback.success ? "#e8f6e8" : "#fde8e8", color: feedback.success ? "#216e39" : "#b91c1c", padding: "10px 12px", borderRadius: "12px" }}>
              {feedback.message}
            </div>
          )}

          {completed ? (
            <Link to="/auth" className="primary-btn" style={{ display: "block", textAlign: "center", textDecoration: "none" }}>
              Return to sign in
            </Link>
          ) : !otpSent ? (
            <form onSubmit={handleRequestCode}>
              <label style={{ display: "block", marginBottom: "10px" }}>
                <span style={{ display: "block", marginBottom: "6px", fontWeight: 700 }}>Account email</span>
                <input
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "12px", border: "1px solid #dcd3c5" }}
                />
              </label>
              <button className="primary-btn" type="submit" style={{ width: "100%", marginTop: "6px" }} disabled={loading}>
                {loading ? "Sending code..." : "Send reset code"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetPassword}>
              <label style={{ display: "block", marginBottom: "10px" }}>
                <span style={{ display: "block", marginBottom: "6px", fontWeight: 700 }}>Reset code</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={otp}
                  onChange={(event) => setOtp(event.target.value.replace(/\D/g, ""))}
                  placeholder="Enter 6-digit code"
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "12px", border: "1px solid #dcd3c5" }}
                />
              </label>
              <label style={{ display: "block", marginBottom: "10px" }}>
                <span style={{ display: "block", marginBottom: "6px", fontWeight: 700 }}>New password</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "12px", border: "1px solid #dcd3c5" }}
                />
              </label>
              <label style={{ display: "block", marginBottom: "10px" }}>
                <span style={{ display: "block", marginBottom: "6px", fontWeight: 700 }}>Confirm new password</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: "12px", border: "1px solid #dcd3c5" }}
                />
              </label>
              <button className="primary-btn" type="submit" style={{ width: "100%", marginTop: "6px" }} disabled={loading}>
                {loading ? "Resetting password..." : "Reset password"}
              </button>
              <button
                type="button"
                onClick={() => { setOtpSent(false); setOtp(""); setFeedback({ message: "", success: false }); }}
                style={{ width: "100%", marginTop: "10px", border: "none", background: "none", color: "#2e7d32", fontWeight: 700, cursor: "pointer" }}
              >
                Use a different email
              </button>
            </form>
          )}

          {!completed && (
            <p style={{ margin: "18px 0 0", textAlign: "center" }}>
              <Link to="/auth">Back to sign in</Link>
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
