const Tournament = require("../models/Tournament");
const Medal = require("../models/Medal");
const Rating = require("../models/Rating");
const Statistic = require("../models/Statistic");
const { isAuthenticated } = require("../middleware/authMiddleware");
const {
  startTournament,
  emitRoundMatches,
} = require("../utils/tournamentScheduler");

// ── CREATE ─────────────────────────────────────────────────────
async function createTournament(req, res) {
  try {
    const {
      name, description, format, mode, minutes, increment,
      minRating, maxPlayers, rated, startTime,
    } = req.body;

    if (!name || !format || !mode || !minutes || !maxPlayers || !startTime) {
      return res.status(400).json({ success: false, message: "Missing required fields." });
    }
    if (!["swiss", "round-robin"].includes(format)) {
      return res.status(400).json({ success: false, message: "Invalid format." });
    }
    if (!["rapid", "blitz", "bullet"].includes(mode)) {
      return res.status(400).json({ success: false, message: "Invalid mode." });
    }
    if (format === "round-robin" && maxPlayers > 8) {
      return res.status(400).json({ success: false, message: "Round-Robin supports max 8 players." });
    }

    const t = await Tournament.create({
      name: name.trim(),
      description: (description || "").trim(),
      creator: req.session.user.id,
      creatorUsername: req.session.user.username || "Player",
      format,
      mode,
      timeControl: { minutes, increment: increment || 0, label: `${minutes}+${increment || 0}` },
      minRating: minRating || 0,
      maxPlayers,
      rated: rated !== false,
      startTime: new Date(startTime),
      status: "upcoming",
    });

    res.status(201).json({ success: true, tournament: t });
  } catch (err) {
    console.error("createTournament error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
}

// ── LIST (soonest first, searchable) ───────────────────────────
async function listTournaments(req, res) {
  try {
    const { search, status } = req.query;
    const filter = {};
    if (status && ["upcoming", "ongoing", "completed"].includes(status)) {
      filter.status = status;
    } else {
      filter.status = { $in: ["upcoming", "ongoing"] };
    }
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { creatorUsername: { $regex: search, $options: "i" } },
      ];
    }
    const list = await Tournament.find(filter)
      .sort({ startTime: 1 })
      .limit(50)
      .lean();

    res.json({ success: true, tournaments: list });
  } catch (err) {
    console.error("listTournaments error:", err);
    res.status(500).json({ success: false, message: "Failed to load tournaments." });
  }
}

// ── DETAIL ─────────────────────────────────────────────────────
async function getTournament(req, res) {
  try {
    const t = await Tournament.findById(req.params.id).lean();
    if (!t) return res.status(404).json({ success: false, message: "Tournament not found." });
    res.json({ success: true, tournament: t });
  } catch (err) {
    console.error("getTournament error:", err);
    res.status(404).json({ success: false, message: "Tournament not found." });
  }
}

// ── JOIN ───────────────────────────────────────────────────────
async function joinTournament(req, res) {
  try {
    const t = await Tournament.findById(req.params.id);
    if (!t) return res.status(404).json({ success: false, message: "Tournament not found." });
    if (t.status !== "upcoming") {
      return res.status(400).json({ success: false, message: "Tournament already started." });
    }
    const userId = req.session.user.id;
    if (t.players.some((p) => p.user.toString() === userId)) {
      return res.status(400).json({ success: false, message: "You are already in this tournament." });
    }
    if (t.players.length >= t.maxPlayers) {
      return res.status(400).json({ success: false, message: "Tournament is full." });
    }

    // Entry barrier: minRating check on the mode
    if (t.minRating > 0) {
      const ratingDoc = await Rating.findOne({ user: userId });
      const field = `${t.mode}Rating`;
      const myRating = ratingDoc ? ratingDoc[field] : 1200;
      if (myRating < t.minRating) {
        return res.status(403).json({
          success: false,
          message: `You need ${t.minRating}+ ${t.mode} rating to join. Yours is ${myRating}.`,
        });
      }
    }

    const ratingDoc = await Rating.findOne({ user: userId });
    const field = `${t.mode}Rating`;
    t.players.push({
      user: userId,
      username: req.session.user.username || "Player",
      ratingAtEntry: ratingDoc ? ratingDoc[field] : 1200,
    });
    await t.save();

    res.json({ success: true, tournament: t });
  } catch (err) {
    console.error("joinTournament error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
}

// ── LEAVE (only before start) ──────────────────────────────────
async function leaveTournament(req, res) {
  try {
    const t = await Tournament.findById(req.params.id);
    if (!t) return res.status(404).json({ success: false, message: "Tournament not found." });
    if (t.status !== "upcoming") {
      return res.status(400).json({ success: false, message: "Cannot leave after start." });
    }
    const userId = req.session.user.id;
    t.players = t.players.filter((p) => p.user.toString() !== userId);
    await t.save();
    res.json({ success: true, tournament: t });
  } catch (err) {
    console.error("leaveTournament error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
}

// ── CANCEL (creator or admin) ──────────────────────────────────
async function cancelTournament(req, res) {
  try {
    const t = await Tournament.findById(req.params.id);
    if (!t) return res.status(404).json({ success: false, message: "Tournament not found." });
    const userId = req.session.user.id;
    const isAdmin = req.session.user.role === "admin";
    if (t.creator.toString() !== userId && !isAdmin) {
      return res.status(403).json({ success: false, message: "Not allowed." });
    }
    if (t.status === "completed") {
      return res.status(400).json({ success: false, message: "Already completed." });
    }
    t.status = "cancelled";
    t.cancelReason = req.body.reason || "Cancelled by creator";
    await t.save();
    res.json({ success: true, tournament: t });
  } catch (err) {
    console.error("cancelTournament error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
}

// ── FORCE START (creator/admin) ────────────────────────────────
async function forceStartTournament(req, res) {
  try {
    const t = await Tournament.findById(req.params.id);
    if (!t) return res.status(404).json({ success: false, message: "Tournament not found." });
    if (t.status !== "upcoming") {
      return res.status(400).json({ success: false, message: "Cannot start." });
    }
    if (t.players.length < 2) {
      return res.status(400).json({ success: false, message: "Need at least 2 players." });
    }
    await startTournament(t, req.app.get("io"), req.app.locals.addNotification);
    res.json({ success: true, tournament: t });
  } catch (err) {
    console.error("forceStartTournament error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
}

// ── STANDINGS ──────────────────────────────────────────────────
async function getStandings(req, res) {
  try {
    const t = await Tournament.findById(req.params.id)
      .select("standings podium status name")
      .lean();
    if (!t) return res.status(404).json({ success: false, message: "Tournament not found." });
    res.json({ success: true, standings: t.standings, podium: t.podium, status: t.status });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ── MY MEDALS ──────────────────────────────────────────────────
async function getMyMedals(req, res) {
  try {
    const userId = req.session.user.id;
    const medals = await Medal.find({ user: userId }).sort({ earnedAt: -1 }).lean();
    const stat = await Statistic.findOne({ user: userId }).lean();
    res.json({
      success: true,
      medals,
      counters: {
        gold: stat?.goldMedals || 0,
        silver: stat?.silverMedals || 0,
        bronze: stat?.bronzeMedals || 0,
        tournamentsPlayed: stat?.tournamentsPlayed || 0,
        tournamentsWon: stat?.tournamentsWon || 0,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

module.exports = {
  createTournament,
  listTournaments,
  getTournament,
  joinTournament,
  leaveTournament,
  cancelTournament,
  forceStartTournament,
  getStandings,
  getMyMedals,
};