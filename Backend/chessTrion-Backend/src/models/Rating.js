const mongoose = require("mongoose");

const ratingSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        unique: true
    },

    rapidRating: { type: Number, default: 1200 },
    blitzRating: { type: Number, default: 1200 },
    bulletRating: { type: Number, default: 1200 },

    rapidPeak: { type: Number, default: 1200 },
    blitzPeak: { type: Number, default: 1200 },
    bulletPeak: { type: Number, default: 1200 },

    rapidHistory: { type: [Number], default: [1200] },
    blitzHistory: { type: [Number], default: [1200] },
    bulletHistory: { type: [Number], default: [1200] },

    rapidHistoryDates: { type: [Date], default: [] },
    blitzHistoryDates: { type: [Date], default: [] },
    bulletHistoryDates: { type: [Date], default: [] },
    // add inside the schema object, after bulletHistoryDates:
    puzzleRating: { type: Number, default: 1200 },
    puzzlePeak:   { type: Number, default: 1200 },
    puzzleHistory:      { type: [Number], default: [1200] },
    puzzleHistoryDates: { type: [Date],   default: [] }

}, { timestamps: true });

module.exports = mongoose.model("Rating", ratingSchema);