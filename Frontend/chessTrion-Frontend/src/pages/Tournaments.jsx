import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import api from "../api/axios";

const TIME_CONTROLS = [
  { minutes: 1, increment: 0, mode: "bullet", label: "1+0" },
  { minutes: 1, increment: 1, mode: "bullet", label: "1+1" },
  { minutes: 2, increment: 1, mode: "bullet", label: "2+1" },
  { minutes: 3, increment: 0, mode: "blitz", label: "3+0" },
  { minutes: 3, increment: 2, mode: "blitz", label: "3+2" },
  { minutes: 5, increment: 0, mode: "blitz", label: "5+0" },
  { minutes: 10, increment: 0, mode: "rapid", label: "10+0" },
  { minutes: 10, increment: 5, mode: "rapid", label: "10+5" },
  { minutes: 15, increment: 10, mode: "rapid", label: "15+10" },
];

function formatStart(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleString(undefined, {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

const Tournaments = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [list, setList] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("upcoming");  // ✅ new
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState("");

  const [form, setForm] = useState({
    name: "",
    description: "",
    format: "swiss",
    tcIndex: 5,
    minRating: 0,
    maxPlayers: 8,
    rated: true,
    startDate: "",
    startTime: "18:00",
  });

  const maxPlayersCap = form.format === "round-robin" ? 8 : 32;
  const minPlayers = 2;

  const fetchList = async () => {
    try {
      const res = await api.get("/api/tournaments", {
        params: { search, status: statusFilter },  // ✅ pass status
      });
      if (res.data.success) setList(res.data.tournaments || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const delay = setTimeout(fetchList, 300);
    return () => clearTimeout(delay);
  }, [search, statusFilter]);  // ✅ refetch on tab change

  useEffect(() => {
    if (Number(form.maxPlayers) > maxPlayersCap) {
      setForm((f) => ({ ...f, maxPlayers: maxPlayersCap }));
    }
  }, [form.format, maxPlayersCap]);

  const handleCreate = async () => {
    setFormError("");
    if (!form.name.trim()) return setFormError("Name is required.");
    if (!form.startDate) return setFormError("Start date is required.");
    const tc = TIME_CONTROLS[form.tcIndex];
    const startTime = new Date(`${form.startDate}T${form.startTime}:00`);
    if (isNaN(startTime.getTime())) return setFormError("Invalid start date/time.");
    if (startTime <= new Date()) return setFormError("Start time must be in the future.");

    const mp = Number(form.maxPlayers);
    if (!Number.isFinite(mp) || mp < minPlayers || mp > maxPlayersCap) {
      return setFormError(
        `Max players must be between ${minPlayers} and ${maxPlayersCap} for ${form.format}.`
      );
    }

    setCreating(true);
    try {
      const res = await api.post("/api/tournaments", {
        name: form.name.trim(),
        description: form.description.trim(),
        format: form.format,
        mode: tc.mode,
        minutes: tc.minutes,
        increment: tc.increment,
        minRating: Number(form.minRating) || 0,
        maxPlayers: mp,
        rated: form.rated,
        startTime: startTime.toISOString(),
      });
      if (res.data.success) {
        setShowCreate(false);
        navigate(`/tournaments/${res.data.tournament._id}`);
      } else {
        setFormError(res.data.message || "Failed to create.");
      }
    } catch (err) {
      setFormError(err?.response?.data?.message || "Failed to create tournament.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=Orbitron:wght@500;600;700;800;900&family=Inter:wght@400;500;600;700&display=swap');
        .tr-page {
          position:relative; background:#050510; min-height:100vh;
          font-family:'Inter', system-ui, sans-serif; color:#e8f4ff;
          overflow-x:hidden;
        }
        .tr-page::before{
          content:''; position:fixed; inset:0;
          background-image:
            linear-gradient(rgba(0,229,255,0.045) 1px, transparent 1px),
            linear-gradient(90deg, rgba(0,229,255,0.045) 1px, transparent 1px);
          background-size:52px 52px;
          mask-image:radial-gradient(ellipse 80% 60% at 50% 40%, #000 20%, transparent 80%);
          -webkit-mask-image:radial-gradient(ellipse 80% 60% at 50% 40%, #000 20%, transparent 80%);
          pointer-events:none; z-index:0;
        }
        .tr-page::after{
          content:''; position:fixed; inset:0;
          background:
            radial-gradient(700px 400px at 12% 8%, rgba(0,229,255,0.14), transparent 60%),
            radial-gradient(600px 400px at 92% 20%, rgba(255,45,149,0.10), transparent 60%),
            radial-gradient(800px 500px at 50% 110%, rgba(139,92,246,0.12), transparent 60%);
          pointer-events:none; z-index:0;
        }
        .tr-page > * { position:relative; z-index:1; }

        .tr-wrap {
          width:min(1140px, calc(100% - 40px));
          margin:0 auto; padding:36px 0 60px;
        }
        .tr-header {
          display:flex; align-items:center; justify-content:space-between;
          flex-wrap:wrap; gap:16px; margin-bottom:26px;
        }
        .tr-kicker {
          display:inline-flex; align-items:center; gap:9px;
          font-family:'Chakra Petch', sans-serif; font-size:11px;
          letter-spacing:0.22em; text-transform:uppercase;
          color:#00e5ff; font-weight:700; margin-bottom:10px;
        }
        .tr-kicker::before, .tr-kicker::after {
          color:#a8f8ff; font-family:'Orbitron'; font-weight:900;
        }
        .tr-kicker::before { content:'['; }
        .tr-kicker::after { content:']'; }
        .tr-title {
          font-family:'Orbitron', sans-serif;
          font-size:clamp(1.6rem, 3vw, 2.2rem);
          font-weight:800; text-transform:uppercase;
          color:#fff; margin:0;
          text-shadow:0 0 26px rgba(0,229,255,0.35);
        }
        .tr-create-btn {
          padding:14px 24px; border:none; border-radius:6px;
          background:linear-gradient(90deg, #00e5ff, #a8f8ff);
          color:#050510; font-family:'Chakra Petch', sans-serif;
          font-size:12.5px; font-weight:800;
          letter-spacing:0.16em; text-transform:uppercase;
          cursor:pointer; transition:all .2s ease;
          box-shadow:
            0 0 20px rgba(0,229,255,.5),
            inset 0 0 10px rgba(255,255,255,.4);
        }
        .tr-create-btn:hover {
          transform:translateY(-2px);
          box-shadow:0 0 32px rgba(0,229,255,.9);
        }

        /* ✅ NEW: status tabs */
        .tr-tabs {
          display:flex; gap:8px; margin-bottom:16px;
          border-bottom:1px solid rgba(0,229,255,.15);
        }
        .tr-tab {
          padding:10px 18px; border:none; background:transparent;
          font-family:'Chakra Petch', sans-serif;
          font-size:11.5px; font-weight:700;
          letter-spacing:0.14em; text-transform:uppercase;
          color:#7d8ba8; cursor:pointer;
          border-bottom:2px solid transparent;
          transition:all .2s ease;
          white-space:nowrap;
        }
        .tr-tab:hover { color:#00e5ff; }
        .tr-tab.active {
          color:#00e5ff;
          border-bottom-color:#00e5ff;
          text-shadow:0 0 10px rgba(0,229,255,.6);
        }

        .tr-search {
          width:100%; padding:14px 18px;
          background:rgba(0,229,255,.04);
          border:1px solid rgba(0,229,255,.3);
          border-radius:6px; color:#fff; font-size:14px;
          font-family:'Inter', sans-serif; outline:none;
          margin-bottom:24px;
        }
        .tr-search:focus {
          border-color:#00e5ff;
          box-shadow:0 0 0 2px rgba(0,229,255,.15);
        }
        .tr-list { display:flex; flex-direction:column; gap:12px; }
        .tr-card {
          position:relative;
          background:
            linear-gradient(180deg, rgba(0,229,255,.04), rgba(139,92,246,.02)),
            #08081a;
          border:1px solid rgba(0,229,255,.25);
          border-radius:8px; padding:20px 24px;
          display:flex; align-items:center; justify-content:space-between;
          gap:16px; flex-wrap:wrap;
          transition:all .2s ease; text-decoration:none; color:inherit;
        }
        .tr-card:hover {
          border-color:rgba(0,229,255,.6);
          box-shadow:0 0 26px rgba(0,229,255,.25);
          transform:translateY(-2px);
        }
        .tr-card-left { flex:1; min-width:220px; }
        .tr-card-name {
          font-family:'Chakra Petch', sans-serif;
          font-size:15px; font-weight:700;
          color:#fff; letter-spacing:0.06em;
          text-transform:uppercase;
          margin-bottom:8px;
        }
        .tr-card-meta {
          display:flex; flex-wrap:wrap; gap:8px; align-items:center;
        }
        .tr-pill {
          font-family:'Chakra Petch', sans-serif;
          font-size:10.5px; font-weight:700;
          padding:4px 10px; border-radius:4px;
          letter-spacing:0.14em; text-transform:uppercase;
        }
        .tr-pill.cyan {
          color:#00e5ff; background:rgba(0,229,255,.08);
          border:1px solid rgba(0,229,255,.35);
        }
        .tr-pill.pink {
          color:#ff6bb0; background:rgba(255,45,149,.08);
          border:1px solid rgba(255,45,149,.35);
        }
        .tr-pill.purple {
          color:#c4b5fd; background:rgba(139,92,246,.1);
          border:1px solid rgba(139,92,246,.4);
        }
        .tr-pill.green {
          color:#b6ff3c; background:rgba(182,255,60,.08);
          border:1px solid rgba(182,255,60,.35);
        }
        .tr-card-right {
          display:flex; align-items:center; gap:14px;
        }
        .tr-players {
          font-family:'Chakra Petch', sans-serif;
          font-size:12px; color:#7d8ba8;
          letter-spacing:0.1em; text-transform:uppercase;
          text-align:right;
        }
        .tr-players strong { color:#00e5ff; font-family:'Orbitron'; }
        .tr-empty {
          padding:60px 20px; text-align:center;
          color:#7d8ba8; font-family:'Chakra Petch', sans-serif;
          letter-spacing:0.14em; text-transform:uppercase;
          font-size:12px;
          border:1px dashed rgba(0,229,255,.2);
          border-radius:8px;
        }

        .tr-modal-overlay {
          position:fixed; inset:0;
          background:rgba(5,5,16,0.9);
          backdrop-filter:blur(10px);
          display:grid; place-items:center; z-index:100;
        }
        .tr-modal {
          position:relative; width:min(92%, 560px);
          max-height:90vh; overflow-y:auto;
          background:
            linear-gradient(180deg, rgba(0,229,255,.08), rgba(139,92,246,.04)),
            #08081a;
          border:1px solid rgba(0,229,255,.4);
          border-radius:8px; padding:32px 28px;
          box-shadow:0 0 70px rgba(0,229,255,.28);
          color-scheme: dark;
        }
        .tr-modal h2 {
          font-family:'Orbitron', sans-serif;
          font-size:20px; color:#fff; margin:0 0 20px;
          text-transform:uppercase; letter-spacing:0.04em;
        }
        .tr-field { margin-bottom:16px; }
        .tr-label {
          display:block; font-family:'Chakra Petch', sans-serif;
          font-size:10.5px; color:#00e5ff;
          text-transform:uppercase; letter-spacing:0.14em;
          font-weight:700; margin-bottom:8px;
        }
        .tr-input, .tr-select, .tr-textarea {
          width:100%; padding:11px 14px;
          background:rgba(0,229,255,.04);
          border:1px solid rgba(0,229,255,.3);
          border-radius:4px; color:#fff;
          font-size:13.5px; outline:none;
          font-family:'Inter', sans-serif;
        }
        .tr-input:focus, .tr-select:focus, .tr-textarea:focus {
          border-color:#00e5ff;
          box-shadow:0 0 0 2px rgba(0,229,255,.15);
        }
        .tr-textarea { min-height:60px; resize:vertical; }

        .tr-select {
          appearance: none;
          -webkit-appearance: none;
          -moz-appearance: none;
          background-image:
            linear-gradient(45deg, transparent 50%, #00e5ff 50%),
            linear-gradient(135deg, #00e5ff 50%, transparent 50%);
          background-position:
            calc(100% - 18px) calc(1em + 2px),
            calc(100% - 13px) calc(1em + 2px);
          background-size: 5px 5px, 5px 5px;
          background-repeat: no-repeat;
          padding-right: 38px;
          cursor: pointer;
        }
        .tr-select option,
        .tr-select optgroup {
          background: #08081a;
          color: #e8f4ff;
        }
        .tr-select option:checked,
        .tr-select option:hover {
          background: #0f1230;
          color: #00e5ff;
        }
        .tr-input[type="date"],
        .tr-input[type="time"] {
          color-scheme: dark;
        }
        .tr-input[type="date"]::-webkit-calendar-picker-indicator,
        .tr-input[type="time"]::-webkit-calendar-picker-indicator {
          filter: invert(0.85) sepia(1) saturate(5) hue-rotate(160deg);
          cursor: pointer;
        }

        .tr-row { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
        .tr-toggle {
          display:flex; align-items:center; gap:10px;
          padding:10px 14px; border-radius:4px;
          background:rgba(0,229,255,.03);
          border:1px solid rgba(0,229,255,.2);
          cursor:pointer;
          font-family:'Chakra Petch', sans-serif;
          font-size:12px; color:#b8c6dd;
          letter-spacing:0.08em; text-transform:uppercase;
        }
        .tr-toggle.on {
          border-color:rgba(0,229,255,.6);
          background:rgba(0,229,255,.1);
          color:#00e5ff;
        }
        .tr-hint {
          font-family:'Chakra Petch', sans-serif;
          font-size:10.5px; color:#7d8ba8;
          letter-spacing:0.1em; text-transform:uppercase;
          margin-top:6px;
        }
        .tr-error {
          color:#ff6bb0; font-size:12px;
          font-family:'Chakra Petch', sans-serif;
          margin-bottom:12px;
          padding:8px 12px;
          background:rgba(255,45,149,.08);
          border:1px solid rgba(255,45,149,.35);
          border-radius:4px;
        }
        .tr-modal-btns {
          display:flex; gap:10px; margin-top:20px;
        }
        .tr-modal-btns button {
          flex:1; min-height:44px; border-radius:4px;
          font-family:'Chakra Petch', sans-serif;
          font-size:12px; font-weight:800;
          letter-spacing:0.16em; text-transform:uppercase;
          cursor:pointer; transition:all .2s ease;
        }
        .tr-btn-cancel {
          background:transparent;
          border:1px solid rgba(0,229,255,.3);
          color:#7d8ba8;
        }
        .tr-btn-cancel:hover { color:#00e5ff; border-color:#00e5ff; }
        .tr-btn-primary {
          background:linear-gradient(90deg, #00e5ff, #a8f8ff);
          color:#050510; border:none;
          box-shadow:0 0 20px rgba(0,229,255,.5);
        }
        .tr-btn-primary:disabled {
          opacity:0.4; cursor:not-allowed;
        }
      `}</style>

      <div className="tr-page">
        <div className="tr-wrap">
          <div className="tr-header">
            <div>
              <span className="tr-kicker">Compete</span>
              <h1 className="tr-title">Tournaments</h1>
            </div>
            {user && (
              <button className="tr-create-btn" onClick={() => setShowCreate(true)}>
                + Create Tournament
              </button>
            )}
          </div>

          {/* ✅ NEW: status tabs */}
          <div className="tr-tabs">
            {[
              { id: "upcoming", label: "Upcoming" },
              { id: "ongoing", label: "Ongoing" },
              { id: "completed", label: "Completed" },
            ].map((tab) => (
              <button
                key={tab.id}
                className={`tr-tab ${statusFilter === tab.id ? "active" : ""}`}
                onClick={() => setStatusFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <input
            className="tr-search"
            type="text"
            placeholder="Search by name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          {loading ? (
            <div className="tr-empty">Loading tournaments...</div>
          ) : list.length === 0 ? (
            <div className="tr-empty">
              No {statusFilter} tournaments{search ? ` matching "${search}"` : ""}.
            </div>
          ) : (
            <div className="tr-list">
              {list.map((t) => (
                <Link key={t._id} to={`/tournaments/${t._id}`} className="tr-card">
                  <div className="tr-card-left">
                    <div className="tr-card-name">{t.name}</div>
                    <div className="tr-card-meta">
                      <span className="tr-pill cyan">{t.timeControl?.label}</span>
                      <span className="tr-pill purple">{t.format}</span>
                      <span className="tr-pill pink">{t.mode}</span>
                      <span className="tr-pill green">
                        {t.rated ? "Rated" : "Unrated"}
                      </span>
                      {t.minRating > 0 && (
                        <span className="tr-pill pink">{t.minRating}+ only</span>
                      )}
                      <span
                        className="tr-pill cyan"
                        style={{ textTransform: "none" }}
                      >
                        {t.status === "completed"
                          ? `Ended ${formatStart(t.startTime)}`
                          : `Starts ${formatStart(t.startTime)}`}
                      </span>
                    </div>
                  </div>
                  <div className="tr-card-right">
                    <div className="tr-players">
                      <strong>{t.players?.length || 0}</strong>/{t.maxPlayers}
                      <div style={{ fontSize: 10, marginTop: 2 }}>
                        {t.status.toUpperCase()}
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {showCreate && (
          <div
            className="tr-modal-overlay"
            onClick={() => !creating && setShowCreate(false)}
          >
            <div className="tr-modal" onClick={(e) => e.stopPropagation()}>
              <h2>Create Tournament</h2>

              <div className="tr-field">
                <label className="tr-label">Name</label>
                <input
                  className="tr-input"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  maxLength={60}
                  placeholder="Friday Night Blitz"
                />
              </div>

              <div className="tr-field">
                <label className="tr-label">Description (optional)</label>
                <textarea
                  className="tr-textarea"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  maxLength={300}
                />
              </div>

              <div className="tr-row">
                <div className="tr-field">
                  <label className="tr-label">Format</label>
                  <select
                    className="tr-select"
                    value={form.format}
                    onChange={(e) => setForm({ ...form, format: e.target.value })}
                  >
                    <option value="swiss">Swiss</option>
                    <option value="round-robin">Round-Robin (max 8)</option>
                  </select>
                </div>
                <div className="tr-field">
                  <label className="tr-label">Time Control</label>
                  <select
                    className="tr-select"
                    value={form.tcIndex}
                    onChange={(e) =>
                      setForm({ ...form, tcIndex: Number(e.target.value) })
                    }
                  >
                    {TIME_CONTROLS.map((tc, i) => (
                      <option key={i} value={i}>
                        {tc.label} ({tc.mode})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="tr-row">
                <div className="tr-field">
                  <label className="tr-label">
                    Max Players (2–{maxPlayersCap})
                  </label>
                  <input
                    className="tr-input"
                    type="number"
                    min={minPlayers}
                    max={maxPlayersCap}
                    value={form.maxPlayers}
                    onChange={(e) =>
                      setForm({ ...form, maxPlayers: e.target.value })
                    }
                    onBlur={(e) => {
                      const v = Number(e.target.value);
                      if (!Number.isFinite(v) || v < minPlayers) {
                        setForm({ ...form, maxPlayers: minPlayers });
                      } else if (v > maxPlayersCap) {
                        setForm({ ...form, maxPlayers: maxPlayersCap });
                      }
                    }}
                  />
                  <div className="tr-hint">
                    Round-Robin capped at 8 · Swiss up to {maxPlayersCap}
                  </div>
                </div>
                <div className="tr-field">
                  <label className="tr-label">Min Rating (0 = open)</label>
                  <input
                    className="tr-input"
                    type="number"
                    value={form.minRating}
                    onChange={(e) =>
                      setForm({ ...form, minRating: e.target.value })
                    }
                    min={0}
                    max={3000}
                  />
                </div>
              </div>

              <div className="tr-field">
                <label className="tr-label">Start Date & Time</label>
                <div className="tr-row">
                  <input
                    className="tr-input"
                    type="date"
                    value={form.startDate}
                    onChange={(e) =>
                      setForm({ ...form, startDate: e.target.value })
                    }
                  />
                  <input
                    className="tr-input"
                    type="time"
                    value={form.startTime}
                    onChange={(e) =>
                      setForm({ ...form, startTime: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="tr-field">
                <div
                  className={`tr-toggle ${form.rated ? "on" : ""}`}
                  onClick={() => setForm({ ...form, rated: !form.rated })}
                >
                  {form.rated ? "✓ Rated" : "Unrated"} — {form.rated
                    ? "Ratings will change"
                    : "No rating impact"}
                </div>
              </div>

              {formError && <div className="tr-error">{formError}</div>}

              <div className="tr-modal-btns">
                <button
                  className="tr-btn-cancel"
                  onClick={() => setShowCreate(false)}
                  disabled={creating}
                >
                  Cancel
                </button>
                <button
                  className="tr-btn-primary"
                  onClick={handleCreate}
                  disabled={creating}
                >
                  {creating ? "Creating..." : "Create"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default Tournaments;