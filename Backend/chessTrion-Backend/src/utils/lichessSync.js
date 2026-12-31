const crypto = require("crypto");
const axios = require("axios");
const User = require("../models/User");
const Game = require("../models/Game");
const GameMove = require("../models/GameMove");
const { Chess } = require("chess.js");

const LICHESS_OAUTH = "https://lichess.org/oauth";
const LICHESS_TOKEN = "https://lichess.org/api/token";
const LICHESS_API = "https://lichess.org/api";

function generateCodeVerifier() {
  return crypto.randomBytes(64).toString("base64url");
}
function generateCodeChallenge(verifier) {
  return crypto.createHash("sha256").update(verifier).digest("base64url");
}

function buildAuthUrl(redirectUri) {
  const verifier = generateCodeVerifier();
  const challenge = generateCodeChallenge(verifier);
  const state = crypto.randomBytes(16).toString("hex");
  const params = new URLSearchParams({
    response_type: "code",
    client_id: process.env.LICHESS_CLIENT_ID || "chesstrion",
    redirect_uri: redirectUri,
    code_challenge_method: "S256",
    code_challenge: challenge,
    state,
  });
  return { url: `${LICHESS_OAUTH}?${params.toString()}`, verifier, state };
}

async function exchangeCodeForToken({ code, verifier, redirectUri }) {
  const params = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    code_verifier: verifier,
    client_id: process.env.LICHESS_CLIENT_ID || "chesstrion",
  });
  const res = await axios.post(LICHESS_TOKEN, params.toString(), {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
  return res.data;
}

async function fetchAccount(accessToken) {
  const res = await axios.get(`${LICHESS_API}/account`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return res.data;
}

async function fetchRecentGames(username, accessToken, count = 50) {
  const res = await axios.get(
    `${LICHESS_API}/games/user/${encodeURIComponent(username)}`,
    {
      params: {
        max: count,
        pgnInJson: true,
        clocks: false,
        evals: false,
        opening: false,
        ongoing: false,
      },
      headers: {
        Accept: "application/x-ndjson",
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  const lines = String(res.data).split("\n").filter((l) => l.trim());
  const games = [];
  for (const line of lines) {
    try { games.push(JSON.parse(line)); } catch {}
  }
  return games;
}

function parseLichessGame(g, targetLichessId) {
  const chess = new Chess();
  const sanMoves = [];
  let moveList = [];
  if (g.pgn) {
    const movetextStart = g.pgn.indexOf("\n\n");
    const movetext = movetextStart >= 0 ? g.pgn.slice(movetextStart + 2) : g.pgn;
    moveList = movetext
      .replace(/\{[^}]*\}/g, "")
      .replace(/\([^)]*\)/g, "")
      .split(/\s+/)
      .filter((t) => t && !/^\d+\.+$/.test(t) && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));
  }
  for (const san of moveList) {
    try {
      const move = chess.move(san);
      if (!move) break;
      sanMoves.push(move.san);
    } catch { break; }
  }

  const white = g.players?.white?.user?.name || "White";
  const black = g.players?.black?.user?.name || "Black";
  const whiteId = g.players?.white?.user?.id;
  const blackId = g.players?.black?.user?.id;

  let winner = "draw";
  if (g.winner === "white") winner = "white";
  else if (g.winner === "black") winner = "black";

  const myColor = whiteId === targetLichessId ? "white"
    : blackId === targetLichessId ? "black" : null;

  let timeMode = "rapid";
  if (g.speed === "bullet") timeMode = "bullet";
  else if (g.speed === "blitz") timeMode = "blitz";

  const initial = g.clock?.initial ?? 0;
  const increment = g.clock?.increment ?? 0;
  const timeControl = `${Math.floor(initial / 60)}+${increment}`;

  return {
    externalId: g.id,
    whitePlayer: white,
    blackPlayer: black,
    winner,
    timeMode,
    timeControl,
    increment,
    totalMoves: sanMoves.length,
    moves: sanMoves,
    whiteRating: g.players?.white?.rating ?? null,
    blackRating: g.players?.black?.rating ?? null,
    myColor,
    createdAt: g.createdAt ? new Date(g.createdAt) : new Date(),
  };
}

async function syncLichessUser({ chessTrionUserId, accessToken }) {
  console.log("=== SYNC LICHESS START ===");
  const account = await fetchAccount(accessToken);
  console.log("=== SYNC ACCOUNT ===", account.username, "| ID:", account.id);

  const perfs = account.perfs || {};

  const ratings = {
    rapid: perfs.rapid?.rating ?? null,
    blitz: perfs.blitz?.rating ?? null,
    bullet: perfs.bullet?.rating ?? null,
    classical: perfs.classical?.rating ?? null,
    fetchedAt: new Date(),
  };

  await User.findByIdAndUpdate(chessTrionUserId, {
    $set: {
      lichessId: account.id,
      lichessUsername: account.username,
      lichessRatings: ratings,
      lichessLinkedAt: new Date(),
    },
  });

  console.log("=== FETCHING GAMES ===", account.username);
  const rawGames = await fetchRecentGames(account.username, accessToken, 50);
  console.log("=== RAW GAMES COUNT ===", rawGames.length);

  let imported = 0;
  let relinked = 0;
  let skipped = 0;

  for (const g of rawGames) {
    const parsed = parseLichessGame(g, account.id);
    if (!parsed.externalId || parsed.totalMoves === 0) { skipped += 1; continue; }
    if (!parsed.myColor) { skipped += 1; continue; }

    const existing = await Game.findOne({ source: "lichess", externalId: parsed.externalId });

if (existing) {
  // ✅ Force re-link to the CURRENT user (fixes stale/wrong user references)
  const whiteUser = parsed.myColor === "white" ? chessTrionUserId : null;
  const blackUser = parsed.myColor === "black" ? chessTrionUserId : null;
  await Game.updateOne(
    { _id: existing._id },
    { $set: { whiteUser, blackUser } }
  );
  relinked += 1;
  continue;
}

    const whiteUser = parsed.myColor === "white" ? chessTrionUserId : null;
    const blackUser = parsed.myColor === "black" ? chessTrionUserId : null;

    const game = await Game.create({
      gameId: `lichess-${parsed.externalId}`,
      whiteUser,
      blackUser,
      whitePlayer: parsed.whitePlayer,
      blackPlayer: parsed.blackPlayer,
      winner: parsed.winner,
      timeMode: parsed.timeMode,
      timeControl: parsed.timeControl,
      increment: parsed.increment,
      totalMoves: parsed.totalMoves,
      source: "lichess",
      externalId: parsed.externalId,
      whiteRating: parsed.whiteRating,
      blackRating: parsed.blackRating,
      createdAt: parsed.createdAt,
    });

    await GameMove.create({
      game: game._id,
      moves: parsed.moves,
    });

    imported += 1;
  }

  console.log("=== SYNC DONE ===", { imported, relinked, skipped });

  return {
    account: { id: account.id, username: account.username },
    ratings,
    imported: imported + relinked,
  };
}

module.exports = {
  buildAuthUrl,
  exchangeCodeForToken,
  fetchAccount,
  fetchRecentGames,
  syncLichessUser,
};