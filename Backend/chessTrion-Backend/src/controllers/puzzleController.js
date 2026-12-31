const Puzzle = require("../models/Puzzle");
const PuzzleAttempt = require("../models/PuzzleAttempt");
const Rating = require("../models/Rating");
const Statistic = require("../models/Statistic");
const { updatePuzzleRating } = require("../utils/rating");
const { Chess } = require("chess.js");

function getUserId(req) {
  return req.session?.user?.id || req.session?.user?._id || null;
}

function isValidUci(uci) {
  return typeof uci === "string" && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci);
}

function playUci(chess, m) {
  return chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
}

// Solution in readable form (Qh7+, Nxf7), without the opponent's setup move
function getSolutionSan(puzzle) {
  const chess = new Chess(puzzle.fen);
  return puzzle.moves.map((m) => playUci(chess, m).san).slice(1);
}

// Any checkmating move is accepted as correct
function isMatingMove(puzzle, index, uci) {
  try {
    const chess = new Chess(puzzle.fen);
    for (let i = 0; i < index; i++) playUci(chess, puzzle.moves[i]);
    if (!playUci(chess, uci)) return false;
    return Boolean(chess.isCheckmate?.() ?? chess.in_checkmate?.());
  } catch {
    return false;
  }
}

// Updates rating, stats and saves the attempt
async function recordResult(userId, puzzle, solved, movesPlayed) {
  const rating = await updatePuzzleRating(userId, puzzle.rating, solved);
  if (!userId) return rating;

  try {
    if (solved) {
      const stat = await Statistic.findOne({ user: userId });
      const streak = (stat?.puzzleStreak ?? 0) + 1;
      const best = Math.max(stat?.puzzleBestStreak ?? 0, streak);
      await Statistic.updateOne(
        { user: userId },
        {
          $inc: { puzzleSolved: 1, puzzleGames: 1 },
          $set: { puzzleStreak: streak, puzzleBestStreak: best },
        },
        { upsert: true }
      );
    } else {
      await Statistic.updateOne(
        { user: userId },
        { $inc: { puzzleFailed: 1, puzzleGames: 1 }, $set: { puzzleStreak: 0 } },
        { upsert: true }
      );
    }
  } catch (e) {
    console.error("puzzle stat update error:", e);
  }

  await PuzzleAttempt.create({
    user: userId,
    puzzle: puzzle._id,
    puzzleId: puzzle.puzzleId,
    solved,
    ratingBefore: rating?.oldRating ?? 1200,
    ratingAfter: rating?.newRating ?? 1200,
    puzzleRating: puzzle.rating,
    delta: rating?.delta ?? 0,
    movesPlayed,
  });

  return rating;
}

function ratingFields(rating) {
  return {
    ratingBefore: rating?.oldRating,
    ratingAfter: rating?.newRating,
    delta: rating?.delta,
    peak: rating?.peak,
  };
}

async function pickNextPuzzleForUser(userId) {
  const ratingDoc = userId ? await Rating.findOne({ user: userId }).lean() : null;
  const userRating = ratingDoc?.puzzleRating ?? 1200;
  const WINDOW = 150;
  const minR = userRating - WINDOW;
  const maxR = userRating + WINDOW;

  let recentIds = [];
  if (userId) {
    const recent = await PuzzleAttempt.find({ user: userId })
      .sort({ createdAt: -1 }).limit(200).select("puzzleId").lean();
    recentIds = recent.map((r) => r.puzzleId);
  }

  const baseMatch = { isActive: true, rating: { $gte: minR, $lte: maxR } };
  if (recentIds.length) baseMatch.puzzleId = { $nin: recentIds };

  const matches = [
    baseMatch,
    { isActive: true, rating: { $gte: minR - 300, $lte: maxR + 300 } },
    { isActive: true },
  ];

  for (const match of matches) {
    const found = await Puzzle.aggregate([{ $match: match }, { $sample: { size: 1 } }]);
    if (found.length) return found[0];
  }
  return null;
}

// GET /api/puzzles/next
async function getNextPuzzle(req, res) {
  try {
    const userId = getUserId(req);
    const puzzle = await pickNextPuzzleForUser(userId);

    if (!puzzle) {
      return res.status(404).json({
        success: false,
        message: "No puzzles available yet. Run the import script first.",
      });
    }

    const ratingDoc = userId ? await Rating.findOne({ user: userId }).lean() : null;

    // Lichess format: moves[0] is the opponent's move, solver starts at moves[1]
    const chess = new Chess(puzzle.fen);
    const setup = playUci(chess, puzzle.moves[0]);

    return res.json({
      success: true,
      puzzle: {
        id: puzzle._id,
        puzzleId: puzzle.puzzleId,
        prevFen: puzzle.fen,
        fen: chess.fen(),
        setupMove: { from: setup.from, to: setup.to },
        solverColor: chess.turn(),
        rating: puzzle.rating,
        themes: puzzle.themes || [],
        gameUrl: puzzle.gameUrl || "",
      },
      userPuzzleRating: ratingDoc?.puzzleRating ?? 1200,
      userPuzzlePeak: ratingDoc?.puzzlePeak ?? 1200,
    });
  } catch (err) {
    console.error("getNextPuzzle error:", err);
    return res.status(500).json({ success: false, message: "Failed to load puzzle." });
  }
}

// POST /api/puzzles/:id/move
async function submitMove(req, res) {
  try {
    const userId = getUserId(req);
    const { uci, movesPlayed } = req.body || {};

    if (!isValidUci(uci)) {
      return res.status(400).json({ success: false, message: "Invalid move." });
    }

    const puzzle = await Puzzle.findById(req.params.id);
    if (!puzzle) {
      return res.status(404).json({ success: false, message: "Puzzle not found." });
    }

    const played = Array.isArray(movesPlayed) ? movesPlayed.slice() : [];

    // Solver's moves are at indices 1, 3, 5...
    const expectedIndex = played.length * 2 + 1;
    const expectedMove = puzzle.moves[expectedIndex];
    if (!expectedMove) {
      return res.status(400).json({ success: false, message: "Puzzle already complete." });
    }

    const norm = (m) => (m.length === 4 ? m + "q" : m);
    const mate = isMatingMove(puzzle, expectedIndex, uci);
    const correct = mate || norm(uci) === norm(expectedMove);

    if (!correct) {
      const rating = await recordResult(userId, puzzle, false, [...played, uci]);
      return res.json({
        success: true,
        correct: false,
        solved: false,
        message: "Wrong move — puzzle failed.",
        ...ratingFields(rating),
        solution: getSolutionSan(puzzle),
        solutionMoves: puzzle.moves.slice(expectedIndex),
      });
    }

    const prefixLength = expectedIndex + 1;
    const isSolved = mate || prefixLength >= puzzle.moves.length;

    if (isSolved) {
      const rating = await recordResult(userId, puzzle, true, [...played, uci]);
      return res.json({
        success: true,
        correct: true,
        solved: true,
        message: "Puzzle solved!",
        ...ratingFields(rating),
        solution: getSolutionSan(puzzle),
      });
    }

    // Replay from the start (including moves[0]), then play the opponent's reply
    const chess = new Chess(puzzle.fen);
    for (let i = 0; i < prefixLength; i++) playUci(chess, puzzle.moves[i]);

    const reply = puzzle.moves[prefixLength];
    const replyMove = playUci(chess, reply);
    if (!replyMove) {
      return res.status(500).json({ success: false, message: "Puzzle reply error." });
    }

    return res.json({
      success: true,
      correct: true,
      solved: false,
      reply: {
        uci: reply,
        san: replyMove.san,
        from: replyMove.from,
        to: replyMove.to,
        promotion: replyMove.promotion || null,
      },
      fenAfter: chess.fen(),
    });
  } catch (err) {
    console.error("submitMove error:", err);
    return res.status(500).json({ success: false, message: "Failed to validate move." });
  }
}

// POST /api/puzzles/:id/give-up
async function giveUp(req, res) {
  try {
    const userId = getUserId(req);
    const puzzle = await Puzzle.findById(req.params.id);
    if (!puzzle) {
      return res.status(404).json({ success: false, message: "Puzzle not found." });
    }
    const played = Array.isArray(req.body?.movesPlayed) ? req.body.movesPlayed : [];
    const rating = await recordResult(userId, puzzle, false, played);
    return res.json({
      success: true,
      solved: false,
      message: "Puzzle given up.",
      ...ratingFields(rating),
      solution: getSolutionSan(puzzle),
      solutionMoves: puzzle.moves.slice(played.length * 2 + 1),
    });
  } catch (err) {
    console.error("giveUp error:", err);
    return res.status(500).json({ success: false, message: "Failed to give up." });
  }
}

// GET /api/puzzles/stats
async function getPuzzleStats(req, res) {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: "Please login." });
    }
    const rating = await Rating.findOne({ user: userId }).lean();
    const stat = await Statistic.findOne({ user: userId }).lean();
    const recent = await PuzzleAttempt.find({ user: userId })
      .sort({ createdAt: -1 }).limit(20)
      .select("solved delta puzzleRating createdAt puzzleId").lean();
    return res.json({
      success: true,
      puzzleRating: rating?.puzzleRating ?? 1200,
      puzzlePeak: rating?.puzzlePeak ?? 1200,
      solved: stat?.puzzleSolved ?? 0,
      failed: stat?.puzzleFailed ?? 0,
      games: stat?.puzzleGames ?? 0,
      streak: stat?.puzzleStreak ?? 0,
      bestStreak: stat?.puzzleBestStreak ?? 0,
      recent,
    });
  } catch (err) {
    console.error("getPuzzleStats error:", err);
    return res.status(500).json({ success: false, message: "Failed to load stats." });
  }
}

module.exports = { getNextPuzzle, submitMove, giveUp, getPuzzleStats };