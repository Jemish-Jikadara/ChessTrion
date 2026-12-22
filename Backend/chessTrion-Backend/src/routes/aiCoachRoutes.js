const express = require("express");
const {
  chatWithCoach,
  getCoachHistory,
  clearCoachHistory,
} = require("../controllers/aiCoachController");
const { isAuthenticated } = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/api/ai-coach/chat", isAuthenticated, chatWithCoach);
router.get("/api/ai-coach/history", isAuthenticated, getCoachHistory);
router.delete("/api/ai-coach/history", isAuthenticated, clearCoachHistory);

module.exports = router;