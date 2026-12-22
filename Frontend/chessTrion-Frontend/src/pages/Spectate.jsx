import { useEffect, useState, useRef, useMemo } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getSocket } from "../lib/socket";
import { Chess } from "../lib/chessjs";
import ChessBoard from "../components/ChessBoard";

function useSpectator(roomId) {
  const gameRef = useRef(new Chess());
  const gameOverRef = useRef(false);

  const [board, setBoard] = useState(gameRef.current.board());
  const [history, setHistory] = useState([]);
  const [whiteTime, setWhiteTime] = useState(0);
  const [blackTime, setBlackTime] = useState(0);
  const [turn, setTurn] = useState("w");
  const [whitePlayer, setWhitePlayer] = useState({});
  const [blackPlayer, setBlackPlayer] = useState({});
  const [timeControl, setTimeControl] = useState({});
  const [chatMessages, setChatMessages] = useState([]);
  const [gameOver, setGameOver] = useState(false);
  const [gameOverInfo, setGameOverInfo] = useState(null);
  const [spectatorCount, setSpectatorCount] = useState(1);
  const [lastMove, setLastMove] = useState(null);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    if (!roomId) {
      setInvalid(true);
      return undefined;
    }
    const socket = getSocket();
    socket.emit("joinAsSpectator", { roomId });

    const finish = (title, message) => {
      if (gameOverRef.current) return;
      gameOverRef.current = true;
      setGameOver(true);
      setGameOverInfo({ title, message });
    };

    const onState = (data) => {
      gameRef.current = new Chess();
      if (Array.isArray(data.moves)) {
        data.moves.forEach((m) => {
          try {
            gameRef.current.move(m);
          } catch {}
        });
      }
      setBoard(gameRef.current.board());
      setHistory(gameRef.current.history({ verbose: true }));
      setWhiteTime(Math.max(0, data.whiteTime || 0));
      setBlackTime(Math.max(0, data.blackTime || 0));
      setTurn(data.turn || "w");
      setWhitePlayer(data.whitePlayer || {});
      setBlackPlayer(data.blackPlayer || {});
      setTimeControl(data.timeControl || {});
      setChatMessages(data.chat || []);
      if (data.moves && data.moves.length > 0) {
        const last = data.moves[data.moves.length - 1];
        setLastMove({ from: last.from, to: last.to });
      }
      const g = gameRef.current;
      if (g.in_checkmate()) {
        finish(
          "Checkmate",
          `${g.turn() === "w" ? "Black" : "White"} wins by checkmate.`,
        );
      } else if (g.in_draw()) {
        finish("Draw", "The game ended in a draw.");
      }
    };

    const onMove = (moveData) => {
      const move = gameRef.current.move(moveData);
      if (!move) return;
      setBoard(gameRef.current.board());
      setHistory(gameRef.current.history({ verbose: true }));
      setLastMove({ from: move.from, to: move.to });
    };

    const onTimer = (data) => {
      setWhiteTime(Math.max(0, data.whiteTime || 0));
      setBlackTime(Math.max(0, data.blackTime || 0));
      setTurn(data.turn || "w");
    };
    const onChat = (msg) => setChatMessages((prev) => [...prev, msg]);
    const onCount = (data) => setSpectatorCount(data.count || 1);
    const onTimeOut = ({ winner }) =>
      finish("Time Out", `${winner === "w" ? "White" : "Black"} wins on time!`);
    const onResigned = () => finish("Resignation", "A player resigned.");
    const onDrawAccepted = () =>
      finish("Draw", "Both players agreed to a draw.");
    const onAborted = () => finish("Aborted", "The game was aborted.");
    const onFirstMoveTimeout = () =>
      finish("Aborted", "No moves were made in time.");
    const onGameEnded = () => finish("Game Ended", "The match has ended.");
    const onError = (data) => {
      setInvalid(true);
      console.error("Spectator error:", data.message);
    };

    socket.on("onlineGameState", onState);
    socket.on("opponentMove", onMove);
    socket.on("timerUpdate", onTimer);
    socket.on("chatMessage", onChat);
    socket.on("spectatorCountUpdate", onCount);
    socket.on("timeOut", onTimeOut);
    socket.on("opponentResigned", onResigned);
    socket.on("drawAccepted", onDrawAccepted);
    socket.on("gameAborted", onAborted);
    socket.on("firstMoveTimeout", onFirstMoveTimeout);
    socket.on("gameEnded", onGameEnded);
    socket.on("spectatorError", onError);

    return () => {
      socket.emit("leaveSpectator", { roomId });
      socket.off("onlineGameState", onState);
      socket.off("opponentMove", onMove);
      socket.off("timerUpdate", onTimer);
      socket.off("chatMessage", onChat);
      socket.off("spectatorCountUpdate", onCount);
      socket.off("timeOut", onTimeOut);
      socket.off("opponentResigned", onResigned);
      socket.off("drawAccepted", onDrawAccepted);
      socket.off("gameAborted", onAborted);
      socket.off("firstMoveTimeout", onFirstMoveTimeout);
      socket.off("gameEnded", onGameEnded);
      socket.off("spectatorError", onError);
    };
  }, [roomId]);

  const formatTime = (s) => {
    const sec = Math.max(0, s);
    return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  };

  const checkedSquare = useMemo(() => {
    try {
      if (!gameRef.current.in_check()) return null;
    } catch {
      return null;
    }
    const t = gameRef.current.turn();
    const b = gameRef.current.board();
    const files = ["a", "b", "c", "d", "e", "f", "g", "h"];
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const piece = b[row][col];
        if (piece && piece.type === "k" && piece.color === t) {
          return `${files[col]}${8 - row}`;
        }
      }
    }
    return null;
  }, [board]);

  return {
    board,
    history,
    whiteTime,
    blackTime,
    turn,
    whitePlayer,
    blackPlayer,
    timeControl,
    chatMessages,
    gameOver,
    gameOverInfo,
    spectatorCount,
    lastMove,
    invalid,
    formatTime,
    checkedSquare,
  };
}

const Spectate = () => {
  const { roomId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const preferenceKey = (name) =>
    `chesstrion:${user?.id || user?._id || "guest"}:${name}`;
  const currentTheme =
    localStorage.getItem(preferenceKey("boardTheme")) ||
    user?.boardTheme ||
    "classic";
  const pieceTheme =
    localStorage.getItem(preferenceKey("pieceStyle")) ||
    user?.pieceStyle ||
    "classic";

  const spec = useSpectator(roomId);
  const [showChat, setShowChat] = useState(false);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    if (spec.invalid) navigate("/live-games", { replace: true });
  }, [spec.invalid, navigate]);

  if (spec.invalid) return null;

  const isWhiteTurn = spec.turn === "w";
  const historyPairs = [];
  for (let i = 0; i < spec.history.length; i += 2) {
    historyPairs.push({
      num: i / 2 + 1,
      white: spec.history[i]?.san,
      black: spec.history[i + 1]?.san,
    });
  }

  return (
    <>
      <style>{`
        @import url("https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=Orbitron:wght@500;600;700;800;900&family=Inter:wght@400;500;600;700&display=swap");

.sp-page {
  position: relative;
  background: #050510;
  min-height: 100vh;
  color: #e8f4ff;
  font-family: "Inter", system-ui, sans-serif;
  overflow-x: hidden;
}
.sp-page::before {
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
}
.sp-page > * {
  position: relative;
  z-index: 1;
}

.sp-layout {
  display: grid;
  grid-template-columns: minmax(0, 600px) 320px;
  gap: 20px;
  max-width: 960px;
  margin: 0 auto;
  padding: 24px 16px 40px;
  align-items: start;
  width: 100%;
}
@media (max-width: 760px) {
  .sp-layout {
    grid-template-columns: 1fr;
    padding: 16px 12px 32px;
  }
}

.sp-topbar {
  max-width: 960px;
  margin: 0 auto;
  padding: 20px 16px 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.sp-back {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: #7d8ba8;
  font-family: "Chakra Petch", sans-serif;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  text-decoration: none;
  transition: color 0.18s ease;
}
.sp-back:hover {
  color: #00e5ff;
  text-shadow: 0 0 12px rgba(0, 229, 255, 0.7);
}
.sp-badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  background: rgba(255, 45, 149, 0.1);
  border: 1px solid rgba(255, 45, 149, 0.4);
  border-radius: 999px;
  color: #ff6bb0;
  font-family: "Chakra Petch", sans-serif;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  box-shadow: 0 0 18px rgba(255, 45, 149, 0.3);
}

.sp-board-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.sp-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background: rgba(0, 229, 255, 0.03);
  border: 1px solid rgba(0, 229, 255, 0.16);
  border-radius: 6px;
  transition:
    border-color 0.2s ease,
    background 0.2s ease,
    box-shadow 0.2s ease;
}
.sp-strip.active-turn {
  border-color: rgba(0, 229, 255, 0.6);
  background: rgba(0, 229, 255, 0.08);
  box-shadow:
    inset 0 0 14px rgba(0, 229, 255, 0.18),
    0 0 22px rgba(0, 229, 255, 0.28);
}
.sp-player-left {
  display: flex;
  align-items: center;
  gap: 12px;
}
.sp-avatar {
  width: 38px;
  height: 38px;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: "Orbitron", sans-serif;
  font-weight: 800;
  font-size: 15px;
  flex-shrink: 0;
}
.sp-avatar.white-av {
  background: linear-gradient(135deg, #00e5ff, #a8f8ff);
  color: #050510;
  box-shadow: 0 0 14px rgba(0, 229, 255, 0.55);
}
.sp-avatar.black-av {
  background: linear-gradient(135deg, #8b5cf6, #ff2d95);
  color: #fff;
  box-shadow: 0 0 14px rgba(139, 92, 246, 0.55);
}
.sp-player-name {
  font-family: "Chakra Petch", system-ui, sans-serif;
  font-size: 13.5px;
  font-weight: 700;
  color: #fff;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.sp-player-rating {
  font-family: "Chakra Petch", system-ui, sans-serif;
  font-size: 11px;
  color: #7d8ba8;
  margin-top: 3px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}
.sp-clock {
  font-family: "Orbitron", system-ui, sans-serif;
  font-size: 23px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  color: #fff;
  min-width: 80px;
  text-align: right;
  letter-spacing: 0.02em;
  text-shadow: 0 0 14px rgba(0, 229, 255, 0.4);
}
.sp-strip.active-turn .sp-clock {
  color: #00e5ff;
  text-shadow: 0 0 16px rgba(0, 229, 255, 0.7);
}
.sp-strip.low-time .sp-clock {
  color: #ff6bb0 !important;
  text-shadow: 0 0 16px rgba(255, 45, 149, 0.8);
}

.sp-status-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 4px;
}
.sp-turn-label {
  font-family: "Chakra Petch", system-ui, sans-serif;
  font-size: 11.5px;
  color: #7d8ba8;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.sp-watch-badge {
  font-family: "Chakra Petch", system-ui, sans-serif;
  font-size: 10.5px;
  font-weight: 700;
  padding: 5px 14px;
  border-radius: 4px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  background: rgba(255, 45, 149, 0.1);
  color: #ff6bb0;
  border: 1px solid rgba(255, 45, 149, 0.4);
  box-shadow: inset 0 0 10px rgba(255, 45, 149, 0.15);
}

.sp-board-wrap {
  width: 100%;
  border-radius: 8px;
  padding: 2px;
  background: linear-gradient(
    135deg,
    rgba(0, 229, 255, 0.5),
    rgba(255, 45, 149, 0.35)
  );
  box-shadow: 0 0 40px rgba(0, 229, 255, 0.28);
}

.sp-side-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.sp-side-card {
  position: relative;
  background:
    linear-gradient(180deg, rgba(0, 229, 255, 0.06), rgba(139, 92, 246, 0.03)),
    #08081a;
  border: 1px solid rgba(0, 229, 255, 0.28);
  border-radius: 8px;
  padding: 18px;
  box-shadow:
    0 0 28px rgba(0, 229, 255, 0.12),
    inset 0 0 28px rgba(0, 229, 255, 0.03);
}
.sp-moves-label {
  font-family: "Chakra Petch", system-ui, sans-serif;
  font-size: 10.5px;
  color: #00e5ff;
  text-transform: uppercase;
  letter-spacing: 0.22em;
  margin-bottom: 10px;
  font-weight: 700;
  text-shadow: 0 0 10px rgba(0, 229, 255, 0.5);
}
.sp-move-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 340px;
  overflow-y: auto;
  padding-right: 4px;
}
.sp-move-list::-webkit-scrollbar {
  width: 6px;
}
.sp-move-list::-webkit-scrollbar-thumb {
  background: rgba(0, 229, 255, 0.3);
  border-radius: 3px;
}
.sp-move-item {
  background: rgba(0, 229, 255, 0.03);
  border: 1px solid rgba(0, 229, 255, 0.15);
  border-radius: 4px;
  padding: 9px 12px;
  font-family: "Chakra Petch", system-ui, sans-serif;
  font-size: 12.5px;
  color: #b8c6dd;
  letter-spacing: 0.04em;
}
.sp-move-item strong {
  color: #00e5ff;
  margin-right: 6px;
  font-family: "Orbitron", sans-serif;
  font-weight: 800;
  text-shadow: 0 0 8px rgba(0, 229, 255, 0.5);
}
.sp-move-item span {
  color: #7d8ba8;
  font-size: 11px;
  margin-left: 6px;
}

.sp-btn {
  width: 100%;
  min-height: 44px;
  border-radius: 4px;
  font-family: "Chakra Petch", system-ui, sans-serif;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  cursor: pointer;
  border: 1px solid rgba(0, 229, 255, 0.3);
  background: rgba(0, 229, 255, 0.05);
  color: #00e5ff;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}
.sp-btn:hover {
  background: rgba(0, 229, 255, 0.14);
  border-color: #00e5ff;
  color: #a8f8ff;
  box-shadow:
    inset 0 0 16px rgba(0, 229, 255, 0.18),
    0 0 18px rgba(0, 229, 255, 0.4);
}

.sp-chat-panel {
  position: fixed;
  bottom: 90px;
  right: 20px;
  width: 320px;
  max-height: 420px;
  background:
    linear-gradient(180deg, rgba(0, 229, 255, 0.08), rgba(139, 92, 246, 0.04)),
    #08081a;
  border: 1px solid rgba(0, 229, 255, 0.35);
  border-radius: 8px;
  box-shadow: 0 0 40px rgba(0, 229, 255, 0.25);
  display: flex;
  flex-direction: column;
  z-index: 80;
  overflow: hidden;
}
.sp-chat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid rgba(0, 229, 255, 0.2);
}
.sp-chat-head span {
  font-family: "Chakra Petch", sans-serif;
  font-size: 11px;
  color: #00e5ff;
  text-transform: uppercase;
  letter-spacing: 0.22em;
  font-weight: 700;
  text-shadow: 0 0 10px rgba(0, 229, 255, 0.5);
}
.sp-chat-close {
  background: transparent;
  border: none;
  color: #7d8ba8;
  cursor: pointer;
  font-size: 16px;
}
.sp-chat-close:hover {
  color: #ff6bb0;
}
.sp-chat-msgs {
  flex: 1;
  overflow-y: auto;
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 160px;
  max-height: 280px;
}
.sp-chat-empty {
  color: #5a6684;
  font-family: "Chakra Petch", sans-serif;
  font-size: 11px;
  text-align: center;
  padding: 20px 0;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}
.sp-chat-msg {
  display: flex;
  flex-direction: column;
  gap: 2px;
  align-items: flex-start;
}
.sp-chat-sender {
  font-family: "Chakra Petch", sans-serif;
  font-size: 10px;
  color: #7d8ba8;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.sp-chat-bubble {
  max-width: 85%;
  padding: 8px 12px;
  border-radius: 6px;
  font-size: 13px;
  line-height: 1.4;
  word-wrap: break-word;
  background: rgba(255, 255, 255, 0.08);
  color: #e8f4ff;
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.sp-gameover-overlay {
  position: fixed;
  inset: 0;
  background: rgba(5, 5, 16, 0.9);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  z-index: 90;
  display: grid;
  place-items: center;
}
.sp-gameover-card {
  position: relative;
  background:
    linear-gradient(180deg, rgba(0, 229, 255, 0.08), rgba(139, 92, 246, 0.04)),
    #08081a;
  border: 1px solid rgba(0, 229, 255, 0.4);
  border-radius: 8px;
  padding: 40px 34px;
  text-align: center;
  width: min(90%, 380px);
  box-shadow:
    0 0 70px rgba(0, 229, 255, 0.28),
    0 0 120px rgba(255, 45, 149, 0.15);
}
.sp-gameover-kicker {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  font-family: "Chakra Petch", sans-serif;
  font-size: 11px;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: #00e5ff;
  font-weight: 700;
  margin-bottom: 16px;
}
.sp-gameover-card h2 {
  font-family: "Orbitron", sans-serif;
  font-size: 26px;
  font-weight: 800;
  color: #fff;
  margin: 0 0 12px;
  text-transform: uppercase;
  text-shadow: 0 0 26px rgba(0, 229, 255, 0.4);
}
.sp-gameover-card p {
  font-family: "Chakra Petch", sans-serif;
  font-size: 12.5px;
  color: #b8c6dd;
  margin-bottom: 30px;
  line-height: 1.7;
  letter-spacing: 0.06em;
}
.sp-gameover-btn {
  min-height: 48px;
  border-radius: 4px;
  font-family: "Chakra Petch", sans-serif;
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  cursor: pointer;
  border: none;
  transition: all 0.2s ease;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  text-decoration: none;
  background: linear-gradient(90deg, #00e5ff, #a8f8ff);
  color: #050510;
  box-shadow:
    0 0 22px rgba(0, 229, 255, 0.55),
    inset 0 0 10px rgba(255, 255, 255, 0.4);
  padding: 0 28px;
}
.sp-gameover-btn:hover {
  transform: translateY(-2px);
  box-shadow:
    0 0 32px rgba(0, 229, 255, 0.85),
    0 0 60px rgba(0, 229, 255, 0.4);
}

@media (max-width: 760px) {
  .sp-clock {
    font-size: 20px;
    min-width: 70px;
  }
  .sp-chat-panel {
    right: 10px;
    bottom: 80px;
    width: calc(100% - 20px);
    max-width: 340px;
  }
}

      `}</style>

      <div className="sp-page">
        <div className="sp-topbar">
          <Link to="/live-games" className="sp-back">
            ← Live Games
          </Link>
          <span className="sp-badge">
            👁 SPECTATING · {spec.spectatorCount} watching
          </span>
        </div>

        <main>
          <div className="sp-layout">
            <div className="sp-board-panel">
              <div
                className={`sp-strip ${!isWhiteTurn && !spec.gameOver ? "active-turn" : ""} ${spec.blackTime <= 10 && spec.blackTime > 0 && !spec.gameOver ? "low-time" : ""}`}
              >
                <div className="sp-player-left">
                  <div className="sp-avatar black-av">
                    {spec.blackPlayer?.username?.charAt(0)?.toUpperCase() ||
                      "?"}
                  </div>
                  <div>
                    <div className="sp-player-name">
                      {spec.blackPlayer?.username || "Black"}
                    </div>
                    <div className="sp-player-rating">
                      {spec.timeControl?.label || ""}
                    </div>
                  </div>
                </div>
                <div className="sp-clock">
                  {spec.formatTime(spec.blackTime)}
                </div>
              </div>

              <div className="sp-status-bar">
                <span className="sp-turn-label">
                  {isWhiteTurn ? "White to move" : "Black to move"}
                </span>
                <span className="sp-watch-badge">
                  👁 {spec.spectatorCount} watching
                </span>
              </div>

              <div className="sp-board-wrap">
                <ChessBoard
                  board={spec.board}
                  orientation={flipped ? "b" : "w"}
                  selectedSquare={null}
                  legalMoves={[]}
                  lastMove={spec.lastMove}
                  premoves={null}
                  displayBoard={null}
                  checkedSquare={spec.checkedSquare}
                  theme={currentTheme}
                  pieceTheme={pieceTheme}
                  disabled={true}
                  onSquareClick={null}
                  onDragStart={null}
                  onDrop={null}
                />
              </div>

              <div
                className={`sp-strip ${isWhiteTurn && !spec.gameOver ? "active-turn" : ""} ${spec.whiteTime <= 10 && spec.whiteTime > 0 && !spec.gameOver ? "low-time" : ""}`}
              >
                <div className="sp-player-left">
                  <div className="sp-avatar white-av">
                    {spec.whitePlayer?.username?.charAt(0)?.toUpperCase() ||
                      "?"}
                  </div>
                  <div>
                    <div className="sp-player-name">
                      {spec.whitePlayer?.username || "White"}
                    </div>
                    <div className="sp-player-rating">
                      {spec.timeControl?.label || ""}
                    </div>
                  </div>
                </div>
                <div className="sp-clock">
                  {spec.formatTime(spec.whiteTime)}
                </div>
              </div>
            </div>

            <div className="sp-side-panel">
              <div className="sp-side-card">
                <div
                  style={{ display: "flex", gap: "8px", marginBottom: "10px" }}
                >
                  <button
                    type="button"
                    className="sp-btn"
                    onClick={() => setFlipped((f) => !f)}
                  >
                    ⟲ Flip Board
                  </button>
                </div>
                <button
                  type="button"
                  className="sp-btn"
                  onClick={() => setShowChat((s) => !s)}
                >
                  💬 {showChat ? "Hide Chat" : "Show Chat"}
                </button>
              </div>

              <div className="sp-side-card" style={{ flex: 1 }}>
                <div className="sp-moves-label">Move History</div>
                <div className="sp-move-list">
                  {historyPairs.length === 0 ? (
                    <p
                      style={{
                        color: "#7d8ba8",
                        fontSize: "12px",
                        fontFamily: "'Chakra Petch', sans-serif",
                        letterSpacing: "0.14em",
                        textTransform: "uppercase",
                        textAlign: "center",
                        padding: "16px 8px",
                      }}
                    >
                      No moves yet.
                    </p>
                  ) : (
                    historyPairs.map((move, i) => (
                      <div key={i} className="sp-move-item">
                        <strong>{move.num}.</strong> {move.white}{" "}
                        {move.black && <span>{move.black}</span>}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </main>

        {spec.gameOver && spec.gameOverInfo && (
          <div className="sp-gameover-overlay">
            <div className="sp-gameover-card">
              <div className="sp-gameover-kicker">[ Game Over ]</div>
              <h2>{spec.gameOverInfo.title}</h2>
              <p>{spec.gameOverInfo.message}</p>
              <Link to="/live-games" className="sp-gameover-btn">
                ← Back to Live Games
              </Link>
            </div>
          </div>
        )}

        {showChat && !spec.gameOver && (
          <div className="sp-chat-panel">
            <div className="sp-chat-head">
              <span>Match Chat (Read-Only)</span>
              <button
                className="sp-chat-close"
                onClick={() => setShowChat(false)}
              >
                ✕
              </button>
            </div>
            <div className="sp-chat-msgs">
              {spec.chatMessages.length === 0 ? (
                <div className="sp-chat-empty">No messages yet</div>
              ) : (
                spec.chatMessages.map((msg) => (
                  <div key={msg.id} className="sp-chat-msg">
                    <span className="sp-chat-sender">{msg.sender}</span>
                    <div className="sp-chat-bubble">{msg.message}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default Spectate;
