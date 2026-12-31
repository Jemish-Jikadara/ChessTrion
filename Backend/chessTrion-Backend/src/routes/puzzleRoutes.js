const express = require("express");
const {
  getNextPuzzle,
  submitMove,
  giveUp,
  getPuzzleStats,
} = require("../controllers/puzzleController");
const { isAuthenticated } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/api/puzzles/next", isAuthenticated, getNextPuzzle);
router.post("/api/puzzles/:id/move", isAuthenticated, submitMove);
router.post("/api/puzzles/:id/give-up", isAuthenticated, giveUp);
router.get("/api/puzzles/stats", isAuthenticated, getPuzzleStats);

module.exports = router;