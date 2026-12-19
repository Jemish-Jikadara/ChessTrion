import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import api from "../api/axios";

const AdminPanel = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("reports");
  const [reports, setReports] = useState([]);
  const [users, setUsers] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [actionLoading, setActionLoading] = useState(null);
  const [suspendDays, setSuspendDays] = useState(7);
  const [suspendReason, setSuspendReason] = useState("");
  const [showActionModal, setShowActionModal] = useState(null);

  const fetchStats = async () => {
    try {
      const res = await api.get("/api/admin/stats");
      setStats(res.data.stats);
    } catch (err) {
      console.error("Stats error:", err);
    }
  };

  const fetchReports = async (status = "pending") => {
    try {
      const res = await api.get(`/api/admin/reports?status=${status}`);
      setReports(res.data.reports || []);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load reports");
    } finally {
      setLoading(false);
    }
  };

  const fetchUsers = async (q = "") => {
    try {
      const res = await api.get(`/api/admin/users?search=${encodeURIComponent(q)}`);
      setUsers(res.data.users || []);
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load users");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  useEffect(() => {
    setLoading(true);
    setError("");
    if (activeTab === "reports") fetchReports("pending");
    else fetchUsers(search);
  }, [activeTab]);

  const handleSearch = (e) => {
    e.preventDefault();
    fetchUsers(search);
  };

  const handleSuspend = async (userId) => {
    setActionLoading(userId);
    try {
      await api.post(`/api/admin/users/${userId}/suspend`, {
        days: suspendDays,
        reason: suspendReason,
      });
      setShowActionModal(null);
      setSuspendReason("");
      await fetchUsers(search);
      await fetchStats();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to suspend");
    } finally {
      setActionLoading(null);
    }
  };

  const handleBan = async (userId) => {
    setActionLoading(userId);
    try {
      await api.post(`/api/admin/users/${userId}/ban`, {
        reason: suspendReason || "Violation of rules",
      });
      setShowActionModal(null);
      setSuspendReason("");
      await fetchUsers(search);
      await fetchStats();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to ban");
    } finally {
      setActionLoading(null);
    }
  };

  const handleUnsuspend = async (userId) => {
    setActionLoading(userId);
    try {
      await api.post(`/api/admin/users/${userId}/unsuspend`);
      await fetchUsers(search);
      await fetchStats();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to unsuspend");
    } finally {
      setActionLoading(null);
    }
  };

  const handleUnban = async (userId) => {
    setActionLoading(userId);
    try {
      await api.post(`/api/admin/users/${userId}/unban`);
      await fetchUsers(search);
      await fetchStats();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to unban");
    } finally {
      setActionLoading(null);
    }
  };

  const handleDismissReport = async (reportId) => {
    setActionLoading(reportId);
    try {
      await api.post(`/api/admin/reports/${reportId}/dismiss`);
      await fetchReports("pending");
      await fetchStats();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to dismiss");
    } finally {
      setActionLoading(null);
    }
  };
    const handleMakeAdmin = async (userId) => {
    setActionLoading(userId);
    try {
      await api.post(`/api/admin/users/${userId}/make-admin`);
      await fetchUsers(search);
      await fetchStats();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to make admin");
    } finally {
      setActionLoading(null);
    }
  };

  const handleRemoveAdmin = async (userId) => {
    setActionLoading(userId);
    try {
      await api.post(`/api/admin/users/${userId}/remove-admin`);
      await fetchUsers(search);
      await fetchStats();
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to remove admin");
    } finally {
      setActionLoading(null);
    }
  };

  // Non-admin block
  if (user?.role !== "admin") {
    return (
      <div style={{
        minHeight: "100vh",
        background: "#050510",
        color: "#e8f4ff",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        textAlign: "center",
        fontFamily: "Inter, sans-serif",
      }}>
        <div>
          <h1 style={{ color: "#ff6bb0", fontFamily: "Orbitron, sans-serif" }}>
            Access Denied
          </h1>
          <p style={{ color: "#7d8ba8", marginTop: "12px" }}>
            You don't have permission to access the admin panel.
          </p>
          <Link to="/" style={{ color: "#00e5ff", marginTop: "20px", display: "inline-block" }}>
            ← Back to Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      minHeight: "100vh",
      background: "#050510",
      color: "#e8f4ff",
      fontFamily: "Inter, sans-serif",
      padding: "40px 24px",
    }}>
      <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
        {/* Header */}
        <div style={{ marginBottom: "32px" }}>
          <Link to="/" style={{ color: "#00e5ff", textDecoration: "none", fontSize: "13px" }}>
            ← Back to Home
          </Link>
          <h1 style={{
            fontFamily: "Orbitron, sans-serif",
            fontSize: "2rem",
            margin: "16px 0 8px",
            textTransform: "uppercase",
            color: "#fff",
          }}>
            Admin Panel
          </h1>
          <p style={{ color: "#7d8ba8", fontSize: "14px" }}>
            Manage reports and users
          </p>
        </div>

        {/* Stats */}
        {stats && (
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
            gap: "12px",
            marginBottom: "32px",
          }}>
            {[
              { label: "Pending Reports", value: stats.pendingReports, color: "#ff6bb0" },
              { label: "Total Reports", value: stats.totalReports, color: "#00e5ff" },
              { label: "Total Users", value: stats.totalUsers, color: "#b6ff3c" },
              { label: "Suspended", value: stats.suspendedUsers, color: "#fbbf24" },
              { label: "Banned", value: stats.bannedUsers, color: "#ff2d95" },
            ].map((s) => (
              <div key={s.label} style={{
                background: "#08081a",
                border: "1px solid rgba(0,229,255,.28)",
                borderRadius: "8px",
                padding: "16px",
                textAlign: "center",
              }}>
                <div style={{
                  fontFamily: "Orbitron, sans-serif",
                  fontSize: "24px",
                  fontWeight: 800,
                  color: s.color,
                }}>
                  {s.value}
                </div>
                <div style={{ color: "#7d8ba8", fontSize: "11px", marginTop: "6px", letterSpacing: ".1em", textTransform: "uppercase" }}>
                  {s.label}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Tabs */}
        <div style={{ display: "flex", gap: "8px", marginBottom: "24px" }}>
          {[
            { id: "reports", label: "Reports" },
            { id: "users", label: "Users" },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              style={{
                padding: "10px 20px",
                background: activeTab === t.id ? "rgba(0,229,255,.15)" : "rgba(0,229,255,.04)",
                border: `1px solid ${activeTab === t.id ? "#00e5ff" : "rgba(0,229,255,.25)"}`,
                borderRadius: "6px",
                color: activeTab === t.id ? "#00e5ff" : "#7d8ba8",
                fontFamily: "Chakra Petch, sans-serif",
                fontSize: "12px",
                fontWeight: 700,
                letterSpacing: ".14em",
                textTransform: "uppercase",
                cursor: "pointer",
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {error && (
          <div style={{
            padding: "12px 16px",
            background: "rgba(255,45,149,.1)",
            border: "1px solid rgba(255,45,149,.4)",
            borderRadius: "6px",
            color: "#ff6bb0",
            marginBottom: "16px",
          }}>
            {error}
          </div>
        )}

        {/* Reports tab */}
        {activeTab === "reports" && (
          <div>
            {loading ? (
              <p style={{ color: "#7d8ba8" }}>Loading reports...</p>
            ) : reports.length === 0 ? (
              <p style={{ color: "#7d8ba8", textAlign: "center", padding: "40px" }}>
                No pending reports. 🎉
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                {reports.map((report) => (
                  <div key={report._id} style={{
                    background: "#08081a",
                    border: "1px solid rgba(0,229,255,.25)",
                    borderRadius: "8px",
                    padding: "20px",
                  }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "12px", flexWrap: "wrap", gap: "8px" }}>
                      <div>
                        <span style={{ color: "#ff6bb0", fontWeight: 700, fontSize: "13px" }}>
                          {report.reportedBy?.username || "Unknown"}
                        </span>
                        <span style={{ color: "#7d8ba8", margin: "0 8px" }}>reported</span>
                        <span style={{ color: "#00e5ff", fontWeight: 700, fontSize: "13px" }}>
                          {report.reportedUser?.username || "Unknown"}
                        </span>
                      </div>
                      <span style={{
                        fontFamily: "Chakra Petch, sans-serif",
                        fontSize: "10px",
                        color: "#fbbf24",
                        letterSpacing: ".1em",
                        textTransform: "uppercase",
                      }}>
                        {report.reason}
                      </span>
                    </div>
                    {report.description && (
                      <p style={{ color: "#b8c6dd", fontSize: "13px", marginBottom: "12px", fontStyle: "italic" }}>
                        "{report.description}"
                      </p>
                    )}
                    <div style={{ color: "#5a6684", fontSize: "11px", marginBottom: "16px" }}>
                      {new Date(report.createdAt).toLocaleString()}
                      {report.gameId && ` • Game: ${report.gameId}`}
                    </div>
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                      <button
                        onClick={() => setShowActionModal({ type: "suspend", userId: report.reportedUser?._id, username: report.reportedUser?.username })}
                        disabled={actionLoading === report._id}
                        style={{
                          padding: "8px 16px",
                          background: "rgba(251,191,36,.1)",
                          border: "1px solid rgba(251,191,36,.4)",
                          borderRadius: "4px",
                          color: "#fbbf24",
                          cursor: "pointer",
                          fontSize: "11px",
                          fontFamily: "Chakra Petch, sans-serif",
                          fontWeight: 700,
                          letterSpacing: ".1em",
                          textTransform: "uppercase",
                        }}
                      >
                        ⚠ Suspend
                      </button>
                      <button
                        onClick={() => setShowActionModal({ type: "ban", userId: report.reportedUser?._id, username: report.reportedUser?.username })}
                        disabled={actionLoading === report._id}
                        style={{
                          padding: "8px 16px",
                          background: "rgba(255,45,149,.1)",
                          border: "1px solid rgba(255,45,149,.4)",
                          borderRadius: "4px",
                          color: "#ff6bb0",
                          cursor: "pointer",
                          fontSize: "11px",
                          fontFamily: "Chakra Petch, sans-serif",
                          fontWeight: 700,
                          letterSpacing: ".1em",
                          textTransform: "uppercase",
                        }}
                      >
                        🚫 Ban
                      </button>
                      <button
                        onClick={() => handleDismissReport(report._id)}
                        disabled={actionLoading === report._id}
                        style={{
                          padding: "8px 16px",
                          background: "rgba(0,229,255,.06)",
                          border: "1px solid rgba(0,229,255,.3)",
                          borderRadius: "4px",
                          color: "#00e5ff",
                          cursor: "pointer",
                          fontSize: "11px",
                          fontFamily: "Chakra Petch, sans-serif",
                          fontWeight: 700,
                          letterSpacing: ".1em",
                          textTransform: "uppercase",
                        }}
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Users tab */}
        {activeTab === "users" && (
          <div>
            <form onSubmit={handleSearch} style={{ display: "flex", gap: "8px", marginBottom: "20px" }}>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by username or email..."
                style={{
                  flex: 1,
                  padding: "10px 14px",
                  background: "rgba(0,229,255,.04)",
                  border: "1px solid rgba(0,229,255,.3)",
                  borderRadius: "6px",
                  color: "#fff",
                  fontSize: "13px",
                  outline: "none",
                }}
              />
              <button type="submit" style={{
                padding: "10px 20px",
                background: "linear-gradient(90deg, #00e5ff, #a8f8ff)",
                border: "none",
                borderRadius: "6px",
                color: "#050510",
                fontWeight: 700,
                fontSize: "12px",
                letterSpacing: ".1em",
                textTransform: "uppercase",
                cursor: "pointer",
              }}>
                Search
              </button>
            </form>

            {loading ? (
              <p style={{ color: "#7d8ba8" }}>Loading users...</p>
            ) : users.length === 0 ? (
              <p style={{ color: "#7d8ba8", textAlign: "center", padding: "40px" }}>
                No users found.
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {users.map((u) => (
                  <div key={u._id} style={{
                    background: "#08081a",
                    border: "1px solid rgba(0,229,255,.2)",
                    borderRadius: "6px",
                    padding: "14px 18px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "12px",
                  }}>
                    <div>
                      <div style={{ fontWeight: 700, color: "#fff", fontSize: "14px" }}>
                        {u.username}
                        {u.role === "admin" && (
                          <span style={{ marginLeft: "8px", fontSize: "10px", color: "#00e5ff", letterSpacing: ".1em" }}>ADMIN</span>
                        )}
                      </div>
                      <div style={{ color: "#7d8ba8", fontSize: "12px" }}>{u.email}</div>
                      <div style={{ display: "flex", gap: "8px", marginTop: "6px", flexWrap: "wrap" }}>
                        {u.isSuspended && (
                          <span style={{ fontSize: "10px", color: "#fbbf24", letterSpacing: ".1em", textTransform: "uppercase" }}>
                            ⚠ Suspended {u.suspendedUntil && `until ${new Date(u.suspendedUntil).toLocaleDateString()}`}
                          </span>
                        )}
                        {u.isBanned && (
                          <span style={{ fontSize: "10px", color: "#ff2d95", letterSpacing: ".1em", textTransform: "uppercase" }}>
                            🚫 Banned
                          </span>
                        )}
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>

                        {/* ✅ Make Admin / Remove Admin */}
  {u.role === "admin" ? (
    <button
      onClick={() => handleRemoveAdmin(u._id)}
      disabled={actionLoading === u._id}
      style={{
        padding: "6px 12px",
        background: "rgba(139,92,246,.1)",
        border: "1px solid rgba(139,92,246,.4)",
        borderRadius: "4px",
        color: "#c4b5fd",
        cursor: "pointer",
        fontSize: "10px",
        fontFamily: "Chakra Petch, sans-serif",
        fontWeight: 700,
        letterSpacing: ".1em",
        textTransform: "uppercase",
      }}
    >
      Remove Admin
    </button>
  ) : (
    <button
      onClick={() => handleMakeAdmin(u._id)}
      disabled={actionLoading === u._id}
      style={{
        padding: "6px 12px",
        background: "rgba(0,229,255,.1)",
        border: "1px solid rgba(0,229,255,.4)",
        borderRadius: "4px",
        color: "#00e5ff",
        cursor: "pointer",
        fontSize: "10px",
        fontFamily: "Chakra Petch, sans-serif",
        fontWeight: 700,
        letterSpacing: ".1em",
        textTransform: "uppercase",
      }}
    >
      Make Admin
    </button>
  )}

                      {u.isSuspended ? (
                        <button
                          onClick={() => handleUnsuspend(u._id)}
                          disabled={actionLoading === u._id}
                          style={{
                            padding: "6px 12px",
                            background: "rgba(182,255,60,.1)",
                            border: "1px solid rgba(182,255,60,.4)",
                            borderRadius: "4px",
                            color: "#b6ff3c",
                            cursor: "pointer",
                            fontSize: "10px",
                            fontFamily: "Chakra Petch, sans-serif",
                            fontWeight: 700,
                            letterSpacing: ".1em",
                            textTransform: "uppercase",
                          }}
                        >
                          Unsuspend
                        </button>
                      ) : !u.isBanned && u.role !== "admin" ? (
                        <button
                          onClick={() => setShowActionModal({ type: "suspend", userId: u._id, username: u.username })}
                          style={{
                            padding: "6px 12px",
                            background: "rgba(251,191,36,.1)",
                            border: "1px solid rgba(251,191,36,.4)",
                            borderRadius: "4px",
                            color: "#fbbf24",
                            cursor: "pointer",
                            fontSize: "10px",
                            fontFamily: "Chakra Petch, sans-serif",
                            fontWeight: 700,
                            letterSpacing: ".1em",
                            textTransform: "uppercase",
                          }}
                        >
                          Suspend
                        </button>
                      ) : null}
                      {u.isBanned ? (
                        <button
                          onClick={() => handleUnban(u._id)}
                          disabled={actionLoading === u._id}
                          style={{
                            padding: "6px 12px",
                            background: "rgba(182,255,60,.1)",
                            border: "1px solid rgba(182,255,60,.4)",
                            borderRadius: "4px",
                            color: "#b6ff3c",
                            cursor: "pointer",
                            fontSize: "10px",
                            fontFamily: "Chakra Petch, sans-serif",
                            fontWeight: 700,
                            letterSpacing: ".1em",
                            textTransform: "uppercase",
                          }}
                        >
                          Unban
                        </button>
                      ) : !u.isSuspended && u.role !== "admin" ? (
                        <button
                          onClick={() => setShowActionModal({ type: "ban", userId: u._id, username: u.username })}
                          style={{
                            padding: "6px 12px",
                            background: "rgba(255,45,149,.1)",
                            border: "1px solid rgba(255,45,149,.4)",
                            borderRadius: "4px",
                            color: "#ff6bb0",
                            cursor: "pointer",
                            fontSize: "10px",
                            fontFamily: "Chakra Petch, sans-serif",
                            fontWeight: 700,
                            letterSpacing: ".1em",
                            textTransform: "uppercase",
                          }}
                        >
                          Ban
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Action Modal */}
        {showActionModal && (
          <div style={{
            position: "fixed",
            inset: 0,
            background: "rgba(5,5,16,0.9)",
            backdropFilter: "blur(10px)",
            display: "grid",
            placeItems: "center",
            zIndex: 200,
          }}>
            <div style={{
              background: "linear-gradient(180deg, rgba(255,45,149,.08), rgba(139,92,246,.04)), #08081a",
              border: "2px solid #ff2d95",
              borderRadius: "8px",
              padding: "32px 28px",
              maxWidth: "440px",
              width: "90%",
            }}>
              <h2 style={{
                fontFamily: "Orbitron, sans-serif",
                fontSize: "20px",
                color: "#fff",
                marginBottom: "16px",
                textTransform: "uppercase",
              }}>
                {showActionModal.type === "suspend" ? "Suspend User" : "Ban User"}
              </h2>
              <p style={{ color: "#b8c6dd", fontSize: "13px", marginBottom: "20px" }}>
                {showActionModal.type === "suspend"
                  ? `Suspend ${showActionModal.username} temporarily?`
                  : `Permanently ban ${showActionModal.username}?`}
              </p>

              {showActionModal.type === "suspend" && (
                <div style={{ marginBottom: "16px" }}>
                  <label style={{
                    display: "block",
                    fontSize: "11px",
                    color: "#00e5ff",
                    letterSpacing: ".14em",
                    textTransform: "uppercase",
                    marginBottom: "6px",
                  }}>
                    Days
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={suspendDays}
                    onChange={(e) => setSuspendDays(Number(e.target.value))}
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      background: "rgba(0,229,255,.04)",
                      border: "1px solid rgba(0,229,255,.3)",
                      borderRadius: "4px",
                      color: "#fff",
                      fontSize: "13px",
                    }}
                  />
                </div>
              )}

              <div style={{ marginBottom: "20px" }}>
                <label style={{
                  display: "block",
                  fontSize: "11px",
                  color: "#00e5ff",
                  letterSpacing: ".14em",
                  textTransform: "uppercase",
                  marginBottom: "6px",
                }}>
                  Reason
                </label>
                <input
                  type="text"
                  value={suspendReason}
                  onChange={(e) => setSuspendReason(e.target.value)}
                  placeholder="Violation reason..."
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    background: "rgba(0,229,255,.04)",
                    border: "1px solid rgba(0,229,255,.3)",
                    borderRadius: "4px",
                    color: "#fff",
                    fontSize: "13px",
                  }}
                />
              </div>

              <div style={{ display: "flex", gap: "10px" }}>
                <button
                  onClick={() => { setShowActionModal(null); setSuspendReason(""); }}
                  style={{
                    flex: 1,
                    padding: "12px",
                    background: "transparent",
                    border: "1px solid rgba(0,229,255,.3)",
                    borderRadius: "4px",
                    color: "#7d8ba8",
                    cursor: "pointer",
                    fontSize: "12px",
                    letterSpacing: ".14em",
                    textTransform: "uppercase",
                  }}
                >
                  Cancel
                </button>
                <button
                  onClick={() =>
                    showActionModal.type === "suspend"
                      ? handleSuspend(showActionModal.userId)
                      : handleBan(showActionModal.userId)
                  }
                  disabled={actionLoading === showActionModal.userId}
                  style={{
                    flex: 1,
                    padding: "12px",
                    background: "linear-gradient(90deg, #ff2d95, #ff6bb0)",
                    border: "none",
                    borderRadius: "4px",
                    color: "#fff",
                    cursor: "pointer",
                    fontSize: "12px",
                    fontWeight: 700,
                    letterSpacing: ".14em",
                    textTransform: "uppercase",
                  }}
                >
                  {actionLoading === showActionModal.userId ? "Processing..." : "Confirm"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminPanel;