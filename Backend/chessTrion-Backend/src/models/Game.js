const mongoose = require("mongoose");

const gameSchema = new mongoose.Schema(
  {
    gameId: { type: String, unique: true, sparse: true },
    whiteUser: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: false },
    blackUser: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: false },
    whitePlayer: { type: String, required: true, trim: true },
    blackPlayer: { type: String, required: true, trim: true },
    winner: { type: String, enum: ["white", "black", "draw"], required: true },
    timeMode: { type: String, enum: ["rapid", "blitz", "bullet"], required: true },
    timeControl: { type: String, required: true },
    increment: { type: Number, default: 0 },
    totalMoves: { type: Number, required: true },
    tournamentId: { type: mongoose.Schema.Types.ObjectId, ref: "Tournament", default: null },
    matchId: { type: String, default: null },
    round: { type: Number, default: null },

    // Source
    source: {
      type: String,
      enum: ["chesstrion", "lichess"],
      default: "chesstrion",
      index: true,
    },
    externalId: { type: String, default: null },

    // Lichess ratings (optional, null for ChessTrion games)
    whiteRating: { type: Number, default: null },
    blackRating: { type: Number, default: null },
  },
  { timestamps: true }
);

// Unique only for games that really have an externalId
gameSchema.index(
  { source: 1, externalId: 1 },
  { unique: true, partialFilterExpression: { externalId: { $type: "string" } } }
);

module.exports = mongoose.model("Game", gameSchema);