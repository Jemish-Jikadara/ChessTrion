import { useState, useEffect, useRef, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getSocket } from "../lib/socket";
import api from "../api/axios";

const Friends = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const socketRef = useRef(null);

  const [friends, setFriends] = useState([]);
  const [friendRequests, setFriendRequests] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [sentRequests, setSentRequests] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [liveGames, setLiveGames] = useState([]);

  const [challengeTarget, setChallengeTarget] = useState(null);
  const [challengeStep, setChallengeStep] = useState("idle");
  const [selectedTimeControl, setSelectedTimeControl] = useState(null);
  const [selectedBtn, setSelectedBtn] = useState(null);
  const [challengeMessage, setChallengeMessage] = useState(null);
  const [challengeCountdown, setChallengeCountdown] = useState(60);
  const challengeTimerRef = useRef(null);

  const timeControls = [
    {
      id: "bullet",
      icon: "⚡",
      name: "Bullet",
      time: "1-2 min",
      options: [
        { minutes: 1, increment: 0, mode: "bullet", label: "1+0" },
        { minutes: 1, increment: 1, mode: "bullet", label: "1+1" },
        { minutes: 2, increment: 1, mode: "bullet", label: "2+1" },
      ],
    },
    {
      id: "blitz",
      icon: "🔥",
      name: "Blitz",
      time: "3-5 min",
      options: [
        { minutes: 3, increment: 0, mode: "blitz", label: "3+0" },
        { minutes: 3, increment: 2, mode: "blitz", label: "3+2" },
        { minutes: 5, increment: 0, mode: "blitz", label: "5+0" },
      ],
    },
    {
      id: "rapid",
      icon: "⏱",
      name: "Rapid",
      time: "10-15 min",
      options: [
        { minutes: 10, increment: 0, mode: "rapid", label: "10+0" },
        { minutes: 10, increment: 5, mode: "rapid", label: "10+5" },
        { minutes: 15, increment: 10, mode: "rapid", label: "15+10" },
      ],
    },
  ];

  useEffect(() => {
    let mounted = true;
    api
      .get("/friends")
      .then((res) => {
        if (!mounted) return;
        setFriends(res.data.user?.friends || []);
        setFriendRequests(res.data.user?.friendRequests || []);
      })
      .catch((err) => console.error("Failed to load friends:", err))
      .finally(() => mounted && setLoading(false));
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (searchQuery.length < 2) {
      setSearchResults([]);
      return;
    }
    const timeout = setTimeout(async () => {
      try {
        const res = await api.get(
          `/api/users/search?q=${encodeURIComponent(searchQuery)}`,
        );
        setSearchResults(res.data.users || []);
      } catch (err) {
        console.error("Search error:", err);
      }
    }, 300);
    return () => clearTimeout(timeout);
  }, [searchQuery]);

  // ── Live games polling for Spectate buttons ──
  useEffect(() => {
    if (!user) return undefined;
    const socket = getSocket();
    const onList = (list) => setLiveGames(list || []);
    const onConnect = () => socket.emit("getLiveGames");
    socket.on("liveGamesList", onList);
    socket.on("connect", onConnect);
    if (socket.connected) socket.emit("getLiveGames");
    const interval = setInterval(() => socket.emit("getLiveGames"), 5000);
    return () => {
      socket.off("liveGamesList", onList);
      socket.off("connect", onConnect);
      clearInterval(interval);
    };
  }, [user]);

  const playingMap = useMemo(() => {
    const map = new Map();
    liveGames.forEach((g) => {
      if (g.whiteUserId) map.set(g.whiteUserId, g.roomId);
      if (g.blackUserId) map.set(g.blackUserId, g.roomId);
    });
    return map;
  }, [liveGames]);

  useEffect(() => {
    if (!user) return;
    const socket = getSocket();
    socketRef.current = socket;

    const onChallengeSent = ({ expiresAt }) => {
      setChallengeStep("waiting");
      const sec = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
      setChallengeCountdown(sec);
      challengeTimerRef.current = setInterval(() => {
        setChallengeCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
      }, 1000);
    };
    const onChallengeDeclined = () => {
      clearInterval(challengeTimerRef.current);
      setChallengeStep("result");
      setChallengeMessage({ type: "declined", text: "Challenge declined." });
    };
    const onChallengeExpired = () => {
      clearInterval(challengeTimerRef.current);
      setChallengeStep("result");
      setChallengeMessage({
        type: "expired",
        text: "Challenge expired — no response.",
      });
    };
    const onChallengeError = ({ message }) => {
      clearInterval(challengeTimerRef.current);
      setChallengeStep("result");
      setChallengeMessage({
        type: "error",
        text: message || "Something went wrong.",
      });
    };
    const onMatchFound = ({ roomId, color, opponent, timeControl }) => {
      sessionStorage.setItem("onlineRoomId", roomId);
      sessionStorage.setItem("onlineColor", color);
      sessionStorage.setItem("onlineOpponent", JSON.stringify(opponent));
      sessionStorage.setItem("onlineTimeControl", JSON.stringify(timeControl));
      sessionStorage.removeItem("onlineMoves");
      sessionStorage.removeItem("onlineWhiteTime");
      sessionStorage.removeItem("onlineBlackTime");
      clearInterval(challengeTimerRef.current);
      navigate("/online/play");
    };

    socket.on("challengeSent", onChallengeSent);
    socket.on("challengeDeclined", onChallengeDeclined);
    socket.on("challengeExpired", onChallengeExpired);
    socket.on("challengeError", onChallengeError);
    socket.on("matchFound", onMatchFound);

    return () => {
      socket.off("challengeSent", onChallengeSent);
      socket.off("challengeDeclined", onChallengeDeclined);
      socket.off("challengeExpired", onChallengeExpired);
      socket.off("challengeError", onChallengeError);
      socket.off("matchFound", onMatchFound);
    };
  }, [user]);

  const sendRequest = async (id) => {
    try {
      const res = await api.post("/api/friends/request", { userId: id });
      if (res.data.success) setSentRequests((prev) => new Set(prev).add(id));
    } catch (err) {
      console.error(err);
    }
  };
  const acceptRequest = async (id) => {
    try {
      const res = await api.post("/api/friends/accept", { userId: id });
      if (res.data.success) {
        const acceptedReq = friendRequests.find((r) => r._id === id);
        setFriendRequests((prev) => prev.filter((r) => r._id !== id));
        if (acceptedReq) setFriends((prev) => [...prev, acceptedReq]);
      }
    } catch (err) {
      console.error(err);
    }
  };
  const declineRequest = async (id) => {
    try {
      const res = await api.post("/api/friends/decline", { userId: id });
      if (res.data.success)
        setFriendRequests((prev) => prev.filter((r) => r._id !== id));
    } catch (err) {
      console.error(err);
    }
  };
  const removeFriend = async (id) => {
    if (!window.confirm("Remove this friend?")) return;
    try {
      const res = await api.post("/api/friends/remove", { userId: id });
      if (res.data.success)
        setFriends((prev) => prev.filter((f) => f._id !== id));
    } catch (err) {
      console.error(err);
    }
  };

  const getAvatar = (person, size = "mini") => {
    const isLarge = size === "large";
    if (person?.profileImage) {
      return (
        <img
          src={person.profileImage}
          alt={person.username}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      );
    }
    return (
      <span
        style={{
          fontSize: isLarge ? "28px" : "16px",
          fontWeight: 800,
          color: "#050510",
          fontFamily: "'Orbitron', sans-serif",
        }}
      >
        {person?.username?.charAt(0)?.toUpperCase() || "?"}
      </span>
    );
  };

  const openChallengeModal = (targetUser) => {
    setChallengeTarget(targetUser);
    setChallengeStep("pick-time");
    setSelectedTimeControl(null);
    setSelectedBtn(null);
    setChallengeMessage(null);
    setChallengeCountdown(60);
  };
  const closeChallengeModal = () => {
    if (challengeStep === "waiting" && socketRef.current) {
      socketRef.current.emit("cancelChallenge", {});
    }
    clearInterval(challengeTimerRef.current);
    setChallengeTarget(null);
    setChallengeStep("idle");
    setChallengeMessage(null);
    setSelectedTimeControl(null);
    setSelectedBtn(null);
  };
  const handleSelectTimeControl = (control, option, btnId) => {
    setSelectedTimeControl({
      minutes: option.minutes,
      increment: option.increment,
      mode: option.mode,
      label: option.label,
    });
    setSelectedBtn(btnId);
  };
  const handleSendChallenge = () => {
    if (!selectedTimeControl || !challengeTarget || !user) return;
    socketRef.current?.emit("sendChallenge", {
      fromUser: { id: user.id || user._id, username: user.username },
      toUser: { id: challengeTarget._id, username: challengeTarget.username },
      timeControl: selectedTimeControl,
    });
  };

  return (
    <>
      <style>{`
        @import url("https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=Orbitron:wght@500;600;700;800;900&family=Inter:wght@400;500;600;700&display=swap");

:root {
  --h-bg: #050510;
  --h-bg-2: #0a0a1e;
  --h-panel: #08081a;
  --h-line: rgba(0, 229, 255, 0.14);
  --h-line-soft: rgba(255, 255, 255, 0.06);
  --h-text: #e8f4ff;
  --h-muted: #7d8ba8;
  --h-soft: #b8c6dd;
  --h-cyan: #00e5ff;
  --h-cyan-2: #5cf0ff;
  --h-cyan-3: #a8f8ff;
  --h-pink: #ff2d95;
  --h-pink-2: #ff6bb0;
  --h-acid: #b6ff3c;
  --h-purple: #8b5cf6;
  --h-font-display: "Orbitron", system-ui, sans-serif;
  --h-font-tech: "Chakra Petch", system-ui, sans-serif;
  --h-font-body: "Inter", system-ui, sans-serif;
}

.friends-page {
  position: relative;
  background: #050510;
  color: var(--h-text);
  font-family: var(--h-font-body);
  min-height: 100vh;
  overflow-x: hidden;
}
.friends-page::before {
  content: "";
  position: fixed;
  inset: 0;
  background-image:
    linear-gradient(rgba(0, 229, 255, 0.045) 1px, transparent 1px),
    linear-gradient(90deg, rgba(0, 229, 255, 0.045) 1px, transparent 1px);
  background-size: 52px 52px;
  mask-image: radial-gradient(
    ellipse 80% 60% at 50% 40%,
    #000 20%,
    transparent 80%
  );
  -webkit-mask-image: radial-gradient(
    ellipse 80% 60% at 50% 40%,
    #000 20%,
    transparent 80%
  );
  pointer-events: none;
  z-index: 0;
  animation: h-grid 24s linear infinite;
}
.friends-page::after {
  content: "";
  position: fixed;
  inset: 0;
  background:
    radial-gradient(
      700px 400px at 12% 8%,
      rgba(0, 229, 255, 0.14),
      transparent 60%
    ),
    radial-gradient(
      600px 400px at 92% 20%,
      rgba(255, 45, 149, 0.1),
      transparent 60%
    ),
    radial-gradient(
      800px 500px at 50% 110%,
      rgba(139, 92, 246, 0.12),
      transparent 60%
    );
  pointer-events: none;
  z-index: 0;
}
@keyframes h-grid {
  0% {
    background-position:
      0 0,
      0 0;
  }
  100% {
    background-position:
      52px 52px,
      52px 52px;
  }
}
.friends-page > * {
  position: relative;
  z-index: 1;
}

.friends-hero {
  padding: 48px 0 28px;
  border-bottom: 1px solid var(--h-line);
  background: linear-gradient(
    180deg,
    rgba(0, 229, 255, 0.05) 0%,
    transparent 100%
  );
  position: relative;
}
.hero-inner {
  max-width: 1240px;
  margin: 0 auto;
  padding: 0 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  flex-wrap: wrap;
}
.hero-user {
  display: flex;
  align-items: center;
  gap: 22px;
}
.friends-avatar {
  width: 76px;
  height: 76px;
  border-radius: 8px;
  background: linear-gradient(135deg, #00e5ff, #8b5cf6);
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid rgba(0, 229, 255, 0.6);
  box-shadow:
    0 0 22px rgba(0, 229, 255, 0.5),
    0 0 44px rgba(139, 92, 246, 0.3),
    inset 0 0 16px rgba(255, 255, 255, 0.35);
  overflow: hidden;
  flex-shrink: 0;
  position: relative;
}
.friends-avatar::after {
  content: "";
  position: absolute;
  inset: -4px;
  border-radius: 12px;
  border: 1px solid rgba(0, 229, 255, 0.4);
  pointer-events: none;
}
.hero-info h1 {
  font-family: var(--h-font-display);
  font-size: clamp(1.6rem, 3.5vw, 2.2rem);
  margin: 0 0 6px 0;
  color: #fff;
  text-transform: uppercase;
  letter-spacing: 0.02em;
  font-weight: 800;
  text-shadow: 0 0 22px rgba(0, 229, 255, 0.3);
}
.hero-info p {
  margin: 0;
  color: var(--h-muted);
  font-size: 14px;
}
.stats-pills {
  display: flex;
  gap: 12px;
}
.stat-pill {
  background: rgba(0, 229, 255, 0.04);
  border: 1px solid rgba(0, 229, 255, 0.24);
  padding: 12px 22px;
  border-radius: 6px;
  text-align: center;
  backdrop-filter: blur(10px);
  box-shadow: inset 0 0 14px rgba(0, 229, 255, 0.08);
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease;
}
.stat-pill:hover {
  border-color: rgba(0, 229, 255, 0.5);
  box-shadow:
    inset 0 0 18px rgba(0, 229, 255, 0.14),
    0 0 18px rgba(0, 229, 255, 0.25);
}
.stat-pill .num {
  font-family: var(--h-font-display);
  font-size: 22px;
  color: var(--h-cyan);
  font-weight: 800;
  text-shadow: 0 0 14px rgba(0, 229, 255, 0.55);
  line-height: 1;
  margin-bottom: 4px;
}
.stat-pill .label {
  font-family: var(--h-font-tech);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.2em;
  color: var(--h-muted);
  font-weight: 700;
}

.dashboard-grid {
  max-width: 1240px;
  margin: 32px auto;
  padding: 0 24px;
  display: grid;
  grid-template-columns: 380px 1fr;
  gap: 24px;
}
.dash-card {
  position: relative;
  background:
    linear-gradient(180deg, rgba(0, 229, 255, 0.06), rgba(139, 92, 246, 0.03)),
    #08081a;
  border: 1px solid rgba(0, 229, 255, 0.24);
  border-radius: 8px;
  padding: 24px;
  box-shadow:
    0 0 28px rgba(0, 229, 255, 0.1),
    inset 0 0 28px rgba(0, 229, 255, 0.03);
  margin-bottom: 24px;
  transition:
    border-color 0.22s ease,
    box-shadow 0.22s ease;
}
.dash-card:hover {
  border-color: rgba(0, 229, 255, 0.4);
  box-shadow:
    0 0 40px rgba(0, 229, 255, 0.18),
    inset 0 0 32px rgba(0, 229, 255, 0.05);
}
.card-title {
  font-family: var(--h-font-display);
  font-size: 13px;
  color: var(--h-cyan);
  margin-bottom: 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  font-weight: 800;
  text-shadow: 0 0 12px rgba(0, 229, 255, 0.5);
  position: relative;
  padding-left: 14px;
}
.card-title::before {
  content: "";
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 6px;
  height: 6px;
  background: var(--h-cyan);
  box-shadow:
    0 0 0 4px rgba(0, 229, 255, 0.15),
    0 0 12px rgba(0, 229, 255, 0.7);
}

.friend-search-input {
  width: 100%;
  padding: 13px 16px;
  background: rgba(0, 229, 255, 0.03);
  border: 1px solid rgba(0, 229, 255, 0.22);
  border-radius: 6px;
  color: #fff;
  font-family: var(--h-font-body);
  font-size: 14px;
  box-sizing: border-box;
  transition:
    border-color 0.2s ease,
    background 0.2s ease,
    box-shadow 0.2s ease;
}
.friend-search-input:focus {
  outline: none;
  border-color: var(--h-cyan);
  background: rgba(0, 229, 255, 0.06);
  box-shadow:
    0 0 0 3px rgba(0, 229, 255, 0.15),
    0 0 22px rgba(0, 229, 255, 0.25),
    inset 0 0 10px rgba(0, 229, 255, 0.06);
}
.friend-search-input::placeholder {
  color: #5a6684;
}

.user-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 13px 14px;
  border-radius: 6px;
  background: rgba(0, 229, 255, 0.025);
  border: 1px solid rgba(0, 229, 255, 0.12);
  margin-bottom: 10px;
  transition: all 0.2s ease;
  gap: 12px;
}
.user-row:hover {
  border-color: rgba(0, 229, 255, 0.5);
  background: rgba(0, 229, 255, 0.07);
  transform: translateY(-2px);
  box-shadow: 0 0 18px rgba(0, 229, 255, 0.2);
}
.user-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 1;
}
.mini-avatar {
  width: 42px;
  height: 42px;
  border-radius: 6px;
  background: linear-gradient(135deg, #00e5ff, #8b5cf6);
  color: #050510;
  font-family: var(--h-font-display);
  font-weight: 900;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  overflow: hidden;
  flex-shrink: 0;
  border: 1px solid rgba(0, 229, 255, 0.5);
  box-shadow: 0 0 14px rgba(0, 229, 255, 0.35);
}
.user-info {
  min-width: 0;
  flex: 1;
}
.user-info .name {
  font-family: var(--h-font-tech);
  font-size: 13.5px;
  font-weight: 700;
  color: #fff;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.user-info .sub {
  font-size: 11.5px;
  color: var(--h-muted);
  font-family: var(--h-font-tech);
  letter-spacing: 0.06em;
  margin-top: 2px;
}
.btn-group {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}

.btn-action {
  padding: 9px 16px;
  border-radius: 4px;
  font-family: var(--h-font-tech);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  cursor: pointer;
  border: 1px solid transparent;
  transition: all 0.2s ease;
  white-space: nowrap;
}
.btn-primary {
  background: linear-gradient(90deg, #00e5ff, #a8f8ff);
  color: #050510;
  box-shadow:
    0 0 16px rgba(0, 229, 255, 0.4),
    inset 0 0 8px rgba(255, 255, 255, 0.35);
}
.btn-primary:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow:
    0 0 24px rgba(0, 229, 255, 0.75),
    0 0 44px rgba(0, 229, 255, 0.35),
    inset 0 0 10px rgba(255, 255, 255, 0.45);
}
.btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.btn-danger {
  background: rgba(255, 45, 149, 0.06);
  color: #ff6bb0;
  border: 1px solid rgba(255, 45, 149, 0.35);
  box-shadow: inset 0 0 10px rgba(255, 45, 149, 0.08);
}
.btn-danger:hover {
  background: rgba(255, 45, 149, 0.14);
  border-color: rgba(255, 45, 149, 0.7);
  color: #ff9ecb;
  box-shadow:
    inset 0 0 14px rgba(255, 45, 149, 0.14),
    0 0 18px rgba(255, 45, 149, 0.4);
}
.btn-challenge {
  background: rgba(139, 92, 246, 0.08);
  color: #c4b5fd;
  border: 1px solid rgba(139, 92, 246, 0.35);
  box-shadow: inset 0 0 10px rgba(139, 92, 246, 0.08);
}
.btn-challenge:hover:not(:disabled) {
  background: rgba(139, 92, 246, 0.16);
  border-color: rgba(139, 92, 246, 0.7);
  color: #ddd6fe;
  box-shadow:
    inset 0 0 14px rgba(139, 92, 246, 0.15),
    0 0 18px rgba(139, 92, 246, 0.4);
}
.btn-watch-live {
  background: rgba(255, 45, 149, 0.08);
  color: #ff6bb0;
  border: 1px solid rgba(255, 45, 149, 0.35);
  box-shadow: inset 0 0 10px rgba(255, 45, 149, 0.08);
}
.btn-watch-live:hover:not(:disabled) {
  background: rgba(255, 45, 149, 0.16);
  border-color: rgba(255, 45, 149, 0.7);
  color: #ff9ecb;
  box-shadow:
    inset 0 0 14px rgba(255, 45, 149, 0.15),
    0 0 18px rgba(255, 45, 149, 0.4);
}

.empty-state {
  text-align: center;
  padding: 32px 20px;
  color: var(--h-muted);
  font-family: var(--h-font-tech);
  font-size: 12px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  border: 1px dashed rgba(0, 229, 255, 0.24);
  border-radius: 6px;
  background: rgba(0, 229, 255, 0.02);
}

@media (max-width: 850px) {
  .dashboard-grid {
    grid-template-columns: 1fr;
  }
  .hero-inner {
    flex-direction: column;
    align-items: flex-start;
    gap: 22px;
  }
  .stats-pills {
    width: 100%;
  }
  .stat-pill {
    flex: 1;
  }
}
@media (max-width: 560px) {
  .friends-hero {
    padding: 36px 0 24px;
  }
  .hero-inner {
    padding: 0 16px;
  }
  .dashboard-grid {
    padding: 0 16px;
    gap: 18px;
  }
  .dash-card {
    padding: 18px;
  }
  .friends-avatar {
    width: 64px;
    height: 64px;
  }
  .user-row {
    flex-wrap: wrap;
  }
  .btn-action {
    padding: 8px 12px;
    font-size: 10px;
  }
}

      `}</style>

      <div className="friends-page">
        <header className="friends-hero">
          <div className="hero-inner">
            <div className="hero-user">
              <div className="friends-avatar">{getAvatar(user, "large")}</div>
              <div className="hero-info">
                <h1>Friends Network</h1>
                <p>Connect, challenge, and grow your network.</p>
              </div>
            </div>
            <div className="stats-pills">
              <div className="stat-pill">
                <div className="num">{friends.length}</div>
                <div className="label">Friends</div>
              </div>
              <div className="stat-pill">
                <div className="num">{friendRequests.length}</div>
                <div className="label">Requests</div>
              </div>
            </div>
          </div>
        </header>

        <main className="dashboard-grid">
          <div className="dash-left">
            <div className="dash-card">
              <div className="card-title">Find Players</div>
              <input
                type="text"
                className="friend-search-input"
                placeholder="Search by username..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <div style={{ marginTop: "14px" }}>
                {searchResults.length === 0 && searchQuery.length >= 2 && (
                  <div className="empty-state">No users found</div>
                )}
                {searchResults.map((u) => {
                  const roomId = playingMap.get(u._id);
                  return (
                    <div key={u._id} className="user-row">
                      <div className="user-meta">
                        <div className="mini-avatar">
                          {u.profileImage ? (
                            <img
                              src={u.profileImage}
                              alt={u.username}
                              style={{
                                width: "100%",
                                height: "100%",
                                objectFit: "cover",
                              }}
                            />
                          ) : (
                            u.username?.charAt(0)?.toUpperCase()
                          )}
                        </div>
                        <div className="user-info">
                          <div className="name">{u.username}</div>
                        </div>
                      </div>
                      <div className="btn-group">
                        <button
                          className="btn-action btn-primary"
                          onClick={() => sendRequest(u._id)}
                          disabled={sentRequests.has(u._id)}
                        >
                          {sentRequests.has(u._id) ? "Sent" : "Add"}
                        </button>
                        {/* ✅ Chat button — search results me bhi */}
  <Link
    to="/messages"
    className="btn-action"
    style={{
      background: "rgba(0,229,255,.08)",
      color: "#00e5ff",
      border: "1px solid rgba(0,229,255,.35)",
      textDecoration: "none",
      padding: "9px 16px",
      borderRadius: "4px",
      fontFamily: "Chakra Petch, sans-serif",
      fontSize: "11px",
      fontWeight: 700,
      letterSpacing: ".16em",
      textTransform: "uppercase",
    }}
    title="Send a message"
  >
    💬
  </Link>
                        {roomId ? (
                          <button
                            className="btn-action btn-watch-live"
                            onClick={() => navigate(`/watch/${roomId}`)}
                            title="Watch live game"
                          >
                            👁
                          </button>
                        ) : (
                          <button
                            className="btn-action btn-challenge"
                            onClick={() => openChallengeModal(u)}
                            title="Challenge to a game"
                          >
                            ⚔
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="dash-card">
              <div className="card-title">
                Pending Requests
                <span
                  style={{
                    fontSize: "11px",
                    opacity: 0.85,
                    fontFamily: "'Chakra Petch', sans-serif",
                  }}
                >
                  ({friendRequests.length})
                </span>
              </div>
              {friendRequests.length === 0 ? (
                <div className="empty-state">No pending invites.</div>
              ) : (
                friendRequests.map((request) => (
                  <div key={request._id} className="user-row">
                    <div className="user-meta">
                      <div className="mini-avatar">{getAvatar(request)}</div>
                      <div className="user-info">
                        <div className="name">{request.username}</div>
                        {request.fullName && (
                          <div className="sub">{request.fullName}</div>
                        )}
                      </div>
                    </div>
                    <div className="btn-group">
                      <button
                        className="btn-action btn-primary"
                        onClick={() => acceptRequest(request._id)}
                      >
                        Accept
                      </button>
                      <button
                        className="btn-action btn-danger"
                        onClick={() => declineRequest(request._id)}
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="dash-right">
            <div className="dash-card">
              <div className="card-title">All Connections</div>
              {friends.length === 0 ? (
                <div className="empty-state">
                  You haven't added any friends yet. Search for players to build
                  your network!
                </div>
              ) : (
                friends.map((friend) => {
                  const roomId = playingMap.get(friend._id);
                  return (
                    <div key={friend._id} className="user-row">
                      <div className="user-meta">
                        <div className="mini-avatar">{getAvatar(friend)}</div>
                        <div className="user-info">
                          <div className="name">{friend.username}</div>
                          {friend.fullName && (
                            <div className="sub">{friend.fullName}</div>
                          )}
                        </div>
                      </div>
                      <div className="btn-group">
                        {roomId ? (
                          <button
                            className="btn-action btn-watch-live"
                            onClick={() => navigate(`/watch/${roomId}`)}
                            title="Watch their live game"
                          >
                            👁 Watch
                          </button>
                        ) : (
                          <button
                            className="btn-action btn-challenge"
                            onClick={() => openChallengeModal(friend)}
                            title="Challenge to a game"
                          >
                            ⚔ Challenge
                          </button>
                        )}
                        <Link
  to={`/messages`}
  className="btn-action"
  style={{
    background: "rgba(0,229,255,.08)",
    color: "#00e5ff",
    border: "1px solid rgba(0,229,255,.35)",
    textDecoration: "none",
    padding: "9px 16px",
    borderRadius: "4px",
    fontFamily: "Chakra Petch, sans-serif",
    fontSize: "11px",
    fontWeight: 700,
    letterSpacing: ".16em",
    textTransform: "uppercase",
  }}
  title="Send a message"
>
  💬 Chat
</Link>
                        <button
                          className="btn-action btn-danger"
                          onClick={() => removeFriend(friend._id)}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </main>

        {/* CHALLENGE MODAL */}
        {challengeTarget && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(5,5,16,0.88)",
              backdropFilter: "blur(10px)",
              WebkitBackdropFilter: "blur(10px)",
              zIndex: 400,
              display: "grid",
              placeItems: "center",
            }}
          >
            <div
              style={{
                background:
                  "linear-gradient(180deg, rgba(0,229,255,.08), rgba(139,92,246,.04)), #08081a",
                border: "1px solid rgba(0,229,255,.4)",
                borderRadius: "8px",
                padding: "32px 28px",
                maxWidth: "680px",
                width: "94%",
                boxShadow:
                  "0 0 60px rgba(0,229,255,.28), 0 0 100px rgba(139,92,246,.15)",
                position: "relative",
              }}
            >
              {challengeStep === "pick-time" && (
                <>
                  <div
                    style={{
                      fontFamily: "Chakra Petch, sans-serif",
                      fontSize: "11px",
                      letterSpacing: "0.22em",
                      color: "#00e5ff",
                      textTransform: "uppercase",
                      fontWeight: 700,
                      marginBottom: "12px",
                      textAlign: "center",
                    }}
                  >
                    [ ⚔ Challenge ]
                  </div>
                  <h2
                    style={{
                      fontFamily: "Orbitron, sans-serif",
                      fontSize: "22px",
                      fontWeight: 800,
                      color: "#fff",
                      textTransform: "uppercase",
                      textAlign: "center",
                      margin: "0 0 8px",
                    }}
                  >
                    Challenge {challengeTarget.username}
                  </h2>
                  <p
                    style={{
                      fontFamily: "Chakra Petch, sans-serif",
                      fontSize: "12.5px",
                      color: "#7d8ba8",
                      textAlign: "center",
                      marginBottom: "24px",
                    }}
                  >
                    Pick a time control. They have 60 seconds to accept.
                  </p>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(3, 1fr)",
                      gap: "12px",
                      marginBottom: "24px",
                    }}
                  >
                    {timeControls.map((control) => (
                      <div
                        key={control.id}
                        style={{
                          background: "rgba(0,229,255,.025)",
                          border: "1px solid rgba(0,229,255,.2)",
                          borderRadius: "8px",
                          padding: "16px 10px",
                          textAlign: "center",
                        }}
                      >
                        <div
                          style={{ fontSize: "1.4rem", marginBottom: "4px" }}
                        >
                          {control.icon}
                        </div>
                        <div
                          style={{
                            fontFamily: "Orbitron, sans-serif",
                            fontSize: "12px",
                            fontWeight: 800,
                            color: "#fff",
                            textTransform: "uppercase",
                            marginBottom: "8px",
                          }}
                        >
                          {control.name}
                        </div>
                        <div style={{ display: "grid", gap: "6px" }}>
                          {control.options.map((option, idx) => {
                            const btnId = `${control.id}-${idx}`;
                            return (
                              <button
                                key={btnId}
                                type="button"
                                onClick={() =>
                                  handleSelectTimeControl(
                                    control,
                                    option,
                                    btnId,
                                  )
                                }
                                style={{
                                  padding: "8px",
                                  borderRadius: "4px",
                                  border:
                                    selectedBtn === btnId
                                      ? "1px solid #00e5ff"
                                      : "1px solid rgba(0,229,255,.22)",
                                  background:
                                    selectedBtn === btnId
                                      ? "rgba(0,229,255,.14)"
                                      : "rgba(0,229,255,.03)",
                                  color:
                                    selectedBtn === btnId
                                      ? "#a8f8ff"
                                      : "#b8c6dd",
                                  fontFamily: "Chakra Petch, sans-serif",
                                  fontSize: "11px",
                                  fontWeight: 700,
                                  letterSpacing: "0.14em",
                                  textTransform: "uppercase",
                                  cursor: "pointer",
                                }}
                              >
                                {option.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: "flex", gap: "10px" }}>
                    <button
                      type="button"
                      onClick={closeChallengeModal}
                      style={{
                        flex: 1,
                        padding: "13px",
                        background: "transparent",
                        border: "1px solid rgba(0,229,255,.3)",
                        borderRadius: "4px",
                        color: "#7d8ba8",
                        fontFamily: "Chakra Petch, sans-serif",
                        fontWeight: 700,
                        fontSize: "12px",
                        letterSpacing: "0.14em",
                        textTransform: "uppercase",
                        cursor: "pointer",
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSendChallenge}
                      disabled={!selectedTimeControl}
                      style={{
                        flex: 2,
                        padding: "13px",
                        background: selectedTimeControl
                          ? "linear-gradient(90deg, #00e5ff, #a8f8ff)"
                          : "rgba(0,229,255,.05)",
                        border: selectedTimeControl
                          ? "none"
                          : "1px solid rgba(0,229,255,.2)",
                        borderRadius: "4px",
                        color: selectedTimeControl ? "#050510" : "#7d8ba8",
                        fontFamily: "Chakra Petch, sans-serif",
                        fontWeight: 800,
                        fontSize: "13px",
                        letterSpacing: "0.16em",
                        textTransform: "uppercase",
                        cursor: selectedTimeControl ? "pointer" : "not-allowed",
                      }}
                    >
                      ⚔ Send Challenge
                    </button>
                  </div>
                </>
              )}

              {challengeStep === "waiting" && (
                <div style={{ textAlign: "center" }}>
                  <div
                    style={{
                      fontFamily: "Chakra Petch, sans-serif",
                      fontSize: "11px",
                      letterSpacing: "0.22em",
                      color: "#00e5ff",
                      textTransform: "uppercase",
                      fontWeight: 700,
                      marginBottom: "12px",
                    }}
                  >
                    [ Waiting... ]
                  </div>
                  <h2
                    style={{
                      fontFamily: "Orbitron, sans-serif",
                      fontSize: "20px",
                      fontWeight: 800,
                      color: "#fff",
                      textTransform: "uppercase",
                      margin: "0 0 20px",
                    }}
                  >
                    Waiting for {challengeTarget.username}
                  </h2>
                  <div
                    style={{
                      fontFamily: "Orbitron, sans-serif",
                      fontSize: "36px",
                      fontWeight: 800,
                      color: challengeCountdown <= 10 ? "#ff6bb0" : "#00e5ff",
                      marginBottom: "24px",
                      letterSpacing: "0.1em",
                    }}
                  >
                    {challengeCountdown}s
                  </div>
                  <p
                    style={{
                      fontFamily: "Chakra Petch, sans-serif",
                      fontSize: "12px",
                      color: "#7d8ba8",
                      marginBottom: "20px",
                    }}
                  >
                    ⏳ Awaiting their response...
                  </p>
                  <button
                    type="button"
                    onClick={closeChallengeModal}
                    style={{
                      padding: "11px 22px",
                      background: "rgba(255,45,149,.06)",
                      border: "1px solid rgba(255,45,149,.35)",
                      borderRadius: "4px",
                      color: "#ff6bb0",
                      fontFamily: "Chakra Petch, sans-serif",
                      fontWeight: 700,
                      fontSize: "12px",
                      letterSpacing: "0.14em",
                      textTransform: "uppercase",
                      cursor: "pointer",
                    }}
                  >
                    Cancel Challenge
                  </button>
                </div>
              )}

              {challengeStep === "result" && challengeMessage && (
                <div style={{ textAlign: "center" }}>
                  <div style={{ fontSize: "48px", marginBottom: "16px" }}>
                    {challengeMessage.type === "declined"
                      ? "✕"
                      : challengeMessage.type === "expired"
                        ? "⏱"
                        : "⚠️"}
                  </div>
                  <h2
                    style={{
                      fontFamily: "Orbitron, sans-serif",
                      fontSize: "20px",
                      fontWeight: 800,
                      color:
                        challengeMessage.type === "declined"
                          ? "#ff6bb0"
                          : "#00e5ff",
                      textTransform: "uppercase",
                      margin: "0 0 16px",
                    }}
                  >
                    {challengeMessage.text}
                  </h2>
                  <button
                    type="button"
                    onClick={closeChallengeModal}
                    style={{
                      padding: "11px 24px",
                      background: "linear-gradient(90deg, #00e5ff, #a8f8ff)",
                      border: "none",
                      borderRadius: "4px",
                      color: "#050510",
                      fontFamily: "Chakra Petch, sans-serif",
                      fontWeight: 800,
                      fontSize: "12px",
                      letterSpacing: "0.14em",
                      textTransform: "uppercase",
                      cursor: "pointer",
                    }}
                  >
                    Close
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default Friends;
