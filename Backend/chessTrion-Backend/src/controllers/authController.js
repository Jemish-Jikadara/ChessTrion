const bcrypt = require("bcryptjs");
const sendEmail = require("../utils/sendEmail");
const User = require("../models/User");
const Game = require("../models/Game");
const Rating = require("../models/Rating");
const Friend = require("../models/Friend");
const Statistic = require("../models/Statistic");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");

function createAuthToken(user) {
  return jwt.sign(
    sessionUserFromDoc(user),
    process.env.JWT_SECRET || "ChessTrionjwtsecret",
    { expiresIn: "7d" }
  );
}
function sessionUserFromDoc(user) {
  return {
    id: user._id,
    username: user.username,
    email: user.email,
    role: user.role,
    rapidRating: user.rapidRating,
    blitzRating: user.blitzRating,
    bulletRating: user.bulletRating,
    boardTheme: user.boardTheme,
    pieceStyle: user.pieceStyle,
    moveSoundsEnabled: user.moveSoundsEnabled,
    profileImage: user.profileImage,
    multiplePremove: user.multiplePremove !== false
  };
}

async function registerUser(req, res) {
  try {
    const { email, password, confirmPassword } = req.body;
    if (!email || !password || !confirmPassword) return res.status(400).json({ success: false, message: "All fields are required." });
    if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ success: false, message: "Invalid email format." });
    if (password !== confirmPassword) return res.status(400).json({ success: false, message: "Passwords do not match." });
    if (password.length < 8) return res.status(400).json({ success: false, message: "Password must be at least 6 characters." });

    const existingUser = await User.findOne({ email });
    if (existingUser && existingUser.profileSetup) return res.status(409).json({ success: false, message: "Email is already registered." });

    const hashedPassword = await bcrypt.hash(password, 12);
    const setupToken = crypto.randomBytes(32).toString("hex");
    const tempUsername = "user_" + Date.now();
    const verifyEmailToken = crypto.randomBytes(32).toString("hex");
    const verifyEmailExpires = Date.now() + 60 * 60 * 1000;

    if (existingUser && !existingUser.profileSetup) {
      existingUser.password = hashedPassword;
      existingUser.setupToken = setupToken;
      existingUser.isVerified = false;
      existingUser.verifyEmailToken = verifyEmailToken;
      existingUser.verifyEmailExpires = verifyEmailExpires;
      await existingUser.save();
    } else {
      const user = await User.create({
        email, password: hashedPassword, username: tempUsername,
        profileSetup: false, setupToken, isVerified: false,
        verifyEmailToken, verifyEmailExpires
      });
      await Rating.create({ user: user._id });
      await Friend.create({ user: user._id });
      await Statistic.create({ user: user._id });
    }

    const verifyLink = `${process.env.CLIENT_URL}/verify-email/${verifyEmailToken}`;
    const verifyHtml = `
      <h2>Welcome to ChessTrion ♟️</h2>
      <p>Please verify your email to activate your account.</p>
      <p><a href="${verifyLink}" style="display:inline-block;padding:12px 20px;background:#d4af37;color:#000;text-decoration:none;border-radius:6px;font-weight:bold;">Verify Email</a></p>
      <p>Or paste: ${verifyLink}</p>
      <p>Valid for <strong>1 hour</strong>.</p>
    `;
    try {
      await sendEmail({ to: email, subject: "Verify your ChessTrion email", html: verifyHtml });
    } catch (mailErr) { console.error("Verification email failed:", mailErr); }
    req.session.setupEmail = email;
    return req.session.save(() => {
      res.status(201).json({ success: true, needsEmailVerification: true, email, setupToken });
    });
  } catch (error) {
    console.error("Register error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
}

async function setupProfile(req, res) {
  try {
    const { username, fullName, country, bio, dateOfBirth, profileImage, email: bodyEmail } = req.body;
    if (!bodyEmail) return res.status(400).json({ success: false, message: "Email is required." });
    if (!username || username.length < 3 || username.length > 24) return res.status(400).json({ success: false, message: "Username must be 3-24 characters." });

    const user = await User.findOne({ email: bodyEmail, isVerified: true });
    if (!user) return res.status(400).json({ success: false, message: "Email not verified. Please verify your email first." });
    if (user.profileSetup) return res.status(400).json({ success: false, message: "Profile already setup. Please login." });

    const existingUsername = await User.findOne({ username, _id: { $ne: user._id } });
    if (existingUsername) return res.status(409).json({ success: false, message: "Username already taken. Please choose another." });

    user.username = username.trim();
    user.fullName = fullName?.trim() || "";
    user.country = country || "";
    user.bio = bio?.trim() || "";
    user.dateOfBirth = dateOfBirth || null;
    user.profileSetup = true;
    if (req.file) user.profileImage = req.file.path;
    else if (profileImage && profileImage.trim()) user.profileImage = profileImage.trim();
    await user.save();

    return res.status(200).json({
      success: true,
      user: sessionUserFromDoc(user),
      token: createAuthToken(user)
    });
  } catch (error) {
    console.error("Setup profile error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

async function loginUser(req, res) {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ success: false, message: "Email and password are required." });
    const user = await User.findOne({ email });
    if (!user) return res.status(401).json({ success: false, message: "Invalid email or password." });
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ success: false, message: "Invalid email or password." });

    if (user.isVerified === false) return res.status(403).json({ success: false, needsEmailVerification: true, message: "Please verify your email first. Check your inbox." });

    if (user.isSuspended) {
      if (user.suspendedUntil && new Date(user.suspendedUntil) > new Date()) {
        return res.status(403).json({
          success: false, isSuspended: true, suspendedUntil: user.suspendedUntil,
          message: `Your account is suspended until ${new Date(user.suspendedUntil).toLocaleDateString()}. Reason: ${user.suspendReason || "Violation of rules"}`,
        });
      } else if (user.suspendedUntil && new Date(user.suspendedUntil) <= new Date()) {
        user.isSuspended = false; user.suspendedUntil = null; user.suspendReason = "";
        await user.save();
      }
    }
    if (user.isBanned) return res.status(403).json({ success: false, isBanned: true, message: `Your account has been permanently banned. Reason: ${user.banReason || "Violation of rules"}` });
    if (!user.profileSetup) return req.session.save(() => res.status(200).json({ success: true, needsProfileSetup: true, email }));

    req.session.user = sessionUserFromDoc(user);
    return req.session.save(() => {
      res.status(200).json({ success: true, user: req.session.user, token: createAuthToken(user) });
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong while logging in." });
  }
}

async function getMe(req, res) {
  try {
    if (!req.session || !req.session.user) return res.status(401).json({ success: false, message: "Not authenticated." });
    const freshUser = await User.findById(req.session.user.id).lean();
    if (!freshUser) return res.status(401).json({ success: false, message: "User not found." });
    req.session.user = sessionUserFromDoc(freshUser);
    req.session.save(() => res.json({ success: true, user: req.session.user }));
  } catch (err) {
    console.error("getMe error:", err);
    res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

async function showProfile(req, res) {
  try {
    const mongoose = require("mongoose");
    const userId = req.session.user.id;
    const userObjectId = mongoose.isValidObjectId(userId)
      ? new mongoose.Types.ObjectId(String(userId))
      : userId;

    const gamesQuery = Game.find({
      $or: [{ whiteUser: userObjectId }, { blackUser: userObjectId }]
    }).sort({ createdAt: -1 });
    if (req.query.allGames !== "true") gamesQuery.limit(10);

    const [user, rating, statistic, friend, games] = await Promise.all([
      User.findById(userObjectId).lean(),
      Rating.findOne({ user: userObjectId }).lean(),
      Statistic.findOne({ user: userObjectId }).lean(),
      Friend.findOneAndUpdate(
        { user: userObjectId },
        { $setOnInsert: { user: userObjectId, friends: [], friendRequests: [] } },
        { returnDocument: 'after', upsert: true }
      )
        .populate("friends", "username fullName country profileImage")
        .populate("friendRequests", "username fullName country profileImage")
        .lean(),
      gamesQuery.lean()
    ]);

    const userResponse = {
      ...user,
      ...rating,
      ...statistic,
      lichessId: user?.lichessId || null,
      lichessUsername: user?.lichessUsername || null,
      lichessRatings: user?.lichessRatings || null,
      friends: friend.friends,
      friendRequests: friend.friendRequests
    };

    res.json({ success: true, user: userResponse, games });
  } catch (err) {
    console.error("Show profile error:", err);
    res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

async function getPublicProfile(req, res) {
  try {
    const { username } = req.params;
    const safeUsername = username.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const user = await User.findOne({ username: { $regex: new RegExp(`^${safeUsername}$`, 'i') } }).lean();
    if (!user) return res.status(404).json({ success: false, message: "User not found." });

    const [rating, statistic] = await Promise.all([
      Rating.findOne({ user: user._id }).lean(),
      Statistic.findOne({ user: user._id }).lean()
    ]);

    delete user.password;
    delete user.email;
    delete user.resetPasswordToken;
    delete user.verifyEmailToken;

    res.json({ success: true, user: { ...user, ...rating, ...statistic } });
  } catch (err) {
    console.error("Get public profile error:", err);
    res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

async function showStatus(req, res) {
  try {
    const userId = req.session.user.id;
    const period = req.query.period || "all";
    const periodDays = { "7d": 7, "30d": 30, "90d": 90, "1y": 365 };
    if (period !== "all" && !periodDays[period]) return res.status(400).json({ success: false, message: "Invalid stats period." });

    const gameQuery = {
      $or: [{ whiteUser: userId }, { blackUser: userId }],
      source: { $ne: "lichess" },
    };
    const ratedGameQuery = {
      $or: [
        { whiteUser: userId, blackUser: { $exists: true, $nin: [null, userId] } },
        { blackUser: userId, whiteUser: { $exists: true, $nin: [null, userId] } }
      ],
      source: { $ne: "lichess" },
    };
    if (period !== "all") {
      const since = new Date();
      since.setDate(since.getDate() - periodDays[period]);
      gameQuery.createdAt = { $gte: since };
    }

    const [rating, statistic, games, ratingGames] = await Promise.all([
      Rating.findOne({ user: userId }).lean(),
      Statistic.findOne({ user: userId }).lean(),
      Game.find(gameQuery).select("whiteUser blackUser winner timeMode createdAt").sort({ createdAt: 1 }).lean(),
      period === "all"
        ? Game.find(gameQuery).select("whiteUser blackUser timeMode createdAt").sort({ createdAt: 1 }).lean()
        : Game.find(ratedGameQuery).select("whiteUser blackUser timeMode createdAt").sort({ createdAt: 1 }).lean()
    ]);

    if (!rating || !statistic) return res.status(404).json({ success: false, message: "No stats found yet." });

    const totals = {
      rapid: { games: 0, wins: 0, losses: 0, draws: 0 },
      blitz: { games: 0, wins: 0, losses: 0, draws: 0 },
      bullet: { games: 0, wins: 0, losses: 0, draws: 0 }
    };
    for (const game of games) {
      if (!totals[game.timeMode]) continue;
      const playerColor = String(game.whiteUser) === String(userId) ? "white" : "black";
      const result = game.winner === "draw" ? "draw" : game.winner === playerColor ? "wins" : "losses";
      totals[game.timeMode].games += 1;
      totals[game.timeMode][result] += 1;
    }
    if (period === "all" && games.length === 0) {
      for (const mode of Object.keys(totals)) {
        for (const metric of Object.keys(totals[mode])) {
          totals[mode][metric] = statistic[`${mode}${metric.charAt(0).toUpperCase()}${metric.slice(1)}`] || 0;
        }
      }
    }

    const withWinRate = Object.fromEntries(
      Object.entries(totals).map(([mode, values]) => [
        mode, { ...values, winRate: values.games ? Math.round((values.wins / values.games) * 100) : 0 }
      ])
    );
    const totalGames = Object.values(totals).reduce((sum, values) => sum + values.games, 0);
    const wins = Object.values(totals).reduce((sum, values) => sum + values.wins, 0);
    const losses = Object.values(totals).reduce((sum, values) => sum + values.losses, 0);
    const draws = Object.values(totals).reduce((sum, values) => sum + values.draws, 0);

    const historyFor = (mode) => {
      const history = rating[`${mode}History`] || [];
      if (period === "all") return history;
      const dates = rating[`${mode}HistoryDates`] || [];
      const historyStart = history.length - dates.length;
      const legacyRatingCount = Math.max(0, historyStart - 1);
      const firstDatedRating = dates.length ? new Date(dates[0]) : null;
      const legacyGames = ratingGames
        .filter((game) => game.timeMode === mode)
        .filter((game) => !firstDatedRating || new Date(game.createdAt) < firstDatedRating)
        .slice(0, legacyRatingCount);
      const points = legacyGames.map((game, index) => ({ date: game.createdAt, rating: history[index + 1] }));
      history.slice(historyStart).forEach((value, index) => { points.push({ date: dates[index], rating: value }); });
      const since = new Date();
      since.setDate(since.getDate() - periodDays[period]);
      return points.filter((point) => point.date && new Date(point.date) >= since).map((point) => point.rating);
    };

    res.json({
      success: true,
      rapidRating: rating.rapidRating || 1200,
      blitzRating: rating.blitzRating || 1200,
      bulletRating: rating.bulletRating || 1200,
      wins, losses, draws,
      gamesPlayed: totalGames,
      winRate: totalGames ? Math.round((wins / totalGames) * 100) : 0,
      rapidPeak: rating.rapidPeak,
      blitzPeak: rating.blitzPeak,
      bulletPeak: rating.bulletPeak,
      rapidHistory: historyFor("rapid"),
      blitzHistory: historyFor("blitz"),
      bulletHistory: historyFor("bullet"),
      rapidGames: withWinRate.rapid.games,
      rapidWins: withWinRate.rapid.wins,
      rapidLosses: withWinRate.rapid.losses,
      rapidDraws: withWinRate.rapid.draws,
      rapidWinRate: withWinRate.rapid.winRate,
      blitzGames: withWinRate.blitz.games,
      blitzWins: withWinRate.blitz.wins,
      blitzLosses: withWinRate.blitz.losses,
      blitzDraws: withWinRate.blitz.draws,
      blitzWinRate: withWinRate.blitz.winRate,
      bulletGames: withWinRate.bullet.games,
      bulletWins: withWinRate.bullet.wins,
      bulletLosses: withWinRate.bullet.losses,
      bulletDraws: withWinRate.bullet.draws,
      bulletWinRate: withWinRate.bullet.winRate
    });
  } catch (err) {
    console.error("Show status error:", err);
    res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

async function updateProfile(req, res) {
  try {
    const { username, fullName, country, bio, dateOfBirth } = req.body;
    const user = await User.findById(req.session.user.id);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    if (!username || username.length < 3 || username.length > 24) return res.status(400).json({ success: false, message: "Username must be 3-24 characters." });

    const existingUser = await User.findOne({ username, _id: { $ne: user._id } });
    if (existingUser) return res.status(409).json({ success: false, message: "Username already taken." });

    user.username = username.trim();
    user.fullName = fullName?.trim() || "";
    user.country = country || "";
    user.bio = bio?.trim() || "";
    user.dateOfBirth = dateOfBirth || null;
    if (req.file) user.profileImage = req.file.path;
    await user.save();
    req.session.user.username = user.username;
    req.session.user.profileImage = user.profileImage;
    req.session.save(() => res.json({ success: true, user: req.session.user }));
  } catch (err) {
    console.error("Update profile error:", err);
    res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

function logoutUser(req, res) {
  req.session.destroy((error) => {
    if (error) return res.status(500).json({ success: false, message: "Could not log out." });
    res.clearCookie("connect.sid");
    return res.json({ success: true });
  });
}

async function showFriends(req, res) {
  try {
    const user = await User.findById(req.session.user.id).lean();
    const friend = await Friend.findOne({ user: req.session.user.id })
      .populate("friends", "username fullName country profileImage")
      .populate("friendRequests", "username fullName country profileImage")
      .lean();
    res.json({
      success: true,
      user: { ...user, friends: friend?.friends || [], friendRequests: friend?.friendRequests || [] }
    });
  } catch (err) {
    console.error("Show friends error:", err);
    res.status(500).json({ success: false, message: "Something went wrong." });
  }
}

// ── LICHESS CALLBACK ────────────────────────────────────
async function lichessCallback(req, res) {
  const frontendUrl = process.env.CLIENT_URL || "http://localhost:5173";
  try {
    const { code } = req.query;
    const verifier = req.cookies?.lichess_verifier;
    if (!code || !verifier) return res.redirect(`${frontendUrl}/login?error=lichess_no_code`);

    const redirectUri = process.env.LICHESS_CALLBACK_URL || "http://localhost:3000/auth/lichess/callback";
    const { exchangeCodeForToken, fetchAccount, syncLichessUser } = require("../utils/lichessSync");

    const tokenData = await exchangeCodeForToken({ code, verifier, redirectUri });
    const accessToken = tokenData.access_token;
    if (!accessToken) return res.redirect(`${frontendUrl}/login?error=lichess_token`);

    const account = await fetchAccount(accessToken);

    let user = await User.findOne({ lichessId: account.id });

    if (!user) {
      const tempEmail = `${account.id}@lichess.local`;
      const dummyPassword = crypto.randomBytes(32).toString("hex");

      let username = account.username;
      const taken = await User.findOne({ username });
      if (taken) username = `${account.username}_${account.id.slice(-4)}`;

      user = await User.create({
        email: tempEmail,
        password: dummyPassword,
        username,
        fullName: account.profile?.realName || account.username,
        profileImage: `https://lichess1.org/avatar/${account.username}`,
        isVerified: true,
        profileSetup: true,
        lichessId: account.id,
        lichessUsername: account.username,
      });

      await Rating.create({ user: user._id });
      await Friend.create({ user: user._id });
      await Statistic.create({ user: user._id });
    } else {
      user.lichessUsername = account.username;
      user.profileImage = user.profileImage || `https://lichess1.org/avatar/${account.username}`;
      await user.save();
    }

    try {
      await syncLichessUser({ chessTrionUserId: user._id.toString(), accessToken });
    } catch (syncErr) {
      console.error("Lichess sync warning:", syncErr);
    }

    const token = jwt.sign(
      {
        id: user._id,
        username: user.username,
        email: user.email,
        role: user.role,
        rapidRating: user.rapidRating,
        blitzRating: user.blitzRating,
        bulletRating: user.bulletRating,
        boardTheme: user.boardTheme,
        profileImage: user.profileImage,
      },
      process.env.JWT_SECRET || "ChessTrionjwtsecret",
      { expiresIn: "7d" }
    );

    res.clearCookie("lichess_verifier");
    res.clearCookie("lichess_state");

    return res.redirect(`${frontendUrl}/login?token=${token}&lichess=1`);
  } catch (err) {
    console.error("Lichess callback error:", err);
    return res.redirect(`${frontendUrl}/login?error=lichess_failed`);
  }
}

module.exports = {
  registerUser,
  setupProfile,
  loginUser,
  getMe,
  showProfile,
  getPublicProfile,
  updateProfile,
  logoutUser,
  showFriends,
  showStatus,
  lichessCallback,
};