
const express = require("express");
const router = express.Router();

const {
  login,
  selectWorkspace,
  getMe,
  createInitialAdmin
} = require("../controllers/authController");

const { protect } = require("../middleware/authMiddleware");
const authorize = require("../middleware/authorize");
const User = require("../models/User");
const AuditLog = require("../models/AuditLog");

router.post("/login", login);
router.post("/select-workspace", selectWorkspace);

router.get("/me", protect, getMe);

router.post("/change-password", protect, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || String(newPassword).length < 12) return res.status(400).json({ success: false, message: "Current password and a new password of at least 12 characters are required" });
    const user = await User.findById(req.user._id).select("+password");
    if (!await user.comparePassword(currentPassword)) return res.status(400).json({ success: false, message: "Current password is incorrect" });
    user.password = newPassword;
    user.passwordChangedAt = new Date();
    user.isFirstLogin = false;
    await user.save();
    await AuditLog.create({ user: user._id, userName: user.name, action: "PASSWORD_CHANGED", module: "security", details: "User changed their password", ipAddress: req.ip });
    res.json({ success: true, message: "Password changed. Please sign in again." });
  } catch (error) { next(error); }
});

router.patch("/users/:id/password", protect, authorize("super_admin"), async (req, res, next) => {
  try {
    const { password } = req.body;
    if (!password || String(password).length < 12) return res.status(400).json({ success: false, message: "A password of at least 12 characters is required" });
    const user = await User.findById(req.params.id).select("+password");
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    user.password = password;
    user.passwordChangedAt = new Date();
    user.isFirstLogin = true;
    await user.save();
    await AuditLog.create({ user: req.user._id, userName: req.user.name, action: "PASSWORD_RESET", module: "security", recordId: String(user._id), details: `Password reset for ${user.email}`, ipAddress: req.ip });
    res.json({ success: true, message: "Password reset successfully" });
  } catch (error) { next(error); }
});

router.post("/setup-admin", createInitialAdmin);

module.exports = router;
