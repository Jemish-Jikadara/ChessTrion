require("dotenv").config();

const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const session = require("express-session");
const MongoStore = require("connect-mongo");
const cloudinary = require("./src/config/cloudinary");
const cors = require("cors");
const cookieParser = require("cookie-parser");

const connectDB = require("./src/config/db");
const authRoutes = require("./src/routes/authRoutes");
const passport = require("passport");
require("./src/config/passport");
const gameRoutes = require("./src/routes/gameRoutes");
const pageRoutes = require("./src/routes/pageRoutes");
const settingsRoutes = require("./src/routes/settingsRoutes");
const friendRoutes = require("./src/routes/friendRoutes");
const reportRoutes = require("./src/routes/reportRoutes");
const adminRoutes = require("./src/routes/adminRoutes");
const aiCoachRoutes = require("./src/routes/aiCoachRoutes");
const messageRoutes = require("./src/routes/messageRoutes");
const tournamentRoutes = require("./src/routes/tournamentRoutes");
const puzzleRoutes = require("./src/routes/puzzleRoutes");
const {
  processUpcomingTournaments,
  recoverOnBoot,
  processNoShows,
  reportMatchResult,
} = require("./src/utils/tournamentScheduler");
const { calculateElo } = require("./src/utils/rating");

const app = express();
const server = http.createServer(app);

const allowedOrigins = [
  "https://chesstrion-frontend.vercel.app",
  "https://chesstrion.vercel.app",
  "http://localhost:5173",
  "http://localhost:3000",
  "https://localhost",
];
const io = new Server(server, {
  cors: { origin: allowedOrigins, methods: ["GET", "POST"], credentials: true },
});
const PORT = process.env.PORT || 3000;
app.set("trust proxy", 1);
connectDB();
app.use(express.static(path.join(__dirname, "public")));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(cookieParser());

app.use(session({
  secret: process.env.SESSION_SECRET || "ChessTrionsecret",
  resave: false,
  saveUninitialized: false,
  proxy: true,
  store: MongoStore.create({ mongoUrl: process.env.MONGO_URI }),
  cookie: {
    maxAge: 1000 * 60 * 60 * 24 * 7,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
  },
}));
app.use(passport.initialize());
app.use(passport.session());

app.get("/health", (req, res) => {
  res.status(200).json({ success: true, message: "ChessTrion server is healthy", uptime: process.uptime() });
});

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "ChessTrion API is running. This is a JSON API server — the website itself is served separately by the React app (default: http://localhost:5173).",
  });
});

app.use("/", friendRoutes);
app.use("/", authRoutes);
app.use("/", gameRoutes);
app.use("/", pageRoutes);
app.use("/", settingsRoutes);
app.use("/", reportRoutes);
app.use("/", adminRoutes);
app.use("/", aiCoachRoutes);
app.use("/", messageRoutes);
app.use("/", tournamentRoutes);
app.use("/", puzzleRoutes);

app.use((req, res) => res.status(404).json({ success: false, message: "Not found" }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ success: false, message: err.message || "Something went wrong" });
});

let waitingPlayer = null;
let activeUsersCount = 0;
const rooms = {};
const socketToRoom = {};
const customRooms = {};

const userSockets = {};
const userStatus = {};
const pendingChallenges = {};
const notifications = {};

const globalChat = [];
const GLOBAL_CHAT_LIMIT = 100;

function addNotification(userId, payload) {
  if (!userId) return null;
  if (!notifications[userId]) notifications[userId] = [];
  const notif = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
    read: false,
    ...payload,
  };
  notifications[userId].push(notif);
  if (notifications[userId].length > 50) notifications[userId].shift();
  const socketId = userSockets[userId];
  if (socketId) io.to(socketId).emit("notificationReceived", notif);
  return notif;
}
app.locals.addNotification = addNotification;
app.set("io", io);

function isUserPlaying(userId) {
  if (!userId) return false;
  if (userStatus[userId] === "playing") return true;
  const socketId = userSockets[userId];
  if (!socketId) return false;
  return !!socketToRoom[socketId];
}

function clearUserChallenges(userId, socketId) {
  for (const id of Object.keys(pendingChallenges)) {
    const c = pendingChallenges[id];
    if (c.fromUserId === userId || c.toUserId === userId) {
      clearTimeout(c.timer);
      delete pendingChallenges[id];
      const other = c.fromSocketId === socketId ? c.toSocketId : c.fromSocketId;
      io.sockets.sockets.get(other)?.emit("challengeCancelled", { challengeId: id });
    }
  }
}

function generateRoomCode() {
  let code, attempts = 0;
  do {
    code = "";
    for (let i = 0; i < 8; i++) code += Math.floor(Math.random() * 10);
    attempts++;
  } while (customRooms[code] && attempts < 50);
  return code;
}

function buildGameRoom({ roomId, tc, whitePlayer, blackPlayer }) {
  const totalSeconds = tc.minutes * 60;
  const isTournamentRoom = roomId.startsWith("tournament-");
  rooms[roomId] = {
    sockets: new Set(),
    moved: false,
    firstMoveTimer: null,
    whiteUser: whitePlayer,
    blackUser: blackPlayer,
    whiteTime: totalSeconds,
    blackTime: totalSeconds,
    increment: tc.increment || 0,
    turn: "w",
    moves: [],
    chat: [],
    timeControl: tc,
    status: "active",
    createdAt: Date.now(),
    spectators: new Set(),
    lastUpdate: Date.now(),
    timer: null,
  };

  if (!isTournamentRoom) {
    rooms[roomId].firstMoveTimer = setTimeout(() => {
      if (rooms[roomId] && !rooms[roomId].moved) {
        io.to(roomId).emit("firstMoveTimeout");
        clearRoom(roomId);
      }
    }, 60000);
  }

  rooms[roomId].timer = setInterval(() => {
    const room = rooms[roomId];
    if (!room) return;
    const now = Date.now();
    const elapsed = Math.floor((now - room.lastUpdate) / 1000);
    if (elapsed <= 0) return;
    room.lastUpdate = now;
    if (room.turn === "w") room.whiteTime -= elapsed;
    else room.blackTime -= elapsed;
    // ✅ FIX: include roomId in payload so client can filter stale streams
    io.to(roomId).emit("timerUpdate", {
      roomId,
      whiteTime: room.whiteTime,
      blackTime: room.blackTime,
      turn: room.turn,
    });
    if (room.whiteTime <= 0 || room.blackTime <= 0) {
      clearInterval(room.timer);
      io.to(roomId).emit("timeOut", { roomId, winner: room.whiteTime <= 0 ? "black" : "white" });
    }
  }, 1000);
}

io.on("connection", (socket) => {
  console.log("Socket connected:", socket.id);
  activeUsersCount++;
  io.emit("activeUsersUpdate", activeUsersCount);
  socket.emit("globalChatHistory", globalChat);

  socket.on("registerUser", ({ userId, username }) => {
    if (!userId) return;
    userSockets[userId] = socket.id;
    socket.data.userId = userId;
    socket.data.username = username || "Player";
    socket.join(`user:${userId}`);
    socket.emit("registered", { userId });
  });

  socket.on("sendDirectMessage", async ({ toUserId, message }) => {
    const fromUserId = socket.data.userId;
    const fromUsername = socket.data.username;
    if (!fromUserId || !toUserId || !message?.trim()) return;
    try {
      const Message = require("./src/models/Message");
      const newMsg = await Message.create({
        sender: fromUserId,
        receiver: toUserId,
        message: message.trim().slice(0, 1000),
      });
      const payload = {
        id: newMsg._id,
        sender: fromUserId,
        receiver: toUserId,
        senderUsername: fromUsername,
        message: newMsg.message,
        read: false,
        createdAt: newMsg.createdAt,
      };
      const receiverSocketId = userSockets[toUserId];
      if (receiverSocketId) {
        io.to(receiverSocketId).emit("directMessageReceived", payload);
      }
      socket.emit("directMessageSent", payload);
      addNotification(toUserId, {
        type: "message",
        title: "New Message",
        text: `${fromUsername} sent you a message: "${newMsg.message.slice(0, 60)}${newMsg.message.length > 60 ? "..." : ""}"`,
        fromUserId,
        fromUsername,
      });
    } catch (err) {
      console.error("Send direct message error:", err);
      socket.emit("directMessageError", { message: "Failed to send message." });
    }
  });

  socket.on("markDirectMessageRead", async ({ fromUserId }) => {
    const myUserId = socket.data.userId;
    if (!myUserId || !fromUserId) return;
    try {
      const Message = require("./src/models/Message");
      await Message.updateMany(
        { sender: fromUserId, receiver: myUserId, read: false },
        { $set: { read: true } }
      );
    } catch (err) {
      console.error("Mark read error:", err);
    }
  });

  socket.on("getUnreadMessageCount", async () => {
    const myUserId = socket.data.userId;
    if (!myUserId) return;
    try {
      const Message = require("./src/models/Message");
      const count = await Message.countDocuments({
        receiver: myUserId,
        read: false,
      });
      socket.emit("unreadMessageCount", { count });
    } catch (err) {
      console.error("Get unread count error:", err);
    }
  });

  socket.on("unregisterUser", ({ userId }) => {
    if (!userId) return;
    if (userSockets[userId] === socket.id) {
      delete userSockets[userId];
      delete userStatus[userId];
      clearUserChallenges(userId, socket.id);
    }
  });

  socket.on("setStatus", ({ status }) => {
    const userId = socket.data.userId;
    if (!userId) return;
    if (status === "playing" || status === "idle") userStatus[userId] = status;
  });

  socket.on("getNotifications", () => {
    const userId = socket.data.userId;
    if (!userId) return;
    socket.emit("notificationsList", notifications[userId] || []);
  });

  socket.on("markNotificationRead", ({ notificationId }) => {
    const userId = socket.data.userId;
    if (!userId || !notifications[userId]) return;
    const n = notifications[userId].find((x) => x.id === notificationId);
    if (n) n.read = true;
    socket.emit("notificationsList", notifications[userId]);
  });

  socket.on("markAllNotificationsRead", () => {
    const userId = socket.data.userId;
    if (!userId || !notifications[userId]) return;
    notifications[userId].forEach((n) => (n.read = true));
    socket.emit("notificationsList", notifications[userId]);
  });

  socket.on("clearNotifications", () => {
    const userId = socket.data.userId;
    if (!userId) return;
    notifications[userId] = [];
    socket.emit("notificationsList", []);
  });

  socket.on("sendChallenge", ({ fromUser, toUser, timeControl }) => {
    if (!fromUser?.id || !toUser?.id || !timeControl) {
      socket.emit("challengeError", { message: "Invalid challenge data." });
      return;
    }
    if (fromUser.id === toUser.id) {
      socket.emit("challengeError", { message: "Cannot challenge yourself." });
      return;
    }
    const targetSocketId = userSockets[toUser.id];
    if (!targetSocketId) {
      socket.emit("challengeError", { message: `${toUser.username || "User"} is offline.` });
      return;
    }
    const targetSocket = io.sockets.sockets.get(targetSocketId);
    if (!targetSocket) {
      delete userSockets[toUser.id];
      socket.emit("challengeError", { message: "User is not available." });
      return;
    }
    if (isUserPlaying(toUser.id)) {
      socket.emit("challengeError", { message: `${toUser.username || "User"} is currently playing a game.` });
      return;
    }
    for (const c of Object.values(pendingChallenges)) {
      if (c.toUserId === toUser.id) {
        socket.emit("challengeError", { message: `${toUser.username || "User"} already has a pending challenge.` });
        return;
      }
    }
    for (const c of Object.values(pendingChallenges)) {
      if (c.fromUserId === fromUser.id) {
        socket.emit("challengeError", { message: "You already have a pending challenge." });
        return;
      }
    }
    const challengeId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const expiresAt = Date.now() + 60000;
    const timer = setTimeout(() => {
      const c = pendingChallenges[challengeId];
      if (!c) return;
      delete pendingChallenges[challengeId];
      io.sockets.sockets.get(c.fromSocketId)?.emit("challengeExpired", { challengeId });
      io.sockets.sockets.get(c.toSocketId)?.emit("challengeExpired", { challengeId });
    }, 60000);
    pendingChallenges[challengeId] = {
      id: challengeId,
      fromUserId: fromUser.id,
      fromUsername: fromUser.username,
      fromSocketId: socket.id,
      toUserId: toUser.id,
      toUsername: toUser.username,
      toSocketId: targetSocketId,
      timeControl,
      expiresAt,
      timer,
    };
    targetSocket.emit("challengeReceived", {
      challengeId,
      from: { id: fromUser.id, username: fromUser.username },
      timeControl,
      expiresAt,
    });
    socket.emit("challengeSent", { challengeId, expiresAt });
  });

  socket.on("respondChallenge", ({ challengeId, accept }) => {
    const c = pendingChallenges[challengeId];
    if (!c) { socket.emit("challengeError", { message: "Challenge expired." }); return; }
    if (socket.id !== c.toSocketId) { socket.emit("challengeError", { message: "Not your challenge." }); return; }
    clearTimeout(c.timer);
    delete pendingChallenges[challengeId];
    const challengerSocket = io.sockets.sockets.get(c.fromSocketId);
    if (!accept) { challengerSocket?.emit("challengeDeclined", { challengeId }); return; }
    if (!challengerSocket) { socket.emit("challengeError", { message: "Challenger disconnected." }); return; }
    if (waitingPlayer && (waitingPlayer.socketId === c.fromSocketId || waitingPlayer.socketId === socket.id)) {
      waitingPlayer = null;
    }
    const roomId = `room-${c.fromSocketId}-${socket.id}`;
    const tc = c.timeControl;
    const hostIsWhite = Math.random() < 0.5;
    const hostColor = hostIsWhite ? "w" : "b";
    const joinerColor = hostIsWhite ? "b" : "w";
    const whitePlayer = hostIsWhite
      ? { id: c.fromUserId, username: c.fromUsername }
      : { id: c.toUserId, username: c.toUsername };
    const blackPlayer = hostIsWhite
      ? { id: c.toUserId, username: c.toUsername }
      : { id: c.fromUserId, username: c.fromUsername };
    socket.join(roomId);
    challengerSocket.join(roomId);
    buildGameRoom({ roomId, tc, whitePlayer, blackPlayer });
    rooms[roomId].sockets.add(c.fromSocketId);
    rooms[roomId].sockets.add(socket.id);
    challengerSocket.emit("matchFound", {
      roomId, color: hostColor,
      opponent: { id: c.toUserId, username: c.toUsername },
      timeControl: tc,
    });
    socket.emit("matchFound", {
      roomId, color: joinerColor,
      opponent: { id: c.fromUserId, username: c.fromUsername },
      timeControl: tc,
    });
  });

  socket.on("cancelChallenge", ({ challengeId }) => {
    let c = challengeId ? pendingChallenges[challengeId] : null;
    if (!c) {
      for (const pc of Object.values(pendingChallenges)) {
        if (pc.fromSocketId === socket.id) { c = pc; break; }
      }
    }
    if (!c || c.fromSocketId !== socket.id) return;
    clearTimeout(c.timer);
    delete pendingChallenges[c.id];
    io.sockets.sockets.get(c.toSocketId)?.emit("challengeCancelled", { challengeId: c.id });
  });

  socket.on("getLiveGames", () => {
    const liveGames = [];
    for (const [roomId, room] of Object.entries(rooms)) {
      if (!room.whiteUser || !room.blackUser) continue;
      liveGames.push({
        roomId,
        whiteUserId: room.whiteUser.id,
        blackUserId: room.blackUser.id,
        whitePlayer: room.whiteUser.username || "White",
        blackPlayer: room.blackUser.username || "Black",
        whiteRating: room.whiteUser.rating || 1200,
        blackRating: room.blackUser.rating || 1200,
        whiteTime: Math.max(0, Math.floor(room.whiteTime)),
        blackTime: Math.max(0, Math.floor(room.blackTime)),
        timeControl: room.timeControl || { minutes: 10, increment: 0, mode: "rapid", label: "10+0" },
        turn: room.turn,
        moveCount: room.moves.length,
        status: room.status || "active",
        spectators: room.spectators?.size || 0,
        createdAt: room.createdAt || Date.now(),
      });
    }
    socket.emit("liveGamesList", liveGames);
  });

  socket.on("findMatch", ({ player, timeControl }) => {
    if (
      waitingPlayer &&
      waitingPlayer.socketId !== socket.id &&
      waitingPlayer.timeControl.mode === timeControl.mode &&
      waitingPlayer.timeControl.minutes === timeControl.minutes &&
      waitingPlayer.timeControl.increment === timeControl.increment
    ) {
      const roomId = `room-${waitingPlayer.socketId}-${socket.id}`;
      const tc = waitingPlayer.timeControl || timeControl;
      const hostIsWhite = Math.random() < 0.5;
      const hostColor = hostIsWhite ? "w" : "b";
      const joinerColor = hostIsWhite ? "b" : "w";
      const whitePlayer = hostIsWhite ? waitingPlayer.player : player;
      const blackPlayer = hostIsWhite ? player : waitingPlayer.player;
      socket.join(roomId);
      io.sockets.sockets.get(waitingPlayer.socketId)?.join(roomId);
      buildGameRoom({ roomId, tc, whitePlayer, blackPlayer });
      rooms[roomId].sockets.add(waitingPlayer.socketId);
      rooms[roomId].sockets.add(socket.id);
      io.to(waitingPlayer.socketId).emit("matchFound", {
        roomId, color: hostColor,
        opponent: { id: player.id, username: player.username },
        timeControl: tc,
      });
      socket.emit("matchFound", {
        roomId, color: joinerColor,
        opponent: { id: waitingPlayer.player.id, username: waitingPlayer.player.username },
        timeControl: tc,
      });
      waitingPlayer = null;
    } else {
      waitingPlayer = { socketId: socket.id, player, timeControl };
      socket.emit("waitingForOpponent");
    }
  });

  socket.on("createCustomRoom", ({ player, timeControl }) => {
    const code = generateRoomCode();
    customRooms[code] = { hostSocketId: socket.id, hostPlayer: player, timeControl, createdAt: Date.now() };
    socket.emit("customRoomCreated", { code });
  });

  socket.on("cancelCustomRoom", ({ code }) => {
    if (code && customRooms[code] && customRooms[code].hostSocketId === socket.id) {
      delete customRooms[code];
    }
  });

  socket.on("joinCustomRoom", ({ player, code }) => {
    const normalizedCode = String(code || "").trim();
    const pending = customRooms[normalizedCode];
    if (!pending) { socket.emit("customRoomError", { message: "Room not found. Check the code and try again." }); return; }
    if (pending.hostSocketId === socket.id) { socket.emit("customRoomError", { message: "You cannot join your own room." }); return; }
    const hostSocket = io.sockets.sockets.get(pending.hostSocketId);
    if (!hostSocket) {
      delete customRooms[normalizedCode];
      socket.emit("customRoomError", { message: "Host has disconnected." });
      return;
    }

    delete customRooms[normalizedCode];
    const roomId = `room-${pending.hostSocketId}-${socket.id}`;
    const tc = pending.timeControl;

    const hostIsWhite = Math.random() < 0.5;
    const hostColor = hostIsWhite ? "w" : "b";
    const joinerColor = hostIsWhite ? "b" : "w";
    const whitePlayer = hostIsWhite ? pending.hostPlayer : player;
    const blackPlayer = hostIsWhite ? player : pending.hostPlayer;
    socket.join(roomId);
    hostSocket.join(roomId);
    buildGameRoom({ roomId, tc, whitePlayer, blackPlayer });
    rooms[roomId].sockets.add(pending.hostSocketId);
    rooms[roomId].sockets.add(socket.id);
    io.to(pending.hostSocketId).emit("customMatchFound", {
      roomId, color: hostColor,
      opponent: { id: player.id, username: player.username },
      timeControl: tc,
    });
    socket.emit("customMatchFound", {
      roomId, color: joinerColor,
      opponent: { id: pending.hostPlayer.id, username: pending.hostPlayer.username },
      timeControl: tc,
    });
  });

  // ✅ FIXED: leave previous room before joining new one
  socket.on("joinOnlineRoom", async ({ roomId }) => {
    // ✅ FIX: if this socket was in a different room, leave it first
    // (prevents stale timerUpdate / opponentMove broadcasts from the old room)
    const previousRoomId = socketToRoom[socket.id];
    if (previousRoomId && previousRoomId !== roomId) {
      socket.leave(previousRoomId);
      const prevRoom = rooms[previousRoomId];
      if (prevRoom) {
        prevRoom.sockets.delete(socket.id);
      }
      // Clear the socket's room mapping until we set the new one below
      delete socketToRoom[socket.id];
    }

    socket.join(roomId);
    socketToRoom[socket.id] = roomId;

    let room = rooms[roomId];
    const isTournamentRoom = roomId && roomId.startsWith("tournament-");

    if (!room && isTournamentRoom) {
      try {
        const Tournament = require("./src/models/Tournament");
        const afterPrefix = roomId.slice("tournament-".length);
        const tournamentId = afterPrefix.slice(0, 24);
        const matchId = afterPrefix.slice(25);

        const trn = await Tournament.findById(tournamentId);
        if (trn && trn.status === "ongoing") {
          let match = null;
          for (const round of trn.rounds) {
            const m = round.matches.find((x) => x.matchId === matchId);
            if (m) { match = m; break; }
          }
          if (match && match.status !== "completed" && match.status !== "abandoned") {
            const whitePlayer = {
              id: match.white.toString(),
              username: match.whiteUsername || "White",
              rating: 1200,
            };
            const blackPlayer = {
              id: match.black ? match.black.toString() : null,
              username: match.blackUsername || "Black",
              rating: 1200,
            };
            const wp = trn.players.find((p) => p.user.toString() === whitePlayer.id);
            const bp = trn.players.find((p) => p.user.toString() === blackPlayer.id);
            if (wp) whitePlayer.rating = wp.ratingAtEntry || 1200;
            if (bp) blackPlayer.rating = bp.ratingAtEntry || 1200;

            const tc = {
              minutes: trn.timeControl.minutes,
              increment: trn.timeControl.increment,
              mode: trn.mode,
              label: trn.timeControl.label,
            };
            buildGameRoom({ roomId, tc, whitePlayer, blackPlayer });
            room = rooms[roomId];
            console.log(`Tournament room lazily created: ${roomId}`);
          }
        }
      } catch (err) {
        console.error("Lazy-create tournament room error:", err);
      }
    }

    if (room) {
      room.sockets.add(socket.id);
      socket.to(roomId).emit("opponentReconnected");
      socket.emit("onlineGameState", {
        moves: room.moves,
        whiteTime: room.whiteTime,
        blackTime: room.blackTime,
        turn: room.turn,
        chat: room.chat,
      });

      if (isTournamentRoom && room.sockets.size >= 2) {
        try {
          const Tournament = require("./src/models/Tournament");
          const afterPrefix = roomId.slice("tournament-".length);
          const tournamentId = afterPrefix.slice(0, 24);
          const matchId = afterPrefix.slice(25);
          const trn = await Tournament.findById(tournamentId);
          if (trn && trn.status === "ongoing") {
            for (const round of trn.rounds) {
              const m = round.matches.find((x) => x.matchId === matchId);
              if (m && m.status === "ready") {
                m.status = "in_progress";
                await trn.save();
                break;
              }
            }
          }
        } catch (err) {
          console.error("Mark tournament match in_progress error:", err);
        }
      }
    }
  });

  socket.on("joinAsSpectator", ({ roomId }) => {
    const room = rooms[roomId];
    if (!room) {
      socket.emit("spectatorError", { message: "Game not found or has ended." });
      return;
    }
    socket.join(roomId);
    if (!room.spectators) room.spectators = new Set();
    room.spectators.add(socket.id);

    socket.emit("onlineGameState", {
      moves: room.moves,
      whiteTime: room.whiteTime,
      blackTime: room.blackTime,
      turn: room.turn,
      chat: room.chat || [],
      whitePlayer: room.whiteUser,
      blackPlayer: room.blackUser,
      timeControl: room.timeControl,
      isSpectator: true,
    });

    io.to(roomId).emit("spectatorCountUpdate", { count: room.spectators.size });
  });

  socket.on("leaveSpectator", ({ roomId }) => {
    const room = rooms[roomId];
    if (room && room.spectators) {
      room.spectators.delete(socket.id);
      io.to(roomId).emit("spectatorCountUpdate", { count: room.spectators.size });
    }
    socket.leave(roomId);
  });

  socket.on("onlineMove", ({ roomId, move }) => {
    const room = rooms[roomId];
    if (!room) return;
    room.moves.push(move);
    if (!room.moved) {
      room.moved = true;
      if (room.firstMoveTimer) {
        clearTimeout(room.firstMoveTimer);
        room.firstMoveTimer = null;
      }
    }
    const now = Date.now();
    const elapsed = Math.floor((now - room.lastUpdate) / 1000);
    if (room.turn === "w") {
      room.whiteTime = Math.max(0, room.whiteTime - elapsed);
      room.whiteTime += room.increment;
    } else {
      room.blackTime = Math.max(0, room.blackTime - elapsed);
      room.blackTime += room.increment;
    }
    room.turn = room.turn === "w" ? "b" : "w";
    room.lastUpdate = now;
    socket.to(roomId).emit("opponentMove", move);
    // ✅ include roomId in payload
    io.to(roomId).emit("timerUpdate", {
      roomId,
      whiteTime: room.whiteTime,
      blackTime: room.blackTime,
      turn: room.turn,
    });
  });

  socket.on("sendChatMessage", ({ roomId, message, sender }) => {
    const room = rooms[roomId];
    if (!room) return;
    const text = String(message || "").trim().slice(0, 300);
    if (!text) return;
    const chatMsg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      sender: sender || "Player",
      message: text,
      timestamp: Date.now(),
    };
    room.chat.push(chatMsg);
    io.to(roomId).emit("chatMessage", chatMsg);
  });

  socket.on("sendGlobalMessage", ({ sender, message, avatar }) => {
    const text = String(message || "").trim().slice(0, 300);
    if (!text || !sender) return;
    const chatMsg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      sender: String(sender).slice(0, 30),
      avatar: avatar || sender.charAt(0).toUpperCase(),
      message: text,
      timestamp: Date.now(),
    };
    globalChat.push(chatMsg);
    if (globalChat.length > GLOBAL_CHAT_LIMIT) {
      globalChat.shift();
    }
    io.emit("globalMessage", chatMsg);
  });

  socket.on("resign", ({ roomId }) => { socket.to(roomId).emit("opponentResigned"); clearRoom(roomId); });
  socket.on("offerDraw", ({ roomId }) => { socket.to(roomId).emit("drawOffered"); });
  socket.on("acceptDraw", ({ roomId }) => { socket.to(roomId).emit("drawAccepted"); clearRoom(roomId); });
  socket.on("declineDraw", ({ roomId }) => { socket.to(roomId).emit("drawDeclined"); });
  socket.on("abortGame", ({ roomId }) => { socket.to(roomId).emit("gameAborted"); clearRoom(roomId); });

  socket.on("tournament:join", ({ tournamentId }) => {
    if (!tournamentId) return;
    socket.join(`tournament:${tournamentId}`);
  });
  socket.on("tournament:leave", ({ tournamentId }) => {
    if (!tournamentId) return;
    socket.leave(`tournament:${tournamentId}`);
  });

  socket.on("disconnect", () => {
    for (const code of Object.keys(customRooms)) {
      if (customRooms[code].hostSocketId === socket.id) delete customRooms[code];
    }
    for (const [rId, room] of Object.entries(rooms)) {
      if (room.spectators && room.spectators.delete(socket.id)) {
        io.to(rId).emit("spectatorCountUpdate", { count: room.spectators.size });
      }
    }
    const userId = socket.data.userId;
    if (userId && userSockets[userId] === socket.id) {
      delete userSockets[userId];
      delete userStatus[userId];
      clearUserChallenges(userId, socket.id);
    }
    if (waitingPlayer && waitingPlayer.socketId === socket.id) waitingPlayer = null;
    const roomId = socketToRoom[socket.id];
    if (roomId && rooms[roomId]) {
      socket.to(roomId).emit("opponentDisconnected");
      rooms[roomId].sockets.delete(socket.id);
    }
    delete socketToRoom[socket.id];
    activeUsersCount = Math.max(0, activeUsersCount - 1);
    io.emit("activeUsersUpdate", activeUsersCount);
    console.log("Socket disconnected:", socket.id);
  });
});

async function clearRoom(roomId) {
  if (rooms[roomId]) {
    const isTournamentRoom = roomId.startsWith("tournament-");
    clearInterval(rooms[roomId].timer);
    if (rooms[roomId].firstMoveTimer) clearTimeout(rooms[roomId].firstMoveTimer);
    if (rooms[roomId].spectators) {
      for (const spectatorSocketId of rooms[roomId].spectators) {
        const spectatorSocket = io.sockets.sockets.get(spectatorSocketId);
        if (spectatorSocket) {
          spectatorSocket.emit("gameEnded", { roomId });
          spectatorSocket.leave(roomId);
        }
      }
    }
    delete rooms[roomId];

    if (isTournamentRoom) {
      try {
        const afterPrefix = roomId.slice("tournament-".length);
        const tournamentId = afterPrefix.slice(0, 24);
        const matchId = afterPrefix.slice(25);
        const Tournament = require("./src/models/Tournament");
        const trn = await Tournament.findById(tournamentId);
        if (trn && trn.status === "ongoing") {
          let alreadyDone = false;
          for (const round of trn.rounds) {
            const m = round.matches.find((x) => x.matchId === matchId);
            if (m && (m.status === "completed" || m.status === "abandoned")) {
              alreadyDone = true;
              break;
            }
          }
          if (!alreadyDone) {
            await reportMatchResult(tournamentId, matchId, "draw", roomId, io, addNotification);
          }
        }
      } catch (err) {
        console.error("clearRoom tournament report error:", err);
      }
    }
  }
}

// ✅ Export clearRoom so tournamentScheduler can clean up rooms after match reports
module.exports = { clearRoom, rooms };

recoverOnBoot().then(() => {
  setInterval(() => {
    processUpcomingTournaments(io, addNotification);
    processNoShows(io, addNotification);
  }, 30000);
});

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});