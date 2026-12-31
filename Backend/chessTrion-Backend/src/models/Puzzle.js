const mongoose = require("mongoose");

const puzzleSchema = new mongoose.Schema(
  {
    // Lichess puzzle id, e.g. "00008" — unique per puzzle
    puzzleId: { type: String, required: true, unique: true, index: true },

    // Position BEFORE the opponent's first move, from Lichess `FEN` field
    // Actually: Lichess FEN is the position AFTER the opponent's setup move.
    // We store it as-is and the puzzle starts with the player to move.
    fen: { type: String, required: true },

    // Full solution in UCI, e.g. ["e2e4", "d7d5", ...]. The first move is the
    // player's. Odd plies are opponent's auto-replies.
    moves: { type: [String], required: true },

    // Puzzle rating (Lichess "Rating" column)
    rating: { type: Number, required: true, index: true },

    // Lichess numeric rating deviation (optional, not always present)
    ratingDeviation: { type: Number, default: null },

    // Themes like "mateIn2", "fork", "endgame" …
    themes: { type: [String], default: [] },

    // Lichess game URL for "open on Lichess" link
    gameUrl: { type: String, default: "" },

    // First move is player's; this is the color the solver plays ('w' or 'b')
    // Derived from fen's side-to-move.
    solverColor: { type: String, enum: ["w", "b"], required: true },

    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

puzzleSchema.index({ isActive: 1, rating: 1 });

module.exports = mongoose.model("Puzzle", puzzleSchema);