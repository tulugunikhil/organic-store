import { useContext, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import AmbientScene from "../components/AmbientScene";
import PageMotion from "../components/PageMotion";

export default function AuthPage() {
  const { login } = useContext(AuthContext);
  const navigate = useNavigate();
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ email: "", phone: "", password: "", confirmPassword: "" });
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const googleButtonRef = useRef(null);
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const passwordStrength = [
    form.password.length >= 8,
    /[A-Z]/.test(form.password) && /[a-z]/.test(form.password),
    /\d/.test(form.password),
    /[^A-Za-z0-9]/.test(form.password),
  ].filter(Boolean).length;
  const registrationEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email);
  const registrationPhoneValid = form.phone.replace(/\D/g, "").length >= 7;
  const registrationProgress = Math.round(
    [
      registrationEmailValid,
      registrationPhoneValid,
      passwordStrength >= 2,
      Boolean(form.confirmPassword) && form.confirmPassword === form.password,
    ].filter(Boolean).length * 25,
  );

  const handleGoogleCredential = async ({ credential }) => {
    setError("");
    if (!credential) {
      setError("Google did not return a sign-in credential.");
      return;
    }

    try {
      setGoogleLoading(true);
      const response = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Google sign-in failed.");
      login({ token: data.token, ...data.user });
      navigate("/");
    } catch (err) {
      setError(err.message || "Google sign-in failed.");
    } finally {
      setGoogleLoading(false);
    }
  };

  useEffect(() => {
    if (mode !== "login" || otpSent || !googleClientId || !googleButtonRef.current) return undefined;

    let active = true;
    let script = document.querySelector('script[data-google-identity="true"]');
    if (!script) {
      script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.dataset.googleIdentity = "true";
      document.head.appendChild(script);
    }

    const renderGoogleButton = () => {
      if (!active || !window.google?.accounts?.id || !googleButtonRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: handleGoogleCredential,
      });
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: "continue_with",
        shape: "rectangular",
        width: 320,
      });
    };
    const handleScriptError = () => {
      if (active) setError("Could not load Google sign-in. Please try again.");
    };

    if (window.google?.accounts?.id) renderGoogleButton();
    else script.addEventListener("load", renderGoogleButton);
    script.addEventListener("error", handleScriptError);

    return () => {
      active = false;
      script.removeEventListener("load", renderGoogleButton);
      script.removeEventListener("error", handleScriptError);
      googleButtonRef.current?.replaceChildren();
    };
  }, [mode, otpSent, googleClientId]);

  const handleSellerShortcut = () => {
    navigate("/auth/seller");
  };

  const handleAdminShortcut = () => {
    navigate("/auth/admin");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (mode === "register") {
      if (!form.email || !form.phone || !form.password || !form.confirmPassword) {
        setError("Please fill in all fields.");
        return;
      }
      if (!registrationEmailValid) {
        setError("Enter a valid email address.");
        return;
      }
      if (!registrationPhoneValid) {
        setError("Enter a valid phone number.");
        return;
      }
      if (form.password.length < 8) {
        setError("Password must be at least 8 characters.");
        return;
      }
      if (form.password !== form.confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
      try {
        setLoading(true);
        const registerResponse = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: form.email.split("@")[0], email: form.email, phone: form.phone, password: form.password, role: "buyer" }),
        });
        const registerData = await registerResponse.json();
        if (!registerResponse.ok) throw new Error(registerData.message || "Registration failed");
        login({ token: registerData.token, email: registerData.user.email, phone: form.phone, name: registerData.user.name, role: "buyer" });
        navigate("/");
      } catch (err) {
        setError(err.message || "Registration failed");
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!form.email || !form.password) {
      setError("Email or mobile number and password are required.");
      return;
    }

    try {
      setLoading(true);
      const response = await fetch("/api/auth/buyer/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: form.email, password: form.password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Could not send OTP");
      setOtpSent(true);
      if (data.developmentOtp) setOtp(data.developmentOtp);
      setError(data.message || "OTP sent to your registered email address.");
    } catch (err) {
      setError(err.message || "Could not send OTP");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError("");
    if (!otp) {
      setError("Enter the OTP sent to your email.");
      return;
    }

    try {
      setLoading(true);
      const response = await fetch("/api/auth/buyer/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: form.email, otp }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "OTP verification failed");
      login({ token: data.token, email: data.user.email, phone: data.user.phone || "Not provided", name: data.user.name || form.email.split("@")[0], role: "buyer" });
      navigate("/");
    } catch (err) {
      setError(err.message || "OTP verification failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageMotion>
    <main className="auth-shell">
      <div className="auth-scene">
        <aside className="auth-visual">
          <div className="auth-visual-glow" />
          <AmbientScene
            variant="auth"
            className="auth-ambient-scene"
            progress={mode === "register" ? registrationProgress : 0}
          />
          <div className="auth-badge-row">
            <span className="auth-pill auth-pill-soft">Organic picks</span>
            <span className="auth-pill">Live now</span>
          </div>

          <div className="auth-visual-card">
            <div className="auth-visual-card-top">
              <span className="auth-mini-dot" />
              <span>PureHarvest</span>
            </div>

            <div className="auth-visual-image" role="img" aria-label="Fresh produce reel preview" />

            <div className="auth-visual-bottom">
              <div>
                <p className="auth-kicker">Fresh arrival</p>
                <h3>Farm-picked goodness</h3>
              </div>
              <button type="button" className="auth-cta">Shop now</button>
            </div>
          </div>

          <div className="auth-float-panel auth-float-panel-left">
            <strong>2.4k</strong>
            <span>happy shoppers</span>
          </div>

          <div className="auth-float-panel auth-float-panel-right">
            <strong>4.9/5</strong>
            <span>average rating</span>
          </div>
        </aside>

        <section className="auth-panel">
          <div className="auth-brand-row">
            <span className="brand-mark">🌿</span>
            <div>
              <p className="brand-subtitle">PureHarvest</p>
              <h1>Welcome</h1>
            </div>
          </div>

          <div className="auth-tab-row">
            <button type="button" className={mode === "login" ? "auth-tab active" : "auth-tab"} onClick={() => setMode("login")}>
              Sign in
            </button>
            <button type="button" className={mode === "register" ? "auth-tab active" : "auth-tab"} onClick={() => setMode("register")}>
              Register
            </button>
          </div>

          {mode === "register" && (
            <div
              className="registration-progress"
              role="progressbar"
              aria-label="Registration progress"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow={registrationProgress}
            >
              <span className="registration-progress-track">
                <span style={{ width: `${registrationProgress}%` }} />
              </span>
              <small>{registrationProgress}% complete</small>
            </div>
          )}

          <div key={`copy-${mode}`} className="auth-copy-block auth-mode-enter">
            <h2>{mode === "login" ? "Welcome back" : "Create your account"}</h2>
            <p>
              {mode === "login"
                ? "Sign in to continue your healthy routine with organic essentials."
                : "Join the farm-fresh marketplace and enjoy effortless weekly grocery shopping."}
            </p>
          </div>

          {error && (
            <div className={otpSent ? "auth-alert success" : "auth-alert error"}>
              {error}
            </div>
          )}

          {mode === "login" && otpSent ? (
            <form key="verify-otp" onSubmit={handleVerifyOtp} className="auth-form auth-mode-enter">
              <label className="auth-field">
                <span>Login OTP</span>
                <input type="text" inputMode="numeric" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} placeholder="Enter 6-digit OTP" />
              </label>
              <button className="primary-btn auth-submit" type="submit" disabled={loading}>
                {loading ? "Verifying..." : "Verify and continue"}
              </button>
              <button type="button" className="text-link" onClick={() => { setOtpSent(false); setOtp(""); setError(""); }}>
                Use a different email or mobile number
              </button>
            </form>
          ) : (
            <form key={`form-${mode}`} onSubmit={handleSubmit} className="auth-form auth-mode-enter">
              <label className="auth-field">
                <span>Email or mobile number</span>
                <input
                  type="text"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="you@example.com or +91 98765 43210"
                  aria-invalid={mode === "register" && Boolean(form.email) && !registrationEmailValid}
                />
                {mode === "register" && form.email && !registrationEmailValid && (
                  <small className="auth-field-feedback">Enter a valid email address.</small>
                )}
              </label>

              {mode === "register" && (
                <label className="auth-field">
                  <span>Phone number</span>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+91 98765 43210"
                    aria-invalid={Boolean(form.phone) && !registrationPhoneValid}
                  />
                  {form.phone && !registrationPhoneValid && (
                    <small className="auth-field-feedback">Enter at least 7 digits.</small>
                  )}
                </label>
              )}

              <label className="auth-field">
                <span>Password</span>
                <span className="auth-password-control">
                  <input
                    type={showPassword ? "text" : "password"}
                    minLength={mode === "register" ? 8 : undefined}
                    maxLength={mode === "register" ? 128 : undefined}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Enter your password"
                    aria-label="Password"
                  />
                  <button
                    type="button"
                    className="password-visibility-toggle"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </span>
                {mode === "register" && (
                  <span className="password-strength" aria-live="polite">
                    <span className="password-strength-track">
                      <span style={{ width: `${passwordStrength * 25}%` }} />
                    </span>
                    <small>
                      {form.password
                        ? ["Weak", "Fair", "Good", "Strong", "Excellent"][passwordStrength]
                        : "Use 8+ characters, mixed case, a number, and a symbol."}
                    </small>
                  </span>
                )}
              </label>

              {mode === "login" && (
                <Link to="/auth/reset-password" className="text-link" style={{ alignSelf: "flex-end" }}>
                  Forgot your password?
                </Link>
              )}

              {mode === "register" && (
                <label className="auth-field">
                  <span>Confirm password</span>
                  <span className="auth-password-control">
                    <input
                      type={showPassword ? "text" : "password"}
                      minLength={8}
                      maxLength={128}
                      value={form.confirmPassword}
                      onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                      placeholder="Re-enter your password"
                      aria-label="Confirm password"
                      aria-invalid={Boolean(form.confirmPassword) && form.confirmPassword !== form.password}
                    />
                    <button
                      type="button"
                      className="password-visibility-toggle"
                      onClick={() => setShowPassword((visible) => !visible)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </span>
                  {form.confirmPassword && form.confirmPassword !== form.password && (
                    <small className="auth-field-feedback">Passwords do not match.</small>
                  )}
                </label>
              )}

              <button className="primary-btn auth-submit" type="submit" disabled={loading}>
                {mode === "login"
                  ? (loading ? "Sending OTP..." : "Send login OTP")
                  : (loading ? "Creating account..." : "Create account")}
              </button>
            </form>
          )}

          {mode === "login" && !otpSent && (
            <div className="google-login-option">
              {googleClientId ? (
                <div ref={googleButtonRef} />
              ) : (
                <button
                  type="button"
                  className="google-login-fallback"
                  onClick={() => setError("Google sign-in requires VITE_GOOGLE_CLIENT_ID and GOOGLE_CLIENT_ID to be configured.")}
                >
                  Continue with Google
                </button>
              )}
              {googleLoading && <p role="status">Signing in with Google...</p>}
            </div>
          )}

          <div className="auth-divider"><span>or continue with</span></div>

          <div className="auth-quick-actions">
            <button type="button" className="auth-quick-btn" onClick={handleSellerShortcut}>Seller login</button>
            <button type="button" className="auth-quick-btn secondary" onClick={handleAdminShortcut}>Admin login</button>
          </div>

          <p className="auth-footer-text">
            {mode === "login" ? "New here?" : "Already have an account?"}{" "}
            <button type="button" className="text-link" onClick={() => setMode(mode === "login" ? "register" : "login")}>
              {mode === "login" ? "Create account" : "Sign in"}
            </button>
          </p>

          <Link to="/" className="auth-back-link">
            Back to shop
          </Link>
        </section>
      </div>
    </main>
    </PageMotion>
  );
}
