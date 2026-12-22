import { useEffect, useState, useRef, Fragment } from "react";
import { useAuth } from "../context/AuthContext";
import api from "../api/axios";

const SUGGESTED_PROMPTS = [
  "Review my last 5 games",
  "What's my biggest weakness?",
  "How do I improve my blitz rating?",
  "Analyze my last game",
];

// ── Lightweight inline markdown renderer (bold / inline code / italic) ──
function renderInline(text) {
  if (!text) return null;
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={idx} className="ct-inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

// ── Block-level markdown renderer (paragraphs, ordered/unordered lists) ──
function renderMarkdown(content) {
  if (!content) return null;
  const text = content.replace(/\r\n/g, "\n").trim();
  const blocks = text.split(/\n{2,}/);

  return blocks.map((block, bIdx) => {
    const lines = block.split("\n").filter((l) => l.trim() !== "");
    if (lines.length === 0) return null;

    const isOrdered = lines.every((l) => /^\s*\d+\.\s+/.test(l));
    if (isOrdered) {
      return (
        <ol key={bIdx} className="ct-md-list">
          {lines.map((line, i) => (
            <li key={i}>{renderInline(line.replace(/^\s*\d+\.\s+/, ""))}</li>
          ))}
        </ol>
      );
    }

    const isUnordered = lines.every((l) => /^\s*[-*]\s+/.test(l));
    if (isUnordered) {
      return (
        <ul key={bIdx} className="ct-md-list">
          {lines.map((line, i) => (
            <li key={i}>{renderInline(line.replace(/^\s*[-*]\s+/, ""))}</li>
          ))}
        </ul>
      );
    }

    const isHeading = lines.every((l) => /^#{1,4}\s+/.test(l));
    if (isHeading) {
      return (
        <div key={bIdx} className="ct-md-heading">
          {lines.map((line, i) => (
            <Fragment key={i}>
              {renderInline(line.replace(/^#{1,4}\s+/, ""))}
              {i < lines.length - 1 && <br />}
            </Fragment>
          ))}
        </div>
      );
    }

    return (
      <p key={bIdx} className="ct-md-p">
        {lines.map((line, i) => (
          <Fragment key={i}>
            {renderInline(line)}
            {i < lines.length - 1 && <br />}
          </Fragment>
        ))}
      </p>
    );
  });
}

const AiCoach = () => {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState("");
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    api
      .get("/api/ai-coach/history")
      .then((res) => {
        if (mounted) setMessages(res.data.messages || []);
      })
      .catch((err) => {
        console.error("Failed to load history:", err);
      })
      .finally(() => mounted && setInitialLoading(false));
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, loading]);

  const sendMessage = async (text) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setError("");
    const userMsg = {
      role: "user",
      content: trimmed,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const res = await api.post(
        "/api/ai-coach/chat",
        { message: trimmed },
        { timeout: 45000 }
      );
      if (res.data.success) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: res.data.reply,
            timestamp: res.data.timestamp || new Date().toISOString(),
          },
        ]);
      } else {
        setError(res.data.message || "Could not get response.");
        setMessages((prev) => prev.filter((m) => m !== userMsg));
      }
    } catch (err) {
      setError(err?.response?.data?.message || "CT is unavailable. Try again.");
      setMessages((prev) => prev.filter((m) => m !== userMsg));
    } finally {
      setLoading(false);
      if (inputRef.current) inputRef.current.focus();
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handlePrompt = (prompt) => {
    if (loading) return;
    sendMessage(prompt);
  };

  const handleClear = async () => {
    if (loading || messages.length === 0) return;
    if (!window.confirm("Clear chat history? This cannot be undone.")) return;
    try {
      await api.delete("/api/ai-coach/history");
      setMessages([]);
      setError("");
    } catch (err) {
      console.error("Clear failed:", err);
    }
  };

  const formatTime = (ts) => {
    try {
      return new Date(ts).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "";
    }
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=Orbitron:wght@500;600;700;800;900&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&display=swap');

        /* Fixed full-viewport layer under navbar — prevents outer page scroll/footer showing */
        .ct-page {
          position:fixed;
          top:67px;
          left:0;
          right:0;
          bottom:0;
          z-index:40;
          background:#050510;
          color:#e8f4ff;
          font-family:'Inter', system-ui, sans-serif;
          overflow:hidden;
          display:flex;
          flex-direction:column;
          box-sizing:border-box;
        }
        .ct-page *, .ct-page *::before, .ct-page *::after {
          box-sizing:border-box;
        }
        .ct-page::before {
          content:'';
          position:absolute;
          inset:0;
          background-image:
            linear-gradient(rgba(0,229,255,0.045) 1px, transparent 1px),
            linear-gradient(90deg, rgba(0,229,255,0.045) 1px, transparent 1px);
          background-size:52px 52px;
          mask-image:radial-gradient(ellipse 80% 60% at 50% 40%, #000 20%, transparent 80%);
          -webkit-mask-image:radial-gradient(ellipse 80% 60% at 50% 40%, #000 20%, transparent 80%);
          pointer-events:none;
          z-index:0;
        }
        .ct-page::after {
          content:'';
          position:absolute;
          inset:0;
          background:
            radial-gradient(700px 400px at 12% 8%, rgba(0,229,255,0.14), transparent 60%),
            radial-gradient(600px 400px at 92% 20%, rgba(255,45,149,0.10), transparent 60%),
            radial-gradient(800px 500px at 50% 110%, rgba(139,92,246,0.12), transparent 60%);
          pointer-events:none;
          z-index:0;
        }
        .ct-page > * { position:relative; z-index:1; }

        .ct-main {
          flex:1;
          min-height:0;
          max-width:900px;
          width:100%;
          margin:0 auto;
          padding:16px;
          display:flex;
          flex-direction:column;
          overflow:hidden;
        }

        /* Header */
        .ct-header {
          display:flex;
          align-items:center;
          justify-content:space-between;
          gap:16px;
          padding:16px 20px;
          background:
            linear-gradient(180deg, rgba(255,45,149,.08), rgba(139,92,246,.04)),
            #08081a;
          border:1px solid rgba(255,45,149,.35);
          border-radius:10px;
          box-shadow:
            0 0 28px rgba(255,45,149,.2),
            inset 0 0 20px rgba(255,45,149,.05);
          margin-bottom:16px;
          flex-shrink:0;
        }
        .ct-header-left { display:flex; align-items:center; gap:14px; }
        .ct-avatar {
          width:48px;
          height:48px;
          border-radius:10px;
          display:flex;
          align-items:center;
          justify-content:center;
          background:linear-gradient(135deg, #ff2d95, #8b5cf6);
          color:#fff;
          font-size:24px;
          font-weight:900;
          box-shadow:
            0 0 18px rgba(255,45,149,.6),
            inset 0 0 10px rgba(255,255,255,.4);
        }
        .ct-title {
          font-family:'Orbitron', sans-serif;
          font-size:22px;
          font-weight:800;
          color:#fff;
          margin:0;
          text-transform:uppercase;
          letter-spacing:0.06em;
          text-shadow:0 0 18px rgba(255,45,149,.5);
          line-height:1;
        }
        .ct-subtitle {
          font-family:'Chakra Petch', sans-serif;
          font-size:11px;
          color:#7d8ba8;
          margin:4px 0 0;
          letter-spacing:0.14em;
          text-transform:uppercase;
        }
        .ct-clear-btn {
          padding:9px 16px;
          background:rgba(255,45,149,.08);
          border:1px solid rgba(255,45,149,.4);
          border-radius:6px;
          color:#ff6bb0;
          font-family:'Chakra Petch', sans-serif;
          font-size:11px;
          font-weight:700;
          letter-spacing:0.14em;
          text-transform:uppercase;
          cursor:pointer;
          transition:all .2s ease;
        }
        .ct-clear-btn:hover:not(:disabled) {
          background:rgba(255,45,149,.16);
          border-color:#ff6bb0;
          color:#ff9ecb;
          box-shadow:0 0 14px rgba(255,45,149,.5);
        }
        .ct-clear-btn:disabled { opacity:0.4; cursor:not-allowed; }

        /* Messages area — the only scrollable region */
        .ct-messages {
          flex:1;
          min-height:0;
          overflow-y:auto;
          padding:16px;
          background:rgba(5,5,16,0.6);
          border:1px solid rgba(0,229,255,.2);
          border-radius:10px;
          display:flex;
          flex-direction:column;
          gap:14px;
          margin-bottom:14px;
          scrollbar-width:thin;
          scrollbar-color:rgba(255,45,149,.4) transparent;
        }
        .ct-messages::-webkit-scrollbar { width:6px; }
        .ct-messages::-webkit-scrollbar-thumb {
          background:rgba(255,45,149,.4);
          border-radius:3px;
        }

        /* Empty state */
        .ct-empty {
          flex:1;
          display:flex;
          flex-direction:column;
          align-items:center;
          justify-content:center;
          text-align:center;
          padding:20px;
        }
        .ct-empty-icon {
          font-size:64px;
          margin-bottom:16px;
          color:#ff6bb0;
          filter:drop-shadow(0 0 20px rgba(255,45,149,.5));
        }
        .ct-empty h2 {
          font-family:'Orbitron', sans-serif;
          font-size:22px;
          font-weight:800;
          color:#fff;
          margin:0 0 12px;
          text-transform:uppercase;
        }
        .ct-empty p {
          font-size:13.5px;
          color:#b8c6dd;
          line-height:1.7;
          max-width:520px;
          margin:0 0 24px;
        }
        .ct-empty p strong { color:#00e5ff; font-weight:700; }

        .ct-suggestions {
          display:flex;
          flex-direction:column;
          align-items:center;
          gap:8px;
          width:100%;
          max-width:520px;
        }
        .ct-suggestions-label {
          font-family:'Chakra Petch', sans-serif;
          font-size:11px;
          color:#7d8ba8;
          letter-spacing:0.16em;
          text-transform:uppercase;
          margin:0 0 6px;
        }
        .ct-suggestion {
          width:100%;
          padding:10px 16px;
          background:rgba(0,229,255,.05);
          border:1px solid rgba(0,229,255,.25);
          border-radius:6px;
          color:#a8f8ff;
          font-family:'Chakra Petch', sans-serif;
          font-size:12px;
          font-weight:600;
          letter-spacing:0.06em;
          cursor:pointer;
          text-align:left;
          transition:all .2s ease;
        }
        .ct-suggestion:hover {
          background:rgba(0,229,255,.14);
          border-color:#00e5ff;
          box-shadow:0 0 14px rgba(0,229,255,.4);
          transform:translateX(3px);
        }
        .ct-suggestion::before {
          content:'→ ';
          color:#00e5ff;
          margin-right:6px;
        }

        /* Message bubbles */
        .ct-msg { display:flex; gap:10px; align-items:flex-start; }
        .ct-msg.user { flex-direction:row-reverse; }
        .ct-msg-avatar {
          width:32px;
          height:32px;
          border-radius:8px;
          display:flex;
          align-items:center;
          justify-content:center;
          background:linear-gradient(135deg, #ff2d95, #8b5cf6);
          color:#fff;
          font-size:16px;
          font-weight:900;
          flex-shrink:0;
          box-shadow:0 0 12px rgba(255,45,149,.4);
        }
        .ct-msg-body {
          display:flex;
          flex-direction:column;
          gap:3px;
          max-width:78%;
        }
        .ct-msg.user .ct-msg-body { align-items:flex-end; }
        .ct-msg-bubble {
          padding:12px 16px;
          border-radius:12px;
          font-size:13.5px;
          line-height:1.6;
          word-wrap:break-word;
          white-space:normal;
          overflow-wrap:anywhere;
        }
        .ct-msg.assistant .ct-msg-bubble {
          background:
            linear-gradient(180deg, rgba(255,45,149,.06), rgba(139,92,246,.03)),
            #08081a;
          color:#e8f4ff;
          border:1px solid rgba(255,45,149,.28);
          box-shadow:inset 0 0 12px rgba(255,45,149,.05);
          border-top-left-radius:4px;
        }
        .ct-msg.user .ct-msg-bubble {
          background:linear-gradient(90deg, #00e5ff, #a8f8ff);
          color:#050510;
          font-weight:600;
          border:none;
          border-top-right-radius:4px;
          box-shadow:0 0 16px rgba(0,229,255,.3);
          white-space:pre-wrap;
        }
        .ct-msg-time {
          font-family:'Chakra Petch', sans-serif;
          font-size:10px;
          color:#5a6684;
          letter-spacing:0.08em;
          padding:0 4px;
        }

        /* Markdown inside assistant bubbles */
        .ct-md-p {
          margin:0 0 10px;
          line-height:1.65;
        }
        .ct-md-p:last-child { margin-bottom:0; }
        .ct-md-list {
          margin:0 0 10px;
          padding-left:22px;
        }
        .ct-md-list:last-child { margin-bottom:0; }
        .ct-md-list li {
          margin-bottom:6px;
          line-height:1.6;
        }
        .ct-md-list li:last-child { margin-bottom:0; }
        .ct-md-list li::marker {
          color:#ff6bb0;
          font-weight:700;
        }
        .ct-md-heading {
          margin:0 0 8px;
          font-family:'Orbitron', sans-serif;
          font-size:13px;
          font-weight:800;
          color:#fff;
          letter-spacing:0.04em;
          text-transform:uppercase;
        }
        .ct-md-heading:last-child { margin-bottom:0; }
        .ct-msg-bubble strong {
          color:#fff;
          font-weight:800;
        }
        .ct-msg.user .ct-msg-bubble strong {
          color:#050510;
          font-weight:800;
        }
        .ct-msg-bubble em {
          color:#c4b5fd;
          font-style:italic;
        }
        .ct-inline-code {
          display:inline-block;
          padding:1px 6px;
          margin:0 2px;
          background:rgba(0,229,255,.12);
          border:1px solid rgba(0,229,255,.3);
          border-radius:4px;
          color:#a8f8ff;
          font-family:'JetBrains Mono', ui-monospace, monospace;
          font-size:12px;
          font-weight:600;
          white-space:nowrap;
        }

        /* Thinking dots */
        .ct-thinking {
          display:inline-flex;
          gap:6px;
          padding:14px 18px;
        }
        .ct-dot {
          width:8px;
          height:8px;
          border-radius:50%;
          background:#ff6bb0;
          animation:ct-bounce 1.4s ease-in-out infinite;
        }
        .ct-dot:nth-child(2) { animation-delay:0.2s; }
        .ct-dot:nth-child(3) { animation-delay:0.4s; }
        @keyframes ct-bounce {
          0%, 80%, 100% { transform:translateY(0); opacity:0.5; }
          40% { transform:translateY(-8px); opacity:1; }
        }

        /* Loading screen */
        .ct-loading-screen {
          flex:1;
          display:flex;
          flex-direction:column;
          align-items:center;
          justify-content:center;
          color:#7d8ba8;
          font-family:'Chakra Petch', sans-serif;
          font-size:12px;
          letter-spacing:0.16em;
          text-transform:uppercase;
        }
        .ct-loading-dots {
          display:inline-flex;
          gap:6px;
          margin-bottom:16px;
        }
        .ct-loading-dots span {
          width:10px;
          height:10px;
          border-radius:50%;
          background:#00e5ff;
          animation:ct-bounce 1.4s ease-in-out infinite;
        }
        .ct-loading-dots span:nth-child(2) { animation-delay:0.2s; }
        .ct-loading-dots span:nth-child(3) { animation-delay:0.4s; }

        /* Error banner */
        .ct-error {
          padding:10px 16px;
          background:rgba(255,45,149,.1);
          border:1px solid rgba(255,45,149,.4);
          border-radius:6px;
          color:#ff6bb0;
          font-family:'Chakra Petch', sans-serif;
          font-size:12px;
          letter-spacing:0.06em;
          text-align:center;
          flex-shrink:0;
        }

        /* Input row */
        .ct-input-row {
          display:flex;
          gap:10px;
          padding:12px 16px;
          background:rgba(8,8,26,0.9);
          border:1px solid rgba(255,45,149,.28);
          border-radius:10px;
          box-shadow:0 0 20px rgba(255,45,149,.12);
          flex-shrink:0;
        }
        .ct-input {
          flex:1;
          padding:12px 16px;
          background:rgba(0,229,255,.04);
          border:1px solid rgba(0,229,255,.22);
          border-radius:8px;
          color:#fff;
          font-family:'Inter', system-ui, sans-serif;
          font-size:14px;
          outline:none;
          transition:all .2s ease;
          min-width:0;
        }
        .ct-input:focus {
          border-color:#00e5ff;
          background:rgba(0,229,255,.08);
          box-shadow:0 0 0 3px rgba(0,229,255,.15);
        }
        .ct-input::placeholder { color:#5a6684; }
        .ct-input:disabled { opacity:0.5; cursor:not-allowed; }

        .ct-send-btn {
          padding:12px 24px;
          background:linear-gradient(90deg, #ff2d95, #ff6bb0);
          border:none;
          border-radius:8px;
          color:#fff;
          font-family:'Chakra Petch', sans-serif;
          font-size:12px;
          font-weight:800;
          letter-spacing:0.16em;
          text-transform:uppercase;
          cursor:pointer;
          transition:all .2s ease;
          box-shadow:
            0 0 18px rgba(255,45,149,.5),
            inset 0 0 8px rgba(255,255,255,.3);
          white-space:nowrap;
        }
        .ct-send-btn:hover:not(:disabled) {
          transform:translateY(-2px);
          box-shadow:
            0 0 28px rgba(255,45,149,.8),
            inset 0 0 10px rgba(255,255,255,.4);
        }
        .ct-send-btn:disabled { opacity:0.4; cursor:not-allowed; }

        /* Mobile */
        @media (max-width: 600px) {
          .ct-main { padding:10px 8px; }
          .ct-header { padding:12px 14px; }
          .ct-avatar { width:40px; height:40px; font-size:20px; }
          .ct-title { font-size:18px; }
          .ct-msg-body { max-width:85%; }
          .ct-input-row { padding:8px 10px; gap:8px; }
          .ct-input { padding:10px 12px; font-size:13px; }
          .ct-send-btn { padding:10px 16px; font-size:11px; }
        }
      `}</style>

      <div className="ct-page">
        <main className="ct-main">
          <div className="ct-header">
            <div className="ct-header-left">
              <div className="ct-avatar">♞</div>
              <div>
                <h1 className="ct-title">CT</h1>
                <p className="ct-subtitle">ChessTrion Coach · AI Powered</p>
              </div>
            </div>
            <button
              type="button"
              className="ct-clear-btn"
              onClick={handleClear}
              disabled={loading || messages.length === 0}
              title="Clear chat history"
            >
              🗑 Clear
            </button>
          </div>

          <div className="ct-messages">
            {initialLoading ? (
              <div className="ct-loading-screen">
                <div className="ct-loading-dots">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
                <p>Loading conversation...</p>
              </div>
            ) : messages.length === 0 ? (
              <div className="ct-empty">
                <div className="ct-empty-icon">♞</div>
                <h2>Hi {user?.username || "there"} 👋</h2>
                <p>
                  I&apos;m <strong>CT</strong>, your personal chess coach. Ask me about{" "}
                  <strong>your</strong> games, ratings, and how to improve.
                  I can only see your own data — I don&apos;t have access to
                  other players&apos; information.
                </p>
                <div className="ct-suggestions">
                  <p className="ct-suggestions-label">Try asking:</p>
                  {SUGGESTED_PROMPTS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      className="ct-suggestion"
                      onClick={() => handlePrompt(p)}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m, i) => (
                <div key={i} className={`ct-msg ${m.role === "user" ? "user" : "assistant"}`}>
                  {m.role === "assistant" && <div className="ct-msg-avatar">♞</div>}
                  <div className="ct-msg-body">
                    <div className="ct-msg-bubble">
                      {m.role === "assistant" ? renderMarkdown(m.content) : m.content}
                    </div>
                    <div className="ct-msg-time">{formatTime(m.timestamp)}</div>
                  </div>
                </div>
              ))
            )}

            {loading && (
              <div className="ct-msg assistant">
                <div className="ct-msg-avatar">♞</div>
                <div className="ct-msg-body">
                  <div className="ct-msg-bubble ct-thinking">
                    <span className="ct-dot"></span>
                    <span className="ct-dot"></span>
                    <span className="ct-dot"></span>
                  </div>
                </div>
              </div>
            )}

            {error && <div className="ct-error">{error}</div>}

            <div ref={messagesEndRef} />
          </div>

          <form className="ct-input-row" onSubmit={handleSubmit}>
            <input
              ref={inputRef}
              type="text"
              className="ct-input"
              placeholder="Ask CT about your games..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={loading}
              maxLength={1000}
              autoFocus
            />
            <button
              type="submit"
              className="ct-send-btn"
              disabled={loading || !input.trim()}
            >
              {loading ? "..." : "Send →"}
            </button>
          </form>
        </main>
      </div>
    </>
  );
};

export default AiCoach;