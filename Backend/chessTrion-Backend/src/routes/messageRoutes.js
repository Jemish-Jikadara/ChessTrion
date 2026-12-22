const express = require("express");
const {
  getConversations,
  getMessages,
  sendMessage,
} = require("../controllers/messageController");
const { isAuthenticated } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/api/messages/conversations", isAuthenticated, getConversations);
router.get("/api/messages/:userId", isAuthenticated, getMessages);
router.post("/api/messages/:userId", isAuthenticated, sendMessage);

module.exports = router;