export default function Avatar({ name, src, size = "md", className = "" }) {
  return <span className={`avatar avatar-${size} ${className}`}>{src ? <img src={src} alt="" /> : (name?.trim()?.[0]?.toUpperCase() || "U")}</span>;
}
