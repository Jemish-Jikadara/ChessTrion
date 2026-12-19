import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getSocket } from "../lib/socket";

const LiveGames = () => {
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const socket = getSocket();

    const onList = (list) => {
      setGames(list || []);
      setLoading(false);
    };

    const onConnect = () => {
      socket.emit("getLiveGames");
    };

    if (socket.connected) {
      socket.emit("getLiveGames");
    }

    socket.on("liveGamesList", onList);
    socket.on("connect", onConnect);

    // Auto-refresh every 5 seconds
    const interval = setInterval(() => {
      socket.emit("getLiveGames");
    }, 5000);

    return () => {
      socket.off("liveGamesList", onList);
      socket.off("connect", onConnect);
      clearInterval(interval);
    };
  }, []);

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
          <div style={{ display: "flex", alignItems: "center", gap: "16px", marginTop: "16px" }}>
            <span style={{
              width: "12px",
              height: "12px",
              borderRadius: "50%",
              background: "#ff2d95",
              boxShadow: "0 0 12px #ff2d95",
              animation: "pulse 1.4s ease-in-out infinite",
            }} />
            <h1 style={{
              fontFamily: "Orbitron, sans-serif",
              fontSize: "2rem",
              margin: 0,
              textTransform: "uppercase",
              color: "#fff",
            }}>
              Live Games
            </h1>
          </div>
          <p style={{ color: "#7d8ba8", fontSize: "14px", marginTop: "8px" }}>
            Watch ongoing matches in real-time
          </p>
        </div>

        <style>{`
          @keyframes pulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.3; }
          }
        `}</style>

        {loading ? (
          <div style={{ textAlign: "center", padding: "60px", color: "#7d8ba8" }}>
            Loading live games...
          </div>
        ) : games.length === 0 ? (
          <div style={{
            textAlign: "center",
            padding: "60px 20px",
            background: "#08081a",
            border: "1px solid rgba(0,229,255,.2)",
            borderRadius: "8px",
          }}>
            <div style={{ fontSize: "48px", marginBottom: "16px" }}>🎮</div>
            <h3 style={{
              fontFamily: "Orbitron, sans-serif",
              color: "#fff",
              marginBottom: "8px",
              fontSize: "18px",
            }}>
              No Live Games Right Now
            </h3>
            <p style={{ color: "#7d8ba8", fontSize: "13px" }}>
              Be the first to start a match!
            </p>
          </div>
        ) : (
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
            gap: "16px",
          }}>
            {games.map((game) => (
              <div
                key={game.roomId}
                style={{
                  background: "linear-gradient(180deg, rgba(0,229,255,.06), rgba(139,92,246,.03)), #08081a",
                  border: "1px solid rgba(0,229,255,.28)",
                  borderRadius: "8px",
                  padding: "20px",
                  transition: "all .2s ease",
                  boxShadow: "0 0 24px rgba(0,229,255,.1)",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = "rgba(255,45,149,.6)";
                  e.currentTarget.style.boxShadow = "0 0 32px rgba(255,45,149,.3)";
                  e.currentTarget.style.transform = "translateY(-4px)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = "rgba(0,229,255,.28)";
                  e.currentTarget.style.boxShadow = "0 0 24px rgba(0,229,255,.1)";
                  e.currentTarget.style.transform = "translateY(0)";
                }}
              >
                {/* Time control + status */}
                <div style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "16px",
                }}>
                  <span style={{
                    fontFamily: "Chakra Petch, sans-serif",
                    fontSize: "11px",
                    color: "#00e5ff",
                    textTransform: "uppercase",
                    letterSpacing: ".14em",
                    padding: "4px 10px",
                    background: "rgba(0,229,255,.1)",
                    border: "1px solid rgba(0,229,255,.35)",
                    borderRadius: "4px",
                    fontWeight: 700,
                  }}>
                    {game.timeControl.mode || "Rapid"} {game.timeControl.minutes}+{game.timeControl.increment}
                  </span>
                  <span style={{
                    fontFamily: "Chakra Petch, sans-serif",
                    fontSize: "10px",
                    color: "#b6ff3c",
                    textTransform: "uppercase",
                    letterSpacing: ".1em",
                  }}>
                    ● LIVE
                  </span>
                </div>

                {/* White player */}
                <div style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  marginBottom: "10px",
                  padding: "10px",
                  background: "rgba(255,255,255,.04)",
                  borderRadius: "6px",
                }}>
                  <div style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "6px",
                    background: "linear-gradient(135deg, #00e5ff, #a8f8ff)",
                    color: "#050510",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontFamily: "Orbitron, sans-serif",
                    fontWeight: 800,
                    fontSize: "14px",
                  }}>
                    {game.whitePlayer.charAt(0).toUpperCase()}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{
                      fontFamily: "Chakra Petch, sans-serif",
                      fontSize: "13px",
                      fontWeight: 700,
                      color: "#fff",
                      textTransform: "uppercase",
                    }}>
                      {game.whitePlayer}
                    </div>
                    <div style={{ fontSize: "11px", color: "#7d8ba8" }}>
                      ⚪ White • {game.whiteRating}
                    </div>
                  </div>
                  <div style={{
                    fontFamily: "Orbitron, sans-serif",
                    fontSize: "18px",
                    fontWeight: 800,
                    color: game.turn === "w" ? "#00e5ff" : "#7d8ba8",
                    textShadow: game.turn === "w" ? "0 0 12px #00e5ff" : "none",
                  }}>
                    {Math.floor(game.whiteTime / 60)}:{String(game.whiteTime % 60).padStart(2, "0")}
                  </div>
                </div>

                {/* VS */}
                <div style={{
                  textAlign: "center",
                  color: "#5a6684",
                  fontSize: "10px",
                  fontFamily: "Chakra Petch, sans-serif",
                  letterSpacing: ".2em",
                  margin: "6px 0",
                }}>
                  VS
                </div>

                {/* Black player */}
                <div style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  marginBottom: "16px",
                  padding: "10px",
                  background: "rgba(255,255,255,.04)",
                  borderRadius: "6px",
                }}>
                  <div style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "6px",
                    background: "linear-gradient(135deg, #8b5cf6, #ff2d95)",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontFamily: "Orbitron, sans-serif",
                    fontWeight: 800,
                    fontSize: "14px",
                  }}>
                    {game.blackPlayer.charAt(0).toUpperCase()}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{
                      fontFamily: "Chakra Petch, sans-serif",
                      fontSize: "13px",
                      fontWeight: 700,
                      color: "#fff",
                      textTransform: "uppercase",
                    }}>
                      {game.blackPlayer}
                    </div>
                    <div style={{ fontSize: "11px", color: "#7d8ba8" }}>
                      ⚫ Black • {game.blackRating}
                    </div>
                  </div>
                  <div style={{
                    fontFamily: "Orbitron, sans-serif",
                    fontSize: "18px",
                    fontWeight: 800,
                    color: game.turn === "b" ? "#00e5ff" : "#7d8ba8",
                    textShadow: game.turn === "b" ? "0 0 12px #00e5ff" : "none",
                  }}>
                    {Math.floor(game.blackTime / 60)}:{String(game.blackTime % 60).padStart(2, "0")}
                  </div>
                </div>

                {/* Stats */}
                <div style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: "11px",
                  color: "#7d8ba8",
                  marginBottom: "16px",
                  fontFamily: "Chakra Petch, sans-serif",
                }}>
                  <span>Moves: {game.moveCount}</span>
                  <span>👁 {game.spectators} watching</span>
                </div>

                {/* Watch button — Hiten ka spectator kaam karega */}
                <Link
                  to={`/watch/${game.roomId}`}
                  style={{
                    display: "block",
                    width: "100%",
                    padding: "12px",
                    textAlign: "center",
                    background: "linear-gradient(90deg, #ff2d95, #ff6bb0)",
                    color: "#fff",
                    textDecoration: "none",
                    borderRadius: "6px",
                    fontFamily: "Chakra Petch, sans-serif",
                    fontSize: "12px",
                    fontWeight: 800,
                    letterSpacing: ".14em",
                    textTransform: "uppercase",
                    boxShadow: "0 0 20px rgba(255,45,149,.4)",
                    transition: "all .2s ease",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.boxShadow = "0 0 30px rgba(255,45,149,.7)";
                    e.currentTarget.style.transform = "translateY(-2px)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.boxShadow = "0 0 20px rgba(255,45,149,.4)";
                    e.currentTarget.style.transform = "translateY(0)";
                  }}
                >
                  👁 Watch Game
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default LiveGames;