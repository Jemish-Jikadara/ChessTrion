import { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { getSocket } from "../lib/socket";

const NotificationPopup = () => {
  const [currentNotifPopup, setCurrentNotifPopup] = useState(null);
  const timerRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const socket = getSocket();

    const onReceived = (notif) => {
      setCurrentNotifPopup(notif);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setCurrentNotifPopup(null);
      }, 4500);
    };

    socket.on("notificationReceived", onReceived);

    return () => {
      socket.off("notificationReceived", onReceived);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  if (!currentNotifPopup) return null;

  const isMessage = currentNotifPopup.type === "message";

  const handleClick = () => {
    if (isMessage) {
      navigate(`/messages?userId=${currentNotifPopup.fromUserId}`);
      setCurrentNotifPopup(null);
    }
  };

  return (
    <>
      <style>{`
        @keyframes notif-gooey-drop {
          0%   { transform: translate3d(0, -220px, 0) scale(0.35, 1.5); opacity: 0; }
          20%  { opacity: 1; }
          55%  { transform: translate3d(0, 14px, 0) scale(1.06, 0.88); }
          72%  { transform: translate3d(0, -6px, 0) scale(0.97, 1.04); }
          86%  { transform: translate3d(0, 4px, 0) scale(1.02, 0.98); }
          100% { transform: translate3d(0, 0, 0) scale(1, 1); }
        }
        @keyframes notif-droplet-lead {
          0%   { transform: translate(-50%, -180px) scale(0.35); opacity: 0; }
          25%  { opacity: 1; transform: translate(-50%, -60px) scale(1.2); }
          50%  { transform: translate(-50%, -6px) scale(1.05); }
          78%  { transform: translate(-50%, -2px) scale(0.75); opacity: 0.7; }
          100% { transform: translate(-50%, -2px) scale(0.15); opacity: 0; }
        }
        @keyframes notif-content-fade {
          from { opacity: 0; transform: translateY(-12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      <svg style={{ position: "fixed", width: 0, height: 0, pointerEvents: "none" }} aria-hidden="true">
        <defs>
          <filter id="notif-gooey" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="10" result="blur" />
            <feColorMatrix in="blur" mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" result="goo" />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
      </svg>

      <div
        key={currentNotifPopup.id}
        onClick={handleClick}
        style={{
          position: "fixed",
          top: "20px",
          right: "20px",
          width: "min(90vw, 340px)",
          zIndex: 901,
          pointerEvents: "auto",
          cursor: isMessage ? "pointer" : "default",
        }}
      >
        <div style={{
          position: "absolute",
          inset: 0,
          filter: "url(#notif-gooey)",
          pointerEvents: "none",
        }}>
          <div style={{
            position: "absolute",
            top: "-6px",
            left: "50%",
            width: "40px",
            height: "40px",
            background: isMessage
              ? "linear-gradient(135deg, #00e5ff, #8b5cf6)"
              : "linear-gradient(135deg, #c9a227, #9e7a0f)",
            borderRadius: "50%",
            transform: "translate(-50%, 0)",
            animation: "notif-droplet-lead 0.85s cubic-bezier(0.34, 1.56, 0.64, 1) forwards",
            boxShadow: isMessage
              ? "0 0 20px rgba(0,229,255,0.55)"
              : "0 0 20px rgba(201,162,39,0.55)",
          }} />
          <div style={{
            position: "absolute",
            inset: 0,
            background: isMessage
              ? "linear-gradient(180deg, #00e5ff, #8b5cf6)"
              : "linear-gradient(180deg, #c9a227, #9e7a0f)",
            borderRadius: "14px",
            animation: "notif-gooey-drop 0.9s cubic-bezier(0.34, 1.56, 0.64, 1) forwards",
            boxShadow: isMessage
              ? "0 10px 30px rgba(0,229,255,0.35), 0 0 44px rgba(139,92,246,0.25)"
              : "0 10px 30px rgba(201,162,39,0.35), 0 0 44px rgba(158,122,15,0.25)",
          }} />
        </div>
        <div style={{
          position: "relative",
          padding: "14px 16px",
          borderRadius: "14px",
          background: "linear-gradient(180deg, rgba(8,8,26,0.94), rgba(8,8,26,0.98))",
          border: isMessage
            ? "1px solid rgba(0,229,255,0.42)"
            : "1px solid rgba(201,162,39,0.42)",
          backdropFilter: "blur(8px)",
          WebkitBackdropFilter: "blur(8px)",
          opacity: 0,
          animation: "notif-content-fade 0.4s ease 0.4s forwards",
        }}>
          <div style={{
            fontFamily: "'Chakra Petch', sans-serif",
            fontSize: "10px",
            letterSpacing: "0.22em",
            color: isMessage ? "#00e5ff" : "#d4af37",
            textTransform: "uppercase",
            fontWeight: 700,
            marginBottom: "4px",
          }}>
            {isMessage ? "💬" : "🔔"} {currentNotifPopup.title || "Notification"}
          </div>
          <div style={{
            fontFamily: "'Inter', sans-serif",
            fontSize: "13px",
            color: "#e8f4ff",
            lineHeight: 1.5,
          }}>
            {currentNotifPopup.text}
          </div>
        </div>
      </div>
    </>
  );
};

export default NotificationPopup;