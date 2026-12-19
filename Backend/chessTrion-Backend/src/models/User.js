const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    // ── Auth ──────────────────────────────────────
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true
    },
    resetPasswordToken: String,
    resetPasswordExpires: Date,

    // ── Email Verification ────────────────────────
    isVerified: {
      type: Boolean,
      default: false
    },
    verifyEmailToken: {
      type: String,
      default: null
    },
    verifyEmailExpires: {
      type: Date,
      default: null
    },
  //   mobile: {
  //   type: String,
  //   required: false,
  //   unique: true,
  //   trim: true
  //  },
    password: {
      type: String,
      required: true,
      minlength: 6
    },

    // ── Profile ───────────────────────────────────
    username: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 24,
      unique: true
    },
    setupToken: {
      type: String,
      default: null
    },
    fullName: {
      type: String,
      trim: true,
      maxlength: 50,
      default: ""
    },
    profileImage: {
      type: String,
      default: ''
    },
    bio: {
      type: String,
      trim: true,
      maxlength: 200,
      default: ""
    },
    country: {
      type: String,
      trim: true,
      default: ""
    },
    dateOfBirth: {
      type: Date,
      default: null
    },
    profileSetup: {
      type: Boolean,
      default: false
    },

    // ── Settings ──────────────────────────────────
    role: {
      type: String,
      enum: ["player", "admin"],
      default: "player"
    },
    boardTheme: {
      type: String,
      enum: [
        "classic", "midnight", "forest", "ocean", "ruby", "walnut",
        "lavender", "coral", "slate", "mint", "sunset", "sand",
        "cyberpunk", "ice", "grape", "rose"
      ],
      default: "classic"
    },
    pieceStyle: {
      type: String,
      enum: [
        "classic", "neon", "gold", "ice", "ruby", "emerald",
        "sapphire", "violet", "copper", "monochrome", "arcade",
        "cathedral", "clover", "falcon", "metro", "onyx",
        "pearl", "prism", "regent", "scroll", "gothic", "imperial",
        "loop", "mecha", "mochi", "opal", "pharaoh", "shogun", "spire",
        "backend"
      ],
      default: "classic"
    },
    moveSoundsEnabled: {
      type: Boolean,
      default: true
    },
     multiplePremove: {
      type: Boolean,
      default: true
    },
     // ── Moderation ────────────────────────────────
    isSuspended: {
      type: Boolean,
      default: false
    },
    suspendedUntil: {
      type: Date,
      default: null
    },
    suspendReason: {
      type: String,
      default: ""
    },
    isBanned: {
      type: Boolean,
      default: false
    },
    banReason: {
      type: String,
      default: ""
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);