import { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import useTournament from "../hooks/useTournament";

// ── Share helper component ────────────────────────────────
const ShareButton = ({ tournamentId }) => {
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}/tournaments/${tournamentId}`;

  const handleCopy = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: "Join my ChessTrion tournament!",
          text: "Come play in this tournament on ChessTrion",
          url,
        });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const el = document.createElement("textarea");
      el.value = url;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <button className="td-btn td-btn-outline" onClick={handleCopy} title={url}>
      {copied ? "✓ Link Copied!" : "🔗 Share Tournament"}
    </button>
  );
};

// ── Countdown banner for intermission ─────────────────────
const CountdownBanner = ({ startsAt, nextRound }) => {
  const [remaining, setRemaining] = useState(() => {
    const ms = new Date(startsAt).getTime() - Date.now();
    return Math.max(0, Math.floor(ms / 1000));
  });

  useEffect(() => {
    const tick = () => {
      const ms = new Date(startsAt).getTime() - Date.now();
      setRemaining(Math.max(0, Math.floor(ms / 1000)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startsAt]);

  if (remaining <= 0) {
    return (
      <div className="td-countdown-banner">
        <span className="td-countdown-icon">⚡</span>
        <div className="td-countdown-text">
          <div className="td-countdown-title">
            Round {nextRound} starting now...
          </div>
          <div className="td-countdown-sub">Preparing pairings</div>
        </div>
      </div>
    );
  }

  const mm = Math.floor(remaining / 60);
  const ss = remaining % 60;

  return (
    <div className="td-countdown-banner">
      <span className="td-countdown-icon">⏳</span>
      <div className="td-countdown-text">
        <div className="td-countdown-title">Round {nextRound} starts in</div>
        <div className="td-countdown-sub">
          Take a short break — get ready for the next round!
        </div>
      </div>
      <div className="td-countdown-timer">
        {mm}:{String(ss).padStart(2, "0")}
      </div>
    </div>
  );
};

const TournamentDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    tournament, standings, podium, loading, error, matchReady,
    join, leave, cancel, forceStart, clearMatchReady,
  } = useTournament(id);
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);

  // ✅ ALL HOOKS BELOW — before any early return

  useEffect(() => {
    if (!user || !tournament) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("join") !== "1") return;
    if (tournament.status !== "upcoming") return;
    const myId = user?.id || user?._id;
    if (tournament.players.some((p) => String(p.user) === String(myId))) {
      window.history.replaceState({}, "", `/tournaments/${id}`);
      return;
    }
    join()
      .then(() => {
        window.history.replaceState({}, "", `/tournaments/${id}`);
      })
      .catch((err) => {
        setActionError(err?.response?.data?.message || "Failed to join.");
      });
  }, [user, tournament, join, id]);

  const userId = user?.id || user?._id;

  // ✅ BUG FIX: find the ACTIVE round, not the last one in the array
  // (Round-Robin pre-generates all rounds, so rounds[length-1] is always the final round)
  const currentRound = useMemo(() => {
    if (!tournament || !tournament.rounds) return null;
    const activeRoundNumber = tournament.currentRound || 1;
    return (
      tournament.rounds.find((r) => r.round === activeRoundNumber) ||
      null
    );
  }, [tournament]);

  const myPendingMatch = useMemo(() => {
    if (!currentRound || !userId) return null;
    return (
      currentRound.matches.find(
        (m) =>
          (String(m.white) === String(userId) ||
            String(m.black) === String(userId)) &&
          (m.status === "ready" || m.status === "in_progress")
      ) || null
    );
  }, [currentRound, userId]);

  const roundProgress = useMemo(() => {
    if (!currentRound) return null;
    const total = currentRound.matches.length;
    const done = currentRound.matches.filter(
      (m) => m.status === "completed" || m.status === "bye" || m.status === "abandoned"
    ).length;
    return { total, done, allDone: done === total };
  }, [currentRound]);

  // ── Early returns are safe now (all hooks ran above) ──
  if (loading) {
    return (
      <div className="td-page">
        <div className="td-wrap">
          <div className="td-empty">Loading tournament...</div>
        </div>
      </div>
    );
  }
  if (error || !tournament) {
    return (
      <div className="td-page">
        <div className="td-wrap">
          <div className="td-empty">{error || "Tournament not found."}</div>
        </div>
      </div>
    );
  }

  const isJoined = tournament.players.some(
    (p) => String(p.user) === String(userId)
  );
  const isCreator = String(tournament.creator) === String(userId);
  const isAdmin = user?.role === "admin";

  const handleJoin = async () => {
    setActionError("");
    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent(`/tournaments/${id}?join=1`)}`);
      return;
    }
    setBusy(true);
    try { await join(); } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to join.");
    } finally { setBusy(false); }
  };
  const handleLeave = async () => {
    setActionError("");
    setBusy(true);
    try { await leave(); } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to leave.");
    } finally { setBusy(false); }
  };
  const handleCancel = async () => {
    if (!window.confirm("Cancel this tournament?")) return;
    setBusy(true);
    try { await cancel("Cancelled by creator"); } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to cancel.");
    } finally { setBusy(false); }
  };
  const handleForceStart = async () => {
    setBusy(true);
    try { await forceStart(); } catch (err) {
      setActionError(err?.response?.data?.message || "Failed to start.");
    } finally { setBusy(false); }
  };

  const activeMatch = matchReady || (myPendingMatch ? {
    tournamentId: tournament._id,
    matchId: myPendingMatch.matchId,
    round: myPendingMatch.round,
    roomId: myPendingMatch.roomId,
    color: String(myPendingMatch.white) === String(userId) ? "w" : "b",
    opponent: String(myPendingMatch.white) === String(userId)
      ? { id: myPendingMatch.black, username: myPendingMatch.blackUsername }
      : { id: myPendingMatch.white, username: myPendingMatch.whiteUsername },
  } : null);

  const handleEnterMatch = () => {
    if (!activeMatch) return;
    sessionStorage.setItem("onlineRoomId", activeMatch.roomId);
    sessionStorage.setItem("onlineColor", activeMatch.color);
    sessionStorage.setItem("onlineOpponent", JSON.stringify(activeMatch.opponent));
    sessionStorage.setItem(
      "onlineTimeControl",
      JSON.stringify({
        minutes: tournament.timeControl.minutes,
        increment: tournament.timeControl.increment,
        mode: tournament.mode,
        label: tournament.timeControl.label,
      })
    );
    sessionStorage.setItem("tournamentId", id);
    sessionStorage.setItem("tournamentMatchId", activeMatch.matchId);
    sessionStorage.setItem("tournamentRound", String(activeMatch.round));
    clearMatchReady();
    navigate("/online/play");
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=Orbitron:wght@500;600;700;800;900&family=Inter:wght@400;500;600;700&display=swap');
        .td-page {
          position:relative; background:#050510; min-height:100vh;
          font-family:'Inter', system-ui, sans-serif; color:#e8f4ff;
          padding-bottom:60px;
        }
        .td-page::before{
          content:''; position:fixed; inset:0;
          background-image:
            linear-gradient(rgba(0,229,255,0.045) 1px, transparent 1px),
            linear-gradient(90deg, rgba(0,229,255,0.045) 1px, transparent 1px);
          background-size:52px 52px;
          mask-image:radial-gradient(ellipse 80% 60% at 50% 40%, #000 20%, transparent 80%);
          -webkit-mask-image:radial-gradient(ellipse 80% 60% at 50% 40%, #000 20%, transparent 80%);
          pointer-events:none; z-index:0;
        }
        .td-page > * { position:relative; z-index:1; }
        .td-wrap {
          width:min(1140px, calc(100% - 40px));
          margin:0 auto; padding:36px 0 0;
        }
        .td-back {
          font-family:'Chakra Petch', sans-serif;
          font-size:11.5px; color:#7d8ba8;
          letter-spacing:0.14em; text-transform:uppercase;
          text-decoration:none; margin-bottom:16px;
          display:inline-block;
        }
        .td-back:hover { color:#00e5ff; }
        .td-header { margin-bottom:26px; }
        .td-title {
          font-family:'Orbitron', sans-serif;
          font-size:clamp(1.4rem, 3vw, 2rem);
          font-weight:800; text-transform:uppercase;
          color:#fff; margin:0 0 12px;
        }
        .td-meta {
          display:flex; flex-wrap:wrap; gap:8px; margin-bottom:14px;
        }
        .td-pill {
          font-family:'Chakra Petch', sans-serif;
          font-size:10.5px; font-weight:700;
          padding:5px 11px; border-radius:4px;
          letter-spacing:0.14em; text-transform:uppercase;
        }
        .td-pill.cyan { color:#00e5ff; background:rgba(0,229,255,.08); border:1px solid rgba(0,229,255,.35); }
        .td-pill.pink { color:#ff6bb0; background:rgba(255,45,149,.08); border:1px solid rgba(255,45,149,.35); }
        .td-pill.purple { color:#c4b5fd; background:rgba(139,92,246,.1); border:1px solid rgba(139,92,246,.4); }
        .td-pill.green { color:#b6ff3c; background:rgba(182,255,60,.08); border:1px solid rgba(182,255,60,.35); }
        .td-desc {
          color:#b8c6dd; font-size:13.5px; line-height:1.6;
          font-family:'Chakra Petch', sans-serif; margin-bottom:16px;
        }
        .td-actions {
          display:flex; flex-wrap:wrap; gap:10px; margin-top:16px;
        }
        .td-btn {
          padding:12px 20px; border-radius:4px;
          font-family:'Chakra Petch', sans-serif;
          font-size:11.5px; font-weight:800;
          letter-spacing:0.16em; text-transform:uppercase;
          cursor:pointer; border:1px solid transparent;
          transition:all .2s ease;
        }
        .td-btn-primary {
          background:linear-gradient(90deg, #00e5ff, #a8f8ff);
          color:#050510;
          box-shadow:0 0 20px rgba(0,229,255,.5);
        }
        .td-btn-primary:hover:not(:disabled) {
          transform:translateY(-2px);
          box-shadow:0 0 32px rgba(0,229,255,.9);
        }
        .td-btn-outline {
          background:transparent;
          border-color:rgba(0,229,255,.35);
          color:#00e5ff;
        }
        .td-btn-outline:hover:not(:disabled) {
          border-color:#00e5ff; color:#a8f8ff;
          background:rgba(0,229,255,.1);
        }
        .td-btn-danger {
          background:transparent;
          border-color:rgba(255,45,149,.4);
          color:#ff6bb0;
        }
        .td-btn-danger:hover:not(:disabled) {
          background:rgba(255,45,149,.1);
          border-color:#ff2d95;
        }
        .td-btn:disabled { opacity:0.4; cursor:not-allowed; }
        .td-error {
          color:#ff6bb0; font-size:12px;
          font-family:'Chakra Petch', sans-serif;
          padding:10px 14px; margin-top:12px;
          background:rgba(255,45,149,.08);
          border:1px solid rgba(255,45,149,.35);
          border-radius:4px;
        }
        .td-grid {
          display:grid; grid-template-columns:1fr 340px;
          gap:20px; margin-top:30px; align-items:start;
        }
        @media (max-width:900px) {
          .td-grid { grid-template-columns:1fr; }
        }
        .td-panel {
          background:
            linear-gradient(180deg, rgba(0,229,255,.04), rgba(139,92,246,.02)),
            #08081a;
          border:1px solid rgba(0,229,255,.22);
          border-radius:8px; padding:20px;
        }
        .td-panel-title {
          font-family:'Chakra Petch', sans-serif;
          font-size:11px; color:#00e5ff;
          text-transform:uppercase; letter-spacing:0.22em;
          font-weight:700; margin-bottom:14px;
        }
        .td-standings-table {
          width:100%; border-collapse:collapse;
          font-family:'Chakra Petch', sans-serif;
          font-size:12.5px;
        }
        .td-standings-table th {
          text-align:left; padding:8px 6px;
          color:#7d8ba8; font-weight:700;
          text-transform:uppercase; letter-spacing:0.14em;
          font-size:10px; border-bottom:1px solid rgba(0,229,255,.2);
        }
        .td-standings-table td {
          padding:9px 6px; color:#e8f4ff;
          border-bottom:1px solid rgba(0,229,255,.08);
        }
        .td-standings-table tr.me td {
          background:rgba(0,229,255,.08);
          color:#00e5ff; font-weight:700;
        }
        .td-rank { font-family:'Orbitron'; font-weight:800; }
        .td-rank.gold { color:#ffd700; }
        .td-rank.silver { color:#c0c0c0; }
        .td-rank.bronze { color:#cd7f32; }
        .td-match {
          display:flex; align-items:center; justify-content:space-between;
          padding:12px 14px; margin-bottom:8px;
          background:rgba(0,229,255,.03);
          border:1px solid rgba(0,229,255,.15);
          border-radius:6px;
          font-family:'Chakra Petch', sans-serif;
          font-size:12.5px;
        }
        .td-match-side { flex:1; }
        .td-match-vs { color:#7d8ba8; padding:0 12px; font-size:10px; }
        .td-match.win { border-color:rgba(182,255,60,.4); }
        .td-match.lose { border-color:rgba(255,45,149,.4); }
        .td-match.pending { border-color:rgba(0,229,255,.4); }
        .td-match.your-match {
          border-color:rgba(182,255,60,.6);
          background:rgba(182,255,60,.06);
          box-shadow:0 0 14px rgba(182,255,60,.25);
        }
        .td-podium { text-align:center; padding:24px; }
        .td-podium-card {
          display:flex; justify-content:center; gap:14px;
          margin-top:14px;
        }
        .td-medal {
          display:flex; flex-direction:column; align-items:center;
          gap:6px; padding:14px 18px;
          background:rgba(0,229,255,.05);
          border:1px solid rgba(0,229,255,.3);
          border-radius:6px;
          min-width:100px;
        }
        .td-medal-icon { font-size:32px; }
        .td-medal-name {
          font-family:'Chakra Petch', sans-serif;
          font-size:11px; color:#fff;
          letter-spacing:0.08em; text-transform:uppercase;
          font-weight:700;
        }
        .td-medal-place {
          font-size:9.5px; color:#7d8ba8;
          letter-spacing:0.14em; text-transform:uppercase;
        }
        .td-empty {
          text-align:center; padding:60px 20px;
          color:#7d8ba8; font-family:'Chakra Petch', sans-serif;
          letter-spacing:0.14em; text-transform:uppercase;
          font-size:12px;
        }
        .td-matchready-banner {
          position:fixed; inset:0;
          background:rgba(5,5,16,0.9);
          backdrop-filter:blur(10px);
          display:grid; place-items:center; z-index:200;
        }
        .td-matchready-card {
          position:relative;
          background:
            linear-gradient(180deg, rgba(0,229,255,.1), rgba(139,92,246,.05)),
            #08081a;
          border:2px solid #00e5ff;
          border-radius:8px; padding:40px 34px;
          text-align:center; width:min(90%, 420px);
          box-shadow:0 0 80px rgba(0,229,255,.4);
        }
        .td-matchready-card h2 {
          font-family:'Orbitron', sans-serif;
          font-size:22px; color:#fff;
          margin:0 0 8px; text-transform:uppercase;
        }
        .td-matchready-card p {
          color:#b8c6dd; font-family:'Chakra Petch', sans-serif;
          font-size:13px; margin:0 0 24px;
          letter-spacing:0.06em;
        }
        .td-matchready-card button {
          padding:16px 40px; border:none; border-radius:6px;
          background:linear-gradient(90deg, #00e5ff, #a8f8ff);
          color:#050510; font-family:'Chakra Petch', sans-serif;
          font-size:13px; font-weight:800;
          letter-spacing:0.16em; text-transform:uppercase;
          cursor:pointer;
          box-shadow:0 0 24px rgba(0,229,255,.6);
        }
        .td-round-progress {
          display:flex; align-items:center; gap:12px;
          padding:12px 16px; margin-bottom:16px;
          background:rgba(0,229,255,.04);
          border:1px solid rgba(0,229,255,.2);
          border-radius:6px;
          font-family:'Chakra Petch', sans-serif;
          font-size:11.5px; color:#b8c6dd;
          letter-spacing:0.08em;
        }
        .td-round-progress-bar {
          flex:1; height:6px;
          background:rgba(0,229,255,.1);
          border-radius:3px; overflow:hidden;
        }
        .td-round-progress-fill {
          height:100%;
          background:linear-gradient(90deg, #00e5ff, #a8f8ff);
          box-shadow:0 0 12px rgba(0,229,255,.6);
          transition:width .3s ease;
        }

        /* ✅ Countdown banner */
        .td-countdown-banner {
          display:flex; align-items:center; gap:16px;
          padding:20px 24px; margin-bottom:20px;
          background:
            linear-gradient(90deg, rgba(255,215,0,.08), rgba(255,45,149,.06)),
            #08081a;
          border:2px solid rgba(255,215,0,.5);
          border-radius:8px;
          box-shadow:
            0 0 30px rgba(255,215,0,.25),
            inset 0 0 20px rgba(255,215,0,.08);
        }
        .td-countdown-icon {
          font-size:36px;
          filter:drop-shadow(0 0 14px rgba(255,215,0,.8));
        }
        .td-countdown-text { flex:1; }
        .td-countdown-title {
          font-family:'Orbitron', sans-serif;
          font-size:16px; font-weight:800;
          color:#ffd700;
          text-transform:uppercase;
          letter-spacing:0.08em;
          margin-bottom:4px;
          text-shadow:0 0 16px rgba(255,215,0,.6);
        }
        .td-countdown-sub {
          font-family:'Chakra Petch', sans-serif;
          font-size:11.5px; color:#b8c6dd;
          letter-spacing:0.08em;
        }
        .td-countdown-timer {
          font-family:'Orbitron', sans-serif;
          font-size:32px; font-weight:900;
          color:#ffd700;
          font-variant-numeric:tabular-nums;
          text-shadow:0 0 22px rgba(255,215,0,.8);
          min-width:100px;
          text-align:right;
        }
        @media (max-width:560px) {
          .td-countdown-banner { padding:16px 18px; gap:12px; }
          .td-countdown-icon { font-size:26px; }
          .td-countdown-timer { font-size:24px; min-width:70px; }
          .td-countdown-title { font-size:13px; }
        }
      `}</style>

      <div className="td-page">
        <div className="td-wrap">
          <Link to="/tournaments" className="td-back">
            ← All Tournaments
          </Link>

          <div className="td-header">
            <h1 className="td-title">{tournament.name}</h1>
            <div className="td-meta">
              <span className="td-pill cyan">{tournament.timeControl?.label}</span>
              <span className="td-pill purple">{tournament.format}</span>
              <span className="td-pill pink">{tournament.mode}</span>
              <span className="td-pill green">
                {tournament.rated ? "Rated" : "Unrated"}
              </span>
              {tournament.minRating > 0 && (
                <span className="td-pill pink">{tournament.minRating}+</span>
              )}
              <span className="td-pill cyan">
                {tournament.players.length}/{tournament.maxPlayers} players
              </span>
              <span className="td-pill purple">{tournament.status}</span>
              {tournament.currentRound > 0 && tournament.totalRounds > 0 && (
                <span className="td-pill cyan">
                  Round {tournament.currentRound}/{tournament.totalRounds}
                </span>
              )}
            </div>
            {tournament.description && (
              <p className="td-desc">{tournament.description}</p>
            )}

            <div className="td-actions">
              {tournament.status === "upcoming" && !isJoined && (
                <button
                  className="td-btn td-btn-primary"
                  onClick={handleJoin}
                  disabled={busy}
                >
                  {busy ? "..." : "Join Tournament"}
                </button>
              )}
              {tournament.status === "upcoming" && isJoined && (
                <button
                  className="td-btn td-btn-outline"
                  onClick={handleLeave}
                  disabled={busy}
                >
                  {busy ? "..." : "Leave"}
                </button>
              )}
              {(isCreator || isAdmin) && tournament.status === "upcoming" && (
                <>
                  <button
                    className="td-btn td-btn-primary"
                    onClick={handleForceStart}
                    disabled={busy || tournament.players.length < 2}
                  >
                    Force Start
                  </button>
                  <button
                    className="td-btn td-btn-danger"
                    onClick={handleCancel}
                    disabled={busy}
                  >
                    Cancel Tournament
                  </button>
                </>
              )}
              <ShareButton tournamentId={id} />
            </div>

            {actionError && <div className="td-error">{actionError}</div>}
          </div>

          {/* ✅ 1-minute intermission countdown */}
          {tournament.nextRoundStartsAt && tournament.status === "ongoing" && (
            <CountdownBanner
              startsAt={tournament.nextRoundStartsAt}
              nextRound={(tournament.currentRound || 1) + 1}
            />
          )}

          {podium && podium.first && (
            <div className="td-panel">
              <div className="td-panel-title">Podium</div>
              <div className="td-podium">
                <div className="td-podium-card">
                  {podium.second && (
                    <div className="td-medal">
                      <span className="td-medal-icon">🥈</span>
                      <span className="td-medal-name">{podium.secondUsername}</span>
                      <span className="td-medal-place">2nd</span>
                    </div>
                  )}
                  {podium.first && (
                    <div className="td-medal">
                      <span className="td-medal-icon">🥇</span>
                      <span className="td-medal-name">{podium.firstUsername}</span>
                      <span className="td-medal-place">1st</span>
                    </div>
                  )}
                  {podium.third && (
                    <div className="td-medal">
                      <span className="td-medal-icon">🥉</span>
                      <span className="td-medal-name">{podium.thirdUsername}</span>
                      <span className="td-medal-place">3rd</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="td-grid">
            <div>
              {currentRound && currentRound.matches?.length > 0 && (
                <div className="td-panel" style={{ marginBottom: 16 }}>
                  <div className="td-panel-title">
                    Round {currentRound.round} Matches
                  </div>

                  {roundProgress && (
                    <div className="td-round-progress">
                      <span>
                        {roundProgress.done}/{roundProgress.total} complete
                      </span>
                      <div className="td-round-progress-bar">
                        <div
                          className="td-round-progress-fill"
                          style={{
                            width: `${(roundProgress.done / roundProgress.total) * 100}%`,
                          }}
                        />
                      </div>
                      {roundProgress.allDone && tournament.currentRound < tournament.totalRounds && (
                        <span style={{ color: "#ffd700" }}>
                          Round complete — intermission
                        </span>
                      )}
                    </div>
                  )}

                  {currentRound.matches.map((m) => {
                    const isMe =
                      String(m.white) === String(userId) ||
                      String(m.black) === String(userId);
                    let cls = "pending";
                    if (m.status === "completed") {
                      if (m.winner === "draw") cls = "pending";
                      else if (m.winner === "white")
                        cls = String(m.white) === String(userId) ? "win" : "lose";
                      else if (m.winner === "black")
                        cls = String(m.black) === String(userId) ? "win" : "lose";
                    }
                    const yourLive = isMe && (m.status === "ready" || m.status === "in_progress");
                    return (
                      <div
                        key={m.matchId}
                        className={`td-match ${isMe ? cls : ""} ${yourLive ? "your-match" : ""}`}
                      >
                        <div className="td-match-side">
                          <span>{m.whiteUsername}</span>
                          {m.status === "bye" && (
                            <span style={{ color: "#7d8ba8", marginLeft: 8, fontSize: 10 }}>
                              BYE
                            </span>
                          )}
                        </div>
                        <div className="td-match-vs">VS</div>
                        <div className="td-match-side" style={{ textAlign: "right" }}>
                          <span>{m.blackUsername}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="td-panel">
                <div className="td-panel-title">Standings</div>
                {standings.length === 0 ? (
                  <div className="td-empty">No standings yet.</div>
                ) : (
                  <table className="td-standings-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Player</th>
                        <th>Pts</th>
                        <th>Buch</th>
                      </tr>
                    </thead>
                    <tbody>
                      {standings.map((s) => {
                        const isMe = String(s.user) === String(userId);
                        const rankCls = s.rank === 1 ? "gold" : s.rank === 2 ? "silver" : s.rank === 3 ? "bronze" : "";
                        return (
                          <tr key={s.user} className={isMe ? "me" : ""}>
                            <td className={`td-rank ${rankCls}`}>{s.rank}</td>
                            <td>{s.username}</td>
                            <td>{s.points}</td>
                            <td>{s.buchholz?.toFixed?.(1) ?? s.buchholz}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            <div className="td-panel">
              <div className="td-panel-title">Players ({tournament.players.length})</div>
              {tournament.players.map((p) => (
                <div
                  key={p.user}
                  style={{
                    display: "flex", justifyContent: "space-between",
                    padding: "8px 0",
                    borderBottom: "1px solid rgba(0,229,255,.08)",
                    fontFamily: "'Chakra Petch', sans-serif",
                    fontSize: 12.5,
                  }}
                >
                  <span>{p.username}</span>
                  <span style={{ color: "#7d8ba8" }}>{p.ratingAtEntry}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {activeMatch && (
          <div className="td-matchready-banner">
            <div className="td-matchready-card">
              <h2>Match Ready!</h2>
              <p>
                Round {activeMatch.round} vs {activeMatch.opponent?.username || "Opponent"}
              </p>
              <button onClick={handleEnterMatch}>⚔ Enter Match</button>
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default TournamentDetail;
