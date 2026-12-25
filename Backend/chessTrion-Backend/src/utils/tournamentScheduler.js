const Tournament = require("../models/Tournament");
const Medal = require("../models/Medal");
const Statistic = require("../models/Statistic");
const User = require("../models/User");
const {
  generateSwissPairings,
  generateRoundRobinPairings,
  computeStandings,
  buildOpponentsMap,
  applyMatchResult,
} = require("./tournamentPairing");

// ✅ In-memory timer registry so we can cancel/clear on finish or restart
const intermissionTimers = {};
const INTERMISSION_MS = 60 * 1000; // 1 minute

async function processUpcomingTournaments(io, addNotification) {
  try {
    const due = await Tournament.find({
      status: "upcoming",
      startTime: { $lte: new Date() },
    });

    for (const t of due) {
      if (t.players.length < 2) {
        t.status = "cancelled";
        t.cancelReason = "Not enough players joined before start time";
        await t.save();
        for (const p of t.players) {
          addNotification?.(p.user.toString(), {
            type: "tournament",
            title: "Tournament Cancelled",
            text: `${t.name} was cancelled — not enough players.`,
          });
        }
        continue;
      }
      await startTournament(t, io, addNotification);
    }
  } catch (err) {
    console.error("Tournament scheduler error:", err);
  }
}

async function startTournament(t, io, addNotification) {
  t.status = "ongoing";
  t.currentRound = 1;
  t.nextRoundStartsAt = null;

  if (t.format === "round-robin") {
    const ids = t.players.map((p) => p.user);
    const rrRounds = generateRoundRobinPairings(ids);
    t.totalRounds = rrRounds.length;
    t.rounds = rrRounds.map((pairings, idx) => ({
      round: idx + 1,
      matches: pairings.map((p, mIdx) => ({
        matchId: `r${idx + 1}-m${mIdx}`,
        round: idx + 1,
        white: p.white,
        black: p.black,
        whiteUsername: t.players.find((x) => x.user.toString() === p.white.toString())?.username || "White",
        blackUsername: t.players.find((x) => x.user.toString() === p.black.toString())?.username || "Black",
        status: "pending",
      })),
    }));
  } else {
    const n = t.players.length;
    t.totalRounds = Math.min(7, Math.max(3, Math.ceil(Math.log2(n))));
    t.rounds = [{ round: 1, matches: [] }];
    const pairings = generateSwissPairings(t.players, {});
    t.rounds[0].matches = pairings.map((p, mIdx) => ({
      matchId: `r1-m${mIdx}`,
      round: 1,
      white: p.white,
      black: p.black || p.white,
      whiteUsername: t.players.find((x) => x.user.toString() === p.white.toString())?.username || "White",
      blackUsername: p.black
        ? t.players.find((x) => x.user.toString() === p.black.toString())?.username || "Black"
        : "BYE",
      status: p.bye ? "bye" : "pending",
    }));
    t.rounds[0].matches.filter((m) => m.status === "bye").forEach((m) => {
      const p = t.players.find((x) => x.user.toString() === m.white.toString());
      if (p) { p.points += 1; p.wins += 1; p.played += 1; }
    });
  }

  await t.save();

  for (const p of t.players) {
    addNotification?.(p.user.toString(), {
      type: "tournament",
      title: "Tournament Started",
      text: `${t.name} has begun! Round 1 is live.`,
    });
  }
  await emitRoundMatches(t, io);
}

async function emitRoundMatches(t, io) {
  const round = t.rounds[t.currentRound - 1];
  if (!round) return;
  for (const match of round.matches) {
    if (match.status === "bye") continue;
    if (match.status === "ready" || match.status === "in_progress" || match.status === "completed") {
      continue;
    }
    const roomId = `tournament-${t._id}-${match.matchId}`;
    match.roomId = roomId;
    match.status = "ready";
    match.readyAt = new Date();
    await t.save();

    const payload = {
      tournamentId: t._id,
      tournamentName: t.name,
      matchId: match.matchId,
      round: t.currentRound,
      roomId,
      timeControl: t.timeControl,
      mode: t.mode,
    };
    io.to(`user:${match.white.toString()}`).emit("tournament:matchReady", {
      ...payload,
      color: "w",
      opponent: { id: match.black, username: match.blackUsername },
    });
    io.to(`user:${match.black.toString()}`).emit("tournament:matchReady", {
      ...payload,
      color: "b",
      opponent: { id: match.white, username: match.whiteUsername },
    });
  }
}

// ── Core round transition — now with 1-min intermission ──
async function checkRoundComplete(t, io, addNotification) {
  if (t.status !== "ongoing") return;
  const round = t.rounds[t.currentRound - 1];
  if (!round) return;

  const allDone = round.matches.every((m) =>
    m.status === "completed" || m.status === "bye" || m.status === "abandoned"
  );
  if (!allDone) return;

  // Guard: already in intermission (prevents double-scheduling)
  if (t.nextRoundStartsAt) return;

  // Is there a next round? No → finish immediately
  if (t.currentRound >= t.totalRounds) {
    await finishTournament(t, io, addNotification);
    return;
  }

  // ✅ Schedule the next round 60s from now
  const startAt = new Date(Date.now() + INTERMISSION_MS);
  t.nextRoundStartsAt = startAt;
  await t.save();

  // Notify everyone: round complete + countdown
  const payload = {
    tournamentId: t._id,
    tournamentName: t.name,
    roundCompleted: t.currentRound,
    nextRoundNumber: t.currentRound + 1,
    nextRoundStartsAt: startAt.toISOString(),
  };
  io.to(`tournament:${t._id}`).emit("tournament:roundComplete", payload);
  for (const p of t.players) {
    io.to(`user:${p.user.toString()}`).emit("tournament:roundComplete", payload);
    addNotification?.(p.user.toString(), {
      type: "tournament",
      title: `Round ${t.currentRound} Complete`,
      text: `${t.name} — Round ${t.currentRound + 1} starts in 1 minute.`,
    });
  }

  // Set the timer
  const key = t._id.toString();
  if (intermissionTimers[key]) clearTimeout(intermissionTimers[key]);
  intermissionTimers[key] = setTimeout(async () => {
    delete intermissionTimers[key];
    try {
      const fresh = await Tournament.findById(t._id);
      if (!fresh || fresh.status !== "ongoing") return;
      await startNextRound(fresh, io, addNotification);
    } catch (err) {
      console.error("Intermission timer error:", err);
    }
  }, INTERMISSION_MS);
}

// ✅ Called after the 60s intermission — actually starts the next round
async function startNextRound(t, io, addNotification) {
  if (t.status !== "ongoing") return;
  if (t.currentRound >= t.totalRounds) {
    await finishTournament(t, io, addNotification);
    return;
  }

  t.currentRound += 1;
  t.nextRoundStartsAt = null;

  // Swiss: generate pairings now (from current standings + no-repeat history)
  if (t.format === "swiss") {
    const prevMap = buildOpponentsMap(t);
    const pairings = generateSwissPairings(t.players, prevMap);
    t.rounds.push({
      round: t.currentRound,
      matches: pairings.map((p, mIdx) => ({
        matchId: `r${t.currentRound}-m${mIdx}`,
        round: t.currentRound,
        white: p.white,
        black: p.black || p.white,
        whiteUsername: t.players.find((x) => x.user.toString() === p.white.toString())?.username || "White",
        blackUsername: p.black
          ? t.players.find((x) => x.user.toString() === p.black.toString())?.username || "Black"
          : "BYE",
        status: p.bye ? "bye" : "pending",
      })),
    });
    t.rounds[t.rounds.length - 1].matches
      .filter((m) => m.status === "bye")
      .forEach((m) => {
        const p = t.players.find((x) => x.user.toString() === m.white.toString());
        if (p) { p.points += 1; p.wins += 1; p.played += 1; }
      });
  }
  // Round-Robin: all rounds already pre-generated — nothing to add

  await t.save();

  const payload = {
    tournamentId: t._id,
    tournamentName: t.name,
    round: t.currentRound,
  };
  io.to(`tournament:${t._id}`).emit("tournament:roundStarting", payload);
  for (const p of t.players) {
    io.to(`user:${p.user.toString()}`).emit("tournament:roundStarting", payload);
    addNotification?.(p.user.toString(), {
      type: "tournament",
      title: `Round ${t.currentRound} Started`,
      text: `${t.name} — Round ${t.currentRound} is live!`,
    });
  }

  await emitRoundMatches(t, io);
}

async function finishTournament(t, io, addNotification) {
  // Cancel any pending intermission timer
  const key = t._id.toString();
  if (intermissionTimers[key]) {
    clearTimeout(intermissionTimers[key]);
    delete intermissionTimers[key];
  }

  const standings = computeStandings(t);
  t.standings = standings;
  t.status = "completed";
  t.nextRoundStartsAt = null;

  const first = standings[0];
  const second = standings[1];
  const third = standings[2];

  t.podium = {
    first: first?.user || null,
    firstUsername: first?.username || null,
    second: second?.user || null,
    secondUsername: second?.username || null,
    third: third?.user || null,
    thirdUsername: third?.username || null,
  };

  await t.save();

  const award = async (userId, username, placement) => {
    if (!userId) return;
    await Medal.create({
      user: userId,
      tournament: t._id,
      tournamentName: t.name,
      placement,
      format: t.format,
      mode: t.mode,
      timeControl: t.timeControl.label,
    });
    const stat = await Statistic.findOne({ user: userId });
    if (stat) {
      stat.tournamentsPlayed = (stat.tournamentsPlayed || 0) + 1;
      if (placement === 1) { stat.tournamentsWon = (stat.tournamentsWon || 0) + 1; stat.goldMedals = (stat.goldMedals || 0) + 1; }
      else if (placement === 2) stat.silverMedals = (stat.silverMedals || 0) + 1;
      else if (placement === 3) stat.bronzeMedals = (stat.bronzeMedals || 0) + 1;
      await stat.save();
    } else {
      await Statistic.create({
        user: userId,
        tournamentsPlayed: 1,
        tournamentsWon: placement === 1 ? 1 : 0,
        goldMedals: placement === 1 ? 1 : 0,
        silverMedals: placement === 2 ? 1 : 0,
        bronzeMedals: placement === 3 ? 1 : 0,
      });
    }
  };

  await award(first?.user, first?.username, 1);
  await award(second?.user, second?.username, 2);
  await award(third?.user, third?.username, 3);

  const podiumIds = [first?.user, second?.user, third?.user].filter(Boolean).map(String);
  for (const p of t.players) {
    if (podiumIds.includes(p.user.toString())) continue;
    const stat = await Statistic.findOne({ user: p.user });
    if (stat) {
      stat.tournamentsPlayed = (stat.tournamentsPlayed || 0) + 1;
      await stat.save();
    } else {
      await Statistic.create({ user: p.user, tournamentsPlayed: 1 });
    }
  }

  for (const p of t.players) {
    addNotification?.(p.user.toString(), {
      type: "tournament",
      title: "Tournament Finished",
      text: `${t.name} has ended. Check the final standings!`,
    });
  }

  io.emit("tournament:completed", { tournamentId: t._id, podium: t.podium, standings });
}

async function reportMatchResult(tournamentId, matchId, winner, gameId, io, addNotification) {
  try {
    const t = await Tournament.findById(tournamentId);
    if (!t || t.status !== "ongoing") return;
    const changed = applyMatchResult(t, matchId, winner);
    if (!changed) return;
    const round = t.rounds.find((r) => r.matches.some((m) => m.matchId === matchId));
    if (round) {
      const m = round.matches.find((x) => x.matchId === matchId);
      if (m) m.gameId = gameId;
    }
    await t.save();

    // ✅ FIX: clear the game room from server memory so its timer stops
    // This prevents stale timerUpdate / opponentMove broadcasts from the
    // finished match leaking into the next round
    if (gameId) {
      try {
        const { clearRoom } = require("../../server");
        await clearRoom(gameId);
      } catch (clearErr) {
        // clearRoom may have already been called — that's fine
        console.error("clearRoom after reportMatchResult error:", clearErr);
      }
    }

    await checkRoundComplete(t, io, addNotification);
  } catch (err) {
    console.error("reportMatchResult error:", err);
  }
}

async function recoverOnBoot() {
  try {
    for (const key of Object.keys(intermissionTimers)) {
      clearTimeout(intermissionTimers[key]);
      delete intermissionTimers[key];
    }
    const ongoing = await Tournament.find({ status: "ongoing" });
    if (ongoing.length === 0) return;
    for (const t of ongoing) {
      t.status = "cancelled";
      t.cancelReason = "Server restarted — tournament cancelled";
      t.nextRoundStartsAt = null;
      await t.save();
    }
    console.log(`Cancelled ${ongoing.length} ongoing tournament(s) on boot.`);
  } catch (err) {
    console.error("recoverOnBoot error:", err);
  }
}

async function processNoShows(io, addNotification) {
  try {
    const ongoing = await Tournament.find({ status: "ongoing" });
    const cutoff = new Date(Date.now() - 5 * 60 * 1000);
    for (const t of ongoing) {
      // Skip if intermission is running — no active matches to process
      if (t.nextRoundStartsAt) continue;
      const round = t.rounds[t.currentRound - 1];
      if (!round) continue;
      let changed = false;
      for (const m of round.matches) {
        if (m.status === "ready" && m.readyAt && m.readyAt < cutoff) {
          applyMatchResult(t, m.matchId, "draw");
          changed = true;
        }
      }
      if (changed) {
        await t.save();
        await checkRoundComplete(t, io, addNotification);
      }
    }
  } catch (err) {
    console.error("processNoShows error:", err);
  }
}

module.exports = {
  processUpcomingTournaments,
  emitRoundMatches,
  checkRoundComplete,
  reportMatchResult,
  recoverOnBoot,
  processNoShows,
  startTournament,
  startNextRound,
};