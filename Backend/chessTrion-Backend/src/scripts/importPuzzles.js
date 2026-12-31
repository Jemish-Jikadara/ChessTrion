require("dotenv").config();
const fs = require("fs");
const readline = require("readline");
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const Puzzle = require("../models/Puzzle");

const filePath = process.argv[2];
if (!filePath) {
  console.error("Usage: node src/scripts/importPuzzles.js <path-to-csv>");
  process.exit(1);
}
const LIMIT = process.env.LIMIT ? parseInt(process.env.LIMIT, 10) : Infinity;

function splitCsvLine(line) {
  const out = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cur += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ",") { out.push(cur); cur = ""; }
      else cur += ch;
    }
  }
  out.push(cur);
  return out;
}

async function main() {
  await connectDB();

  const rl = readline.createInterface({
    input: fs.createReadStream(filePath),
    crlfDelay: Infinity,
  });

  let headerSkipped = false;
  let imported = 0;
  let skipped = 0;
  let skippedExamples = [];
  let batch = [];
  const BATCH_SIZE = 500;

  async function flush() {
    if (!batch.length) return;
    try {
      await Puzzle.insertMany(batch, { ordered: false });
      imported += batch.length;
      console.log(`Imported ${imported} puzzles…`);
    } catch (err) {
      if (err.writeErrors) {
        const dups = err.writeErrors.length;
        imported += batch.length - dups;
        console.log(`Imported ${imported} (duplicates skipped this batch: ${dups})`);
      } else {
        console.error("Batch error:", err.message);
      }
    }
    batch = [];
  }

  for await (const rawLine of rl) {
    const line = rawLine.replace(/\r$/, "");
    if (!line) continue;

    if (!headerSkipped) { headerSkipped = true; continue; }

    if (imported + batch.length >= LIMIT) break;

    const cols = splitCsvLine(line);
    if (cols.length < 9) {
      skipped++;
      if (skippedExamples.length < 5) {
        skippedExamples.push(`cols=${cols.length}: ${line.slice(0, 80)}`);
      }
      continue;
    }

    const [puzzleId, fen, movesRaw, ratingRaw, ratingDevRaw, , , themesRaw, gameUrlRaw] = cols;
    const moves = String(movesRaw || "").trim().split(/\s+/).filter(Boolean);

    if (!puzzleId || !fen || !moves.length) {
      skipped++;
      if (skippedExamples.length < 5) {
        skippedExamples.push(`missing fields: id=${puzzleId} fen=${!!fen} moves=${moves.length}`);
      }
      continue;
    }
    const solverColor = fen.split(" ")[1] === "b" ? "b" : "w";
    const rating = parseInt(ratingRaw, 10) || 1500;
    const ratingDeviation = parseInt(ratingDevRaw, 10) || null;
    const themes = String(themesRaw || "").split(/\s+/).filter(Boolean);

    batch.push({
      puzzleId,
      fen,
      moves,
      rating,
      ratingDeviation,
      themes,
      gameUrl: gameUrlRaw || "",
      solverColor,
      isActive: true,
    });

    if (batch.length >= BATCH_SIZE) await flush();
  }

  await flush();

  console.log(`Done. Imported: ${imported}, Skipped: ${skipped}`);
  if (skippedExamples.length) {
    console.log("First skipped examples:");
    skippedExamples.forEach((s) => console.log("  -", s));
  }
  await mongoose.disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error("Import failed:", err);
  process.exit(1);
});