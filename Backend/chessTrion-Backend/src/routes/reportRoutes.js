const express = require("express");
const { submitReport } = require("../controllers/reportController");
const { isAuthenticated } = require("../middleware/authMiddleware");

const router = express.Router();

router.post("/api/reports", isAuthenticated, submitReport);

module.exports = router;