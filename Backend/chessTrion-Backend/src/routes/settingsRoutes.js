const express = require("express");
const { showSettings, updateTheme, updatePreferences,updateMultiplePremove, deleteAccount } = require("../controllers/settingsController");
const { isAuthenticated } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/api/settings", isAuthenticated, showSettings);
router.post("/api/settings/theme", isAuthenticated, updateTheme);
router.post("/api/settings/preferences", isAuthenticated, updatePreferences);
router.post("/api/settings/delete-account", isAuthenticated, deleteAccount);
router.post('/api/settings/multiple-premove', isAuthenticated, updateMultiplePremove);

module.exports = router;