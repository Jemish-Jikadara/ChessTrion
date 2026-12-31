import { useCallback, useEffect, useRef, useState } from "react";
import { Chess } from "../lib/chessjs";
import api from "../api/axios";
import { playChessMoveSound } from "./useChessGame";

/**
 * State machine for unlimited puzzle solving.
 * States: loading | ready | failed | solved
 */
export default function usePuzzle({ moveSoundsEnabled = true } = {}) {
  const chessRef = useRef(null);
  const timers = useRef([]);
  const requestId = useRef(0);
  const [puzzle, setPuzzle] = useState(null);
  const [fen, setFen] = useState(null);
  const [state, setState] = useState("loading");
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [legalMoves, setLegalMoves] = useState([]);
  const [lastMove, setLastMove] = useState(null);
  const [movesPlayed, setMovesPlayed] = useState([]);
  const [userRating, setUserRating] = useState(1200);
  const [userPeak, setUserPeak] = useState(1200);
  const [lastDelta, setLastDelta] = useState(null);
  const [solution, setSolution] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  const resetSelection = () => {
    setSelectedSquare(null);
    setLegalMoves([]);
  };

  // Plays a move on the board with sound and highlight
  const applyMove = (move) => {
    const result = chessRef.current.move(move);
    if (!result) return null;
    playChessMoveSound(result, moveSoundsEnabled);
    setLastMove({ from: result.from, to: result.to });
    setFen(chessRef.current.fen());
    return result;
  };

  const loadNext = useCallback(async () => {
    clearTimers();
    const myRequest = ++requestId.current;
    chessRef.current = null;
    setState("loading");
    setBusy(false);
    setFen(null);
    setPuzzle(null);
    setError(null);
    setSolution(null);
    setLastDelta(null);
    setMovesPlayed([]);
    setLastMove(null);
    resetSelection();

    try {
      const res = await api.get("/api/puzzles/next");
      if (myRequest !== requestId.current) return;
      const p = res.data.puzzle;
      setPuzzle(p);
      setUserRating(res.data.userPuzzleRating ?? 1200);
      setUserPeak(res.data.userPuzzlePeak ?? 1200);

      chessRef.current = new Chess(p.fen);
      setFen(p.prevFen); // position before the opponent's move
      setBusy(true);
      setState("ready");
      later(() => {
        setFen(p.fen); // opponent's move
        setLastMove(p.setupMove);
        setBusy(false);
      }, 600);
    } catch (err) {
      if (myRequest !== requestId.current) return;
      console.error("loadNext puzzle error:", err);
      setError(err?.response?.data?.message || "Failed to load puzzle.");
      setState("failed");
    }
  }, []);

  // Shows the correct moves on the board, then loads the next puzzle
  const showSolution = (moves = []) => {
    moves.forEach((m, i) => {
      later(() => {
        applyMove({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
      }, 900 * (i + 1));
    });
    later(loadNext, 900 * moves.length + 4000);
  };

  const applyResult = (data) => {
    setSolution(data.solution || null);
    setLastDelta(data.delta ?? null);
    if (data.ratingAfter != null) setUserRating(data.ratingAfter);
    if (data.peak != null) setUserPeak(data.peak);
  };

  const handleSquareClick = useCallback((squareName) => {
    if (state !== "ready" || busy || !chessRef.current) return;
    const g = chessRef.current;
    const myColor = puzzle?.solverColor;
    if (g.turn() !== myColor) return;

    const piece = g.get(squareName);

    if (!selectedSquare) {
      if (!piece || piece.color !== myColor) return;
      setSelectedSquare(squareName);
      setLegalMoves(g.moves({ square: squareName, verbose: true }));
      return;
    }

    if (selectedSquare === squareName) {
      resetSelection();
      return;
    }

    const moves = g.moves({ square: selectedSquare, verbose: true });
    const target = moves.find((m) => m.to === squareName);

    if (!target) {
      if (piece && piece.color === myColor) {
        setSelectedSquare(squareName);
        setLegalMoves(g.moves({ square: squareName, verbose: true }));
      } else {
        resetSelection();
      }
      return;
    }

    const promotion = target.promotion ? "q" : undefined;
    const uci = selectedSquare + squareName + (promotion || "");
    const moveObj = applyMove({ from: selectedSquare, to: squareName, promotion });
    resetSelection();
    if (!moveObj) return;

    const myRequest = requestId.current;
    setMovesPlayed([...movesPlayed, uci]);
    setError(null);
    setBusy(true);

    const undoMyMove = () => {
      chessRef.current.undo();
      setFen(chessRef.current.fen());
      setLastMove(null);
    };

    api
      .post(`/api/puzzles/${puzzle.id}/move`, { uci, movesPlayed })
      .then((res) => {
        if (myRequest !== requestId.current) return;
        const data = res.data;

        if (!data.correct) {
          setState("failed");
          applyResult(data);
          undoMyMove();
          showSolution(data.solutionMoves);
        } else if (data.solved) {
          setState("solved");
          applyResult(data);
          later(loadNext, 2000);
        } else if (data.reply) {
          later(() => {
            applyMove({
              from: data.reply.from,
              to: data.reply.to,
              promotion: data.reply.promotion || undefined,
            });
            setBusy(false);
          }, 500);
          return;
        }
        setBusy(false);
      })
      .catch((err) => {
        if (myRequest !== requestId.current) return;
        console.error("submitMove error:", err);
        undoMyMove();
        setMovesPlayed(movesPlayed);
        setError(err?.response?.data?.message || "Move failed.");
        setBusy(false);
      });
  }, [state, busy, puzzle, selectedSquare, movesPlayed, moveSoundsEnabled, loadNext]);

  const handleDragStart = useCallback((event, squareName, piece) => {
    if (state !== "ready" || busy || !chessRef.current || !piece ||
        piece.color !== puzzle?.solverColor) {
      event.preventDefault();
      return;
    }
    setSelectedSquare(squareName);
    setLegalMoves(chessRef.current.moves({ square: squareName, verbose: true }));
    event.dataTransfer.setData("text/plain", squareName);
    event.dataTransfer.effectAllowed = "move";
  }, [state, busy, puzzle]);

  const handleDrop = useCallback((event, targetSquare) => {
    event.preventDefault();
    if (state !== "ready" || busy || !selectedSquare) return;
    handleSquareClick(targetSquare);
  }, [state, busy, selectedSquare, handleSquareClick]);

  const giveUp = useCallback(async () => {
    if (!puzzle || busy || state !== "ready") return;
    const myRequest = requestId.current;
    setBusy(true);
    resetSelection();
    try {
      const res = await api.post(`/api/puzzles/${puzzle.id}/give-up`, { movesPlayed });
      if (myRequest !== requestId.current) return;
      setState("failed");
      applyResult(res.data);
      showSolution(res.data.solutionMoves);
    } catch (err) {
      console.error("giveUp error:", err);
    } finally {
      if (myRequest === requestId.current) setBusy(false);
    }
  }, [puzzle, busy, state, movesPlayed, moveSoundsEnabled, loadNext]);

  return {
    puzzle,
    fen,
    state,
    selectedSquare,
    legalMoves,
    lastMove,
    movesPlayed,
    userRating,
    userPeak,
    lastDelta,
    solution,
    error,
    busy,
    loadNext,
    handleSquareClick,
    handleDragStart,
    handleDrop,
    giveUp,
  };
}