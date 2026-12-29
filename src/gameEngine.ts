import {
  GameConfig,
  GameStateSnapshot,
  PlayerEntity,
  BallEntity,
  TackleEvent,
  RuckState,
  ConversionKickState,
  KeyState,
  Particle,
  TeamType,
  PlayerConfig
} from './types';
import { soundSystem } from './audio';
import { worldToScreenSide, screenToWorldSide, getDepthSortKey } from './perspective';

export class RugbyEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private config: GameConfig;
  private onStateUpdate: (snapshot: GameStateSnapshot) => void;

  // Entities
  private players: PlayerEntity[] = [];
  private ball: BallEntity;
  private tackleEvent: TackleEvent | null = null;
  private ruckState: RuckState;
  private conversionState: ConversionKickState | null = null;
  private particles: Particle[] = [];

  // Match State
  private matchTimeRemaining: number;
  private score = { player: 0, cpu: 0 };
  private phase: GameStateSnapshot['phase'] = 'kickoff';
  private possession: TeamType = 'player';
  private isPaused = false;
  private activeMessage: string | null = null;
  private messageTimer = 0;
  private celebrationTimer = 0;

  // Tactical Pace & Action Queuing
  private queuedAction: 'pass_far' | 'pass_near' | 'kick' | 'handoff' | null = null;
  private queuedActionTimer = 0;
  private isBulletTime = false;
  private ruckPushTimer = 0;

  // Horizontal Side-Scrolling Camera (Follows ball X along pitch)
  private cameraX = 0;

  // Animation Loop
  private animationFrameId: number | null = null;
  private lastTimestamp = 0;

  // Input
  private keys: KeyState = {
    ArrowUp: false,
    ArrowDown: false,
    ArrowLeft: false,
    ArrowRight: false,
    KeyW: false,
    KeyA: false,
    KeyS: false,
    KeyD: false,
    ShiftLeft: false,
    ShiftRight: false,
    KeyQ: false,
    KeyE: false,
    Space: false,
    ControlLeft: false,
    ControlRight: false,
    KeyK: false,
    KeyP: false,
    mouseDown: false,
    mouseWorldX: 0,
    mouseWorldY: 0,
    mouseScreenX: 0,
    mouseScreenY: 0,
    mouseHoldTime: 0,
    targetPassPlayerId: null,
    targetPassProgress: 0,
  };

  private boundHandleKeyDown: (e: KeyboardEvent) => void;
  private boundHandleKeyUp: (e: KeyboardEvent) => void;
  private boundHandleMouseDown: (e: MouseEvent) => void;
  private boundHandleMouseMove: (e: MouseEvent) => void;
  private boundHandleMouseUp: (e: MouseEvent) => void;
  private boundHandleContextMenu: (e: MouseEvent) => void;

  constructor(
    canvas: HTMLCanvasElement,
    config: GameConfig,
    onStateUpdate: (snapshot: GameStateSnapshot) => void
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not get 2D canvas context');
    this.ctx = ctx;
    this.config = config;
    this.onStateUpdate = onStateUpdate;

    this.matchTimeRemaining = config.matchDurationSeconds;

    this.ball = {
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      carrierId: null,
      isPassed: false,
      isKicked: false,
      targetPlayerId: null,
      spin: 0,
    };

    this.ruckState = {
      x: 0,
      y: 0,
      playerTeamStrength: 1,
      cpuTeamStrength: 1,
      progress: 0.5,
      timer: 0,
      active: false,
    };

    this.boundHandleKeyDown = this.handleKeyDown.bind(this);
    this.boundHandleKeyUp = this.handleKeyUp.bind(this);
    this.boundHandleMouseDown = this.handleMouseDown.bind(this);
    this.boundHandleMouseMove = this.handleMouseMove.bind(this);
    this.boundHandleMouseUp = this.handleMouseUp.bind(this);
    this.boundHandleContextMenu = (e) => e.preventDefault();

    this.initPlayers();
    this.setupKickoff('player');
    this.attachEvents();
  }

  private initPlayers() {
    this.players = [];

    // Horizontal 7s Formation:
    // X is horizontal (Attack to the RIGHT +X)
    // Y is vertical depth (-Y is Far/Up, +Y is Near/Down)
    const playerFormation = [
      { x: -50, y: -90 }, // 1: Prop Far
      { x: -30, y: 0 },   // 2: Hooker Center
      { x: -50, y: 90 },  // 3: Prop Near
      { x: -110, y: -20 },// 4: Scrum-half
      { x: -150, y: 40 }, // 5: Fly-half
      { x: -210, y: -160 },// 6: Wing Far
      { x: -230, y: 140 },// 7: Fullback Near
    ];

    const cpuFormation = [
      { x: 50, y: -90 },  // 1: Prop Far
      { x: 30, y: 0 },    // 2: Hooker Center
      { x: 50, y: 90 },   // 3: Prop Near
      { x: 110, y: 20 },  // 4: Scrum-half
      { x: 150, y: -40 }, // 5: Fly-half
      { x: 210, y: 160 }, // 6: Wing Near
      { x: 230, y: -140 },// 7: Fullback Far
    ];

    // Player Team (attacks to the RIGHT +X)
    this.config.playerTeam.players.slice(0, 7).forEach((pCfg: PlayerConfig, idx: number) => {
      const form = playerFormation[idx] || { x: -80, y: 0 };
      this.players.push({
        id: pCfg.id,
        team: 'player',
        number: pCfg.number,
        name: pCfg.name,
        x: form.x,
        y: form.y,
        vx: 0,
        vy: 0,
        facingAngle: 0, // Facing RIGHT (+X: Attack!)
        speed: pCfg.speed,
        power: pCfg.power,
        tackleSkill: pCfg.tackleSkill,
        passSkill: pCfg.passSkill,
        stamina: 100,
        isDashing: false,
        isUserControlled: idx === 3, // Start as Scrum-half/Fly-half
        state: 'running',
        fallTimer: 0,
        tackleCooldown: 0,
        handoffCooldown: 0,
        diveTimer: 0,
        tackledByPlayerId: null,
        fallAngle: 0,
        roleHomeX: form.x,
        roleHomeY: form.y,
      });
    });

    // CPU Team (attacks to the LEFT -X)
    this.config.cpuTeam.players.slice(0, 7).forEach((cCfg: PlayerConfig, idx: number) => {
      const form = cpuFormation[idx] || { x: 80, y: 0 };
      this.players.push({
        id: cCfg.id,
        team: 'cpu',
        number: cCfg.number,
        name: cCfg.name,
        x: form.x,
        y: form.y,
        vx: 0,
        vy: 0,
        facingAngle: Math.PI, // Facing LEFT (-X)
        speed: cCfg.speed,
        power: cCfg.power,
        tackleSkill: cCfg.tackleSkill,
        passSkill: cCfg.passSkill,
        stamina: 100,
        isDashing: false,
        isUserControlled: false,
        state: 'running',
        fallTimer: 0,
        tackleCooldown: 0,
        handoffCooldown: 0,
        diveTimer: 0,
        tackledByPlayerId: null,
        fallAngle: 0,
        roleHomeX: form.x,
        roleHomeY: form.y,
      });
    });
  }

  public setupKickoff(kickingTeam: TeamType) {
    this.phase = 'kickoff';
    this.possession = kickingTeam;
    this.tackleEvent = null;
    this.ruckState.active = false;
    this.conversionState = null;

    // Reset ball to center spot (0, 0)
    this.ball.x = 0;
    this.ball.y = 0;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.isPassed = false;
    this.ball.isKicked = false;
    this.ball.targetPlayerId = null;

    // Reposition teams
    this.players.forEach((p) => {
      p.state = 'running';
      p.vx = 0;
      p.vy = 0;
      p.fallTimer = 0;
      p.tackledByPlayerId = null;

      if (p.team === 'player') {
        p.x = Math.min(-20, p.roleHomeX);
        p.y = p.roleHomeY;
        p.facingAngle = 0; // Facing RIGHT
      } else {
        p.x = Math.max(20, p.roleHomeX);
        p.y = p.roleHomeY;
        p.facingAngle = Math.PI; // Facing LEFT
      }
    });

    if (kickingTeam === 'player') {
      const kicker = this.players.find((p) => p.team === 'player' && p.number === 5) || this.players[0];
      kicker.x = -15;
      kicker.y = 0;
      this.ball.carrierId = kicker.id;
      this.selectUserPlayer(kicker.id);
      this.showMessage('KICKOFF! ➔ [→] 右キーで前進突破、Q/Eでパス！', 3.0);
    } else {
      const cpuKicker = this.players.find((p) => p.team === 'cpu' && p.number === 5) || this.players[7];
      cpuKicker.x = 15;
      cpuKicker.y = 0;
      this.ball.carrierId = cpuKicker.id;
      this.selectNearestPlayerToBall();
      this.showMessage('CPU KICKOFF! 左側を守り、ディフェンスせよ！', 3.0);
    }

    soundSystem.playWhistle(false);
  }

  private selectUserPlayer(id: string) {
    this.players.forEach((p) => {
      p.isUserControlled = p.id === id;
    });
  }

  private selectNearestPlayerToBall() {
    const userTeamPlayers = this.players.filter((p) => p.team === 'player' && p.state === 'running');
    if (userTeamPlayers.length === 0) return;

    let nearest = userTeamPlayers[0];
    let minDist = Infinity;
    userTeamPlayers.forEach((p) => {
      const d = Math.hypot(p.x - this.ball.x, p.y - this.ball.y);
      if (d < minDist) {
        minDist = d;
        nearest = p;
      }
    });
    this.selectUserPlayer(nearest.id);
  }

  public showMessage(text: string, duration = 2.0) {
    this.activeMessage = text;
    this.messageTimer = duration;
  }

  // Events
  private attachEvents() {
    window.addEventListener('keydown', this.boundHandleKeyDown);
    window.addEventListener('keyup', this.boundHandleKeyUp);
    this.canvas.addEventListener('mousedown', this.boundHandleMouseDown);
    this.canvas.addEventListener('mousemove', this.boundHandleMouseMove);
    window.addEventListener('mouseup', this.boundHandleMouseUp);
    this.canvas.addEventListener('contextmenu', this.boundHandleContextMenu);
  }

  private detachEvents() {
    window.removeEventListener('keydown', this.boundHandleKeyDown);
    window.removeEventListener('keyup', this.boundHandleKeyUp);
    this.canvas.removeEventListener('mousedown', this.boundHandleMouseDown);
    this.canvas.removeEventListener('mousemove', this.boundHandleMouseMove);
    window.removeEventListener('mouseup', this.boundHandleMouseUp);
    this.canvas.removeEventListener('contextmenu', this.boundHandleContextMenu);
  }

  private handleKeyDown(e: KeyboardEvent) {
    if (e.repeat && e.code !== 'Space') return;

    if (e.code === 'Escape') {
      if (this.queuedAction) {
        this.queuedAction = null;
        this.queuedActionTimer = 0;
        this.showMessage('予約を解除しました', 1.0);
        return;
      }
    }

    if (e.code === 'KeyP') {
      this.togglePause();
      return;
    }

    if (this.keys.hasOwnProperty(e.code)) {
      (this.keys as unknown as Record<string, boolean>)[e.code] = true;
    }

    // Pass: Q = Far/Up side pass, E = Near/Down side pass
    if (e.code === 'KeyQ') {
      this.triggerPass('far');
    } else if (e.code === 'KeyE') {
      this.triggerPass('near');
    }

    // Space: Handoff / Tackle / Ruck push
    if (e.code === 'Space') {
      this.handleSpacePress();
    }

    // Kick: Ctrl or KeyK
    if (e.code === 'ControlLeft' || e.code === 'ControlRight' || e.code === 'KeyK') {
      this.triggerPuntKick();
    }
  }

  private handleKeyUp(e: KeyboardEvent) {
    if (this.keys.hasOwnProperty(e.code)) {
      (this.keys as unknown as Record<string, boolean>)[e.code] = false;
    }
  }

  private handleMouseDown(e: MouseEvent) {
    if (e.button !== 0) return;
    this.keys.mouseDown = true;
    this.keys.mouseHoldTime = 0;
    this.updateMouseWorldPos(e);

    if (this.phase === 'conversion') {
      this.advanceConversionKick();
    }
  }

  private handleMouseMove(e: MouseEvent) {
    this.updateMouseWorldPos(e);
  }

  private handleMouseUp(e: MouseEvent) {
    if (e.button !== 0) return;
    this.keys.mouseDown = false;

    if (this.keys.targetPassPlayerId) {
      this.executeTargetedPass(this.keys.targetPassPlayerId);
      this.keys.targetPassPlayerId = null;
    } else if (this.phase === 'ruck') {
      this.handleRuckPush();
    }
    this.keys.mouseHoldTime = 0;
  }

  private updateMouseWorldPos(e: MouseEvent) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = (e.clientX - rect.left) * (this.canvas.width / rect.width);
    const sy = (e.clientY - rect.top) * (this.canvas.height / rect.height);
    this.keys.mouseScreenX = sx;
    this.keys.mouseScreenY = sy;

    const world = screenToWorldSide(
      sx,
      sy,
      this.cameraX,
      this.canvas.width,
      this.canvas.height,
      this.config.pitch.width
    );
    this.keys.mouseWorldX = world.x;
    this.keys.mouseWorldY = world.y;
  }

  private handleSpacePress() {
    if (this.phase === 'conversion') {
      this.advanceConversionKick();
      return;
    }

    if (this.phase === 'ruck') {
      this.handleRuckPush();
      return;
    }

    const carrier = this.getBallCarrier();
    const userPlayer = this.players.find((p) => p.isUserControlled);

    if (carrier && carrier.team === 'player' && carrier.id === userPlayer?.id) {
      const opps = this.players.filter(
        (p) => p.team !== carrier.team && p.state === 'running' && Math.hypot(p.x - carrier.x, p.y - carrier.y) < 70
      );
      if (opps.length > 0) {
        this.attemptHandoff(carrier);
      } else {
        // Pre-buffer handoff action so it automatically executes when opponent approaches
        const isAlready = this.queuedAction === 'handoff';
        if (isAlready) {
          this.queuedAction = null;
          this.queuedActionTimer = 0;
          this.showMessage('ハンドオフ予約解除', 1.0);
        } else {
          this.queuedAction = 'handoff';
          this.queuedActionTimer = 2.0;
          this.showMessage('🛡️ ハンドオフ予約 [Space] (敵接触時に自動発動・連打不要)', 1.5);
        }
      }
    } else if (userPlayer && (!carrier || carrier.team === 'cpu')) {
      this.attemptDiveTackle(userPlayer);
    } else if (!carrier && this.ball.isPassed) {
      // Ball in flight: queue handoff for immediate post-catch readiness
      this.queuedAction = 'handoff';
      this.queuedActionTimer = 2.5;
      this.showMessage('🛡️ 受球後ハンドオフ予約 [Space]', 1.5);
    }
  }

  private handleRuckPush() {
    if (!this.ruckState.active) return;
    this.ruckState.progress = Math.min(1.0, this.ruckState.progress + 0.08);
    soundSystem.playTackle('drag');
    this.createImpactParticles(this.ruckState.x, this.ruckState.y, '#f59e0b', 5);
  }

  // PASSING: Q = Far (奥側 Y<carrier.Y), E = Near (手前側 Y>carrier.Y)
  private triggerPass(direction: 'far' | 'near') {
    // 1. If currently in Ruck: Quick Recycle Ball out without contest!
    if (this.phase === 'ruck' && this.ruckState.active) {
      this.executeRuckQuickPass(direction);
      return;
    }

    // 2. Check offload pass window during tackle
    if (this.tackleEvent && this.tackleEvent.offloadWindowTimer > 0) {
      const runner = this.players.find((p) => p.id === this.tackleEvent?.runnerId);
      if (runner && runner.team === 'player') {
        this.executeOffloadPass(runner, direction);
        return;
      }
    }

    const carrier = this.getBallCarrier();

    // 3. Pre-buffer action if ball is in flight or carrier is not yet ready
    if (!carrier || carrier.team !== 'player' || carrier.state !== 'running') {
      const targetAction = direction === 'far' ? 'pass_far' : 'pass_near';
      if (this.queuedAction === targetAction) {
        this.queuedAction = null;
        this.queuedActionTimer = 0;
        this.showMessage('パス予約解除', 1.0);
      } else {
        this.queuedAction = targetAction;
        this.queuedActionTimer = 2.5;
        this.showMessage(
          direction === 'far'
            ? '📋 予約中: [Q] 奥パス (受球時に自動ワンタッチパス)'
            : '📋 予約中: [E] 手前パス (受球時に自動ワンタッチパス)',
          1.8
        );
      }
      return;
    }

    // 4. Rugby pass rule: Pass must be backward or level relative to attack direction (+X).
    const teammates = this.players.filter(
      (p) =>
        p.team === 'player' &&
        p.id !== carrier.id &&
        p.state === 'running' &&
        p.x <= carrier.x + 20
    );

    if (teammates.length === 0) {
      // Teammates are currently ahead or forming up. Queue it so it triggers as soon as someone is backward!
      const targetAction = direction === 'far' ? 'pass_far' : 'pass_near';
      this.queuedAction = targetAction;
      this.queuedActionTimer = 2.0;
      this.showMessage(
        direction === 'far'
          ? '📋 予約中: [Q] 奥パス (味方が後方に位置取り次第パス)'
          : '📋 予約中: [E] 手前パス (味方が後方に位置取り次第パス)',
        1.5
      );
      return;
    }

    // Direction filter: far = y < carrier.y, near = y > carrier.y
    let candidates = teammates.filter((p) =>
      direction === 'far' ? p.y < carrier.y : p.y > carrier.y
    );

    if (candidates.length === 0) {
      candidates = teammates;
    }

    // Pick closest backward candidate
    let target = candidates[0];
    let minDist = Infinity;
    candidates.forEach((c) => {
      const d = Math.hypot(c.x - carrier.x, c.y - carrier.y);
      if (d < minDist) {
        minDist = d;
        target = c;
      }
    });

    this.executePassTo(carrier, target);
  }

  // RUCK QUICK PASS (Instant release, no mashing required!)
  private executeRuckQuickPass(direction: 'far' | 'near') {
    if (!this.ruckState.active) return;
    this.ruckState.active = false;
    this.phase = 'open_play';

    const halfback =
      this.players.find((p) => p.team === 'player' && p.number === 4) ||
      this.players.find((p) => p.team === 'player');
    if (!halfback) return;

    halfback.x = this.ruckState.x - 15;
    halfback.y = this.ruckState.y;
    this.ball.carrierId = halfback.id;
    this.possession = 'player';
    this.selectUserPlayer(halfback.id);

    soundSystem.playWhistle(false);
    this.showMessage(
      direction === 'far' ? '⚡ クイック球出し！奥サイドへ素早く展開！' : '⚡ クイック球出し！手前サイドへ素早く展開！',
      1.6
    );

    // Pass directly to the chosen direction
    this.triggerPass(direction);
  }

  private executePassTo(carrier: PlayerEntity, target: PlayerEntity) {
    this.ball.carrierId = null;
    this.ball.x = carrier.x;
    this.ball.y = carrier.y;
    this.ball.z = 16;
    this.ball.isPassed = true;
    this.ball.isKicked = false;
    this.ball.targetPlayerId = target.id;

    // Lead pass velocity
    const leadTime = 0.42;
    const targetX = target.x + target.vx * leadTime;
    const targetY = target.y + target.vy * leadTime;

    const dx = targetX - carrier.x;
    const dy = targetY - carrier.y;
    const dist = Math.hypot(dx, dy);
    const passSpeed = Math.max(300, Math.min(520, dist / leadTime));

    this.ball.vx = (dx / (dist || 1)) * passSpeed;
    this.ball.vy = (dy / (dist || 1)) * passSpeed;
    this.ball.vz = 40;

    soundSystem.playPass();
    this.selectUserPlayer(target.id);
  }

  private executeOffloadPass(runner: PlayerEntity, direction: 'far' | 'near') {
    const teammates = this.players.filter(
      (p) => p.team === runner.team && p.id !== runner.id && p.state === 'running'
    );
    if (teammates.length === 0) return;

    let target = teammates[0];
    let minDist = Infinity;
    teammates.forEach((t) => {
      const d = Math.hypot(t.x - runner.x, t.y - runner.y);
      const isDir = direction === 'far' ? t.y <= runner.y : t.y >= runner.y;
      if (isDir && d < minDist) {
        minDist = d;
        target = t;
      }
    });

    this.tackleEvent = null;
    runner.state = 'on_ground';
    runner.fallTimer = 0.8;

    this.ball.carrierId = null;
    this.ball.x = runner.x;
    this.ball.y = runner.y;
    this.ball.z = 10;
    this.ball.isPassed = true;
    this.ball.targetPlayerId = target.id;

    const dx = target.x - runner.x;
    const dy = target.y - runner.y;
    const dist = Math.hypot(dx, dy);

    this.ball.vx = (dx / (dist || 1)) * 340;
    this.ball.vy = (dy / (dist || 1)) * 340;
    this.ball.vz = 35;

    soundSystem.playPass();
    this.showMessage('⚡ OFFLOAD PASS 成功！繋がった！', 1.5);
    this.selectUserPlayer(target.id);
  }

  private executeTargetedPass(targetId: string) {
    const carrier = this.getBallCarrier();
    if (!carrier || carrier.team !== 'player') return;
    const target = this.players.find((p) => p.id === targetId);
    if (!target) return;

    // Check forward pass (+X is forward)
    if (target.x > carrier.x + 20) {
      this.showMessage('前方パスは反則です！(Forward Pass)', 1.2);
      return;
    }

    this.executePassTo(carrier, target);
  }

  // PUNT KICK (Kicks towards the RIGHT +X)
  private triggerPuntKick() {
    const carrier = this.getBallCarrier();
    if (!carrier || carrier.team !== 'player' || carrier.state !== 'running') {
      const isAlready = this.queuedAction === 'kick';
      if (isAlready) {
        this.queuedAction = null;
        this.queuedActionTimer = 0;
        this.showMessage('キック予約解除', 1.0);
      } else {
        this.queuedAction = 'kick';
        this.queuedActionTimer = 2.5;
        this.showMessage('📋 予約中: ダイレクトキック [Ctrl] (受球時に即キック)', 1.8);
      }
      return;
    }

    this.ball.carrierId = null;
    this.ball.x = carrier.x;
    this.ball.y = carrier.y;
    this.ball.z = 15;
    this.ball.isKicked = true;
    this.ball.isPassed = false;
    this.ball.targetPlayerId = null;

    // Kick towards opponent goal line (+X)
    const kickPower = 480;
    this.ball.vx = kickPower;
    this.ball.vy = Math.sin(carrier.facingAngle) * 50;
    this.ball.vz = 230; // High arc

    soundSystem.playKick();
    this.showMessage('PUNT KICK! 右奥スペースへ！俊足でチェイスせよ！', 2.0);
  }

  // HANDOFF (Attack)
  private attemptHandoff(runner: PlayerEntity) {
    if (runner.handoffCooldown > 0) return;

    const opps = this.players.filter(
      (p) => p.team !== runner.team && p.state === 'running' && Math.hypot(p.x - runner.x, p.y - runner.y) < 70
    );

    if (opps.length > 0) {
      const opp = opps[0];
      const successProb = (runner.power / (runner.power + opp.power)) * 1.35;
      if (Math.random() < successProb) {
        opp.state = 'on_ground';
        opp.fallTimer = 1.0;
        opp.vx = (opp.x - runner.x) * 4;
        opp.vy = (opp.y - runner.y) * 4;

        runner.handoffCooldown = 1.5;
        soundSystem.playTackle('handoff');
        this.showMessage('💥 HANDOFF! 相手を弾き飛ばした！', 1.5);
        this.createImpactParticles(opp.x, opp.y, '#e11d48', 12);
      } else {
        this.executeTackle(opp, runner);
      }
    }
  }

  // DIVE TACKLE (Defense)
  private attemptDiveTackle(defender: PlayerEntity) {
    if (defender.tackleCooldown > 0) return;
    defender.tackleCooldown = 1.2;
    defender.diveTimer = 0.35;

    const diveSpeed = defender.speed * 1.8;
    defender.vx = Math.cos(defender.facingAngle) * diveSpeed;
    defender.vy = Math.sin(defender.facingAngle) * diveSpeed;

    soundSystem.playTackle('drag');
  }

  // TACKLE PHYSICS
  private checkTackleCollisions() {
    const carrier = this.getBallCarrier();
    if (!carrier || carrier.state !== 'running') return;

    const opponents = this.players.filter(
      (p) => p.team !== carrier.team && p.state === 'running'
    );

    for (const opp of opponents) {
      const dx = carrier.x - opp.x;
      const dy = carrier.y - opp.y;
      const dist = Math.hypot(dx, dy);

      if (dist < 26) {
        this.executeTackle(opp, carrier);
        break;
      }
    }
  }

  private executeTackle(tackler: PlayerEntity, runner: PlayerEntity) {
    const relVx = tackler.vx - runner.vx;
    const relVy = tackler.vy - runner.vy;
    const impactSpeed = Math.hypot(relVx, relVy);

    const runnerSpeed = Math.hypot(runner.vx, runner.vy) || 1;
    const tacklerSpeed = Math.hypot(tackler.vx, tackler.vy) || 1;
    const dot = (runner.vx * tackler.vx + runner.vy * tackler.vy) / (runnerSpeed * tacklerSpeed);

    let tackleType: TackleEvent['type'] = 'drag';

    if (dot < -0.5 && impactSpeed > 260) {
      // SMASH (相手を仰向けに倒す)
      tackleType = 'smash';
      runner.state = 'tackled_falling';
      runner.fallTimer = 0.85;
      runner.tackledByPlayerId = tackler.id;
      runner.fallAngle = Math.atan2(runner.vy, runner.vx) + Math.PI;

      tackler.state = 'tackled_falling';
      tackler.fallTimer = 0.85;

      soundSystem.playTackle('smash');
      this.showMessage('🔥 BIG SMASH TACKLE! 仰向けに倒した！', 1.8);
      this.createImpactParticles(runner.x, runner.y, '#f59e0b', 20);
    } else {
      // DRAG DOWN (引きずられながら倒れる)
      tackleType = 'drag';
      runner.state = 'tackled_falling';
      runner.fallTimer = 0.75;
      runner.tackledByPlayerId = tackler.id;
      runner.fallAngle = Math.atan2(runner.vy, runner.vx);

      tackler.state = 'tackled_falling';
      tackler.fallTimer = 0.75;

      runner.vx *= 0.5;
      runner.vy *= 0.5;
      tackler.vx *= 0.5;
      tackler.vy *= 0.5;

      soundSystem.playTackle('drag');
      this.showMessage('TACKLE成立! もつれ合って倒れ込んだ！', 1.4);
      this.createImpactParticles(runner.x, runner.y, '#ffffff', 10);
    }

    this.tackleEvent = {
      tacklerId: tackler.id,
      runnerId: runner.id,
      type: tackleType,
      x: runner.x,
      y: runner.y,
      duration: 0.8,
      offloadWindowTimer: 0.45,
    };
  }

  // RUCK
  private formRuck(x: number, y: number, lastPossession: TeamType) {
    this.phase = 'ruck';
    this.ruckState = {
      x,
      y,
      playerTeamStrength: 1.0,
      cpuTeamStrength: 1.0,
      progress: lastPossession === 'player' ? 0.55 : 0.45,
      timer: 4.0,
      active: true,
    };

    this.ball.carrierId = null;
    this.ball.x = x;
    this.ball.y = y;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;

    this.showMessage('🏉 RUCK発生！【SPACE長押し】で押し込み / 【Q/E】でクイック球出し（※連打不要）', 2.5);
  }

  // TRY DETECTION:
  // Player attacks to the RIGHT (+X >= pitchLength / 2)
  // CPU attacks to the LEFT (-X <= -pitchLength / 2)
  private checkTryScored() {
    const carrier = this.getBallCarrier();
    if (!carrier) return;

    const pitchHalfLen = this.config.pitch.length / 2;

    if (carrier.team === 'player' && carrier.x >= pitchHalfLen) {
      this.awardTry('player', carrier.y);
    } else if (carrier.team === 'cpu' && carrier.x <= -pitchHalfLen) {
      this.awardTry('cpu', carrier.y);
    }
  }

  private awardTry(team: TeamType, tryY: number) {
    this.phase = 'try_scored';
    this.celebrationTimer = 2.5;
    this.score[team] += 5;

    const teamName = team === 'player' ? this.config.playerTeam.name : this.config.cpuTeam.name;
    this.showMessage(`🏉 TRY!!!!! 【 ${teamName} 】 (+5点獲得)`, 2.5);
    soundSystem.playTryCelebration();

    // Confetti particles
    const tryX = team === 'player' ? this.config.pitch.length / 2 + 20 : -this.config.pitch.length / 2 - 20;
    for (let i = 0; i < 40; i++) {
      this.particles.push({
        x: tryX,
        y: tryY + (Math.random() - 0.5) * 80,
        z: Math.random() * 30,
        vx: (Math.random() - 0.5) * 160,
        vy: (Math.random() - 0.5) * 160,
        vz: 140 + Math.random() * 120,
        life: 0,
        maxLife: 2.5,
        color: ['#f59e0b', '#ef4444', '#10b981', '#3b82f6', '#ffffff'][i % 5],
        size: 5 + Math.random() * 4,
      });
    }

    setTimeout(() => {
      this.startConversionKick(team, tryY);
    }, 2500);
  }

  // CONVERSION KICK MINI-GAME
  private startConversionKick(team: TeamType, tryY: number) {
    this.phase = 'conversion';
    const goalX = team === 'player' ? this.config.pitch.length / 2 : -this.config.pitch.length / 2;
    const kickX = team === 'player' ? goalX - 260 : goalX + 260; // 22m line kick

    this.conversionState = {
      tryX: kickX,
      kickY: tryY,
      kickingTeam: team,
      powerMeter: 0.5,
      powerDirection: 1,
      angleMeter: 0.5,
      angleDirection: 1,
      powerLocked: false,
      angleLocked: false,
      ballFlight: false,
      wind: (Math.random() - 0.5) * 6,
      isSuccess: null,
      timer: 0,
    };

    this.ball.x = kickX;
    this.ball.y = tryY;
    this.ball.z = 2;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.carrierId = null;

    this.showMessage('CONVERSION KICK! 【SPACE】で角度とパワーを合わせろ！', 3.0);
  }

  private advanceConversionKick() {
    if (!this.conversionState) return;

    if (!this.conversionState.angleLocked) {
      this.conversionState.angleLocked = true;
      soundSystem.playTackle('drag');
    } else if (!this.conversionState.powerLocked) {
      this.conversionState.powerLocked = true;
      this.conversionState.ballFlight = true;

      const angleOffset = (this.conversionState.angleMeter - 0.5) * 120;
      const power = 380 + this.conversionState.powerMeter * 200;

      this.ball.vx = this.conversionState.kickingTeam === 'player' ? power : -power;
      this.ball.vy = angleOffset + this.conversionState.wind * 10;
      this.ball.vz = 260; // High flight over H-bar

      soundSystem.playKick();

      setTimeout(() => {
        this.evaluateConversionResult();
      }, 1800);
    }
  }

  private evaluateConversionResult() {
    if (!this.conversionState) return;

    // Goal Post width in depth Y: [-45, 45]
    const finalY = this.ball.y;
    const success = Math.abs(finalY) < 55 && this.ball.z > 20;
    this.conversionState.isSuccess = success;

    if (success) {
      this.score[this.conversionState.kickingTeam] += 2;
      soundSystem.playTryCelebration();
      this.showMessage('🎯 CONVERSION GOAL! (+2点追加)', 2.5);
    } else {
      soundSystem.playWhistle(false);
      this.showMessage('NO GOAL! ポストを外れました', 2.0);
    }

    setTimeout(() => {
      const nextKickingTeam = this.conversionState?.kickingTeam === 'player' ? 'cpu' : 'player';
      this.setupKickoff(nextKickingTeam);
    }, 2500);
  }

  // TICK
  public update(dt: number) {
    if (this.isPaused || this.phase === 'game_over') return;

    // Pace calculation (Normal = 0.78x for relaxed tactical play, Slow = 0.62x, Fast = 1.0x)
    let paceMult = this.config.gamePace === 'slow' ? 0.62 : this.config.gamePace === 'fast' ? 1.0 : 0.78;

    // Tactical Bullet-Time (Thinking Assist)
    const carrier = this.getBallCarrier();
    if (
      this.config.thinkingAssist !== false &&
      this.phase === 'open_play' &&
      carrier &&
      carrier.team === 'player' &&
      carrier.isUserControlled
    ) {
      // Find distance to closest CPU defender
      const closestOpp = this.getClosestOpponent(carrier);
      if (closestOpp) {
        const dist = Math.hypot(closestOpp.x - carrier.x, closestOpp.y - carrier.y);
        if (dist < 90) {
          this.isBulletTime = true;
          paceMult *= 0.42; // Slow-mo thinking time! Gives player time to see runners & make tactical choices
        } else {
          this.isBulletTime = false;
        }
      } else {
        this.isBulletTime = false;
      }
    } else {
      this.isBulletTime = false;
    }

    const effectiveDt = dt * paceMult;

    // Update queued action validity timer
    if (this.queuedActionTimer > 0) {
      this.queuedActionTimer -= effectiveDt;
      if (this.queuedActionTimer <= 0) {
        this.queuedAction = null;
      }
    }

    // Auto-trigger queued handoff if opponent approaches user carrier
    if (this.queuedAction === 'handoff' && carrier && carrier.team === 'player' && carrier.isUserControlled) {
      const opps = this.players.filter(
        (p) => p.team !== carrier.team && p.state === 'running' && Math.hypot(p.x - carrier.x, p.y - carrier.y) < 65
      );
      if (opps.length > 0) {
        this.attemptHandoff(carrier);
        this.queuedAction = null;
      }
    }

    // Auto-trigger queued pass if a backward teammate just entered legal passing range
    if ((this.queuedAction === 'pass_far' || this.queuedAction === 'pass_near') && carrier && carrier.team === 'player' && carrier.isUserControlled && carrier.state === 'running') {
      const dir = this.queuedAction === 'pass_far' ? 'far' : 'near';
      const validTeammates = this.players.filter(
        (p) => p.team === 'player' && p.id !== carrier.id && p.state === 'running' && p.x <= carrier.x + 20
      );
      if (validTeammates.length > 0) {
        this.queuedAction = null;
        this.triggerPass(dir);
      }
    }

    // Match Timer
    if (this.phase === 'open_play' || this.phase === 'ruck') {
      this.matchTimeRemaining = Math.max(0, this.matchTimeRemaining - effectiveDt);
      if (this.matchTimeRemaining <= 0) {
        this.endMatch();
        return;
      }
    }

    if (this.messageTimer > 0) {
      this.messageTimer -= effectiveDt;
      if (this.messageTimer <= 0) {
        this.activeMessage = null;
      }
    }

    // Conversion meters
    if (this.phase === 'conversion' && this.conversionState) {
      if (!this.conversionState.angleLocked) {
        this.conversionState.angleMeter += this.conversionState.angleDirection * effectiveDt * 1.6;
        if (this.conversionState.angleMeter > 1) {
          this.conversionState.angleMeter = 1;
          this.conversionState.angleDirection = -1;
        } else if (this.conversionState.angleMeter < 0) {
          this.conversionState.angleMeter = 0;
          this.conversionState.angleDirection = 1;
        }
      } else if (!this.conversionState.powerLocked) {
        this.conversionState.powerMeter += this.conversionState.powerDirection * effectiveDt * 2.2;
        if (this.conversionState.powerMeter > 1) {
          this.conversionState.powerMeter = 1;
          this.conversionState.powerDirection = -1;
        } else if (this.conversionState.powerMeter < 0) {
          this.conversionState.powerMeter = 0;
          this.conversionState.powerDirection = 1;
        }
      }
    }

    // Mouse pass target
    if (this.keys.mouseDown && this.phase === 'open_play') {
      this.keys.mouseHoldTime += effectiveDt;
      if (this.keys.mouseHoldTime > 0.15) {
        this.updateMousePassTarget();
      }
    }

    // Offload window
    if (this.tackleEvent && this.tackleEvent.offloadWindowTimer > 0) {
      this.tackleEvent.offloadWindowTimer -= effectiveDt;
    }

    this.updatePlayers(effectiveDt);
    this.updateBall(effectiveDt);

    if (this.phase === 'ruck') {
      this.updateRuck(effectiveDt);
    }

    if (this.phase === 'open_play') {
      this.checkTackleCollisions();
      this.checkTryScored();
    }

    this.updateParticles(effectiveDt);
    this.updateCamera(effectiveDt);
    this.emitState();
  }

  private updatePlayers(dt: number) {
    const carrier = this.getBallCarrier();

    this.players.forEach((p) => {
      if (p.tackleCooldown > 0) p.tackleCooldown -= dt;
      if (p.handoffCooldown > 0) p.handoffCooldown -= dt;
      if (p.diveTimer > 0) p.diveTimer -= dt;

      if (p.state === 'tackled_falling') {
        p.fallTimer -= dt;
        if (p.fallTimer <= 0) {
          p.state = 'on_ground';
          p.fallTimer = 1.2;

          if (this.tackleEvent && this.tackleEvent.runnerId === p.id && this.ball.carrierId === p.id) {
            this.formRuck(p.x, p.y, p.team);
            this.tackleEvent = null;
          }
        }
      } else if (p.state === 'on_ground') {
        p.fallTimer -= dt;
        if (p.fallTimer <= 0) {
          p.state = 'running';
        }
      }

      if (p.state !== 'running') {
        p.vx *= 0.88;
        p.vy *= 0.88;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        return;
      }

      // Movement
      if (p.isUserControlled) {
        this.updateUserPlayerMovement(p, dt);
      } else {
        this.updateAIPlayer(p, carrier, dt);
      }

      // Pitch Bounds (Length X, Width Y)
      const halfL = this.config.pitch.length / 2 + this.config.pitch.inGoalDepth;
      const halfW = this.config.pitch.width / 2;
      p.x = Math.max(-halfL + 15, Math.min(halfL - 15, p.x));
      p.y = Math.max(-halfW + 15, Math.min(halfW - 15, p.y));
    });
  }

  // USER CONTROLS: Strictly Screen-Relative (前後左右)
  // → (Right) : Move Right (Attack direction!)
  // ← (Left)  : Move Left (Backtrack to own half)
  // ↑ (Up)    : Move Far/Up (Pitch far touchline)
  // ↓ (Down)  : Move Near/Down (Pitch near touchline)
  private updateUserPlayerMovement(p: PlayerEntity, dt: number) {
    let moveX = 0;
    let moveY = 0;

    if (this.keys.ArrowLeft || this.keys.KeyA) moveX -= 1;
    if (this.keys.ArrowRight || this.keys.KeyD) moveX += 1;
    if (this.keys.ArrowUp || this.keys.KeyW) moveY -= 1;   // Up moves towards far touchline (-Y)
    if (this.keys.ArrowDown || this.keys.KeyS) moveY += 1; // Down moves towards near touchline (+Y)

    if (this.phase === 'kickoff' && (moveX !== 0 || moveY !== 0)) {
      this.phase = 'open_play';
    }

    const isDashing = (this.keys.ShiftLeft || this.keys.ShiftRight) && p.stamina > 10;
    p.isDashing = isDashing;

    let currentSpeed = p.speed;
    if (isDashing) {
      currentSpeed *= 1.45;
      p.stamina = Math.max(0, p.stamina - 30 * dt);
    } else {
      p.stamina = Math.min(100, p.stamina + 18 * dt);
    }

    if (moveX !== 0 || moveY !== 0) {
      const len = Math.hypot(moveX, moveY);
      const dirX = moveX / len;
      const dirY = moveY / len;

      p.vx = dirX * currentSpeed;
      p.vy = dirY * currentSpeed;
      p.facingAngle = Math.atan2(dirY, dirX);
    } else {
      p.vx *= 0.75;
      p.vy *= 0.75;
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  private updateAIPlayer(p: PlayerEntity, carrier: PlayerEntity | null, dt: number) {
    let targetX = p.x;
    let targetY = p.y;
    const isPlayerTeam = p.team === 'player';

    if (this.phase === 'ruck') {
      if (p.number <= 3) {
        targetX = this.ruckState.x + (isPlayerTeam ? -15 : 15);
        targetY = this.ruckState.y + (Math.random() - 0.5) * 30;
      } else {
        targetX = this.ruckState.x + (isPlayerTeam ? -70 : 70);
        targetY = p.roleHomeY;
      }
    } else if (carrier) {
      if (carrier.team === p.team) {
        // Attack support trailing carrier (backward in X)
        const rank = p.number;
        const flank = rank % 2 === 0 ? 1 : -1;
        const trailX = isPlayerTeam ? -60 - rank * 15 : 60 + rank * 15;

        targetX = carrier.x + trailX;
        targetY = carrier.y + flank * (50 + rank * 25);
      } else {
        // Defense
        const distToCarrier = Math.hypot(p.x - carrier.x, p.y - carrier.y);
        if (distToCarrier < 220 || p.number === 7) {
          targetX = carrier.x;
          targetY = carrier.y;
        } else {
          targetX = carrier.x + (isPlayerTeam ? -50 : 50);
          targetY = p.roleHomeY * 0.85;
        }
      }
    } else {
      targetX = this.ball.x;
      targetY = this.ball.y;
    }

    // CPU carrier attacks to the LEFT (-X)
    if (carrier && carrier.id === p.id && p.team === 'cpu') {
      targetX = p.x - 300;
      targetY = p.y + Math.sin(Date.now() * 0.003) * 50;

      const closestOpp = this.getClosestOpponent(p);
      if (closestOpp && Math.hypot(closestOpp.x - p.x, closestOpp.y - p.y) < 70) {
        if (Math.random() < 0.04) {
          this.executeCPUPass(p);
        }
      }
    }

    const dx = targetX - p.x;
    const dy = targetY - p.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 8) {
      const speed = p.speed * (carrier?.id === p.id ? 1.05 : 0.95);
      p.vx = (dx / dist) * speed;
      p.vy = (dy / dist) * speed;
      p.facingAngle = Math.atan2(p.vy, p.vx);
    } else {
      p.vx = 0;
      p.vy = 0;
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  private executeCPUPass(carrier: PlayerEntity) {
    const teammates = this.players.filter(
      (p) => p.team === 'cpu' && p.id !== carrier.id && p.state === 'running' && p.x >= carrier.x - 15
    );
    if (teammates.length === 0) return;

    const target = teammates[Math.floor(Math.random() * teammates.length)];
    this.executePassTo(carrier, target);
  }

  private getClosestOpponent(player: PlayerEntity): PlayerEntity | null {
    const opps = this.players.filter((p) => p.team !== player.team && p.state === 'running');
    if (opps.length === 0) return null;
    let closest = opps[0];
    let minDist = Infinity;
    opps.forEach((o) => {
      const d = Math.hypot(o.x - player.x, o.y - player.y);
      if (d < minDist) {
        minDist = d;
        closest = o;
      }
    });
    return closest;
  }

  private updateBall(dt: number) {
    const carrier = this.getBallCarrier();

    if (carrier) {
      this.ball.x = carrier.x + Math.cos(carrier.facingAngle) * 8;
      this.ball.y = carrier.y + Math.sin(carrier.facingAngle) * 8;
      this.ball.z = 12;
      this.ball.vx = carrier.vx;
      this.ball.vy = carrier.vy;
      this.ball.vz = 0;
      this.possession = carrier.team;
    } else {
      this.ball.x += this.ball.vx * dt;
      this.ball.y += this.ball.vy * dt;
      this.ball.z += this.ball.vz * dt;

      this.ball.vz -= 320 * dt;

      if (this.ball.z <= 0) {
        this.ball.z = 0;
        if (Math.abs(this.ball.vz) > 50) {
          this.ball.vz = -this.ball.vz * 0.55;
          this.ball.vx *= 0.75;
          this.ball.vy *= 0.75;
        } else {
          this.ball.vz = 0;
          this.ball.vx *= 0.9;
          this.ball.vy *= 0.9;
        }
      }

      if (this.ball.z < 25 && this.phase !== 'ruck' && this.phase !== 'conversion') {
        this.checkBallPickup();
      }
    }
  }

  private checkBallPickup() {
    for (const p of this.players) {
      if (p.state !== 'running') continue;
      const d = Math.hypot(p.x - this.ball.x, p.y - this.ball.y);
      if (d < 22) {
        this.ball.carrierId = p.id;
        this.ball.isPassed = false;
        this.ball.isKicked = false;
        this.possession = p.team;

        if (p.team === 'player') {
          this.selectUserPlayer(p.id);

          // AUTO-FIRE RESERVED / QUEUED ACTION (One-touch pass / kick / handoff)
          if (this.queuedAction) {
            const action = this.queuedAction;
            this.queuedAction = null;
            this.queuedActionTimer = 0;

            if (action === 'pass_far') {
              this.triggerPass('far');
              this.showMessage('⚡ 予約ワンタッチパス成功！(奥サイドへ展開)', 1.4);
            } else if (action === 'pass_near') {
              this.triggerPass('near');
              this.showMessage('⚡ 予約ワンタッチパス成功！(手前サイドへ展開)', 1.4);
            } else if (action === 'kick') {
              this.triggerPuntKick();
              this.showMessage('⚡ 予約ダイレクトキック成功！', 1.4);
            } else if (action === 'handoff') {
              this.attemptHandoff(p);
            }
          }
        }
        break;
      }
    }
  }

  private updateRuck(dt: number) {
    this.ruckState.timer -= dt;

    // Continuous smooth push when holding Space (NO MASHING REQUIRED!)
    if (this.keys.Space) {
      this.ruckState.progress = Math.min(1.0, this.ruckState.progress + 0.28 * dt);
      this.ruckPushTimer += dt;
      if (this.ruckPushTimer >= 0.32) {
        this.ruckPushTimer = 0;
        soundSystem.playTackle('drag');
        this.createImpactParticles(this.ruckState.x, this.ruckState.y, '#f59e0b', 3);
      }
    }

    const cpuRate = this.config.difficulty === 'hard' ? 0.05 : this.config.difficulty === 'easy' ? 0.02 : 0.035;
    this.ruckState.progress -= cpuRate * dt;

    if (this.ruckState.timer <= 0 || this.ruckState.progress >= 0.85 || this.ruckState.progress <= 0.15) {
      const winnerTeam: TeamType = this.ruckState.progress >= 0.5 ? 'player' : 'cpu';
      this.ruckState.active = false;
      this.phase = 'open_play';

      const halfback = this.players.find((p) => p.team === winnerTeam && p.number === 4) ||
        this.players.find((p) => p.team === winnerTeam);

      if (halfback) {
        halfback.x = this.ruckState.x + (winnerTeam === 'player' ? -15 : 15);
        halfback.y = this.ruckState.y;
        this.ball.carrierId = halfback.id;
        this.possession = winnerTeam;
        if (winnerTeam === 'player') {
          this.selectUserPlayer(halfback.id);
          this.showMessage('RUCK 勝利! 自ボール確保！右へ攻め上がれ！', 1.8);

          // If action was reserved during ruck, execute immediately!
          if (this.queuedAction) {
            const action = this.queuedAction;
            this.queuedAction = null;
            this.queuedActionTimer = 0;
            if (action === 'pass_far') {
              this.triggerPass('far');
            } else if (action === 'pass_near') {
              this.triggerPass('near');
            } else if (action === 'kick') {
              this.triggerPuntKick();
            }
          }
        } else {
          this.showMessage('TURNOVER! 相手ボールになった！ディフェンス！', 1.8);
          this.queuedAction = null;
          this.queuedActionTimer = 0;
        }
        soundSystem.playWhistle(false);
      }
    }
  }

  private updateMousePassTarget() {
    const carrier = this.getBallCarrier();
    if (!carrier || carrier.team !== 'player') return;

    const teammates = this.players.filter((p) => p.team === 'player' && p.id !== carrier.id);
    let nearest: PlayerEntity | null = null;
    let minDist = 120;

    teammates.forEach((t) => {
      const d = Math.hypot(t.x - this.keys.mouseWorldX, t.y - this.keys.mouseWorldY);
      if (d < minDist) {
        minDist = d;
        nearest = t;
      }
    });

    this.keys.targetPassPlayerId = nearest ? nearest.id : null;
  }

  // Camera follows horizontal X
  private updateCamera(dt: number) {
    const carrier = this.getBallCarrier();
    let targetX = 0;

    if (this.phase === 'conversion' && this.conversionState) {
      targetX = this.conversionState.tryX + (this.conversionState.kickingTeam === 'player' ? 140 : -140);
    } else if (carrier) {
      targetX = carrier.x;
    } else {
      targetX = this.ball.x;
    }

    this.cameraX += (targetX - this.cameraX) * 5.0 * dt;
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.z !== undefined && p.vz !== undefined) {
        p.z += p.vz * dt;
        p.vz -= 300 * dt;
      }
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
      }
    }
  }

  private createImpactParticles(x: number, y: number, color: string, count = 10) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 120;
      this.particles.push({
        x,
        y,
        z: 5 + Math.random() * 10,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        vz: 30 + Math.random() * 40,
        life: 0,
        maxLife: 0.4 + Math.random() * 0.3,
        color,
        size: 3 + Math.random() * 3,
      });
    }
  }

  // RENDER: 2.5D Side-Scrolling with Stadium Perspective
  public render() {
    const { width: canvasW, height: canvasH } = this.canvas;
    const ctx = this.ctx;

    // 1. Draw Stadium Sky & Grandstands (Parallax)
    this.renderStadiumBackground(ctx, canvasW, canvasH);

    // 2. Draw Pitch Turf, Strips, Markings, Attack Indicators
    this.renderPitch(ctx, canvasW, canvasH);

    // 3. Collect and Sort Entities by Y-Depth (Depth Ordering)
    interface RenderItem {
      type: 'player' | 'ball' | 'post' | 'ruck';
      depthKey: number;
      entity: unknown;
    }

    const renderList: RenderItem[] = [];

    this.players.forEach((p) => {
      renderList.push({
        type: 'player',
        depthKey: getDepthSortKey(p.y),
        entity: p,
      });
    });

    renderList.push({
      type: 'ball',
      depthKey: getDepthSortKey(this.ball.y, this.ball.z),
      entity: this.ball,
    });

    // Posts at Left (-X) and Right (+X)
    const halfL = this.config.pitch.length / 2;
    renderList.push({
      type: 'post',
      depthKey: getDepthSortKey(0),
      entity: { x: -halfL, isPlayerGoal: true },
    });
    renderList.push({
      type: 'post',
      depthKey: getDepthSortKey(0),
      entity: { x: halfL, isPlayerGoal: false },
    });

    renderList.sort((a, b) => a.depthKey - b.depthKey);

    renderList.forEach((item) => {
      if (item.type === 'player') {
        this.renderPlayer(ctx, item.entity as PlayerEntity, canvasW, canvasH);
      } else if (item.type === 'ball') {
        this.renderBall(ctx, canvasW, canvasH);
      } else if (item.type === 'post') {
        const post = item.entity as { x: number; isPlayerGoal: boolean };
        this.renderGoalPost(ctx, post.x, canvasW, canvasH);
      }
    });

    // 4. Particles
    this.renderParticles(ctx, canvasW, canvasH);

    // 5. In-field HUD & Directional Compass Overlay
    this.renderInFieldUI(ctx, canvasW, canvasH);
  }

  private renderStadiumBackground(ctx: CanvasRenderingContext2D, canvasW: number, canvasH: number) {
    const pitchTopY = canvasH * 0.32;

    // Stadium Sky
    const skyGrad = ctx.createLinearGradient(0, 0, 0, pitchTopY * 0.5);
    skyGrad.addColorStop(0, '#0f172a'); // night stadium sky
    skyGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, canvasW, pitchTopY * 0.5);

    // Stadium Floodlights & Roof
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, pitchTopY * 0.45, canvasW, 8);

    // Grandstand / Crowd (Parallax Scroll)
    const crowdGrad = ctx.createLinearGradient(0, pitchTopY * 0.5, 0, pitchTopY);
    crowdGrad.addColorStop(0, '#1e1b4b'); // crowded stadium rows
    crowdGrad.addColorStop(1, '#064e3b');
    ctx.fillStyle = crowdGrad;
    ctx.fillRect(0, pitchTopY * 0.5, canvasW, pitchTopY * 0.5);

    // Crowd textured dot patterns
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    const parallaxOffset = (this.cameraX * 0.15) % 20;
    for (let x = -parallaxOffset; x < canvasW; x += 16) {
      for (let y = pitchTopY * 0.54; y < pitchTopY - 10; y += 12) {
        ctx.fillRect(x, y, 4, 3);
      }
    }

    // Far Advertising Board
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, pitchTopY - 14, canvasW, 14);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 9px sans-serif';
    const adOffset = (this.cameraX * 0.4) % 240;
    for (let ax = -adOffset; ax < canvasW; ax += 240) {
      ctx.fillText('★ RUGBY SEVENS WORLD CHALLENGE ★', ax, pitchTopY - 4);
    }
  }

  private renderPitch(ctx: CanvasRenderingContext2D, canvasW: number, canvasH: number) {
    const pitchW = this.config.pitch.width;
    const halfL = this.config.pitch.length / 2;
    const inGoal = this.config.pitch.inGoalDepth;
    const halfW = pitchW / 2;

    // 4 Corners of Pitch
    const c1 = worldToScreenSide(-halfL - inGoal, -halfW, 0, this.cameraX, canvasW, canvasH, pitchW);
    const c2 = worldToScreenSide(halfL + inGoal, -halfW, 0, this.cameraX, canvasW, canvasH, pitchW);
    const c3 = worldToScreenSide(halfL + inGoal, halfW, 0, this.cameraX, canvasW, canvasH, pitchW);
    const c4 = worldToScreenSide(-halfL - inGoal, halfW, 0, this.cameraX, canvasW, canvasH, pitchW);

    // Green Turf Base
    ctx.beginPath();
    ctx.moveTo(c1.x, c1.y);
    ctx.lineTo(c2.x, c2.y);
    ctx.lineTo(c3.x, c3.y);
    ctx.lineTo(c4.x, c4.y);
    ctx.closePath();
    ctx.fillStyle = '#15803d'; // Rich turf green
    ctx.fill();

    // Mown Lawn Vertical Striping
    const stripeWidth = 70;
    const startStripe = Math.floor((-halfL - inGoal) / stripeWidth);
    const endStripe = Math.ceil((halfL + inGoal) / stripeWidth);

    for (let s = startStripe; s <= endStripe; s++) {
      if (s % 2 === 0) continue;
      const x1 = s * stripeWidth;
      const x2 = x1 + stripeWidth;

      const pA = worldToScreenSide(x1, -halfW, 0, this.cameraX, canvasW, canvasH, pitchW);
      const pB = worldToScreenSide(x2, -halfW, 0, this.cameraX, canvasW, canvasH, pitchW);
      const pC = worldToScreenSide(x2, halfW, 0, this.cameraX, canvasW, canvasH, pitchW);
      const pD = worldToScreenSide(x1, halfW, 0, this.cameraX, canvasW, canvasH, pitchW);

      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y);
      ctx.lineTo(pB.x, pB.y);
      ctx.lineTo(pC.x, pC.y);
      ctx.lineTo(pD.x, pD.y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.fill();
    }

    // In-Goal Areas (Left = JPN In-Goal, Right = NZL In-Goal / Player Target!)
    const drawInGoal = (fromX: number, toX: number, color: string, label: string) => {
      const gA = worldToScreenSide(fromX, -halfW, 0, this.cameraX, canvasW, canvasH, pitchW);
      const gB = worldToScreenSide(toX, -halfW, 0, this.cameraX, canvasW, canvasH, pitchW);
      const gC = worldToScreenSide(toX, halfW, 0, this.cameraX, canvasW, canvasH, pitchW);
      const gD = worldToScreenSide(fromX, halfW, 0, this.cameraX, canvasW, canvasH, pitchW);

      ctx.beginPath();
      ctx.moveTo(gA.x, gA.y);
      ctx.lineTo(gB.x, gB.y);
      ctx.lineTo(gC.x, gC.y);
      ctx.lineTo(gD.x, gD.y);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();

      // In-Goal Floor Label
      const mid = worldToScreenSide((fromX + toX) / 2, 0, 0, this.cameraX, canvasW, canvasH, pitchW);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.font = `bold ${Math.round(26 * mid.scale)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(label, mid.x, mid.y);
    };

    drawInGoal(-halfL - inGoal, -halfL, 'rgba(225, 29, 72, 0.18)', 'JPN IN-GOAL (自陣)');
    drawInGoal(halfL, halfL + inGoal, 'rgba(16, 185, 129, 0.28)', '★ TRY ZONE (ここへ飛び込め！) ★');

    // Pitch Vertical Lines (Across width from -halfW to +halfW)
    const drawVerticalLine = (xVal: number, dashed = false, width = 2, label = '') => {
      const top = worldToScreenSide(xVal, -halfW, 0, this.cameraX, canvasW, canvasH, pitchW);
      const bottom = worldToScreenSide(xVal, halfW, 0, this.cameraX, canvasW, canvasH, pitchW);

      ctx.beginPath();
      ctx.lineWidth = width * top.scale;
      ctx.strokeStyle = '#ffffff';
      if (dashed) {
        ctx.setLineDash([8, 8]);
      } else {
        ctx.setLineDash([]);
      }
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(bottom.x, bottom.y);
      ctx.stroke();
      ctx.setLineDash([]);

      if (label) {
        const center = worldToScreenSide(xVal, -halfW + 35, 0, this.cameraX, canvasW, canvasH, pitchW);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.font = `bold ${Math.round(13 * center.scale)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(label, center.x, center.y);
      }
    };

    // Try Lines (Thick)
    drawVerticalLine(-halfL, false, 4, 'GOAL LINE');
    drawVerticalLine(halfL, false, 4, 'TRY LINE');

    // Halfway Line
    drawVerticalLine(0, false, 3.5, 'HALFWAY (50m)');

    // 10m Lines
    drawVerticalLine(-100, true, 2, '10m');
    drawVerticalLine(100, true, 2, '10m');

    // 22m Lines
    drawVerticalLine(-halfL + 220, false, 2.5, '22m');
    drawVerticalLine(halfL - 220, false, 2.5, '22m');

    // Center Spot
    const centerSpot = worldToScreenSide(0, 0, 0, this.cameraX, canvasW, canvasH, pitchW);
    ctx.beginPath();
    ctx.arc(centerSpot.x, centerSpot.y, 5 * centerSpot.scale, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // Prominent Turf Field Paint: "ATTACK ➔➔➔" arrows across pitch
    [-240, 240].forEach((posX) => {
      const arrowPos = worldToScreenSide(posX, 0, 0, this.cameraX, canvasW, canvasH, pitchW);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.font = `bold ${Math.round(22 * arrowPos.scale)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('前進 ➔➔➔ ATTACK ➔➔➔', arrowPos.x, arrowPos.y + 8);
    });

    // Touchlines (Top & Bottom)
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(c1.x, c1.y);
    ctx.lineTo(c2.x, c2.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(c4.x, c4.y);
    ctx.lineTo(c3.x, c3.y);
    ctx.stroke();
  }

  private renderGoalPost(ctx: CanvasRenderingContext2D, xPos: number, canvasW: number, canvasH: number) {
    const pitchW = this.config.pitch.width;
    const postSpread = 45;
    const postHeight = 110;
    const barHeight = 40;

    // Far Post (y = -postSpread)
    const farBase = worldToScreenSide(xPos, -postSpread, 0, this.cameraX, canvasW, canvasH, pitchW);
    const farTop = worldToScreenSide(xPos, -postSpread, postHeight, this.cameraX, canvasW, canvasH, pitchW);

    // Near Post (y = postSpread)
    const nearBase = worldToScreenSide(xPos, postSpread, 0, this.cameraX, canvasW, canvasH, pitchW);
    const nearTop = worldToScreenSide(xPos, postSpread, postHeight, this.cameraX, canvasW, canvasH, pitchW);

    // Crossbar
    const farBar = worldToScreenSide(xPos, -postSpread, barHeight, this.cameraX, canvasW, canvasH, pitchW);
    const nearBar = worldToScreenSide(xPos, postSpread, barHeight, this.cameraX, canvasW, canvasH, pitchW);

    // Draw Posts
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4 * farBase.scale;
    ctx.beginPath();
    ctx.moveTo(farBase.x, farBase.y);
    ctx.lineTo(farTop.x, farTop.y);
    ctx.stroke();

    ctx.lineWidth = 5 * nearBase.scale;
    ctx.beginPath();
    ctx.moveTo(nearBase.x, nearBase.y);
    ctx.lineTo(nearTop.x, nearTop.y);
    ctx.stroke();

    // Crossbar
    ctx.lineWidth = 4 * farBar.scale;
    ctx.beginPath();
    ctx.moveTo(farBar.x, farBar.y);
    ctx.lineTo(nearBar.x, nearBar.y);
    ctx.stroke();

    // Base padding protectors (Safety pads)
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(farBase.x - 4, farBase.y - 14, 8, 14);
    ctx.fillRect(nearBase.x - 5, nearBase.y - 18, 10, 18);
  }

  private renderPlayer(ctx: CanvasRenderingContext2D, p: PlayerEntity, canvasW: number, canvasH: number) {
    const pos = worldToScreenSide(p.x, p.y, 0, this.cameraX, canvasW, canvasH, this.config.pitch.width);
    const scale = pos.scale;
    const isPlayerTeam = p.team === 'player';
    const primaryColor = isPlayerTeam ? this.config.playerTeam.color : this.config.cpuTeam.color;

    // 1. Ground Shadow (Oval)
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y, 14 * scale, 6 * scale, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fill();

    // 2. User Controlled Indicator (Glowing Ring & Forward Attack Arrow)
    if (p.isUserControlled) {
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, 20 * scale, 8 * scale, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#facc15'; // Bright amber-yellow
      ctx.lineWidth = 3;
      ctx.stroke();

      // Heading arrow indicator on ground (Shows facing/movement direction clearly)
      const arrowLen = 24 * scale;
      const arrowX = pos.x + Math.cos(p.facingAngle) * arrowLen;
      const arrowY = pos.y + Math.sin(p.facingAngle) * (arrowLen * 0.5);

      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
      ctx.lineTo(arrowX, arrowY);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Arrowhead
      const headAngle = p.facingAngle;
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(arrowX, arrowY);
      ctx.lineTo(
        arrowX - Math.cos(headAngle - 0.5) * 8 * scale,
        arrowY - Math.sin(headAngle - 0.5) * 4 * scale
      );
      ctx.lineTo(
        arrowX - Math.cos(headAngle + 0.5) * 8 * scale,
        arrowY - Math.sin(headAngle + 0.5) * 4 * scale
      );
      ctx.closePath();
      ctx.fill();

      // "YOU" Label & Downward Arrow
      ctx.fillStyle = '#facc15';
      ctx.font = `bold ${Math.round(11 * scale)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('YOU', pos.x, pos.y - 42 * scale);

      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y - 30 * scale);
      ctx.lineTo(pos.x - 4 * scale, pos.y - 36 * scale);
      ctx.lineTo(pos.x + 4 * scale, pos.y - 36 * scale);
      ctx.closePath();
      ctx.fill();
    }

    // 3. Player Body Rendering (Side View Model)
    const isFalling = p.state === 'tackled_falling' || p.state === 'on_ground';
    const isDashing = p.isDashing;

    ctx.save();
    ctx.translate(pos.x, pos.y);

    if (isFalling) {
      // Fallen on grass
      ctx.rotate(p.fallAngle || (Math.PI / 2));
      ctx.fillStyle = primaryColor;
      ctx.fillRect(-16 * scale, -6 * scale, 32 * scale, 12 * scale);

      // Head
      ctx.fillStyle = '#fcd34d';
      ctx.beginPath();
      ctx.arc(16 * scale, 0, 6 * scale, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Upright Running Rugby Player
      // Facing direction scale: Facing Right (+X) vs Facing Left (-X)
      const facingRight = Math.cos(p.facingAngle) >= 0;
      const flip = facingRight ? 1 : -1;

      // Legs / Running stride animation
      const stride = Math.sin(Date.now() * 0.018 * (isDashing ? 1.4 : 1.0)) * 6 * scale;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3.5 * scale;

      // Left leg
      ctx.beginPath();
      ctx.moveTo(-2 * scale, -10 * scale);
      ctx.lineTo(-2 * scale + stride * flip, 0);
      ctx.stroke();

      // Right leg
      ctx.beginPath();
      ctx.moveTo(2 * scale, -10 * scale);
      ctx.lineTo(2 * scale - stride * flip, 0);
      ctx.stroke();

      // Rugby Shorts
      ctx.fillStyle = isPlayerTeam ? '#ffffff' : '#000000';
      ctx.fillRect(-6 * scale, -14 * scale, 12 * scale, 6 * scale);

      // Torso / Jersey (Team Color)
      ctx.fillStyle = primaryColor;
      ctx.beginPath();
      ctx.roundRect(-8 * scale, -28 * scale, 16 * scale, 15 * scale, 3 * scale);
      ctx.fill();

      // Jersey Accent Stripe
      ctx.fillStyle = isPlayerTeam ? '#ffffff' : '#475569';
      ctx.fillRect(-8 * scale, -23 * scale, 16 * scale, 3 * scale);

      // Head / Skin
      ctx.fillStyle = '#fcd34d';
      ctx.beginPath();
      ctx.arc(0, -32 * scale, 5.5 * scale, 0, Math.PI * 2);
      ctx.fill();

      // Hair
      ctx.fillStyle = '#1e1b4b';
      ctx.beginPath();
      ctx.arc(0, -34 * scale, 5 * scale, Math.PI, Math.PI * 2);
      ctx.fill();

      // Arms / Handoff pose
      ctx.strokeStyle = '#fcd34d';
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.moveTo(0, -24 * scale);
      ctx.lineTo(9 * scale * flip, -18 * scale);
      ctx.stroke();

      // Number on Back/Chest
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.round(8 * scale)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(p.number.toString(), 0, -18 * scale);
    }

    ctx.restore();

    // 4. Player Name Tag (Subtle)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = `600 ${Math.round(10 * scale)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(p.name.split(' ')[0], pos.x, pos.y + 14 * scale);
  }

  private renderBall(ctx: CanvasRenderingContext2D, canvasW: number, canvasH: number) {
    const pos = worldToScreenSide(this.ball.x, this.ball.y, this.ball.z, this.cameraX, canvasW, canvasH, this.config.pitch.width);
    const groundPos = worldToScreenSide(this.ball.x, this.ball.y, 0, this.cameraX, canvasW, canvasH, this.config.pitch.width);
    const scale = pos.scale;

    // 1. Ball Shadow on Turf
    if (this.ball.z > 0) {
      const shadowScale = Math.max(0.3, 1 - this.ball.z / 200) * scale;
      ctx.beginPath();
      ctx.ellipse(groundPos.x, groundPos.y, 8 * shadowScale, 4 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fill();
    }

    // 2. Rugby Oval Ball
    ctx.save();
    ctx.translate(pos.x, pos.y);

    ctx.beginPath();
    ctx.ellipse(0, 0, 7.5 * scale, 4.5 * scale, 0.35, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff'; // White leather rugby ball
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();

    // Seam & Grip Lines
    ctx.strokeStyle = '#2563eb'; // Blue match grip stripe
    ctx.lineWidth = 1.2 * scale;
    ctx.beginPath();
    ctx.arc(0, 0, 5 * scale, 0, Math.PI);
    ctx.stroke();

    ctx.restore();
  }

  private renderParticles(ctx: CanvasRenderingContext2D, canvasW: number, canvasH: number) {
    this.particles.forEach((p) => {
      const pos = worldToScreenSide(p.x, p.y, p.z || 0, this.cameraX, canvasW, canvasH, this.config.pitch.width);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, p.size * pos.scale, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  private renderInFieldUI(ctx: CanvasRenderingContext2D, canvasW: number, canvasH: number) {
    // 1. Mouse pass target circle
    if (this.keys.targetPassPlayerId) {
      const target = this.players.find((p) => p.id === this.keys.targetPassPlayerId);
      if (target) {
        const pos = worldToScreenSide(target.x, target.y, 0, this.cameraX, canvasW, canvasH, this.config.pitch.width);
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 24 * pos.scale, 0, Math.PI * 2);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('PASS TARGET', pos.x, pos.y - 30 * pos.scale);
      }
    }

    // 2. Ruck Area Visualization
    if (this.phase === 'ruck') {
      const rPos = worldToScreenSide(this.ruckState.x, this.ruckState.y, 0, this.cameraX, canvasW, canvasH, this.config.pitch.width);
      ctx.beginPath();
      ctx.ellipse(rPos.x, rPos.y, 35 * rPos.scale, 16 * rPos.scale, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#f59e0b';
      ctx.stroke();
    }

    // 3. Bullet-Time / Thinking Assist Overlay Indicator
    if (this.isBulletTime) {
      ctx.save();
      // Subtle edge vignette
      const grad = ctx.createRadialGradient(canvasW / 2, canvasH / 2, canvasW * 0.3, canvasW / 2, canvasH / 2, canvasW * 0.65);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      grad.addColorStop(1, 'rgba(14, 165, 233, 0.18)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvasW, canvasH);

      // Slow-mo text pill
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.beginPath();
      ctx.roundRect(canvasW / 2 - 120, 18, 240, 26, 13);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⚡ 思考アシスト中 (スローモーション)', canvasW / 2, 35);
      ctx.restore();
    }

    // 4. Queued Action In-Field Floating Indicator
    if (this.queuedAction) {
      const userPlayer = this.players.find((p) => p.isUserControlled);
      if (userPlayer) {
        const pPos = worldToScreenSide(userPlayer.x, userPlayer.y, 0, this.cameraX, canvasW, canvasH, this.config.pitch.width);
        const actionLabel =
          this.queuedAction === 'pass_far'
            ? '📋 予約: [Q] 奥パス'
            : this.queuedAction === 'pass_near'
            ? '📋 予約: [E] 手前パス'
            : this.queuedAction === 'kick'
            ? '📋 予約: [Ctrl] キック'
            : '🛡️ 予約: [Space] ハンドオフ';

        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.beginPath();
        ctx.roundRect(pPos.x - 65, pPos.y - 60 * pPos.scale, 130, 22, 11);
        ctx.fill();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(actionLabel, pPos.x, pPos.y - 45 * pPos.scale);
        ctx.restore();
      }
    }
  }

  private endMatch() {
    this.phase = 'game_over';
    soundSystem.playWhistle(true);
    let win: TeamType | 'draw' = 'draw';
    if (this.score.player > this.score.cpu) win = 'player';
    else if (this.score.cpu > this.score.player) win = 'cpu';

    this.onStateUpdate({
      phase: 'game_over',
      matchTimeRemaining: 0,
      score: this.score,
      ballPossession: this.possession,
      ballCarrierId: null,
      cameraY: this.cameraX,
      ruckProgress: 0.5,
      activeMessage: 'FULL TIME! ノーサイド！',
      offloadActive: false,
      conversionState: null,
      playerStamina: 100,
      isPaused: false,
      winner: win,
      queuedAction: null,
      isBulletTime: false,
      gamePace: this.config.gamePace || 'normal',
      thinkingAssist: this.config.thinkingAssist !== false,
    });
  }

  private emitState() {
    const userControlled = this.players.find((p) => p.isUserControlled);
    const offloadAvailable = Boolean(this.tackleEvent && this.tackleEvent.offloadWindowTimer > 0 && this.getBallCarrier()?.team === 'player');

    this.onStateUpdate({
      phase: this.phase,
      matchTimeRemaining: Math.ceil(this.matchTimeRemaining),
      score: this.score,
      ballPossession: this.possession,
      ballCarrierId: this.ball.carrierId,
      cameraY: this.cameraX,
      ruckProgress: this.ruckState.progress,
      activeMessage: this.activeMessage,
      offloadActive: offloadAvailable,
      conversionState: this.conversionState,
      playerStamina: userControlled ? userControlled.stamina : 100,
      isPaused: this.isPaused,
      winner: null,
      queuedAction: this.queuedAction,
      isBulletTime: this.isBulletTime,
      gamePace: this.config.gamePace || 'normal',
      thinkingAssist: this.config.thinkingAssist !== false,
    });
  }

  public getBallCarrier(): PlayerEntity | null {
    if (!this.ball.carrierId) return null;
    return this.players.find((p) => p.id === this.ball.carrierId) || null;
  }

  public togglePause() {
    this.isPaused = !this.isPaused;
  }

  public resetMatch() {
    this.matchTimeRemaining = this.config.matchDurationSeconds;
    this.score = { player: 0, cpu: 0 };
    this.initPlayers();
    this.setupKickoff('player');
    this.isPaused = false;
  }

  public updateConfig(newConfig: GameConfig) {
    this.config = newConfig;
    this.matchTimeRemaining = newConfig.matchDurationSeconds;
  }

  public setGamePace(pace: 'slow' | 'normal' | 'fast') {
    this.config.gamePace = pace;
    this.showMessage(
      pace === 'slow' ? '⏱️ ペース設定: ゆったり (思考重視)' : pace === 'fast' ? '⏱️ ペース設定: ハイスピード' : '⏱️ ペース設定: 標準',
      1.5
    );
  }

  public setThinkingAssist(enabled: boolean) {
    this.config.thinkingAssist = enabled;
    this.showMessage(enabled ? '🧠 思考アシスト (接近時スロー) ON' : '🧠 思考アシスト OFF', 1.5);
  }

  public queueAction(action: 'pass_far' | 'pass_near' | 'kick' | 'handoff') {
    if (this.queuedAction === action) {
      this.cancelQueuedAction();
    } else {
      this.queuedAction = action;
      this.queuedActionTimer = 2.5;
      const label =
        action === 'pass_far' ? '[Q] 奥パス' : action === 'pass_near' ? '[E] 手前パス' : action === 'kick' ? '[Ctrl] キック' : '[Space] ハンドオフ';
      this.showMessage(`📋 予約中: ${label} (自動発動)`, 1.5);
    }
  }

  public cancelQueuedAction() {
    this.queuedAction = null;
    this.queuedActionTimer = 0;
    this.showMessage('予約を解除しました', 1.0);
  }

  public start() {
    let lastTime = performance.now();
    const loop = (currentTime: number) => {
      const dt = Math.min((currentTime - lastTime) / 1000, 0.05); // Cap 50ms
      lastTime = currentTime;

      this.update(dt);
      this.render();

      this.animationFrameId = requestAnimationFrame(loop);
    };
    this.animationFrameId = requestAnimationFrame(loop);
  }

  public stop() {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    this.detachEvents();
  }
}
