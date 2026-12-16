const User = require("../models/User");
const Rating = require("../models/Rating");
const Friend = require("../models/Friend");
const Statistic = require("../models/Statistic");
const Game = require("../models/Game");
const GameMove = require("../models/GameMove");

async function showSettings(req, res) {
  try {
    const user = await User.findById(req.session.user.id).lean();
    res.json({ success: true, user });
  } catch (error) {
    res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

async function updateTheme(req, res) {
  try {
    const { boardTheme } = req.body;
    const allowed = [
      "classic", "midnight", "forest", "ocean", "ruby", "walnut",
      "lavender", "coral", "slate", "mint", "sunset", "sand",
      "cyberpunk", "ice", "grape", "rose"
    ];

    if (!allowed.includes(boardTheme)) {
      return res.status(400).json({ success: false, message: "Invalid theme." });
    }

    await User.findByIdAndUpdate(req.session.user.id, { boardTheme });
    req.session.user.boardTheme = boardTheme;

    req.session.save((err) => {
      if (err) console.error("Session save error (theme):", err);
      res.json({ success: true, boardTheme });
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
}

// ── MULTIPLE PREMOVE TOGGLE ───────────────────────
async function updateMultiplePremove(req, res) {
  try {
    if (!req.session?.user?.id) {
      return res.status(401).json({ success: false, message: "Please login first." });
    }

    const { multiplePremove } = req.body;
    if (typeof multiplePremove !== "boolean") {
      return res.status(400).json({ success: false, message: "Invalid value." });
    }

    await User.findByIdAndUpdate(req.session.user.id, { multiplePremove });
    if (req.session.user) {
      req.session.user.multiplePremove = multiplePremove;
    }

    req.session.save((err) => {
      if (err) console.error("Session save error (premove):", err);
      res.json({ success: true, multiplePremove });
    });
  } catch (error) {
    console.error("Update multiple premove error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
}

async function updatePreferences(req, res) {
  try {
    const allowedPieceStyles = [
      "classic", "neon", "gold", "ice", "ruby", "emerald",
      "sapphire", "violet", "copper", "monochrome", "arcade",
      "cathedral", "clover", "falcon", "metro", "onyx",
      "pearl", "prism", "regent", "scroll", "gothic", "imperial",
      "loop", "mecha", "mochi", "opal", "pharaoh", "shogun", "spire",
      "backend"
    ];
    const updates = {};
    const { pieceStyle, moveSoundsEnabled } = req.body;

    if (pieceStyle !== undefined) {
      if (!allowedPieceStyles.includes(pieceStyle)) {
        return res.status(400).json({ success: false, message: "Invalid piece style." });
      }
      updates.pieceStyle = pieceStyle;
    }

    if (moveSoundsEnabled !== undefined) {
      if (typeof moveSoundsEnabled !== "boolean") {
        return res.status(400).json({ success: false, message: "Sound preference must be a boolean." });
      }
      updates.moveSoundsEnabled = moveSoundsEnabled;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, message: "No preferences provided." });
    }

    await User.findByIdAndUpdate(req.session.user.id, { $set: updates });
    Object.assign(req.session.user, updates);
    res.json({ success: true, ...updates });
  } catch (error) {
    console.error("Update preferences error:", error);
    res.status(500).json({ success: false, message: "Could not save your preferences." });
  }
}

async function deleteAccount(req, res) {
  try {
    const userId = req.session.user.id;

    // Pehle saari games find karo jisme user involved hai
    const userGames = await Game.find({
      $or: [{ whiteUser: userId }, { blackUser: userId }]
    });

    const gameIds = userGames.map(g => g._id);

    // Saara data delete karo
    await GameMove.deleteMany({ game: { $in: gameIds } });
    await Game.deleteMany({ $or: [{ whiteUser: userId }, { blackUser: userId }] });
    await Rating.deleteOne({ user: userId });
    await Statistic.deleteOne({ user: userId });
    await Friend.deleteOne({ user: userId });

    // Dusre users ke friend lists se bhi hatao
    await Friend.updateMany(
      { $or: [{ friends: userId }, { friendRequests: userId }] },
      { $pull: { friends: userId, friendRequests: userId } }
    );

    await User.findByIdAndDelete(userId);

    // Session destroy karo
    req.session.destroy((err) => {
      if (err) {
        return res.status(500).json({ success: false, message: "Logout failed." });
      }
      res.clearCookie("connect.sid");
      return res.json({ success: true, message: "Account deleted successfully." });
    });

  } catch (error) {
    console.error("Delete account error:", error);
    res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

module.exports = { showSettings, updateTheme, updatePreferences,updateMultiplePremove, deleteAccount };
