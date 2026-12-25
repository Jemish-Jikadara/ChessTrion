const Tournament = require("../models/Tournament");

// ── Swiss pairing: sort by points desc, rating desc, avoid repeats, bye if odd ──
function generateSwissPairings(players, previousOpponentsMap) {
  const active = players.filter((p) => !p.withdrawn);
  const sorted = [...active].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    return (b.ratingAtEntry || 1200) - (a.ratingAtEntry || 1200);
  });

  const paired = [];
  const used = new Set();

  for (let i = 0; i < sorted.length; i++) {
    if (used.has(sorted[i].user.toString())) continue;
    let opponent = null;
    for (let j = i + 1; j < sorted.length; j++) {
      if (used.has(sorted[j].user.toString())) continue;
      const prev = previousOpponentsMap[sorted[i].user.toString()] || [];
      if (prev.includes(sorted[j].user.toString())) continue;
      opponent = sorted[j];
      break;
    }
    if (!opponent) {
      // no available opponent — give current player a bye (points+1)
      paired.push({ white: sorted[i].user, black: null, bye: true });
      used.add(sorted[i].user.toString());
    } else {
      paired.push({ white: sorted[i].user, black: opponent.user, bye: false });
      used.add(sorted[i].user.toString());
      used.add(opponent.user.toString());
    }
  }
  return paired;
}

// ── Round-Robin: circle method ──
function generateRoundRobinPairings(playerIds) {
  const n = playerIds.length;
  if (n < 2) return [];
  const ids = [...playerIds];
  if (n % 2 === 1) ids.push(null); // dummy for bye
  const rounds = [];
  const m = ids.length;

  for (let r = 0; r < m - 1; r++) {
    const round = [];
    for (let i = 0; i < m / 2; i++) {
      const a = ids[i];
      const b = ids[m - 1 - i];
      if (a && b) {
        round.push({ white: a, black: b, bye: false });
      }
    }
    rounds.push(round);
    // rotate: keep ids[0] fixed, shift rest
    const rest = ids.slice(1);
    rest.unshift(rest.pop());
    ids.splice(1, m - 1, ...rest);
  }
  return rounds;
}

// ── Compute standings (points + Buchholz + Sonneborn-Berger) ──
function computeStandings(tournament) {
  const map = {};
  tournament.players.forEach((p) => {
    map[p.user.toString()] = {
      user: p.user,
      username: p.username,
      points: p.points,
      buchholz: 0,
      sonneborn: 0,
      rating: p.ratingAtEntry || 1200,
      rank: 0,
    };
  });

  // Buchholz = sum of opponents' points
  // Sonneborn = sum of (opponent points * result vs opponent)
  tournament.players.forEach((p) => {
    const key = p.user.toString();
    let bh = 0;
    let sb = 0;
    tournament.rounds.forEach((round) => {
      round.matches.forEach((match) => {
        const isWhite = match.white.toString() === key;
        const isBlack = match.black && match.black.toString() === key;
        if (!isWhite && !isBlack) return;
        const oppId = isWhite ? match.black : match.white;
        if (!oppId) return;
        const opp = map[oppId.toString()];
        if (!opp) return;
        bh += opp.points;
        if (match.winner === "draw") sb += 0.5 * opp.points;
        else if (match.winner === "white" && isWhite) sb += opp.points;
        else if (match.winner === "black" && isBlack) sb += opp.points;
      });
    });
    map[key].buchholz = bh;
    map[key].sonneborn = sb;
  });

  const list = Object.values(map);
  list.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.buchholz !== a.buchholz) return b.buchholz - a.buchholz;
    if (b.sonneborn !== a.sonneborn) return b.sonneborn - a.sonneborn;
    return b.rating - a.rating;
  });
  list.forEach((row, i) => (row.rank = i + 1));
  return list;
}

// ── Build previousOpponentsMap from rounds ──
function buildOpponentsMap(tournament) {
  const map = {};
  tournament.rounds.forEach((round) => {
    round.matches.forEach((match) => {
      if (!match.white || !match.black) return;
      const w = match.white.toString();
      const b = match.black.toString();
      if (!map[w]) map[w] = [];
      if (!map[b]) map[b] = [];
      map[w].push(b);
      map[b].push(w);
    });
  });
  return map;
}

// ── Apply a match result to the tournament doc (idempotent) ──
function applyMatchResult(tournament, matchId, winner) {
  let target = null;
  for (const round of tournament.rounds) {
    const m = round.matches.find((x) => x.matchId === matchId);
    if (m) { target = m; break; }
  }
  if (!target || target.status === "completed") return false;
  target.status = "completed";
  target.winner = winner;
  target.completedAt = new Date();

  const wId = target.white.toString();
  const bId = target.black ? target.black.toString() : null;
  const wPlayer = tournament.players.find((p) => p.user.toString() === wId);
  const bPlayer = bId ? tournament.players.find((p) => p.user.toString() === bId) : null;

  if (winner === "white" && wPlayer) {
    wPlayer.points += 1; wPlayer.wins += 1; wPlayer.played += 1;
    if (bPlayer) { bPlayer.losses += 1; bPlayer.played += 1; }
  } else if (winner === "black" && bPlayer) {
    bPlayer.points += 1; bPlayer.wins += 1; bPlayer.played += 1;
    if (wPlayer) { wPlayer.losses += 1; wPlayer.played += 1; }
  } else if (winner === "draw") {
    if (wPlayer) { wPlayer.points += 0.5; wPlayer.draws += 1; wPlayer.played += 1; }
    if (bPlayer) { bPlayer.points += 0.5; bPlayer.draws += 1; bPlayer.played += 1; }
  }

  if (wPlayer && bPlayer) {
    wPlayer.opponents.push(bPlayer.user);
    bPlayer.opponents.push(wPlayer.user);
  }
  return true;
}

module.exports = {
  generateSwissPairings,
  generateRoundRobinPairings,
  computeStandings,
  buildOpponentsMap,
  applyMatchResult,
};