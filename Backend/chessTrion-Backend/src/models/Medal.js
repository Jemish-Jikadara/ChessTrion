const mongoose = require("mongoose");

const medalSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    tournament: { type: mongoose.Schema.Types.ObjectId, ref: "Tournament", required: true },
    tournamentName: { type: String, required: true },
    placement: { type: Number, enum: [1, 2, 3], required: true },
    format: { type: String, enum: ["swiss", "round-robin"], required: true },
    mode: { type: String, enum: ["rapid", "blitz", "bullet"], required: true },
    timeControl: { type: String, required: true },
    earnedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

medalSchema.index({ user: 1, earnedAt: -1 });

module.exports = mongoose.model("Medal", medalSchema);