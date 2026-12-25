const mongoose = require("mongoose");

const tournamentPlayerSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    username: { type: String, required: true },
    ratingAtEntry: { type: Number, default: 1200 },
    joinedAt: { type: Date, default: Date.now },
    points: { type: Number, default: 0 },
    buchholz: { type: Number, default: 0 },
    sonneborn: { type: Number, default: 0 },
    wins: { type: Number, default: 0 },
    draws: { type: Number, default: 0 },
    losses: { type: Number, default: 0 },
    played: { type: Number, default: 0 },
    opponents: [{ type: mongoose.Schema.Types.ObjectId }],
    withdrawn: { type: Boolean, default: false },
  },
  { _id: false }
);

const tournamentMatchSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true },
    round: { type: Number, required: true },
    white: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    black: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    whiteUsername: String,
    blackUsername: String,
    roomId: { type: String, default: null },
    status: {
      type: String,
      enum: ["pending", "ready", "in_progress", "completed", "abandoned", "bye"],
      default: "pending",
    },
    winner: { type: String, enum: ["white", "black", "draw", null], default: null },
    gameId: { type: String, default: null },
    readyAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { _id: false }
);

const podiumSchema = new mongoose.Schema(
  {
    first: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    firstUsername: String,
    second: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    secondUsername: String,
    third: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    thirdUsername: String,
  },
  { _id: false }
);

const tournamentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 3, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 300, default: "" },

    creator: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    creatorUsername: { type: String, required: true },

    format: {
      type: String,
      enum: ["swiss", "round-robin"],
      required: true,
    },
    mode: {
      type: String,
      enum: ["rapid", "blitz", "bullet"],
      required: true,
    },
    timeControl: {
      minutes: { type: Number, required: true },
      increment: { type: Number, default: 0 },
      label: { type: String, required: true },
    },

    minRating: { type: Number, default: 0 },
    maxPlayers: { type: Number, required: true, min: 2, max: 32 },
    rated: { type: Boolean, default: true },

    startTime: { type: Date, required: true },

    status: {
      type: String,
      enum: ["upcoming", "ongoing", "completed", "cancelled"],
      default: "upcoming",
      index: true,
    },
    cancelReason: { type: String, default: "" },

    // ✅ Round state — top-level only
    currentRound: { type: Number, default: 0 },
    totalRounds: { type: Number, default: 0 },
    nextRoundStartsAt: { type: Date, default: null },

    players: [tournamentPlayerSchema],
    rounds: [
      {
        round: Number,
        matches: [tournamentMatchSchema],
      },
    ],
    standings: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        username: String,
        points: Number,
        buchholz: Number,
        sonneborn: Number,
        rating: Number,
        rank: Number,
      },
    ],
    podium: { type: podiumSchema, default: () => ({}) },
  },
  { timestamps: true }
);

tournamentSchema.index({ status: 1, startTime: 1 });
tournamentSchema.index({ name: "text" });

module.exports = mongoose.model("Tournament", tournamentSchema);