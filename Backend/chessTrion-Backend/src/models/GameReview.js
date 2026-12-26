const mongoose = require("mongoose");

const moveReviewSchema = new mongoose.Schema(
  {
    ply: { type: Number, required: true },
    san: String,
    uci: String,
    color: { type: String, enum: ["w", "b"] },
    loss: { type: Number, default: 0 },        // centipawn loss
    beforeMover: { type: Number, default: 0 }, // score from mover's POV before move
    bestMove: String,                          // engine's best (UCI)
    category: String,                          // best / excellent / good / inaccuracy / mistake / blunder / great / book / miss / brilliant
  },
  { _id: false }
);

const gameReviewSchema = new mongoose.Schema(
  {
    game: { type: mongoose.Schema.Types.ObjectId, ref: "Game", required: true, unique: true, index: true },
    status: {
      type: String,
      enum: ["pending", "running", "ready", "error"],
      default: "pending",
      index: true,
    },
    progress: { type: Number, default: 0 }, // 0-100
    error: { type: String, default: "" },

    evaluations: [
      {
        scoreCp: { type: Number, default: 0 },
        bestMove: { type: String, default: "" },
      },
    ], // one per position (positions.length = moves.length + 1)

    moves: [moveReviewSchema],

    whiteAccuracy: { type: Number, default: 0 },
    blackAccuracy: { type: Number, default: 0 },

    engineDepth: { type: Number, default: 18 },
  },
  { timestamps: true }
);

module.exports = mongoose.model("GameReview", gameReviewSchema);