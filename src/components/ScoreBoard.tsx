import { Volume2, VolumeX, Pause, Play, RotateCcw, HelpCircle, Settings } from 'lucide-react';
import { TeamType } from '../types';

interface ScoreBoardProps {
  score: { player: number; cpu: number };
  matchTime: number;
  possession: TeamType;
  playerTeamName: string;
  cpuTeamName: string;
  playerColor: string;
  cpuColor: string;
  isPaused: boolean;
  onTogglePause: () => void;
  onOpenConfig: () => void;
  onOpenGuide: () => void;
  onRestart: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
}

export function ScoreBoard({
  score,
  matchTime,
  possession,
  playerTeamName,
  cpuTeamName,
  playerColor,
  cpuColor,
  isPaused,
  onTogglePause,
  onOpenConfig,
  onOpenGuide,
  onRestart,
  isMuted,
  onToggleMute,
}: ScoreBoardProps) {
  const formatTime = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <header className="absolute top-3 left-4 right-4 z-10 flex items-center justify-between pointer-events-none">
      {/* Left: Quick Control Icons */}
      <div className="flex items-center gap-2 pointer-events-auto bg-neutral-900/80 backdrop-blur-md px-3 py-2 rounded-xl border border-neutral-700/60 shadow-lg">
        <button
          id="guide-button"
          onClick={onOpenGuide}
          className="p-1.5 text-neutral-300 hover:text-white hover:bg-neutral-800 rounded-lg transition cursor-pointer flex items-center gap-1 text-xs font-semibold"
          title="操作ガイド"
        >
          <HelpCircle className="w-4 h-4 text-emerald-400" />
          <span className="hidden sm:inline">操作方法</span>
        </button>

        <button
          id="config-button"
          onClick={onOpenConfig}
          className="p-1.5 text-neutral-300 hover:text-white hover:bg-neutral-800 rounded-lg transition cursor-pointer flex items-center gap-1 text-xs font-semibold"
          title="設定 (JSON)"
        >
          <Settings className="w-4 h-4 text-amber-400" />
          <span className="hidden sm:inline">設定</span>
        </button>

        <button
          id="sound-button"
          onClick={onToggleMute}
          className="p-1.5 text-neutral-300 hover:text-white hover:bg-neutral-800 rounded-lg transition cursor-pointer"
          title={isMuted ? 'サウンドON' : 'サウンドOFF'}
        >
          {isMuted ? (
            <VolumeX className="w-4 h-4 text-rose-400" />
          ) : (
            <Volume2 className="w-4 h-4 text-emerald-400" />
          )}
        </button>
      </div>

      {/* Center: Main Scoreboard + Attack Direction Indicator */}
      <div className="flex flex-col items-center gap-1.5 pointer-events-auto">
        <div className="bg-neutral-900/90 backdrop-blur-md px-6 py-2 rounded-2xl border border-neutral-700/80 shadow-2xl flex items-center gap-5">
          {/* Player Team */}
          <div className="flex items-center gap-2.5">
            <div
              className="w-3.5 h-3.5 rounded-full ring-2 ring-white/20 shadow"
              style={{ backgroundColor: playerColor }}
            />
            <span className="text-sm font-bold text-neutral-100 max-w-[130px] truncate">
              {playerTeamName}
            </span>
            <span className="text-2xl font-black text-white font-mono">{score.player}</span>
          </div>

          {/* Center Clock & Possession */}
          <div className="flex flex-col items-center px-3 border-x border-neutral-700/80">
            <div className="text-lg font-black text-amber-400 font-mono tracking-wider">
              {formatTime(matchTime)}
            </div>
            <div className="flex items-center gap-1 text-[10px] uppercase font-bold text-neutral-400">
              <span>🏉</span>
              <span className={possession === 'player' ? 'text-emerald-400' : 'text-rose-400'}>
                {possession === 'player' ? '自ボール' : '敵ボール'}
              </span>
            </div>
          </div>

          {/* CPU Team */}
          <div className="flex items-center gap-2.5">
            <span className="text-2xl font-black text-white font-mono">{score.cpu}</span>
            <span className="text-sm font-bold text-neutral-100 max-w-[130px] truncate">
              {cpuTeamName}
            </span>
            <div
              className="w-3.5 h-3.5 rounded-full ring-2 ring-white/20 shadow"
              style={{ backgroundColor: cpuColor }}
            />
          </div>
        </div>

        {/* Clear Direction Indicator: Forward is Right */}
        <div className="bg-neutral-950/80 backdrop-blur-sm border border-emerald-500/50 px-4 py-1 rounded-full text-[11px] font-bold text-emerald-300 flex items-center gap-2 shadow-md">
          <span className="text-neutral-400 font-normal">◀ 自陣(守備)</span>
          <span className="text-neutral-500">|</span>
          <span className="flex items-center gap-1 text-amber-300 font-extrabold animate-pulse">
            <span>進行方向:</span>
            <span>【右へ前進アタック】 ➔➔➔</span>
          </span>
          <span className="text-neutral-500">|</span>
          <span className="text-emerald-400">敵陣トライライン(右端) ▶</span>
        </div>
      </div>

      {/* Right: Match Controls */}
      <div className="flex items-center gap-2 pointer-events-auto bg-neutral-900/80 backdrop-blur-md px-3 py-2 rounded-xl border border-neutral-700/60 shadow-lg">
        <button
          id="pause-button"
          onClick={onTogglePause}
          className="p-1.5 text-neutral-300 hover:text-white hover:bg-neutral-800 rounded-lg transition cursor-pointer flex items-center gap-1 text-xs font-semibold"
          title={isPaused ? '再開 (P)' : '一時停止 (P)'}
        >
          {isPaused ? (
            <>
              <Play className="w-4 h-4 text-emerald-400" />
              <span className="hidden sm:inline">再開</span>
            </>
          ) : (
            <>
              <Pause className="w-4 h-4 text-amber-400" />
              <span className="hidden sm:inline">ポーズ</span>
            </>
          )}
        </button>

        <button
          id="restart-button"
          onClick={onRestart}
          className="p-1.5 text-neutral-300 hover:text-rose-400 hover:bg-neutral-800 rounded-lg transition cursor-pointer"
          title="最初からやり直す"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
