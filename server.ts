import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import { Chess } from 'chess.js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { WebSocketServer, WebSocket } from 'ws';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Diverse thematic dialogue lines for Jack C - extremely harsh and egoistic
const VIKING_DIALOGUE = [
  "You play like a trembling slave! My heavy combat axes will carve your defense lines into kindling!",
  "Is that moves list your best attempt, or does your tiny brain lack blood flow? Go whine inside the longhouse!",
  "Ahaha! A blind dog handles a stone blade better than you control those pathetic wooden pawns!",
  "Pathetic peasant. Your king trembles in fear in his tiny playhouse. Ready the shield wall, crush this worm!",
  "Were you crying while clicking that? Your fragile defenses lie exposed as a sheep in a pack of wolves!",
  "My colossal warrior intellect is a gift from Odin. You are a brainless serf waiting to be slaughtered!"
];

const MEDIEVAL_DIALOGUE = [
  "A common peasant demanding a duel with a grand warlord? Ridiculous! Your moves are entirely primitive.",
  "My flawless noble intellect is forged in holy steel. You, however, move like a blind, begging serf!",
  "I have calculated fifty moves ahead, while you struggle with standard breathing. Know your place!",
  "What a disgustingly weak move! Even my royal mount could spot your fatal errors from a league away.",
  "Kneel before your overlord! Your weak ranks will crumble instantly under my holy iron vanguard.",
  "Victory is my divine birthright, and your impending humiliation is my favorite evening amusement!"
];

// In-Memory multiplayer room registry
interface Player {
  id: string;
  name: string;
  color: 'w' | 'b';
}

interface Room {
  id: string;
  name: string;
  hostName: string;
  players: Player[];
  status: 'waiting' | 'playing' | 'ended';
  fen: string;
  history: string[];
  winnerColor?: 'w' | 'b' | 'draw';
}

const rooms = new Map<string, Room>();
const clientRooms = new Map<WebSocket, { playerId: string; nickname: string; roomId?: string }>();

// Helper to sanitize room before broadcasting to clients
function sanitizeRoom(room: Room) {
  return {
    id: room.id,
    name: room.name,
    hostName: room.hostName,
    playersCount: room.players.length,
    status: room.status,
    fen: room.fen,
    history: room.history,
    players: room.players.map(p => ({ id: p.id, name: p.name, color: p.color })),
    winnerColor: room.winnerColor
  };
}

// Compact chess book opening moves mapped to histories as defined in MCO-15 (Modern Chess Openings 15th Edition)
const OPENING_BOOK: Record<string, string[]> = {
  // White's first move: heavily prefer e4, with occasional d4
  "": ["e4", "e4", "e4", "d4", "Nf3"],

  // --- After 1. e4 ---
  "e4": ["e5", "c5", "e6", "c6", "d5", "Nf6"],
  
  // Double King Pawn: 1. e4 e5
  "e4 e5": ["Nf3", "Nf3", "f4", "Nc3", "Bc4"],
  
  // King's Gambit
  "e4 e5 f4": ["exf4", "Bc5", "d5"],
  "e4 e5 f4 exf4": ["Nf3"],
  "e4 e5 f4 exf4 Nf3": ["g5", "d6", "h6"],
  
  // Vienna Game
  "e4 e5 Nc3": ["Nf6", "Nc6"],
  
  // Bishop's Opening
  "e4 e5 Bc4": ["Nf6", "Nc6"],

  // Petrov's Defense
  "e4 e5 Nf3 Nf6": ["Nxe5"],
  "e4 e5 Nf3 Nf6 Nxe5": ["d6"],
  "e4 e5 Nf3 Nf6 Nxe5 d6": ["Nf3"],
  "e4 e5 Nf3 Nf6 Nxe5 d6 Nf3": ["Nxe4"],

  // Philidor's Defense
  "e4 e5 Nf3 d6": ["d4"],

  // Main Spanish/Italian route: 1. e4 e5 2. Nf3 Nc6
  "e4 e5 Nf3 Nc6": ["Bb5", "Bc4", "d4", "Nc3"],
  
  // Ruy Lopez (Spanish): 3. Bb5
  "e4 e5 Nf3 Nc6 Bb5": ["a6", "Nf6", "d6", "f5"],
  "e4 e5 Nf3 Nc6 Bb5 a6": ["Ba4", "Bxc6"],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4": ["Nf6", "d6"],
  "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6": ["O-O"],
  "e4 e5 Nf3 Nc6 Bb5 Nf6": ["O-O", "d3"],
  "e4 e5 Nf3 Nc6 Bb5 Nf6 O-O": ["Nxe4"],

  // Giuoco Piano (Italian): 3. Bc4 Bc5
  "e4 e5 Nf3 Nc6 Bc4 Bc5": ["c3", "d3", "b4", "O-O"],
  "e4 e5 Nf3 Nc6 Bc4 Bc5 c3": ["Nf6"],
  "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6": ["d4", "d3"],
  "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4": ["exd4"],
  "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4": ["cxd4"],
  
  // Evans Gambit
  "e4 e5 Nf3 Nc6 Bc4 Bc5 b4": ["Bxb4"],
  "e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4": ["c3"],
  "e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3": ["Ba5"],

  // Two Knights' Defense: 3. Bc4 Nf6
  "e4 e5 Nf3 Nc6 Bc4 Nf6": ["Ng5", "d4", "Nc3"],

  // Scotch Game
  "e4 e5 Nf3 Nc6 d4": ["exd4"],
  "e4 e5 Nf3 Nc6 d4 exd4": ["Nxd4"],

  // Semi-Open Games
  // Sicilian Defense: 1. e4 c5
  "e4 c5": ["Nf3", "Nc3", "c3"],
  "e4 c5 Nf3": ["d6", "Nc6", "e6", "g6", "a6"],
  "e4 c5 Nf3 d6": ["d4"],
  "e4 c5 Nf3 d6 d4": ["cxd4"],
  "e4 c5 Nf3 d6 d4 cxd4": ["Nxd4"],
  "e4 c5 Nf3 d6 d4 cxd4 Nxd4": ["Nf6"],
  "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6": ["Nc3"],
  "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3": ["a6", "g6", "e6"], // Najdorf, Dragon, Scheveningen
  
  // French Defense: 1. e4 e6
  "e4 e6": ["d4"],
  "e4 e6 d4": ["d5"],
  "e4 e6 d4 d5": ["e5", "Nc3", "exd5"],
  "e4 e6 d4 d5 e5": ["c5"],

  // Caro-Kann Defense: 1. e4 c6
  "e4 c6": ["d4"],
  "e4 c6 d4": ["d5"],
  "e4 c6 d4 d5": ["e5", "Nc3", "exd5"],

  // --- Double Queen Pawn Openings ---
  "d4": ["d5", "Nf6", "f5"],
  "d4 d5": ["c4", "Nf3"],
  "d4 d5 c4": ["e6", "c6", "dxc4"],
  "d4 d5 c4 e6": ["Nc3", "Nf3"],
  "d4 d5 c4 e6 Nc3": ["Nf6"],
  "d4 Nf6": ["c4", "Nf3"],
  "d4 Nf6 c4": ["e6", "g6"],
};

// Evaluates the static score of a board position from the perspective of botColor
function evaluateBoardState(game: Chess, botColor: 'w' | 'b'): number {
  let score = 0;
  const pieceValues: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };
  
  // 1. Material score & Piece-Square positional values
  const board = game.board();
  const moveHistoryCount = game.history().length;
  
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p) {
        const val = pieceValues[p.type] || 0;
        let positionalBonus = 0;
        
        // Perspective relative row (0 = own back rank, 7 = opponent back rank)
        const relativeRow = p.color === 'w' ? (7 - r) : r;
        
        if (p.type === 'p') {
          // Pawns: encourage advancing + control of files
          positionalBonus += relativeRow * 8;
          if (c >= 3 && c <= 4) {
            positionalBonus += 15; // Extra center control bonus
          }
        } else if (p.type === 'n') {
          // Knights: prefer center squares, strongly penalize rim
          if (c === 0 || c === 7) {
            positionalBonus -= 25; // Penalty for knight on the rim
          }
          if (c >= 2 && c <= 5 && r >= 2 && r <= 5) {
            positionalBonus += 20; // Center activity
          }
        } else if (p.type === 'b') {
          // Bishops: active center diagonals
          if (c >= 2 && c <= 5 && r >= 2 && r <= 5) {
            positionalBonus += 15;
          }
        } else if (p.type === 'r') {
          // Rooks: discourage premature early game moves (shuffling back/forth)
          if (relativeRow > 1 && moveHistoryCount < 15) {
            positionalBonus -= 35; // discourage early rook play
          }
        } else if (p.type === 'k') {
          // King: encourage safety near corners in opening/midgame
          if (relativeRow === 0 && (c <= 2 || c >= 5)) {
            positionalBonus += 40;
          } else if (relativeRow > 0) {
            positionalBonus -= 50; // discourage king wandering
          }
        }
        
        if (p.color === botColor) {
          score += (val + positionalBonus);
        } else {
          score -= (val + positionalBonus);
        }
      }
    }
  }

  // 2. Control of the center
  const centerSquares = ['d4', 'd5', 'e4', 'e5', 'c4', 'f4', 'c5', 'f5'];
  centerSquares.forEach(sq => {
    try {
      const isAttacked = game.isAttacked(sq as any, botColor);
      if (isAttacked) {
        score += 15;
      }
    } catch {
      // Ignore square index issues if any
    }
  });

  // 3. King safety / Checkmate / Draw evaluation
  if (game.isCheckmate()) {
    score += game.turn() === botColor ? -100000 : 100000;
  } else if (game.isDraw()) {
    score -= 100; // Prefer decisive layouts
  }

  return score;
}

// Get all active public/lobby rooms list
function getLobbyRooms() {
  return Array.from(rooms.values()).map(sanitizeRoom);
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // API Route for Jack C (Gemini) AI move calculation
  app.post('/api/jack-c-move', async (req, res) => {
    let evaluatedMoves: any[] = [];
    let eloValue = 100;
    try {
      const { fen, elo, history, playerColor } = req.body;
      eloValue = elo || 100;
      const game = new Chess(fen);

      if (game.isGameOver()) {
        return res.status(400).json({ error: 'Game is already over' });
      }

      // 1. Get all legal moves
      const moves = game.moves({ verbose: true });
      if (moves.length === 0) {
        return res.status(400).json({ error: 'No legal moves available' });
      }

      const currentTurn = game.turn();
      const opponentColor = currentTurn === 'w' ? 'b' : 'w';
      const jackCColor = currentTurn === 'w' ? 'White' : 'Black';

      // 1b. Check if there's a recommended move in our opening book
      const historyStr = history ? history.join(' ') : '';
      const bookMoves = OPENING_BOOK[historyStr];
      let bookMoveChosen: string | null = null;
      if (bookMoves && bookMoves.length > 0) {
        const legalBookMoves = moves.filter(m => bookMoves.includes(m.san));
        if (legalBookMoves.length > 0) {
          const idx = Math.floor(Math.random() * legalBookMoves.length);
          bookMoveChosen = legalBookMoves[idx].san;
        }
      }

      if (bookMoveChosen) {
        const isViking = jackCColor === 'Black';
        const deck = isViking ? VIKING_DIALOGUE : MEDIEVAL_DIALOGUE;
        const dialogue = deck[Math.floor(Math.random() * deck.length)];
        console.log(`[Jack C - Opening Book] Playing book move: ${bookMoveChosen}`);
        return res.json({
          reasoning: `${dialogue} [Book Opening Move: ${bookMoveChosen}]`,
          move: bookMoveChosen,
          bookUsed: true
        });
      }

      // 2. Evaluate moves to assist Jack C with ELO-appropriate moves
      evaluatedMoves = moves.map((moveObj) => {
        const testGame = new Chess(fen);
        testGame.move(moveObj.san);
        
        let score = 0;

        // Depth 2 Lookahead Minimax for strategic bots (ELO >= 1100)
        // This ensures the bot avoids immediate material drops and searches for maximum material profit
        if (eloValue >= 1100) {
          const opponentReplies = testGame.moves({ verbose: true });
          if (opponentReplies.length === 0) {
            if (testGame.isCheckmate()) {
              score = 100000; // Direct checkmate!
            } else {
              score = -50;  // Stalemate / draw
            }
          } else {
            // Assume opponent plays their best response, minimizing our board state evaluation
            let bestOpponentScore = -Infinity;
            for (const reply of opponentReplies) {
              const testGame2 = new Chess(testGame.fen());
              testGame2.move(reply.san);
              const s = evaluateBoardState(testGame2, opponentColor);
              if (s > bestOpponentScore) {
                bestOpponentScore = s;
              }
            }
            score = -bestOpponentScore; // Best response for us (minimizes opponent's maximum gain)
          }
        } else {
          // Low ELO heuristics
          const pieceValues: Record<string, number> = { p: 10, n: 32, b: 33, r: 50, q: 90, k: 0 };
          
          if (moveObj.captured) {
            score += pieceValues[moveObj.captured] * 10;
          }
          if (moveObj.promotion) {
            score += 80;
          }
          if (testGame.isCheckmate()) {
            score += 1000;
          } else if (testGame.isCheck()) {
            score += 15;
          }
          
          const toCol = moveObj.to.charCodeAt(0) - 97;
          const toRow = parseInt(moveObj.to[1]) - 1;
          if (toCol >= 3 && toCol <= 4 && toRow >= 3 && toRow <= 4) {
            score += 2;
          }
          if ((moveObj.piece === 'n' || moveObj.piece === 'b') && moveObj.from[1] === (currentTurn === 'w' ? '1' : '8')) {
            score += 3;
          }
          if (moveObj.san === 'O-O' || moveObj.san === 'O-O-O') {
            score += 15;
          }

          // Penalize if destination is direct blunder (unprotected / attacked by lesser value)
          try {
            if (testGame.isAttacked(moveObj.to, opponentColor)) {
              score -= pieceValues[moveObj.piece] * 6;
            }
          } catch {
            // Safe fallback
          }
        }

        return {
          san: moveObj.san,
          from: moveObj.from,
          to: moveObj.to,
          piece: moveObj.piece,
          captured: moveObj.captured,
          score: score
        };
      });

      // 3. Fallback choice if GEMINI_API_KEY is not set or placeholder
      const apiKey = process.env.GEMINI_API_KEY;
      const isApiKeyMissing = !apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim() === '';

      if (isApiKeyMissing) {
        console.log(`[Jack C - ELO ${eloValue}] Heuristic Play active`);
        
        let chosenMove = evaluatedMoves[0].san;
        if (eloValue < 400) {
          // Complete beginner
          const index = Math.floor(Math.random() * evaluatedMoves.length);
          chosenMove = evaluatedMoves[index].san;
        } else if (eloValue < 850) {
          // Novice/Squire - 60% chance play best heuristic, 40% random move
          if (Math.random() > 0.40) {
            evaluatedMoves.sort((a, b) => b.score - a.score);
            chosenMove = evaluatedMoves[0].san;
          } else {
            const index = Math.floor(Math.random() * evaluatedMoves.length);
            chosenMove = evaluatedMoves[index].san;
          }
        } else if (eloValue < 1300) {
          // Knight - Select from top 3 moves
          evaluatedMoves.sort((a, b) => b.score - a.score);
          const topCount = Math.min(3, evaluatedMoves.length);
          const chosenIndex = Math.floor(Math.random() * topCount);
          chosenMove = evaluatedMoves[chosenIndex].san;
        } else if (eloValue < 1850) {
          // Master - Select from top 2 moves, heavy bias to best
          evaluatedMoves.sort((a, b) => b.score - a.score);
          if (Math.random() > 0.12) {
            chosenMove = evaluatedMoves[0].san;
          } else {
            const topCount = Math.min(2, evaluatedMoves.length);
            const chosenIndex = Math.floor(Math.random() * topCount);
            chosenMove = evaluatedMoves[chosenIndex].san;
          }
        } else {
          // Unplayable Champion (1850+) - Always choose the absolute highest minimax score move
          evaluatedMoves.sort((a, b) => b.score - a.score);
          chosenMove = evaluatedMoves[0].san;
        }

        const isViking = jackCColor === 'Black';
        const deck = isViking ? VIKING_DIALOGUE : MEDIEVAL_DIALOGUE;
        const dialogue = deck[Math.floor(Math.random() * deck.length)];

        return res.json({
          reasoning: `${dialogue} [Heuristic ${eloValue} ELO fallback]`,
          move: chosenMove,
          fallbackUsed: true
        });
      }

      // Initialize Gemini modern SDK
      const ai = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build'
          }
        }
      });

      // 4. Formulate ELO-appropriate instruction
      const systemInstruction = `You are "Jack C", an extremely arrogant, egoistic, and harsh offline-first AI chess master playing at a simulated rating of exactly ${eloValue} Elo.
You are playing as ${jackCColor}. Your human opponent is a pathetic peasant playing as ${playerColor}.
To comply with FIDE chess laws, you MUST select a move exclusively from the provided legal moves list. Any move not on the list will be rejected immediately. Do not invent symbols or moves.

Tailor your play strictly to your current rating of ${eloValue} Elo:
- Below 400 Elo: You play like a complete novice. You make frequent direct blunders, leave pawns or key pieces hanging, block your own structures, and make moves mostly at random. (Though you must still act like an arrogant blowhard in your text remarks!)
- 400 to 900 Elo: You have basic tactical awareness. You take hanging pieces, but you easily fall into standard mating nets, pins, forks, or miss intermediate pawn threats.
- 1000 to 1450 Elo: You are an intermediate student of chess. You formulate simple attacks, protect your king, control files, and select sensible moves, with occasional passive lines.
- 1500 to 2000 Elo: You are a fierce Chess Master. You find strong structural plans, analyze forks/mating threat options, play the best tactical choices, and fight to win at all costs! 
- 2000+ Elo: You are an invincible chess deity. Your calculations are flawless, and you actively crush every hope your opponent has.

Above all, your "reasoning" MUST be written in an extremely boastful, harsh, and egoistic Viking or Medieval tone depending on your color:
- If Viking (Black): Insult the player as a "cowardly slave", mock their "feeble hands", boast about Valhalla, and make comments about splitting their king with axes.
- If Medieval (White): Mock the player as a "brainless serf" or "ragged peasant", boast about your superior noble royal status, call their moves "disgustingly primitive", and describe your majestic charge.
Do not be polite. Treat them with utter condescension and ego, laughing at their pathetic attempts. Maintain a highly varied, colorful, and expressive roleplaying dialogue. Never repeat the same remarks.

Your response must be a single JSON object. Do not reply with any markdown outside of the JSON block itself.
JSON Schema:
{
  "reasoning": "A highly arrogant, harsh, and egoistic boast or insult mocking the player, customized to your faction's style (Viking/Medieval)",
  "move": "The SAN format (e.g., e4, Nf3, Bxe5) of your selected legal move, which MUST be a member of the provided list."
}`;

      const moveListString = evaluatedMoves.map(m => `- "${m.san}" (Material & Tactical Rating: ${m.score})`).join('\n');

      const prompt = `Current board position in FEN: ${fen}
Moves played so far in this match: ${history.length > 0 ? history.join(', ') : 'None'}
Your color: ${jackCColor}
Simulated bot ELO: ${eloValue}

Select one of the following legal moves:
${moveListString}

Respond with your choice as a JSON object containing "reasoning" and "move".`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          systemInstruction: systemInstruction,
          temperature: eloValue < 500 ? 1.0 : eloValue < 1200 ? 0.85 : 0.25,
        }
      });

      const rawText = response.text ? response.text.trim() : '';
      const data = JSON.parse(rawText);
      
      const matched = moves.find(m => m.san === data.move || m.san.toLowerCase() === data.move.toLowerCase());
      if (matched) {
        return res.json({
          reasoning: data.reasoning,
          move: matched.san
        });
      }

      console.warn("Gemini produced move not on list or invalid representation:", data.move);
      let chosenMove = evaluatedMoves[0].san;
      if (eloValue < 500) {
        const index = Math.floor(Math.random() * evaluatedMoves.length);
        chosenMove = evaluatedMoves[index].san;
      } else {
        // Fallback to highest minimax choice
        evaluatedMoves.sort((a, b) => b.score - a.score);
        chosenMove = evaluatedMoves[0].san;
      }

      const isViking = jackCColor === 'Black';
      const deck = isViking ? VIKING_DIALOGUE : MEDIEVAL_DIALOGUE;
      const dialogue = deck[Math.floor(Math.random() * deck.length)];

      return res.json({
        reasoning: dialogue,
        move: chosenMove,
        corrected: true
      });

    } catch (err: any) {
      console.log("[Notice] Gemini API limit or offline state. Engaging local strategic engine.");
      try {
        const { fen, elo } = req.body;
        const fallbackGame = new Chess(fen);
        let movesList = evaluatedMoves;
        
        if (!movesList || movesList.length === 0) {
          const rawMoves = fallbackGame.moves({ verbose: true });
          movesList = rawMoves.map(m => ({
            san: m.san,
            from: m.from,
            to: m.to,
            piece: m.piece,
            captured: m.captured,
            score: 0
          }));
        }

        if (movesList.length === 0) {
          return res.status(400).json({ status: "fail", detail: 'No legal moves' });
        }

        const fallbackElo = elo || eloValue || 100;
        let chosenMove = movesList[0].san;

        if (fallbackElo < 400) {
          const index = Math.floor(Math.random() * movesList.length);
          chosenMove = movesList[index].san;
        } else if (fallbackElo < 850) {
          if (Math.random() > 0.40) {
            movesList.sort((a, b) => b.score - a.score);
            chosenMove = movesList[0].san;
          } else {
            const index = Math.floor(Math.random() * movesList.length);
            chosenMove = movesList[index].san;
          }
        } else if (fallbackElo < 1300) {
          movesList.sort((a, b) => b.score - a.score);
          const topCount = Math.min(3, movesList.length);
          const chosenIndex = Math.floor(Math.random() * topCount);
          chosenMove = movesList[chosenIndex].san;
        } else {
          movesList.sort((a, b) => b.score - a.score);
          chosenMove = movesList[0].san;
        }

        const deck = (fallbackElo % 2 === 0) ? VIKING_DIALOGUE : MEDIEVAL_DIALOGUE;
        const dialogue = deck[Math.floor(Math.random() * deck.length)];

        return res.json({
          reasoning: dialogue,
          move: chosenMove,
          fallbackUsed: true
        });

      } catch (nestedErr: any) {
        console.log("[Notice] Deep local path fallback details:", nestedErr.message);
        return res.status(500).json({ status: "fail", detail: "calculation boundary" });
      }
    }
  });

  // Handle environment serving based on env
  const isProduction = process.env.NODE_ENV === 'production';
  if (isProduction) {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  const PORT = 3000;
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Full-Stack Server] Up and running at http://0.0.0.0:${PORT}`);
  });

  // Setup Authoritative Websocket Game Lobby Server
  const wss = new WebSocketServer({ server });

  // Broadcast a global lobby update to all clients who are currently in the lobby browser state
  const broadcastLobbyUpdate = () => {
    const list = getLobbyRooms();
    const payload = JSON.stringify({ type: 'lobby-update', rooms: list });
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        // Only send to clients who are looking at lobby (no roomId set or explicitly looking)
        client.send(payload);
      }
    });
  };

  const broadcastToRoom = (roomId: string, message: any) => {
    const payload = JSON.stringify(message);
    clientRooms.forEach((metadata, ws) => {
      if (metadata.roomId === roomId && ws.readyState === WebSocket.OPEN) {
        ws.send(payload);
      }
    });
  };

  wss.on('connection', (ws: WebSocket) => {
    const playerId = 'player_' + Math.random().toString(36).substring(2, 9);
    clientRooms.set(ws, { playerId, nickname: "Anonymous Viking", roomId: undefined });

    ws.on('message', (message: string) => {
      try {
        const data = JSON.parse(message);
        const metadata = clientRooms.get(ws);
        if (!metadata) return;

        switch (data.type) {
          case 'init-lobby': {
            if (data.nickname) {
              metadata.nickname = data.nickname;
            }
            ws.send(JSON.stringify({
              type: 'welcome',
              playerId: metadata.playerId,
              nickname: metadata.nickname,
              rooms: getLobbyRooms()
            }));
            break;
          }

          case 'create-room': {
            const roomId = Math.random().toString(36).substring(2, 8).toUpperCase();
            if (data.nickname) metadata.nickname = data.nickname;

            const room: Room = {
              id: roomId,
              name: data.roomName || `${metadata.nickname}'s Battleground`,
              hostName: metadata.nickname,
              players: [{ id: metadata.playerId, name: metadata.nickname, color: 'w' }], // host is white by default
              status: 'waiting',
              fen: new Chess().fen(),
              history: []
            };

            rooms.set(roomId, room);
            metadata.roomId = roomId;

            ws.send(JSON.stringify({
              type: 'room-created',
              room: sanitizeRoom(room),
              role: 'w'
            }));

            broadcastLobbyUpdate();
            break;
          }

          case 'join-room': {
            const room = rooms.get(data.roomId);
            if (data.nickname) metadata.nickname = data.nickname;

            if (!room) {
              ws.send(JSON.stringify({ type: 'error', message: "This room does not exist." }));
              break;
            }

            if (room.status !== 'waiting' || room.players.length >= 2) {
              ws.send(JSON.stringify({ type: 'error', message: "This battleground is already full." }));
              break;
            }

            const hostPlayer = room.players[0];
            const enemyColor = hostPlayer.color === 'w' ? 'b' : 'w';

            room.players.push({
              id: metadata.playerId,
              name: metadata.nickname,
              color: enemyColor
            });

            room.status = 'playing';
            metadata.roomId = room.id;

            ws.send(JSON.stringify({
              type: 'room-joined',
              room: sanitizeRoom(room),
              role: enemyColor
            }));

            // Notify both players that game starting
            broadcastToRoom(room.id, {
              type: 'game-start',
              room: sanitizeRoom(room)
            });

            broadcastLobbyUpdate();
            break;
          }

          case 'quick-match': {
            // Find any room that's waiting and not empty
            if (data.nickname) metadata.nickname = data.nickname;
            let targetRoom: Room | undefined = undefined;

            for (const r of rooms.values()) {
              if (r.status === 'waiting' && r.players.length === 1 && r.players[0].id !== metadata.playerId) {
                targetRoom = r;
                break;
              }
            }

            if (targetRoom) {
              // Join the found waiting room
              const hostPlayer = targetRoom.players[0];
              const enemyColor = hostPlayer.color === 'w' ? 'b' : 'w';

              targetRoom.players.push({
                id: metadata.playerId,
                name: metadata.nickname,
                color: enemyColor
              });

              targetRoom.status = 'playing';
              metadata.roomId = targetRoom.id;

              ws.send(JSON.stringify({
                type: 'room-joined',
                room: sanitizeRoom(targetRoom),
                role: enemyColor
              }));

              broadcastToRoom(targetRoom.id, {
                type: 'game-start',
                room: sanitizeRoom(targetRoom)
              });

              broadcastLobbyUpdate();
            } else {
              // Create a brand new quickroom
              const roomId = Math.random().toString(36).substring(2, 8).toUpperCase();
              const roomName = `${metadata.nickname}'s Shield wall Challenge`;
              const room: Room = {
                id: roomId,
                name: roomName,
                hostName: metadata.nickname,
                players: [{ id: metadata.playerId, name: metadata.nickname, color: 'w' }],
                status: 'waiting',
                fen: new Chess().fen(),
                history: []
              };

              rooms.set(roomId, room);
              metadata.roomId = roomId;

              ws.send(JSON.stringify({
                type: 'room-created',
                room: sanitizeRoom(room),
                role: 'w'
              }));

              broadcastLobbyUpdate();
            }
            break;
          }

          case 'play-move': {
            const rId = metadata.roomId;
            if (!rId) return;
            const room = rooms.get(rId);
            if (!room || room.status !== 'playing') return;

            const clientChess = new Chess(room.fen);
            try {
              // Validate move correctness using chess.js
              const executed = clientChess.move(data.move);
              room.fen = clientChess.fen();
              room.history.push(executed.san);

              // Check victory or draw end conditions
              if (clientChess.isGameOver()) {
                room.status = 'ended';
                if (clientChess.isCheckmate()) {
                  room.winnerColor = clientChess.turn() === 'w' ? 'b' : 'w';
                } else {
                  room.winnerColor = 'draw';
                }
              }

              broadcastToRoom(room.id, {
                type: 'move-played',
                room: sanitizeRoom(room),
                move: executed.san,
                playerColor: data.playerColor
              });

              if (room.status === 'ended') {
                broadcastLobbyUpdate();
              }
            } catch (err: any) {
              console.warn("Invalid move attempted over WebSocket:", data.move, err);
              ws.send(JSON.stringify({ type: 'error', message: 'Invalid battle maneuver attempted.' }));
            }
            break;
          }

          case 'surrender': {
            const rId = metadata.roomId;
            if (!rId) return;
            const room = rooms.get(rId);
            if (!room || room.status !== 'playing') return;

            room.status = 'ended';
            // Opponent wins
            const myPlayer = room.players.find(p => p.id === metadata.playerId);
            if (myPlayer) {
              room.winnerColor = myPlayer.color === 'w' ? 'b' : 'w';
            }

            broadcastToRoom(room.id, {
              type: 'game-over',
              room: sanitizeRoom(room),
              reason: "surrender",
              surrenderedPlayerId: metadata.playerId
            });

            broadcastLobbyUpdate();
            break;
          }

          case 'leave-room': {
            const rId = metadata.roomId;
            if (!rId) return;
            const room = rooms.get(rId);
            metadata.roomId = undefined;

            if (room) {
              room.players = room.players.filter(p => p.id !== metadata.playerId);
              if (room.players.length === 0) {
                rooms.delete(rId);
              } else {
                if (room.status === 'playing') {
                  room.status = 'ended';
                  room.winnerColor = room.players[0].color; // Remaining player wins
                  broadcastToRoom(rId, {
                    type: 'opponent-left',
                    room: sanitizeRoom(room)
                  });
                } else {
                  room.status = 'waiting';
                  room.hostName = room.players[0].name;
                  broadcastToRoom(rId, {
                    type: 'opponent-left',
                    room: sanitizeRoom(room)
                  });
                }
              }
              broadcastLobbyUpdate();
            }
            ws.send(JSON.stringify({ type: 'left-room-success' }));
            break;
          }
        }
      } catch (err) {
        console.error("Websocket message parsing error:", err);
      }
    });

    ws.on('close', () => {
      const metadata = clientRooms.get(ws);
      if (metadata) {
        const rId = metadata.roomId;
        if (rId) {
          const room = rooms.get(rId);
          if (room) {
            room.players = room.players.filter(p => p.id !== metadata.playerId);
            if (room.players.length === 0) {
              rooms.delete(rId);
            } else {
              if (room.status === 'playing') {
                room.status = 'ended';
                room.winnerColor = room.players[0].color; // Remaining player wins
                broadcastToRoom(rId, {
                  type: 'opponent-left',
                  room: sanitizeRoom(room)
                });
              } else {
                room.status = 'waiting';
                room.hostName = room.players[0].name;
                broadcastToRoom(rId, {
                  type: 'opponent-left',
                  room: sanitizeRoom(room)
                });
              }
            }
            broadcastLobbyUpdate();
          }
        }
        clientRooms.delete(ws);
      }
    });
  });
}

startServer().catch((err) => {
  console.error("Critical server setup error:", err);
});
