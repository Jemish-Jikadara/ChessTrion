import { useEffect, useMemo } from "react";
import { useAuth } from "../context/AuthContext";
import ChessBoard from "../components/ChessBoard";
import usePuzzle from "../hooks/usePuzzle";
import { Chess } from "../lib/chessjs";

const Puzzles = () => {
  const { user } = useAuth();
  const prefKey = (name) =>
    `chesstrion:${user?.id || user?._id || "guest"}:${name}`;
  const savedSoundPreference = localStorage.getItem(prefKey("moveSoundsEnabled"));

  const puzzle = usePuzzle({
    moveSoundsEnabled:
      savedSoundPreference === null
        ? user?.moveSoundsEnabled !== false
        : savedSoundPreference === "true",
  });

  useEffect(() => {
    puzzle.loadNext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const board = useMemo(
    () => (puzzle.fen ? new Chess(puzzle.fen).board() : null),
    [puzzle.fen]
  );
  // If board is null while loading, render empty shell
  const orientation = puzzle.puzzle?.solverColor || "w";
  const disabled = puzzle.state !== "ready" || puzzle.busy;

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=Orbitron:wght@500;600;700;800;900&family=Inter:wght@400;500;600;700&display=swap');

        .pz-page {
          background:#050510;
          min-height:100vh;
          color:#e8f4ff;
          font-family:'Inter', system-ui, sans-serif;
          padding:40px 24px 80px;
        }

        .pz-layout {
          max-width:1020px;
          margin:0 auto;
          display:grid;
          grid-template-columns:minmax(0, 560px) 320px;
          gap:22px;
        }

        @media (max-width: 900px) {
          .pz-layout { grid-template-columns:1fr; }
        }

        .pz-kicker {
          font-family:'Chakra Petch', sans-serif;
          font-size:11px;
          letter-spacing:.22em;
          text-transform:uppercase;
          color:#00e5ff;
          margin-bottom:12px;
          font-weight:700;
        }

        .pz-title {
          font-family:'Orbitron', sans-serif;
          font-size:clamp(1.6rem, 4vw, 2.4rem);
          font-weight:800;
          color:#fff;
          text-transform:uppercase;
          margin:0 0 8px;
          text-shadow:0 0 26px rgba(0,229,255,.3);
        }

        .pz-sub {
          color:#7d8ba8;
          margin:0 0 22px;
          font-size:14px;
        }

        .pz-board-shell {
          background:linear-gradient(180deg, rgba(0,229,255,.06), rgba(139,92,246,.03)), #08081a;
          border:1px solid rgba(0,229,255,.32);
          border-radius:8px;
          padding:20px;
          box-shadow:0 0 40px rgba(0,229,255,.18), inset 0 0 40px rgba(0,229,255,.04);
        }

        .pz-status-row {
          display:flex;
          justify-content:space-between;
          align-items:center;
          margin-bottom:12px;
        }

        .pz-state-badge {
          font-family:'Chakra Petch', sans-serif;
          font-size:11px;
          letter-spacing:.14em;
          text-transform:uppercase;
          padding:5px 12px;
          border-radius:4px;
          font-weight:700;
        }
        .pz-state-badge.ready { background:rgba(0,229,255,.1); color:#00e5ff; border:1px solid rgba(0,229,255,.4); }
        .pz-state-badge.solved { background:rgba(182,255,60,.1); color:#b6ff3c; border:1px solid rgba(182,255,60,.4); }
        .pz-state-badge.failed { background:rgba(255,45,149,.1); color:#ff6bb0; border:1px solid rgba(255,45,149,.4); }
        .pz-state-badge.loading { background:rgba(139,92,246,.12); color:#c4b5fd; border:1px solid rgba(139,92,246,.4); }

        .pz-board-wrap {
          width:100%;
          aspect-ratio:1;
          border-radius:8px;
          padding:2px;
          background:linear-gradient(135deg, rgba(0,229,255,.4), rgba(255,45,149,.25));
          box-shadow:0 0 30px rgba(0,229,255,.25);
        }

        .pz-actions {
          display:flex;
          gap:10px;
          margin-top:16px;
        }

        .pz-btn {
          flex:1;
          padding:13px;
          border-radius:4px;
          font-family:'Chakra Petch', sans-serif;
          font-size:12px;
          font-weight:700;
          letter-spacing:.14em;
          text-transform:uppercase;
          cursor:pointer;
          transition:all .25s ease;
          border:1px solid rgba(0,229,255,.3);
          background:rgba(0,229,255,.04);
          color:#00e5ff;
        }
        .pz-btn:hover { background:rgba(0,229,255,.12); box-shadow:0 0 18px rgba(0,229,255,.4); }
        .pz-btn.primary {
          background:linear-gradient(90deg, #00e5ff, #a8f8ff);
          border:none;
          color:#050510;
          box-shadow:0 0 20px rgba(0,229,255,.5), inset 0 0 10px rgba(255,255,255,.4);
        }
        .pz-btn.primary:hover {
          transform:translateY(-2px);
          box-shadow:0 0 30px rgba(0,229,255,.8), inset 0 0 12px rgba(255,255,255,.55);
        }
        .pz-btn:disabled { opacity:.4; cursor:not-allowed; }

        .pz-side {
          display:flex;
          flex-direction:column;
          gap:16px;
        }

        .pz-card {
          background:linear-gradient(180deg, rgba(0,229,255,.06), rgba(139,92,246,.03)), #08081a;
          border:1px solid rgba(0,229,255,.32);
          border-radius:8px;
          padding:20px;
          box-shadow:0 0 30px rgba(0,229,255,.15), inset 0 0 30px rgba(0,229,255,.04);
        }

        .pz-card-label {
          font-family:'Chakra Petch', sans-serif;
          font-size:10.5px;
          letter-spacing:.22em;
          text-transform:uppercase;
          color:#00e5ff;
          font-weight:700;
          margin-bottom:10px;
        }

        .pz-rating {
          font-family:'Orbitron', sans-serif;
          font-size:44px;
          font-weight:800;
          color:#fff;
          line-height:1;
          text-shadow:0 0 20px rgba(0,229,255,.4);
        }

        .pz-rating-peak {
          color:#7d8ba8;
          font-size:12px;
          margin-top:8px;
          font-family:'Chakra Petch', sans-serif;
          letter-spacing:.1em;
          text-transform:uppercase;
        }

        .pz-delta {
          margin-top:10px;
          font-family:'Chakra Petch', sans-serif;
          font-size:14px;
          font-weight:700;
          letter-spacing:.1em;
        }
        .pz-delta.up { color:#b6ff3c; }
        .pz-delta.down { color:#ff6bb0; }

        .pz-meta-row {
          display:flex;
          gap:8px;
          flex-wrap:wrap;
          margin-top:8px;
        }

        .pz-theme-chip {
          background:rgba(139,92,246,.12);
          border:1px solid rgba(139,92,246,.35);
          color:#c4b5fd;
          font-family:'Chakra Petch', sans-serif;
          font-size:10px;
          letter-spacing:.1em;
          text-transform:uppercase;
          padding:4px 8px;
          border-radius:4px;
          font-weight:600;
        }

        .pz-puzzle-rating {
          font-family:'Orbitron', sans-serif;
          font-size:20px;
          font-weight:800;
          color:#00e5ff;
          text-shadow:0 0 12px rgba(0,229,255,.6);
        }

        .pz-loading {
          color:#7d8ba8;
          font-family:'Chakra Petch', sans-serif;
          letter-spacing:.1em;
          text-transform:uppercase;
          font-size:12px;
          padding:40px 0;
          text-align:center;
        }
      `}</style>

      <div className="pz-page">
        <div className="pz-layout">
          <div>
            <div className="pz-kicker">[ ChessTrion Puzzle Mode ]</div>
            <h1 className="pz-title">Unlimited Puzzles</h1>
            <p className="pz-sub">
              Find the best move. One wrong move ends the puzzle and costs rating.
            </p>

            <div className="pz-board-shell">
              <div className="pz-status-row">
                <span style={{ fontFamily: "'Chakra Petch', sans-serif", fontSize: 12, letterSpacing: ".14em", textTransform: "uppercase", color: "#7d8ba8", fontWeight: 700 }}>
                  {puzzle.puzzle ? `Puzzle #${puzzle.puzzle.puzzleId}` : "Loading…"}
                </span>
                <span className={`pz-state-badge ${puzzle.state}`}>
                  {puzzle.state === "loading" && "Loading…"}
                  {puzzle.state === "ready" && (puzzle.puzzle?.solverColor === "w" ? "White to move" : "Black to move")}
                  {puzzle.state === "solved" && "Solved ✓"}
                  {puzzle.state === "failed" && "Failed ✕"}
                </span>
              </div>

              {puzzle.fen ? (
                <div className="pz-board-wrap">
                  <ChessBoard
                    board={board}
                    orientation={orientation}
                    selectedSquare={puzzle.selectedSquare}
                    legalMoves={puzzle.legalMoves}
                    lastMove={puzzle.lastMove}
                    theme={localStorage.getItem(prefKey("boardTheme")) || user?.boardTheme || "classic"}
                    pieceTheme={localStorage.getItem(prefKey("pieceStyle")) || user?.pieceStyle || "classic"}
                    disabled={disabled}
                    onSquareClick={puzzle.handleSquareClick}
                    onDragStart={puzzle.handleDragStart}
                    onDrop={puzzle.handleDrop}
                  />
                </div>
              ) : (
                <div className="pz-loading">Loading puzzle…</div>
              )}

              <div className="pz-actions">
                {puzzle.state === "ready" && (
                  <>
                    <button
                      type="button"
                      className="pz-btn"
                      onClick={puzzle.giveUp}
                      disabled={puzzle.busy}
                    >
                      Give Up
                    </button>
                    <button
                      type="button"
                      className="pz-btn"
                      onClick={puzzle.loadNext}
                      disabled={puzzle.busy}
                    >
                      Skip
                    </button>
                  </>
                )}
                {(puzzle.state === "solved" || puzzle.state === "failed") && (
                  <button
                    type="button"
                    className="pz-btn primary"
                    onClick={puzzle.loadNext}
                  >
                    Next Puzzle →
                  </button>
                )}
                {puzzle.state === "loading" && (
                  <button type="button" className="pz-btn" disabled>
                    Loading…
                  </button>
                )}
              </div>
            </div>
          </div>

          <aside className="pz-side">
            <div className="pz-card">
              <div className="pz-card-label">Your Puzzle Rating</div>
              <div className="pz-rating">{puzzle.userRating}</div>
              <div className="pz-rating-peak">Peak: {puzzle.userPeak}</div>
              {puzzle.lastDelta !== null && (
                <div className={`pz-delta ${puzzle.lastDelta >= 0 ? "up" : "down"}`}>
                  {puzzle.lastDelta >= 0 ? "+" : ""}
                  {puzzle.lastDelta} pts
                </div>
              )}
            </div>

            {puzzle.puzzle && (
              <div className="pz-card">
                <div className="pz-card-label">Puzzle Info</div>
                <div className="pz-puzzle-rating">Rating {puzzle.puzzle.rating}</div>
                {puzzle.puzzle.themes?.length > 0 && (
                  <div className="pz-meta-row">
                    {puzzle.puzzle.themes.slice(0, 6).map((t) => (
                      <span key={t} className="pz-theme-chip">{t}</span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(puzzle.state === "solved" || puzzle.state === "failed") && puzzle.solution && (
              <div className="pz-card">
                <div className="pz-card-label">Solution</div>
                <div style={{ fontFamily: "'Chakra Petch', sans-serif", fontSize: 14, color: "#fff", lineHeight: 1.9, letterSpacing: ".05em" }}>
                  {puzzle.solution.join(" → ")}
                </div>
              </div>
            )}

            {puzzle.error && (
              <div className="pz-card" style={{ borderColor: "rgba(255,45,149,.45)" }}>
                <div className="pz-card-label" style={{ color: "#ff6bb0" }}>Error</div>
                <div style={{ color: "#ff6bb0", fontSize: 13 }}>{puzzle.error}</div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </>
  );
};

export default Puzzles;