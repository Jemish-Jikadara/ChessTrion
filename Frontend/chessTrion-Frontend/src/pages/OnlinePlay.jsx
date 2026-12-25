import { useEffect, useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import ChessBoard from "../components/ChessBoard";
import useOnlineGame from "../hooks/useOnlineGame";
import api from "../api/axios";
import { getSocket } from "../lib/socket";

const OnlinePlay = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
    // ── Status tracking for challenge system ──
useEffect(() => {
  if (!user) return;
  const socket = getSocket();
  socket.emit("setStatus", { status: "playing" });
  return () => {
    socket.emit("setStatus", { status: "idle" });
  };
}, [user]);
  const preferenceKey = (name) => `chesstrion:${user?.id || user?._id || 'guest'}:${name}`;
  const savedSoundPreference = localStorage.getItem(preferenceKey('moveSoundsEnabled'));
  const online = useOnlineGame({
    user,
    moveSoundsEnabled: savedSoundPreference === null
      ? user?.moveSoundsEnabled !== false
      : savedSoundPreference === 'true',
  });

  const currentTheme = localStorage.getItem(preferenceKey('boardTheme')) || user?.boardTheme || 'classic';
  const [showResignOverlay, setShowResignOverlay] = useState(false);
  const [showGameOver, setShowGameOver] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const chatEndRef = useRef(null);

  // ✅ Report states
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState("cheating");
  const [reportDescription, setReportDescription] = useState("");
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportMessage, setReportMessage] = useState("");

  useEffect(() => {
    if (online.invalid) {
      navigate("/online");
    }
  }, [online.invalid, navigate]);

  useEffect(() => {
    setShowGameOver(online.gameOver);
  }, [online.gameOver]);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [online.chatMessages]);

  const handleResign = () => setShowResignOverlay(true);
  const confirmResign = () => {
    setShowResignOverlay(false);
    online.resign();
  };
  const handleDrawOffer = () => online.offerDraw();
  const handleAcceptDraw = () => online.acceptDraw();
  const handleDeclineDraw = () => online.declineDraw();
  const handleAbort = () => online.abort();
  const handleChat = () => setShowChat((prev) => !prev);

  const handleSendChat = () => {
    if (!chatInput.trim()) return;
    online.sendChatMessage(chatInput);
    setChatInput("");
  };

  const handleChatKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendChat();
    }
  };

  const handleCloseGameOver = () => setShowGameOver(false);

  // ✅ Report handlers
  const handleOpenReport = () => {
    setShowReportModal(true);
    setReportReason("cheating");
    setReportDescription("");
    setReportMessage("");
  };

  const handleCloseReport = () => {
    setShowReportModal(false);
    setReportMessage("");
  };

  const handleSubmitReport = async () => {
    if (!online.opponent?.username) {
      setReportMessage("Opponent not found.");
      return;
    }

    setReportSubmitting(true);
    setReportMessage("");

    try {
      const res = await api.post("/api/reports", {
        reportedUsername: online.opponent.username,
        gameId: online.roomId || null,
        reason: reportReason,
        description: reportDescription.trim(),
      });

      if (res.data.success) {
        setReportMessage("✅ Report submitted. Admin will review it.");
        setTimeout(() => {
          setShowReportModal(false);
          setReportMessage("");
        }, 1800);
      } else {
        setReportMessage(res.data.message || "Failed to submit report.");
      }
    } catch (err) {
      setReportMessage(err?.response?.data?.message || "Failed to submit report.");
    } finally {
      setReportSubmitting(false);
    }
  };

  if (online.invalid) return null;

  const isMyTurn = online.turn === online.playerColor;
  const myTime =
    online.playerColor === "w" ? online.whiteTime : online.blackTime;
  const oppTime =
    online.playerColor === "w" ? online.blackTime : online.whiteTime;

  const historyPairs = [];
  for (let i = 0; i < online.history.length; i += 2) {
    historyPairs.push({
      num: i / 2 + 1,
      white: online.history[i]?.san,
      black: online.history[i + 1]?.san,
    });
  }

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=Orbitron:wght@500;600;700;800;900&family=Inter:wght@400;500;600;700&display=swap');

        .og-page {
          position:relative;
          background:#050510;
          min-height:100vh;
          display:flex;
          flex-direction:column;
          font-family:'Inter', system-ui, sans-serif;
          color:#e8f4ff;
          overflow-x:hidden;
        }

        .og-page::before{
          content:'';
          position:fixed;
          inset:0;
          background-image:
            linear-gradient(rgba(0,229,255,0.045) 1px, transparent 1px),
            linear-gradient(90deg, rgba(0,229,255,0.045) 1px, transparent 1px);
          background-size:52px 52px;
          mask-image:radial-gradient(ellipse 80% 60% at 50% 40%, #000 20%, transparent 80%);
          -webkit-mask-image:radial-gradient(ellipse 80% 60% at 50% 40%, #000 20%, transparent 80%);
          pointer-events:none;
          z-index:0;
          animation:og-grid 24s linear infinite;
        }

        .og-page::after{
          content:'';
          position:fixed;
          inset:0;
          background:
            radial-gradient(700px 400px at 12% 8%, rgba(0,229,255,0.14), transparent 60%),
            radial-gradient(600px 400px at 92% 20%, rgba(255,45,149,0.10), transparent 60%),
            radial-gradient(800px 500px at 50% 110%, rgba(139,92,246,0.12), transparent 60%);
          pointer-events:none;
          z-index:0;
        }

        @keyframes og-grid{
          0%{ background-position:0 0, 0 0; }
          100%{ background-position:52px 52px, 52px 52px; }
        }

        .og-page > *{ position:relative; z-index:1; }

        .og-layout {
          flex:1;
          display:grid;
          grid-template-columns:minmax(0, 600px) 320px;
          gap:20px;
          max-width:960px;
          margin:0 auto;
          padding:24px 16px 40px;
          align-items:start;
          width:100%;
        }

        .og-board-panel {
          display:flex;
          flex-direction:column;
          gap:10px;
          position:relative;
        }

        .og-player-strip {
          display:flex;
          align-items:center;
          justify-content:space-between;
          padding:12px 16px;
          background:rgba(0,229,255,.03);
          border:1px solid rgba(0,229,255,.16);
          border-radius:6px;
          transition:border-color .2s ease, background .2s ease, box-shadow .2s ease;
        }

        .og-player-strip.active-turn {
          border-color:rgba(0,229,255,.6);
          background:rgba(0,229,255,.08);
          box-shadow:
            inset 0 0 14px rgba(0,229,255,.18),
            0 0 22px rgba(0,229,255,.28);
        }

        .og-player-left {
          display:flex;
          align-items:center;
          gap:12px;
        }

        .og-avatar {
          width:38px;
          height:38px;
          border-radius:6px;
          display:flex;
          align-items:center;
          justify-content:center;
          font-family:'Orbitron', sans-serif;
          font-weight:800;
          font-size:15px;
          flex-shrink:0;
        }

        .og-avatar.white-av {
          background:linear-gradient(135deg, #00e5ff, #a8f8ff);
          color:#050510;
          box-shadow:0 0 14px rgba(0,229,255,.55);
        }

        .og-avatar.black-av {
          background:linear-gradient(135deg, #8b5cf6, #ff2d95);
          color:#fff;
          box-shadow:0 0 14px rgba(139,92,246,.55);
        }

        .og-player-name {
          font-family:'Chakra Petch', system-ui, sans-serif;
          font-size:13.5px;
          font-weight:700;
          color:#fff;
          line-height:1.2;
          letter-spacing:0.06em;
          text-transform:uppercase;
        }

        .og-player-rating {
          font-family:'Chakra Petch', system-ui, sans-serif;
          font-size:11px;
          color:#7d8ba8;
          margin-top:3px;
          letter-spacing:0.1em;
          text-transform:uppercase;
        }

        .og-disconnect-msg {
          font-family:'Chakra Petch', system-ui, sans-serif;
          font-size:10.5px;
          color:#ff6bb0;
          margin-top:3px;
          letter-spacing:0.12em;
          text-transform:uppercase;
          text-shadow:0 0 10px rgba(255,45,149,.6);
        }

        .og-player-clock {
          font-family:'Orbitron', system-ui, sans-serif;
          font-size:23px;
          font-weight:800;
          font-variant-numeric:tabular-nums;
          color:#fff;
          min-width:80px;
          text-align:right;
          letter-spacing:0.02em;
          text-shadow:0 0 14px rgba(0,229,255,.4);
        }

        .og-player-strip.active-turn .og-player-clock {
          color:#00e5ff;
          text-shadow:0 0 16px rgba(0,229,255,.7);
        }

        .og-player-strip.low-time .og-player-clock {
          color:#ff6bb0 !important;
          text-shadow:0 0 16px rgba(255,45,149,.8);
        }

        .og-board-wrap {
          width:100%;
          border-radius:8px;
          padding:2px;
          background:linear-gradient(135deg, rgba(0,229,255,.5), rgba(255,45,149,.35));
          box-shadow:0 0 40px rgba(0,229,255,.28);
        }

        .og-status-bar {
          display:flex;
          align-items:center;
          justify-content:space-between;
          padding:6px 4px;
        }

        .og-turn-label {
          font-family:'Chakra Petch', system-ui, sans-serif;
          font-size:11.5px;
          color:#7d8ba8;
          letter-spacing:0.12em;
          text-transform:uppercase;
        }

        .og-status-badge {
          font-family:'Chakra Petch', system-ui, sans-serif;
          font-size:10.5px;
          font-weight:700;
          padding:5px 14px;
          border-radius:4px;
          letter-spacing:0.14em;
          text-transform:uppercase;
        }

        .og-status-badge.active {
          background:rgba(0,229,255,.1);
          color:#00e5ff;
          border:1px solid rgba(0,229,255,.4);
          box-shadow:inset 0 0 10px rgba(0,229,255,.15);
        }

        .og-status-badge.check {
          background:rgba(255,45,149,.1);
          color:#ff6bb0;
          border:1px solid rgba(255,45,149,.4);
          box-shadow:inset 0 0 10px rgba(255,45,149,.15);
        }

        .og-status-badge.over {
          background:rgba(139,92,246,.12);
          color:#c4b5fd;
          border:1px solid rgba(139,92,246,.4);
          box-shadow:inset 0 0 10px rgba(139,92,246,.15);
        }

        .og-side-panel {
          display:flex;
          flex-direction:column;
          gap:14px;
        }

        .og-side-card {
          position:relative;
          background:
            linear-gradient(180deg, rgba(0,229,255,.06), rgba(139,92,246,.03)),
            #08081a;
          border:1px solid rgba(0,229,255,.28);
          border-radius:8px;
          padding:18px;
          box-shadow:
            0 0 28px rgba(0,229,255,.12),
            inset 0 0 28px rgba(0,229,255,.03);
        }

        .og-side-card-label {
          font-family:'Chakra Petch', system-ui, sans-serif;
          font-size:10.5px;
          color:#00e5ff;
          text-transform:uppercase;
          letter-spacing:0.22em;
          margin-bottom:12px;
          font-weight:700;
          text-shadow:0 0 10px rgba(0,229,255,.5);
        }

        .og-chat-panel {
          position:fixed;
          bottom:90px;
          right:20px;
          width:320px;
          max-height:420px;
          background:
            linear-gradient(180deg, rgba(0,229,255,.08), rgba(139,92,246,.04)),
            #08081a;
          border:1px solid rgba(0,229,255,.35);
          border-radius:8px;
          box-shadow:
            0 0 40px rgba(0,229,255,.25),
            0 0 80px rgba(255,45,149,.1);
          display:flex;
          flex-direction:column;
          z-index:80;
          overflow:hidden;
        }

        .og-chat-head {
          display:flex;
          align-items:center;
          justify-content:space-between;
          padding:12px 16px;
          border-bottom:1px solid rgba(0,229,255,.2);
        }

        .og-chat-head span {
          font-family:'Chakra Petch', sans-serif;
          font-size:11px;
          color:#00e5ff;
          text-transform:uppercase;
          letter-spacing:0.22em;
          font-weight:700;
          text-shadow:0 0 10px rgba(0,229,255,.5);
        }

        .og-chat-close {
          background:transparent;
          border:none;
          color:#7d8ba8;
          cursor:pointer;
          font-size:16px;
          line-height:1;
        }

        .og-chat-close:hover {
          color:#ff6bb0;
        }

        .og-chat-messages {
          flex:1;
          overflow-y:auto;
          padding:12px 16px;
          display:flex;
          flex-direction:column;
          gap:8px;
          min-height:160px;
          max-height:280px;
        }

        .og-chat-messages::-webkit-scrollbar {
          width:5px;
        }
        .og-chat-messages::-webkit-scrollbar-thumb {
          background:rgba(0,229,255,.3);
          border-radius:3px;
        }

        .og-chat-empty {
          color:#5a6684;
          font-family:'Chakra Petch', sans-serif;
          font-size:11px;
          text-align:center;
          padding:20px 0;
          letter-spacing:0.1em;
          text-transform:uppercase;
        }

        .og-chat-msg {
          display:flex;
          flex-direction:column;
          gap:2px;
        }

        .og-chat-msg.mine {
          align-items:flex-end;
        }

        .og-chat-msg.theirs {
          align-items:flex-start;
        }

        .og-chat-sender {
          font-family:'Chakra Petch', sans-serif;
          font-size:10px;
          color:#7d8ba8;
          letter-spacing:0.08em;
          text-transform:uppercase;
        }

        .og-chat-bubble {
          max-width:85%;
          padding:8px 12px;
          border-radius:6px;
          font-size:13px;
          line-height:1.4;
          word-wrap:break-word;
          font-family:'Inter', sans-serif;
        }

        .og-chat-msg.mine .og-chat-bubble {
          background:linear-gradient(90deg, #00e5ff, #a8f8ff);
          color:#050510;
          font-weight:600;
        }

        .og-chat-msg.theirs .og-chat-bubble {
          background:rgba(255,255,255,.08);
          color:#e8f4ff;
          border:1px solid rgba(255,255,255,.1);
        }

        .og-chat-input-row {
          display:flex;
          gap:6px;
          padding:10px 12px;
          border-top:1px solid rgba(0,229,255,.2);
        }

        .og-chat-input {
          flex:1;
          padding:8px 12px;
          background:rgba(0,229,255,.04);
          border:1px solid rgba(0,229,255,.25);
          border-radius:4px;
          color:#fff;
          font-size:13px;
          outline:none;
          font-family:'Inter', sans-serif;
        }

        .og-chat-input:focus {
          border-color:#00e5ff;
          box-shadow:0 0 0 2px rgba(0,229,255,.15);
        }

        .og-chat-send {
          padding:8px 14px;
          background:linear-gradient(90deg, #00e5ff, #a8f8ff);
          border:none;
          border-radius:4px;
          color:#050510;
          font-family:'Chakra Petch', sans-serif;
          font-size:11px;
          font-weight:800;
          letter-spacing:0.1em;
          text-transform:uppercase;
          cursor:pointer;
        }

        .og-chat-send:disabled {
          opacity:0.4;
          cursor:not-allowed;
        }

        @media (max-width: 760px) {
          .og-chat-panel {
            right:10px;
            bottom:80px;
            width:calc(100% - 20px);
            max-width:340px;
          }
        }

        .og-actions {
          display:flex;
          flex-direction:column;
          gap:10px;
        }

        .og-btn {
          width:100%;
          min-height:44px;
          border-radius:4px;
          font-family:'Chakra Petch', system-ui, sans-serif;
          font-size:12px;
          font-weight:700;
          letter-spacing:0.14em;
          text-transform:uppercase;
          cursor:pointer;
          border:1px solid transparent;
          transition:all .2s ease;
          display:flex;
          align-items:center;
          justify-content:center;
          gap:8px;
        }

        .og-btn-resign {
          background:rgba(255,45,149,.06);
          border-color:rgba(255,45,149,.35);
          color:#ff6bb0;
          box-shadow:inset 0 0 10px rgba(255,45,149,.08);
        }

        .og-btn-resign:hover:not(:disabled) {
          background:rgba(255,45,149,.14);
          border-color:rgba(255,45,149,.7);
          color:#ff9ecb;
          box-shadow:
            inset 0 0 16px rgba(255,45,149,.15),
            0 0 18px rgba(255,45,149,.4);
        }

        .og-btn-draw {
          background:rgba(0,229,255,.05);
          border-color:rgba(0,229,255,.3);
          color:#00e5ff;
          box-shadow:inset 0 0 10px rgba(0,229,255,.08);
        }

        .og-btn-draw:hover:not(:disabled) {
          background:rgba(0,229,255,.14);
          border-color:#00e5ff;
          color:#a8f8ff;
          box-shadow:
            inset 0 0 16px rgba(0,229,255,.18),
            0 0 18px rgba(0,229,255,.4);
        }

        .og-btn-draw:disabled {
          opacity:0.35;
          cursor:not-allowed;
        }

        .og-btn-abort {
          background:rgba(139,92,246,.06);
          border-color:rgba(139,92,246,.35);
          color:#c4b5fd;
          box-shadow:inset 0 0 10px rgba(139,92,246,.08);
        }

        .og-btn-abort:hover:not(:disabled) {
          background:rgba(139,92,246,.14);
          border-color:rgba(139,92,246,.7);
          color:#ddd6fe;
          box-shadow:
            inset 0 0 16px rgba(139,92,246,.15),
            0 0 18px rgba(139,92,246,.4);
        }

        .og-btn-chat {
          background:rgba(182,255,60,.05);
          border-color:rgba(182,255,60,.35);
          color:#b6ff3c;
          box-shadow:inset 0 0 10px rgba(182,255,60,.08);
        }

        .og-btn-chat:hover:not(:disabled) {
          background:rgba(182,255,60,.14);
          border-color:rgba(182,255,60,.7);
          color:#d4ff85;
          box-shadow:
            inset 0 0 16px rgba(182,255,60,.15),
            0 0 18px rgba(182,255,60,.4);
        }

        /* ✅ Report button */
        .og-btn-report {
          background:rgba(255,45,149,.08);
          border-color:rgba(255,45,149,.45);
          color:#ff6bb0;
          box-shadow:inset 0 0 10px rgba(255,45,149,.1);
        }

        .og-btn-report:hover:not(:disabled) {
          background:rgba(255,45,149,.18);
          border-color:rgba(255,45,149,.85);
          color:#ff9ecb;
          box-shadow:
            inset 0 0 16px rgba(255,45,149,.2),
            0 0 18px rgba(255,45,149,.5);
        }

        .og-btn-report:disabled {
          opacity:0.4;
          cursor:not-allowed;
        }

        .og-moves-label {
          font-family:'Chakra Petch', system-ui, sans-serif;
          font-size:10.5px;
          color:#00e5ff;
          text-transform:uppercase;
          letter-spacing:0.22em;
          margin-bottom:10px;
          font-weight:700;
          text-shadow:0 0 10px rgba(0,229,255,.5);
        }

        .og-move-list {
          display:flex;
          flex-direction:column;
          gap:6px;
          max-height:340px;
          overflow-y:auto;
          scrollbar-width:thin;
          scrollbar-color:rgba(0,229,255,.3) transparent;
          padding-right:4px;
        }

        .og-move-list::-webkit-scrollbar {
          width:6px;
        }
        .og-move-list::-webkit-scrollbar-thumb {
          background:rgba(0,229,255,.3);
          border-radius:3px;
        }

        .og-move-item {
          background:rgba(0,229,255,.03);
          border:1px solid rgba(0,229,255,.15);
          border-radius:4px;
          padding:9px 12px;
          font-family:'Chakra Petch', system-ui, sans-serif;
          font-size:12.5px;
          color:#b8c6dd;
          letter-spacing:0.04em;
        }

        .og-move-item strong {
          color:#00e5ff;
          margin-right:6px;
          font-family:'Orbitron', sans-serif;
          font-weight:800;
          text-shadow:0 0 8px rgba(0,229,255,.5);
        }

        .og-move-item span {
          color:#7d8ba8;
          font-size:11px;
          margin-left:6px;
        }

        .og-draw-banner {
          background:rgba(0,229,255,.08);
          border:1px solid rgba(0,229,255,.4);
          border-radius:6px;
          padding:16px;
          text-align:center;
          box-shadow:
            inset 0 0 16px rgba(0,229,255,.12),
            0 0 24px rgba(0,229,255,.25);
        }

        .og-draw-banner p {
          font-family:'Chakra Petch', system-ui, sans-serif;
          font-size:12.5px;
          color:#a8f8ff;
          margin-bottom:14px;
          letter-spacing:0.12em;
          text-transform:uppercase;
        }

        .og-draw-banner-btns {
          display:flex;
          gap:10px;
        }

        .og-draw-accept {
          flex:1;
          min-height:40px;
          border-radius:4px;
          border:none;
          background:linear-gradient(90deg, #00e5ff, #a8f8ff);
          color:#050510;
          font-family:'Chakra Petch', sans-serif;
          font-weight:700;
          font-size:11.5px;
          letter-spacing:0.16em;
          text-transform:uppercase;
          cursor:pointer;
          box-shadow:
            0 0 18px rgba(0,229,255,.5),
            inset 0 0 8px rgba(255,255,255,.4);
          transition:all .2s ease;
        }

        .og-draw-accept:hover {
          box-shadow:
            0 0 26px rgba(0,229,255,.8),
            inset 0 0 10px rgba(255,255,255,.5);
        }

        .og-draw-decline {
          flex:1;
          min-height:40px;
          border-radius:4px;
          border:1px solid rgba(0,229,255,.3);
          background:transparent;
          color:#7d8ba8;
          font-family:'Chakra Petch', sans-serif;
          font-weight:700;
          font-size:11.5px;
          letter-spacing:0.16em;
          text-transform:uppercase;
          cursor:pointer;
          transition:all .2s ease;
        }

        .og-draw-decline:hover {
          border-color:rgba(0,229,255,.6);
          color:#a8f8ff;
          background:rgba(0,229,255,.08);
        }

        .og-confirm-overlay {
          position:fixed;
          inset:0;
          background:rgba(5,5,16,0.88);
          backdrop-filter:blur(8px);
          -webkit-backdrop-filter:blur(8px);
          z-index:100;
          display:grid;
          place-items:center;
        }

        .og-confirm-card {
          position:relative;
          background:
            linear-gradient(180deg, rgba(255,45,149,.08), rgba(139,92,246,.04)),
            #08081a;
          border:1px solid rgba(255,45,149,.4);
          border-radius:8px;
          padding:36px 30px;
          text-align:center;
          width:min(90%, 360px);
          box-shadow:
            0 0 60px rgba(255,45,149,.28),
            0 0 100px rgba(139,92,246,.15);
        }

        .og-confirm-card::before,
        .og-confirm-card::after {
          content:'';
          position:absolute;
          width:20px;
          height:20px;
          border:2px solid #ff2d95;
          filter:drop-shadow(0 0 8px rgba(255,45,149,.8));
          pointer-events:none;
        }
        .og-confirm-card::before { top:-2px; left:-2px; border-right:0; border-bottom:0; }
        .og-confirm-card::after { bottom:-2px; right:-2px; border-left:0; border-top:0; }

        .og-confirm-card h3 {
          font-family:'Orbitron', sans-serif;
          font-size:20px;
          font-weight:800;
          color:#fff;
          margin:0 0 12px;
          text-transform:uppercase;
          letter-spacing:0.04em;
        }

        .og-confirm-card p {
          font-family:'Chakra Petch', sans-serif;
          font-size:12.5px;
          color:#b8c6dd;
          margin-bottom:26px;
          line-height:1.6;
          letter-spacing:0.06em;
        }

        .og-confirm-btns {
          display:flex;
          gap:10px;
        }

        .og-confirm-yes {
          flex:1;
          min-height:46px;
          border-radius:4px;
          border:none;
          background:linear-gradient(90deg, #ff2d95, #ff6bb0);
          color:#fff;
          font-family:'Chakra Petch', sans-serif;
          font-weight:800;
          font-size:12px;
          letter-spacing:0.16em;
          text-transform:uppercase;
          cursor:pointer;
          box-shadow:
            0 0 20px rgba(255,45,149,.5),
            inset 0 0 8px rgba(255,255,255,.3);
          transition:all .2s ease;
        }

        .og-confirm-yes:hover {
          box-shadow:
            0 0 30px rgba(255,45,149,.8),
            inset 0 0 10px rgba(255,255,255,.4);
        }

        .og-confirm-no {
          flex:1;
          min-height:46px;
          border-radius:4px;
          border:1px solid rgba(0,229,255,.3);
          background:transparent;
          color:#7d8ba8;
          font-family:'Chakra Petch', sans-serif;
          font-weight:700;
          font-size:12px;
          letter-spacing:0.16em;
          text-transform:uppercase;
          cursor:pointer;
          transition:all .2s ease;
        }

        .og-confirm-no:hover {
          border-color:rgba(0,229,255,.6);
          color:#a8f8ff;
          background:rgba(0,229,255,.08);
        }

        .og-gameover-overlay {
          position:fixed;
          inset:0;
          background:rgba(5,5,16,0.9);
          backdrop-filter:blur(10px);
          -webkit-backdrop-filter:blur(10px);
          z-index:90;
          display:grid;
          place-items:center;
        }

        .og-gameover-card {
          position:relative;
          background:
            linear-gradient(180deg, rgba(0,229,255,.08), rgba(139,92,246,.04)),
            #08081a;
          border:1px solid rgba(0,229,255,.4);
          border-radius:8px;
          padding:40px 34px;
          text-align:center;
          width:min(90%, 380px);
          box-shadow:
            0 0 70px rgba(0,229,255,.28),
            0 0 120px rgba(255,45,149,.15);
        }

        .og-gameover-card::before,
        .og-gameover-card::after {
          content:'';
          position:absolute;
          width:24px;
          height:24px;
          border:2px solid #00e5ff;
          filter:drop-shadow(0 0 10px rgba(0,229,255,.9));
          pointer-events:none;
        }
        .og-gameover-card::before { top:-2px; left:-2px; border-right:0; border-bottom:0; }
        .og-gameover-card::after { bottom:-2px; right:-2px; border-left:0; border-top:0; }

        .og-gameover-kicker {
          display:inline-flex;
          align-items:center;
          gap:9px;
          font-family:'Chakra Petch', sans-serif;
          font-size:11px;
          letter-spacing:0.24em;
          text-transform:uppercase;
          color:#00e5ff;
          font-weight:700;
          margin-bottom:16px;
        }

        .og-gameover-kicker::before{
          content:'[';
          color:#a8f8ff;
          font-family:'Orbitron', sans-serif;
          font-weight:900;
        }
        .og-gameover-kicker::after{
          content:']';
          color:#a8f8ff;
          font-family:'Orbitron', sans-serif;
          font-weight:900;
        }

        .og-gameover-card h2 {
          font-family:'Orbitron', sans-serif;
          font-size:26px;
          font-weight:800;
          color:#fff;
          margin:0 0 12px;
          text-transform:uppercase;
          letter-spacing:0.02em;
          text-shadow:0 0 26px rgba(0,229,255,.4);
        }

        .og-gameover-card p {
          font-family:'Chakra Petch', sans-serif;
          font-size:12.5px;
          color:#b8c6dd;
          margin-bottom:30px;
          line-height:1.7;
          letter-spacing:0.06em;
        }

        .og-gameover-btns {
          display:flex;
          flex-direction:column;
          gap:12px;
        }

        .og-gameover-btn {
          min-height:48px;
          border-radius:4px;
          font-family:'Chakra Petch', sans-serif;
          font-size:12px;
          font-weight:800;
          letter-spacing:0.16em;
          text-transform:uppercase;
          cursor:pointer;
          border:1px solid transparent;
          transition:all .2s ease;
          display:flex;
          align-items:center;
          justify-content:center;
          text-decoration:none;
        }

        .og-gameover-btn.primary {
          background:linear-gradient(90deg, #00e5ff, #a8f8ff);
          color:#050510;
          box-shadow:
            0 0 22px rgba(0,229,255,.55),
            inset 0 0 10px rgba(255,255,255,.4);
        }

        .og-gameover-btn.primary:hover {
          box-shadow:
            0 0 32px rgba(0,229,255,.85),
            0 0 60px rgba(0,229,255,.4),
            inset 0 0 12px rgba(255,255,255,.5);
          transform:translateY(-2px);
        }

        .og-gameover-btn.secondary {
          background:rgba(0,229,255,.04);
          border:1px solid rgba(0,229,255,.3);
          color:#00e5ff;
          box-shadow:inset 0 0 10px rgba(0,229,255,.08);
        }

        .og-gameover-btn.secondary:hover {
          border-color:#00e5ff;
          color:#a8f8ff;
          background:rgba(0,229,255,.12);
          box-shadow:
            inset 0 0 16px rgba(0,229,255,.18),
            0 0 20px rgba(0,229,255,.4);
        }

        @media (max-width:760px) {
          .og-layout {
            grid-template-columns:1fr;
            padding:16px 12px 32px;
          }
          .og-player-clock {
            font-size:20px;
            min-width:70px;
          }
          .og-gameover-card,
          .og-confirm-card {
            padding:32px 22px;
          }
          .og-gameover-card h2 {
            font-size:22px;
          }
        }

        @media (max-width:420px) {
          .og-player-strip {
            padding:10px 12px;
          }
          .og-avatar {
            width:34px;
            height:34px;
            font-size:13px;
          }
          .og-player-name {
            font-size:12px;
          }
          .og-player-clock {
            font-size:18px;
            min-width:60px;
          }
        }
      `}</style>

      <div className="og-page">
        <main>
          <div className="og-layout">
            {/* LEFT: BOARD PANEL */}
            <div className="og-board-panel">
              <div
                className={`og-player-strip ${!isMyTurn && !online.gameOver ? "active-turn" : ""}`}
                id="ogOpponentStrip"
              >
                <div className="og-player-left">
                  <div className="og-avatar black-av" id="ogOpponentAvatar">
                    {online.opponent?.username?.charAt(0)?.toUpperCase() || "?"}
                  </div>
                  <div className="og-player-info">
                    <div className="og-player-name" id="ogOpponentName">
                      {online.opponent?.username || "Opponent"}
                    </div>
                    <div className="og-player-rating" id="ogOpponentRating">
                      {online.disconnectMessage ||
                        online.timeControl?.label ||
                        ""}
                    </div>
                  </div>
                </div>
                <div className="og-player-clock" id="ogOpponentClock">
                  {online.formatTime(oppTime)}
                </div>
              </div>

              <div className="og-status-bar">
                <span className="og-turn-label" id="ogTurnLabel">
                  {online.turn === "w" ? "White to move" : "Black to move"}
                </span>
                <span
                  className={`og-status-badge ${online.status.type}`}
                  id="ogStatusBadge"
                >
                  {online.status.text}
                </span>
              </div>

              <div className="og-board-wrap">
                <ChessBoard
                  board={online.board}
                  orientation={online.playerColor || "w"}
                  selectedSquare={online.selectedSquare}
                  legalMoves={online.legalMoves}
                  lastMove={online.lastMove}
                  premoves={online.premoves}
                  displayBoard={online.displayBoard}
                  theme={currentTheme}
                  pieceTheme={localStorage.getItem(preferenceKey('pieceStyle')) || user?.pieceStyle || 'classic'}
                  disabled={online.gameOver || online.turn !== online.playerColor}
                  onSquareClick={online.handleSquareClick}
                  onDragStart={online.handleDragStart}
                  onDrop={online.handleDrop}
                  onRightClick={() => online.clearPremoves()}
                />
              </div>

              <div
                className={`og-player-strip ${isMyTurn && !online.gameOver ? "active-turn" : ""} ${myTime <= 10 && myTime > 0 ? "low-time" : ""}`}
                id="ogMyStrip"
              >
                <div className="og-player-left">
                  <div className="og-avatar white-av" id="ogMyAvatar">
                    {user?.username?.charAt(0)?.toUpperCase() || "Y"}
                  </div>
                  <div className="og-player-info">
                    <div className="og-player-name" id="ogMyName">
                      {user?.username || "You"}
                    </div>
                    <div className="og-player-rating" id="ogMyRating">
                      {user?.rapidRating ||
                        user?.blitzRating ||
                        user?.bulletRating ||
                        1200}
                    </div>
                  </div>
                </div>
                <div className="og-player-clock" id="ogMyClock">
                  {online.formatTime(myTime)}
                </div>
              </div>
            </div>

            {/* RIGHT: SIDE PANEL */}
            <div className="og-side-panel">
              {online.drawOffered && (
                <div className="og-draw-banner" id="ogDrawBanner">
                  <p>Opponent offered a draw!</p>
                  <div className="og-draw-banner-btns">
                    <button
                      className="og-draw-accept"
                      id="ogDrawAcceptBtn"
                      onClick={handleAcceptDraw}
                    >
                      Accept
                    </button>
                    <button
                      className="og-draw-decline"
                      id="ogDrawDeclineBtn"
                      onClick={handleDeclineDraw}
                    >
                      Decline
                    </button>
                  </div>
                </div>
              )}

              <div className="og-side-card">
                <div className="og-side-card-label">Actions</div>
                <div className="og-actions">
                  <button
                    className="og-btn og-btn-resign"
                    id="ogResignBtn"
                    onClick={handleResign}
                    disabled={online.gameOver}
                  >
                    ◆ Resign
                  </button>
                  <button
                    className="og-btn og-btn-draw"
                    id="ogDrawBtn"
                    onClick={handleDrawOffer}
                    disabled={!online.canOfferDraw || online.gameOver}
                  >
                    ◆ Offer Draw
                  </button>
                  {online.showAbort && (
                    <button
                      className="og-btn og-btn-abort"
                      id="ogAbortBtn"
                      onClick={handleAbort}
                      disabled={online.gameOver}
                    >
                      ◆ Abort Game
                    </button>
                  )}
                  <button
                    className="og-btn og-btn-chat"
                    id="ogChatBtn"
                    onClick={handleChat}
                    disabled={online.gameOver}
                  >
                    ◆ {showChat ? 'Hide Chat' : 'Live Chat'}
                  </button>
                  <button
                    className="og-btn og-btn-report"
                    id="ogReportBtn"
                    onClick={handleOpenReport}
                    disabled={online.gameOver}
                  >
                    ⚑ Report Player
                  </button>
                </div>
              </div>

              <div className="og-side-card" style={{ flex: 1 }}>
                <div className="og-moves-label">Move History</div>
                <div className="og-move-list" id="onlineMoveHistory">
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
                      <div key={i} className="og-move-item">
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

        {/* Pawn Promotion Modal */}
        {online.promotionPending && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(5,5,16,0.9)",
              backdropFilter: "blur(10px)",
              display: "grid",
              placeItems: "center",
              zIndex: 200,
            }}
          >
            <div
              style={{
                background:
                  "linear-gradient(180deg, rgba(0,229,255,.08), rgba(139,92,246,.04)), #08081a",
                border: "2px solid #00e5ff",
                borderRadius: "8px",
                padding: "32px 28px",
                textAlign: "center",
                boxShadow: "0 0 70px rgba(0,229,255,.4)",
                maxWidth: "420px",
                width: "90%",
              }}
            >
              <div
                style={{
                  fontFamily: "Chakra Petch, sans-serif",
                  fontSize: "11px",
                  letterSpacing: ".24em",
                  color: "#00e5ff",
                  textTransform: "uppercase",
                  marginBottom: "16px",
                  fontWeight: 700,
                }}
              >
                [ Promote Pawn ]
              </div>
              <h2
                style={{
                  fontFamily: "Orbitron, sans-serif",
                  fontSize: "20px",
                  color: "#fff",
                  marginBottom: "24px",
                  textTransform: "uppercase",
                }}
              >
                Choose Piece
              </h2>
              <div
                style={{
                  display: "flex",
                  gap: "10px",
                  justifyContent: "center",
                }}
              >
                {[
                  { piece: "q", label: "Queen", symbol: "♛" },
                  { piece: "r", label: "Rook", symbol: "♜" },
                  { piece: "b", label: "Bishop", symbol: "♝" },
                  { piece: "n", label: "Knight", symbol: "♞" },
                ].map(({ piece, label, symbol }) => (
                  <button
                    key={piece}
                    type="button"
                    onClick={() => online.completePromotion(piece)}
                    style={{
                      background: "rgba(0,229,255,.06)",
                      border: "1px solid rgba(0,229,255,.4)",
                      borderRadius: "6px",
                      padding: "16px 10px",
                      cursor: "pointer",
                      color: "#fff",
                      fontSize: "42px",
                      minWidth: "72px",
                      transition: "all .2s ease",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = "rgba(0,229,255,.2)";
                      e.currentTarget.style.transform = "scale(1.08)";
                      e.currentTarget.style.boxShadow =
                        "0 0 24px rgba(0,229,255,.7)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = "rgba(0,229,255,.06)";
                      e.currentTarget.style.transform = "scale(1)";
                      e.currentTarget.style.boxShadow = "none";
                    }}
                  >
                    {symbol}
                    <div
                      style={{
                        fontSize: "10px",
                        marginTop: "4px",
                        color: "#7d8ba8",
                        letterSpacing: ".1em",
                        textTransform: "uppercase",
                        fontFamily: "Chakra Petch, sans-serif",
                      }}
                    >
                      {label}
                    </div>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={online.cancelPromotion}
                style={{
                  marginTop: "20px",
                  background: "transparent",
                  border: "1px solid rgba(0,229,255,.25)",
                  borderRadius: "4px",
                  color: "#7d8ba8",
                  padding: "8px 20px",
                  cursor: "pointer",
                  fontSize: "11px",
                  letterSpacing: ".14em",
                  textTransform: "uppercase",
                  fontFamily: "Chakra Petch, sans-serif",
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Resign confirm popup */}
        {showResignOverlay && (
          <div className="og-confirm-overlay" id="ogResignOverlay">
            <div className="og-confirm-card">
              <h3>Resign Game?</h3>
              <p>Are you sure you want to resign? This will count as a loss.</p>
              <div className="og-confirm-btns">
                <button
                  className="og-confirm-yes"
                  id="ogResignConfirmBtn"
                  onClick={confirmResign}
                >
                  Yes, Resign
                </button>
                <button
                  className="og-confirm-no"
                  id="ogResignCancelBtn"
                  onClick={() => setShowResignOverlay(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Game Over overlay */}
                {showGameOver && online.gameOverInfo && (() => {
          // ✅ Detect tournament game from sessionStorage
          const tournamentId = sessionStorage.getItem("tournamentId");
          const isTournament = !!tournamentId;

          return (
            <div className="og-gameover-overlay" id="onlineGameOverModal">
              <div className="og-gameover-card">
                <div className="og-gameover-kicker">
                  {isTournament ? "Tournament Match Over" : "Game Over"}
                </div>
                <h2 id="onlineGameOverTitle">{online.gameOverInfo.title}</h2>
                <p id="onlineGameOverMessage">{online.gameOverInfo.message}</p>
                <div className="og-gameover-btns">
                  {isTournament ? (
                    <Link
                      to={`/tournaments/${tournamentId}`}
                      className="og-gameover-btn primary"
                      onClick={() => {
                        // Clean up tournament sessionStorage on exit
                        sessionStorage.removeItem("tournamentId");
                        sessionStorage.removeItem("tournamentMatchId");
                        sessionStorage.removeItem("tournamentRound");
                      }}
                    >
                      ← Back to Tournament
                    </Link>
                  ) : (
                    <>
                      <Link to="/play" className="og-gameover-btn primary">
                        ← Back to Play
                      </Link>
                      <Link to="/online" className="og-gameover-btn secondary">
                        New Match
                      </Link>
                    </>
                  )}

                  {online.savedGameId && (
                    <>
                      <Link
                        to={`/game/${online.savedGameId}`}
                        className="og-gameover-btn secondary"
                      >
                        ▶ Replay
                      </Link>
                      <Link
                        to={`/game/${online.savedGameId}/review`}
                        className="og-gameover-btn secondary"
                      >
                        ★ Review Game
                      </Link>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Live Chat Panel */}
        {showChat && !online.gameOver && (
          <div className="og-chat-panel">
            <div className="og-chat-head">
              <span>Live Chat</span>
              <button className="og-chat-close" onClick={() => setShowChat(false)}>✕</button>
            </div>

            <div className="og-chat-messages">
              {online.chatMessages.length === 0 ? (
                <div className="og-chat-empty">No messages yet</div>
              ) : (
                online.chatMessages.map((msg) => {
                  const isMine = msg.sender === user?.username;
                  return (
                    <div
                      key={msg.id}
                      className={`og-chat-msg ${isMine ? "mine" : "theirs"}`}
                    >
                      <span className="og-chat-sender">
                        {isMine ? "You" : msg.sender}
                      </span>
                      <div className="og-chat-bubble">{msg.message}</div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>

            <div className="og-chat-input-row">
              <input
                type="text"
                className="og-chat-input"
                placeholder="Type a message..."
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={handleChatKeyDown}
                maxLength={300}
              />
              <button
                className="og-chat-send"
                onClick={handleSendChat}
                disabled={!chatInput.trim()}
              >
                Send
              </button>
            </div>
          </div>
        )}

        {/* ✅ Report Player Modal */}
        {showReportModal && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(5,5,16,0.9)",
              backdropFilter: "blur(10px)",
              display: "grid",
              placeItems: "center",
              zIndex: 200,
            }}
          >
            <div
              style={{
                background:
                  "linear-gradient(180deg, rgba(255,45,149,.08), rgba(139,92,246,.04)), #08081a",
                border: "2px solid #ff2d95",
                borderRadius: "8px",
                padding: "32px 28px",
                textAlign: "center",
                boxShadow: "0 0 70px rgba(255,45,149,.4)",
                maxWidth: "440px",
                width: "90%",
              }}
            >
              <div
                style={{
                  fontFamily: "Chakra Petch, sans-serif",
                  fontSize: "11px",
                  letterSpacing: ".24em",
                  color: "#ff6bb0",
                  textTransform: "uppercase",
                  marginBottom: "16px",
                  fontWeight: 700,
                }}
              >
                [ Report Player ]
              </div>

              <h2
                style={{
                  fontFamily: "Orbitron, sans-serif",
                  fontSize: "20px",
                  color: "#fff",
                  marginBottom: "12px",
                  textTransform: "uppercase",
                }}
              >
                Report {online.opponent?.username || "Opponent"}
              </h2>

              <p
                style={{
                  fontFamily: "Chakra Petch, sans-serif",
                  fontSize: "12px",
                  color: "#b8c6dd",
                  marginBottom: "20px",
                  lineHeight: 1.6,
                }}
              >
                Help us keep ChessTrion fair. Your report is anonymous.
              </p>

              <div style={{ textAlign: "left", marginBottom: "16px" }}>
                <label
                  style={{
                    fontFamily: "Chakra Petch, sans-serif",
                    fontSize: "10.5px",
                    color: "#00e5ff",
                    textTransform: "uppercase",
                    letterSpacing: ".14em",
                    fontWeight: 700,
                    display: "block",
                    marginBottom: "8px",
                  }}
                >
                  Reason
                </label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    background: "rgba(0,229,255,.04)",
                    border: "1px solid rgba(0,229,255,.3)",
                    borderRadius: "4px",
                    color: "#6293c4",
                    fontSize: "13px",
                    outline: "none",
                    fontFamily: "Inter, sans-serif",
                  }}
                >
                  <option value="cheating">Cheating (engine use)</option>
                  <option value="abuse">Abusive behavior</option>
                  <option value="stalling">Stalling / time abuse</option>
                  <option value="disconnect_abuse">Disconnect abuse</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div style={{ textAlign: "left", marginBottom: "16px" }}>
                <label
                  style={{
                    fontFamily: "Chakra Petch, sans-serif",
                    fontSize: "10.5px",
                    color: "#00e5ff",
                    textTransform: "uppercase",
                    letterSpacing: ".14em",
                    fontWeight: 700,
                    display: "block",
                    marginBottom: "8px",
                  }}
                >
                  Description (optional)
                </label>
                <textarea
                  value={reportDescription}
                  onChange={(e) => setReportDescription(e.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder="What happened?"
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    background: "rgba(0,229,255,.04)",
                    border: "1px solid rgba(0,229,255,.3)",
                    borderRadius: "4px",
                    color: "#fff",
                    fontSize: "13px",
                    outline: "none",
                    fontFamily: "Inter, sans-serif",
                    resize: "none",
                  }}
                />
              </div>

              {reportMessage && (
                <p
                  style={{
                    color: reportMessage.startsWith("✅") ? "#b6ff3c" : "#ff6bb0",
                    fontSize: "12px",
                    marginBottom: "14px",
                    fontFamily: "Chakra Petch, sans-serif",
                  }}
                >
                  {reportMessage}
                </p>
              )}

              <div style={{ display: "flex", gap: "10px" }}>
                <button
                  type="button"
                  onClick={handleCloseReport}
                  disabled={reportSubmitting}
                  style={{
                    flex: 1,
                    minHeight: "44px",
                    background: "transparent",
                    border: "1px solid rgba(0,229,255,.3)",
                    borderRadius: "4px",
                    color: "#7d8ba8",
                    cursor: "pointer",
                    fontSize: "12px",
                    letterSpacing: ".14em",
                    textTransform: "uppercase",
                    fontFamily: "Chakra Petch, sans-serif",
                    fontWeight: 700,
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSubmitReport}
                  disabled={reportSubmitting}
                  style={{
                    flex: 1,
                    minHeight: "44px",
                    background: "linear-gradient(90deg, #ff2d95, #ff6bb0)",
                    border: "none",
                    borderRadius: "4px",
                    color: "#fff",
                    cursor: "pointer",
                    fontSize: "12px",
                    letterSpacing: ".14em",
                    textTransform: "uppercase",
                    fontFamily: "Chakra Petch, sans-serif",
                    fontWeight: 800,
                  }}
                >
                  {reportSubmitting ? "Submitting..." : "Submit Report"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Hidden spans for JS compatibility */}
        <span id="playerColorLabel" style={{ display: "none" }}></span>
        <span id="onlineTurnLabel" style={{ display: "none" }}></span>
        <span id="onlineStatusLabel" style={{ display: "none" }}></span>
        <span id="opponentName" style={{ display: "none" }}></span>
        <span id="onlineGameInfo" style={{ display: "none" }}></span>
      </div>
    </>
  );
};

export default OnlinePlay;