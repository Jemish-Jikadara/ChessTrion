import { useState, useEffect, useCallback, useRef } from "react";
import api from "../api/axios";
import { getSocket } from "../lib/socket";

export default function useTournament(tournamentId) {
  const [tournament, setTournament] = useState(null);
  const [standings, setStandings] = useState([]);
  const [podium, setPodium] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [matchReady, setMatchReady] = useState(null);
  const socketRef = useRef(null);

  const fetchTournament = useCallback(async () => {
    if (!tournamentId) return;
    try {
      const res = await api.get(`/api/tournaments/${tournamentId}`);
      if (res.data.success) {
        setTournament(res.data.tournament);
        setStandings(res.data.tournament.standings || []);
        setPodium(res.data.tournament.podium || null);
      }
    } catch (err) {
      setError(err?.response?.data?.message || "Failed to load tournament.");
    } finally {
      setLoading(false);
    }
  }, [tournamentId]);

  useEffect(() => {
    fetchTournament();
    const socket = getSocket();
    socketRef.current = socket;
    if (tournamentId) socket.emit("tournament:join", { tournamentId });

    const onMatchReady = (payload) => {
      if (String(payload.tournamentId) === String(tournamentId)) {
        setMatchReady(payload);
        // Also refresh doc so the match status is up to date
        fetchTournament();
      }
    };
    const onCompleted = (payload) => {
      if (String(payload.tournamentId) === String(tournamentId)) {
        setPodium(payload.podium);
        setStandings(payload.standings || []);
        fetchTournament();
      }
    };
    // ✅ NEW: round transition events
    const onRoundComplete = (payload) => {
      if (String(payload.tournamentId) === String(tournamentId)) {
        fetchTournament();
      }
    };
    const onRoundStarting = (payload) => {
      if (String(payload.tournamentId) === String(tournamentId)) {
        fetchTournament();
      }
    };

    socket.on("tournament:matchReady", onMatchReady);
    socket.on("tournament:completed", onCompleted);
    socket.on("tournament:roundComplete", onRoundComplete);
    socket.on("tournament:roundStarting", onRoundStarting);

    // Poll every 5s (was 10s) so countdown-related state stays fresh
    const interval = setInterval(fetchTournament, 5000);

    return () => {
      socket.off("tournament:matchReady", onMatchReady);
      socket.off("tournament:completed", onCompleted);
      socket.off("tournament:roundComplete", onRoundComplete);
      socket.off("tournament:roundStarting", onRoundStarting);
      if (tournamentId) socket.emit("tournament:leave", { tournamentId });
      clearInterval(interval);
    };
  }, [tournamentId, fetchTournament]);

  const join = async () => {
    const res = await api.post(`/api/tournaments/${tournamentId}/join`);
    if (res.data.success) await fetchTournament();
    return res.data;
  };

  const leave = async () => {
    const res = await api.post(`/api/tournaments/${tournamentId}/leave`);
    if (res.data.success) await fetchTournament();
    return res.data;
  };

  const cancel = async (reason) => {
    const res = await api.post(`/api/tournaments/${tournamentId}/cancel`, { reason });
    if (res.data.success) await fetchTournament();
    return res.data;
  };

  const forceStart = async () => {
    const res = await api.post(`/api/tournaments/${tournamentId}/start`);
    if (res.data.success) await fetchTournament();
    return res.data;
  };

  return {
    tournament, standings, podium, loading, error, matchReady,
    fetchTournament, join, leave, cancel, forceStart,
    clearMatchReady: () => setMatchReady(null),
  };
}