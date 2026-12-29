import { useState, ChangeEvent } from 'react';
import { X, Download, Upload, RotateCcw, Check, FileCode, Sliders } from 'lucide-react';
import { GameConfig } from '../types';
import defaultConfig from '../defaultConfig.json';

interface ConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: GameConfig;
  onSaveConfig: (newConfig: GameConfig) => void;
}

export function ConfigModal({ isOpen, onClose, config, onSaveConfig }: ConfigModalProps) {
  const [activeTab, setActiveTab] = useState<'visual' | 'json'>('visual');
  const [jsonText, setJsonText] = useState(() => JSON.stringify(config, null, 2));
  const [jsonError, setJsonError] = useState<string | null>(null);

  // Form states
  const [matchDuration, setMatchDuration] = useState(config.matchDurationSeconds);
  const [difficulty, setDifficulty] = useState(config.difficulty);
  const [gamePace, setGamePace] = useState(config.gamePace || 'normal');
  const [thinkingAssist, setThinkingAssist] = useState(config.thinkingAssist !== false);
  const [playerTeamName, setPlayerTeamName] = useState(config.playerTeam.name);
  const [cpuTeamName, setCpuTeamName] = useState(config.cpuTeam.name);
  const [playerColor, setPlayerColor] = useState(config.playerTeam.color);
  const [cpuColor, setCpuColor] = useState(config.cpuTeam.color);

  if (!isOpen) return null;

  const handleSaveVisual = () => {
    const updated: GameConfig = {
      ...config,
      matchDurationSeconds: matchDuration,
      difficulty,
      gamePace,
      thinkingAssist,
      playerTeam: {
        ...config.playerTeam,
        name: playerTeamName,
        color: playerColor,
      },
      cpuTeam: {
        ...config.cpuTeam,
        name: cpuTeamName,
        color: cpuColor,
      },
    };
    onSaveConfig(updated);
    setJsonText(JSON.stringify(updated, null, 2));
    onClose();
  };

  const handleSaveJson = () => {
    try {
      const parsed = JSON.parse(jsonText);
      onSaveConfig(parsed);
      setJsonError(null);
      onClose();
    } catch (err: unknown) {
      setJsonError((err as Error).message);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rugby_game_config.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);
        setJsonText(text);
        onSaveConfig(parsed);
        setJsonError(null);
      } catch (err: unknown) {
        setJsonError(`JSON読み込み失敗: ${(err as Error).message}`);
      }
    };
    reader.readAsText(file);
  };

  const handleResetDefaults = () => {
    const def = defaultConfig as GameConfig;
    onSaveConfig(def);
    setJsonText(JSON.stringify(def, null, 2));
    setMatchDuration(def.matchDurationSeconds);
    setDifficulty(def.difficulty);
    setGamePace(def.gamePace || 'normal');
    setThinkingAssist(def.thinkingAssist !== false);
    setPlayerTeamName(def.playerTeam.name);
    setCpuTeamName(def.cpuTeam.name);
    setPlayerColor(def.playerTeam.color);
    setCpuColor(def.cpuTeam.color);
    setJsonError(null);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        id="config-modal"
        className="bg-neutral-900 border border-neutral-700/80 rounded-2xl max-w-2xl w-full p-6 shadow-2xl relative max-h-[90vh] flex flex-col text-white"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-neutral-800">
          <div className="flex items-center gap-3">
            <h3 className="text-xl font-black text-white">ゲーム設定 ＆ JSONデータ管理</h3>
            <div className="flex bg-neutral-800 p-0.5 rounded-lg text-xs font-semibold">
              <button
                onClick={() => setActiveTab('visual')}
                className={`px-3 py-1 rounded-md transition cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'visual' ? 'bg-emerald-600 text-white shadow' : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>簡易設定</span>
              </button>
              <button
                onClick={() => setActiveTab('json')}
                className={`px-3 py-1 rounded-md transition cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'json' ? 'bg-emerald-600 text-white shadow' : 'text-neutral-400 hover:text-white'
                }`}
              >
                <FileCode className="w-3.5 h-3.5" />
                <span>JSON直接編集</span>
              </button>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto my-4 py-1">
          {activeTab === 'visual' ? (
            <div className="space-y-4">
              {/* Match Duration & Difficulty */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-neutral-950/60 p-4 rounded-xl border border-neutral-800">
                  <label className="block text-xs font-semibold text-neutral-400 mb-1">
                    試合時間 (秒)
                  </label>
                  <input
                    type="number"
                    value={matchDuration}
                    onChange={(e) => setMatchDuration(Number(e.target.value))}
                    min={30}
                    max={600}
                    step={30}
                    className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-lg text-white font-mono text-sm focus:outline-none focus:border-emerald-500"
                  />
                  <span className="text-[11px] text-neutral-500 mt-1 block">
                    約 {Math.floor(matchDuration / 60)} 分 {matchDuration % 60} 秒
                  </span>
                </div>

                <div className="bg-neutral-950/60 p-4 rounded-xl border border-neutral-800">
                  <label className="block text-xs font-semibold text-neutral-400 mb-1">
                    CPU 難易度
                  </label>
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as 'easy' | 'normal' | 'hard')}
                    className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-lg text-white text-sm focus:outline-none focus:border-emerald-500"
                  >
                    <option value="easy">Easy (初級: ラック押し合いが容易)</option>
                    <option value="normal">Normal (標準: バランスの取れた7人制)</option>
                    <option value="hard">Hard (上級: 素早いディフェンスと強いラック)</option>
                  </select>
                </div>
              </div>

              {/* Game Pace & Tactical Thinking Assist */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-neutral-950/60 p-4 rounded-xl border border-neutral-800">
                  <label className="block text-xs font-semibold text-neutral-400 mb-1">
                    展開スピード (ゲームペース)
                  </label>
                  <select
                    value={gamePace}
                    onChange={(e) => setGamePace(e.target.value as 'slow' | 'normal' | 'fast')}
                    className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-lg text-white text-sm focus:outline-none focus:border-emerald-500 font-medium"
                  >
                    <option value="slow">ゆったり (思考重視 0.62x - 考える余裕あり)</option>
                    <option value="normal">標準 (0.78x - 適度な戦術判断ペース)</option>
                    <option value="fast">ハイスピード (1.0x - スピーディーな展開)</option>
                  </select>
                  <span className="text-[11px] text-neutral-400 mt-1 block">
                    全体の展開速度をゆっくりにして、パス先やランの進路をじっくり判断できます。
                  </span>
                </div>

                <div className="bg-neutral-950/60 p-4 rounded-xl border border-neutral-800 flex flex-col justify-between">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-400 mb-1">
                      思考アシスト (敵接近時スロー)
                    </label>
                    <label className="flex items-center gap-2 mt-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={thinkingAssist}
                        onChange={(e) => setThinkingAssist(e.target.checked)}
                        className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 bg-neutral-900 border-neutral-700"
                      />
                      <span className="text-xs font-bold text-white">
                        {thinkingAssist ? '有効 (敵接近時に自動スロー)' : '無効'}
                      </span>
                    </label>
                  </div>
                  <span className="text-[11px] text-neutral-400 mt-2 block">
                    ボール保持時にタックラーが急接近すると自動でスローになり、ワンタッチパスやキック、ハンドオフを落ち着いて選択できます。
                  </span>
                </div>
              </div>

              {/* Team Settings */}
              <div className="grid grid-cols-2 gap-4">
                {/* Player Team */}
                <div className="bg-neutral-950/60 p-4 rounded-xl border border-neutral-800 space-y-3">
                  <span className="text-xs font-bold text-emerald-400">自チーム設定 (Player)</span>
                  <div>
                    <label className="block text-[11px] text-neutral-400 mb-1">チーム名</label>
                    <input
                      type="text"
                      value={playerTeamName}
                      onChange={(e) => setPlayerTeamName(e.target.value)}
                      className="w-full px-3 py-1.5 bg-neutral-900 border border-neutral-700 rounded-lg text-white text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="text-[11px] text-neutral-400">ジャージ色:</label>
                    <input
                      type="color"
                      value={playerColor}
                      onChange={(e) => setPlayerColor(e.target.value)}
                      className="w-8 h-8 rounded border-none bg-transparent cursor-pointer"
                    />
                    <span className="text-xs font-mono text-neutral-300">{playerColor}</span>
                  </div>
                </div>

                {/* CPU Team */}
                <div className="bg-neutral-950/60 p-4 rounded-xl border border-neutral-800 space-y-3">
                  <span className="text-xs font-bold text-rose-400">敵チーム設定 (CPU)</span>
                  <div>
                    <label className="block text-[11px] text-neutral-400 mb-1">チーム名</label>
                    <input
                      type="text"
                      value={cpuTeamName}
                      onChange={(e) => setCpuTeamName(e.target.value)}
                      className="w-full px-3 py-1.5 bg-neutral-900 border border-neutral-700 rounded-lg text-white text-sm focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="text-[11px] text-neutral-400">ジャージ色:</label>
                    <input
                      type="color"
                      value={cpuColor}
                      onChange={(e) => setCpuColor(e.target.value)}
                      className="w-8 h-8 rounded border-none bg-transparent cursor-pointer"
                    />
                    <span className="text-xs font-mono text-neutral-300">{cpuColor}</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col h-full space-y-2">
              <div className="flex items-center justify-between text-xs text-neutral-400">
                <span>JSONファイルの内容を直接編集できます（選手能力値・ピッチサイズ等）</span>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1 px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-md transition cursor-pointer text-xs">
                    <Upload className="w-3.5 h-3.5" />
                    <span>JSONインポート</span>
                    <input
                      type="file"
                      accept=".json"
                      onChange={handleImportJson}
                      className="hidden"
                    />
                  </label>
                  <button
                    onClick={handleExportJson}
                    className="flex items-center gap-1 px-2.5 py-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-md transition cursor-pointer text-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>JSONエクスポート</span>
                  </button>
                </div>
              </div>

              {jsonError && (
                <div className="bg-rose-950/60 border border-rose-800 p-2.5 rounded-lg text-rose-300 text-xs font-mono">
                  {jsonError}
                </div>
              )}

              <textarea
                value={jsonText}
                onChange={(e) => {
                  setJsonText(e.target.value);
                  setJsonError(null);
                }}
                className="w-full h-80 bg-neutral-950 font-mono text-xs text-emerald-300 p-3 rounded-xl border border-neutral-800 focus:outline-none focus:border-emerald-500 leading-relaxed resize-none"
                spellCheck={false}
              />
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-4 border-t border-neutral-800">
          <button
            onClick={handleResetDefaults}
            className="flex items-center gap-1.5 px-3 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl transition cursor-pointer text-xs font-semibold"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>初期設定(JSON)に戻す</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-xl transition cursor-pointer text-xs font-semibold"
            >
              キャンセル
            </button>
            <button
              onClick={activeTab === 'visual' ? handleSaveVisual : handleSaveJson}
              className="flex items-center gap-1.5 px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl transition cursor-pointer text-xs font-bold shadow-lg shadow-emerald-900/40"
            >
              <Check className="w-4 h-4" />
              <span>設定を保存して反映</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
