const Report = require("../models/Report");
const User = require("../models/User");

// ── GET ALL REPORTS (filter by status) ──────────
async function getReports(req, res) {
  try {
    const { status = "pending", page = 1, limit = 20 } = req.query;

    const query = {};
    if (status !== "all") query.status = status;

    const reports = await Report.find(query)
      .populate("reportedBy", "username email profileImage")
      .populate("reportedUser", "username email profileImage isSuspended isBanned")
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip((Number(page) - 1) * Number(limit))
      .lean();

    const total = await Report.countDocuments(query);

    return res.json({
      success: true,
      reports,
      total,
      page: Number(page),
      totalPages: Math.ceil(total / Number(limit)),
    });
  } catch (error) {
    console.error("Get reports error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

// ── SUSPEND USER ────────────────────────────────
async function suspendUser(req, res) {
  try {
    const { userId } = req.params;
    const { days = 7, reason = "" } = req.body;

    if (!days || days < 1 || days > 365) {
      return res.status(400).json({ success: false, message: "Days must be between 1 and 365." });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    if (user.role === "admin") {
      return res.status(403).json({ success: false, message: "Cannot suspend an admin." });
    }

    const suspendedUntil = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    user.isSuspended = true;
    user.suspendedUntil = suspendedUntil;
    user.suspendReason = reason || "Violation of rules";
    await user.save();

    return res.json({
      success: true,
      message: `User suspended for ${days} days.`,
      suspendedUntil,
    });
  } catch (error) {
    console.error("Suspend user error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

// ── BAN USER (permanent) ────────────────────────
async function banUser(req, res) {
  try {
    const { userId } = req.params;
    const { reason = "" } = req.body;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    if (user.role === "admin") {
      return res.status(403).json({ success: false, message: "Cannot ban an admin." });
    }

    user.isBanned = true;
    user.banReason = reason || "Violation of rules";
    await user.save();

    return res.json({
      success: true,
      message: "User permanently banned.",
    });
  } catch (error) {
    console.error("Ban user error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

// ── UNSUSPEND USER ──────────────────────────────
async function unsuspendUser(req, res) {
  try {
    const { userId } = req.params;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    user.isSuspended = false;
    user.suspendedUntil = null;
    user.suspendReason = "";
    await user.save();

    return res.json({ success: true, message: "User unsuspended." });
  } catch (error) {
    console.error("Unsuspend user error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

// ── UNBAN USER ──────────────────────────────────
async function unbanUser(req, res) {
  try {
    const { userId } = req.params;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    user.isBanned = false;
    user.banReason = "";
    await user.save();

    return res.json({ success: true, message: "User unbanned." });
  } catch (error) {
    console.error("Unban user error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

// ── DISMISS REPORT ──────────────────────────────
async function dismissReport(req, res) {
  try {
    const { reportId } = req.params;

    const report = await Report.findById(reportId);
    if (!report) {
      return res.status(404).json({ success: false, message: "Report not found." });
    }

    report.status = "dismissed";
    report.reviewedBy = req.session.user.id;
    report.reviewedAt = new Date();
    report.actionTaken = "none";
    await report.save();

    return res.json({ success: true, message: "Report dismissed." });
  } catch (error) {
    console.error("Dismiss report error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

// ── GET ALL USERS (for admin management) ────────
async function getUsers(req, res) {
  try {
    const { search = "", page = 1, limit = 20 } = req.query;

    const query = {};
    if (search) {
      query.$or = [
        { username: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
      ];
    }

    const users = await User.find(query)
      .select("username email role isSuspended isBanned suspendedUntil profileImage createdAt")
      .sort({ createdAt: -1 })
      .limit(Number(limit))
      .skip((Number(page) - 1) * Number(limit))
      .lean();

    const total = await User.countDocuments(query);

    return res.json({
      success: true,
      users,
      total,
      page: Number(page),
      totalPages: Math.ceil(total / Number(limit)),
    });
  } catch (error) {
    console.error("Get users error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

// ── ADMIN STATS ─────────────────────────────────
async function getAdminStats(req, res) {
  try {
    const [pendingReports, totalReports, totalUsers, suspendedUsers, bannedUsers] =
      await Promise.all([
        Report.countDocuments({ status: "pending" }),
        Report.countDocuments(),
        User.countDocuments(),
        User.countDocuments({ isSuspended: true }),
        User.countDocuments({ isBanned: true }),
      ]);

    return res.json({
      success: true,
      stats: {
        pendingReports,
        totalReports,
        totalUsers,
        suspendedUsers,
        bannedUsers,
      },
    });
  } catch (error) {
    console.error("Get admin stats error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong." });
  }
}
// ── MAKE ADMIN ──────────────────────────────────
async function makeAdmin(req, res) {
  try {
    const { userId } = req.params;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    if (user.role === "admin") {
      return res.status(400).json({ success: false, message: "User is already an admin." });
    }

    user.role = "admin";
    await user.save();

    return res.json({
      success: true,
      message: `${user.username} is now an admin.`,
    });
  } catch (error) {
    console.error("Make admin error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

// ── REMOVE ADMIN ────────────────────────────────
async function removeAdmin(req, res) {
  try {
    const { userId } = req.params;

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    if (user.role !== "admin") {
      return res.status(400).json({ success: false, message: "User is not an admin." });
    }

    // Last admin ko remove mat karo
    const adminCount = await User.countDocuments({ role: "admin" });
    if (adminCount <= 1) {
      return res.status(400).json({
        success: false,
        message: "Cannot remove the last admin.",
      });
    }

    user.role = "player";
    await user.save();

    return res.json({
      success: true,
      message: `${user.username} is no longer an admin.`,
    });
  } catch (error) {
    console.error("Remove admin error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

module.exports = {
  getReports,
  suspendUser,
  banUser,
  unsuspendUser,
  unbanUser,
  dismissReport,
  getUsers,
  getAdminStats,
  makeAdmin,
  removeAdmin,
};