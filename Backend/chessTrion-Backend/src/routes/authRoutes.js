require("dotenv").config();

const express = require("express");
const authController = require("../controllers/authController");
const { isAuthenticated, isGuest } = require("../middleware/authMiddleware");
const upload = require("../middleware/upload");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const { google } = require("googleapis");
const sendEmail = require("../utils/sendEmail");
const User = require("../models/User");
const router = express.Router();
const passport = require("passport");
const jwt = require("jsonwebtoken");

function handleUpload(req, res, next) {
  upload.single("profileImage")(req, res, function (err) {
    if (err) {
      console.error("Upload error:", err.message);
      return res.status(400).json({ success: false, message: err.message || "Image upload failed. Try again." });
    }
    next();
  });
}

router.post("/register", isGuest, authController.registerUser);
router.post("/setup-profile", handleUpload, authController.setupProfile);
router.post("/profile/edit", isAuthenticated, handleUpload, authController.updateProfile);
router.post("/login", isGuest, authController.loginUser);

router.get("/profile", isAuthenticated, authController.showProfile);
router.get("/api/users/:username", authController.getPublicProfile);
router.get("/friends", isAuthenticated, authController.showFriends);
router.get("/profile/status", isAuthenticated, authController.showStatus);
router.post("/logout", isAuthenticated, authController.logoutUser);

// FORGOT PASSWORD
router.post("/forgot-password", async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ message: "User not found" });

    const token = crypto.randomBytes(32).toString("hex");
    user.resetPasswordToken = token;
    user.resetPasswordExpires = Date.now() + 15 * 60 * 1000;
    await user.save();

    const resetLink = `${process.env.CLIENT_URL}/reset-password/${token}`;
    const oauth2Client = new google.auth.OAuth2(
      process.env.GMAIL_CLIENT_ID,
      process.env.GMAIL_CLIENT_SECRET,
      "http://localhost:3000/oauth2callback"
    );
    oauth2Client.setCredentials({ refresh_token: process.env.GMAIL_REFRESH_TOKEN });
    const gmail = google.gmail({ version: "v1", auth: oauth2Client });

    const emailBody = `
      <h2>ChessTrion Password Reset</h2>
      <p>You requested to reset your ChessTrion password.</p>
      <p><a href="${resetLink}" style="display:inline-block;padding:12px 20px;background:#d4af37;color:#000;text-decoration:none;border-radius:6px;font-weight:bold;">Reset Password</a></p>
      <p>This reset link is valid for <strong>15 minutes</strong>.</p>
      <p>If you did not request this password reset, you can safely ignore this email.</p>
      <p>— ChessTrion Team</p>
    `;

    const rawMessage = [
      `From: ChessTrion <${process.env.EMAIL_USER}>`,
      `To: ${email}`,
      `Subject: Password Reset Request`,
      `MIME-Version: 1.0`,
      `Content-Type: text/html; charset=UTF-8`,
      "",
      emailBody
    ].join("\r\n");

    const encodedMessage = Buffer.from(rawMessage).toString("base64")
      .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

    await gmail.users.messages.send({
      userId: "me",
      requestBody: { raw: encodedMessage }
    });

    res.json({ success: true, message: "Reset link sent to your email" });
  } catch (err) {
    console.error("FORGOT PASSWORD ERROR:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

// RESET PASSWORD
router.post("/reset-password/:token", async (req, res) => {
  try {
    const { password, confirmPassword } = req.body;
    if (!password || !confirmPassword) return res.status(400).json({ success: false, message: "Password and confirm password are required." });
    if (password !== confirmPassword) return res.status(400).json({ success: false, message: "Passwords do not match." });
    if (password.length < 6) return res.status(400).json({ success: false, message: "Password must be at least 6 characters." });

    const user = await User.findOne({
      resetPasswordToken: req.params.token,
      resetPasswordExpires: { $gt: Date.now() }
    });
    if (!user) return res.status(400).json({ success: false, message: "Reset link is invalid or has expired." });

    const hashedPassword = await bcrypt.hash(password, 12);
    user.password = hashedPassword;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    return res.status(200).json({ success: true, message: "Password reset successfully. You can now login." });
  } catch (error) {
    console.error("Reset password error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
});

router.get("/api/me", isAuthenticated, authController.getMe);

// VERIFY EMAIL
router.get("/verify-email/:token", async (req, res) => {
  try {
    const { token } = req.params;
    const user = await User.findOne({
      verifyEmailToken: token,
      verifyEmailExpires: { $gt: Date.now() }
    });
    if (!user) return res.status(400).json({ success: false, message: "Verification link is invalid or has expired." });

    user.isVerified = true;
    user.verifyEmailToken = null;
    user.verifyEmailExpires = null;
    await user.save();

    const jwtLib = require("jsonwebtoken");
    const authToken = jwtLib.sign(
      {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
        rapidRating: user.rapidRating,
        blitzRating: user.blitzRating,
        bulletRating: user.bulletRating,
        boardTheme: user.boardTheme,
        profileImage: user.profileImage
      },
      process.env.JWT_SECRET || "ChessTrionjwtsecret",
      { expiresIn: "7d" }
    );

    return res.json({
      success: true,
      message: "Email verified successfully. You can now login.",
      email: user.email,
      token: authToken
    });
  } catch (err) {
    console.error("Verify email error:", err);
    return res.status(500).json({ success: false, message: "Something went wrong." });
  }
});

// RESEND VERIFICATION
router.post("/resend-verification", async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ success: false, message: "Email is required." });

    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    if (user.isVerified) return res.status(400).json({ success: false, message: "Email already verified." });

    const verifyEmailToken = crypto.randomBytes(32).toString("hex");
    user.verifyEmailToken = verifyEmailToken;
    user.verifyEmailExpires = Date.now() + 60 * 60 * 1000;
    await user.save();

    const verifyLink = `${process.env.CLIENT_URL}/verify-email/${verifyEmailToken}`;
    const verifyHtml = `
      <h2>Verify your ChessTrion email</h2>
      <p><a href="${verifyLink}" style="display:inline-block;padding:12px 20px;background:#d4af37;color:#000;text-decoration:none;border-radius:6px;font-weight:bold;">Verify Email</a></p>
      <p>Or paste: ${verifyLink}</p>
      <p>Valid for <strong>1 hour</strong>.</p>
    `;

    await sendEmail({ to: email, subject: "Verify your ChessTrion email", html: verifyHtml });
    return res.json({ success: true, message: "Verification email sent." });
  } catch (err) {
    console.error("Resend verification error:", err);
    return res.status(500).json({ success: false, message: "Something went wrong." });
  }
});

// GOOGLE LOGIN
router.get("/auth/google", passport.authenticate("google", { scope: ["profile", "email"] }));

router.get(
  "/auth/google/callback",
  passport.authenticate("google", {
    failureRedirect: `${process.env.CLIENT_URL}/login?error=google_failed`,
    session: false,
  }),
  (req, res) => {
    try {
      const user = req.user;
      const token = jwt.sign(
        {
          id: user._id,
          username: user.username,
          email: user.email,
          role: user.role,
          rapidRating: user.rapidRating,
          blitzRating: user.blitzRating,
          bulletRating: user.bulletRating,
          boardTheme: user.boardTheme,
          profileImage: user.profileImage,
        },
        process.env.JWT_SECRET || "chessmasterjwtsecret",
        { expiresIn: "7d" }
      );
      const frontendUrl = process.env.CLIENT_URL || "http://localhost:5173";
      return res.redirect(`${frontendUrl}/login?token=${token}`);
    } catch (err) {
      console.error("Google callback error:", err);
      const frontendUrl = process.env.CLIENT_URL || "http://localhost:5173";
      return res.redirect(`${frontendUrl}/login?error=google_failed`);
    }
  }
);

// ── SIGN IN WITH LICHESS ────────────────────────────────────
router.get("/auth/lichess", async (req, res) => {
  try {
    const { buildAuthUrl } = require("../utils/lichessSync");
    const redirectUri = process.env.LICHESS_CALLBACK_URL || "http://localhost:3000/auth/lichess/callback";
    const { url, verifier, state } = buildAuthUrl(redirectUri);

    res.cookie("lichess_verifier", verifier, {
      maxAge: 10 * 60 * 1000,
      httpOnly: true,
      sameSite: "lax",
      secure: false,
    });
    res.cookie("lichess_state", state, {
      maxAge: 10 * 60 * 1000,
      httpOnly: true,
      sameSite: "lax",
      secure: false,
    });

    res.redirect(url);
  } catch (err) {
    console.error("Lichess auth start error:", err);
    res.redirect(`${process.env.CLIENT_URL || "http://localhost:5173"}/login?error=lichess_start`);
  }
});

router.get("/auth/lichess/callback", authController.lichessCallback);

// ── ✅ FIXED: Get Lichess games — NO isAuthenticated, reads userId from query ──
router.get("/api/lichess/games", async (req, res) => {
  try {
    const mongoose = require("mongoose");
    const Game = require("../models/Game");
    const userId = req.query.userId;

    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(400).json({ success: false, message: "Valid userId is required." });
    }

    const userObjectId = new mongoose.Types.ObjectId(String(userId));
    const games = await Game.find({
      $or: [{ whiteUser: userObjectId }, { blackUser: userObjectId }],
      source: "lichess",
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({ success: true, games });
  } catch (err) {
    console.error("Lichess games fetch error:", err);
    res.status(500).json({ success: false, message: "Failed to load Lichess games." });
  }
});

module.exports = router;