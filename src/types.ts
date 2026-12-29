export type TeamType = 'player' | 'cpu';

export type GamePhase =
  | 'kickoff'
  | 'open_play'
  | 'tackled'
  | 'ruck'
  | 'try_scored'
  | 'conversion'
  | 'game_over';

export interface PlayerConfig {
  id: string;
  name: string;
  number: number;
  position: string;
  speed: number;
  power: number;
  tackleSkill: number;
  passSkill: number;
}

export interface TeamConfig {
  name: string;
  shortName: string;
  color: string;
  accentColor: string;
  players: PlayerConfig[];
}

export interface GameConfig {
  matchDurationSeconds: number;
  playerTeam: TeamConfig;
  cpuTeam: TeamConfig;
  pitch: {
    width: number;
    length: number;
    inGoalDepth: number;
  };
  difficulty: 'easy' | 'normal' | 'hard';
  soundVolume: number;
  gamePace?: 'slow' | 'normal' | 'fast';
  thinkingAssist?: boolean;
}

export interface PlayerEntity {
  id: string;
  team: TeamType;
  number: number;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingAngle: number;
  speed: number;
  power: number;
  tackleSkill: number;
  passSkill: number;
  stamina: number;
  isDashing: boolean;
  isUserControlled: boolean;
  state: 'running' | 'tackling' | 'tackled_falling' | 'on_ground' | 'rucking' | 'celebrating';
  fallTimer: number;
  tackleCooldown: number;
  handoffCooldown: number;
  diveTimer: number;
  tackledByPlayerId: string | null;
  fallAngle: number;
  roleHomeX: number;
  roleHomeY: number;
}

export interface BallEntity {
  x: number;
  y: number;
  z: number; // height for kicks/passes
  vx: number;
  vy: number;
  vz: number;
  carrierId: string | null;
  isPassed: boolean;
  isKicked: boolean;
  targetPlayerId: string | null;
  spin: number;
}

export interface TackleEvent {
  tacklerId: string;
  runnerId: string;
  type: 'smash' | 'drag' | 'handoff_repelled';
  x: number;
  y: number;
  duration: number;
  offloadWindowTimer: number; // seconds remaining to perform an offload pass
}

export interface RuckState {
  x: number;
  y: number;
  playerTeamStrength: number;
  cpuTeamStrength: number;
  progress: number; // 0 (CPU won) to 1 (Player won), 0.5 center
  timer: number;
  active: boolean;
}

export interface ConversionKickState {
  tryX: number;
  kickY: number;
  kickingTeam: TeamType;
  powerMeter: number;
  powerDirection: number;
  angleMeter: number;
  angleDirection: number;
  powerLocked: boolean;
  angleLocked: boolean;
  ballFlight: boolean;
  wind: number;
  isSuccess: boolean | null;
  timer: number;
}

export interface GameStateSnapshot {
  phase: GamePhase;
  matchTimeRemaining: number;
  score: {
    player: number;
    cpu: number;
  };
  ballPossession: TeamType;
  ballCarrierId: string | null;
  cameraY: number;
  ruckProgress: number;
  activeMessage: string | null;
  offloadActive: boolean;
  conversionState: ConversionKickState | null;
  playerStamina: number;
  isPaused: boolean;
  winner: TeamType | 'draw' | null;
  queuedAction: 'pass_far' | 'pass_near' | 'kick' | 'handoff' | null;
  gamePace: 'slow' | 'normal' | 'fast';
  thinkingAssist: boolean;
  isBulletTime: boolean;
}

export interface KeyState {
  ArrowUp: boolean;
  ArrowDown: boolean;
  ArrowLeft: boolean;
  ArrowRight: boolean;
  KeyW: boolean;
  KeyA: boolean;
  KeyS: boolean;
  KeyD: boolean;
  ShiftLeft: boolean;
  ShiftRight: boolean;
  KeyQ: boolean;
  KeyE: boolean;
  Space: boolean;
  ControlLeft: boolean;
  ControlRight: boolean;
  KeyK: boolean;
  KeyP: boolean;
  // Mouse
  mouseDown: boolean;
  mouseWorldX: number;
  mouseWorldY: number;
  mouseScreenX: number;
  mouseScreenY: number;
  mouseHoldTime: number;
  targetPassPlayerId: string | null;
  targetPassProgress: number;
}

export interface Particle {
  x: number;
  y: number;
  z?: number;
  vx: number;
  vy: number;
  vz?: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}
