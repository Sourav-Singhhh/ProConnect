import { disconnectSocket } from "./socket";

// In production the Vite build injects VITE_API_URL (the Render backend URL).
// In development it is undefined, so paths stay relative and Vite's proxy handles them.
const API_BASE = import.meta.env.VITE_API_URL || "";

export async function api(path, options = {}) {
  const token = localStorage.getItem("token");
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });

  if (response.status === 401) {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    try {
      disconnectSocket();
    } catch (err) {
      console.error("Error disconnecting socket on 401:", err);
    }
    if (window.location.pathname !== "/login" && window.location.pathname !== "/register") {
      window.location.href = "/login";
    }
    throw new Error("Unauthorized");
  }

  if (response.status === 403) {
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const clone = response.clone();
      let body = null;
      try {
        body = await clone.json();
      } catch (err) {
        // Ignore json parse failures
      }

      if (body && body.code === "ACCOUNT_SUSPENDED") {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        try {
          disconnectSocket();
        } catch (err) {
          console.error("Error disconnecting socket on suspension:", err);
        }
        sessionStorage.setItem("suspensionMessage", body.message || "Your account has been suspended by an administrator.");
        if (window.location.pathname !== "/login") {
          window.location.href = "/login";
        }
        throw new Error(body.message || "Account suspended");
      }
    }
  }

  const type = response.headers.get("content-type") || "";
  const data = type.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) throw new Error(typeof data === "string" ? data : data.message || "Request failed");
  return data;
}

