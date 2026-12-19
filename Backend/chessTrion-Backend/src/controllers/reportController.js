const Report = require("../models/Report");
const User = require("../models/User");

// ── SUBMIT REPORT (user reports opponent) ──────
async function submitReport(req, res) {
  try {
    if (!req.session?.user?.id) {
      return res.status(401).json({ success: false, message: "Please login first." });
    }

    const { reportedUsername, gameId, reason, description } = req.body;

    if (!reportedUsername || !reason) {
      return res.status(400).json({
        success: false,
        message: "reportedUsername and reason are required.",
      });
    }

    // Reported user dhundo
    const reportedUser = await User.findOne({ username: reportedUsername });
    if (!reportedUser) {
      return res.status(404).json({ success: false, message: "Reported user not found." });
    }

    // Self-report block karo
    if (String(reportedUser._id) === String(req.session.user.id)) {
      return res.status(400).json({ success: false, message: "You cannot report yourself." });
    }

    // Duplicate check — same user, same game, pending report
    const existing = await Report.findOne({
      reportedBy: req.session.user.id,
      reportedUser: reportedUser._id,
      gameId: gameId || null,
      status: "pending",
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: "You have already reported this player for this game.",
      });
    }

    const report = await Report.create({
      reportedBy: req.session.user.id,
      reportedUser: reportedUser._id,
      gameId: gameId || null,
      reason,
      description: description || "",
    });

    return res.status(201).json({
      success: true,
      message: "Report submitted successfully. Admin will review it soon.",
      reportId: report._id,
    });
  } catch (error) {
    console.error("Submit report error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

module.exports = { submitReport };