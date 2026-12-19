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
app.use("/", authRoutes);
app.use("/", gameRoutes);
app.use("/", pageRoutes);
app.use("/", settingsRoutes);
app.use("/", friendRoutes);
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
const customRooms = {}; // 8-digit code -> { hostSocketId, hostPlayer, timeControl, createdAt }
// ── GLOBAL CHAT (memory-based, last 100 messages) ──
const globalChat = []; // { id, sender, message, timestamp, avatar }
const GLOBAL_CHAT_LIMIT = 100;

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

// ── Build a game room (shared by matchmaking & custom rooms) ──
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
    chat: [],//for live game chat system

    // ✅ Live Games metadata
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

    // ── LIVE GAMES: get active rooms list ──
  socket.on("getLiveGames", () => {
    const liveGames = [];

    for (const [roomId, room] of Object.entries(rooms)) {
      // Only active games (2 players)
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

      // Randomize who gets white
      const hostIsWhite = Math.random() < 0.5;
      const hostColor = hostIsWhite ? "w" : "b";
      const joinerColor = hostIsWhite ? "b" : "w";

      const whitePlayer = hostIsWhite ? waitingPlayer.player : player;
      const blackPlayer = hostIsWhite ? player : waitingPlayer.player;

      socket.join(roomId);
      io.sockets.sockets.get(waitingPlayer.socketId)?.join(roomId);

      buildGameRoom({
        roomId,
        tc,
        whitePlayer,
        blackPlayer,
      });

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
        opponent: {
          id: waitingPlayer.player.id,
          username: waitingPlayer.player.username,
        },
        timeControl: tc,
      });

      waitingPlayer = null;
    } else {
      waitingPlayer = { socketId: socket.id, player, timeControl };
      socket.emit("waitingForOpponent");
    }
  });

  // ── NEW: CUSTOM ROOM — create ──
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

  // ── NEW: CUSTOM ROOM — cancel (host gives up while waiting) ──
  socket.on("cancelCustomRoom", ({ code }) => {
    if (
      code &&
      customRooms[code] &&
      customRooms[code].hostSocketId === socket.id
    ) {
      delete customRooms[code];
    }
  });

  // ── NEW: CUSTOM ROOM — join ──
  socket.on("joinCustomRoom", ({ player, code }) => {
    const normalizedCode = String(code || "").trim();

    const pending = customRooms[normalizedCode];
    if (!pending) {
      socket.emit("customRoomError", {
        message: "Room not found. Check the code and try again.",
      });
      return;
    }

    if (pending.hostSocketId === socket.id) {
      socket.emit("customRoomError", {
        message: "You cannot join your own room.",
      });
      return;
    }

    const hostSocket = io.sockets.sockets.get(pending.hostSocketId);
    if (!hostSocket) {
      delete customRooms[normalizedCode];
      socket.emit("customRoomError", { message: "Host has disconnected." });
      return;
    }

    // Consume the pending entry so no one else can join
    delete customRooms[normalizedCode];

    const roomId = `room-${pending.hostSocketId}-${socket.id}`;
    const tc = pending.timeControl;

    // Randomize who gets white
    const hostIsWhite = Math.random() < 0.5;
    const hostColor = hostIsWhite ? "w" : "b";
    const joinerColor = hostIsWhite ? "b" : "w";

    const whitePlayer = hostIsWhite ? pending.hostPlayer : player;
    const blackPlayer = hostIsWhite ? player : pending.hostPlayer;

    socket.join(roomId);
    hostSocket.join(roomId);

    buildGameRoom({
      roomId,
      tc,
      whitePlayer,
      blackPlayer,
    });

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
      opponent: {
        id: pending.hostPlayer.id,
        username: pending.hostPlayer.username,
      },
      timeControl: tc,
    });
  });

  // ── EXISTING: JOIN ONLINE ROOM ──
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
        chat: room.chat, // Send the chat history to the rejoining player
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
  console.log("📨 BACKEND CHAT:", { roomId, message, sender });
    const room = rooms[roomId];
 if (!room) { console.log("❌ Room not found:", roomId); return; }
    const text = String(message || "").trim().slice(0, 300); // max 300 chars
    if (!text) return;

    const chatMsg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      sender: sender || "Player",
      message: text,
      timestamp: Date.now(),
    };

    room.chat.push(chatMsg);

    io.to(roomId).emit("chatMessage", chatMsg);
      console.log("✅ Emitted to room:", roomId);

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

    // Limit: purane messages hatao (max 100)
    if (globalChat.length > GLOBAL_CHAT_LIMIT) {
      globalChat.shift();
    }

    // Sabhi connected users ko bhejo
    io.emit("globalMessage", chatMsg);
  });

  // ── RESIGN ──
  socket.on("resign", ({ roomId }) => {
    socket.to(roomId).emit("opponentResigned");
    clearRoom(roomId);
  });

  // ── DRAW ──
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

  // ── ABORT ──
  socket.on("abortGame", ({ roomId }) => {
    socket.to(roomId).emit("gameAborted");
    clearRoom(roomId);
  });

  // ── DISCONNECT ──
  socket.on("disconnect", () => {
    // If this socket was a host of a pending custom room, remove it
    for (const code of Object.keys(customRooms)) {
      if (customRooms[code].hostSocketId === socket.id) {
        delete customRooms[code];
      }
    }
    // ✅ Remove from spectators if watching
    for (const room of Object.values(rooms)) {
      if (room.spectators) {
        room.spectators.delete(socket.id);
      }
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
    if (rooms[roomId].firstMoveTimer) {
      clearTimeout(rooms[roomId].firstMoveTimer);
    }
    // ✅ Notify spectators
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
