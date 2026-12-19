const express = require("express");
const {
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
} = require("../controllers/adminController");
const { isAuthenticated, isAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

// All admin routes — must be authenticated + admin
router.use("/api/admin", isAuthenticated, isAdmin);

router.get("/api/admin/stats", getAdminStats);
router.get("/api/admin/reports", getReports);
router.get("/api/admin/users", getUsers);

router.post("/api/admin/users/:userId/suspend", suspendUser);
router.post("/api/admin/users/:userId/ban", banUser);
router.post("/api/admin/users/:userId/unsuspend", unsuspendUser);
router.post("/api/admin/users/:userId/unban", unbanUser);

router.post("/api/admin/reports/:reportId/dismiss", dismissReport);
router.post("/api/admin/users/:userId/make-admin", makeAdmin);
router.post("/api/admin/users/:userId/remove-admin", removeAdmin);

module.exports = router;