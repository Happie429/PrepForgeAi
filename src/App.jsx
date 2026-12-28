
import { useState } from "react";
import Dashboard from "./Dashboard";
import "./App.css";
const API = import.meta.env.VITE_API_URL || "http://localhost:5000";

function App() {
  const [page, setPage] = useState("landing");
  const [isLogin, setIsLogin] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("prepforgeUser"));
    } catch {
      return null;
    }
  });

  const [token, setToken] = useState(
    localStorage.getItem("prepforgeToken")
  );

  const handleAuth = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      const endpoint = isLogin ? "login" : "register";

      const response = await fetch(`${API}/api/auth/${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          email,
          password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Something went wrong");
      }

      localStorage.setItem("prepforgeToken", data.token);
      localStorage.setItem("prepforgeUser", JSON.stringify(data.user));

      setToken(data.token);
      setUser(data.user);
      setPage("dashboard");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("prepforgeToken");
    localStorage.removeItem("prepforgeUser");
    setToken(null);
    setUser(null);
    setPage("landing");
  };

  if (token && user) {
    return (
      <div>
        <div className="auth-user-bar">
          <span>Welcome, {user.name}</span>
          <button onClick={handleLogout}>Logout</button>
        </div>
        <Dashboard />
      </div>
    );
  }

  if (page === "auth") {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h1>PrepForge AI</h1>
          <h2>{isLogin ? "Welcome Back!" : "Create Your Account"}</h2>
          <p>
            {isLogin
              ? "Login to continue your interview preparation."
              : "Register to start your interview preparation."}
          </p>

          <form onSubmit={handleAuth}>
            {!isLogin && (
              <input
                type="text"
                placeholder="Full Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            )}

            <input
              type="email"
              placeholder="Email Address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            {message && <p className="auth-message">{message}</p>}

            <button type="submit" disabled={loading}>
              {loading
                ? "Please wait..."
                : isLogin
                ? "Login"
                : "Create Account"}
            </button>
          </form>

          <p>
            {isLogin ? "Don't have an account?" : "Already have an account?"}
            <button
              className="auth-switch"
              onClick={() => {
                setIsLogin(!isLogin);
                setMessage("");
              }}
            >
              {isLogin ? "Register" : "Login"}
            </button>
          </p>

          <button
            className="auth-back"
            onClick={() => setPage("landing")}
          >
            ← Back to Home
          </button>
        </div>
      </div>
    );
  }

  
return (
  <div className="landing-page">

    <nav className="minimal-nav">
      <h2>✦ PrepForge<span>AI</span></h2>

      <div>
        <button className="login-btn" onClick={() => {
          setIsLogin(true);
          setPage("auth");
        }}>
          Login
        </button>

        <button className="start-btn" onClick={() => {
          setIsLogin(false);
          setPage("auth");
        }}>
          Get Started →
        </button>
      </div>
    </nav>

    <section className="minimal-hero">

      <div className="minimal-content">
        <span className="hero-label">
          ✦ THE FUTURE OF INTERVIEW PREPARATION
        </span>

        <h1>
          Prepare Smarter.
          <br />
          <span>Interview Better.</span>
          <br />
          Get Hired.
        </h1>

        <p>
          Your personal AI-powered interview partner.
          Practice, improve and build the confidence to
          land your dream job.
        </p>

        <div className="minimal-buttons">
          <button onClick={() => {
            setIsLogin(false);
            setPage("auth");
          }}>
            Start For Free →
          </button>

          <span>✦ AI Powered Preparation</span>
        </div>
      </div>

      <div className="minimal-visual">
        <div className="visual-glow"></div>

        <div className="mockup-card">
          <div className="mockup-header">
            <span>✦ PREPFORGE AI</span>
            <span>●●●</span>
          </div>

          <div className="mockup-content">
            <small>YOUR INTERVIEW JOURNEY</small>
            <h2>Welcome to your<br />next big opportunity.</h2>

            <div className="mockup-highlight">
              <span>✦</span>
              <div>
                <strong>AI Mock Interview</strong>
                <p>Your next interview starts here.</p>
              </div>
              <span>→</span>
            </div>

            <div className="mockup-grid">
              <div>
                <span>💻</span>
                <strong>Technical</strong>
              </div>
              <div>
                <span>🧠</span>
                <strong>Aptitude</strong>
              </div>
              <div>
                <span>📚</span>
                <strong>Verbal</strong>
              </div>
              <div>
                <span>🎙️</span>
                <strong>Voice AI</strong>
              </div>
            </div>

            <div className="mockup-bottom">
              <span>✦ Your progress. Your future.</span>
              <span>PREPFORGE</span>
            </div>
          </div>
        </div>

        <div className="visual-floating">
          ✨ Powered by AI
        </div>
      </div>

    </section>

    <footer className="minimal-footer">
      <span>✦ PrepForge AI</span>
      <span>© 2026 All rights reserved.</span>
    </footer>

  </div>
);

}

export default App;
