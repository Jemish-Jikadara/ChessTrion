import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import useMessages from "../hooks/useMessages";
import api from "../api/axios";

export default function Messages() {
  const { user } = useAuth();
  const location = useLocation();
  const {
    conversations,
    messages,
    activeChat,
    loading,
    loadMessages,
    sendMessage,
  } = useMessages({ user });

  const [input, setInput] = useState("");
const messagesContainerRef = useRef(null); 
 const [friends, setFriends] = useState([]);
  const [friendsLoading, setFriendsLoading] = useState(true);

  // Load friends list
  useEffect(() => {
    api
      .get("/friends")
      .then((res) => setFriends(res.data.user?.friends || []))
      .catch((err) => console.error("Failed to load friends:", err))
      .finally(() => setFriendsLoading(false));
  }, []);

  // Auto-open chat if URL has ?userId=xxx
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const userId = params.get("userId");
    if (userId) {
      loadMessages(userId);
    }
  }, [location.search, loadMessages]);

  useEffect(() => {
  const container = messagesContainerRef.current;
  if (container) {
    container.scrollTop = container.scrollHeight;
  }
}, [messages]);

  const handleSend = (e) => {
    e.preventDefault();
    if (!input.trim() || !activeChat) return;
    sendMessage(activeChat._id, input);
    setInput("");
  };

  return (
    <div style={{ minHeight: "100vh", background: "#050510", color: "#e8f4ff", fontFamily: "Inter, sans-serif" }}>
      <div style={{ maxWidth: "1200px", margin: "0 auto", padding: "24px" }}>
        <Link to="/" style={{ color: "#00e5ff", textDecoration: "none", fontSize: "13px" }}>
          ← Back to Home
        </Link>
        <h1 style={{ fontFamily: "Orbitron, sans-serif", marginTop: "16px", textTransform: "uppercase" }}>
          Messages
        </h1>

        <div style={{ display: "grid", gridTemplateColumns: "300px 1fr", gap: "16px", marginTop: "20px", height: "calc(100vh - 200px)" }}>
          {/* Sidebar */}
          <div style={{ background: "#08081a", border: "1px solid rgba(0,229,255,.25)", borderRadius: "8px", padding: "16px", overflowY: "auto" }}>
            {/* Conversations */}
            <div style={{ fontFamily: "Chakra Petch, sans-serif", fontSize: "11px", color: "#00e5ff", textTransform: "uppercase", letterSpacing: ".14em", marginBottom: "12px" }}>
              💬 Conversations
            </div>
            {conversations.length === 0 ? (
              <p style={{ color: "#7d8ba8", fontSize: "13px", marginBottom: "16px" }}>No conversations yet.</p>
            ) : (
              conversations.map((c) => (
                <button
                  key={c.user._id}
                  onClick={() => loadMessages(c.user._id)}
                  style={{
                    width: "100%",
                    padding: "10px",
                    background: activeChat?._id === c.user._id ? "rgba(0,229,255,.12)" : "transparent",
                    border: `1px solid ${activeChat?._id === c.user._id ? "#00e5ff" : "rgba(0,229,255,.15)"}`,
                    borderRadius: "6px",
                    marginBottom: "8px",
                    cursor: "pointer",
                    color: "#e8f4ff",
                    textAlign: "left",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: "13px" }}>{c.user.username}</div>
                    <div style={{ fontSize: "11px", color: "#7d8ba8", marginTop: "2px" }}>{c.lastMessage.slice(0, 30)}...</div>
                  </div>
                  {c.unreadCount > 0 && (
                    <span style={{ background: "#ff2d95", color: "#fff", borderRadius: "10px", padding: "2px 8px", fontSize: "10px", fontWeight: 800 }}>
                      {c.unreadCount}
                    </span>
                  )}
                </button>
              ))
            )}

            {/* Divider */}
            <div style={{ borderTop: "1px solid rgba(0,229,255,.15)", margin: "16px 0" }} />

            {/* Friends list */}
            <div style={{ fontFamily: "Chakra Petch, sans-serif", fontSize: "11px", color: "#00e5ff", textTransform: "uppercase", letterSpacing: ".14em", marginBottom: "12px" }}>
              👥 Friends
            </div>
            {friendsLoading ? (
              <p style={{ color: "#7d8ba8", fontSize: "13px" }}>Loading...</p>
            ) : friends.length === 0 ? (
              <p style={{ color: "#7d8ba8", fontSize: "13px" }}>
                No friends yet. <Link to="/friends" style={{ color: "#00e5ff" }}>Add some!</Link>
              </p>
            ) : (
              friends.map((f) => (
                <button
                  key={f._id}
                  onClick={() => loadMessages(f._id)}
                  style={{
                    width: "100%",
                    padding: "10px",
                    background: activeChat?._id === f._id ? "rgba(0,229,255,.12)" : "transparent",
                    border: `1px solid ${activeChat?._id === f._id ? "#00e5ff" : "rgba(0,229,255,.15)"}`,
                    borderRadius: "6px",
                    marginBottom: "8px",
                    cursor: "pointer",
                    color: "#e8f4ff",
                    textAlign: "left",
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                  }}
                >
                  <div style={{
                    width: "32px",
                    height: "32px",
                    borderRadius: "6px",
                    background: "linear-gradient(135deg, #00e5ff, #8b5cf6)",
                    color: "#050510",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 800,
                    fontSize: "13px",
                    flexShrink: 0,
                  }}>
                    {f.username?.charAt(0)?.toUpperCase()}
                  </div>
                  <div style={{ fontWeight: 700, fontSize: "13px" }}>{f.username}</div>
                </button>
              ))
            )}
          </div>

          {/* Chat window */}
          <div style={{ background: "#08081a", border: "1px solid rgba(0,229,255,.25)", borderRadius: "8px", display: "flex", flexDirection: "column", overflow: "hidden" }}>
            {!activeChat ? (
              <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "#7d8ba8", flexDirection: "column", gap: "12px" }}>
                <div style={{ fontSize: "48px" }}>💬</div>
                <p>Select a friend from the sidebar to start chatting</p>
              </div>
            ) : (
              <>
                {/* Header */}
                <div style={{ padding: "14px 18px", borderBottom: "1px solid rgba(0,229,255,.2)", fontFamily: "Orbitron, sans-serif", fontWeight: 700 }}>
                  💬 {activeChat.username}
                </div>

                {/* Messages */}
               <div
  ref={messagesContainerRef}
  style={{
    flex: 1,
    padding: "16px",
    overflowY: "auto",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
  }}
>
                  {loading ? (
                    <p style={{ color: "#7d8ba8" }}>Loading...</p>
                  ) : messages.length === 0 ? (
                    <p style={{ color: "#7d8ba8" }}>No messages yet. Say hi! 👋</p>
                  ) : (
                    messages.map((m) => {
                      const isMine = String(m.sender) === String(user?.id || user?._id);
                      return (
                        <div
                          key={m._id}
                          style={{
                            alignSelf: isMine ? "flex-end" : "flex-start",
                            maxWidth: "70%",
                            padding: "8px 12px",
                            borderRadius: "8px",
                            background: isMine ? "linear-gradient(90deg, #00e5ff, #a8f8ff)" : "rgba(255,255,255,.08)",
                            color: isMine ? "#050510" : "#e8f4ff",
                            fontSize: "13px",
                            fontWeight: isMine ? 600 : 400,
                          }}
                        >
                          {m.message}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Input */}
                <form onSubmit={handleSend} style={{ display: "flex", gap: "8px", padding: "12px", borderTop: "1px solid rgba(0,229,255,.2)" }}>
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Type a message..."
                    style={{
                      flex: 1,
                      padding: "10px 12px",
                      background: "rgba(0,229,255,.04)",
                      border: "1px solid rgba(0,229,255,.25)",
                      borderRadius: "4px",
                      color: "#fff",
                      fontSize: "13px",
                      outline: "none",
                    }}
                  />
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    style={{
                      padding: "10px 18px",
                      background: "linear-gradient(90deg, #00e5ff, #a8f8ff)",
                      border: "none",
                      borderRadius: "4px",
                      color: "#050510",
                      fontWeight: 800,
                      fontSize: "12px",
                      letterSpacing: ".1em",
                      textTransform: "uppercase",
                      cursor: "pointer",
                    }}
                  >
                    Send
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}