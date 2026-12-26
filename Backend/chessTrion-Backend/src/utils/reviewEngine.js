const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");

function getCategory(loss, isBestMove, beforeMoverScore, ply) {
  if (isBestMove) return "best";
  if (ply < 12 && loss <= 25) return "book";
  if (beforeMoverScore >= 300 && loss >= 150) return "miss";
  if (loss <= 5) return "great";
  if (loss <= 15) return "excellent";
  if (loss <= 35) return "good";
  if (loss <= 80) return "inaccuracy";
  if (loss <= 180) return "mistake";
  return "blunder";
}

function getEnginePath() {
  const candidates = [
    path.join(__dirname, "..", "..", "engines", "stockfish.exe"),
    path.join(__dirname, "..", "..", "engines", "stockfish"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error("Stockfish binary not found. Place stockfish.exe in engines/");
}

function analyzePositions(fens, depth = 18) {
  return new Promise((resolve, reject) => {
    let engine;
    try {
      // ✅ Windows workaround: spawn via cmd.exe to avoid Node v24 UNKNOWN error
      const enginePath = getEnginePath();
      if (process.platform === "win32") {
        engine = spawn("cmd.exe", ["/c", enginePath], {
          windowsHide: true,
          stdio: ["pipe", "pipe", "pipe"],
        });
      } else {
        engine = spawn(enginePath, [], {
          windowsHide: true,
          stdio: ["pipe", "pipe", "pipe"],
        });
      }
    } catch (err) {
      return reject(err);
    }

    const evaluations = [];
    let currentIndex = 0;
    let currentDepth = -1;
    let currentScore = null;
    let currentBest = "";
    let buffer = "";
    let ready = false;

    const send = (cmd) => engine.stdin.write(cmd + "\n");

    const analyzeNext = () => {
      if (currentIndex >= fens.length) {
        try { engine.kill(); } catch {}
        return resolve({ evaluations });
      }
      currentDepth = -1;
      currentScore = null;
      currentBest = "";
      send("ucinewgame");
      send(`position fen ${fens[currentIndex]}`);
      send(`go depth ${depth}`);
    };

    engine.stdout.on("data", (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed === "readyok" && !ready) {
          ready = true;
          analyzeNext();
          continue;
        }
        if (trimmed.startsWith("info ")) {
          const d = Number(trimmed.match(/\bdepth\s+(\d+)/)?.[1] || 0);
          const cp = trimmed.match(/\bscore\s+cp\s+(-?\d+)/);
          const mate = trimmed.match(/\bscore\s+mate\s+(-?\d+)/);
          if (d >= currentDepth && (cp || mate)) {
            currentDepth = d;
            currentScore = cp ? Number(cp[1]) : (Number(mate[1]) > 0 ? 10000 : -10000);
            const pv = trimmed.match(/\bpv\s+(\S+)/);
            if (pv) currentBest = pv[1];
          }
        } else if (trimmed.startsWith("bestmove ")) {
          const best = trimmed.split(/\s+/)[1];
          evaluations.push({
            scoreCp: currentScore ?? 0,
            bestMove: best === "(none)" ? "" : best,
          });
          currentIndex += 1;
          analyzeNext();
        }
      }
    });

    engine.stderr.on("data", (chunk) => {
      console.error("Stockfish stderr:", chunk.toString());
    });

    engine.on("error", (err) => reject(err));
    engine.on("exit", (code) => {
      if (currentIndex < fens.length) {
        reject(new Error(`Stockfish exited early (code ${code})`));
      }
    });

    send("uci");
    send("setoption name Threads value 2");
    send("setoption name Hash value 256");
    send("isready");
  });
}

module.exports = { analyzePositions, getCategory };