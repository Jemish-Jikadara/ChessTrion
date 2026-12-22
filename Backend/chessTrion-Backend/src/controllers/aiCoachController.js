const mongoose = require("mongoose");
const User = require("../models/User");
const Game = require("../models/Game");
const GameMove = require("../models/GameMove");
const Rating = require("../models/Rating");
const Statistic = require("../models/Statistic");
const AiChat = require("../models/AiChat");
const { GoogleGenerativeAI } = require("@google/generative-ai");

// ── Helpers ─────────────────────────────────────────────
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Retry only for errors that are likely transient (server overloaded / rate limit)
function isRetryable(err) {
  const status = err?.status;
  if (status === 503 || status === 429 || status === 500 || status === 502) return true;
  const msg = String(err?.message || "").toLowerCase();
  if (msg.includes("overloaded") || msg.includes("high demand") || msg.includes("unavailable")) return true;
  if (msg.includes("rate limit") || msg.includes("quota")) return true;
  return false;
}

// Wrap a promise with a timeout — prevents a hung call from blocking the whole reply
function withTimeout(promise, ms, label = "request") {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => {
        const e = new Error(`${label} timed out after ${ms}ms`);
        e.status = 504;
        reject(e);
      }, ms)
    ),
  ]);
}

// ── Build sanitized context from the user's own data ──
function buildContext({ user, rating, stats, games, moveMap }) {
  const lines = [];
  const userId = user._id.toString();

  lines.push("=== USER PROFILE ===");
  lines.push(`Username: ${user.username}`);
  if (user.fullName) lines.push(`Name: ${user.fullName}`);
  if (user.country) lines.push(`Country: ${user.country}`);
  if (user.bio) lines.push(`Bio: ${user.bio}`);
  if (user.createdAt) {
    lines.push(`Member since: ${new Date(user.createdAt).toLocaleDateString()}`);
  }
  lines.push("");

  if (rating) {
    lines.push("=== RATINGS ===");
    lines.push(`Rapid: ${rating.rapidRating ?? 1200} (peak: ${rating.rapidPeak ?? 1200})`);
    lines.push(`Blitz: ${rating.blitzRating ?? 1200} (peak: ${rating.blitzPeak ?? 1200})`);
    lines.push(`Bullet: ${rating.bulletRating ?? 1200} (peak: ${rating.bulletPeak ?? 1200})`);
    lines.push("");
  }

  if (stats) {
    lines.push("=== OVERALL STATISTICS ===");
    lines.push(`Total games: ${stats.gamesPlayed || 0}`);
    lines.push(`Wins: ${stats.wins || 0}, Losses: ${stats.losses || 0}, Draws: ${stats.draws || 0}`);
    lines.push(`Rapid: ${stats.rapidGames || 0} games (${stats.rapidWins || 0}W / ${stats.rapidLosses || 0}L / ${stats.rapidDraws || 0}D)`);
    lines.push(`Blitz: ${stats.blitzGames || 0} games (${stats.blitzWins || 0}W / ${stats.blitzLosses || 0}L / ${stats.blitzDraws || 0}D)`);
    lines.push(`Bullet: ${stats.bulletGames || 0} games (${stats.bulletWins || 0}W / ${stats.bulletLosses || 0}L / ${stats.bulletDraws || 0}D)`);
    lines.push("");
  }

  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const recent = games.filter((g) => new Date(g.createdAt) >= cutoff);
  let rWins = 0, rLosses = 0, rDraws = 0;
  for (const g of recent) {
    const userIsWhite = g.whiteUser?.toString() === userId;
    const userColor = userIsWhite ? "white" : "black";
    if (g.winner === "draw") rDraws++;
    else if (g.winner === userColor) rWins++;
    else rLosses++;
  }
  lines.push("=== LAST 30 DAYS ===");
  lines.push(`${recent.length} games: ${rWins}W / ${rLosses}L / ${rDraws}D`);
  lines.push("");

  if (games.length === 0) {
    lines.push("=== NO GAMES YET ===");
    lines.push("This user has not played any games on ChessTrion yet.");
  } else {
    lines.push(`=== RECENT GAMES (${Math.min(games.length, 30)} shown, newest first) ===`);
    games.forEach((g, idx) => {
      const userIsWhite = g.whiteUser?.toString() === userId;
      const userIsBlack = g.blackUser?.toString() === userId;
      const userColor = userIsWhite ? "White" : "Black";
      let result;
      if (g.winner === "draw") result = "DRAW";
      else if ((g.winner === "white" && userIsWhite) || (g.winner === "black" && userIsBlack)) result = "WIN";
      else result = "LOSS";

      const moves = moveMap.get(g._id.toString()) || [];
      const preview = moves.length > 0 ? moves.slice(0, 30).join(" ") : "(moves not available)";

      lines.push(`[${idx + 1}] ${new Date(g.createdAt).toLocaleDateString()} | ${g.timeMode} ${g.timeControl} | played ${userColor} | ${result} | ${g.totalMoves} moves`);
      lines.push(`Moves: ${preview}${moves.length > 30 ? " ..." : ""}`);
      lines.push("");
    });
  }

  return lines.join("\n");
}

function buildSystemPrompt(context) {
  return `You are CT (ChessTrion Coach), an expert AI chess coach for the ChessTrion platform.

YOUR ROLE: Analyze chess for the user you are talking to. Nothing else.

CRITICAL PRIVACY RULES (NEVER BREAK THESE):
- You ONLY know the current user's own profile, ratings, statistics, and games.
- You NEVER know, infer, or reveal anything about OTHER users on the platform.
- Opponents in the game data are anonymous. You have no usernames, emails, or any info about them.
- If the user asks about another person ("what's X's rating?", "who was my opponent?"), respond ONLY with: "I can only help you analyze your own games and stats."
- Never guess or fabricate opponent information.

HOW TO COACH:
- When reviewing games, use SAN notation (e.g., "4. Qh5", "Nf6??").
- Point out specific tactical or strategic mistakes.
- Suggest concrete improvements.
- Identify patterns across games (opening weaknesses, time issues, tactical tendencies).
- Be encouraging but honest.
- Keep responses concise — typically 2-4 paragraphs. Longer only if requested.
- If the user has 0 games, tell them to play a few first so you have something to work with.

USER'S DATA (this is the ONLY data you can access — their own):
${context}

Remember: this is the user's OWN data only. Never reference or ask about other users.`;
}

// ── POST /api/ai-coach/chat ──
async function chatWithCoach(req, res) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        success: false,
        message: "CT is not configured. Missing GEMINI_API_KEY.",
      });
    }

    const { message } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, message: "Message is required." });
    }
    const userMessage = message.trim().slice(0, 1000);

    const userId = req.session.user.id;
    if (!mongoose.isValidObjectId(userId)) {
      return res.status(401).json({ success: false, message: "Invalid session." });
    }
    const userObjectId = new mongoose.Types.ObjectId(String(userId));

    const [user, rating, stats, games, aiChat] = await Promise.all([
      User.findById(userObjectId).lean(),
      Rating.findOne({ user: userObjectId }).lean(),
      Statistic.findOne({ user: userObjectId }).lean(),
      Game.find({
        $or: [{ whiteUser: userObjectId }, { blackUser: userObjectId }],
      })
        .sort({ createdAt: -1 })
        .limit(30)
        .lean(),
      AiChat.findOne({ user: userObjectId }).lean(),
    ]);

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    const gameIds = games.map((g) => g._id);
    const allMoves = gameIds.length > 0
      ? await GameMove.find({ game: { $in: gameIds } }).lean()
      : [];
    const moveMap = new Map(allMoves.map((m) => [m.game.toString(), m.moves || []]));

    const context = buildContext({ user, rating, stats, games, moveMap });
    const history = (aiChat?.messages || []).slice(-16);

    const historyText = history
      .map((m) => `${m.role === "user" ? "User" : "CT"}: ${m.content}`)
      .join("\n");

    const fullPrompt = `${buildSystemPrompt(context)}

${historyText ? `Previous conversation:\n${historyText}\n` : ""}
User: ${userMessage}

CT:`;

    // Models ordered from most-preferred to fallback. Newest gets saturated first.
    // If 3.8 is under load, try 3.6, then 3.5-flash-lite — much less busy.
    const MODELS = [
      "gemini-3.8-flash",
      "gemini-3.6-flash",
      "gemini-3.5-flash-lite",
    ];

    const MAX_ATTEMPTS_PER_MODEL = 2;   // 1 initial + 1 retry
    const BACKOFF_BASE_MS = 1200;       // 1.2s first retry
    const PER_CALL_TIMEOUT_MS = 18000;  // hard cap per API call

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    let reply = null;
    let lastError = null;
    let sawOverload = false;

    // Try each model with retry + backoff
    outer: for (const modelName of MODELS) {
      const model = genAI.getGenerativeModel({ model: modelName });

      for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_MODEL; attempt++) {
        try {
          console.log(`[AI Coach] Trying ${modelName} (attempt ${attempt})`);
          const result = await withTimeout(
            model.generateContent(fullPrompt),
            PER_CALL_TIMEOUT_MS,
            `${modelName} call`
          );
          const text = result?.response?.text?.();
          if (text && text.trim()) {
            reply = text.trim();
            console.log(`[AI Coach] ✓ Success with ${modelName} (attempt ${attempt})`);
            break outer;
          }
          // Empty response — treat as failure, continue
          lastError = new Error("Empty response from model");
        } catch (err) {
          lastError = err;
          const status = err?.status;
          const retryable = isRetryable(err);
          console.error(
            `[AI Coach] ✗ ${modelName} attempt ${attempt} failed` +
            ` (status=${status ?? "?"}, retryable=${retryable}): ${err.message}`
          );

          if (status === 503 || status === 429) sawOverload = true;

          // Do not retry non-retryable errors (400/401/403/bad model name)
          if (!retryable) break;

          // Backoff before retry (only if more attempts remain)
          if (attempt < MAX_ATTEMPTS_PER_MODEL) {
            await sleep(BACKOFF_BASE_MS * attempt);
          }
        }
      }
    }

    if (!reply) {
      console.error("[AI Coach] All models + retries exhausted. Last error:", lastError?.message);

      // Give the user a message that matches what actually happened
      const userFacingMessage = sawOverload
        ? "CT is very busy right now — Google's servers are overloaded. Please try again in a few seconds."
        : "CT could not generate a response right now. Please try again shortly.";

      return res.status(503).json({
        success: false,
        message: userFacingMessage,
        // Debug info — remove or gate before production:
        debug: process.env.NODE_ENV !== "production"
          ? { error: lastError?.message, status: lastError?.status }
          : undefined,
      });
    }

    // Save both messages — cap at 100 total in DB
    const userMsg = { role: "user", content: userMessage, timestamp: new Date() };
    const aiMsg = { role: "assistant", content: reply, timestamp: new Date() };

    if (aiChat) {
      await AiChat.updateOne(
        { user: userObjectId },
        {
          $push: {
            messages: { $each: [userMsg, aiMsg], $slice: -100 },
          },
        }
      );
    } else {
      await AiChat.create({
        user: userObjectId,
        messages: [userMsg, aiMsg],
      });
    }

    return res.json({
      success: true,
      reply: aiMsg.content,
      timestamp: aiMsg.timestamp,
    });
  } catch (err) {
    console.error("AI Coach chat error:", err);
    return res.status(500).json({
      success: false,
      message: "CT is temporarily unavailable. Please try again.",
      debug: process.env.NODE_ENV !== "production"
        ? { error: err?.message, status: err?.status }
        : undefined,
    });
  }
}

// ── GET /api/ai-coach/history ──
async function getCoachHistory(req, res) {
  try {
    const aiChat = await AiChat.findOne({ user: req.session.user.id }).lean();
    return res.json({
      success: true,
      messages: aiChat?.messages || [],
    });
  } catch (err) {
    console.error("AI Coach history error:", err);
    return res.status(500).json({ success: false, message: "Failed to load history." });
  }
}

// ── DELETE /api/ai-coach/history ──
async function clearCoachHistory(req, res) {
  try {
    await AiChat.findOneAndUpdate(
      { user: req.session.user.id },
      { $set: { messages: [] } },
      { upsert: true }
    );
    return res.json({ success: true, message: "Chat cleared." });
  } catch (err) {
    console.error("AI Coach clear error:", err);
    return res.status(500).json({ success: false, message: "Failed to clear history." });
  }
}

module.exports = { chatWithCoach, getCoachHistory, clearCoachHistory };