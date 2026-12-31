const Game = require("../models/Game");
const GameMove = require("../models/GameMove");
const User = require("../models/User");
const Rating = require("../models/Rating");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { updateRatings } = require("../utils/rating");
const { Chess } = require("chess.js")

async function saveGame(req, res) {
    try {
        const {
            gameId,
            playerColor,
            timeMode,
            timeControl,
            increment,
            totalMoves,
            moves,
            tournamentId,
            matchId,
            round
        } = req.body;

        let { whiteUser, blackUser, whitePlayer, blackPlayer, winner } = req.body;

        if (req.session.user && !whiteUser && !blackUser) {
            if (playerColor === "w") whiteUser = req.session.user.id;
            else if (playerColor === "b") blackUser = req.session.user.id;
        }

        if (gameId) {
            const existing = await Game.findOne({ gameId });

            if (existing) {
                const io = req.app.get("io");
                if (io) {
                    io.to(gameId).emit("gameSaved", {
                        roomId: gameId,
                        gameId: String(existing._id)
                    });
                }
                return res.status(200).json({
                    success: true,
                    game: existing
                });
            }
        }

        const game = await Game.create({
            gameId: gameId || undefined,
            whiteUser: whiteUser || undefined,
            blackUser: blackUser || undefined,
            whitePlayer,
            blackPlayer,
            winner,
            timeMode,
            timeControl,
            increment,
            totalMoves,
            tournamentId: tournamentId || null,
            matchId: matchId || null,
            round: round || null
        });

        await GameMove.create({
            game: game._id,
            moves: Array.isArray(moves) ? moves : []
        });

        if (gameId) {
            const io = req.app.get("io");
            if (io) {
                io.to(gameId).emit("gameSaved", {
                    roomId: gameId,
                    gameId: String(game._id)
                });
            }
        }

        // ── Skip ratings for unrated tournaments ─────
        let skipRating = false;
        if (tournamentId) {
            try {
                const Tournament = require("../models/Tournament");
                const trn = await Tournament.findById(tournamentId);
                if (trn && trn.rated === false) skipRating = true;
            } catch (trnLookupErr) {
                console.error("Tournament lookup error:", trnLookupErr);
            }
        }

        if (!skipRating && whiteUser && blackUser && String(whiteUser) !== String(blackUser)) {
            try {
                await updateRatings(whiteUser, blackUser, winner, timeMode);

                if (req.session.user) {
                    const currentRating = await Rating.findOne({
                        user: req.session.user.id
                    });

                    if (currentRating) {
                        req.session.user.rapidRating = currentRating.rapidRating;
                        req.session.user.blitzRating = currentRating.blitzRating;
                        req.session.user.bulletRating = currentRating.bulletRating;
                    }
                }
            } catch (ratingErr) {
                console.error("Error updating ratings:", ratingErr);
            }
        }

        // ── Report tournament match result ───────────
        if (tournamentId && matchId) {
            try {
                const { reportMatchResult } = require("../utils/tournamentScheduler");
                await reportMatchResult(
                    tournamentId,
                    matchId,
                    winner,
                    gameId,
                    req.app.get("io"),
                    req.app.locals.addNotification
                );
            } catch (trnErr) {
                console.error("Tournament reportMatchResult error:", trnErr);
            }
        }

        res.status(201).json({
            success: true,
            game
        });

    } catch (error) {
        console.error("Error saving game:", error);

        res.status(400).json({
            success: false,
            message: error.message
        });
    }
}

async function getRecentGames(req, res) {
    try {
        const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
        const games = await Game.find()
            .sort({ createdAt: -1 })
            .limit(limit)
            .lean();

        res.json({ success: true, games });
    } catch (error) {
        console.error("Error loading games:", error);
        res.status(500).json({ success: false, message: "Failed to load games" });
    }
}

async function getReplay(req, res) {
    try {
        const game = await Game.findById(req.params.id).lean();

        if (!game) {
            return res.status(404).json({ success: false, message: "Game not found" });
        }

        const gameMoves = await GameMove.findOne({
            game: game._id
        }).lean();

        game.moves = gameMoves ? gameMoves.moves : [];

        res.json({ success: true, game });

    } catch (error) {
        console.error("Error loading replay:", error);
        res.status(404).json({ success: false, message: "Game not found" });
    }
}

// ── LEADERBOARD (top N + current user's position) ──────────────
async function getLeaderboard(req, res) {
    try {
        const allowed = ["rapid", "blitz", "bullet"];
        const mode = allowed.includes(req.query.mode) ? req.query.mode : "rapid";
        const limit = Math.min(parseInt(req.query.limit, 10) || 10, 100);

        const ratingField = `${mode}Rating`;
        const peakField   = `${mode}Peak`;
        const gamesField  = `${mode}Games`;
        const winsField   = `${mode}Wins`;
        const lossesField = `${mode}Losses`;
        const drawsField  = `${mode}Draws`;

        const basePipeline = [
            {
                $lookup: {
                    from: "users",
                    localField: "user",
                    foreignField: "_id",
                    as: "userData",
                },
            },
            { $unwind: "$userData" },
            {
                $lookup: {
                    from: "statistics",
                    localField: "user",
                    foreignField: "user",
                    as: "stats",
                },
            },
            { $unwind: { path: "$stats", preserveNullAndEmptyArrays: true } },
            // Only include players who have actually played this mode
            { $match: { [`stats.${gamesField}`]: { $gt: 0 } } },
        ];

        const projectShape = {
            _id: 0,
            userId:       "$user",
            username:     "$userData.username",
            country:      "$userData.country",
            profileImage: "$userData.profileImage",
            rating:       `$${ratingField}`,
            peak:         `$${peakField}`,
            games:        `$stats.${gamesField}`,
            wins:         `$stats.${winsField}`,
            losses:       `$stats.${lossesField}`,
            draws:        `$stats.${drawsField}`,
        };

        // Top N
        const rows = await Rating.aggregate([
            ...basePipeline,
            { $sort: { [ratingField]: -1 } },
            { $limit: limit },
            { $project: projectShape },
        ]);

        const leaderboard = rows.map((r, i) => ({
            ...r,
            rank: i + 1,
            winRate: r.games ? Math.round((r.wins / r.games) * 100) : 0,
        }));

        // ── Current user's position ──
        let me = null;
        
        // Check session first, then JWT token
        let sessionId = req.session && req.session.user && req.session.user.id;
        
        if (!sessionId) {
            const authHeader = req.headers.authorization;
            if (authHeader && authHeader.startsWith("Bearer ")) {
                try {
                    const decoded = jwt.verify(
                        authHeader.slice(7), 
                        process.env.JWT_SECRET || "ChessTrionjwtsecret"
                    );
                    sessionId = decoded.id;
                } catch (err) {
                    // Invalid token, ignore
                }
            }
        }

        if (sessionId && mongoose.isValidObjectId(sessionId)) {
            const userId = new mongoose.Types.ObjectId(String(sessionId));

            const mineArr = await Rating.aggregate([
                ...basePipeline,
                { $match: { user: userId } },
                { $project: projectShape },
                { $limit: 1 },
            ]);

            if (mineArr.length > 0) {
                const u = mineArr[0];
                const higher = await Rating.aggregate([
                    ...basePipeline,
                    { $match: { [ratingField]: { $gt: u.rating } } },
                    { $count: "c" },
                ]);

                me = {
                    ...u,
                    rank: (higher[0] && higher[0].c ? higher[0].c : 0) + 1,
                    winRate: u.games ? Math.round((u.wins / u.games) * 100) : 0,
                };
            }
        }

        res.json({ success: true, mode, leaderboard, me });
    } catch (err) {
        console.error("Leaderboard error:", err);
        res.status(500).json({ success: false, message: "Failed to load leaderboard." });
    }
}
// ── POST /api/games/:id/review — start (or return cached) review ──
async function requestReview(req, res) {
  try {
    const gameId = req.params.id;
    if (!mongoose.isValidObjectId(gameId)) {
      return res.status(400).json({ success: false, message: "Invalid game id." });
    }

    const GameReview = require("../models/GameReview");
    const existing = await GameReview.findOne({ game: gameId }).lean();

    if (existing) {
      if (existing.status === "ready") {
        return res.json({ success: true, review: existing, cached: true });
      }
      if (existing.status === "running") {
        return res.json({ success: true, review: existing, cached: true });
      }
      // If status is "error" → retry: delete and recreate below
      await GameReview.deleteOne({ _id: existing._id });
    }

    // Create pending review doc
    const review = await GameReview.create({
      game: gameId,
      status: "pending",
      progress: 0,
    });

    // Kick off analysis async — don't await on request thread
    runReviewAsync(gameId, review._id).catch((err) =>
      console.error("runReviewAsync error:", err)
    );

    return res.json({ success: true, review, cached: false });
  } catch (err) {
    console.error("requestReview error:", err);
    return res.status(500).json({ success: false, message: "Failed to start review." });
  }
}

// ── GET /api/games/:id/review — fetch current review state ──
async function getReview(req, res) {
  try {
    const GameReview = require("../models/GameReview");
    const review = await GameReview.findOne({ game: req.params.id }).lean();
    if (!review) {
      return res.status(404).json({ success: false, message: "No review yet." });
    }
    return res.json({ success: true, review });
  } catch (err) {
    console.error("getReview error:", err);
    return res.status(500).json({ success: false, message: "Failed to load review." });
  }
}

// ── Background analysis (called by requestReview) ──
async function runReviewAsync(gameId, reviewId) {
  const GameReview = require("../models/GameReview");
  const { analyzePositions, getCategory } = require("../utils/reviewEngine");
  const { Chess } = require("chess.js");

  try {
    const game = await Game.findById(gameId).lean();
    if (!game) throw new Error("Game not found");

    const gameMoves = await GameMove.findOne({ game: gameId }).lean();
    const moves = gameMoves?.moves || [];

    if (moves.length === 0) {
      await GameReview.updateOne(
        { _id: reviewId },
        { $set: { status: "error", error: "No moves to analyze." } }
      );
      return;
    }

    // Replay moves to build FENs + SAN/UCI records
    const chess = new Chess();
    const fens = [chess.fen()];
    const moveRecords = [];

    for (const san of moves) {
      const m = chess.move(san);
      if (!m) break;
      fens.push(chess.fen());
      moveRecords.push({
        ply: moveRecords.length,
        san: m.san,
        uci: `${m.from}${m.to}${m.promotion || ""}`,
        color: m.color,
      });
    }

    await GameReview.updateOne(
      { _id: reviewId },
      { $set: { status: "running", progress: 5 } }
    );

    // Analyze every position at depth 18
    const { evaluations } = await analyzePositions(fens, 18);

    // Classify each move
    const moveReviews = moveRecords.map((moveRec, index) => {
      const before = evaluations[index];
      const after = evaluations[index + 1];
      // Convert Stockfish (side-to-move POV) to white POV
      const beforeWhite = before.scoreCp * (index % 2 === 0 ? 1 : -1);
      const afterWhite = after.scoreCp * ((index + 1) % 2 === 0 ? 1 : -1);
      // Convert white POV to mover POV
      const beforeMover = moveRec.color === "w" ? beforeWhite : -beforeWhite;
      const afterMover = moveRec.color === "w" ? afterWhite : -afterWhite;
      const loss = Math.max(0, beforeMover - afterMover);
      const isBest = moveRec.uci === before.bestMove;
      return {
        ...moveRec,
        loss,
        beforeMover,
        bestMove: before.bestMove,
        category: getCategory(loss, isBest, beforeMover, index),
      };
    });

    // Accuracy per side
    const calcAccuracy = (color) => {
      const losses = moveReviews.filter((m) => m.color === color).map((m) => m.loss);
      if (!losses.length) return 0;
      const sum = losses.reduce((s, l) => s + Math.max(0, 100 - Math.sqrt(l) * 3), 0);
      return Math.round((sum / losses.length) * 10) / 10;
    };

    await GameReview.updateOne(
      { _id: reviewId },
      {
        $set: {
          status: "ready",
          progress: 100,
          evaluations,
          moves: moveReviews,
          whiteAccuracy: calcAccuracy("w"),
          blackAccuracy: calcAccuracy("b"),
        },
      }
    );
  } catch (err) {
    console.error("runReviewAsync failed:", err);
    await GameReview.updateOne(
      { _id: reviewId },
      { $set: { status: "error", error: err.message || "Analysis failed" } }
    );
  }
}

module.exports = {
    saveGame,
    getRecentGames,
    getReplay,
    getLeaderboard,
    requestReview,
    getReview,
};