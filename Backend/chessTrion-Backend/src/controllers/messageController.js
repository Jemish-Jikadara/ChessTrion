const Message = require("../models/Message");
const User = require("../models/User");
const Friend = require("../models/Friend");

// ── GET CONVERSATIONS LIST ──────────────────────
async function getConversations(req, res) {
  try {
    const userId = req.session.user.id;

    // Get all messages where user is sender or receiver
    const messages = await Message.find({
      $or: [{ sender: userId }, { receiver: userId }],
    })
      .sort({ createdAt: -1 })
      .populate("sender", "username profileImage")
      .populate("receiver", "username profileImage")
      .lean();

    // Group by other user — keep last message
    const conversationMap = new Map();

    for (const msg of messages) {
      const otherUser =
        String(msg.sender._id) === String(userId) ? msg.receiver : msg.sender;
      const otherId = String(otherUser._id);

      if (!conversationMap.has(otherId)) {
        conversationMap.set(otherId, {
          user: otherUser,
          lastMessage: msg.message,
          lastTime: msg.createdAt,
          unreadCount: 0,
        });
      }

      // Count unread (messages where receiver is me and not read)
      if (String(msg.receiver._id) === String(userId) && !msg.read) {
        conversationMap.get(otherId).unreadCount += 1;
      }
    }

    const conversations = Array.from(conversationMap.values()).sort(
      (a, b) => new Date(b.lastTime) - new Date(a.lastTime)
    );

    return res.json({ success: true, conversations });
  } catch (error) {
    console.error("Get conversations error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

// ── GET MESSAGES WITH A FRIEND ──────────────────
async function getMessages(req, res) {
  try {
    const userId = req.session.user.id;
    const { userId: otherUserId } = req.params;

    if (!otherUserId) {
      return res.status(400).json({ success: false, message: "User ID required." });
    }

    // Check if they are friends
    const friendDoc = await Friend.findOne({ user: userId }).lean();
    const isFriend = friendDoc?.friends?.some(
      (id) => String(id) === String(otherUserId)
    );

    if (!isFriend) {
      return res.status(403).json({
        success: false,
        message: "You can only message your friends.",
      });
    }

    const otherUser = await User.findById(otherUserId)
      .select("username profileImage")
      .lean();

    if (!otherUser) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    const messages = await Message.find({
      $or: [
        { sender: userId, receiver: otherUserId },
        { sender: otherUserId, receiver: userId },
      ],
    })
      .sort({ createdAt: 1 })
      .lean();

    // Mark messages as read
    await Message.updateMany(
      { sender: otherUserId, receiver: userId, read: false },
      { $set: { read: true } }
    );

    return res.json({
      success: true,
      messages,
      otherUser,
    });
  } catch (error) {
    console.error("Get messages error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

// ── SEND MESSAGE (REST fallback) ────────────────
async function sendMessage(req, res) {
  try {
    const userId = req.session.user.id;
    const { userId: receiverId } = req.params;
    const { message } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, message: "Message is required." });
    }

    if (message.length > 1000) {
      return res.status(400).json({ success: false, message: "Message too long." });
    }

    // Check friendship
    const friendDoc = await Friend.findOne({ user: userId }).lean();
    const isFriend = friendDoc?.friends?.some(
      (id) => String(id) === String(receiverId)
    );

    if (!isFriend) {
      return res.status(403).json({
        success: false,
        message: "You can only message your friends.",
      });
    }

    const newMessage = await Message.create({
      sender: userId,
      receiver: receiverId,
      message: message.trim(),
    });

    return res.status(201).json({
      success: true,
      message: newMessage,
    });
  } catch (error) {
    console.error("Send message error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

module.exports = {
  getConversations,
  getMessages,
  sendMessage,
};