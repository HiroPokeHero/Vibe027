import {
  X,
  Move,
  Compass,
  Zap,
  Repeat,
  ShieldAlert,
  Crosshair,
  Trophy
} from 'lucide-react';

interface ControlsGuideProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ControlsGuide({ isOpen, onClose }: ControlsGuideProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        id="controls-guide-modal"
        className="bg-neutral-900 border border-neutral-700/80 rounded-2xl max-w-xl w-full p-6 shadow-2xl relative max-h-[85vh] overflow-y-auto text-white"
      >
        <div className="flex items-center justify-between pb-4 border-b border-neutral-800">
          <div className="flex items-center gap-2.5">
            <Compass className="w-6 h-6 text-emerald-400" />
            <h3 className="text-xl font-black text-white">
              7人制ラグビー（横スクロール視点）操作ガイド
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls Grid */}
        <div className="grid grid-cols-1 gap-3.5 my-4">
          {/* Tactical Thinking Time & Action Queuing Banner */}
          <div className="bg-gradient-to-r from-amber-950/50 via-emerald-950/50 to-blue-950/50 p-3.5 rounded-xl border border-amber-500/50 flex items-start gap-3">
            <Zap className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
            <div>
              <div className="font-bold text-amber-300 text-sm flex items-center gap-1.5">
                🧠 思考時間 ＆ アクション事前予約（連打不要で快適プレイ！）
              </div>
              <div className="text-[11px] text-neutral-300 mt-1 space-y-1 leading-relaxed">
                <p>
                  ・<strong className="text-emerald-300">思考アシスト (敵接近時スロー)</strong>: 敵タックラーが急接近すると画面が自動でスローになり、じっくり進路判断やパス先を選べます。
                </p>
                <p>
                  ・<strong className="text-amber-300">アクションの事前予約 (ワンタッチ実行)</strong>: パス受球前や密集時にあらかじめ <span className="font-mono text-white font-bold">[Q] / [E] / [Ctrl] / [Space]</span> を押しておくと、<strong>ボールを受け取った瞬間に自動でワンタッチパス・キック・ハンドオフを実行</strong>します！連打する必要は一切ありません。<span className="text-neutral-400 font-mono">[Esc]キー</span>で予約解除も可能です。
                </p>
                <p>
                  ・<strong className="text-blue-300">展開スピード切り替え</strong>: 画面下部または設定から「ゆったり(思考重視)」「標準」「ハイスピード」をいつでも切り替えられます。
                </p>
              </div>
            </div>
          </div>

          {/* Attack Direction & Pitch Perspective */}
          <div className="bg-emerald-950/40 p-3.5 rounded-xl border border-emerald-500/40 flex items-start gap-3">
            <Compass className="w-5 h-5 text-emerald-400 mt-0.5 shrink-0" />
            <div>
              <div className="font-bold text-emerald-300 text-sm flex items-center gap-1.5">
                進行方向（どちらが前か）と視点
              </div>
              <p className="text-[11px] text-neutral-300 mt-1 leading-relaxed">
                ・<strong className="text-white">視点</strong>: 奥行きのある横スクロール視点（カメラがボールに合わせて左右にスムーズにスクロールします）。<br />
                ・<strong className="text-amber-300">攻撃の前進方向</strong>: <strong className="text-amber-400">画面【右】（➔➔➔）</strong> が敵陣ゴールライン・トライゾーンです！<br />
                ・<strong className="text-neutral-400">自陣（守備）</strong>: 画面【左】（◀◀◀）が自陣インゴールです。
              </p>
            </div>
          </div>

          {/* Movement */}
          <div className="flex items-start gap-3 bg-neutral-950/60 p-3.5 rounded-xl border border-neutral-800">
            <Move className="w-5 h-5 text-emerald-400 mt-0.5 shrink-0" />
            <div>
              <div className="font-bold text-white text-sm flex items-center gap-1.5">
                画面に対する前後左右の直感移動
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded font-mono">
                  ↑ ↓ ← →
                </span>
                <span className="text-[10px] bg-neutral-800 text-neutral-300 px-1.5 py-0.5 rounded font-mono">
                  (または W/A/S/D)
                </span>
              </div>
              <div className="text-[11px] text-neutral-300 mt-1.5 space-y-1">
                <p>画面の見た目通りにそのまま移動できます：</p>
                <div className="grid grid-cols-2 gap-1.5 bg-neutral-900/80 p-2 rounded-lg text-[10px] font-mono">
                  <div className="text-emerald-300">【 → または D 】: 画面右（前進・敵陣へ突進）</div>
                  <div className="text-neutral-400">【 ← または A 】: 画面左（後退・自陣へ）</div>
                  <div className="text-blue-300">【 ↑ または W 】: 画面上（奥側のタッチライン）</div>
                  <div className="text-amber-300">【 ↓ または S 】: 画面下（手前側のタッチライン）</div>
                </div>
                <p className="text-neutral-400 text-[10px] mt-1">
                  ※操作中の選手（足元の黄色いリングと頭上の「YOU」マーク）を斜めにも自在に操作できます。
                </p>
              </div>
            </div>
          </div>

          {/* Dash */}
          <div className="flex items-start gap-3 bg-neutral-950/60 p-3.5 rounded-xl border border-neutral-800">
            <Zap className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
            <div>
              <div className="font-bold text-white text-sm flex items-center gap-1.5">
                ダッシュ / 加速
                <span className="text-[10px] bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded font-mono">
                  Shift
                </span>
              </div>
              <p className="text-[11px] text-neutral-400 mt-1">
                スタミナゲージを消費して爆発的に加速します。大外のスペースを一気に駆け抜けてトライラインへ独走できます。（歩行・通常ランでスタミナ回復）
              </p>
            </div>
          </div>

          {/* Pass */}
          <div className="flex items-start gap-3 bg-neutral-950/60 p-3.5 rounded-xl border border-neutral-800">
            <Repeat className="w-5 h-5 text-blue-400 mt-0.5 shrink-0" />
            <div>
              <div className="font-bold text-white text-sm flex items-center gap-1.5">
                パス (左右 & ワンタッチ予約 & マウスクリック)
              </div>
              <p className="text-[11px] text-neutral-400 mt-1">
                ・<strong className="text-blue-300 font-mono">Q</strong> : 奥側の味方へパス（受球前に押すとワンタッチ予約）<br />
                ・<strong className="text-blue-300 font-mono">E</strong> : 手前側の味方へパス（受球前に押すとワンタッチ予約）<br />
                ・<strong className="text-blue-300 font-mono">マウスクリック長押し</strong> : パス先の味方にターゲットサークルが表示され、クリックを離すとピンポイントパス！<br />
                ※ラグビールールに基づき、前方の味方にはパスできません（スローフォワード防止）。
              </p>
              <div className="mt-2 bg-gradient-to-r from-blue-950/60 to-purple-950/60 border border-blue-500/50 p-2.5 rounded-lg text-[11px] text-blue-100">
                <strong className="text-amber-300 text-xs flex items-center gap-1">
                  ⚡ 爽快！オフロードパス (Offload Pass)
                </strong>
                タックルを受けて完全に倒れるまでのコンマ数秒間、画面に
                <span className="text-amber-300 font-bold ml-1">「OFFLOAD CHANCE!」</span>
                が表示されます。この瞬間に素早く <strong className="text-white font-mono">Q</strong> または <strong className="text-white font-mono">E</strong>
                （またはクリック）を押すと、タックルを引きずりながら味方へ劇的なオフロードパスを繋げます！
              </div>
            </div>
          </div>

          {/* Tackle & Handoff */}
          <div className="flex items-start gap-3 bg-neutral-950/60 p-3.5 rounded-xl border border-neutral-800">
            <ShieldAlert className="w-5 h-5 text-rose-400 mt-0.5 shrink-0" />
            <div>
              <div className="font-bold text-white text-sm flex items-center gap-1.5">
                タックル (守備) ＆ ハンドオフ (攻撃)
                <span className="text-[10px] bg-rose-500/20 text-rose-300 px-1.5 py-0.5 rounded font-mono">
                  Space
                </span>
              </div>
              <div className="text-xs text-neutral-300 mt-0.5">
                突進スピード・接触角度（正面・側面・背後）により物理結果がリアルタイムに変化します！連打不要で、あらかじめSpaceを押して予約しておくことも可能です。
              </div>
              <ul className="text-[11px] text-neutral-400 mt-1.5 space-y-1 list-disc list-inside">
                <li><strong className="text-rose-300">弾き飛ばす (Handoff)</strong>: 攻撃時に敵接近でSpace（または事前予約）を押すと、強烈なハンドオフで相手を弾き飛ばして突破！</li>
                <li><strong className="text-rose-300">仰向けに倒す (Smash Tackle)</strong>: 守備時に高速ダッシュで正面からクリーンヒットすると、強烈なビッグタックルで相手を叩きつけます。</li>
                <li><strong className="text-rose-300">引きずられながら倒れる (Drag Down)</strong>: 側面や背後からのタックルでは、両者がもつれ合いながら前進してグラウンドへ倒れ込みます。</li>
              </ul>
            </div>
          </div>

          {/* Kick (Ctrl) */}
          <div className="flex items-start gap-3 bg-neutral-950/60 p-3.5 rounded-xl border border-neutral-800">
            <Crosshair className="w-5 h-5 text-purple-400 mt-0.5 shrink-0" />
            <div>
              <div className="font-bold text-white text-sm flex items-center gap-1.5">
                キック (パント / 陣地挽回 / ダイレクトキック予約)
                <span className="text-[10px] bg-purple-500/20 text-purple-300 px-1.5 py-0.5 rounded font-mono">
                  Ctrl (または K)
                </span>
              </div>
              <p className="text-[11px] text-neutral-400 mt-1.5">
                前方の敵ディフェンスラインの裏へボールを高く蹴り込みます。受球前にあらかじめCtrlを押しておくと、捕球と同時にダイレクトキックを自動発動できます。
              </p>
            </div>
          </div>

          {/* Ruck & Try */}
          <div className="flex items-start gap-3 bg-neutral-950/60 p-3.5 rounded-xl border border-neutral-800">
            <Trophy className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
            <div>
              <div className="font-bold text-white text-sm">ラック（密集戦・連打不要） ＆ トライ（得点）</div>
              <div className="text-[11px] text-neutral-300 mt-1.5 space-y-1.5">
                <div>
                  <strong className="text-amber-300">・ラック（Ruck）</strong>:
                  タックル成立時に地面に倒れ、両チームの選手が密集へ急行！
                  <span className="font-bold text-emerald-300 ml-1">【Spaceキーを長押し（※連打不要）】</span>
                  するだけで味方フォワード陣が前進して敵を押し込みます。また、
                  <span className="font-bold text-blue-300 ml-1">【Q または E キー】</span>
                  を押せば、押し合いを経ずに即座にハーフバックからクイック球出し（素早い展開）が可能です！
                </div>
                <div>
                  <strong className="text-amber-300">・トライ判定（5点）</strong>:
                  相手のインゴールエリア（画面右端ゴールポストの向こう側）内にボールを保持して接地（グラウンディング）すると、大歓声のトライ演出が発動！
                </div>
                <div>
                  <strong className="text-amber-300">・コンバージョンキック（+2点）</strong>:
                  トライ後にH型ゴールポストに向かってキック！左右に揺れる
                  <span className="text-emerald-300 font-bold ml-1">「角度ゲージ」</span>と
                  <span className="text-emerald-300 font-bold ml-1">「パワーゲージ」</span>をSpaceまたはクリックで止めてバーの上を通せば追加2点！
                </div>
              </div>
            </div>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full mt-2 py-2.5 bg-emerald-600 hover:bg-emerald-500 font-bold text-sm rounded-xl transition cursor-pointer"
        >
          理解した！ゲームに戻る
        </button>
      </div>
    </div>
  );
}
