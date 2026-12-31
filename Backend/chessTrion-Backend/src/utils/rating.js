const User = require("../models/User");
const Rating = require("../models/Rating");
const Statistic = require("../models/Statistic");

function calculateElo(playerRating, opponentRating, result) {
  const K = 20;
  const expected = 1 / (1 + Math.pow(10, (opponentRating - playerRating) / 400));

  let score = 0;
  if (result === "win") score = 1;
  else if (result === "draw") score = 0.5;

  return Math.round(playerRating + K * (score - expected));
}

async function updateRatings(whiteUserId, blackUserId, winner, mode) {
  const whiteRating = await Rating.findOne({ user: whiteUserId });
  const blackRating = await Rating.findOne({ user: blackUserId });
  const whiteStat = await Statistic.findOne({ user: whiteUserId });
  const blackStat = await Statistic.findOne({ user: blackUserId });

  if (!whiteRating || !blackRating || !whiteStat || !blackStat) {
    console.log("Players not found");
    return;
  }

  const ratingField = `${mode}Rating`;
  const gamesField = `${mode}Games`;
  const winsField = `${mode}Wins`;
  const lossesField = `${mode}Losses`;
  const drawsField = `${mode}Draws`;

  const whiteOld = whiteRating[ratingField];
  const blackOld = blackRating[ratingField];

  const whiteResult = winner === "white" ? "win" : winner === "black" ? "lose" : "draw";
  const blackResult = winner === "black" ? "win" : winner === "white" ? "lose" : "draw";

  whiteRating[ratingField] = calculateElo(whiteOld, blackOld, whiteResult);
  blackRating[ratingField] = calculateElo(blackOld, whiteOld, blackResult);

  whiteStat.gamesPlayed++;
  blackStat.gamesPlayed++;
  whiteStat[gamesField]++;
  blackStat[gamesField]++;

  if (winner === "white") {
    whiteStat.wins++;
    blackStat.losses++;
    whiteStat[winsField]++;
    blackStat[lossesField]++;
  } else if (winner === "black") {
    blackStat.wins++;
    whiteStat.losses++;
    blackStat[winsField]++;
    whiteStat[lossesField]++;
  } else {
    whiteStat.draws++;
    blackStat.draws++;
    whiteStat[drawsField]++;
    blackStat[drawsField]++;
  }

  const historyDate = new Date();
  for (const doc of [whiteRating, blackRating]) {
    if (doc[ratingField] > doc[`${mode}Peak`]) doc[`${mode}Peak`] = doc[ratingField];
    if (!doc[`${mode}History`]) doc[`${mode}History`] = [];
    if (!doc[`${mode}HistoryDates`]) doc[`${mode}HistoryDates`] = [];
    doc[`${mode}History`].push(doc[ratingField]);
    doc[`${mode}HistoryDates`].push(historyDate);
  }

  await whiteRating.save();
  await blackRating.save();
  await whiteStat.save();
  await blackStat.save();

  const whiteUser = await User.findById(whiteUserId);
  const blackUser = await User.findById(blackUserId);
  console.log(whiteUser.username, whiteOld, "->", whiteRating[ratingField]);
  console.log(blackUser.username, blackOld, "->", blackRating[ratingField]);
}

/**
 * Update a user's puzzle rating. Solved = win, failed = loss.
 * Returns { oldRating, newRating, delta, peak }.
 */
async function updatePuzzleRating(userId, puzzleRating, solved) {
  if (!userId) return null;

  let ratingDoc = await Rating.findOne({ user: userId });
  if (!ratingDoc) ratingDoc = new Rating({ user: userId });

  const oldRating = ratingDoc.puzzleRating ?? 1200;
  const newRating = Math.max(
    100,
    calculateElo(oldRating, puzzleRating, solved ? "win" : "lose")
  );

  ratingDoc.puzzleRating = newRating;
  if (newRating > (ratingDoc.puzzlePeak ?? 1200)) ratingDoc.puzzlePeak = newRating;
  if (!ratingDoc.puzzleHistory) ratingDoc.puzzleHistory = [];
  ratingDoc.puzzleHistory.push(newRating);
  if (!ratingDoc.puzzleHistoryDates) ratingDoc.puzzleHistoryDates = [];
  ratingDoc.puzzleHistoryDates.push(new Date());

  await ratingDoc.save();

  return { oldRating, newRating, delta: newRating - oldRating, peak: ratingDoc.puzzlePeak };
}

module.exports = { calculateElo, updateRatings, updatePuzzleRating };