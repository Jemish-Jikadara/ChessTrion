import { useMemo } from "react";

const PIECE_IMAGES = {
  classic: {}, gothic: {}, imperial: {}, loop: {}, mecha: {},
  mochi: {}, opal: {}, pharaoh: {}, shogun: {}, spire: {}, backend: {},
};

const PIECE_SET_IDS = Object.keys(PIECE_IMAGES);
const PIECE_SET_FILES = import.meta.glob('../../../../Final_Pieces/*/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
});
const BACKEND_PIECE_FILES = import.meta.glob(
  '../../../../Backend/chessTrion-Backend/public/images/pieces/*.png',
  { eager: true, query: '?url', import: 'default' }
);
const BACKEND_PIECE_TYPES = {
  bishop: 'B', king: 'K', knight: 'N', pawn: 'P', queen: 'Q', rook: 'R',
};

Object.entries(PIECE_SET_FILES).forEach(([path, imageUrl]) => {
  const match = path.match(/Final_Pieces\/([^/]+)\/([bw][KQRBNP])\.png$/);
  if (!match) return;

  const [, setName, pieceCode] = match;
  const pieceSet = PIECE_IMAGES[setName.toLowerCase()];
  if (pieceSet) pieceSet[pieceCode] = imageUrl;
});

Object.entries(BACKEND_PIECE_FILES).forEach(([path, imageUrl]) => {
  const match = path.match(/pieces\/(black|white)-(bishop|king|knight|pawn|queen|rook)\.png$/);
  if (!match) return;

  const [, color, type] = match;
  PIECE_IMAGES.backend[`${color === 'white' ? 'w' : 'b'}${BACKEND_PIECE_TYPES[type]}`] = imageUrl;
});

PIECE_SET_IDS.forEach((setId) => {
  if (Object.keys(PIECE_IMAGES[setId]).length !== 12) {
    throw new Error(`Piece set "${setId}" must contain all 12 piece images.`);
  }
});

function normalizePieceStyle(pieceTheme) {
  return PIECE_SET_IDS.includes(pieceTheme) ? pieceTheme : 'classic';
}

function getPieceImageUrl(pieceTheme, pieceCode) {
  return PIECE_IMAGES[normalizePieceStyle(pieceTheme)][pieceCode];
}

export function PieceSetPreview({ pieceTheme }) {
  return (
    <span className="piece-style-preview">
      <img src={getPieceImageUrl(pieceTheme, 'wK')} alt="" />
      <img src={getPieceImageUrl(pieceTheme, 'bN')} alt="" />
    </span>
  );
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

const THEMES = {
  classic: { light: '#f0d9b5', dark: '#b58863' },
  midnight: { light: '#6b7fa3', dark: '#2c3e6b' },
  forest: { light: '#ffffdd', dark: '#6faa3f' },
  ocean: { light: '#d6eaf8', dark: '#2e86c1' },
  ruby: { light: '#f5cba7', dark: '#b91c1c' },
  walnut: { light: '#e8d5b0', dark: '#6b4226' },
  lavender: { light: '#eee7ff', dark: '#8064a2' },
  coral: { light: '#ffe1d6', dark: '#e76f51' },
  slate: { light: '#dce3ea', dark: '#526477' },
  mint: { light: '#e0f2e9', dark: '#4d8c71' },
  sunset: { light: '#ffe3b3', dark: '#d46b45' },
  sand: { light: '#f6edcf', dark: '#ae9562' },
  cyberpunk: { light: '#e8d7ff', dark: '#6d28a8' },
  ice: { light: '#e5f7ff', dark: '#62a6c4' },
  grape: { light: '#eadcf5', dark: '#76518f' },
  rose: { light: '#ffe4ec', dark: '#ba657f' },
};

function squareName(row, col) {
  return `${FILES[col]}${8 - row}`;
}

export default function ChessBoard({
  board,
  orientation = "w",
  selectedSquare = null,
  legalMoves = [],
  lastMove = null,
  premove = null,
  premoves = null,
  displayBoard = null,
  checkedSquare = null,
  theme = 'classic',
  pieceTheme = 'classic',
  disabled = false,
  onSquareClick,
  onDragStart,
  onDrop,
  onRightClick,
}) {
  const colors = THEMES[theme] || THEMES.classic;

  // Normalize premoves to an array
  const premoveArray = useMemo(() => {
    if (Array.isArray(premoves)) return premoves;
    if (premove) return [premove];
    return [];
  }, [premoves, premove]);

  const premoveFromSet = useMemo(() => {
    const set = new Set();
    premoveArray.forEach((p) => {
      if (p?.from) set.add(p.from);
    });
    return set;
  }, [premoveArray]);

  const premoveToSet = useMemo(() => {
    const set = new Set();
    premoveArray.forEach((p) => {
      if (p?.to) set.add(p.to);
    });
    return set;
  }, [premoveArray]);

  const squares = useMemo(() => {
    let finalBoard = displayBoard || board;

    // If no displayBoard was passed and we have premoves, apply them
    if (!displayBoard && premoveArray.length > 0) {
      try {
        finalBoard = board.map((row) =>
          row.map((piece) => (piece ? { ...piece } : null)),
        );
        for (const p of premoveArray) {
          if (!p?.from || !p?.to) continue;
          const fromRow = 8 - parseInt(p.from[1], 10);
          const fromCol = FILES.indexOf(p.from[0]);
          const toRow = 8 - parseInt(p.to[1], 10);
          const toCol = FILES.indexOf(p.to[0]);
          const pieceToMove = finalBoard[fromRow]?.[fromCol];
          if (pieceToMove) {
            finalBoard[toRow][toCol] = pieceToMove;
            finalBoard[fromRow][fromCol] = null;
          } else {
            break;
          }
        }
      } catch {
        finalBoard = board;
      }
    }

    const rows =
      orientation === "b" ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
    const cols =
      orientation === "b" ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
    const out = [];
    rows.forEach((row) => {
      cols.forEach((col) => {
        out.push({
          row,
          col,
          name: squareName(row, col),
          piece: finalBoard?.[row]?.[col] || null,
        });
      });
    });
    return out;
  }, [board, orientation, premoveArray, displayBoard]);

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(8, 1fr)",
        gridTemplateRows: "repeat(8, 1fr)",
        width: "100%",
        aspectRatio: "1 / 1",
        borderRadius: "8px",
        overflow: "hidden",
        boxShadow: "0 10px 30px rgba(0,0,0,0.45)",
      }}
    >
      {squares.map(({ row, col, name, piece }) => {
        const isLight = (row + col) % 2 === 0;
        const isSelected = selectedSquare === name;
        const legalMove = legalMoves.find((m) => m.to === name);
        const isLastMove =
          lastMove && (lastMove.from === name || lastMove.to === name);
        const isChecked = checkedSquare === name;

        const isPremoveTo = premoveToSet.has(name);
        const isPremoveFrom = premoveFromSet.has(name);

        let bg = isLight ? colors.light : colors.dark;
        if (isChecked) bg = "#dc2626";
        else if (isLastMove) bg = isLight ? "#fef08a" : "#ca8a04";
        if (isPremoveTo) bg = "rgba(255, 66, 45, 0.55)";
        else if (isPremoveFrom) bg = "rgb(255, 45, 45)";

        return (
          <div
            key={name}
            onClick={() => onSquareClick && onSquareClick(name)}
            onContextMenu={(e) => {
              if (onRightClick) {
                e.preventDefault();
                onRightClick(name);
              }
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => onDrop && onDrop(e, name)}
            style={{
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: bg,
              boxShadow: isSelected
                ? "inset 0 0 0 4px rgba(250,204,21,0.9)"
                : isChecked
                  ? "inset 0 0 0 4px rgba(254,202,202,0.9)"
                  : "none",
              cursor: disabled ? "default" : "pointer",
            }}
          >
            {legalMove && (
              <div
                style={{
                  position: "absolute",
                  pointerEvents: "none",
                  zIndex: 20,
                  borderRadius: "50%",
                  ...(legalMove.captured
                    ? {
                        width: "78%",
                        height: "78%",
                        border: "5px solid rgba(250,204,21,0.85)",
                      }
                    : {
                        width: "16px",
                        height: "16px",
                        backgroundColor: "rgba(250,204,21,0.9)",
                      }),
                }}
              />
            )}
            {piece && (
              <img
                src={getPieceImageUrl(pieceTheme, piece.color + piece.type.toUpperCase())}
                alt={piece.type}
                draggable={!disabled}
                onDragStart={(e) => onDragStart && onDragStart(e, name, piece)}
                style={{
                  position: "relative",
                  zIndex: 30,
                  width: "82%",
                  height: "82%",
                  objectFit: "contain",
                  userSelect: "none",
                  touchAction: "none",
                  cursor: disabled ? "default" : "grab",
                }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
