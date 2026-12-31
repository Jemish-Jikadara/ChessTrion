const mongoose = require("mongoose");

const puzzleAttemptSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    puzzle: { type: mongoose.Schema.Types.ObjectId, ref: "Puzzle", required: true },
    puzzleId: { type: String, required: true },
    solved: { type: Boolean, required: true },
    ratingBefore: { type: Number, required: true },
    ratingAfter: { type: Number, required: true },
    puzzleRating: { type: Number, required: true },
    delta: { type: Number, required: true },
    movesPlayed: { type: [String], default: [] },
  },
  { timestamps: true }
);

puzzleAttemptSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model("PuzzleAttempt", puzzleAttemptSchema);