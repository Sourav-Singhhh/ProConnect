import { useEffect, useState } from "react";
import { api } from "../api";
import Icon from "../components/Icon";
import Toast from "../components/Toast";

export default function Analytics() {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [activeTab, setActiveTab] = useState("profileViews"); // profileViews, searchAppearances, projectViews

    const fetchAnalytics = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await api("/api/analytics/overview");
            setData(res);
        } catch (err) {
            setError(err.message || "Failed to load analytics overview.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAnalytics();
    }, []);

    if (loading) {
        return (
            <div className="loadingCardcentered" style={{ maxWidth: "800px", margin: "40px auto", textAlign: "center", padding: "40px" }}>
                <p className="muted" style={{ fontSize: "16px" }}>Analyzing visibility and professional engagement insights...</p>
                <div className="skeleton" style={{ height: "140px", borderRadius: "16px", marginTop: "24px" }} />
                <div className="skeleton" style={{ height: "300px", borderRadius: "16px", marginTop: "20px" }} />
            </div>
        );
    }

    if (error) {
        return (
            <div className="card centered" style={{ maxWidth: "500px", margin: "80px auto", padding: "32px", textAlign: "center" }}>
                <div className="emptyIcon" style={{ background: "#fff1f2", color: "#e11d48", width: "54px", height: "54px", borderRadius: "16px", margin: "0 auto 16px" }}>
                    <Icon name="x" size={24} />
                </div>
                <h3>Failed to load analytics</h3>
                <p className="muted small" style={{ margin: "8px 0 20px" }}>{error}</p>
                <button className="primary" onClick={fetchAnalytics}>
                    <Icon name="refresh" size={16} /> Retry Fetch
                </button>
            </div>
        );
    }

    if (!data) return null;

    const { summary, trends, topProjects, engagementBreakdown } = data;

    // Check if there is absolutely no analytics activity (everything zero)
    const isAllZero = 
        summary.profileViews === 0 &&
        summary.searchAppearances === 0 &&
        summary.projectViews === 0 &&
        summary.totalEngagement === 0;

    const activeTrendData = 
        activeTab === "profileViews" ? trends.profileViews :
        activeTab === "searchAppearances" ? trends.searchAppearances :
        trends.projectViews;

    // Calculate path for custom SVG trend chart
    const maxVal = Math.max(...activeTrendData.map(d => d.count), 5);
    const chartHeight = 160;
    const chartWidth = 720;
    const pointsCount = activeTrendData.length;

    const getSvgPoints = () => {
        return activeTrendData.map((d, index) => {
            const x = (index / (pointsCount - 1)) * chartWidth;
            const y = chartHeight - (d.count / maxVal) * (chartHeight - 40) - 20; // 20px padding top/bottom
            return { x, y, date: d.date, count: d.count };
        });
    };

    const svgPoints = getSvgPoints();
    const linePath = svgPoints.map(p => `${p.x},${p.y}`).join(" ");
    const areaPath = `0,${chartHeight} ${linePath} ${chartWidth},${chartHeight}`;

    const renderChangeBadge = (changeVal) => {
        const isPositive = changeVal > 0;
        const isNegative = changeVal < 0;
        
        let color = "#64748b";
        let bg = "#f1f5f9";
        let text = `${changeVal}%`;

        if (isPositive) {
            color = "#16a34a";
            bg = "#dcfce7";
            text = `+${changeVal}%`;
        } else if (isNegative) {
            color = "#dc2626";
            bg = "#fee2e2";
            text = `${changeVal}%`;
        }

        return (
            <span style={{ 
                color, 
                background: bg, 
                padding: "3px 8px", 
                borderRadius: "99px", 
                fontSize: "11px", 
                fontWeight: "700",
                marginLeft: "8px",
                display: "inline-block",
                verticalAlign: "middle"
            }}>
                {text} vs previous 30d
            </span>
        );
    };

    return (
        <div style={{ maxWidth: "1000px", margin: "0 auto", padding: "0 16px" }}>
            <div className="sectionHead" style={{ marginBottom: "24px" }}>
                <span className="eyebrow">DASHBOARD INSIGHTS</span>
                <h1 style={{ margin: "6px 0 4px", fontSize: "28px" }}>Professional Analytics</h1>
                <p className="muted" style={{ margin: 0, fontSize: "14px" }}>
                    Understand your visibility and professional engagement across the ProConnect platform.
                </p>
            </div>

            {isAllZero ? (
                <div className="card empty" style={{ padding: "56px 24px", textAlign: "center", borderRadius: "16px" }}>
                    <div className="emptyIcon" style={{ width: "56px", height: "56px", borderRadius: "16px", background: "#f1f5f9", color: "#2454d8", display: "grid", placeItems: "center", margin: "0 auto 16px" }}>
                        <Icon name="sparkles" size={24} />
                    </div>
                    <h3 style={{ margin: "0 0 8px 0" }}>Your professional insights will appear here</h3>
                    <p className="muted small" style={{ maxWidth: "420px", margin: "0 auto 24px", lineHeight: "1.5" }}>
                        Profile views, search appearances and project engagement will be tracked as professionals discover your work.
                    </p>
                    <button className="primary" onClick={fetchAnalytics} style={{ padding: "9px 16px" }}>
                        <Icon name="refresh" size={14} /> Refresh Dashboard
                    </button>
                </div>
            ) : (
                <div style={{ display: "grid", gap: "24px" }}>
                    {/* Summary Cards */}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px" }}>
                        <div className="card" style={{ padding: "20px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", color: "#64748b", fontSize: "12px", fontWeight: "600", textTransform: "uppercase" }}>
                                <span>Profile Views</span>
                                <Icon name="user" size={16} />
                            </div>
                            <div style={{ margin: "12px 0 8px" }}>
                                <strong style={{ fontSize: "26px", color: "#0f172a" }}>{summary.profileViews}</strong>
                                {renderChangeBadge(summary.profileViewsChange)}
                            </div>
                            <p className="muted small" style={{ margin: 0 }}>Views in the last 30 days</p>
                        </div>

                        <div className="card" style={{ padding: "20px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", color: "#64748b", fontSize: "12px", fontWeight: "600", textTransform: "uppercase" }}>
                                <span>Search Appearances</span>
                                <Icon name="search" size={16} />
                            </div>
                            <div style={{ margin: "12px 0 8px" }}>
                                <strong style={{ fontSize: "26px", color: "#0f172a" }}>{summary.searchAppearances}</strong>
                                {renderChangeBadge(summary.searchAppearancesChange)}
                            </div>
                            <p className="muted small" style={{ margin: 0 }}>Appearances in search results</p>
                        </div>

                        <div className="card" style={{ padding: "20px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", color: "#64748b", fontSize: "12px", fontWeight: "600", textTransform: "uppercase" }}>
                                <span>Project Views</span>
                                <Icon name="code" size={16} />
                            </div>
                            <div style={{ margin: "12px 0 8px" }}>
                                <strong style={{ fontSize: "26px", color: "#0f172a" }}>{summary.projectViews}</strong>
                                {renderChangeBadge(summary.projectViewsChange)}
                            </div>
                            <p className="muted small" style={{ margin: 0 }}>Views across your projects</p>
                        </div>

                        <div className="card" style={{ padding: "20px", borderRadius: "12px", border: "1px solid #e2e8f0" }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", color: "#64748b", fontSize: "12px", fontWeight: "600", textTransform: "uppercase" }}>
                                <span>Total Engagement</span>
                                <Icon name="heart" size={16} />
                            </div>
                            <div style={{ margin: "12px 0 8px" }}>
                                <strong style={{ fontSize: "26px", color: "#0f172a" }}>{summary.totalEngagement}</strong>
                            </div>
                            <p className="muted small" style={{ margin: 0 }}>Lifetime likes and comments</p>
                        </div>
                    </div>

                    {/* Trend Visualization Card */}
                    <div className="card" style={{ padding: "24px", borderRadius: "12px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "20px" }}>
                            <div>
                                <h3 style={{ margin: "0 0 4px 0", fontSize: "16px" }}>Visibility & Reach</h3>
                                <p className="muted small" style={{ margin: 0 }}>Daily trends over the past 30 days</p>
                            </div>
                            <div className="networkTabs" style={{ margin: 0, padding: 0 }}>
                                <button className={activeTab === "profileViews" ? "active" : ""} onClick={() => setActiveTab("profileViews")}>Profile Views</button>
                                <button className={activeTab === "searchAppearances" ? "active" : ""} onClick={() => setActiveTab("searchAppearances")}>Search Appearances</button>
                                <button className={activeTab === "projectViews" ? "active" : ""} onClick={() => setActiveTab("projectViews")}>Project Views</button>
                            </div>
                        </div>

                        {/* Custom SVG Line Chart */}
                        <div style={{ position: "relative", width: "100%", overflowX: "auto" }}>
                            <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} style={{ width: "100%", height: "200px", minWidth: "500px", display: "block" }}>
                                <defs>
                                    <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="#2454d8" stopOpacity="0.22" />
                                        <stop offset="100%" stopColor="#2454d8" stopOpacity="0.00" />
                                    </linearGradient>
                                </defs>
                                
                                {/* Grid lines */}
                                <line x1="0" y1={chartHeight - 20} x2={chartWidth} y2={chartHeight - 20} stroke="#f1f5f9" strokeWidth="1.5" />
                                <line x1="0" y1={chartHeight / 2} x2={chartWidth} y2={chartHeight / 2} stroke="#f8fafc" strokeWidth="1" strokeDasharray="4 4" />
                                <line x1="0" y1="20" x2={chartWidth} y2="20" stroke="#f8fafc" strokeWidth="1" strokeDasharray="4 4" />

                                {/* Filled gradient underlay */}
                                <path d={`M ${areaPath} Z`} fill="url(#chartGradient)" />

                                {/* Trend line */}
                                <polyline fill="none" stroke="#2454d8" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={linePath} />

                                {/* Dots on the path */}
                                {svgPoints.map((p, idx) => (
                                    (idx === 0 || idx === pointsCount - 1 || p.count > 0) && (
                                        <g key={idx}>
                                            <circle cx={p.x} cy={p.y} r="5" fill="#fff" stroke="#2454d8" strokeWidth="2.5" style={{ transition: "r 0.15s ease" }} />
                                            {/* Minimal Tooltip for non-zero peaks */}
                                            {p.count > 0 && (
                                                <text x={p.x} y={p.y - 9} textAnchor="middle" style={{ fontSize: "9px", fontWeight: "700", fill: "#2454d8", fontFamily: "sans-serif" }}>
                                                    {p.count}
                                                </text>
                                            )}
                                        </g>
                                    )
                                ))}
                            </svg>

                            <div style={{ display: "flex", justifyContent: "space-between", marginTop: "8px", fontSize: "11px", color: "#64748b", borderTop: "1px solid #f1f5f9", paddingTop: "8px" }}>
                                <span>{activeTrendData[0]?.date}</span>
                                <span>{activeTrendData[Math.floor(pointsCount / 2)]?.date}</span>
                                <span>{activeTrendData[pointsCount - 1]?.date}</span>
                            </div>
                        </div>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px", alignItems: "start" }}>
                        {/* Top Performing Projects */}
                        <div className="card" style={{ padding: "20px", borderRadius: "12px", minHeight: "330px" }}>
                            <div style={{ marginBottom: "16px" }}>
                                <h3 style={{ margin: "0 0 4px 0", fontSize: "16px" }}>Top Performing Projects</h3>
                                <p className="muted small" style={{ margin: 0 }}>Ranked by Blended Project Visibility + Lifetime Engagement Score</p>
                            </div>

                            {!topProjects || topProjects.length === 0 ? (
                                <div style={{ textAlign: "center", padding: "40px 16px" }}>
                                    <p className="muted small">No projects created yet.</p>
                                    <a href="/projects" className="textLink small">Create project</a>
                                </div>
                            ) : (
                                <div style={{ display: "grid", gap: "12px" }}>
                                    {topProjects.map((p, idx) => (
                                        <div key={p._id} style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px", borderRadius: "8px", border: "1px solid #edf2f7", background: "#fcfdff" }}>
                                            <div style={{ width: "24px", height: "24px", borderRadius: "50%", background: idx === 0 ? "#fef3c7" : "#f1f5f9", color: idx === 0 ? "#d97706" : "#64748b", fontWeight: "700", display: "grid", placeItems: "center", fontSize: "12px" }}>
                                                {idx + 1}
                                            </div>
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <strong style={{ display: "block", fontSize: "13px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                                    <a href={`/projects/${p._id}`} className="textLink">{p.title}</a>
                                                </strong>
                                                <span className="muted" style={{ fontSize: "11px" }}>
                                                    {p.views} views • {p.likes} likes • {p.comments} comments
                                                </span>
                                            </div>
                                            <div style={{ textAlign: "right" }}>
                                                <span style={{ fontSize: "12px", fontWeight: "800", color: "#2454d8", block: "block" }}>{p.engagementScore}</span>
                                                <span className="muted" style={{ fontSize: "9px", display: "block", textTransform: "uppercase", letterSpacing: "0.5px" }}>Blended Score</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Engagement Breakdown Grid */}
                        <div className="card" style={{ padding: "20px", borderRadius: "12px", minHeight: "330px" }}>
                            <div style={{ marginBottom: "20px" }}>
                                <h3 style={{ margin: "0 0 4px 0", fontSize: "16px" }}>Engagement Breakdown</h3>
                                <p className="muted small" style={{ margin: 0 }}>Lifetime interaction distribution of your content</p>
                            </div>

                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
                                <div style={{ padding: "16px", borderRadius: "10px", background: "#f8fafc", border: "1px solid #f1f5f9" }}>
                                    <div style={{ display: "flex", gap: "8px", alignItems: "center", color: "#64748b", fontSize: "12px", fontWeight: "600", marginBottom: "8px" }}>
                                        <Icon name="heart" size={14} style={{ color: "#e11d48" }} /> Post Likes
                                    </div>
                                    <strong style={{ fontSize: "20px", color: "#0f172a" }}>{engagementBreakdown.postLikes}</strong>
                                </div>

                                <div style={{ padding: "16px", borderRadius: "10px", background: "#f8fafc", border: "1px solid #f1f5f9" }}>
                                    <div style={{ display: "flex", gap: "8px", alignItems: "center", color: "#64748b", fontSize: "12px", fontWeight: "600", marginBottom: "8px" }}>
                                        <Icon name="comment" size={14} style={{ color: "#2454d8" }} /> Post Comments
                                    </div>
                                    <strong style={{ fontSize: "20px", color: "#0f172a" }}>{engagementBreakdown.postComments}</strong>
                                </div>

                                <div style={{ padding: "16px", borderRadius: "10px", background: "#f8fafc", border: "1px solid #f1f5f9" }}>
                                    <div style={{ display: "flex", gap: "8px", alignItems: "center", color: "#64748b", fontSize: "12px", fontWeight: "600", marginBottom: "8px" }}>
                                        <Icon name="heart" size={14} style={{ color: "#e11d48" }} /> Project Likes
                                    </div>
                                    <strong style={{ fontSize: "20px", color: "#0f172a" }}>{engagementBreakdown.projectLikes}</strong>
                                </div>

                                <div style={{ padding: "16px", borderRadius: "10px", background: "#f8fafc", border: "1px solid #f1f5f9" }}>
                                    <div style={{ display: "flex", gap: "8px", alignItems: "center", color: "#64748b", fontSize: "12px", fontWeight: "600", marginBottom: "8px" }}>
                                        <Icon name="comment" size={14} style={{ color: "#2454d8" }} /> Project Comments
                                    </div>
                                    <strong style={{ fontSize: "20px", color: "#0f172a" }}>{engagementBreakdown.projectComments}</strong>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
