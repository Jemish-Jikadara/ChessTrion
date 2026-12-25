import { useEffect, useState } from "react";
import api from "../api/axios";

const Achievements = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get("/api/me/medals")
      .then((res) => {
        if (res.data.success) setData(res.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div style={{ padding: 40, color: "#7d8ba8" }}>Loading achievements...</div>;
  if (!data) return <div style={{ padding: 40, color: "#7d8ba8" }}>No achievements yet.</div>;

  const { medals, counters } = data;

  return (
    <>
      <style>{`
        .ach-counters {
          display:grid; grid-template-columns:repeat(3, 1fr); gap:14px;
          margin-bottom:26px;
        }
        @media (max-width:560px){ .ach-counters { grid-template-columns:1fr; } }
        .ach-counter {
          text-align:center; padding:22px 14px;
          background:
            linear-gradient(180deg, rgba(0,229,255,.05), rgba(139,92,246,.02)),
            #08081a;
          border:1px solid rgba(0,229,255,.25);
          border-radius:8px;
        }
        .ach-counter-icon { font-size:34px; margin-bottom:8px; }
        .ach-counter-num {
          font-family:'Orbitron', sans-serif; font-size:28px;
          font-weight:800; color:#fff; margin-bottom:6px;
        }
        .ach-counter-label {
          font-family:'Chakra Petch', sans-serif;
          font-size:10.5px; color:#7d8ba8;
          letter-spacing:0.16em; text-transform:uppercase;
          font-weight:700;
        }
        .ach-list-title {
          font-family:'Chakra Petch', sans-serif;
          font-size:11px; color:#00e5ff;
          text-transform:uppercase; letter-spacing:0.22em;
          font-weight:700; margin:20px 0 12px;
        }
        .ach-medal-row {
          display:flex; align-items:center; gap:14px;
          padding:12px 16px; margin-bottom:8px;
          background:rgba(0,229,255,.03);
          border:1px solid rgba(0,229,255,.15);
          border-radius:6px;
        }
        .ach-medal-icon { font-size:24px; }
        .ach-medal-info { flex:1; }
        .ach-medal-name {
          font-family:'Chakra Petch', sans-serif;
          font-size:13px; font-weight:700; color:#fff;
          letter-spacing:0.04em;
        }
        .ach-medal-meta {
          font-family:'Chakra Petch', sans-serif;
          font-size:10.5px; color:#7d8ba8;
          letter-spacing:0.12em; text-transform:uppercase;
          margin-top:3px;
        }
        .ach-medal-date {
          font-family:'Chakra Petch', sans-serif;
          font-size:10.5px; color:#7d8ba8;
        }
        .ach-empty {
          padding:30px; text-align:center;
          color:#7d8ba8; font-family:'Chakra Petch', sans-serif;
          letter-spacing:0.14em; text-transform:uppercase;
          font-size:11px;
        }
      `}</style>

      <div>
        <div className="ach-counters">
          <div className="ach-counter">
            <div className="ach-counter-icon">🥇</div>
            <div className="ach-counter-num">{counters.gold}</div>
            <div className="ach-counter-label">Gold Medals</div>
          </div>
          <div className="ach-counter">
            <div className="ach-counter-icon">🥈</div>
            <div className="ach-counter-num">{counters.silver}</div>
            <div className="ach-counter-label">Silver Medals</div>
          </div>
          <div className="ach-counter">
            <div className="ach-counter-icon">🥉</div>
            <div className="ach-counter-num">{counters.bronze}</div>
            <div className="ach-counter-label">Bronze Medals</div>
          </div>
        </div>

        <div className="ach-list-title">
          Medal History ({counters.tournamentsPlayed} tournaments played)
        </div>
        {medals.length === 0 ? (
          <div className="ach-empty">No medals yet — join a tournament!</div>
        ) : (
          medals.map((m) => (
            <div key={m._id} className="ach-medal-row">
              <span className="ach-medal-icon">
                {m.placement === 1 ? "🥇" : m.placement === 2 ? "🥈" : "🥉"}
              </span>
              <div className="ach-medal-info">
                <div className="ach-medal-name">{m.tournamentName}</div>
                <div className="ach-medal-meta">
                  {m.placement === 1 ? "1st Place" : m.placement === 2 ? "2nd Place" : "3rd Place"} ·{" "}
                  {m.format} · {m.mode} · {m.timeControl}
                </div>
              </div>
              <div className="ach-medal-date">
                {new Date(m.earnedAt).toLocaleDateString()}
              </div>
            </div>
          ))
        )}
      </div>
    </>
  );
};

export default Achievements;