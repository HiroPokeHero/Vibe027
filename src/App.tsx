/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { GameConfig, GameStateSnapshot } from './types';
import defaultConfig from './defaultConfig.json';
import { RugbyEngine } from './gameEngine';
import { soundSystem } from './audio';
import { ScoreBoard } from './components/ScoreBoard';
import { ConfigModal } from './components/ConfigModal';
import { ControlsGuide } from './components/ControlsGuide';

export default function App() {
  const [config, setConfig] = useState<GameConfig>(() => {
    const saved = localStorage.getItem('rugby_game_config');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        console.error('Failed to parse saved config', e);
      }
    }
    return defaultConfig as GameConfig;
  });

  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const [gameState, setGameState] = useState<GameStateSnapshot>({
    phase: 'kickoff',
    matchTimeRemaining: config.matchDurationSeconds,
    score: { player: 0, cpu: 0 },
    ballPossession: 'player',
    ballCarrierId: null,
    cameraY: 0,
    ruckProgress: 0.5,
    activeMessage: null,
    offloadActive: false,
    conversionState: null,
    playerStamina: 100,
    isPaused: false,
    winner: null,
    queuedAction: null,
    isBulletTime: false,
    gamePace: config.gamePace || 'normal',
    thinkingAssist: config.thinkingAssist !== false,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<RugbyEngine | null>(null);

  // Audio toggle
  const toggleAudio = () => {
    const next = !isMuted;
    setIsMuted(next);
    soundSystem.setMuted(next);
  };

  // Pace & Thinking Assist Handlers
  const handleSetPace = (pace: 'slow' | 'normal' | 'fast') => {
    const updated = { ...config, gamePace: pace };
    setConfig(updated);
    if (engineRef.current) engineRef.current.setGamePace(pace);
  };

  const handleToggleThinkingAssist = () => {
    const next = !(gameState.thinkingAssist ?? true);
    const updated = { ...config, thinkingAssist: next };
    setConfig(updated);
    if (engineRef.current) engineRef.current.setThinkingAssist(next);
  };

  const handleCancelQueuedAction = () => {
    if (engineRef.current) engineRef.current.cancelQueuedAction();
  };

  const handleQueueAction = (action: 'pass_far' | 'pass_near' | 'kick' | 'handoff') => {
    if (engineRef.current) engineRef.current.queueAction(action);
  };

  // Initialize and resize canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Set internal canvas resolution
    canvas.width = 1280;
    canvas.height = 760;

    const engine = new RugbyEngine(canvas, config, (snap) => {
      setGameState(snap);
    });
    engineRef.current = engine;
    engine.start();

    return () => {
      engine.stop();
    };
  }, [config]);

  // Handle Pause
  const togglePause = () => {
    if (engineRef.current) {
      engineRef.current.togglePause();
    }
  };

  // Restart match
  const restartMatch = () => {
    if (engineRef.current) {
      engineRef.current.resetMatch();
    }
  };

  // Save updated config
  const handleSaveConfig = (newConfig: GameConfig) => {
    setConfig(newConfig);
    localStorage.setItem('rugby_game_config', JSON.stringify(newConfig));
    if (engineRef.current) {
      engineRef.current.updateConfig(newConfig);
    }
  };

  return (
    <div className="relative w-full h-screen bg-neutral-950 flex flex-col items-center justify-center overflow-hidden select-none font-sans text-white">
      {/* Main Game Container */}
      <div className="relative w-full max-w-[1280px] h-full max-h-[820px] flex flex-col items-center justify-center p-2">
        {/* Canvas */}
        <canvas
          id="rugby-game-canvas"
          ref={canvasRef}
          className="w-full h-full shadow-2xl rounded-2xl cursor-crosshair border border-emerald-900/60 bg-emerald-950"
        />

        {/* Top Header & Scoreboard */}
        <ScoreBoard
          score={gameState.score}
          matchTime={gameState.matchTimeRemaining}
          possession={gameState.ballPossession}
          playerTeamName={config.playerTeam.name}
          cpuTeamName={config.cpuTeam.name}
          playerColor={config.playerTeam.color}
          cpuColor={config.cpuTeam.color}
          isPaused={gameState.isPaused}
          onTogglePause={togglePause}
          onOpenConfig={() => setIsConfigOpen(true)}
          onOpenGuide={() => setIsGuideOpen(true)}
          onRestart={restartMatch}
          isMuted={isMuted}
          onToggleMute={toggleAudio}
        />

        {/* In-Game Dynamic Alerts / Messages */}
        <AnimatePresence>
          {gameState.activeMessage && (
            <motion.div
              key={gameState.activeMessage}
              initial={{ opacity: 0, scale: 0.7, y: -20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 1.1, y: 15 }}
              className="absolute top-24 px-8 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-400 text-neutral-950 text-xl md:text-2xl font-black tracking-wider shadow-2xl backdrop-blur-md border-2 border-white pointer-events-none z-20 flex items-center gap-2"
            >
              <span>{gameState.activeMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* HUD: Stamina & Actions Assist Overlay (Bottom) */}
        <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between pointer-events-none z-10 gap-3">
          {/* Left: Player Stamina & Controls Quick Bar */}
          <div className="bg-neutral-900/90 backdrop-blur-md border border-neutral-700/70 p-3 rounded-xl flex flex-col gap-2 min-w-[290px] shadow-lg pointer-events-auto">
            <div className="flex items-center justify-between text-xs font-semibold text-neutral-300">
              <span className="flex items-center gap-1">
                <span>🏃</span> STAMINA
              </span>
              <span className="font-mono text-emerald-400">
                {Math.round(gameState.playerStamina)}%
              </span>
            </div>
            <div className="w-full bg-neutral-800 h-2 rounded-full overflow-hidden border border-neutral-700">
              <div
                className={`h-full transition-all duration-75 ${
                  gameState.playerStamina > 30 ? 'bg-emerald-500' : 'bg-rose-500'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, gameState.playerStamina))}%` }}
              />
            </div>

            {/* Queued Action Feedback */}
            {gameState.queuedAction && (
              <div className="flex items-center justify-between bg-amber-500/20 border border-amber-400/80 px-2 py-1 rounded text-amber-300 text-[11px] font-bold">
                <span className="flex items-center gap-1">
                  <span>📋 予約中:</span>
                  <span className="text-white font-mono">
                    {gameState.queuedAction === 'pass_far' && '[Q] 奥パス'}
                    {gameState.queuedAction === 'pass_near' && '[E] 手前パス'}
                    {gameState.queuedAction === 'kick' && '[Ctrl] キック'}
                    {gameState.queuedAction === 'handoff' && '[Space] ハンドオフ'}
                  </span>
                </span>
                <button
                  onClick={handleCancelQueuedAction}
                  className="px-1.5 py-0.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white rounded text-[10px] cursor-pointer"
                  title="予約を解除"
                >
                  解除 [Esc]
                </button>
              </div>
            )}

            <div className="flex flex-col gap-1.5 pt-1 border-t border-neutral-800 text-[11px] text-neutral-300 font-sans">
              <div className="flex items-center gap-1.5 text-emerald-400 font-bold">
                <span className="px-1.5 py-0.5 bg-emerald-950/80 border border-emerald-500/40 rounded text-[10px] font-mono">
                  [→ / D] 前進 (右攻め)
                </span>
                <span className="px-1.5 py-0.5 bg-neutral-800 rounded text-[10px] font-mono text-neutral-400">
                  [← / A] 後退
                </span>
                <span className="px-1.5 py-0.5 bg-neutral-800 rounded text-[10px] font-mono text-neutral-400">
                  [↑/↓] 奥・手前
                </span>
              </div>

              {/* Action Reservation Quick Buttons (Click or Key) */}
              <div className="flex items-center gap-1 text-[10px] font-mono">
                <span className="text-neutral-400 shrink-0">事前予約:</span>
                <button
                  onClick={() => handleQueueAction('pass_far')}
                  className={`px-1.5 py-0.5 rounded border transition cursor-pointer ${
                    gameState.queuedAction === 'pass_far'
                      ? 'bg-amber-500 text-black border-amber-400 font-bold'
                      : 'bg-neutral-800/80 hover:bg-neutral-700 text-neutral-300 border-neutral-700'
                  }`}
                  title="ボール受球時に奥側の味方へワンタッチパス"
                >
                  [Q] 奥パス
                </button>
                <button
                  onClick={() => handleQueueAction('pass_near')}
                  className={`px-1.5 py-0.5 rounded border transition cursor-pointer ${
                    gameState.queuedAction === 'pass_near'
                      ? 'bg-amber-500 text-black border-amber-400 font-bold'
                      : 'bg-neutral-800/80 hover:bg-neutral-700 text-neutral-300 border-neutral-700'
                  }`}
                  title="ボール受球時に手前側の味方へワンタッチパス"
                >
                  [E] 手前パス
                </button>
                <button
                  onClick={() => handleQueueAction('handoff')}
                  className={`px-1.5 py-0.5 rounded border transition cursor-pointer ${
                    gameState.queuedAction === 'handoff'
                      ? 'bg-amber-500 text-black border-amber-400 font-bold'
                      : 'bg-neutral-800/80 hover:bg-neutral-700 text-neutral-300 border-neutral-700'
                  }`}
                  title="敵接近時にハンドオフで弾き飛ばす"
                >
                  [Space] 弾く
                </button>
                <button
                  onClick={() => handleQueueAction('kick')}
                  className={`px-1.5 py-0.5 rounded border transition cursor-pointer ${
                    gameState.queuedAction === 'kick'
                      ? 'bg-amber-500 text-black border-amber-400 font-bold'
                      : 'bg-neutral-800/80 hover:bg-neutral-700 text-neutral-300 border-neutral-700'
                  }`}
                  title="受球時に即ダイレクトキック"
                >
                  [Ctrl] キック
                </button>
              </div>
            </div>
          </div>

          {/* Center: Prominent Offload Opportunity Alert */}
          <AnimatePresence>
            {gameState.offloadActive && (
              <motion.div
                initial={{ opacity: 0, scale: 0.85, y: 15 }}
                animate={{ opacity: 1, scale: 1.05, y: 0 }}
                exit={{ opacity: 0, scale: 0.85 }}
                className="bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-neutral-950 font-black px-7 py-3 rounded-2xl shadow-2xl border-2 border-white pointer-events-auto flex items-center gap-2 animate-bounce"
              >
                <span className="text-2xl">⚡</span>
                <span className="text-base tracking-wide">
                  OFFLOAD CHANCE! 今すぐ [Q] または [E] でオフロードパス！
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Center: Ruck Tug-of-War Gauge (Visible only during Ruck phase) */}
          {gameState.phase === 'ruck' && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-neutral-950/95 backdrop-blur-md border-2 border-amber-500 px-6 py-3.5 rounded-2xl flex flex-col items-center gap-1.5 shadow-2xl pointer-events-auto"
            >
              <div className="text-xs font-black tracking-widest text-amber-400 flex items-center gap-2">
                <span>RUCK CONTEST!</span>
                <span className="text-emerald-300 font-normal">
                  【SPACE長押しで押し込み / Q・Eでクイック球出し（連打不要）】
                </span>
              </div>
              <div className="w-80 h-4 bg-neutral-800 rounded-full overflow-hidden flex border border-neutral-600 relative">
                <div
                  className="h-full bg-emerald-500 transition-all duration-75"
                  style={{ width: `${gameState.ruckProgress * 100}%` }}
                />
                <div
                  className="h-full bg-rose-500 transition-all duration-75"
                  style={{ width: `${(1 - gameState.ruckProgress) * 100}%` }}
                />
                <div className="absolute left-1/2 top-0 bottom-0 w-1 bg-white -translate-x-1/2" />
              </div>
              <div className="flex justify-between w-full text-[10px] text-neutral-300 font-bold px-1">
                <span className="text-emerald-400">{config.playerTeam.name} (自陣)</span>
                <span className="text-rose-400">{config.cpuTeam.name} (敵陣)</span>
              </div>
            </motion.div>
          )}

          {/* Center: Conversion Kick Mini-Game UI */}
          {gameState.phase === 'conversion' && gameState.conversionState && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-neutral-950/95 backdrop-blur-md border-2 border-emerald-400 px-6 py-4 rounded-2xl flex flex-col items-center gap-2 shadow-2xl pointer-events-auto"
            >
              <div className="text-sm font-black tracking-wider text-emerald-400 flex items-center gap-1.5">
                <span>🎯</span> CONVERSION KICK (+2 点)
              </div>
              <div className="text-xs text-neutral-300">
                {!gameState.conversionState.angleLocked
                  ? '【SPACE または クリック】でキック角度（中央）を決定！'
                  : !gameState.conversionState.powerLocked
                  ? '【SPACE または クリック】でパワー（緑ゾーン）を決定！'
                  : 'KICKING FLIGHT...'}
              </div>

              {/* Angle / Power meter bar */}
              <div className="w-72 h-4 bg-neutral-800 rounded-full overflow-hidden border border-neutral-600 relative">
                {!gameState.conversionState.angleLocked ? (
                  <>
                    <div className="absolute left-[40%] w-[20%] top-0 bottom-0 bg-emerald-500/40" />
                    <div
                      className="absolute top-0 bottom-0 w-2 bg-amber-400 -translate-x-1/2 rounded"
                      style={{ left: `${gameState.conversionState.angleMeter * 100}%` }}
                    />
                  </>
                ) : (
                  <>
                    <div className="absolute left-[65%] w-[25%] top-0 bottom-0 bg-emerald-500/40" />
                    <div
                      className="h-full bg-amber-400 transition-all duration-75"
                      style={{ width: `${gameState.conversionState.powerMeter * 100}%` }}
                    />
                  </>
                )}
              </div>

              <div className="text-[11px] text-neutral-400">
                風速: {gameState.conversionState.wind > 0 ? `右へ +${gameState.conversionState.wind.toFixed(1)}` : `左へ ${gameState.conversionState.wind.toFixed(1)}`} m/s
              </div>
            </motion.div>
          )}

          {/* Right: Tactical Speed & Thinking Assist Quick Controls */}
          <div className="bg-neutral-900/90 backdrop-blur-md border border-neutral-700/70 p-3 rounded-xl flex flex-col gap-2 min-w-[220px] shadow-lg pointer-events-auto">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-neutral-400">戦術テンポ調整</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">
                7人制サイドビュー
              </span>
            </div>

            {/* Game Pace Selector */}
            <div className="flex items-center gap-1 bg-neutral-950/80 p-0.5 rounded-lg border border-neutral-800">
              <button
                onClick={() => handleSetPace('slow')}
                className={`flex-1 py-1 rounded text-[10px] font-bold transition cursor-pointer ${
                  (gameState.gamePace || config.gamePace) === 'slow'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-neutral-400 hover:text-white'
                }`}
                title="展開をゆっくりにし、考える時間を確保"
              >
                ゆったり
              </button>
              <button
                onClick={() => handleSetPace('normal')}
                className={`flex-1 py-1 rounded text-[10px] font-bold transition cursor-pointer ${
                  (gameState.gamePace || config.gamePace) === 'normal'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-neutral-400 hover:text-white'
                }`}
                title="標準ペース"
              >
                標準
              </button>
              <button
                onClick={() => handleSetPace('fast')}
                className={`flex-1 py-1 rounded text-[10px] font-bold transition cursor-pointer ${
                  (gameState.gamePace || config.gamePace) === 'fast'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-neutral-400 hover:text-white'
                }`}
                title="ハイスピード"
              >
                速い
              </button>
            </div>

            {/* Thinking Assist Toggle */}
            <button
              onClick={handleToggleThinkingAssist}
              className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                (gameState.thinkingAssist ?? config.thinkingAssist !== false)
                  ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/50'
                  : 'bg-neutral-800/80 text-neutral-400 border-neutral-700'
              }`}
              title="敵接近時に自動でスローになり戦術判断をアシスト"
            >
              <span className="flex items-center gap-1">
                <span>🧠</span> 思考アシスト(スロー)
              </span>
              <span className="text-[10px] font-mono uppercase">
                {(gameState.thinkingAssist ?? config.thinkingAssist !== false) ? 'ON' : 'OFF'}
              </span>
            </button>

            <div className="text-[10px] text-neutral-400 flex items-center justify-between pt-0.5 border-t border-neutral-800">
              <span>ボール保持:</span>
              <span className="font-bold text-white">
                {gameState.ballPossession === 'player' ? config.playerTeam.name : config.cpuTeam.name}
              </span>
            </div>
          </div>
        </div>

        {/* Pause Overlay */}
        {gameState.isPaused && gameState.phase !== 'game_over' && (
          <div className="absolute inset-0 bg-black/65 backdrop-blur-sm flex flex-col items-center justify-center z-30">
            <div className="bg-neutral-900 border border-neutral-700 p-8 rounded-2xl max-w-sm w-full text-center shadow-2xl">
              <h2 className="text-2xl font-black text-white mb-2">PAUSED</h2>
              <p className="text-sm text-neutral-400 mb-6">試合を一時停止しています</p>
              <div className="flex flex-col gap-3">
                <button
                  id="resume-btn"
                  onClick={togglePause}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 font-bold rounded-xl transition cursor-pointer"
                >
                  試合を再開する (P)
                </button>
                <button
                  id="open-guide-btn"
                  onClick={() => setIsGuideOpen(true)}
                  className="w-full py-2.5 bg-neutral-800 hover:bg-neutral-700 font-semibold rounded-xl transition cursor-pointer text-sm"
                >
                  操作方法を確認
                </button>
                <button
                  id="open-config-btn"
                  onClick={() => setIsConfigOpen(true)}
                  className="w-full py-2.5 bg-neutral-800 hover:bg-neutral-700 font-semibold rounded-xl transition cursor-pointer text-sm"
                >
                  ゲーム設定 (JSON)
                </button>
                <button
                  id="restart-match-btn"
                  onClick={restartMatch}
                  className="w-full py-2.5 bg-rose-900/60 hover:bg-rose-800/80 text-rose-300 font-semibold rounded-xl transition cursor-pointer text-sm"
                >
                  最初からやり直す
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Game Over Modal */}
        {gameState.phase === 'game_over' && (
          <div className="absolute inset-0 bg-black/80 backdrop-blur-md flex flex-col items-center justify-center z-40">
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="bg-neutral-900 border-2 border-emerald-500 p-8 rounded-3xl max-w-md w-full text-center shadow-2xl"
            >
              <div className="text-sm font-bold uppercase tracking-widest text-emerald-400 mb-1">
                FULL TIME (ノーサイド)
              </div>
              <h2 className="text-3xl font-black text-white mb-4">
                {gameState.score.player > gameState.score.cpu
                  ? '🏆 VICTORY!'
                  : gameState.score.player < gameState.score.cpu
                  ? 'DEFEAT'
                  : 'DRAW MATCH'}
              </h2>

              {/* Score Display */}
              <div className="flex items-center justify-center gap-6 my-6 p-4 bg-neutral-950/80 rounded-2xl border border-neutral-800">
                <div className="flex flex-col items-center">
                  <span className="text-xs text-neutral-400 font-semibold">{config.playerTeam.name}</span>
                  <span className="text-4xl font-black text-emerald-400">{gameState.score.player}</span>
                </div>
                <span className="text-2xl font-bold text-neutral-600">-</span>
                <div className="flex flex-col items-center">
                  <span className="text-xs text-neutral-400 font-semibold">{config.cpuTeam.name}</span>
                  <span className="text-4xl font-black text-rose-400">{gameState.score.cpu}</span>
                </div>
              </div>

              <div className="flex flex-col gap-3 mt-6">
                <button
                  id="play-again-btn"
                  onClick={restartMatch}
                  className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 font-black text-lg rounded-xl transition cursor-pointer shadow-lg shadow-emerald-900/40"
                >
                  もう一度プレイする
                </button>
                <button
                  id="adjust-settings-btn"
                  onClick={() => setIsConfigOpen(true)}
                  className="w-full py-2.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-semibold rounded-xl transition cursor-pointer text-sm"
                >
                  設定（スピード・チーム名・難易度）を変更
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </div>

      {/* Modals */}
      <ConfigModal
        isOpen={isConfigOpen}
        onClose={() => setIsConfigOpen(false)}
        config={config}
        onSaveConfig={handleSaveConfig}
      />

      <ControlsGuide
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
      />
    </div>
  );
}
