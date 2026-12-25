const express = require("express");
const {
  createTournament, listTournaments, getTournament,
  joinTournament, leaveTournament, cancelTournament,
  forceStartTournament, getStandings, getMyMedals,
} = require("../controllers/tournamentController");
const { isAuthenticated } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/api/tournaments", listTournaments);
router.get("/api/tournaments/:id", getTournament);
router.get("/api/tournaments/:id/standings", getStandings);

router.post("/api/tournaments", isAuthenticated, createTournament);
router.post("/api/tournaments/:id/join", isAuthenticated, joinTournament);
router.post("/api/tournaments/:id/leave", isAuthenticated, leaveTournament);
router.post("/api/tournaments/:id/cancel", isAuthenticated, cancelTournament);
router.post("/api/tournaments/:id/start", isAuthenticated, forceStartTournament);

router.get("/api/me/medals", isAuthenticated, getMyMedals);

module.exports = router;