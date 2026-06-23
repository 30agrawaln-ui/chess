/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Chess } from 'chess.js';
import { sysAudio } from './audio';
import {
  Sword,
  Flame,
  Shield,
  Crown,
  Volume2,
  VolumeX,
  Trophy,
  RefreshCw,
  AlertCircle,
  Sparkles,
  ChevronRight,
  Info,
  Music,
  User,
  Cpu,
  HelpCircle,
  HelpCircle as QuestionIcon,
  Users,
  Search,
  ArrowRight,
  DoorOpen,
  MessageSquare,
  Zap,
  Cast,
  Link
} from 'lucide-react';

// Interfaces for animation overlays
interface AnimationState {
  piece: string; // e.g. 'p', 'b', 'r', 'n', 'q', 'k'
  color: 'w' | 'b';
  from: string; // e.g. "e2"
  to: string; // e.g. "e4"
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  type: 'charge' | 'arrow' | 'jump' | 'spear' | 'appear' | 'walk' | 'notes' | 'shield';
  progress: number; // 0 to 1
}

interface FlyingArrowOrSpear {
  type: 'arrow' | 'spear';
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  angle: number;
  currentX: number;
  currentY: number;
  fade: number;
}

interface Shockwave {
  id: number;
  x: number;
  y: number;
  scale: number;
  opacity: number;
}

interface FloatingNote {
  id: number;
  x: number;
  y: number;
  text: string;
  opacity: number;
  offsetY: number;
}

interface SlashEffect {
  x: number;
  y: number;
  opacity: number;
  angle: number;
}

export default function App() {
  // Game states
  const [game, setGame] = useState<Chess>(() => new Chess());
  const [boardFen, setBoardFen] = useState<string>(game.fen());
  const [history, setHistory] = useState<string[]>([]);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [legalMoves, setLegalMoves] = useState<string[]>([]);
  const [playerColor, setPlayerColor] = useState<'w' | 'b'>('w'); // w = Medieval White, b = Viking Black
  const [isGameStarted, setIsGameStarted] = useState<boolean>(false);
  const [botElo, setBotElo] = useState<number>(() => {
    const saved = localStorage.getItem('viking_chess_bot_elo');
    return saved ? parseInt(saved) : 100;
  });
  const [gameCount, setGameCount] = useState<number>(() => {
    const saved = localStorage.getItem('viking_game_count');
    return saved ? parseInt(saved) : 0;
  });

  // Sound and UI panels
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [isBotThinking, setIsBotThinking] = useState<boolean>(false);
  const [botThoughts, setBotThoughts] = useState<string>("Face me on the field, traveler. Let's see your steel!");
  const [botMoveLog, setBotMoveLog] = useState<{ move: string; reasoning: string }[]>([]);
  const [activeTab, setActiveTab] = useState<'thoughts' | 'rules' | 'pieces'>('thoughts');
  const [botSecondsLeft, setBotSecondsLeft] = useState<number | null>(null);

  // Mode Selection and Match History review states
  const [gameMode, setGameMode] = useState<'bot' | 'multiplayer'>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('room')) return 'multiplayer';
    } catch (e) {
      console.error(e);
    }
    return 'bot';
  });
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);

  // Online Multiplayer WebSocket states
  const [nickname, setNickname] = useState<string>(() => localStorage.getItem('viking_nickname') || "Norse Raider");
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const [lobbyRooms, setLobbyRooms] = useState<any[]>([]);
  const [activeRoom, setActiveRoom] = useState<any | null>(null);
  const [myRole, setMyRole] = useState<'w' | 'b' | null>(null);
  const [roomNameInput, setRoomNameInput] = useState<string>("");
  const [lobbySearch, setLobbySearch] = useState<string>("");
  const [isSearchingQuickMatch, setIsSearchingQuickMatch] = useState<boolean>(false);
  const [multiplayerMessages, setMultiplayerMessages] = useState<{ sender: string; text: string }[]>([]);
  const [chatMessage, setChatMessage] = useState<string>("");

  // Interactive dialogs
  const [showPromotionModal, setShowPromotionModal] = useState<boolean>(false);
  const [promotionPendingMove, setPromotionPendingMove] = useState<{ from: string; to: string } | null>(null);
  const [gameOverResult, setGameOverResult] = useState<{ title: string; desc: string; type: 'victory' | 'defeat' | 'draw' } | null>(null);

  // Persistent blood splatters on captured squares
  const [bloodSplatters, setBloodSplatters] = useState<string[]>([]);

  // Sound customizable states
  const [audioVolume, setAudioVolume] = useState<number>(() => {
    return parseFloat(localStorage.getItem('chess_sys_volume') || '0.8');
  });
  const [soundStyle, setSoundStyle] = useState<'viking' | 'synth' | 'heavy_metal'>(() => {
    return (localStorage.getItem('chess_sys_sound_style') || 'viking') as any;
  });
  const [isSoundMapperOpen, setIsSoundMapperOpen] = useState<boolean>(false);

  const [customSoundConfig, setCustomSoundConfig] = useState<{
    move: string;
    capture: string;
    castling: string;
    win: string;
    lose: string;
    charge: string;
    arrow: string;
    spear: string;
    jump: string;
    shield: string;
    notes: string;
  }>(() => {
    try {
      const saved = localStorage.getItem('viking_custom_sound_config');
      if (saved) {
        return {
          move: 'place',
          capture: 'scream',
          castling: 'castling',
          win: 'win',
          lose: 'lose',
          charge: 'sword_slash',
          arrow: 'arrow_shot',
          spear: 'spear_throw',
          jump: 'hammer_slam',
          shield: 'shield_bearer',
          notes: 'skald_melody',
          ...JSON.parse(saved)
        };
      }
    } catch (e) { console.error(e); }
    return {
      move: 'place',
      capture: 'scream',
      castling: 'castling',
      win: 'win',
      lose: 'lose',
      charge: 'sword_slash',
      arrow: 'arrow_shot',
      spear: 'spear_throw',
      jump: 'hammer_slam',
      shield: 'shield_bearer',
      notes: 'skald_melody'
    };
  });

  const playConfiguredSound = (soundKey: string) => {
    try {
      sysAudio.unlock();
    } catch(e) {}

    switch (soundKey) {
      case 'place': sysAudio.playPlace(); break;
      case 'scream': sysAudio.playScream(); break;
      case 'sword_slash': sysAudio.playSwordSlash(); break;
      case 'arrow_shot': sysAudio.playArrowShot(); break;
      case 'hammer_slam': sysAudio.playHammerSlam(); break;
      case 'spear_throw': sysAudio.playSpearThrow(); break;
      case 'teleport': sysAudio.playTeleport(); break;
      case 'skald_melody': sysAudio.playSkaldMelody(); break;
      case 'walk_step': sysAudio.playWalkStep(); break;
      case 'select': sysAudio.playSelect(); break;
      case 'win': sysAudio.playWin(); break;
      case 'lose': sysAudio.playLose(); break;
      case 'castling': sysAudio.playCastlingSound(); break;
      case 'shield_bearer': sysAudio.playShieldBearer(); break;
      case 'drums': sysAudio.playDrums(); break;
      case 'lightning': sysAudio.playLightning(); break;
      case 'synth_chime': sysAudio.playSynthChime(); break;
    }
  };

  // Animated effects states
  const boardRef = useRef<HTMLDivElement>(null);
  const [animPiece, setAnimPiece] = useState<AnimationState | null>(null);
  const [flyingProjectiles, setFlyingProjectiles] = useState<FlyingArrowOrSpear[]>([]);
  const [shockwaves, setShockwaves] = useState<Shockwave[]>([]);
  const [floatingNotes, setFloatingNotes] = useState<FloatingNote[]>([]);
  const [slashEffects, setSlashEffects] = useState<SlashEffect[]>([]);

  // Sound toggling and custom properties sync
  sysAudio.toggleSound(soundOn);
  sysAudio.setVolume(audioVolume);
  sysAudio.setSoundStyle(soundStyle);

  // Auto clean up floating notes after 2 seconds
  useEffect(() => {
    if (floatingNotes.length > 0) {
      const interval = setInterval(() => {
        const now = Date.now();
        setFloatingNotes(prev => prev.filter(n => (now - n.id) < 2000));
      }, 250);
      return () => clearInterval(interval);
    }
  }, [floatingNotes]);

  // Flip board dynamically if playing black
  const isBoardFlipped = playerColor === 'b';

  // Synchronize game history and board FEN on state updates
  const gameRef = useRef(game);
  useEffect(() => {
    gameRef.current = game;
    setBoardFen(game.fen());
    setHistory(game.history());
  }, [game]);

  // Sync WebSocket Multiplayer state
  useEffect(() => {
    let ws: any = null;
    if (gameMode === 'multiplayer') {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}`;
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        console.log("[Lobby Connection] Opened WebSocket");
        ws.send(JSON.stringify({ type: 'init-lobby', nickname }));
        try {
          const params = new URLSearchParams(window.location.search);
          const autoRoomId = params.get('room');
          if (autoRoomId) {
            console.log(`[Auto Join Link] Joining room: ${autoRoomId}`);
            ws.send(JSON.stringify({
              type: 'join-room',
              roomId: autoRoomId
            }));
          }
        } catch (e) {
          console.error(e);
        }
      };

      ws.onmessage = (event: any) => {
        try {
          const data = JSON.parse(event.data);
          switch (data.type) {
            case 'welcome':
              setLobbyRooms(data.rooms);
              break;
            case 'lobby-update':
              setLobbyRooms(data.rooms);
              break;
            case 'room-created':
              setActiveRoom(data.room);
              setMyRole(data.role);
              setPlayerColor(data.role);
              setGame(new Chess(data.room.fen));
              setIsSearchingQuickMatch(false);
              setIsGameStarted(true);
              setHistoryIndex(null);
              break;
            case 'room-joined':
              setActiveRoom(data.room);
              setMyRole(data.role);
              setPlayerColor(data.role);
              setGame(new Chess(data.room.fen));
              setIsSearchingQuickMatch(false);
              setIsGameStarted(true);
              setHistoryIndex(null);
              break;
             case 'game-start':
              setActiveRoom(data.room);
              playConfiguredSound(customSoundConfig.win); // Triumphant trumpet chime!
              break;
            case 'move-played': {
              setActiveRoom(data.room);
              const nextChess = new Chess(data.room.fen);
              const activeRefGame = gameRef.current;
              setGame(nextChess);
              setHistoryIndex(null);
              // Trigger visual overlays
              const isMine = data.playerColor === myRole;
              executeAnimatedMove(activeRefGame, data.move, isMine);
              break;
            }
            case 'opponent-left': {
              setActiveRoom(data.room);
              setGameOverResult({
                title: "Victory by Outlaw!",
                desc: `Your opponent has left the shield wall. You claim immediate victory!`,
                type: 'victory'
              });
              playConfiguredSound(customSoundConfig.win);
              break;
            }
            case 'game-over':
              setActiveRoom(data.room);
              if (data.room.winnerColor === myRole) {
                setGameOverResult({
                  title: "Victory!",
                  desc: "Your tactical checkmate has broken the opponent! Complete glory!",
                  type: 'victory'
                });
                playConfiguredSound(customSoundConfig.win);
              } else if (data.room.winnerColor === 'draw') {
                setGameOverResult({
                  title: "Tactical Draw",
                  desc: "Both armies are exhausted and agreed to split the lands in peace.",
                  type: 'draw'
                });
                playConfiguredSound(customSoundConfig.move);
              } else {
                setGameOverResult({
                  title: "Defeat!",
                  desc: "Your defenses were breached. A noble sacrifice on the battlefield.",
                  type: 'defeat'
                });
                playConfiguredSound(customSoundConfig.lose);
              }
              break;
            case 'error':
              alert(data.message);
              setIsSearchingQuickMatch(false);
              break;
          }
        } catch (err) {
          console.error("Multiplayer message parsing error:", err);
        }
      };

      ws.onclose = () => {
        console.log("[Lobby Connection] Closed WebSocket");
        setSocket(null);
      };

      setSocket(ws);
    } else {
      if (socket) {
        socket.close();
      }
      setActiveRoom(null);
      setMyRole(null);
    }

    return () => {
      ws?.close();
    };
  }, [gameMode]);

  // Handle side/color switching on game restarts
  const triggerNewGame = (chosenColor: 'w' | 'b', nextOpponentElo?: number) => {
    const newGame = new Chess();
    setGame(newGame);
    setBoardFen(newGame.fen());
    setHistory([]);
    setBloodSplatters([]); // Cleanse battlefield!
    setSelectedSquare(null);
    setLegalMoves([]);
    setGameOverResult(null);
    setIsBotThinking(false);
    setBotSecondsLeft(null);

    // Track color choices based on ELO increment or swap loops
    setPlayerColor(chosenColor);
    setIsGameStarted(true);

    if (nextOpponentElo !== undefined) {
      setBotElo(nextOpponentElo);
      localStorage.setItem('viking_chess_bot_elo', nextOpponentElo.toString());
    }

    // Welcoming remarks
    setBotThoughts(
      chosenColor === 'w'
        ? `We meet as Vikings on the black ranks. Guard your borders against Jack C at ${nextOpponentElo !== undefined ? nextOpponentElo : botElo} Elo!`
        : `Ah, White Knights approach! Ready your defenses against Jack C at ${nextOpponentElo !== undefined ? nextOpponentElo : botElo} Elo!`
    );

    sysAudio.playPlace();

    // If bot plays white (player plays Black), bot must strike first!
    if (chosenColor === 'b') {
      setTimeout(() => {
        triggerBotMove(newGame, 'b', nextOpponentElo !== undefined ? nextOpponentElo : botElo);
      }, 700);
    }
  };

  // Switch sides dynamically every other game
  const resetAfterMatch = (outcome: 'victory' | 'defeat' | 'draw') => {
    let nextElo = botElo;
    if (outcome === 'victory') {
      nextElo = botElo + 100;
      playConfiguredSound(customSoundConfig.win);
    } else if (outcome === 'defeat') {
      nextElo = 100; // Reset back to starting Elo
      playConfiguredSound(customSoundConfig.lose);
    } else {
      playConfiguredSound(customSoundConfig.move);
    }

    // Toggle game count and switch color selection
    const nextGameCount = gameCount + 1;
    setGameCount(nextGameCount);
    localStorage.setItem('viking_game_count', nextGameCount.toString());

    // Switch sides to alternate roles as requested
    const originalPreRestartColor = playerColor;
    const nextColor = originalPreRestartColor === 'w' ? 'b' : 'w';

    triggerNewGame(nextColor, nextElo);
  };

  // Trigger Gemini AI Move on the backend (Server-side proxy)
  const triggerBotMove = async (currentChess: Chess, playerCol: 'w' | 'b', activeBotElo: number) => {
    if (currentChess.isGameOver()) return;
    setIsBotThinking(true);
    setBotThoughts("Jack C is observing the terrain, mapping his tactics...");

    // Determine target delay - randomized to feel organic and take less than full time
    let requiredSeconds = 0;
    if (activeBotElo <= 500) {
      // Makes moves quicker, up to 6s
      requiredSeconds = Math.floor(Math.random() * 5) + 2;
    } else if (activeBotElo >= 600 && activeBotElo <= 1300) {
      // Mid range ELO takes up to 10s
      requiredSeconds = Math.floor(Math.random() * 7) + 3;
    }

    setBotSecondsLeft(requiredSeconds > 0 ? requiredSeconds : null);

    // Setup a tick interval timer to decrement countdown visuals
    const delayTimer = new Promise<void>((resolve) => {
      if (requiredSeconds <= 0) {
        resolve();
        return;
      }
      let remaining = requiredSeconds;
      const intervalId = setInterval(() => {
        remaining -= 1;
        setBotSecondsLeft(remaining > 0 ? remaining : null);
        if (remaining <= 0) {
          clearInterval(intervalId);
          resolve();
        }
      }, 1000);
    });

    try {
      // Fetch the move immediately in parallel
      const apiPromise = fetch('/api/jack-c-move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fen: currentChess.fen(),
          elo: activeBotElo,
          history: currentChess.history(),
          playerColor: playerCol === 'w' ? 'Medieval' : 'Viking'
        })
      }).then(async (resp) => {
        if (!resp.ok) {
          throw new Error("Backend response error calling Gemini API");
        }
        return resp.json();
      });

      // Wait for both the API move prediction and the required chess clock duration to elapse
      const [apiResult] = await Promise.all([apiPromise, delayTimer]);

      setBotSecondsLeft(null);

      // Check if board state changed or reset in the meantime
      if (currentChess.fen() !== gameRef.current.fen()) {
        setIsBotThinking(false);
        return;
      }

      const movePlayed = apiResult.move;
      const reasoning = apiResult.reasoning;

      setBotThoughts(reasoning);
      // Append thoughts history
      setBotMoveLog(prev => [{ move: movePlayed, reasoning }, ...prev]);

      // Execute bot move with full custom animation
      executeAnimatedMove(currentChess, movePlayed, false);

    } catch (err: any) {
      console.error(err);
      // Ensure we respect the remaining timer even in error cases
      await delayTimer;
      setBotSecondsLeft(null);

      if (currentChess.fen() !== gameRef.current.fen()) {
        setIsBotThinking(false);
        return;
      }

      // Failover locally if connection breaks
      const moves = currentChess.moves();
      if (moves.length > 0) {
        const fallback = moves[Math.floor(Math.random() * moves.length)];
        setBotThoughts("Jack C executes an intuitive maneuvers fallback move.");
        executeAnimatedMove(currentChess, fallback, false);
      }
      setIsBotThinking(false);
    }
  };

  // Coordinate-based custom 2D transition engine
  const executeAnimatedMove = (boardInstance: Chess, moveSan: string, isPlayer: boolean) => {
    let safeMoveSan = moveSan;
    try {
      // Find starting and ending square details by test-making the move
      const testChess = new Chess(boardInstance.fen());
      let executed;
      try {
        executed = testChess.move(safeMoveSan);
      } catch (err) {
        console.warn(`Move ${safeMoveSan} was invalid for current FEN. Finding fallback.`, err);
        const legal = testChess.moves();
        if (legal.length > 0) {
          safeMoveSan = legal[0];
          executed = testChess.move(safeMoveSan);
        } else {
          return;
        }
      }

      if (!executed) return;

      const from = executed.from;
      const to = executed.to;
      const pieceSym = executed.piece;
      const moveColor = executed.color;

      // Identify coordinates on screen relative to board container
      const startEl = document.getElementById(`square-${from}`);
      const endEl = document.getElementById(`square-${to}`);
      const boardEl = boardRef.current;

      if (startEl && endEl && boardEl) {
        const startRect = startEl.getBoundingClientRect();
        const endRect = endEl.getBoundingClientRect();
        const boardRect = boardEl.getBoundingClientRect();

        const startX = startRect.left - boardRect.left + startRect.width / 2;
        const startY = startRect.top - boardRect.top + startRect.height / 2;
        const endX = endRect.left - boardRect.left + endRect.width / 2;
        const endY = endRect.top - boardRect.top + endRect.height / 2;

        // Custom Castling sound effects and dual portal notes!
        const isCastling = executed.san.includes('O-O') || executed.flags.includes('k') || executed.flags.includes('q');
        if (isCastling) {
          playConfiguredSound(customSoundConfig.castling);
          setShockwaves(prev => [
            ...prev,
            { id: Date.now(), x: startX, y: startY, scale: 0.1, opacity: 1 },
            { id: Date.now() + 1, x: endX, y: endY, scale: 0.1, opacity: 1 }
          ]);
          setFloatingNotes(prev => [
            ...prev,
            { id: Date.now() + 10, x: (startX + endX) / 2, y: startY, text: "🏰 CASTLED!", opacity: 1, offsetY: 0 }
          ]);
        }

        // Custom piece theme animations mapping
        let animationType: AnimationState['type'] = 'walk';

        if (moveColor === 'w') {
          // MEDIEVAL Force
          switch (pieceSym) {
            case 'p':
              animationType = 'charge'; // Charge with sword up
              break;
            case 'b':
              animationType = 'arrow'; // Archery shoot & teleport
              break;
            case 'r':
              animationType = 'jump'; // Hammer plunge jump
              break;
            case 'n':
              animationType = 'spear'; // Spear thrust & teleport
              break;
            case 'q':
              animationType = 'appear'; // Teleport / Appear
              break;
            case 'k':
              animationType = 'walk'; // walk
              break;
          }
        } else {
          // VIKING Force
          switch (pieceSym) {
            case 'p':
            case 'r':
              animationType = 'charge'; // Weapon-first charge
              break;
            case 'b':
              animationType = 'shield'; // Shield slam charge
              break;
            case 'n':
              animationType = 'notes'; // Musical skald ride
              break;
            case 'q':
              animationType = 'appear'; // Appear
              break;
            case 'k':
              animationType = 'walk'; // walk
              break;
          }
        }

        // Setup anim state
        setAnimPiece({
          piece: pieceSym,
          color: moveColor,
          from,
          to,
          startX,
          startY,
          endX,
          endY,
          type: animationType,
          progress: 0
        });

        // Fire sound and particle indicators on intermediate timers
        triggerCinematicOverlays(animationType, startX, startY, endX, endY, moveColor);

        // Interpolate slide frames
        let startTime: number | null = null;
        const duration = animationType === 'walk' ? 680 : animationType === 'jump' ? 750 : 500;

        const animateStep = (timestamp: number) => {
          if (!startTime) startTime = timestamp;
          const elapsed = timestamp - startTime;
          const progressComp = Math.min(elapsed / duration, 1);

          setAnimPiece(prev => {
            if (!prev) return null;
            return { ...prev, progress: progressComp };
          });

          if (progressComp < 1) {
            requestAnimationFrame(animateStep);
          } else {
            // Apply actual board state change immediately upon animation completion
            completePhysicsMove(boardInstance, safeMoveSan, isPlayer);
          }
        };

        requestAnimationFrame(animateStep);
      } else {
        // Fallback move execution if DOM elements are not measured yet
        completePhysicsMove(boardInstance, safeMoveSan, isPlayer);
      }

    } catch (e) {
      console.error(e);
      completePhysicsMove(boardInstance, safeMoveSan, isPlayer);
    }
  };

  // Complete physics change onto game engine
  const completePhysicsMove = (boardInstance: Chess, moveSan: string, isPlayer: boolean) => {
    try {
      const nextGame = new Chess(boardInstance.fen());
      const executed = nextGame.move(moveSan);
      setGame(nextGame);
      setAnimPiece(null);

      // Dynamic sounds - trigger configured sound if capturing!
      if (executed && executed.captured) {
        playConfiguredSound(customSoundConfig.capture);
        setBloodSplatters(prev => {
          // Add blood to the square; let's allow duplicates or single splatters
          if (!prev.includes(executed.to)) {
            return [...prev, executed.to];
          }
          return prev;
        });
      } else {
        playConfiguredSound(customSoundConfig.move);
      }

      // Clear particle effects slowly
      setTimeout(() => {
        setShockwaves([]);
        setSlashEffects([]);
        setFlyingProjectiles([]);
      }, 400);

      // Evaluate Checkmates, Stalemate or Ongoing Turns
      checkMoveResolution(nextGame, isPlayer);
    } catch (e) {
      console.error(`Error in completePhysicsMove execution:`, e);
      setAnimPiece(null);
      setIsBotThinking(false);
    }
  };

  // Launch thematic medieval/viking weapon particles and Web Audio triggers
  const triggerCinematicOverlays = (
    type: AnimationState['type'],
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    color: 'w' | 'b'
  ) => {
    const dx = endX - startX;
    const dy = endY - startY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const angleRad = Math.atan2(dy, dx);
    const angleDeg = (angleRad * 180) / Math.PI;

    if (type === 'charge') {
      // White Knight / Black Viking Charge
      playConfiguredSound(customSoundConfig.charge);
      // Generate sword slash animation trails
      setSlashEffects(prev => [
        ...prev,
        { x: endX, y: endY, opacity: 1, angle: angleDeg }
      ]);
    } else if (type === 'arrow') {
      // Bishop Archer Shot
      playConfiguredSound(customSoundConfig.arrow);
      setFlyingProjectiles(prev => [
        ...prev,
        {
          type: 'arrow',
          startX,
          startY,
          endX,
          endY,
          angle: angleDeg,
          currentX: startX,
          currentY: startY,
          fade: 1
        }
      ]);

      // Teleport Bishop Sound after flying delays
      setTimeout(() => {
        playConfiguredSound('teleport');
      }, 350);

    } else if (type === 'spear') {
      // White-Knight Spear Throw
      playConfiguredSound(customSoundConfig.spear);
      setFlyingProjectiles(prev => [
        ...prev,
        {
          type: 'spear',
          startX,
          startY,
          endX,
          endY,
          angle: angleDeg,
          currentX: startX,
          currentY: startY,
          fade: 1
        }
      ]);

      setTimeout(() => {
        playConfiguredSound('teleport');
      }, 300);

    } else if (type === 'jump') {
      // White Cleric Jumping Warhammer Slam!
      setTimeout(() => {
        playConfiguredSound(customSoundConfig.jump);
        // Create expanding shockwave on ground impact grid
        setShockwaves(prev => [
          ...prev,
          { id: Date.now(), x: endX, y: endY, scale: 0.1, opacity: 1 }
        ]);
      }, 450);

    } else if (type === 'shield') {
      // Black Viking Shield Maiden dash
      playConfiguredSound(customSoundConfig.shield); // Configurable shield bearer impact!
      setSlashEffects(prev => [
        ...prev,
        { x: endX, y: endY, opacity: 1, angle: angleDeg }
      ]);
    } else if (type === 'notes') {
      // Viking Knight Skald plays music and rides the waves!
      playConfiguredSound(customSoundConfig.notes);
      // Throw music note particles
      const noteSymbols = ['♫', '♪', '♬', '♩', '🎶'];
      const notesList = Array.from({ length: 6 }).map((_, i) => ({
        id: Date.now() + i,
        x: startX + (dx * (i + 1)) / 7,
        y: startY + (dy * (i + 1)) / 7 - Math.sin((i / 5) * Math.PI) * 40,
        text: noteSymbols[i % noteSymbols.length],
        opacity: 1,
        offsetY: 0
      }));
      setFloatingNotes(notesList);

    } else if (type === 'appear') {
      // Queens Sparkle Teleport
      sysAudio.playTeleport();
    } else if (type === 'walk') {
      // Kings slow solid walking stomp
      sysAudio.playWalkStep();
      setTimeout(() => {
        sysAudio.playWalkStep();
      }, 300);
    }
  };

  // Evaluate final state flags on the newly updated chess board
  const checkMoveResolution = (currentChess: Chess, isPlayerTurn: boolean) => {
    if (currentChess.isCheck()) {
      sysAudio.playSelect();
    }

    if (currentChess.isGameOver()) {
      setIsBotThinking(false);

      if (currentChess.isCheckmate()) {
        const winningColor = currentChess.turn() === 'w' ? 'Black' : 'White';
        // Check if player won
        const playerIsWinner =
          (winningColor === 'White' && playerColor === 'w') ||
          (winningColor === 'Black' && playerColor === 'b');

        if (playerIsWinner) {
          setGameOverResult({
            title: "VALHALA VICTORY!",
            desc: `Brilliant! You defeated Jack C. Your bot rating upgrades from ELO ${botElo} to ELO ${botElo + 100}!`,
            type: 'victory'
          });
        } else {
          setGameOverResult({
            title: "DEFEAT ON THE FIELD",
            desc: `Alas, Jack C checkmated your king! Your ELO restarts back at ELO 100.`,
            type: 'defeat'
          });
        }
      } else if (currentChess.isDraw() || currentChess.isStalemate() || currentChess.isThreefoldRepetition()) {
        setGameOverResult({
          title: "TACTICAL DRAW",
          desc: "The battlefield fell cold. Draw agreed by FIDE Rules (Stalemate or Draw condition met).",
          type: 'draw'
        });
      }
    } else {
      // Keep going: trigger Bot turn if player just moved
      if (isPlayerTurn) {
        setIsBotThinking(true);
        const delay = animPiece ? 400 : 700;
        setTimeout(() => {
          triggerBotMove(currentChess, playerColor, botElo);
        }, delay);
      } else {
        setIsBotThinking(false);
      }
    }
  };

  // Cell clicking handles piece selection and targeted movement rules
  const handleCellClick = (coord: string) => {
    if (historyIndex !== null) return; // Prevent action while replaying history!
    if (isBotThinking || gameOverResult) return;

    // Check turning color match
    const currentTurnColor = game.turn();
    const isPlayerTurn = currentTurnColor === playerColor;
    if (!isPlayerTurn) return;

    const cellObj = game.get(coord as any);

    // Select or toggle selected square
    if (selectedSquare === coord) {
      sysAudio.playSelect();
      setSelectedSquare(null);
      setLegalMoves([]);
    } else if (cellObj && cellObj.color === playerColor) {
      sysAudio.playSelect();
      setSelectedSquare(coord);
      const moves = game.moves({ square: coord as any, verbose: true }) as any[];
      setLegalMoves(moves.map(m => m.to));
    } else if (selectedSquare) {
      // Check if target square clicked is in legal positions
      if (legalMoves.includes(coord)) {
        // Trigger en-passant/promotions checks
        const movingPiece = game.get(selectedSquare as any);
        const isPawn = movingPiece?.type === 'p';
        const reachPromoteRank = isPawn && (coord[1] === '8' || coord[1] === '1');

        if (reachPromoteRank) {
          // Pawn promotion choice needed! Show choice modal
          setPromotionPendingMove({ from: selectedSquare, to: coord });
          setShowPromotionModal(true);
          sysAudio.playSelect();
        } else {
          // Normal physical move execution
          const testChess = new Chess(game.fen());
          const testMove = testChess.move({ from: selectedSquare, to: coord } as any);
          setSelectedSquare(null);
          setLegalMoves([]);
          if (testMove) {
            if (gameMode === 'multiplayer') {
              if (socket && activeRoom) {
                socket.send(JSON.stringify({
                  type: 'play-move',
                  roomId: activeRoom.id,
                  move: testMove.san,
                  playerColor: myRole
                }));
              }
            } else {
              executeAnimatedMove(game, testMove.san, true);
            }
          }
        }
      } else {
        // Invalid target square click: clear selection
        setSelectedSquare(null);
        setLegalMoves([]);
      }
    }
  };

  // Handle selected promotion options
  const completePromotionChoice = (pieceType: 'q' | 'r' | 'b' | 'n') => {
    if (!promotionPendingMove) return;
    const testChess = new Chess(game.fen());
    const matched = testChess.move({
      from: promotionPendingMove.from,
      to: promotionPendingMove.to,
      promotion: pieceType
    } as any);

    setShowPromotionModal(false);
    setPromotionPendingMove(null);
    setSelectedSquare(null);
    setLegalMoves([]);

    if (matched) {
      if (gameMode === 'multiplayer') {
        if (socket && activeRoom) {
          socket.send(JSON.stringify({
            type: 'play-move',
            roomId: activeRoom.id,
            move: matched.san,
            playerColor: myRole
          }));
        }
      } else {
        executeAnimatedMove(game, matched.san, true);
      }
    }
  };

  // Support checking previous moves (History Review index)
  const getBoardToShow = () => {
    if (historyIndex === null) {
      return game;
    }
    const tempChess = new Chess();
    const hist = game.history();
    for (let idx = 0; idx <= historyIndex; idx++) {
      if (hist[idx]) {
        tempChess.move(hist[idx]);
      }
    }
    return tempChess;
  };

  // Helper mapping columns standard letters into grid indexes
  const columnsList = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const filesRenderOrder = isBoardFlipped ? [...columnsList].reverse() : columnsList;
  const ranksRenderOrder = isBoardFlipped ? Array.from({ length: 8 }, (_, i) => i + 1) : Array.from({ length: 8 }, (_, i) => 8 - i);

  // Quick reset ELO state back to 100
  const forceResetElo = () => {
    setBotElo(100);
    localStorage.setItem('viking_chess_bot_elo', '100');
    setBotThoughts("A complete reset! Back to the wooden shield defenses of 100 Elo. Do your best!");
    sysAudio.playPlace();
  };

  return (
    <div className="min-h-screen bg-[#0c0c0e] text-slate-100 flex flex-col font-sans selection:bg-indigo-600 selection:text-white pb-12 overflow-x-hidden">
      {/* Dynamic Animated Sparkles or Arrows overlay container */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-20">
        {flyingProjectiles.map((p, idx) => (
          <div
            key={idx}
            className="absolute transition-all duration-100"
            style={{
              left: `${p.currentX}px`,
              top: `${p.currentY}px`,
              transform: `translate(-50%, -50%) rotate(${p.angle}deg)`,
              opacity: p.fade
            }}
          >
            {p.type === 'arrow' ? (
              // Archer's Arrow SVG
              <svg width="40" height="12" viewBox="0 0 40 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                <line x1="2" y1="6" x2="35" y2="6" stroke="#4db8ff" strokeWidth="2.5" />
                <path d="M32 2L38 6L32 10" stroke="#4db8ff" strokeWidth="2.5" strokeLinecap="round" />
                <path d="M4 3L8 6L4 9" stroke="#0066cc" strokeWidth="1.5" />
              </svg>
            ) : (
              // Knight's Spear SVG
              <svg width="45" height="15" viewBox="0 0 45 15" fill="none" xmlns="http://www.w3.org/2000/svg">
                <line x1="2" y1="7.5" x2="38" y2="7.5" stroke="#ffcc00" strokeWidth="3" />
                <polygon points="38,2 44,7.5 38,13" fill="#ddb300" stroke="#ffffff" strokeWidth="1" />
              </svg>
            )}
          </div>
        ))}

        {shockwaves.map((s) => (
          <div
            key={s.id}
            className="absolute -translate-x-1/2 -translate-y-1/2 border-4 border-amber-500 rounded-full animate-ping pointer-events-none"
            style={{
              left: `${s.x}px`,
              top: `${s.y}px`,
              width: '80px',
              height: '80px',
              animationDuration: '0.6s'
            }}
          />
        ))}

        {floatingNotes.map((n) => (
          <div
            key={n.id}
            className="absolute -translate-x-1/2 -translate-y-1/2 font-bold text-amber-400 text-xl pointer-events-none duration-1000 ease-out transition-all animate-bounce"
            style={{
              left: `${n.x}px`,
              top: `${n.y - 20}px`,
              opacity: n.opacity
            }}
          >
            {n.text}
          </div>
        ))}

        {slashEffects.map((sl, idx) => (
          <div
            key={idx}
            className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none animate-pulse"
            style={{
              left: `${sl.x}px`,
              top: `${sl.y}px`,
              transform: `translate(-50%, -50%) rotate(${sl.angle}deg)`
            }}
          >
            {/* Elegant metal slash crescent */}
            <svg width="60" height="20" viewBox="0 0 60 20" fill="none">
              <path d="M5 10C25 -5 35 -5 55 10M50 10C35 5 25 5 10 10" fill="#ffffcc" opacity="0.8" />
            </svg>
          </div>
        ))}
      </div>

      {/* Header bar */}
      <header className="h-16 border-b border-slate-800 flex items-center justify-between px-10 bg-black/40 backdrop-blur-md z-10 sticky top-0" id="header-bar">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center font-bold text-xl ring-2 ring-indigo-400 text-white shadow-lg shadow-indigo-500/20">
            <Sword className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm md:text-md lg:text-lg font-black tracking-widest uppercase text-slate-100">
              Jack C <span className="text-indigo-400">v1.0</span>
            </h1>
            <p className="text-[10px] text-slate-500 uppercase tracking-tighter">Powered by Gemini AI Engine</p>
          </div>
        </div>

        <div className="flex flex-col items-center">
          <div className="text-[10px] text-slate-500 uppercase font-bold tracking-widest hidden sm:block">Current Difficulty</div>
          <div className="text-lg sm:text-2xl font-black text-amber-500">ELO {botElo}</div>
        </div>

        <div className="flex gap-8 text-xs font-mono uppercase items-center">
          <div className="flex gap-4 text-xs font-mono uppercase hidden md:flex">
            <div className="flex flex-col items-end">
              <span className="text-slate-500">Duels</span>
              <span className="text-emerald-400 font-bold">{gameCount}</span>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-slate-500">Opponent</span>
              <span className="text-indigo-400 font-bold">Jack C</span>
            </div>
          </div>
          
          <button
            onClick={() => setSoundOn(!soundOn)}
            className="p-2.5 bg-slate-900 border border-slate-800 hover:border-slate-700 transition rounded-lg text-slate-300 cursor-pointer"
            title={soundOn ? "Mute Sound FX" : "Unmute Sound FX"}
          >
            {soundOn ? <Volume2 className="w-4 h-4 text-indigo-400" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
          </button>
        </div>
      </header>

      {/* Game Lobby Pre-start page */}
      {!isGameStarted ? (
        <main className="flex-1 max-w-4xl mx-auto w-full px-4 py-8 flex flex-col justify-center items-center relative" id="character-lobby">
          <div className="absolute inset-0 opacity-10 pointer-events-none" style={{ backgroundImage: "radial-gradient(#4f46e5 1px, transparent 1px)", backgroundSize: "24px 24px" }} />
          
          <div className="text-center max-w-2xl mb-6 relative z-10">
            <span className="text-xs uppercase tracking-[0.2em] text-indigo-400 font-bold">Tactical Battleground</span>
            <h2 className="text-3xl md:text-4xl font-extrabold tracking-tight text-white mt-1">Medieval Knights or Viking Raiders?</h2>
            <p className="text-slate-400 mt-2 text-xs md:text-sm">
              An interactive skirmish where the physics, visual piece sprites, and 2D move animations change based on your side. Play solo against the adapting bot Jack C or challenge physical opponents online!
            </p>
          </div>

          {/* Game Mode Tab Switcher */}
          <div className="flex gap-1 p-1 bg-[#14151a] border border-slate-800 rounded-xl max-w-xs sm:max-w-md w-full mb-8 relative z-10 shadow-xl">
            <button
              onClick={() => {
                sysAudio.playSelect();
                setGameMode('bot');
              }}
              className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-2 font-bold text-xs uppercase transition duration-150 cursor-pointer ${
                gameMode === 'bot'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              Solo (Vs Jack C)
            </button>
            <button
              onClick={() => {
                sysAudio.playSelect();
                setGameMode('multiplayer');
              }}
              className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-2 font-bold text-xs uppercase transition duration-150 cursor-pointer ${
                gameMode === 'multiplayer'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/20'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Live Multiplayer
            </button>
          </div>

          {gameMode === 'bot' ? (
            <div className="flex flex-col gap-6 w-full max-w-3xl relative z-10 animate-fade-in">
              {/* Custom interactive Elo level editor */}
              <div className="bg-slate-900/60 border border-slate-800 p-5 rounded-2xl text-left relative overflow-hidden shadow-2xl" id="elo-difficulty-selector">
                <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500/5 rounded-full blur-xl pointer-events-none" />
                
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase font-bold text-indigo-400 tracking-wider">Opponent Strength</span>
                    <h3 className="text-lg font-black text-slate-100 uppercase tracking-wide flex items-center gap-2">
                      Adjust Bot LEVEL: <span className="text-amber-500 font-mono text-xl">ELO {botElo}</span>
                    </h3>
                    <p className="text-slate-400 text-xs">
                      {botElo <= 400 ? "⚔️ Thrall Mode: Jack C plays like a total peasant. Blunders pieces on purpose." :
                       botElo <= 1000 ? "🛡️ Soldier Mode: Basic tactical fights. Keeps standard guards up but misses nets." :
                       botElo <= 1650 ? "👑 Warmaster Mode: Intermediate tactical play. Controls center, hunts files." :
                       "🔥 Invincible Overlord Mode: Expert level. Performs deeper strategic calculations and crushes errors!"}
                    </p>
                  </div>
                  
                  {/* Preset Quick Buttons */}
                  <div className="flex flex-wrap gap-2 shrink-0 md:justify-end">
                    {[
                      { l: 'Thrall', e: 200, bg: 'hover:bg-amber-600/10 hover:text-amber-400 border-amber-500/20 text-slate-400' },
                      { l: 'Soldier', e: 800, bg: 'hover:bg-emerald-600/10 hover:text-emerald-400 border-emerald-500/20 text-slate-400' },
                      { l: 'Warmaster', e: 1400, bg: 'hover:bg-indigo-600/10 hover:text-indigo-400 border-indigo-500/20 text-slate-400' },
                      { l: 'Overlord', e: 2200, bg: 'hover:bg-rose-600/10 hover:text-rose-400 border-rose-500/20 text-rose-500' }
                    ].map(p => (
                      <button
                        key={p.l}
                        onClick={() => {
                          setBotElo(p.e);
                          localStorage.setItem('viking_chess_bot_elo', p.e.toString());
                          sysAudio.playSelect();
                        }}
                        className={`text-[10px] uppercase font-bold px-2.5 py-1.5 rounded-lg border transition duration-150 active:scale-95 cursor-pointer ${
                          botElo === p.e ? 'bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-500/20' : p.bg
                        }`}
                      >
                        {p.l} ({p.e})
                      </button>
                    ))}
                  </div>
                </div>

                {/* Range Slider Control */}
                <div className="mt-5 flex gap-4 items-center">
                  <span className="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-widest shrink-0 select-none">Min (100)</span>
                  <input
                    type="range"
                    min={100}
                    max={2400}
                    step={50}
                    value={botElo}
                    onChange={(e) => {
                      const val = parseInt(e.target.value);
                      setBotElo(val);
                      localStorage.setItem('viking_chess_bot_elo', val.toString());
                    }}
                    className="flex-1 accent-indigo-500 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer"
                  />
                  <span className="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-widest shrink-0 select-none">Max (2400)</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 w-full relative z-10 animate-fade-in">
              {/* White/Medieval Faction Selection Card */}
              <div
                id="select-medieval-faction"
                onClick={() => triggerNewGame('w')}
                className="group cursor-pointer relative bg-slate-900/40 border-2 border-slate-800 hover:border-indigo-500/60 p-6 rounded-2xl flex flex-col transition-all duration-300 hover:shadow-2xl hover:shadow-indigo-500/5 hover:-translate-y-1 block"
              >
                <div className="absolute top-4 right-4 bg-indigo-500/10 text-indigo-400 text-xs px-2.5 py-1 rounded-full font-semibold border border-indigo-500/20 group-hover:bg-indigo-500 group-hover:text-slate-950 transition">
                  Play White Faction
                </div>

                <div className="w-14 h-14 bg-gradient-to-tr from-indigo-700 to-indigo-500 text-white rounded-xl flex items-center justify-center mb-6 shadow-md shadow-indigo-500/20 ring-2 ring-indigo-400">
                  <Crown className="w-8 h-8" />
                </div>

                <h3 className="text-2xl font-bold text-slate-100 group-hover:text-indigo-400 transition">Medieval Alliance</h3>
                <p className="text-slate-400 text-xs mt-2 leading-relaxed">
                  Noble fighters armored in glowing steel. Command majestic kings and archers with longbows. Let no viking raider reach your border!
                </p>

                {/* White visual units details */}
                <div className="mt-6 pt-5 border-t border-slate-800/80 space-y-2.5 text-slate-300 text-xs text-left">
                  <div className="flex items-center space-x-2">
                    <span className="font-semibold text-indigo-400 w-16">Pawns:</span>
                    <span className="text-slate-400">Soldiers (Charge with Swords Up)</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="font-semibold text-indigo-400 w-16">Bishops:</span>
                    <span className="text-slate-400">Archers (Shoot Arrow & Teleport)</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="font-semibold text-indigo-400 w-16">Knights:</span>
                    <span className="text-slate-400">Spear Bearers (Throw Spear & Teleport)</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="font-semibold text-indigo-400 w-16">Rooks:</span>
                    <span className="text-slate-400">Huge Hammer bearers (Jump & Slam)</span>
                  </div>
                </div>
              </div>

              {/* Black/Viking Faction Selection Card */}
              <div
                id="select-viking-faction"
                onClick={() => triggerNewGame('b')}
                className="group cursor-pointer relative bg-slate-900/40 border-2 border-slate-800 hover:border-rose-500/60 p-6 rounded-2xl flex flex-col transition-all duration-300 hover:shadow-2xl hover:shadow-rose-500/5 hover:-translate-y-1 block"
              >
                <div className="absolute top-4 right-4 bg-rose-500/10 text-rose-400 text-xs px-2.5 py-1 rounded-full font-semibold border border-rose-500/20 group-hover:bg-rose-500 group-hover:text-slate-950 transition">
                  Play Black Faction
                </div>

                <div className="w-14 h-14 bg-gradient-to-tr from-rose-700 to-rose-500 text-white rounded-xl flex items-center justify-center mb-6 shadow-md shadow-rose-500/20 ring-2 ring-rose-400">
                  <Flame className="w-8 h-8" />
                </div>

                <h3 className="text-2xl font-bold text-slate-100 group-hover:text-rose-400 transition">Viking Raiders</h3>
                <p className="text-slate-400 text-xs mt-2 leading-relaxed">
                  Fierce raiders from the Northern seas. Command berserkers, bards playing high-amplitude notes, and shield maidens!
                </p>

                {/* Black visual units details */}
                <div className="mt-6 pt-5 border-t border-slate-800/80 space-y-2.5 text-slate-300 text-xs text-left">
                  <div className="flex items-center space-x-2">
                    <span className="font-semibold text-rose-400 w-16">Pawns:</span>
                    <span className="text-slate-400">Warrior Vikings (Charge Weapon-First)</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="font-semibold text-rose-400 w-16">Bishops:</span>
                    <span className="text-slate-400">Shield Maidens (Shield Charge)</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="font-semibold text-rose-400 w-16">Knights:</span>
                    <span className="text-slate-400">Skalds (Play Music & Ride Notes)</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="font-semibold text-rose-400 w-16">Rooks:</span>
                    <span className="text-slate-400">Berserkers (Axe Spin Charge)</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          ) : (
            <div className="w-full max-w-3xl flex flex-col gap-6 animate-fade-in select-none">
              {/* Profile configure panel */}
              <div className="bg-slate-900/40 border border-slate-800 p-5 rounded-2xl text-left relative z-10">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-indigo-400 tracking-wider">Configure your warrior</span>
                    <h3 className="text-md font-bold text-slate-200 mt-1">Saga Nickname</h3>
                    <p className="text-slate-400 text-xs mt-0.5">Your proud name will be broadcasted to players across the lobby.</p>
                  </div>
                  <div className="max-w-xs w-full">
                    <input
                      type="text"
                      maxLength={16}
                      value={nickname}
                      onChange={(e) => {
                        const val = e.target.value.trim() || "Anonymous Raider";
                        setNickname(val);
                        localStorage.setItem('viking_nickname', val);
                        if (socket && socket.readyState === WebSocket.OPEN) {
                          socket.send(JSON.stringify({ type: 'init-lobby', nickname: val }));
                        }
                      }}
                      className="bg-[#0e0f12] border border-slate-800 text-slate-200 px-4 py-2 rounded-xl text-sm focus:outline-none focus:border-indigo-500 w-full font-bold uppercase tracking-wider"
                      placeholder="e.g. Erik the Red"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 relative z-10 text-left">
                {/* Operations column */}
                <div className="md:col-span-5 bg-slate-900/40 border border-slate-800 p-5 rounded-2xl flex flex-col gap-4">
                  <span className="text-[10px] uppercase font-bold text-emerald-400 tracking-wider">Quick Combat Search</span>
                  <button
                    disabled={isSearchingQuickMatch}
                    onClick={() => {
                      if (!socket) return;
                      sysAudio.playSelect();
                      setIsSearchingQuickMatch(true);
                      socket.send(JSON.stringify({
                        type: 'quick-match',
                        playerColor: Math.random() > 0.5 ? 'w' : 'b'
                      }));
                    }}
                    className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-600 font-bold text-xs uppercase py-3 rounded-xl flex items-center justify-center gap-2 transition text-white shadow-lg shadow-emerald-500/15 cursor-pointer"
                  >
                    <Zap className="w-4 h-4" />
                    {isSearchingQuickMatch ? "Entering Matchmaker..." : "Find Battleground"}
                  </button>

                  <div className="border-t border-slate-800/80 my-1" />

                  <span className="text-[10px] uppercase font-bold text-indigo-400 tracking-wider">Craft private battleground</span>
                  <div className="flex flex-col gap-2">
                    <input
                      type="text"
                      maxLength={14}
                      value={roomNameInput}
                      onChange={(e) => setRoomNameInput(e.target.value)}
                      className="bg-[#0e0f12] border border-slate-800 text-slate-200 px-3 py-2 rounded-lg text-xs focus:outline-none focus:border-indigo-500 font-medium"
                      placeholder="e.g. Asgard Throne Room"
                    />
                    <button
                      disabled={!roomNameInput.trim()}
                      onClick={() => {
                        if (!socket || !roomNameInput.trim()) return;
                        sysAudio.playSelect();
                        socket.send(JSON.stringify({
                          type: 'create-room',
                          roomName: roomNameInput.trim(),
                          playerColor: Math.random() > 0.5 ? 'w' : 'b'
                        }));
                        setRoomNameInput("");
                      }}
                      className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-600 font-bold text-xs uppercase py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition text-white shadow-md cursor-pointer border border-indigo-500"
                    >
                      <Sword className="w-3.5 h-3.5" />
                      Establish Shield Wall
                    </button>
                  </div>
                </div>

                {/* Rooms catalog column */}
                <div className="md:col-span-7 bg-slate-900/40 border border-slate-800 p-5 rounded-2xl flex flex-col min-h-[250px]">
                  <div className="flex justify-between items-center mb-4 gap-2">
                    <div className="flex flex-col">
                      <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Live Battlegrounds</span>
                      <span className="text-xs text-slate-300 font-bold mt-0.5">Shield walls forming now</span>
                    </div>
                    <div className="relative max-w-xs w-full">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-600 z-10"><Search className="w-3.5 h-3.5" /></span>
                      <input
                        type="text"
                        value={lobbySearch}
                        onChange={(e) => setLobbySearch(e.target.value)}
                        className="bg-[#0e0f12] border border-slate-800 text-slate-200 pl-8 pr-3 py-1.5 rounded-lg text-[11px] w-full focus:outline-none focus:border-indigo-500"
                        placeholder="Search Room..."
                      />
                    </div>
                  </div>

                  {/* Rooms scrolling pane */}
                  <div className="flex-1 overflow-y-auto max-h-[200px] space-y-2 pr-1">
                    {(() => {
                      const filtered = lobbyRooms.filter(r =>
                        r.id.toLowerCase().includes(lobbySearch.toLowerCase()) ||
                        r.roomName.toLowerCase().includes(lobbySearch.toLowerCase())
                      );

                      if (filtered.length === 0) {
                        return (
                          <div className="flex flex-col items-center justify-center text-center py-6 border border-dashed border-slate-800 rounded-xl bg-slate-950/20">
                            <Users className="w-6 h-6 text-slate-650 mb-2" />
                            <p className="text-xs font-bold text-slate-400">No rooms active</p>
                            <p className="text-[11px] text-slate-500 mt-1 max-w-[220px]">
                              Strike the battle drum by setting up your own battlefield!
                            </p>
                          </div>
                        );
                      }

                      return filtered.map((room) => {
                        const isFull = room.whitePlayer && room.blackPlayer;
                        return (
                          <div key={room.id} className="bg-slate-950/60 border border-slate-850 p-3 rounded-xl flex items-center justify-between hover:border-indigo-500/40 transition">
                            <div className="text-left">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-black text-slate-200">{room.roomName}</span>
                                <span className={`text-[8px] px-1.5 py-0.5 rounded-md font-bold ${isFull ? 'bg-rose-500/15 text-rose-400 border border-rose-500/10' : 'bg-emerald-500/15 text-emerald-450 border border-emerald-500/10'}`}>
                                  {isFull ? "2/2 Fighting" : "1/2 Gathering"}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                                White: {room.whitePlayer ? room.whitePlayer.nickname : "None"} • Black: {room.blackPlayer ? room.blackPlayer.nickname : "None"}
                              </div>
                            </div>
                            <button
                              disabled={isFull}
                              onClick={() => {
                                if (!socket) return;
                                sysAudio.playSelect();
                                socket.send(JSON.stringify({
                                  type: 'join-room',
                                  roomId: room.id
                                }));
                              }}
                              className={`text-[10px] font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 transition ${
                                isFull
                                  ? 'bg-slate-900 border border-slate-850 text-slate-600 cursor-not-allowed'
                                  : 'bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer shadow-lg shadow-indigo-500/20'
                              }`}
                            >
                              Join
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="mt-12 text-slate-500 text-xs flex items-center space-x-2 bg-slate-900/20 px-4 py-2.5 rounded-xl border border-slate-900 relative z-10 select-none">
            <Info className="w-4 h-4 text-slate-400 flex-shrink-0" />
            <span>Every other match players switch sides automatically. FIDE laws fully validated.</span>
          </div>
        </main>
      ) : (
        /* Active Gameplay Workspace */
        <main className="flex-1 flex flex-col lg:flex-row overflow-hidden relative" id="gameplay-area">
          <div className="absolute inset-0 opacity-10 pointer-events-none" style={{ backgroundImage: "radial-gradient(#4f46e5 1px, transparent 1px)", backgroundSize: "24px 24px" }} />
          
          {/* ASIDE LEFT: Medieval side & Move registry */}
          <aside className="w-full lg:w-72 border-r border-slate-800/80 p-6 flex flex-col gap-6 bg-gradient-to-b from-slate-900/30 to-transparent shrink-0 bg-slate-950/20 z-10">
            <div className="bg-slate-800/40 p-4 rounded-xl border border-slate-700/50 text-left">
              <h3 className="text-xs font-bold text-amber-200 mb-3 uppercase tracking-widest">Medieval Alliance (White)</h3>
              <div className="space-y-2 text-[11px] text-slate-400">
                <div className="flex justify-between"><span>Pawn</span><span className="text-white italic">Soldier</span></div>
                <div className="flex justify-between"><span>Bishop</span><span className="text-white italic">Archer</span></div>
                <div className="flex justify-between"><span>Knight</span><span className="text-white italic">Spear Bearer</span></div>
                <div className="flex justify-between"><span>Rook</span><span className="text-white italic">Hammer Crusher</span></div>
                <div className="flex justify-between"><span>Royalty</span><span className="text-white italic">King & Queen</span></div>
              </div>
            </div>

            {/* At-Any-Time Bot level and Mode selection controls! */}
            <div className="bg-[#111216]/90 border border-slate-800/80 p-4 rounded-xl text-left space-y-3 shadow-2xl">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold text-indigo-400 tracking-wider">Battleground Settings</span>
                <span className="text-[9px] bg-slate-800/80 text-slate-300 px-1.5 py-0.5 rounded font-bold uppercase">
                  {gameMode === 'bot' ? "Solo Bot" : "Multiplayer"}
                </span>
              </div>

              {/* Mode switch */}
              <div className="flex gap-1.5 bg-black/30 p-1 rounded-lg">
                <button
                  onClick={() => {
                    sysAudio.playSelect();
                    setGameMode('bot');
                  }}
                  className={`flex-1 py-1.5 rounded-md text-[10px] font-bold uppercase transition duration-150 cursor-pointer ${
                    gameMode === 'bot'
                      ? 'bg-indigo-600 text-white shadow-md'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Bot
                </button>
                <button
                  onClick={() => {
                    sysAudio.playSelect();
                    setGameMode('multiplayer');
                    // If switching mid-game, leave room
                    if (activeRoom && socket) {
                      socket.send(JSON.stringify({ type: 'leave-room', roomId: activeRoom.id }));
                    }
                    setActiveRoom(null);
                    setMyRole(null);
                    setIsGameStarted(false);
                  }}
                  className={`flex-1 py-1.5 rounded-md text-[10px] font-bold uppercase transition duration-150 cursor-pointer ${
                    gameMode === 'multiplayer'
                      ? 'bg-indigo-600 text-white shadow-md'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Online
                </button>
              </div>

              {gameMode === 'bot' && (
                <div className="space-y-3 pt-2 border-t border-slate-800/30">
                  <div className="flex justify-between items-center text-[10px] font-bold text-slate-400">
                    <span>BOT POWER:</span>
                    <span className="text-amber-500 font-mono text-xs">ELO {botElo}</span>
                  </div>
                  
                  {/* Miniature Preset Buttons */}
                  <div className="grid grid-cols-2 gap-1 bg-black/20 p-1 rounded">
                    {[
                      { l: 'Thrall', e: 200 },
                      { l: 'Soldier', e: 800 },
                      { l: 'Warmaster', e: 1400 },
                      { l: 'Overlord', e: 2200 }
                    ].map(p => (
                      <button
                        key={p.l}
                        onClick={() => {
                          setBotElo(p.e);
                          localStorage.setItem('viking_chess_bot_elo', p.e.toString());
                          sysAudio.playSelect();
                          setBotThoughts(`My strength morphs! Adapting calculated strategy immediately to ${p.e} Elo.`);
                        }}
                        className={`text-[9px] uppercase font-bold py-1 rounded transition duration-150 active:scale-95 cursor-pointer border ${
                          botElo === p.e ? 'bg-indigo-600 text-white border-indigo-400' : 'bg-[#15171e] text-slate-400 border-transparent hover:text-slate-200'
                        }`}
                      >
                        {p.l}
                      </button>
                    ))}
                  </div>

                  {/* Range Slider */}
                  <div className="space-y-1">
                    <input
                      type="range"
                      min={100}
                      max={2400}
                      step={50}
                      value={botElo}
                      onChange={(e) => {
                        const val = parseInt(e.target.value);
                        setBotElo(val);
                        localStorage.setItem('viking_chess_bot_elo', val.toString());
                      }}
                      className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                    />
                    <div className="flex justify-between text-[8px] font-mono text-slate-500 select-none">
                      <span>100</span>
                      <span>1200</span>
                      <span>2400</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Custom Sound settings panel */}
            <div className="bg-[#111216]/90 border border-slate-800/80 p-4 rounded-xl text-left space-y-3.5 shadow-2xl">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold text-amber-500 tracking-wider flex items-center gap-1">
                  <Music className="w-3.5 h-3.5" /> Skald Audio Settings
                </span>
                <span className="text-[8px] bg-amber-500/10 text-amber-500 px-1.5 py-0.5 rounded font-bold uppercase select-none">
                  Custom
                </span>
              </div>

              {/* Force Unlock Interactive Button */}
              <button
                onClick={() => {
                  try {
                    sysAudio.unlock();
                    sysAudio.playSynthChime();
                  } catch (e) {
                    console.warn(e);
                  }
                }}
                className="w-full text-[9px] bg-emerald-950/80 hover:bg-emerald-900 text-emerald-300 font-extrabold py-1.5 px-2 rounded border border-emerald-800/60 transition active:scale-95 cursor-pointer text-center animate-pulse flex items-center justify-center gap-1.5"
                title="Click here if you don't hear any sounds! This will explicitly unlock the browser AudioContext."
              >
                🔊 ACTIVATE / TEST AUDIO ENGINE
              </button>

              {/* Volume Slider */}
              <div className="space-y-1.5 pt-1.5 border-t border-slate-800/30">
                <div className="flex justify-between items-center text-[9px] font-bold text-slate-400">
                  <span>MASTER VOLUME:</span>
                  <span className="text-white font-mono text-[10px]">{Math.round(audioVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.0}
                  max={1.0}
                  step={0.05}
                  value={audioVolume}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setAudioVolume(val);
                    localStorage.setItem('chess_sys_volume', val.toString());
                  }}
                  className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
                />
              </div>

              {/* Audio Style tabs */}
              <div className="space-y-1.5 border-t border-slate-800/20 pt-2">
                <span className="text-[9px] font-bold text-slate-400 uppercase">Acoustic Theme:</span>
                <div className="grid grid-cols-3 gap-1 bg-black/30 p-1 rounded-lg">
                  {[
                    { style: 'viking', label: '⚔️ Viking' },
                    { style: 'synth', label: '⚡ Synth' },
                    { style: 'heavy_metal', label: '🎸 Metal' }
                  ].map((item) => (
                    <button
                      key={item.style}
                      onClick={() => {
                        setSoundStyle(item.style as any);
                        localStorage.setItem('chess_sys_sound_style', item.style);
                        sysAudio.playSelect();
                      }}
                      className={`text-[8px] uppercase font-black py-1 px-1 rounded transition duration-150 cursor-pointer text-center ${
                        soundStyle === item.style
                          ? 'bg-amber-600 text-white shadow'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Collapsible Custom Sound Mapper */}
              <div className="border-t border-slate-800/20 pt-2.5 space-y-2">
                <div
                  className="flex justify-between items-center cursor-pointer select-none bg-black/20 p-1.5 rounded hover:bg-black/45 transition"
                  onClick={() => setIsSoundMapperOpen(!isSoundMapperOpen)}
                >
                  <span className="text-[9px] font-bold text-slate-300 uppercase flex items-center gap-1">
                    🛠️ ADVANCED SPEAKER CONFIG
                  </span>
                  <span className="text-[9px] text-amber-500 font-black">{isSoundMapperOpen ? "▼ CLOSE" : "▲ OPEN"}</span>
                </div>

                {isSoundMapperOpen && (
                  <div className="space-y-3 max-h-[190px] overflow-y-auto pr-1 bg-black/30 p-2 rounded-lg border border-slate-900/50 scrollbar-thin">
                    {[
                      { key: 'move', label: '👣 Footstep Move' },
                      { key: 'capture', label: '💀 Bloody Capture' },
                      { key: 'castling', label: '🏰 Castle Defense' },
                      { key: 'win', label: '🏆 Triumph (Win)' },
                      { key: 'lose', label: '💔 Defeat (Loss)' },
                      { key: 'charge', label: '⚔️ Knight Charge' },
                      { key: 'arrow', label: '🏹 Bishop Bowshot' },
                      { key: 'spear', label: '🍢 Pawn Spear Throw' },
                      { key: 'jump', label: '🔨 Cleric Hammer Slam' },
                      { key: 'shield', label: '🛡️ Shield Maiden Dash' },
                      { key: 'notes', label: '🎵 Skald Melodic Move' }
                    ].map((item) => (
                      <div key={item.key} className="space-y-1">
                        <label className="text-[8px] font-black text-amber-500/90 block uppercase tracking-wider">{item.label}:</label>
                        <select
                          value={(customSoundConfig as any)[item.key] || 'place'}
                          onChange={(e) => {
                            const val = e.target.value;
                            const nextMap = { ...customSoundConfig, [item.key]: val };
                            setCustomSoundConfig(nextMap);
                            localStorage.setItem('viking_custom_sound_config', JSON.stringify(nextMap));
                            // Preview Selected sound directly
                            playConfiguredSound(val);
                          }}
                          className="w-full text-[9px] bg-slate-950 border border-slate-800/75 rounded px-2 py-1 text-slate-200 focus:outline-none focus:border-amber-500 cursor-pointer"
                        >
                          {[
                            { val: 'place', label: '🪵 Wood block / Place' },
                            { val: 'scream', label: '💀 Bloody Scream' },
                            { val: 'sword_slash', label: '⚔️ Sword Slash' },
                            { val: 'arrow_shot', label: '🏹 Archer Bowshot' },
                            { val: 'hammer_slam', label: '🔨 Warhammer Slam' },
                            { val: 'spear_throw', label: '🍢 Spear Toss' },
                            { val: 'teleport', label: '🌀 Bifrost Teleport' },
                            { val: 'skald_melody', label: '🎵 Skald Chime' },
                            { val: 'walk_step', label: '👣 Footstep Thud' },
                            { val: 'select', label: '⚙️ UI Click' },
                            { val: 'win', label: '🏆 Triumphant Brass' },
                            { val: 'lose', label: '💔 Sorrowful Horn' },
                            { val: 'castling', label: '🏰 Castle Fanfare' },
                            { val: 'shield_bearer', label: '🛡️ Shield Crash' },
                            { val: 'drums', label: '🥁 Heavy War Drums' },
                            { val: 'lightning', label: '⚡ Thunder Strike' },
                            { val: 'synth_chime', label: '🔮 Cosmic Chime' }
                          ].map((opt) => (
                            <option key={opt.val} value={opt.val}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Direct Sound FX Soundboard Preview */}
              <div className="space-y-1.5 border-t border-slate-800/20 pt-2.5">
                <span className="text-[9px] font-bold text-slate-400 uppercase">Battle Soundboard (Preview):</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => { playConfiguredSound('drums'); }}
                    className="text-[8px] bg-[#1a1c24] hover:bg-slate-850 font-bold py-1 px-1.5 rounded text-slate-300 border border-slate-800 transition active:scale-95 cursor-pointer text-left truncate"
                  >
                    🥁 War Drums
                  </button>
                  <button
                    onClick={() => { playConfiguredSound('lightning'); }}
                    className="text-[8px] bg-[#1a1c24] hover:bg-slate-850 font-bold py-1 px-1.5 rounded text-slate-300 border border-slate-800 transition active:scale-95 cursor-pointer text-left truncate"
                  >
                    ⚡ Lightning strike
                  </button>
                  <button
                    onClick={() => { playConfiguredSound('synth_chime'); }}
                    className="text-[8px] bg-[#1a1c24] hover:bg-slate-850 font-bold py-1 px-1.5 rounded text-slate-300 border border-slate-800 transition active:scale-95 cursor-pointer text-left truncate"
                  >
                    🔮 Magic Chime
                  </button>
                  <button
                    onClick={() => { playConfiguredSound('scream'); }}
                    className="text-[8px] bg-[#1a1c24] hover:bg-red-950 font-bold py-1 px-1.5 rounded text-red-400 border border-red-900/40 transition active:scale-95 cursor-pointer text-left truncate"
                    title="Test the ultra loud scream!"
                  >
                    💀 Death Cry
                  </button>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-hidden flex flex-col text-left">
              <h3 className="text-[10px] font-bold text-slate-500 mb-2 uppercase tracking-widest">Move Registry</h3>
              <div className="space-y-1 font-mono text-[11px] overflow-y-auto opacity-80 max-h-[160px] lg:max-h-none pr-1">
                {history.length === 0 ? (
                  <div className="text-slate-600 italic py-2">No moves made.</div>
                ) : (
                  Array.from({ length: Math.ceil(history.length / 2) }).map((_, i) => {
                    const moveNum = i + 1;
                    const wMove = history[i * 2];
                    const bMove = history[i * 2 + 1];
                    return (
                      <div key={i} className="flex gap-3 py-1 border-b border-slate-800/50 items-center">
                        <span className="text-slate-600 font-bold">{String(moveNum).padStart(2, '0')}.</span>
                        <span
                          onClick={() => {
                            sysAudio.playSelect();
                            setHistoryIndex(i * 2);
                          }}
                          className={`cursor-pointer px-1.5 py-0.5 rounded transition ${
                            historyIndex === i * 2
                              ? 'bg-indigo-600 text-white font-bold ring-1 ring-indigo-400'
                              : 'hover:bg-slate-800 text-slate-300'
                          }`}
                        >
                          {wMove}
                        </span>
                        {bMove && (
                          <span
                            onClick={() => {
                              sysAudio.playSelect();
                              setHistoryIndex(i * 2 + 1);
                            }}
                            className={`cursor-pointer px-1.5 py-0.5 rounded transition ${
                              historyIndex === i * 2 + 1
                                ? 'bg-indigo-600 text-white font-bold ring-1 ring-indigo-400'
                                : 'hover:bg-slate-800 text-indigo-400'
                            }`}
                          >
                            {bMove}
                          </span>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="border-t border-slate-800 pt-4 flex flex-col gap-2 bg-transparent">
              <button
                id="tab-toggle-tactics"
                onClick={() => {
                  const val = activeTab === 'thoughts' ? 'rules' : 'thoughts';
                  setActiveTab(val);
                }}
                className="w-full py-2 bg-slate-900 border border-slate-800 hover:border-slate-700 rounded text-slate-300 text-[10px] font-mono uppercase tracking-wider cursor-pointer"
              >
                View Mode: {activeTab === 'thoughts' ? "FIDE Rules" : "Tactics Log"}
              </button>
            </div>

            <div className="mt-auto pt-4 border-t border-slate-800">
              {gameMode === 'multiplayer' ? (
                <button
                  onClick={() => {
                    sysAudio.playSelect();
                    if (socket && activeRoom) {
                      socket.send(JSON.stringify({
                        type: 'leave-room',
                        roomId: activeRoom.id
                      }));
                    }
                    setIsGameStarted(false);
                    setActiveRoom(null);
                    setMyRole(null);
                    playConfiguredSound(customSoundConfig.lose);
                  }}
                  className="w-full py-3 bg-rose-600/30 hover:bg-rose-650 border border-rose-500 text-rose-300 hover:text-white font-black uppercase text-xs tracking-[0.2em] rounded-lg transition-colors cursor-pointer"
                >
                  🏳️ LEAVE COMBAT
                </button>
              ) : (
                <button
                  onClick={() => triggerNewGame(playerColor)}
                  className="w-full py-3 bg-white text-black font-black uppercase text-xs tracking-[0.2em] rounded-sm hover:bg-amber-400 transition-colors cursor-pointer"
                >
                  Surrender
                </button>
              )}
            </div>
          </aside>

          {/* MAIN CENTER: Board area */}
          <section className="flex-1 flex flex-col items-center justify-center p-6 relative z-10 overflow-y-auto">
            {/* HUD Status bar */}
            <div className="w-full max-w-[500px] bg-slate-900/50 border border-slate-800 rounded-xl px-4 py-2.5 flex items-center justify-between mb-4 text-xs backdrop-blur-md" id="hud-status">
              <div className="flex items-center space-x-2">
                <span className={`h-2.5 w-2.5 rounded-full ${game.turn() === playerColor ? 'bg-emerald-400 animate-pulse' : 'bg-indigo-400 animate-pulse'}`} />
                <span className="font-bold text-slate-300 select-none">
                  {gameMode === 'multiplayer' ? (
                    game.turn() === playerColor ? "YOUR TURN" : "WAITING FOR OPPONENT'S MOVE..."
                  ) : (
                    game.turn() === playerColor 
                      ? "YOUR TURN" 
                      : botSecondsLeft !== null 
                        ? `JACK C IS STRATEGIZING (${botSecondsLeft}s)` 
                        : "JACK C IS STRATEGIZING..."
                  )}
                </span>
                {game.isCheck() && (
                  <span className="bg-rose-500/20 text-rose-400 text-[10px] font-extrabold px-1.5 py-0.5 rounded border border-rose-500/30 animate-pulse">CHECK</span>
                )}
              </div>

              <div className="text-slate-400 flex items-center space-x-2">
                <span className="text-[10px] select-none">SIDE:</span>
                <span className={`font-black uppercase px-2 py-0.5 rounded text-[10px] ${playerColor === 'w' ? 'bg-indigo-950/40 text-indigo-400' : 'bg-rose-950/40 text-rose-400'}`}>
                  {playerColor === 'w' ? "Medieval" : "Viking"}
                </span>
              </div>
            </div>

            {/* Chessboard Grid Container */}
            <div className="relative w-full max-w-[500px] aspect-square bg-[#1a1c23] rounded-xl p-3 shadow-2xl shadow-indigo-500/20 border-4 border-slate-700/80" id="board-container">
              {gameMode === 'multiplayer' && activeRoom && (!activeRoom.whitePlayer || !activeRoom.blackPlayer) && (
                <div className="absolute inset-0 bg-slate-950/95 backdrop-blur-sm z-40 rounded-lg flex flex-col items-center justify-center p-6 text-center">
                  <div className="w-16 h-16 bg-indigo-600/10 border border-indigo-500/30 rounded-full flex items-center justify-center mb-4 animate-pulse text-indigo-400">
                    <Crown className="w-8 h-8" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-100 uppercase tracking-widest font-sans">Wait for Challenger...</h3>
                  <p className="text-slate-400 text-xs mt-2 max-w-[320px] leading-relaxed">
                    Preparing the shield wall! Keep this window open and share this battlefield room code:
                  </p>
                  <div className="mt-4 flex flex-col sm:flex-row items-center gap-3 w-full justify-center">
                    <div className="bg-[#0a0b0d] px-3.5 py-2 rounded-xl flex items-center gap-2 border border-slate-800">
                      <code className="text-indigo-400 font-mono text-xs font-black tracking-wider select-all">{activeRoom.id}</code>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(activeRoom.id);
                          sysAudio.playSelect();
                        }}
                        className="text-[10px] bg-slate-800 hover:bg-slate-700 font-bold px-2 py-1 rounded text-white active:scale-95 transition cursor-pointer"
                        title="Copy raw room code"
                      >
                        Copy Code
                      </button>
                    </div>

                    <button
                      onClick={() => {
                        const directUrl = `${window.location.origin}/?room=${activeRoom.id}`;
                        navigator.clipboard.writeText(directUrl);
                        sysAudio.playSelect();
                        setBotThoughts("Invite link stored! Share it to summon web browser opponents seamlessly.");
                      }}
                      className="text-[10px] bg-indigo-600 hover:bg-indigo-500 font-bold px-3 py-2.5 rounded-xl text-white active:scale-95 transition-all cursor-pointer shadow-lg shadow-indigo-500/20 flex items-center gap-1.5 shrink-0"
                    >
                      <Link className="w-3.5 h-3.5" />
                      Copy Invite Link
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-6 font-semibold">
                    You will control the <span className={myRole === 'w' ? 'text-indigo-400 font-bold' : 'text-rose-400 font-bold'}>{myRole === 'w' ? 'Medieval Alliance' : 'Viking Raiders'}</span>.
                  </p>
                </div>
              )}

              <div
                ref={boardRef}
                id="chess-board"
                className="w-full h-full grid grid-cols-8 grid-rows-8 relative rounded overflow-hidden"
              >
                {ranksRenderOrder.map((rank) => (
                  <div key={rank} className="contents">
                    {filesRenderOrder.map((file) => {
                      const coord = `${file}${rank}`;
                      const isLight = (columnsList.indexOf(file) + rank) % 2 !== 0;

                      // Highlight options
                      const boardInstanceToShow = getBoardToShow();
                      const isSelected = selectedSquare === coord;
                      const isTargetDot = legalMoves.includes(coord);
                      const isPieceThreatened = isTargetDot && boardInstanceToShow.get(coord as any);

                      // Retrieve piece details
                      const cellObj = boardInstanceToShow.get(coord as any);
                      const isHighlighted = isSelected;

                      // Decide if we should temporarily hide the piece due to active 2D transition
                      const hidePieceForAnim = animPiece && (animPiece.from === coord || animPiece.to === coord);

                      return (
                        <div
                          key={file}
                          id={`square-${coord}`}
                          onClick={() => handleCellClick(coord)}
                          className={`relative select-none flex items-center justify-center transition-all duration-150 cursor-pointer ${
                            isLight ? 'bg-[#4d525f]' : 'bg-[#2a2d35]'
                          } ${isHighlighted ? 'ring-4 ring-indigo-500 ring-inset bg-indigo-500/20 z-10' : ''}`}
                        >
                          {/* Persisting Blood Splatter on captures */}
                          {bloodSplatters.includes(coord) && (
                            <div className="absolute inset-0 pointer-events-none select-none z-0 opacity-80 overflow-hidden flex items-center justify-center animate-pulse">
                              <svg className="w-[90%] h-[90%]" viewBox="0 0 100 100" fill="none">
                                <path
                                  d="M50 45 C40 30, 25 35, 30 50 C18 52, 22 72, 42 66 C52 78, 72 74, 66 60 C78 48, 72 28, 54 36 Z 
                                     M22 28 C18 24, 12 28, 17 35 Z 
                                     M80 72 C74 66, 82 54, 87 62 Z 
                                     M28 78 C24 74, 34 70, 31 82 Z 
                                     M72 20 C66 14, 58 20, 68 28 Z 
                                     M48 82 C44 80, 50 85, 52 81 Z"
                                  fill="#900000"
                                />
                                <circle cx="32" cy="22" r="2.5" fill="#900000" />
                                <circle cx="78" cy="35" r="1.5" fill="#900000" />
                                <circle cx="68" cy="74" r="2" fill="#900000" />
                                <circle cx="18" cy="62" r="3" fill="#900000" />
                              </svg>
                            </div>
                          )}

                          {/* Chess piece visual sprites wrapper */}
                          {cellObj && !hidePieceForAnim && (
                            <div className="w-[82%] h-[82%] transition-transform duration-100 hover:scale-110 flex items-center justify-center">
                              <ChessPiece
                                type={cellObj.type}
                                color={cellObj.color}
                              />
                            </div>
                          )}

                          {/* Cell coordinates text labels at edges */}
                          {file === filesRenderOrder[0] && (
                            <span className="absolute top-1 left-1.5 text-[9px] font-bold opacity-30 pointer-events-none select-none text-slate-400">
                              {rank}
                            </span>
                          )}
                          {rank === ranksRenderOrder[7] && (
                            <span className="absolute bottom-1 right-1.5 text-[9px] font-bold opacity-30 pointer-events-none select-none text-slate-400">
                              {file}
                            </span>
                          )}

                          {/* Legal moves circle targets */}
                          {isTargetDot && (
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                              {isPieceThreatened ? (
                                <div className="w-[82%] h-[82%] border-4 border-rose-500/80 rounded-full bg-rose-500/20" />
                              ) : (
                                <div className="w-3.5 h-3.5 rounded-full bg-indigo-400/80 border border-white shadow-md animate-pulse" />
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}

                {/* DYNAMIC 2D ARMED FLOATING PIECE OVERLAY */}
                {animPiece && (
                  <div
                    className="absolute pointer-events-none z-30 transition-all duration-75"
                    style={{
                      left: `${animPiece.startX + (animPiece.endX - animPiece.startX) * animPiece.progress}px`,
                      top: `${animPiece.startY + (animPiece.endY - animPiece.startY) * animPiece.progress - (animPiece.type === 'jump' ? Math.sin(animPiece.progress * Math.PI) * 55 : 0)}px`,
                      width: '60px',
                      height: '60px',
                      transform: `translate(-50%, -50%) scale(${animPiece.type === 'jump' ? 1 + Math.sin(animPiece.progress * Math.PI) * 0.4 : 1})`,
                      opacity: animPiece.type === 'appear' ? Math.sin(animPiece.progress * Math.PI) : 1
                    }}
                  >
                    <ChessPiece type={animPiece.piece} color={animPiece.color} />
                  </div>
                )}
              </div>
            </div>

            {/* History review controls */}
            {history.length > 0 && (
              <div className="flex flex-col items-center gap-2 mt-4 w-full max-w-[500px] bg-slate-900/40 p-3 rounded-xl border border-slate-800" id="history-navigator">
                <div className="flex justify-between items-center w-full px-2">
                  <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                    {historyIndex === null ? "🔴 Viewing Live Match" : `🔍 Reviewing Move ${historyIndex + 1}/${history.length}`}
                  </span>
                  {historyIndex !== null && (
                    <button
                      onClick={() => setHistoryIndex(null)}
                      className="text-[10px] px-2 py-0.5 bg-indigo-600/30 hover:bg-indigo-600 text-indigo-300 hover:text-white border border-indigo-500/40 rounded transition cursor-pointer"
                    >
                      Return to Live
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-center gap-3 w-full">
                  <button
                    disabled={historyIndex === 0}
                    onClick={() => {
                      sysAudio.playSelect();
                      setHistoryIndex(0);
                    }}
                    className="p-2 border border-slate-800 bg-slate-950/40 rounded-lg hover:border-indigo-500 hover:text-indigo-400 disabled:opacity-30 disabled:border-slate-800 disabled:text-slate-600 transition cursor-pointer font-bold text-xs"
                    title="First Move"
                  >
                    ⏮ First
                  </button>
                  <button
                    disabled={historyIndex === 0 || (historyIndex === null && history.length === 0)}
                    onClick={() => {
                      sysAudio.playSelect();
                      if (historyIndex === null) {
                        setHistoryIndex(history.length - 1);
                      } else {
                        setHistoryIndex(Math.max(0, historyIndex - 1));
                      }
                    }}
                    className="py-1.5 px-3 border border-slate-800 bg-slate-950/40 rounded-lg hover:border-indigo-500 hover:text-indigo-400 disabled:opacity-30 disabled:border-slate-800 disabled:text-slate-600 transition cursor-pointer font-bold text-xs"
                    title="Previous Move"
                  >
                    ◀ Back
                  </button>
                  <button
                    disabled={historyIndex === null}
                    onClick={() => {
                      sysAudio.playSelect();
                      if (historyIndex !== null) {
                        if (historyIndex === history.length - 1) {
                          setHistoryIndex(null);
                        } else {
                          setHistoryIndex(historyIndex + 1);
                        }
                      }
                    }}
                    className="py-1.5 px-3 border border-slate-800 bg-slate-950/40 rounded-lg hover:border-indigo-500 hover:text-indigo-400 disabled:opacity-30 disabled:border-slate-800 disabled:text-slate-600 transition cursor-pointer font-bold text-xs"
                    title="Next Move"
                  >
                    Next ▶
                  </button>
                  <button
                    disabled={historyIndex === null}
                    onClick={() => {
                      sysAudio.playSelect();
                      setHistoryIndex(null);
                    }}
                    className="p-2 border border-slate-800 bg-slate-950/40 rounded-lg hover:border-indigo-500 hover:text-indigo-400 disabled:opacity-30 disabled:border-slate-800 disabled:text-slate-600 transition cursor-pointer font-bold text-xs"
                    title="Latest Position"
                  >
                    ⏭ Live
                  </button>
                </div>
              </div>
            )}

            {/* Extra quick Actions Row */}
            <div className="flex gap-4 mt-6">
              <button
                onClick={forceResetElo}
                className="text-slate-500 hover:text-slate-300 text-[10px] font-semibold tracking-wider uppercase border border-slate-800/60 px-3 py-1.5 rounded-md bg-slate-900/40 transition cursor-pointer"
              >
                Reset Bot Rating to 100 Elo
              </button>
            </div>
          </section>

          {/* ASIDE RIGHT: Viking side & Bot strategy logs */}
          <aside className="w-full lg:w-72 border-l border-slate-800/80 p-6 flex flex-col gap-6 bg-gradient-to-b from-transparent to-slate-900/30 shrink-0 bg-slate-950/20 z-10">
            <div className="bg-rose-950/20 p-4 rounded-xl border border-rose-900/30 text-left">
              <h3 className="text-xs font-bold text-rose-400 mb-3 uppercase tracking-widest">Viking Horde (Black)</h3>
              <div className="space-y-2 text-[11px] text-slate-400">
                <div className="flex justify-between"><span>Pawn</span><span className="text-rose-200 italic">Warrior</span></div>
                <div className="flex justify-between"><span>Bishop</span><span className="text-rose-200 italic">Shield Maiden</span></div>
                <div className="flex justify-between"><span>Knight</span><span className="text-rose-200 italic">Skald</span></div>
                <div className="flex justify-between"><span>Rook</span><span className="text-rose-200 italic">Berserker</span></div>
                <div className="flex justify-between"><span>Royalty</span><span className="text-rose-200 italic">Jarl & Chieftain</span></div>
              </div>
            </div>

            {/* Active detailed strategy tab text view or rules detail */}
            <div className="border border-slate-800 bg-slate-900/40 p-4 rounded-xl text-left text-xs max-h-[160px] overflow-y-auto">
              <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Dynamic Reference</span>
              {activeTab === 'thoughts' ? (
                <div className="mt-2 text-slate-300 space-y-2 leading-relaxed">
                  <p className="font-semibold text-indigo-400">Tactical Logs:</p>
                  {botMoveLog.length === 0 ? (
                    <p className="italic text-slate-500">No active tactics logged yet. Make moves to see Jack C's reasoning.</p>
                  ) : (
                    <p className="italic font-serif">"{botMoveLog[0]?.reasoning}"</p>
                  )}
                </div>
              ) : (
                <div className="mt-2 text-slate-400 space-y-1.5 leading-relaxed text-[11px]">
                  <p className="font-semibold text-emerald-400">Chess & FIDE Rules:</p>
                  <p>&bull; Castling is valid if fields are safe & empty.</p>
                  <p>&bull; En Passant is available instantly on cross.</p>
                  <p>&bull; Promotion occurs automatically upon end rank.</p>
                </div>
              )}
            </div>

            {/* Display loader or info thoughts nicely */}
            <div className="flex-1 flex flex-col justify-center items-center text-center px-4">
              {isBotThinking ? (
                <>
                  <div className="relative w-16 h-16 mb-4 flex items-center justify-center">
                    <div className="absolute inset-0 rounded-full border-2 border-indigo-500 border-t-transparent animate-spin" />
                    {botSecondsLeft !== null && (
                      <span className="text-sm font-mono font-bold text-indigo-400 z-10">{botSecondsLeft}s</span>
                    )}
                  </div>
                  <div className="text-xs font-bold uppercase tracking-widest text-indigo-400 animate-pulse">
                    {botSecondsLeft !== null ? "Stragetizing..." : "Jack C is thinking..."}
                  </div>
                  <p className="text-[10px] text-slate-500 mt-2">
                    {botSecondsLeft !== null 
                      ? `Locked on grid (Time Limit: ${botElo <= 500 ? '10s' : '20s'})`
                      : "Analyzing 2,400 variations per second"}
                  </p>
                </>
              ) : (
                <div className="bg-slate-800/40 border border-slate-700/50 p-4 rounded-xl text-left w-full">
                  <h4 className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest mb-1 select-none">Jack C is Thinking</h4>
                  <p className="text-xs text-slate-300 italic">"Waiting for your steel on the tactical grid. Make your move!"</p>
                </div>
              )}
            </div>

            {/* Elo rating meter */}
            <div className="mt-auto flex flex-col gap-3">
              <div className="text-[10px] uppercase font-bold text-slate-500 tracking-widest text-center select-none">Player Elo Progress</div>
              <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-500" style={{ width: `${Math.min(100, Math.max(10, (botElo / 1000) * 100))}%` }} />
              </div>
              <div className="flex justify-between text-[10px] font-mono text-slate-600">
                <span>ELO 100</span>
                <span>ELO 1000</span>
              </div>
            </div>
          </aside>
        </main>
      )}

      {/* FOOTER BAR MATCHING THE LIGHT/DARK SLATE LOOK */}
      <footer className="h-12 bg-indigo-950/10 border-t border-slate-800/80 flex items-center px-10 justify-between text-[10px] text-slate-500 font-medium uppercase tracking-[0.2em] relative z-10 shrink-0 select-none">
        <span>Match: {playerColor === 'w' ? 'Player (White)' : 'Jack C (White)'} vs {playerColor === 'b' ? 'Player (Black)' : 'Jack C (Black)'}</span>
        <span className="hidden md:inline">Opening: Ruy Lopez - Steinitz Defense</span>
        <span>System: Gemini-Pro-Engine</span>
      </footer>

      {/* PAWN PROMOTION DECISION CHOICE MODAL */}
      {showPromotionModal && (
        <div className="fixed inset-0 bg-slate-950/90 flex items-center justify-center p-4 z-50 animate-fade-in" id="promotion-modal">
          <div className="bg-[#0c0c0e] border-2 border-indigo-500 max-w-md w-full rounded-2xl p-6 text-center shadow-2xl">
            <span className="text-xs font-bold text-indigo-400 uppercase tracking-widest block mb-1">PROMOTION!</span>
            <h3 className="text-2xl font-black text-slate-100">Heroic Ascension</h3>
            <p className="text-slate-400 text-xs mt-2">
              Your brave soldier pawn reached the back rank! Choose which hero's spirit they should inherit.
            </p>

            <div className="grid grid-cols-4 gap-3 mt-6">
              {[
                { name: 'Queen', id: 'q' as const, label: 'Regal Empress' },
                { name: 'Rook', id: 'r' as const, label: 'Hammer Devastator' },
                { name: 'Bishop', id: 'b' as const, label: 'Archer Ranger' },
                { name: 'Knight', id: 'n' as const, label: 'Spear Lancer' }
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => completePromotionChoice(opt.id)}
                  className="bg-slate-900 hover:bg-slate-800 hover:scale-105 border border-slate-800 hover:border-indigo-500 rounded-xl p-3 flex flex-col items-center justify-center transition cursor-pointer"
                >
                  <div className="w-12 h-12 mb-2">
                    <ChessPiece type={opt.id} color={playerColor} />
                  </div>
                  <span className="text-[10px] font-black block text-slate-200">{opt.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MATCH RESOLUTION WIN/LOSE BANNER MODAL */}
      {gameOverResult && (
        <div className="fixed inset-0 bg-slate-950/90 flex items-center justify-center p-4 z-50 animate-fade-in" id="game-over-modal">
          <div className="bg-[#0c0c0e] border-2 border-indigo-500/80 p-8 rounded-2xl max-w-sm w-full text-center shadow-2xl">
            <div className="flex justify-center mb-4">
              <div className={`w-16 h-16 rounded-full flex items-center justify-center ${gameOverResult.type === 'victory' ? 'bg-emerald-550/20 text-emerald-400 border border-emerald-500/40' : 'bg-rose-550/20 text-rose-400 border border-rose-500/40'}`}>
                <Trophy className="w-8 h-8 animate-bounce" />
              </div>
            </div>

            <h3 className="text-2xl font-black uppercase text-slate-100 tracking-tight">{gameOverResult.title}</h3>
            <p className="text-slate-300 text-xs mt-3 leading-relaxed font-medium">
              {gameOverResult.desc}
            </p>

            <div className="mt-8 space-y-2">
              <button
                id="next-battle-btn"
                onClick={() => resetAfterMatch(gameOverResult.type)}
                className="w-full bg-indigo-600 text-white font-black py-3 rounded-xl hover:scale-[1.02] shadow-md shadow-indigo-500/20 transition cursor-pointer flex items-center justify-center space-x-2 text-sm"
              >
                <span>Alternate Sides & Duel Again</span>
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                id="close-report-modal"
                onClick={() => setGameOverResult(null)}
                className="w-full text-slate-400 hover:text-slate-200 text-xs font-semibold py-2 rounded-lg transition cursor-pointer"
              >
                Inspect Battlefield
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Subcomponent drawing stylized vector SVG representations of the custom forces
interface PieceProps {
  type: string; // p, r, n, b, q, k
  color: 'w' | 'b'; // w = Medieval White, b = Viking Black
}

function ChessPiece({ type, color }: PieceProps) {
  const isWhite = color === 'w';

  // Return custom thematic medieval vs viking vectors
  if (isWhite) {
    // --- WHITE FORCE: MEDIEVAL THEME ---
    switch (type.toLowerCase()) {
      case 'p':
        // Pawn: Medieval Soldier with Helmet and Shield
        return (
          <svg viewBox="0 0 100 100" fill="none" className="w-full h-full drop-shadow-[0_2.5px_3.5px_rgba(0,0,120,0.3)]">
            {/* Base */}
            <path d="M25 85 L75 85 L70 75 L30 75 Z" fill="#b0c4de" stroke="#1d4ed8" strokeWidth="3" />
            {/* Body Armour */}
            <path d="M35 75 L65 75 L60 45 L40 45 Z" fill="#d9e2ec" stroke="#1d4ed8" strokeWidth="3" />
            {/* Blue Sash */}
            <rect x="38" y="52" width="24" height="8" rx="2" fill="#2563eb" />
            {/* Soldier Helmet */}
            <circle cx="50" cy="35" r="14" fill="#9fb3c8" stroke="#1d4ed8" strokeWidth="3" />
            <path d="M47 21 L53 21 L56 12 L50 7 L44 12 Z" fill="#ef4444" /> {/* Red plume */}
            <path d="M42 35 L58 35 M50 21 L50 49" stroke="#1d4ed8" strokeWidth="2" /> {/* Visor cross */}
            {/* Iron buckler shield */}
            <circle cx="50" cy="62" r="11" fill="#627d98" stroke="#ffffff" strokeWidth="1.5" />
            <circle cx="50" cy="62" r="3" fill="#ffffff" />
          </svg>
        );
      case 'b':
        // Bishop: Ranger / Archer with Longbow
        return (
          <svg viewBox="0 0 100 100" fill="none" className="w-full h-full drop-shadow-[0_2.5px_3.5px_rgba(0,0,120,0.3)]">
            <path d="M22 88 L78 88 L72 78 L28 78 Z" fill="#627d98" stroke="#1947e5" strokeWidth="3" />
            {/* Ranger Hood / Cloak */}
            <path d="M32 78 C32 45 42 38 50 20 C58 38 68 45 68 78 Z" fill="#0c4a25" stroke="#1947e5" strokeWidth="3" />
            {/* Face outline within hood */}
            <circle cx="50" cy="42" r="9" fill="#ffd8a8" />
            {/* Longbow weapon */}
            <path d="M72 30 C74 50 74 62 72 82" stroke="#d97706" strokeWidth="3.5" strokeLinecap="round" />
            <line x1="72" y1="30" x2="72" y2="82" stroke="#60a5fa" strokeWidth="1.2" /> {/* Blue Bowstring */}
            {/* Arrow notched */}
            <line x1="45" y1="56" x2="76" y2="56" stroke="#94a3b8" strokeWidth="2.5" />
            <polygon points="76,53 82,56 76,59" fill="#9fb3c8" />
            <path d="M40 54 L44 56 L40 58" stroke="#ef4444" strokeWidth="1.5" />
          </svg>
        );
      case 'n':
        // Knight: Spear Bearer (Spear Lancer)
        return (
          <svg viewBox="0 0 100 100" fill="none" className="w-full h-full drop-shadow-[0_2.5px_3.5px_rgba(0,0,120,0.3)]">
            <path d="M20 86 L80 86 L74 76 L26 76 Z" fill="#486581" stroke="#2563eb" strokeWidth="3" />
            {/* Chainmail body */}
            <path d="M30 76 C30 50 35 44 46 25 L54 25 C65 44 70 50 70 76 Z" fill="#bcccdc" stroke="#2563eb" strokeWidth="3" />
            <circle cx="50" cy="36" r="10" fill="#ffd8a8" />
            {/* Chainmail helmet */}
            <path d="M40 36 C40 25 60 25 60 36 Z" fill="#627d98" stroke="#2563eb" strokeWidth="2.5" />
            {/* Golden long Spear */}
            <line x1="24" y1="12" x2="24" y2="82" stroke="#eab308" strokeWidth="4.2" strokeLinecap="round" />
            <polygon points="20,12 24,1 28,12" fill="#3b82f6" stroke="#ffffff" strokeWidth="1" />
          </svg>
        );
      case 'r':
        // Rook: Heavy Cleric holding Massive War Hammer
        return (
          <svg viewBox="0 0 100 100" fill="none" className="w-full h-full drop-shadow-[0_2.5px_3.5px_rgba(0,0,120,0.3)]">
            {/* Large stone castle-like base representation */}
            <path d="M16 88 L84 88 L78 65 L22 65 Z" fill="#334e68" stroke="#1d4ed8" strokeWidth="3.2" />
            <rect x="25" y="44" width="50" height="21" fill="#486581" stroke="#1d4ed8" strokeWidth="3" />
            {/* Castle crenellations */}
            <rect x="25" y="32" width="12" height="12" fill="#334e68" stroke="#1d4ed8" strokeWidth="3" />
            <rect x="44" y="32" width="12" height="12" fill="#334e68" stroke="#1d4ed8" strokeWidth="3" />
            <rect x="63" y="32" width="12" height="12" fill="#334e68" stroke="#1d4ed8" strokeWidth="3" />
            {/* Massive Double-Sided Stone Warhammer */}
            <rect x="47" y="10" width="6" height="34" fill="#627d98" stroke="#1d4ed8" strokeWidth="2" />
            <rect x="36" y="14" width="28" height="12" fill="#e2e8f0" stroke="#1d4ed8" strokeWidth="2.5" rx="2" />
            <line x1="50" y1="14" x2="50" y2="26" stroke="#1d4ed8" strokeWidth="2" />
          </svg>
        );
      case 'q':
        // Queen: Royal Medieval Queen Crown
        return (
          <svg viewBox="0 0 100 100" fill="none" className="w-full h-full drop-shadow-[0_4px_6px_rgba(0,0,120,0.35)]">
            <path d="M15 88 L85 88 L78 74 L22 74 Z" fill="#ffd8a8" stroke="#1d4ed8" strokeWidth="3.5" />
            {/* Royal Dress bodice */}
            <path d="M26 74 C26 40 38 42 50 34 C62 42 74 40 74 74 Z" fill="#1e3a8a" stroke="#1d4ed8" strokeWidth="3" />
            {/* Golden corset trim */}
            <path d="M43 74 L50 56 L57 74" stroke="#eab308" strokeWidth="3" fill="none" />
            {/* Elegant Golden tiara crown with red central ruby */}
            <path d="M32 34 L38 18 L50 28 L62 18 L68 34 Z" fill="#eab308" stroke="#1d4ed8" strokeWidth="3" />
            <circle cx="50" cy="28" r="4.5" fill="#ef4444" stroke="#ffffff" strokeWidth="1" />
            <circle cx="38" cy="18" r="2.5" fill="#ffffff" />
            <circle cx="62" cy="18" r="2.5" fill="#ffffff" />
          </svg>
        );
      case 'k':
        // King: Medieval Emperor with majestic central cross crown
        return (
          <svg viewBox="0 0 100 100" fill="none" className="w-full h-full drop-shadow-[0_4px_6px_rgba(0,0,120,0.35)]">
            <path d="M12 88 L88 88 L80 72 L20 72 Z" fill="#ffd8a8" stroke="#1d4ed8" strokeWidth="3.5" />
            {/* Regal Golden Robe body */}
            <path d="M24 72 C24 35 34 35 50 30 C66 35 76 35 76 72 Z" fill="#7f1d1d" stroke="#1d4ed8" strokeWidth="3" />
            {/* King golden chain lace */}
            <circle cx="50" cy="52" r="5" fill="#eab308" stroke="#1d4ed8" strokeWidth="1.5" />
            {/* Majestic solid Gold crown */}
            <path d="M26 30 L34 10 L50 20 L66 10 L74 30 Z" fill="#eab308" stroke="#1d4ed8" strokeWidth="3.5" />
            {/* Golden cross centerpiece crown */}
            <line x1="50" y1="2" x2="50" y2="15" stroke="#eab308" strokeWidth="4.5" strokeLinecap="round" />
            <line x1="44" y1="6" x2="56" y2="6" stroke="#eab308" strokeWidth="4.5" strokeLinecap="round" />
          </svg>
        );
      default:
        return <div className="text-blue-500 font-bold">W</div>;
    }
  } else {
    // --- BLACK FORCE: VIKING THEME ---
    switch (type.toLowerCase()) {
      case 'p':
        // Pawn: Warrior Viking with Horned helmet & axe
        return (
          <svg viewBox="0 0 100 100" fill="none" className="w-full h-full drop-shadow-[0_2.5px_3.5px_rgba(180,50,0,0.4)]">
            <path d="M25 85 L75 85 L70 75 L30 75 Z" fill="#a0522d" stroke="#ea580c" strokeWidth="3" />
            {/* Leather Fur body armour */}
            <path d="M35 75 L65 75 L62 46 L38 46 Z" fill="#582f0e" stroke="#ea580c" strokeWidth="3" />
            {/* Round metal rivet helm */}
            <circle cx="50" cy="38" r="13" fill="#64748b" stroke="#ea580c" strokeWidth="3" />
            {/* Horns on helmet */}
            <path d="M38 34 C30 25 32 18 35 15 C36 18 41 26 41 33" fill="#ffffff" stroke="#ea580c" strokeWidth="2.2" />
            <path d="M62 34 C70 25 68 18 65 15 C64 18 59 26 59 33" fill="#ffffff" stroke="#ea580c" strokeWidth="2.2" />
            {/* Hand axe weapon */}
            <line x1="74" y1="50" x2="74" y2="80" stroke="#475569" strokeWidth="3.5" />
            <path d="M74 50 C74 42 66 45 61 48 L64 54 C70 54 74 50 74 50" fill="#cbd5e1" stroke="#ea580c" strokeWidth="1.5" />
          </svg>
        );
      case 'b':
        // Bishop: Shield Maiden with circular woven wood shield
        return (
          <svg viewBox="0 0 100 100" fill="none" className="w-full h-full drop-shadow-[0_2.5px_3.5px_rgba(180,50,0,0.4)]">
            <path d="M22 88 L78 88 L72 78 L28 78 Z" fill="#4d2c18" stroke="#e11d48" strokeWidth="3" />
            {/* Red Maiden cloak */}
            <path d="M32 78 C32 46 40 38 50 20 C60 38 68 46 68 78 Z" fill="#991b1b" stroke="#ea580c" strokeWidth="3" />
            <circle cx="50" cy="42" r="9" fill="#ffd8a8" />
            {/* Massive Circular Painted Wood Viking Shield */}
            <circle cx="50" cy="62" r="16" fill="#ca8a04" stroke="#451a03" strokeWidth="3" />
            {/* Star-burst paint on shield */}
            <path d="M34 62 L66 62 M50 46 L50 78 M38 50 L62 74 M38 74 L62 50" stroke="#fef08a" strokeWidth="1.8" />
            <circle cx="50" cy="62" r="4.5" fill="#ffffff" stroke="#451a03" strokeWidth="1.5" />
          </svg>
        );
      case 'n':
        // Knight: Skald (Viking bard) with wooden ancient lyre/harp
        return (
          <svg viewBox="0 0 100 100" fill="none" className="w-full h-full drop-shadow-[0_2.5px_3.5px_rgba(180,50,0,0.4)]">
            <path d="M20 86 L80 86 L74 76 L26 76 Z" fill="#4a5568" stroke="#ea580c" strokeWidth="3" />
            {/* Skald travel vestments */}
            <path d="M30 76 C30 50 35 44 46 25 L54 25 C65 44 70 50 70 76 Z" fill="#1e3a5f" stroke="#ea580c" strokeWidth="3" />
            <circle cx="50" cy="36" r="10" fill="#ffd8a8" />
            {/* Styled Viking curly lyre / wooden harp */}
            <path d="M18 20 C18 42 22 55 30 55 C38 55 42 42 42 20" stroke="#b45309" strokeWidth="4.5" strokeLinecap="round" />
            <line x1="24" y1="20" x2="24" y2="52" stroke="#fbbf24" strokeWidth="1.2" />
            <line x1="30" y1="20" x2="30" y2="55" stroke="#fbbf24" strokeWidth="1.2" />
            <line x1="36" y1="20" x2="36" y2="52" stroke="#fbbf24" strokeWidth="1.2" />
          </svg>
        );
      case 'r':
        // Rook: Viking Berserker wielding dual battle axes
        return (
          <svg viewBox="0 0 100 100" fill="none" className="w-full h-full drop-shadow-[0_3px_5px_rgba(180,50,0,0.5)]">
            <rect x="25" y="70" width="50" height="15" fill="#4d2008" stroke="#ca8a04" strokeWidth="3" rx="1" />
            {/* Berserker bear skin cloak */}
            <path d="M22 70 C22 36 34 32 50 32 C66 32 78 36 78 70 Z" fill="#7c2d12" stroke="#ea580c" strokeWidth="3.2" />
            {/* Furious red eyes */}
            <circle cx="44" cy="46" r="3" fill="#f43f5e" />
            <circle cx="56" cy="46" r="3" fill="#f43f5e" />
            {/* Golden Crossed battle axes */}
            <line x1="20" y1="18" x2="80" y2="78" stroke="#ca8a04" strokeWidth="3.5" />
            <line x1="80" y1="18" x2="20" y2="78" stroke="#ca8a04" strokeWidth="3.5" />
            {/* Ax blades stylized */}
            <path d="M26 24 C14 20 18 10 30 18 Z" fill="#cbd5e1" stroke="#ea580c" strokeWidth="1" />
            <path d="M74 24 C86 20 82 10 70 18 Z" fill="#cbd5e1" stroke="#ea580c" strokeWidth="1" />
          </svg>
        );
      case 'q':
        // Queen: Viking Shield Queen Chief
        return (
          <svg viewBox="0 0 100 100" fill="none" className="w-full h-full drop-shadow-[0_4px_6px_rgba(180,50,0,0.45)]">
            <path d="M15 88 L85 88 L78 74 L22 74 Z" fill="#ffd8a8" stroke="#ea580c" strokeWidth="3.5" />
            {/* Braided Norse dress */}
            <path d="M26 74 C26 40 38 42 50 34 C62 42 74 40 74 74 Z" fill="#047857" stroke="#ea580c" strokeWidth="3" />
            {/* Braided silver locks */}
            <path d="M30 46 C27 54 27 68 30 74" stroke="#e2e8f0" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M70 46 C73 54 73 68 70 74" stroke="#e2e8f0" strokeWidth="3.5" strokeLinecap="round" />
            {/* Viking runic styled tiara with crown nodes */}
            <path d="M32 34 L38 22 L50 28 L62 22 L68 34 Z" fill="#ca8a04" stroke="#ea580c" strokeWidth="3" />
            <circle cx="50" cy="22" r="2.5" fill="#f43f5e" />
          </svg>
        );
      case 'k':
        // King: Viking Supreme Chief with raven-winged helm
        return (
          <svg viewBox="0 0 100 100" fill="none" className="w-full h-full drop-shadow-[0_4px_6px_rgba(180,50,0,0.45)]">
            <path d="M12 88 L88 88 L80 72 L20 72 Z" fill="#ffd8a8" stroke="#ea580c" strokeWidth="3.5" />
            {/* Chief heavy armor with gold belt */}
            <path d="M24 72 C24 35 34 35 50 30 C66 35 76 35 76 72 Z" fill="#450a0a" stroke="#ea580c" strokeWidth="3" />
            <rect x="38" y="66" width="24" height="6" fill="#ca8a04" />
            {/* Steel Helm with side Raven Wings */}
            <path d="M36 32 C36 14 64 14 64 32 Z" fill="#475569" stroke="#ea580c" strokeWidth="3" />
            {/* Raven wings left and right */}
            <path d="M36 32 C24 24 22 10 26 2 L32 18 Z" fill="#1e293b" stroke="#ea580c" strokeWidth="2" />
            <path d="M64 32 C76 24 78 10 74 2 L68 18 Z" fill="#1e293b" stroke="#ea580c" strokeWidth="2" />
          </svg>
        );
      default:
        return <div className="text-amber-500 font-bold">V</div>;
    }
  }
}
