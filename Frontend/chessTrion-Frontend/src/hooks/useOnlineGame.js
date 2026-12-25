import { useCallback, useEffect, useRef, useState } from 'react';
import { Chess } from '../lib/chessjs';
import { getSocket } from '../lib/socket';
import api from '../api/axios';
import { playChessMoveSound } from './useChessGame';

function formatTime(seconds) {
  const s = Math.max(0, seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function forcePlayerTurnFen(fen, playerColor) {
  const parts = fen.split(' ');
  parts[1] = playerColor;
  parts[3] = '-';
  return parts.join(' ');
}

function buildVirtualFen(baseFen, premoves, playerColor) {
  try {
    const g = new Chess();
    let fen = forcePlayerTurnFen(baseFen, playerColor);
    if (!premoves || premoves.length === 0) return fen;
    for (const p of premoves) {
      fen = forcePlayerTurnFen(fen, playerColor);
      g.load(fen);
      const m = g.move({ from: p.from, to: p.to, promotion: p.promotion || 'q' });
      if (!m) return forcePlayerTurnFen(fen, playerColor);
      fen = g.fen();
    }
    return forcePlayerTurnFen(fen, playerColor);
  } catch {
    return baseFen;
  }
}

export default function useOnlineGame({ user, moveSoundsEnabled = user?.moveSoundsEnabled !== false } = {}) {
  const gameRef = useRef(new Chess());
  const socketRef = useRef(null);
  const savedRef = useRef({
    roomId: sessionStorage.getItem('onlineRoomId'),
    playerColor: sessionStorage.getItem('onlineColor'),
    opponent: JSON.parse(sessionStorage.getItem('onlineOpponent') || '{}'),
    timeControl: JSON.parse(sessionStorage.getItem('onlineTimeControl') || '{}'),
  });

  const [fen, setFen] = useState(gameRef.current.fen());
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [legalMoves, setLegalMoves] = useState([]);
  const [lastMove, setLastMove] = useState(null);
  const [history, setHistory] = useState([]);
  const [whiteTime, setWhiteTime] = useState((savedRef.current.timeControl.minutes || 10) * 60);
  const [blackTime, setBlackTime] = useState((savedRef.current.timeControl.minutes || 10) * 60);
  const [gameOver, setGameOver] = useState(false);
  const [gameOverInfo, setGameOverInfo] = useState(null);
  const [savedGameId, setSavedGameId] = useState(null);
  const [drawOffered, setDrawOffered] = useState(false);
  const [canOfferDraw, setCanOfferDraw] = useState(false);
  const [showAbort, setShowAbort] = useState(true);
  const [disconnectMessage, setDisconnectMessage] = useState('');
  const [invalid, setInvalid] = useState(!savedRef.current.roomId || !savedRef.current.playerColor);
  const [promotionPending, setPromotionPending] = useState(null);

  const [premoves, setPremoves] = useState([]);
  const [chatMessages, setChatMessages] = useState([]); // State for chat messages
  const premovesRef = useRef([]);

  const gameOverRef = useRef(false);
  const savedGameRef = useRef(false);
  const disconnectTimerRef = useRef(null);
  const drawOfferMoveCountRef = useRef(-99);
  const tryExecutePremoveRef = useRef(() => {});

  const { roomId, playerColor, opponent, timeControl } = savedRef.current;
  const multiplePremoveEnabled = user?.multiplePremove !== false;

  useEffect(() => { savedGameRef.current = false; }, [roomId]);
  useEffect(() => { gameOverRef.current = gameOver; }, [gameOver]);

  const refresh = useCallback(() => {
    setFen(gameRef.current.fen());
    setHistory(gameRef.current.history({ verbose: true }));
  }, []);

  const saveOnlineGame = useCallback(async (reason) => {
    if (playerColor !== 'w' || savedGameRef.current) return;
    savedGameRef.current = true;
    const moveHistory = gameRef.current.history();
    if (moveHistory.length === 0) return;
    const myName = user?.username || 'Player';
    const opponentName = opponent.username || 'Opponent';
    let winner = 'draw';
    switch (reason) {
      case 'checkmate': case 'timeout': winner = gameRef.current.turn() === 'w' ? 'black' : 'white'; break;
      case 'resign': winner = playerColor === 'w' ? 'black' : 'white'; break;
      case 'opponent_resigned': winner = playerColor === 'w' ? 'white' : 'black'; break;
      case 'disconnect': winner = playerColor === 'w' ? 'white' : 'black'; break;
      default: winner = 'draw';
    }
     // ✅ Tournament fields (if this match belongs to a tournament)
    const tournamentId = sessionStorage.getItem('tournamentId');
    const tournamentMatchId = sessionStorage.getItem('tournamentMatchId');
    const tournamentRound = sessionStorage.getItem('tournamentRound');
    try {
      const response = await api.post('/api/games', {
        whiteUser: playerColor === 'w' ? user?.id : opponent.id,
        blackUser: playerColor === 'b' ? user?.id : opponent.id,
        gameId: roomId,
        whitePlayer: myName, blackPlayer: opponentName,
        winner, playerColor,
        timeMode: timeControl.mode,
        timeControl: `${timeControl.minutes}+${timeControl.increment}`,
        increment: timeControl.increment,
        totalMoves: moveHistory.length, moves: moveHistory,
        // ✅ pass through if tournament
        tournamentId: tournamentId || undefined,
        matchId: tournamentMatchId || undefined,
        round: tournamentRound ? Number(tournamentRound) : undefined,
      });
      setSavedGameId(response.data?.game?._id || null);
      // Clean up tournament sessionStorage after saving
     
    } catch (err) { console.error('Failed to save online game:', err); }
  }, [playerColor, opponent, roomId, timeControl, user]);

  const finish = useCallback((title, message, reason = 'draw') => {
    setGameOver(true); setGameOverInfo({ title, message });
    if (disconnectTimerRef.current) clearInterval(disconnectTimerRef.current);
    premovesRef.current = [];
    setPremoves([]);
    setChatMessages([]);
    saveOnlineGame(reason);
  }, [saveOnlineGame]);

  const checkGameOver = useCallback(() => {
    const g = gameRef.current;
    if (g.in_checkmate()) { finish('Checkmate', `${g.turn() === 'w' ? 'Black' : 'White'} wins by checkmate.`, 'checkmate'); return true; }
    if (g.in_draw()) { finish('Draw', 'The game ended in a draw.', 'draw'); return true; }
    return false;
  }, [finish]);

  const afterMove = useCallback((move) => {
    playChessMoveSound(move, moveSoundsEnabled);
    setLastMove({ from: move.from, to: move.to });
    setSelectedSquare(null);
    setLegalMoves([]);
    refresh();
    if (gameRef.current.history().length >= 2) setShowAbort(false);
    if (gameRef.current.history().length >= 30) setCanOfferDraw(true);
    checkGameOver();
  }, [refresh, checkGameOver, moveSoundsEnabled]);

  const tryExecutePremove = useCallback(() => {
    if (gameOverRef.current) return false;
    const premoves = premovesRef.current;
    if (premoves.length === 0) return false;
    const g = gameRef.current;
    if (g.in_checkmate() || g.in_draw()) return false;
    if (g.turn() !== playerColor) return false;
    const p = premoves[0];
    const m = g.move({ from: p.from, to: p.to, promotion: p.promotion || 'q' });
    if (m) {
      const nextQueue = premoves.slice(1);
      premovesRef.current = nextQueue;
      setPremoves(nextQueue);
      afterMove(m);
      socketRef.current?.emit('onlineMove', {
        roomId,
        move: { from: m.from, to: m.to, promotion: p.promotion },
      });
      return true;
    } else {
      premovesRef.current = [];
      setPremoves([]);
      return false;
    }
  }, [playerColor, roomId, afterMove]);

  useEffect(() => { tryExecutePremoveRef.current = tryExecutePremove; }, [tryExecutePremove]);

  useEffect(() => {
    if (invalid) return undefined;
    const socket = getSocket();
    socketRef.current = socket;
    socket.emit('joinOnlineRoom', { roomId });

    const onOpponentMove = (moveData) => {
      const move = gameRef.current.move(moveData);
      if (!move) return;
      afterMove(move);
      if (!gameRef.current.in_checkmate() && !gameRef.current.in_draw()) {
        tryExecutePremoveRef.current?.();
      }
    };

    const onOnlineGameState = (data) => {
      gameRef.current = new Chess();
      if (Array.isArray(data.moves)) data.moves.forEach((m) => gameRef.current.move(m));
      setWhiteTime(Math.max(0, data.whiteTime));
      setBlackTime(Math.max(0, data.blackTime));
      refresh();
      const restoredHistory = gameRef.current.history({ verbose: true });
      if (restoredHistory.length > 0) {
        const last = restoredHistory[restoredHistory.length - 1];
        setLastMove({ from: last.from, to: last.to });
      } else { setLastMove(null); }
      if (Array.isArray(data.chat)) {
  setChatMessages(data.chat);
}
      premovesRef.current = [];
      setPremoves([]);
      setSelectedSquare(null);
      setLegalMoves([]);
    };

    const onTimerUpdate = (data) => {
  // ✅ FIX: ignore timer updates from stale rooms (previous round)
  if (data.roomId && data.roomId !== roomId) return;
  setWhiteTime(Math.max(0, data.whiteTime));
  setBlackTime(Math.max(0, data.blackTime));
};const onTimeOut = ({ roomId: timeoutRoomId, winner }) => {
  // ✅ FIX: ignore timeouts from stale rooms
  if (timeoutRoomId && timeoutRoomId !== roomId) return;
  finish('Time Out', `${winner.charAt(0).toUpperCase() + winner.slice(1)} wins on time!`, 'timeout');
};
    const onOpponentDisconnected = () => {
      if (gameOverRef.current) return;
      let sec = 30;
      setDisconnectMessage(`Disconnected — auto-win in ${sec}s`);
      disconnectTimerRef.current = setInterval(() => {
        sec -= 1; setDisconnectMessage(`Disconnected — auto-win in ${sec}s`);
        if (sec <= 0) { clearInterval(disconnectTimerRef.current); finish('Opponent Disconnected', 'You win!', 'disconnect'); }
      }, 1000);
    };
    const onOpponentReconnected = () => { if (disconnectTimerRef.current) clearInterval(disconnectTimerRef.current); setDisconnectMessage(''); };
    const onDrawOffered = () => setDrawOffered(true);
    const onDrawDeclined = () => { drawOfferMoveCountRef.current = gameRef.current.history().length; setCanOfferDraw(false); };
    const onDrawAccepted = () => finish('Draw', 'Both agreed to draw.', 'draw');
    const onOpponentResigned = () => finish('Opponent Resigned', 'You win!', 'opponent_resigned');
    const onGameAborted = () => finish('Game Aborted', 'Game was aborted.');
    const onFirstMoveTimeout = () => finish('Game Aborted', 'No moves in time.');
    const onChatMessage = (msg) => {
  setChatMessages((prev) => [...prev, msg]);
};
    const onGameSaved = ({ roomId: savedRoomId, gameId: persistedGameId } = {}) => {
      if (savedRoomId && savedRoomId !== roomId) return;
      if (persistedGameId) setSavedGameId(persistedGameId);
    };

    socket.on('opponentMove', onOpponentMove);
    socket.on('timerUpdate', onTimerUpdate);
    socket.on('onlineGameState', onOnlineGameState);
    socket.on('timeOut', onTimeOut);
    socket.on('opponentDisconnected', onOpponentDisconnected);
    socket.on('opponentReconnected', onOpponentReconnected);
    socket.on('drawOffered', onDrawOffered);
    socket.on('drawDeclined', onDrawDeclined);
    socket.on('drawAccepted', onDrawAccepted);
    socket.on('opponentResigned', onOpponentResigned);
    socket.on('gameAborted', onGameAborted);
    socket.on('firstMoveTimeout', onFirstMoveTimeout);
    socket.on('chatMessage', onChatMessage);
    socket.on('gameSaved', onGameSaved);

    return () => {
      socket.off('opponentMove', onOpponentMove);
      socket.off('onlineGameState', onOnlineGameState);
      socket.off('timerUpdate', onTimerUpdate);
      socket.off('timeOut', onTimeOut);
      socket.off('opponentDisconnected', onOpponentDisconnected);
      socket.off('opponentReconnected', onOpponentReconnected);
      socket.off('drawOffered', onDrawOffered);
      socket.off('drawDeclined', onDrawDeclined);
      socket.off('drawAccepted', onDrawAccepted);
      socket.off('opponentResigned', onOpponentResigned);
      socket.off('gameAborted', onGameAborted);
      socket.off('firstMoveTimeout', onFirstMoveTimeout);
      socket.off('chatMessage', onChatMessage);
      socket.off('gameSaved', onGameSaved);
      if (disconnectTimerRef.current) clearInterval(disconnectTimerRef.current);
    };
  }, [invalid, roomId, afterMove, finish, playerColor, refresh]);

  const makeMove = useCallback((from, to) => {
    if (gameOverRef.current) return null;
    const g = gameRef.current;
    const moves = g.moves({ square: from, verbose: true });
    if (moves.some((m) => m.to === to && m.promotion)) {
      setPromotionPending({ from, to });
      return null;
    }
    const move = g.move({ from, to });
    if (move) {
      afterMove(move);
      socketRef.current?.emit('onlineMove', { roomId, move: { from: move.from, to: move.to } });
    }
    return move;
  }, [roomId, afterMove]);

  const completePromotion = useCallback((piece) => {
    if (!promotionPending) return;
    const { from, to } = promotionPending;
    const move = gameRef.current.move({ from, to, promotion: piece });
    setPromotionPending(null);
    if (move) {
      afterMove(move);
      socketRef.current?.emit('onlineMove', { roomId, move: { from: move.from, to: move.to, promotion: piece } });
    }
  }, [promotionPending, roomId, afterMove]);

  const cancelPromotion = useCallback(() => {
    setPromotionPending(null);
    setSelectedSquare(null);
    setLegalMoves([]);
  }, []);

  const addPremove = useCallback((from, to) => {
    const newQueue = [...premovesRef.current, { from, to, promotion: 'q' }];
    premovesRef.current = newQueue;
    setPremoves(newQueue);
  }, []);

  const clearPremoves = useCallback(() => {
    premovesRef.current = [];
    setPremoves([]);
    setSelectedSquare(null);
    setLegalMoves([]);
  }, []);

  const handleSquareClick = useCallback((squareName) => {
    if (gameOverRef.current || gameRef.current.game_over()) return;
    const g = gameRef.current;

    // ── Opponent's turn: premove mode ──
    if (g.turn() !== playerColor) {
      if (!multiplePremoveEnabled) return;

      // Cancel: click the destination of the last premove → removes that premove
      if (!selectedSquare && premovesRef.current.length > 0) {
        const last = premovesRef.current[premovesRef.current.length - 1];
        if (last.to === squareName) {
          const nextQueue = premovesRef.current.slice(0, -1);
          premovesRef.current = nextQueue;
          setPremoves(nextQueue);
          return;
        }
      }

      // Deselect: clicking the same square that's already selected
      if (selectedSquare === squareName) {
        setSelectedSquare(null);
        setLegalMoves([]);
        return;
      }

      const virtualFen = buildVirtualFen(g.fen(), premovesRef.current, playerColor);
      const vg = new Chess(virtualFen);
      const vpiece = vg.get(squareName);

      if (!selectedSquare) {
        if (!vpiece || vpiece.color !== playerColor) return;
        setSelectedSquare(squareName);
        setLegalMoves(vg.moves({ square: squareName, verbose: true }));
        return;
      }

      const moves = vg.moves({ square: selectedSquare, verbose: true });
      if (moves.some((m) => m.to === squareName)) {
        addPremove(selectedSquare, squareName);
        setSelectedSquare(null);
        setLegalMoves([]);
        return;
      }

      if (vpiece && vpiece.color === playerColor) {
        setSelectedSquare(squareName);
        setLegalMoves(vg.moves({ square: squareName, verbose: true }));
        return;
      }

      setSelectedSquare(null);
      setLegalMoves([]);
      return;
    }

    // ── Our turn: normal move ──
    const piece = g.get(squareName);

    if (!selectedSquare) {
      if (!piece || piece.color !== playerColor) return;
      setSelectedSquare(squareName);
      setLegalMoves(g.moves({ square: squareName, verbose: true }));
      return;
    }

    // Deselect if clicking same square
    if (selectedSquare === squareName) {
      setSelectedSquare(null);
      setLegalMoves([]);
      return;
    }

    const move = makeMove(selectedSquare, squareName);
    if (move) return;

    if (promotionPending) {
      setSelectedSquare(null);
      setLegalMoves([]);
      return;
    }

    if (piece && piece.color === playerColor) {
      setSelectedSquare(squareName);
      setLegalMoves(g.moves({ square: squareName, verbose: true }));
      return;
    }

    setSelectedSquare(null);
    setLegalMoves([]);
  }, [selectedSquare, playerColor, makeMove, promotionPending, multiplePremoveEnabled, addPremove]);

  const handleDragStart = useCallback((event, squareName, piece) => {
    if (gameOverRef.current) { event.preventDefault(); return; }
    const g = gameRef.current;

    if (g.turn() !== playerColor) {
      if (!multiplePremoveEnabled) { event.preventDefault(); return; }
      const virtualFen = buildVirtualFen(g.fen(), premovesRef.current, playerColor);
      const vg = new Chess(virtualFen);
      const vpiece = vg.get(squareName);
      if (!vpiece || vpiece.color !== playerColor) { event.preventDefault(); return; }
      setSelectedSquare(squareName);
      setLegalMoves(vg.moves({ square: squareName, verbose: true }));
      event.dataTransfer.setData('text/plain', squareName);
      event.dataTransfer.effectAllowed = 'move';
      return;
    }

    if (!piece || piece.color !== playerColor) { event.preventDefault(); return; }
    setSelectedSquare(squareName);
    setLegalMoves(g.moves({ square: squareName, verbose: true }));
    event.dataTransfer.setData('text/plain', squareName);
    event.dataTransfer.effectAllowed = 'move';
  }, [playerColor, multiplePremoveEnabled]);

  const handleDrop = useCallback((event, targetSquare) => {
    event.preventDefault();
    if (gameOverRef.current || !selectedSquare) return;
    const g = gameRef.current;

    if (g.turn() !== playerColor) {
      if (!multiplePremoveEnabled) { setSelectedSquare(null); setLegalMoves([]); return; }
      const virtualFen = buildVirtualFen(g.fen(), premovesRef.current, playerColor);
      const vg = new Chess(virtualFen);
      const moves = vg.moves({ square: selectedSquare, verbose: true });
      if (moves.some((m) => m.to === targetSquare)) {
        addPremove(selectedSquare, targetSquare);
      }
      setSelectedSquare(null);
      setLegalMoves([]);
      return;
    }

    const move = makeMove(selectedSquare, targetSquare);
    if (!move && !promotionPending) {
      setSelectedSquare(null);
      setLegalMoves([]);
    }
  }, [selectedSquare, playerColor, makeMove, promotionPending, multiplePremoveEnabled, addPremove]);

  const resign = useCallback(() => { socketRef.current?.emit('resign', { roomId }); finish('You Resigned', 'You resigned.', 'resign'); }, [roomId, finish]);
  const offerDraw = useCallback(() => { if (!canOfferDraw) return; setCanOfferDraw(false); socketRef.current?.emit('offerDraw', { roomId }); }, [roomId, canOfferDraw]);
  const acceptDraw = useCallback(() => { setDrawOffered(false); socketRef.current?.emit('acceptDraw', { roomId }); finish('Draw', 'Both agreed to draw.', 'draw'); }, [roomId, finish]);
  const declineDraw = useCallback(() => { setDrawOffered(false); socketRef.current?.emit('declineDraw', { roomId }); }, [roomId]);
  const abort = useCallback(() => { socketRef.current?.emit('abortGame', { roomId }); finish('Game Aborted', 'Game was aborted.'); }, [roomId, finish]);

    const sendChatMessage = useCallback((message) => {
    if (!message || !message.trim()) return;
    if (gameOverRef.current) return;

    socketRef.current?.emit('sendChatMessage', {
      roomId,
      message: message.trim(),
      sender: user?.username || 'Player',
    });
  }, [roomId, user]);

  const getDisplayBoard = () => {
    const g = gameRef.current;
    if (premovesRef.current.length === 0) return g.board();
    try {
      const dummy = new Chess();
      let fen = g.fen();
      for (const p of premovesRef.current) {
        fen = forcePlayerTurnFen(fen, playerColor);
        dummy.load(fen);
        const m = dummy.move({ from: p.from, to: p.to, promotion: p.promotion || 'q' });
        if (!m) return g.board();
        fen = dummy.fen();
      }
      return dummy.board();
    } catch {
      return g.board();
    }
  };

  const status = (() => {
    const g = gameRef.current;
    if (g.in_checkmate()) return { text: 'Checkmate', type: 'over' };
    if (g.in_check()) return { text: 'Check!', type: 'check' };
    if (g.in_draw()) return { text: 'Draw', type: 'over' };
    return { text: 'Active', type: 'active' };
  })();

  return {
    invalid, roomId, playerColor, opponent, timeControl, fen,
    board: getDisplayBoard(),
    displayBoard: getDisplayBoard(),
    turn: gameRef.current.turn(), selectedSquare, legalMoves, lastMove, history,
    whiteTime, blackTime, formatTime, gameOver, gameOverInfo, drawOffered, canOfferDraw,
    showAbort, disconnectMessage, status, handleSquareClick, handleDragStart, handleDrop,
    premoves, clearPremoves,chatMessages, sendChatMessage, 
    promotionPending, completePromotion, cancelPromotion, savedGameId,
    resign, offerDraw, acceptDraw, declineDraw, abort,
  };
}