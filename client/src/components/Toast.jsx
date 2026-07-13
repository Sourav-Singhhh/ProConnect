import { useEffect } from "react";

export default function Toast({ message, kind = "success", onClose }) {
  useEffect(() => { if (!message) return; const timer = setTimeout(onClose, 4200); return () => clearTimeout(timer); }, [message, onClose]);
  if (!message) return null;
  return <div className={`toast toast-${kind}`} role="status"><span>{kind === "success" ? "✓" : "!"}</span><p>{message}</p><button onClick={onClose} aria-label="Dismiss notification">×</button></div>;
}
