import { useEffect, useMemo, useState, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../api/axios';
import { Chess } from '../lib/chessjs';

const QUALITY = [
  { id: 'brilliant', label: 'Brilliant', symbol: '!!', color: '#21d6b3' },
  { id: 'great', label: 'Great', symbol: '!', color: '#75b9ff' },
  { id: 'best', label: 'Best', symbol: '★', color: '#a8ec55' },
  { id: 'excellent', label: 'Excellent', symbol: '👍', color: '#92d451' },
  { id: 'good', label: 'Good', symbol: '✓', color: '#b7e88b' },
  { id: 'book', label: 'Book', symbol: '▤', color: '#daa979' },
  { id: 'inaccuracy', label: 'Inaccuracy', symbol: '?!', color: '#ffd23f' },
  { id: 'mistake', label: 'Mistake', symbol: '?', color: '#ff9d55' },
  { id: 'miss', label: 'Miss', symbol: '×', color: '#ff727d' },
  { id: 'blunder', label: 'Blunder', symbol: '??', color: '#ff4949' },
];

const QUALITY_BY_ID = Object.fromEntries(QUALITY.map((item) => [item.id, item]));

// ... keep all your existing `reviewStyles` string unchanged ...
const reviewStyles = `
  .review-page {
    min-height: 100vh;
    padding: 30px 20px 72px;
    color: #e8f4ff;
    background:
      radial-gradient(700px 360px at 10% 0%, rgba(0,229,255,.12), transparent 62%),
      radial-gradient(620px 360px at 96% 4%, rgba(255,45,149,.09), transparent 62%),
      #050510;
    font-family: Inter, system-ui, sans-serif;
  }
  .review-page, .review-page * { box-sizing: border-box; }
  .review-wrap { width: min(1000px, 100%); margin: 0 auto; }
  .review-header {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 12px;
    margin-bottom: 22px;
  }
  .review-header h1 {
    margin: 0;
    color: #fff;
    font-family: Orbitron, system-ui, sans-serif;
    font-size: clamp(19px, 4vw, 28px);
    letter-spacing: .04em;
    text-align: center;
    text-transform: uppercase;
  }
  .review-back, .review-replay {
    color: #a8f8ff;
    font-family: 'Chakra Petch', system-ui, sans-serif;
    font-size: 13px;
    font-weight: 700;
    text-decoration: none;
  }
  .review-replay { justify-self: end; }
  .review-back:hover, .review-replay:hover { color: #fff; }
  .review-card {
    margin-bottom: 18px;
    padding: clamp(15px, 3vw, 24px);
    border: 1px solid rgba(0,229,255,.2);
    border-radius: 12px;
    background: linear-gradient(145deg, rgba(13,16,34,.97), rgba(8,8,26,.96));
    box-shadow: 0 0 28px rgba(0,229,255,.06), inset 0 0 28px rgba(0,229,255,.025);
  }
  .review-callout {
    margin: 0 0 18px;
    padding: 16px 18px;
    border: 1px solid rgba(0,229,255,.2);
    border-radius: 9px;
    color: #e8f4ff;
    background: rgba(0,229,255,.07);
    font-family: 'Chakra Petch', system-ui, sans-serif;
    font-size: clamp(15px, 2.5vw, 18px);
    font-weight: 600;
    text-align: center;
  }
  .review-chart {
    display: block;
    width: 100%;
    height: auto;
    border: 1px solid rgba(0,229,255,.13);
    border-radius: 8px;
    background: linear-gradient(180deg, #121528, #090b18);
  }
  .review-chart-empty {
    display: grid;
    min-height: 145px;
    place-items: center;
    border: 1px dashed rgba(0,229,255,.18);
    border-radius: 8px;
    color: #91a0b9;
    text-align: center;
  }
  .review-players, .review-accuracy {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 120px minmax(0, 1fr);
    align-items: center;
    gap: 12px;
    margin-top: 18px;
    text-align: center;
  }
  .review-player {
    overflow: hidden;
    color: #fff;
    font-family: 'Chakra Petch', system-ui, sans-serif;
    font-weight: 700;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .review-center-label {
    color: #8794ad;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: .12em;
    text-transform: uppercase;
  }
  .review-accuracy-value {
    padding: 10px 6px;
    border: 1px solid rgba(0,229,255,.22);
    border-radius: 7px;
    color: #a8f8ff;
    background: rgba(0,229,255,.08);
    font-family: Orbitron, system-ui, sans-serif;
    font-size: 22px;
    font-weight: 800;
  }
  .review-accuracy-value:last-child {
    border-color: rgba(255,45,149,.22);
    color: #ff9ecb;
    background: rgba(255,45,149,.07);
  }
  .review-meta {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px 18px;
    margin: 14px 0 0;
    color: #8391aa;
    font-size: 12px;
  }
  .review-section-title {
    margin: 0 0 15px;
    color: #fff;
    font-family: Orbitron, system-ui, sans-serif;
    font-size: 16px;
    letter-spacing: .06em;
    text-transform: uppercase;
  }
  .quality-head, .quality-row {
    display: grid;
    grid-template-columns: minmax(105px, 1fr) minmax(35px, 54px) minmax(44px, 110px) minmax(35px, 54px);
    align-items: center;
    gap: 9px;
  }
  .quality-head {
    padding: 0 10px 8px;
    color: #8290a9;
    font-size: 9px;
    font-weight: 700;
    letter-spacing: .12em;
    text-align: center;
    text-transform: uppercase;
  }
  .quality-head span:first-child { text-align: left; }
  .quality-row {
    min-height: 40px;
    padding: 5px 10px;
    border-top: 1px solid rgba(255,255,255,.055);
  }
  .quality-name {
    color: #dce7f6;
    font-family: 'Chakra Petch', system-ui, sans-serif;
    font-size: 13px;
    font-weight: 700;
  }
  .quality-count { color: #e8f4ff; font-size: 16px; font-weight: 800; text-align: center; }
  .quality-symbol {
    display: grid;
    width: 27px;
    height: 27px;
    place-items: center;
    justify-self: center;
    border: 1px solid currentColor;
    border-radius: 50%;
    background: color-mix(in srgb, currentColor 16%, transparent);
    font-size: 13px;
    font-weight: 900;
  }
  .review-note { margin: 6px 0; color: #91a0b9; font-size: 13px; line-height: 1.55; }
  .review-progress { width: min(360px, 90%); height: 8px; margin: 15px auto 8px; overflow: hidden; border-radius: 99px; background: #171b2e; }
  .review-progress span { display: block; height: 100%; background: linear-gradient(90deg, #00e5ff, #ff2d95); transition: width .2s ease; }
  .review-start {
    width: 100%;
    padding: 17px;
    border: 1px solid rgba(182,255,60,.5);
    border-radius: 9px;
    color: #071005;
    background: linear-gradient(180deg, #c0ff58, #79c92e);
    box-shadow: 0 0 20px rgba(182,255,60,.15);
    cursor: pointer;
    font-family: Orbitron, system-ui, sans-serif;
    font-size: 17px;
    font-weight: 900;
    letter-spacing: .05em;
    text-transform: uppercase;
  }
  .review-start:disabled { opacity: .48; cursor: not-allowed; }
  .review-step-layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(270px, .82fr);
    gap: 16px;
    margin-top: 18px;
  }
  .review-board {
    display: grid;
    width: 100%;
    max-width: 540px;
    grid-template-columns: repeat(8, minmax(0, 1fr));
    grid-template-rows: repeat(8, minmax(0, 1fr));
    overflow: hidden;
    aspect-ratio: 1;
    margin: 0 auto;
    border: 1px solid rgba(0,229,255,.25);
    border-radius: 8px;
  }
  .review-square {
    position: relative;
    display: grid;
    min-width: 0;
    min-height: 0;
    aspect-ratio: 1;
    overflow: hidden;
    place-items: center;
  }
  .review-square img { width: 84%; height: 84%; object-fit: contain; }
  .review-piece-symbol {
    position: absolute;
    z-index: 2;
    top: 2px;
    right: 2px;
    display: grid;
    width: min(22px, 48%);
    aspect-ratio: 1;
    place-items: center;
    border: 1px solid currentColor;
    border-radius: 50%;
    background: rgba(5,5,16,.94);
    box-shadow: 0 0 8px currentColor;
    font-size: clamp(7px, 2vw, 10px);
    font-weight: 900;
    line-height: 1;
    pointer-events: none;
  }
  .review-step-toolbar { display: flex; justify-content: space-between; gap: 9px; margin-top: 12px; }
  .review-step-toolbar button, .review-move-list button {
    padding: 9px 11px;
    border: 1px solid rgba(0,229,255,.22);
    border-radius: 6px;
    color: #e8f4ff;
    background: rgba(0,229,255,.06);
    cursor: pointer;
    font: inherit;
    font-size: 12px;
  }
  .review-step-toolbar button:hover, .review-move-list button:hover { border-color: #00e5ff; }
  .review-step-toolbar button:disabled { opacity: .42; cursor: not-allowed; }
  .review-step-label { color: #8b9ab2; font-size: 11px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
  .review-move-title { display: flex; align-items: center; gap: 10px; margin: 8px 0 14px; color: #fff; font-size: 20px; }
  .review-move-symbol {
    display: grid;
    width: 36px;
    height: 36px;
    flex: 0 0 36px;
    place-items: center;
    border: 1px solid currentColor;
    border-radius: 50%;
    background: color-mix(in srgb, currentColor 15%, transparent);
    font-size: 16px;
    font-weight: 900;
  }
  .review-engine-line {
    margin: 10px 0;
    padding: 11px;
    border-left: 2px solid #00e5ff;
    color: #b7c8df;
    background: rgba(0,229,255,.055);
    font-size: 13px;
  }
  .review-engine-line strong { color: #a8f8ff; }
  .review-move-list { display: grid; max-height: 370px; gap: 6px; overflow: auto; margin-top: 14px; }
  .review-move-list button { display: flex; justify-content: space-between; align-items: center; gap: 10px; text-align: left; }
  .review-move-list button.active { border-color: #00e5ff; background: rgba(0,229,255,.13); }
  .review-mini-symbol { color: #a8f8ff; font-weight: 900; }
  .review-state { padding: 60px 20px; color: #a8f8ff; text-align: center; }
  .review-error { color: #ff9ecb; }
  @media (max-width: 680px) {
    .review-page { padding: 20px 12px 52px; }
    .review-header { grid-template-columns: 1fr auto 1fr; gap: 6px; margin-bottom: 16px; }
    .review-back, .review-replay { font-size: 11px; }
    .review-players, .review-accuracy { grid-template-columns: minmax(0, 1fr) 62px minmax(0, 1fr); gap: 6px; }
    .review-player { font-size: 11px; }
    .review-center-label { font-size: 8px; letter-spacing: .06em; }
    .review-accuracy-value { padding: 9px 3px; font-size: 18px; }
    .quality-head, .quality-row { grid-template-columns: minmax(82px, 1fr) 32px 32px 32px; gap: 5px; padding-left: 4px; padding-right: 4px; }
    .quality-name { font-size: 11px; }
    .quality-symbol { width: 24px; height: 24px; font-size: 11px; }
    .quality-count { font-size: 14px; }
    .review-step-layout { grid-template-columns: 1fr; }
    .review-move-list { max-height: 250px; }
  }
`;

const GameReview = () => {
  const { id } = useParams();
  const [game, setGame] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [analysis, setAnalysis] = useState({ status: 'pending', evaluations: [], moves: [], progress: 0, error: '' });
  const [reviewStarted, setReviewStarted] = useState(false);
  const [selectedPly, setSelectedPly] = useState(0);
  const pollRef = useRef(null);

  useEffect(() => {
    let active = true;
    api.get(`/api/games/${id}`)
      .then(({ data }) => { if (active) setGame(data.game); })
      .catch(() => { if (active) setLoadError('Unable to load this game. Please return to your profile and try again.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    if (!game) return undefined;
    let active = true;

    const startReview = async () => {
      try {
        const res = await api.post(`/api/games/${id}/review`);
        const rv = res.data.review;
        if (!active) return;
        setAnalysis({
          status: rv.status,
          evaluations: rv.evaluations || [],
          moves: rv.moves || [],
          progress: rv.progress || 0,
          error: rv.error || '',
        });
        if (rv.status === 'ready') return;

        // Poll every 2s until done
        pollRef.current = setInterval(async () => {
          try {
            const r = await api.get(`/api/games/${id}/review`);
            const rv2 = r.data.review;
            if (!active) return;
            setAnalysis({
              status: rv2.status,
              evaluations: rv2.evaluations || [],
              moves: rv2.moves || [],
              progress: rv2.progress || 0,
              error: rv2.error || '',
            });
            if (rv2.status === 'ready' || rv2.status === 'error') {
              clearInterval(pollRef.current);
            }
          } catch (err) {
            console.error('review poll error', err);
          }
        }, 2000);
      } catch (err) {
        if (active) setAnalysis({ status: 'error', evaluations: [], moves: [], progress: 0, error: err?.response?.data?.message || 'Review failed to start.' });
      }
    };
    startReview();

    return () => {
      active = false;
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [game, id]);

  const { positions, moves } = useMemo(() => {
    if (!game) return { positions: [], moves: [] };
    const chess = new Chess();
    const positionHistory = [{ fen: chess.fen(), turn: chess.turn() }];
    const moveHistory = [];
    for (const savedMove of game.moves || []) {
      const san = typeof savedMove === 'string' ? savedMove : savedMove?.san;
      if (!san) continue;
      try {
        const move = chess.move(san);
        if (!move) break;
        moveHistory.push(move);
        positionHistory.push({ fen: chess.fen(), turn: chess.turn() });
      } catch { break; }
    }
    return { positions: positionHistory, moves: moveHistory };
  }, [game]);

  // Use server-returned move reviews directly
  const moveReviews = useMemo(() => {
    if (analysis.status !== 'ready') return [];
    return analysis.moves.map((m, index) => {
      const move = moves[index] || {};
      return {
        ...move,
        san: m.san,
        color: m.color,
        ply: m.ply,
        loss: m.loss,
        bestMove: m.bestMove,
        category: m.category,
      };
    });
  }, [analysis, moves]);

  const playerStats = useMemo(() => {
    const createSideStats = () => ({
      losses: [],
      counts: Object.fromEntries(QUALITY.map(({ id: category }) => [category, 0])),
    });
    const sides = { w: createSideStats(), b: createSideStats() };
    for (const move of moveReviews) {
      sides[move.color].losses.push(move.loss);
      sides[move.color].counts[move.category] += 1;
    }
    const accuracy = (losses) => losses.length
      ? Math.round(losses.reduce((sum, loss) => sum + Math.max(0, 100 - Math.sqrt(loss) * 3), 0) / losses.length * 10) / 10
      : 0;
    return {
      white: { ...sides.w, accuracy: accuracy(sides.w.losses) },
      black: { ...sides.b, accuracy: accuracy(sides.b.losses) },
    };
  }, [moveReviews]);

  const chartPoints = useMemo(() => {
    if (analysis.status !== 'ready' || !analysis.evaluations.length) return '';
    const last = analysis.evaluations.length - 1;
    return analysis.evaluations.map((evaluation, index) => {
      const whiteScore = evaluation.scoreCp * (index % 2 === 0 ? 1 : -1);
      const bounded = Math.max(-800, Math.min(800, whiteScore));
      const x = last === 0 ? 0 : (index / last) * 600;
      const y = 70 - (bounded / 800) * 62;
      return `${x},${y}`;
    }).join(' ');
  }, [analysis]);

  const selectedMove = moveReviews[selectedPly];
  const selectedFen = selectedMove ? positions[selectedPly + 1]?.fen : positions[0]?.fen;
  const board = useMemo(() => {
    if (!selectedFen) return null;
    const chess = new Chess();
    chess.load(selectedFen);
    return chess.board();
  }, [selectedFen]);
  const bestMoveText = useMemo(() => {
    if (!selectedMove?.bestMove) return 'No engine continuation';
    const chess = new Chess(positions[selectedPly].fen);
    const uci = selectedMove.bestMove;
    const suggested = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' });
    return suggested?.san || uci;
  }, [positions, selectedMove, selectedPly]);

  if (loading) {
    return <main className="review-page"><style>{reviewStyles}</style><p className="review-state">Loading game review…</p></main>;
  }
  if (loadError || !game) {
    return (<main className="review-page"><style>{reviewStyles}</style><div className="review-state review-error"><p>{loadError || 'Game not found.'}</p><Link className="review-back" to="/profile">← Back to profile</Link></div></main>);
  }

  const date = new Date(game.createdAt);
  const dateLabel = Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString();
  const winnerName = game.winner === 'white' ? game.whitePlayer : game.winner === 'black' ? game.blackPlayer : '';
  const selectedQuality = selectedMove ? QUALITY_BY_ID[selectedMove.category] : null;
  const summary = game.winner === 'draw'
    ? 'A drawn match. Review the key decisions and turning points.'
    : `${winnerName} won. Step through the moves to see where the game turned.`;
  const resultsReady = analysis.status === 'ready' && moveReviews.length > 0;

  return (
    <main className="review-page">
      <style>{reviewStyles}</style>
      <div className="review-wrap">
        <header className="review-header">
          <Link className="review-back" to="/profile">← Back</Link>
          <h1>Game Review</h1>
          <Link className="review-replay" to={`/game/${id}`}>View replay ↗</Link>
        </header>

        <section className="review-card" aria-label="Game review summary">
          <p className="review-callout">{summary}</p>
          {analysis.status === 'pending' || analysis.status === 'running' ? (
            <div className="review-chart-empty">
              <div>
                <strong>Analyzing with Stockfish (depth 18)…</strong>
                <div className="review-progress"><span style={{ width: `${analysis.progress}%` }} /></div>
                <small>{analysis.progress}% complete — this can take 30–90 seconds</small>
              </div>
            </div>
          ) : analysis.status === 'error' ? (
            <div className="review-chart-empty review-error" role="alert">{analysis.error || 'Analysis failed.'}</div>
          ) : chartPoints ? (
            <svg className="review-chart" viewBox="0 0 600 140" role="img" aria-label="Position evaluation graph">
              <line x1="0" y1="70" x2="600" y2="70" stroke="rgba(168,248,255,.3)" strokeWidth="1" />
              <polyline points={chartPoints} fill="none" stroke="#00e5ff" strokeWidth="3" strokeLinejoin="round" />
              {analysis.evaluations.map((evaluation, index) => {
                const whiteScore = evaluation.scoreCp * (index % 2 === 0 ? 1 : -1);
                const bounded = Math.max(-800, Math.min(800, whiteScore));
                const cx = analysis.evaluations.length === 1 ? 0 : index / (analysis.evaluations.length - 1) * 600;
                const cy = 70 - bounded / 800 * 62;
                return <circle key={index} cx={cx} cy={cy} r="3" fill={index % 2 ? '#ff2d95' : '#b6ff3c'} />;
              })}
            </svg>
          ) : (
            <div className="review-chart-empty">No saved move history is available for analysis.</div>
          )}

          <div className="review-players">
            <span className="review-player">{game.whitePlayer}</span>
            <span className="review-center-label">Players</span>
            <span className="review-player">{game.blackPlayer}</span>
          </div>
          <div className="review-accuracy">
            <span className="review-accuracy-value">{resultsReady ? `${playerStats.white.accuracy}%` : '—'}</span>
            <span className="review-center-label">Est. accuracy</span>
            <span className="review-accuracy-value">{resultsReady ? `${playerStats.black.accuracy}%` : '—'}</span>
          </div>
          <p className="review-meta">
            <span>{game.timeMode} {game.timeControl}</span>
            <span>{moves.length} moves</span>
            {dateLabel && <span>{dateLabel}</span>}
          </p>
        </section>

        <section className="review-card" aria-label="Move quality breakdown">
          <h2 className="review-section-title">Move quality</h2>
          {resultsReady ? (
            <>
              <div className="quality-head">
                <span>Quality</span><span>White</span><span>Symbol</span><span>Black</span>
              </div>
              {QUALITY.map(({ id: category, label, symbol, color }) => (
                <div className="quality-row" key={category}>
                  <span className="quality-name" style={{ color }}>{label}</span>
                  <span className="quality-count">{playerStats.white.counts[category]}</span>
                  <span className="quality-symbol" style={{ color }} aria-label={label}>{symbol}</span>
                  <span className="quality-count">{playerStats.black.counts[category]}</span>
                </div>
              ))}
            </>
          ) : (
            <p className="review-note">
              {analysis.error || (moves.length ? 'Move quality will appear when analysis finishes.' : 'No moves were saved for this game.')}
            </p>
          )}
        </section>

        <button className="review-start" type="button" disabled={!resultsReady}
          onClick={() => { setSelectedPly(0); setReviewStarted(true); }}>
          Start Review
        </button>

        {reviewStarted && selectedMove && (
          <section className="review-step-layout" aria-label="Step-by-step move review">
            <div className="review-card">
              <div className="review-board">
                {board?.flatMap((rank, row) => rank.map((piece, col) => {
                  const square = `${'abcdefgh'[col]}${8 - row}`;
                  const move = moves[selectedPly];
                  const highlighted = square === move.from || square === move.to;
                  const lightSquare = (row + col) % 2 === 0;
                  const names = { p: 'pawn', r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king' };
                  return (
                    <div className="review-square" key={square}
                      style={{ background: highlighted ? (lightSquare ? 'rgba(0,229,255,.65)' : '#087f91') : (lightSquare ? '#d9e3ed' : '#52718d') }}>
                      {piece && <img src={`/images/pieces/${piece.color === 'w' ? 'white' : 'black'}-${names[piece.type]}.png`} alt="" draggable={false} />}
                      {square === move.to && selectedQuality && (
                        <span className="review-piece-symbol" style={{ color: selectedQuality.color }}
                          role="img" aria-label={`${selectedQuality.label} move`}>{selectedQuality.symbol}</span>
                      )}
                    </div>
                  );
                }))}
              </div>
              <div className="review-step-toolbar">
                <button type="button" disabled={selectedPly === 0} onClick={() => setSelectedPly((ply) => ply - 1)}>← Previous</button>
                <span className="review-step-label">{selectedPly + 1} / {moveReviews.length}</span>
                <button type="button" disabled={selectedPly >= moveReviews.length - 1} onClick={() => setSelectedPly((ply) => ply + 1)}>Next →</button>
              </div>
            </div>
            <div className="review-card">
              <span className="review-step-label">Move {selectedPly + 1} · {QUALITY_BY_ID[selectedMove.category].label}</span>
              <h2 className="review-move-title">
                <span className="review-move-symbol" style={{ color: QUALITY_BY_ID[selectedMove.category].color }}
                  aria-label={QUALITY_BY_ID[selectedMove.category].label}>{QUALITY_BY_ID[selectedMove.category].symbol}</span>
                <span>{Math.floor(selectedPly / 2) + 1}{selectedMove.color === 'w' ? '.' : '...'} {selectedMove.san}</span>
              </h2>
              <p className="review-note">
                {selectedMove.color === 'w' ? game.whitePlayer : game.blackPlayer} played this move.
                Estimated loss: {Math.round(selectedMove.loss)} cp.
              </p>
              <p className="review-engine-line">Engine suggestion: <strong>{bestMoveText}</strong></p>
              <div className="review-move-list">
                {moveReviews.map((move, index) => (
                  <button className={index === selectedPly ? 'active' : ''} key={`${move.from}-${move.to}-${index}`}
                    type="button" onClick={() => setSelectedPly(index)}
                    aria-current={index === selectedPly ? 'step' : undefined}>
                    <span>{Math.floor(index / 2) + 1}{move.color === 'w' ? '.' : '...'} {move.san}</span>
                    <span className="review-mini-symbol" style={{ color: QUALITY_BY_ID[move.category].color }}>
                      {QUALITY_BY_ID[move.category].symbol}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
};

export default GameReview;