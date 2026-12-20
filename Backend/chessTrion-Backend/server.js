require("dotenv").config();

const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const session = require("express-session");
const MongoStore = require("connect-mongo");
const cloudinary = require("./src/config/cloudinary");
const cors = require("cors");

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
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
    credentials: true,
  },
});
const PORT = process.env.PORT || 3000;
app.set("trust proxy", 1);
connectDB();
app.use(express.static(path.join(__dirname, "public")));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  }),
);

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
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax"
}
}));
app.use(passport.initialize());
app.use(passport.session());
app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "ChessTrion server is healthy",
    uptime: process.uptime(),
  });
});

app.get("/", (req, res) => {
  res.json({
    success: true,
    message:
      "ChessTrion API is running. This is a JSON API server — the website itself is served separately by the React app (default: http://localhost:5173).",
  });
});
app.use("/", friendRoutes);
app.use("/", authRoutes);
app.use("/", gameRoutes);
app.use("/", pageRoutes);
app.use("/", settingsRoutes);
app.use("/", reportRoutes);
app.use("/", adminRoutes);
app.use((req, res) => {
  res.status(404).json({ success: false, message: "Not found" });
});
app.use((err, req, res, next) => {
  console.error(err);
  res
    .status(500)
    .json({ success: false, message: err.message || "Something went wrong" });
});

let waitingPlayer = null;
let activeUsersCount = 0;
const rooms = {};
const socketToRoom = {};
const customRooms = {};

// ── CHALLENGE SYSTEM ──
const userSockets = {};        // userId -> socketId
const userStatus = {};         // userId -> 'idle' | 'playing'
const pendingChallenges = {};  // challengeId -> { id, fromUserId, fromUsername, fromSocketId, toUserId, toUsername, toSocketId, timeControl, expiresAt, timer }

// ── NOTIFICATION SYSTEM ──
const notifications = {}; // userId -> [{ id, type, title, text, timestamp, read, meta }]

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

// ── GLOBAL CHAT (memory-based, last 100 messages) ──
const globalChat = [];
const GLOBAL_CHAT_LIMIT = 100;

// ── CHALLENGE HELPERS ──
function isUserPlaying(userId) {
  if (!userId) return false;
  if (userStatus[userId] === "playing") return true;
  const socketId = userSockets[userId];
  if (!socketId) return false;
  return !!socketToRoom[socketId];
}

function clearUserChallenges(userId, socketId) {
  for (const challengeId of Object.keys(pendingChallenges)) {
    const c = pendingChallenges[challengeId];
    if (c.fromUserId === userId || c.toUserId === userId) {
      clearTimeout(c.timer);
      delete pendingChallenges[challengeId];
      const otherSocketId = c.fromSocketId === socketId ? c.toSocketId : c.fromSocketId;
      const otherSocket = io.sockets.sockets.get(otherSocketId);
      otherSocket?.emit("challengeCancelled", { challengeId });
    }
  }
}

// ── Generate a unique 8-digit numeric room code ────────────────
function generateRoomCode() {
  let code;
  let attempts = 0;
  do {
    code = "";
    for (let i = 0; i < 8; i++) {
      code += Math.floor(Math.random() * 10);
    }
    attempts++;
  } while (customRooms[code] && attempts < 50);
  return code;
}

// ── Build a game room (shared by matchmaking, custom rooms, challenges) ──
function buildGameRoom({ roomId, tc, whitePlayer, blackPlayer }) {
  const totalSeconds = tc.minutes * 60;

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

  rooms[roomId].firstMoveTimer = setTimeout(() => {
    if (rooms[roomId] && !rooms[roomId].moved) {
      io.to(roomId).emit("firstMoveTimeout");
      clearRoom(roomId);
    }
  }, 60000);

  rooms[roomId].timer = setInterval(() => {
    const room = rooms[roomId];
    if (!room) return;

    const now = Date.now();
    const elapsed = Math.floor((now - room.lastUpdate) / 1000);
    if (elapsed <= 0) return;

    room.lastUpdate = now;

    if (room.turn === "w") room.whiteTime -= elapsed;
    else room.blackTime -= elapsed;

    io.to(roomId).emit("timerUpdate", {
      whiteTime: room.whiteTime,
      blackTime: room.blackTime,
      turn: room.turn,
    });

    if (room.whiteTime <= 0 || room.blackTime <= 0) {
      clearInterval(room.timer);
      io.to(roomId).emit("timeOut", {
        winner: room.whiteTime <= 0 ? "black" : "white",
      });
    }
  }, 1000);
}

io.on("connection", (socket) => {
  console.log("Socket connected:", socket.id);
  activeUsersCount++;
  io.emit("activeUsersUpdate", activeUsersCount);
  socket.emit("globalChatHistory", globalChat);

  // ── USER REGISTRATION (for challenges) ──
  socket.on("registerUser", ({ userId, username }) => {
    if (!userId) return;
    userSockets[userId] = socket.id;
    socket.data.userId = userId;
    socket.data.username = username || "Player";
    socket.emit("registered", { userId });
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
    if (status === "playing" || status === "idle") {
      userStatus[userId] = status;
    }
  });

  // ── NOTIFICATIONS ──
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

  // ── SEND CHALLENGE ──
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
      const challengerSocket = io.sockets.sockets.get(c.fromSocketId);
      const targetSocketNow = io.sockets.sockets.get(c.toSocketId);
      challengerSocket?.emit("challengeExpired", { challengeId });
      targetSocketNow?.emit("challengeExpired", { challengeId });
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

  // ── RESPOND TO CHALLENGE ──
  socket.on("respondChallenge", ({ challengeId, accept }) => {
    const c = pendingChallenges[challengeId];
    if (!c) {
      socket.emit("challengeError", { message: "Challenge expired." });
      return;
    }
    if (socket.id !== c.toSocketId) {
      socket.emit("challengeError", { message: "Not your challenge." });
      return;
    }

    clearTimeout(c.timer);
    delete pendingChallenges[challengeId];

    const challengerSocket = io.sockets.sockets.get(c.fromSocketId);

    if (!accept) {
      challengerSocket?.emit("challengeDeclined", { challengeId });
      return;
    }

    if (!challengerSocket) {
      socket.emit("challengeError", { message: "Challenger disconnected." });
      return;
    }

    // Remove from matchmaking queue if either party was in it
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
      roomId,
      color: hostColor,
      opponent: { id: c.toUserId, username: c.toUsername },
      timeControl: tc,
    });

    socket.emit("matchFound", {
      roomId,
      color: joinerColor,
      opponent: { id: c.fromUserId, username: c.fromUsername },
      timeControl: tc,
    });
  });

  socket.on("cancelChallenge", ({ challengeId }) => {
    let c = challengeId ? pendingChallenges[challengeId] : null;
    if (!c) {
      for (const pc of Object.values(pendingChallenges)) {
        if (pc.fromSocketId === socket.id) {
          c = pc;
          break;
        }
      }
    }
    if (!c) return;
    if (c.fromSocketId !== socket.id) return;

    clearTimeout(c.timer);
    delete pendingChallenges[c.id];

    const targetSocket = io.sockets.sockets.get(c.toSocketId);
    targetSocket?.emit("challengeCancelled", { challengeId: c.id });
  });

  // ── LIVE GAMES: get active rooms list ──
  socket.on("getLiveGames", () => {
    const liveGames = [];
    for (const [roomId, room] of Object.entries(rooms)) {
      if (!room.whiteUser || !room.blackUser) continue;
      liveGames.push({
        roomId,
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

  // ── EXISTING: MATCHMAKING ──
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
        roomId,
        color: hostColor,
        opponent: { id: player.id, username: player.username },
        timeControl: tc,
      });

      socket.emit("matchFound", {
        roomId,
        color: joinerColor,
        opponent: { id: waitingPlayer.player.id, username: waitingPlayer.player.username },
        timeControl: tc,
      });

      waitingPlayer = null;
    } else {
      waitingPlayer = { socketId: socket.id, player, timeControl };
      socket.emit("waitingForOpponent");
    }
  });

  // ── CUSTOM ROOM: create ──
  socket.on("createCustomRoom", ({ player, timeControl }) => {
    const code = generateRoomCode();
    customRooms[code] = {
      hostSocketId: socket.id,
      hostPlayer: player,
      timeControl,
      createdAt: Date.now(),
    };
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
    if (!pending) {
      socket.emit("customRoomError", { message: "Room not found. Check the code and try again." });
      return;
    }
    if (pending.hostSocketId === socket.id) {
      socket.emit("customRoomError", { message: "You cannot join your own room." });
      return;
    }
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
      roomId,
      color: hostColor,
      opponent: { id: player.id, username: player.username },
      timeControl: tc,
    });

    socket.emit("customMatchFound", {
      roomId,
      color: joinerColor,
      opponent: { id: pending.hostPlayer.id, username: pending.hostPlayer.username },
      timeControl: tc,
    });
  });

  // ── JOIN ONLINE ROOM ──
  socket.on("joinOnlineRoom", ({ roomId }) => {
    socket.join(roomId);
    socketToRoom[socket.id] = roomId;

    const room = rooms[roomId];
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
    }
  });

  socket.on("onlineMove", ({ roomId, move }) => {
    const room = rooms[roomId];
    if (!room) return;
    room.moves.push(move);

    if (!room.moved) {
      room.moved = true;
      clearTimeout(room.firstMoveTimer);
      room.firstMoveTimer = null;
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

    io.to(roomId).emit("timerUpdate", {
      whiteTime: room.whiteTime,
      blackTime: room.blackTime,
      turn: room.turn,
    });
  });

  // ── LIVE GAME CHAT ──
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

  // ── GLOBAL CHAT ──
  socket.on("sendGlobalMessage", ({ sender, message, avatar }) => {
    const text = String(message || "").trim().slice(0, 300);
    if (!text) return;
    if (!sender) return;

    const chatMsg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      sender: String(sender).slice(0, 30),
      avatar: avatar || sender.charAt(0).toUpperCase(),
      message: text,
      timestamp: Date.now(),
    };
    globalChat.push(chatMsg);
    if (globalChat.length > GLOBAL_CHAT_LIMIT) globalChat.shift();
    io.emit("globalMessage", chatMsg);
  });

  // ── RESIGN / DRAW / ABORT ──
  socket.on("resign", ({ roomId }) => {
    socket.to(roomId).emit("opponentResigned");
    clearRoom(roomId);
  });
  socket.on("offerDraw", ({ roomId }) => {
    socket.to(roomId).emit("drawOffered");
  });
  socket.on("acceptDraw", ({ roomId }) => {
    socket.to(roomId).emit("drawAccepted");
    clearRoom(roomId);
  });
  socket.on("declineDraw", ({ roomId }) => {
    socket.to(roomId).emit("drawDeclined");
  });
  socket.on("abortGame", ({ roomId }) => {
    socket.to(roomId).emit("gameAborted");
    clearRoom(roomId);
  });

  // ── DISCONNECT ──
  socket.on("disconnect", () => {
    for (const code of Object.keys(customRooms)) {
      if (customRooms[code].hostSocketId === socket.id) {
        delete customRooms[code];
      }
    }
    for (const room of Object.values(rooms)) {
      if (room.spectators) room.spectators.delete(socket.id);
    }

    // Clean up user registration
    const userId = socket.data.userId;
    if (userId && userSockets[userId] === socket.id) {
      delete userSockets[userId];
      delete userStatus[userId];
      clearUserChallenges(userId, socket.id);
    }

    if (waitingPlayer && waitingPlayer.socketId === socket.id) {
      waitingPlayer = null;
    }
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

function clearRoom(roomId) {
  if (rooms[roomId]) {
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
  }
}

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});