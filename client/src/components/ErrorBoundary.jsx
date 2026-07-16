import { Component } from "react";

/**
 * ErrorBoundary — production-grade React error boundary.
 *
 * Catches unhandled rendering errors anywhere in the component tree below
 * this boundary and renders a professional fallback UI instead of a blank
 * white screen.  Logs actionable diagnostics to the console.
 */
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
    this.handleReset = this.handleReset.bind(this);
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("[ErrorBoundary] Rendering error caught:", error);
    console.error("[ErrorBoundary] Component stack:", errorInfo.componentStack);
    this.setState({ errorInfo });
  }

  handleReset() {
    this.setState({ hasError: false, error: null, errorInfo: null });
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const isDev = import.meta.env.MODE === "development";

    return (
      <div style={styles.overlay}>
        <div style={styles.card}>
          <div style={styles.iconWrapper}>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="48"
              height="48"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#ef4444"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          </div>
          <h1 style={styles.heading}>Something went wrong</h1>
          <p style={styles.body}>
            An unexpected error occurred. Your data is safe. You can reload the
            page or return to the home screen.
          </p>
          <div style={styles.actions}>
            <button
              style={styles.primaryBtn}
              onClick={() => window.location.reload()}
              type="button"
            >
              Reload page
            </button>
            <button
              style={styles.secondaryBtn}
              onClick={() => { window.location.href = "/"; }}
              type="button"
            >
              Go to home
            </button>
          </div>
          {isDev && this.state.error && (
            <details style={styles.details}>
              <summary style={styles.summary}>Developer details</summary>
              <pre style={styles.pre}>
                {this.state.error.toString()}
                {this.state.errorInfo?.componentStack}
              </pre>
            </details>
          )}
        </div>
      </div>
    );
  }
}

const styles = {
  overlay: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0f172a",
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    padding: "24px",
    boxSizing: "border-box",
  },
  card: {
    background: "#1e293b",
    border: "1px solid #334155",
    borderRadius: "16px",
    padding: "48px 40px",
    maxWidth: "480px",
    width: "100%",
    textAlign: "center",
    boxShadow: "0 25px 50px -12px rgba(0,0,0,0.5)",
  },
  iconWrapper: { marginBottom: "24px" },
  heading: { color: "#f1f5f9", fontSize: "24px", fontWeight: 700, margin: "0 0 12px", lineHeight: 1.3 },
  body: { color: "#94a3b8", fontSize: "15px", lineHeight: 1.6, margin: "0 0 32px" },
  actions: { display: "flex", gap: "12px", justifyContent: "center", flexWrap: "wrap" },
  primaryBtn: {
    background: "linear-gradient(135deg, #6366f1, #8b5cf6)",
    color: "#fff",
    border: "none",
    borderRadius: "8px",
    padding: "10px 24px",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
  },
  secondaryBtn: {
    background: "transparent",
    color: "#94a3b8",
    border: "1px solid #334155",
    borderRadius: "8px",
    padding: "10px 24px",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
  },
  details: { marginTop: "32px", textAlign: "left" },
  summary: { color: "#64748b", fontSize: "13px", cursor: "pointer", userSelect: "none" },
  pre: {
    color: "#ef4444",
    fontSize: "12px",
    lineHeight: 1.5,
    marginTop: "12px",
    padding: "16px",
    background: "#0f172a",
    borderRadius: "8px",
    overflow: "auto",
    maxHeight: "200px",
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
  },
};

export default ErrorBoundary;
