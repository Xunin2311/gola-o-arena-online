export type Team = 0 | 1;
export type Role = "GK" | "FIXO" | "ALA_T" | "ALA_B" | "PIVO";
export type Difficulty = "easy" | "normal" | "hard" | "legend";
export type Mode = "1p" | "2p" | "demo";
export type Phase = "ready" | "play" | "goal" | "halftime" | "fulltime";

/** posição de origem do jogador no elenco */
export type Pos = "GK" | "ZAG" | "LAT" | "MEI" | "ATA";

export interface Attrs {
  pac: number; // velocidade
  sho: number; // finalização
  pas: number; // passe
  def: number; // marcação (para goleiros: reflexos/defesa)
  dri: number; // drible / controle
}

export interface SquadPlayer extends Attrs {
  id: string;
  name: string;
  nick: string;
  num: number;
  pos: Pos;
  ovr: number;
}

/** Time já resolvido para a partida (uniforme escolhido + 5 titulares em ordem GK, FIXO, ALA_T, ALA_B, PIVO) */
export interface TeamDef {
  id: string;
  name: string;
  short: string;
  shirt: string;
  trim: string;
  shorts: string;
  gk: string;
  lineup: SquadPlayer[];
}

export interface MatchConfig {
  mode: Mode;
  difficulty: Difficulty;
  /** duração real da partida em segundos */
  duration: number;
  teams: [TeamDef, TeamDef];
}

export interface Player {
  id: number;
  team: Team;
  role: Role;
  num: number;
  name: string;
  nick: string;
  pos: Pos;
  att: Attrs;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: number;
  r: number;
  homeFx: number;
  homeFy: number;
  dvx: number;
  dvy: number;
  wantSprint: boolean;
  stamina: number;
  sprinting: boolean;
  exhausted: boolean;
  noTouch: number;
  tackleCd: number;
  protect: number;
  slide: number;
  recover: number;
  runPhase: number;
  hold: number;
  holdGk: number;
  think: number;
  charge: number;
  kickAnim: number;
  skin: number;
  // memória da IA
  aiTx: number;
  aiTy: number;
  aiT: number;
  markId: number;
  gkReact: number;
  gkSeen: boolean;
}

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  rot: number;
  owner: Player | null;
  lastTouch: Player | null;
  passTarget: Player | null;
  passTimer: number;
  shotTeam: -1 | 0 | 1;
  shotOnTarget: boolean;
  gkErr: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: "confetti" | "puff";
  rot: number;
  vr: number;
}

export interface Stats {
  shots: [number, number];
  onTarget: [number, number];
  saves: [number, number];
  poss: [number, number];
}

export interface Hud {
  phase: Phase;
  score: [number, number];
  time: string;
  half: 1 | 2;
  paused: boolean;
  banner: string | null;
  sub: string | null;
  kickoffTeam: 0 | 1;
  kickoffPending: boolean;
  stats: Stats;
  teams: [TeamDef, TeamDef];
}

export interface AIParams {
  speed: number;
  think: number;
  tackleP: number;
  shootErr: number;
  shootRange: number;
  /** limiar de chance de gol (xG) para finalizar */
  shootXg: number;
  gk: number;
  slideP: number;
  aggr: number;
  /** inteligência tática 0..1 */
  iq: number;
}
