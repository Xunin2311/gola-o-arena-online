import {
  B,
  BALL_DAMP,
  BALL_R,
  BASE_SPEED,
  BOX_HALF,
  BOX_W,
  CIRCLE_R,
  CONTROL_SPEED,
  CX,
  CY,
  GK_R,
  GOAL_DEPTH,
  GOAL_HALF,
  L,
  PH,
  PLAYER_R,
  POST_R,
  PW,
  R,
  SPRINT_MULT,
  T,
} from "./constants";
import { angDiff, clamp, distToSeg } from "./math";
import { emptyInput, type Input, type TeamInput } from "./input";
import type { AudioFx } from "./audio";
import { Renderer } from "./render";
import { Renderer3D } from "./render3d";

/** interface comum entre o renderizador 3D (WebGL) e o 2D de reserva */
interface RendererLike {
  resize(cssW: number, cssH: number, dpr: number): void;
  draw(g: Game): void;
  dispose?(): void;
  /** campo exibido na vertical (tela em pé): os controles são girados 90° */
  portrait?: boolean;
}
import { celebrate, updateAI } from "./ai";
import { effectiveAttrs } from "./teams";
import type {
  AIParams,
  Ball,
  Difficulty,
  Hud,
  MatchConfig,
  Particle,
  Phase,
  Player,
  Role,
  Stats,
  Team,
} from "./types";

const STEP = 1 / 120;

export const PARAMS: Record<Difficulty | "ally", AIParams> = {
  easy: { speed: 0.92, think: 0.3, tackleP: 0.22, shootErr: 0.24, shootRange: 330, shootXg: 0.36, gk: 0.55, slideP: 0.06, aggr: 0.25, iq: 0.3 },
  normal: { speed: 0.98, think: 0.2, tackleP: 0.32, shootErr: 0.13, shootRange: 380, shootXg: 0.3, gk: 0.76, slideP: 0.25, aggr: 0.6, iq: 0.6 },
  hard: { speed: 1.03, think: 0.13, tackleP: 0.42, shootErr: 0.07, shootRange: 420, shootXg: 0.26, gk: 0.86, slideP: 0.55, aggr: 0.85, iq: 0.82 },
  legend: { speed: 1.07, think: 0.09, tackleP: 0.5, shootErr: 0.035, shootRange: 460, shootXg: 0.23, gk: 0.93, slideP: 0.8, aggr: 1, iq: 1 },
  ally: { speed: 0.98, think: 0.2, tackleP: 0.45, shootErr: 0.11, shootRange: 380, shootXg: 0.28, gk: 0.78, slideP: 0.15, aggr: 0.6, iq: 0.72 },
};

const SLOTS: { role: Role; fx: number; fy: number; num: number }[] = [
  { role: "GK", fx: 0.035, fy: 0.5, num: 1 },
  { role: "FIXO", fx: 0.24, fy: 0.5, num: 4 },
  { role: "ALA_T", fx: 0.4, fy: 0.22, num: 7 },
  { role: "ALA_B", fx: 0.4, fy: 0.78, num: 11 },
  { role: "PIVO", fx: 0.6, fy: 0.5, num: 9 },
];

type KickKind = "shot" | "pass" | "clear";

export class Game {
  readonly cfg: MatchConfig;
  readonly canvas: HTMLCanvasElement;
  private input: Input;
  private audio: AudioFx | null;
  private renderer: RendererLike;
  /** true quando o jogo está em 3D (WebGL); false no modo 2D de reserva */
  readonly is3D: boolean;
  private onHud: (h: Hud) => void;

  players: Player[] = [];
  ball: Ball;
  particles: Particle[] = [];
  score: [number, number] = [0, 0];
  phase: Phase = "ready";
  phaseTimer = 0;
  clock = 0;
  half: 1 | 2 = 1;
  htDone = false;
  firstKick: Team = 0;
  kickoffTeam: Team = 0;
  kickoffPending = true;
  paused = false;
  controlled: [Player | null, Player | null] = [null, null];
  chaserId: [number, number] = [-1, -1];
  scorer: Player | null = null;
  lastScoring: Team = 0;
  ownGoal = false;
  shake = 0;
  flash = 0;
  time = 0;
  banner: string | null = null;
  sub: string | null = null;
  stats: Stats = { shots: [0, 0], onTarget: [0, 0], saves: [0, 0], poss: [0, 0] };

  /** instante em que cada time recuperou a bola (usado em contra-ataques) */
  gainedAt: [number, number] = [-99, -99];
  lastPasser: Player | null = null;
  lastPassAt = -99;

  private lock: [number, number] = [0, 0];
  private prevIn: [TeamInput, TeamInput] = [emptyInput(), emptyInput()];
  private acc = 0;
  private last = 0;
  private raf = 0;
  private destroyed = false;
  private hudAt = 0;
  /** Online: o visitante só desenha estados enviados pelo anfitrião. */
  onlineGuest = false;
  onlineSample: ((now:number) => any) | null = null;
  onlineFourPlayers = false;
  onlineLocalSlot = 0;
  onlineSlotsInput: ((slot: number) => TeamInput) | null = null;
  onOnlineGoal: ((slot: number) => void) | null = null;
  private lastOnlineTouch: {playerId:number; slot:number} | null = null;
  private multiPrev: TeamInput[] = Array.from({length:8}, () => emptyInput());

  private playerForSlot(slot: number): Player | null {
    const id = (slot % 2) * 5 + 1 + Math.floor(slot / 2);
    return this.players.find(p => p.id === id) ?? null;
  }
  private noteOnlineTouch(p: Player) {
    if (!this.onOnlineGoal) return;
    const slot = this.onlineFourPlayers
      ? Array.from({length:8}, (_,i)=>i).find(i => this.playerForSlot(i) === p)
      : (this.controlled[p.team] === p ? p.team : undefined);
    this.lastOnlineTouch = slot === undefined ? null : {playerId:p.id,slot};
  }
  private rainTimer = 0;

  constructor(
    canvas: HTMLCanvasElement,
    cfg: MatchConfig,
    input: Input,
    audio: AudioFx | null,
    onHud: (h: Hud) => void
  ) {
    this.canvas = canvas;
    this.cfg = cfg;
    this.input = input;
    this.audio = audio;
    this.onHud = onHud;
    let r: RendererLike;
    let is3D = true;
    try {
      r = new Renderer3D(canvas, { lite: cfg.mode === "demo" });
    } catch (err) {
      // sem WebGL: cai para o modo 2D
      console.warn("WebGL indisponível, usando modo 2D.", err);
      r = new Renderer(canvas);
      is3D = false;
    }
    this.renderer = r;
    this.is3D = is3D;
    this.ball = {
      x: CX,
      y: CY,
      vx: 0,
      vy: 0,
      r: BALL_R,
      rot: 0,
      owner: null,
      lastTouch: null,
      passTarget: null,
      passTimer: 0,
      shotTeam: -1,
      shotOnTarget: false,
      gkErr: 0,
    };
    this.buildPlayers();
    this.setupKickoff(0);
    this.phase = "ready";
    this.phaseTimer = cfg.mode === "demo" ? 0.6 : 1.9;
  }

  // ───────────────────────── ciclo de vida ─────────────────────────

  start() {
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.renderer.dispose?.();
  }

  resize(cssW: number, cssH: number, dpr: number) {
    this.renderer.resize(cssW, cssH, dpr);
  }

  isPortrait() { return !!this.renderer.portrait; }

  setPaused(v: boolean) {
    this.paused = v;
    this.onHud(this.getHud());
  }

  rng() {
    return Math.random();
  }

  gauss() {
    return (Math.random() + Math.random() + Math.random() - 1.5) * 2;
  }

  private loop = (now: number) => {
    if (this.destroyed) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.paused && !this.onlineGuest) {
      this.acc += dt;
      let n = 0;
      while (this.acc >= STEP && n < 12) {
        this.step(STEP);
        this.acc -= STEP;
        n++;
      }
      if (n >= 12) this.acc = 0;
    }
    if (this.onlineGuest && this.onlineSample) {
      const sample = this.onlineSample(now);
      if (sample) this.applyOnlineSnapshot(sample);
    }
    this.renderer.draw(this);
    if (now - this.hudAt > 100) {
      this.hudAt = now;
      this.onHud(this.getHud());
      if (this.audio && this.cfg.mode !== "demo") {
        const b = this.ball;
        const dg = Math.min(Math.abs(b.x - L), Math.abs(b.x - R)) / PW;
        this.audio.setIntensity(this.phase === "play" ? clamp(1 - dg * 1.6, 0, 1) : 0.3);
      }
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  onlineSnapshot() {
    const id = (p: Player | null) => p?.id ?? null;
    return {
      // Só propriedades dinâmicas e visuais: nomes, atributos e IA não precisam
      // ser transmitidos a cada quadro; já existem na configuração da partida.
      players: this.players.map(p=>({x:p.x,y:p.y,vx:p.vx,vy:p.vy,face:p.face,runPhase:p.runPhase,slide:p.slide,recover:p.recover,kickAnim:p.kickAnim,charge:p.charge,stamina:p.stamina,exhausted:p.exhausted})),
      ball: {...this.ball, owner:id(this.ball.owner), lastTouch:id(this.ball.lastTouch), passTarget:id(this.ball.passTarget)},
      controlled: this.controlled.map(id), scorer:id(this.scorer),
      particles:this.particles, score:this.score, phase:this.phase, phaseTimer:this.phaseTimer,
      clock:this.clock, half:this.half, htDone:this.htDone, firstKick:this.firstKick,
      kickoffTeam:this.kickoffTeam, kickoffPending:this.kickoffPending, paused:this.paused,
      chaserId:this.chaserId, lastScoring:this.lastScoring, ownGoal:this.ownGoal,
      shake:this.shake, flash:this.flash, time:this.time, banner:this.banner, sub:this.sub, stats:this.stats,
    };
  }

  applyOnlineSnapshot(s: any) {
    if (!s || !Array.isArray(s.players) || s.players.length !== 10 || !s.ball || !Array.isArray(s.score)) return;
    // Preserva a identidade de cada jogador: o renderizador e a bola guardam referências.
    s.players.forEach((p: Player, i: number) => Object.assign(this.players[i], p));
    const byId = (id: number | null) => this.players.find(p => p.id === id) ?? null;
    Object.assign(this.ball, s.ball, {owner:byId(s.ball.owner),lastTouch:byId(s.ball.lastTouch),passTarget:byId(s.ball.passTarget)});
    this.controlled = [byId(s.controlled?.[0]),byId(s.controlled?.[1])];
    if (this.onlineFourPlayers) this.controlled[this.onlineLocalSlot % 2 as Team] = this.playerForSlot(this.onlineLocalSlot);
    this.scorer = byId(s.scorer);
    for (const key of ['particles','score','phase','phaseTimer','clock','half','htDone','firstKick','kickoffTeam','kickoffPending','paused','chaserId','lastScoring','ownGoal','shake','flash','time','banner','sub','stats'] as const) {
      if (s[key] !== undefined) (this as any)[key] = s[key];
    }
  }

  // ───────────────────────── criação ─────────────────────────

  isHuman(t: Team): boolean {
    if (this.cfg.mode === "2p") return true;
    if (this.cfg.mode === "1p") return t === 0;
    return false;
  }

  isControlled(p: Player): boolean {
    return this.onlineFourPlayers ? Array.from({length:8},(_,i)=>this.playerForSlot(i)).includes(p) : this.isHuman(p.team) && this.controlled[p.team] === p;
  }

  params(team: Team): AIParams {
    if (this.cfg.mode === "demo") return PARAMS.normal;
    if (this.isHuman(team)) return PARAMS.ally;
    return PARAMS[this.cfg.difficulty];
  }

  private buildPlayers() {
    for (const team of [0, 1] as Team[]) {
      SLOTS.forEach((s, i) => {
        const gk = s.role === "GK";
        const sp = this.cfg.teams[team].lineup[i];
        const a = effectiveAttrs(sp, i);
        this.players.push({
          id: team * 5 + i,
          team,
          role: s.role,
          num: sp.num,
          name: sp.name,
          nick: sp.nick,
          pos: sp.pos,
          att: a,
          aiTx: 0,
          aiTy: 0,
          aiT: Math.random() * 0.2,
          markId: -1,
          gkReact: 0,
          gkSeen: false,
          x: CX,
          y: CY,
          vx: 0,
          vy: 0,
          face: team === 0 ? 0 : Math.PI,
          r: gk ? GK_R : PLAYER_R,
          homeFx: s.fx,
          homeFy: s.fy,
          dvx: 0,
          dvy: 0,
          wantSprint: false,
          stamina: 1,
          sprinting: false,
          exhausted: false,
          noTouch: 0,
          tackleCd: 0,
          protect: 0,
          slide: 0,
          recover: 0,
          runPhase: Math.random() * 6,
          hold: 0,
          holdGk: 0,
          think: Math.random() * 0.3,
          charge: 0,
          kickAnim: 0,
          skin: (team * 5 + i * 3 + 1) % 5,
        });
      });
    }
  }

  homePos(team: Team, fx: number, fy: number) {
    return { x: team === 0 ? L + fx * PW : R - fx * PW, y: T + fy * PH };
  }

  setupKickoff(team: Team) {
    this.kickoffTeam = team;
    this.kickoffPending = true;
    const b = this.ball;
    let kicker: Player | null = null;
    for (const p of this.players) {
      const isKicker = p.team === team && p.role === "PIVO";
      let fx = p.homeFx;
      let fy = p.homeFy;
      switch (p.role) {
        case "FIXO":
          fx = 0.2;
          break;
        case "ALA_T":
          fx = 0.33;
          fy = 0.24;
          break;
        case "ALA_B":
          fx = 0.33;
          fy = 0.76;
          break;
        case "PIVO":
          fx = isKicker ? 0.5 - 24 / PW : 0.36;
          break;
        default:
          break;
      }
      const pos = this.homePos(p.team, fx, fy);
      p.x = pos.x;
      p.y = pos.y;
      p.vx = p.vy = p.dvx = p.dvy = 0;
      p.face = p.team === 0 ? 0 : Math.PI;
      p.noTouch = p.tackleCd = p.protect = p.slide = p.recover = 0;
      p.charge = 0;
      p.hold = 0;
      p.holdGk = 0;
      p.sprinting = false;
      p.wantSprint = false;
      p.stamina = 1;
      p.exhausted = false;
      if (isKicker) kicker = p;
    }
    b.x = CX;
    b.y = CY;
    b.vx = b.vy = 0;
    b.owner = kicker;
    b.lastTouch = kicker;
    b.passTarget = null;
    b.passTimer = 0;
    b.shotTeam = -1;
    b.shotOnTarget = false;
    for (const t of [0, 1] as Team[]) {
      this.controlled[t] = this.isHuman(t)
        ? this.players.find((p) => p.team === t && p.role === "PIVO") ?? null
        : null;
      this.lock[t] = 0;
    }
  }

  // ───────────────────────── passo de simulação ─────────────────────────

  private step(dt: number) {
    this.time += dt;
    this.tickTimers(dt);
    this.updateParticles(dt);
    this.shake = Math.max(0, this.shake - dt * 2.2);
    this.flash = Math.max(0, this.flash - dt * 2.4);

    switch (this.phase) {
      case "ready":
        this.updateBall(dt);
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.phase = "play";
          this.audio?.whistle(1);
        }
        break;
      case "play":
        this.updatePlay(dt);
        break;
      case "goal":
        celebrate(this);
        this.movePlayers(dt);
        this.updateBall(dt);
        this.rainTimer -= dt;
        if (this.rainTimer <= 0) {
          this.rainTimer = 0.03;
          this.spawnRain();
        }
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) this.afterStop();
        break;
      case "halftime":
        this.phaseTimer -= dt;
        if (this.phaseTimer <= 0) {
          this.half = 2;
          this.banner = null;
          this.sub = null;
          this.setupKickoff((1 - this.firstKick) as Team);
          this.phase = "ready";
          this.phaseTimer = 1.7;
        }
        break;
      case "fulltime":
        break;
    }
  }

  private tickTimers(dt: number) {
    for (const p of this.players) {
      p.holdGk -= dt; // contador do goleiro: quando zera, ele sai jogando
      if (p.noTouch > 0) p.noTouch -= dt;
      if (p.tackleCd > 0) p.tackleCd -= dt;
      if (p.protect > 0) p.protect -= dt;
      if (p.kickAnim > 0) p.kickAnim -= dt;
      if (p.slide <= 0 && p.recover > 0) p.recover -= dt;
    }
  }

  private updatePlay(dt: number) {
    this.clock += dt;
    this.humanControl(dt);
    updateAI(this, dt);
    this.movePlayers(dt);
    this.updateBall(dt);
    this.ballInteract();
    this.checkGoal();

    const b = this.ball;
    if (this.kickoffPending && Math.hypot(b.x - CX, b.y - CY) > 30) this.kickoffPending = false;

    // posse de bola
    if (b.owner) {
      b.owner.hold += dt;
      this.stats.poss[b.owner.team] += dt;
    } else if (b.lastTouch) {
      this.stats.poss[b.lastTouch.team] += dt * 0.6;
    }

    if (this.phase === "play") this.checkTime();
  }

  private checkTime() {
    if (this.clock >= this.cfg.duration) {
      this.clock = this.cfg.duration;
      this.endMatch();
    } else if (!this.htDone && this.clock >= this.cfg.duration / 2) {
      this.startHalftime();
    }
  }

  private startHalftime() {
    this.htDone = true;
    this.phase = "halftime";
    this.phaseTimer = 3.6;
    this.banner = "INTERVALO";
    this.sub = `${this.score[0]} x ${this.score[1]}`;
    this.ball.owner = null;
    this.audio?.whistle(2);
  }

  private endMatch() {
    this.phase = "fulltime";
    this.banner = null;
    this.ball.owner = null;
    for (const p of this.players) p.dvx = p.dvy = 0;
    this.audio?.whistle(3);
    if (this.isHuman(0) && this.score[0] > this.score[1]) this.spawnConfetti(CX, CY, 0, 120);
    else if (this.isHuman(1) && this.score[1] > this.score[0]) this.spawnConfetti(CX, CY, 1, 120);
  }

  private afterStop() {
    this.banner = null;
    this.sub = null;
    if (this.clock >= this.cfg.duration) {
      this.endMatch();
      return;
    }
    if (!this.htDone && this.clock >= this.cfg.duration / 2) {
      this.startHalftime();
      return;
    }
    this.setupKickoff(this.kickoffTeam);
    this.phase = "ready";
    this.phaseTimer = this.cfg.mode === "demo" ? 0.6 : 1.6;
  }

  // ───────────────────────── controle humano ─────────────────────────

  private humanControl(dt: number) {
    if (this.onlineFourPlayers && this.onlineSlotsInput) {
      for (let slot = 0; slot < 8; slot++) {
        const me = this.playerForSlot(slot);
        if (!me) continue;
        const inp = this.onlineSlotsInput(slot);
        // O anfitrião envia seu controle em coordenadas da própria tela; demais já chegam girados.
        if (slot === 0 && this.renderer.portrait) {const x=inp.x; inp.x=-inp.y; inp.y=x;}
        this.controlHuman(me, inp, this.multiPrev[slot], dt);
        this.multiPrev[slot] = {...inp};
      }
      this.controlled[0] = this.playerForSlot(this.onlineLocalSlot % 2 === 0 ? this.onlineLocalSlot : 0);
      this.controlled[1] = this.playerForSlot(this.onlineLocalSlot % 2 === 1 ? this.onlineLocalSlot : 1);
      return;
    }
    for (const t of [0, 1] as Team[]) {
      if (!this.isHuman(t)) continue;
      const inp = this.input.get(t, this.cfg.mode);
      if (this.renderer.portrait && !(t === 1 && this.input.onlineRemote)) {
        // câmera girada: "para cima" na tela = direção +x do campo; "direita" = +y
        const ix = inp.x;
        inp.x = -inp.y;
        inp.y = ix;
      }
      this.autoSwitch(t, dt);
      const me = this.controlled[t];
      for (const p of this.players) if (p.team === t && p !== me) p.charge = 0;
      if (me) {
        this.controlHuman(me, inp, this.prevIn[t], dt);
        // segurança: goleiro humano parado com a bola por muito tempo sai jogando
        if (me.role === "GK" && this.ball.owner === me && me.holdGk < -4) {
          const dir = me.team === 0 ? 1 : -1;
          this.kick(me, (dir > 0 ? 0 : Math.PI) + this.gauss() * 0.15, 660, "clear");
        }
      }
      this.prevIn[t] = { ...inp };
    }
  }

  private autoSwitch(t: Team, dt: number) {
    this.lock[t] = Math.max(0, this.lock[t] - dt);
    const b = this.ball;
    if (b.owner && b.owner.team === t) {
      this.controlled[t] = b.owner; // inclui o goleiro com a bola
      return;
    }
    if (this.lock[t] > 0) return;
    const px = b.x + b.vx * 0.12;
    const py = b.y + b.vy * 0.12;
    let best = this.controlled[t];
    let bd = best ? Math.hypot(best.x - px, best.y - py) : 1e9;
    for (const p of this.players) {
      if (p.team !== t || p.role === "GK" || p === this.controlled[t]) continue;
      const d = Math.hypot(p.x - px, p.y - py);
      if (d < bd - 28) {
        best = p;
        bd = d;
      }
    }
    this.controlled[t] = best;
  }

  private switchPlayer(t: Team) {
    const b = this.ball;
    const cur = this.controlled[t];
    const list = this.players
      .filter((p) => p.team === t && p.role !== "GK")
      .sort((a, c) => Math.hypot(a.x - b.x, a.y - b.y) - Math.hypot(c.x - b.x, c.y - b.y));
    const next = list[0] === cur ? list[1] : list[0];
    if (next) {
      this.controlled[t] = next;
      this.lock[t] = 0.9;
    }
  }

  private controlHuman(me: Player, inp: TeamInput, prev: TeamInput, dt: number) {
    const b = this.ball;
    const rawMag = Math.hypot(inp.x, inp.y);
    const mag = Math.min(1, rawMag);
    const nx = rawMag > 0.001 ? inp.x / rawMag : 0;
    const ny = rawMag > 0.001 ? inp.y / rawMag : 0;
    const hasBall = b.owner === me;

    me.wantSprint = inp.sprint && mag > 0.1 && !me.exhausted && me.stamina > 0.01;
    const speed = this.speedOf(me, hasBall) * (me.wantSprint ? SPRINT_MULT : 1) * (1 - 0.28 * me.charge);
    me.dvx = nx * mag * speed;
    me.dvy = ny * mag * speed;

    const nearFree = !b.owner && Math.hypot(me.x - b.x, me.y - b.y) < me.r + b.r + 16;
    if (inp.shoot) {
      if (hasBall || nearFree) me.charge = Math.min(1, me.charge + dt / 0.7);
      else me.charge = 0; // perdeu a bola com o botão pressionado
    }

    const pressed = inp.shoot && !prev.shoot;
    const released = !inp.shoot && prev.shoot;

    if (pressed && !hasBall && !nearFree && b.passTarget !== me) {
      const dx = mag > 0.3 ? nx : Math.cos(me.face);
      const dy = mag > 0.3 ? ny : Math.sin(me.face);
      this.startSlide(me, dx, dy);
    }
    if (released) {
      if (me.charge > 0 && (hasBall || nearFree)) {
        this.humanShot(me, inp, Math.max(0.3, me.charge));
      }
      me.charge = 0;
    }
    if (!inp.shoot) me.charge = 0;

    if (inp.pass && !prev.pass) {
      if (hasBall) this.humanPass(me, inp);
      else if (!this.onlineFourPlayers) this.switchPlayer(me.team);
    }
  }

  private humanShot(me: Player, inp: TeamInput, power: number) {
    const m = Math.hypot(inp.x, inp.y);
    let ang = m > 0.3 ? Math.atan2(inp.y, inp.x) : me.face;
    if (me.role === "GK") {
      // goleiro: bola comprida para o ataque (não conta como chute)
      const dir = me.team === 0 ? 1 : -1;
      ang = m > 0.3 ? ang : dir > 0 ? 0 : Math.PI;
      ang += this.gauss() * 0.05 * ((100 - me.att.pas) / 100 + 0.3);
      this.kick(me, ang, 620 + 260 * power, "clear");
      return;
    }
    ang = this.assistAim(me, ang);
    this.kick(me, ang, 380 + 760 * power, "shot");
  }

  /** Pequena ajuda de mira: puxa chutes quase no alvo para dentro do gol. */
  private assistAim(p: Player, ang: number): number {
    const goalX = p.team === 0 ? R : L;
    const dist = Math.hypot(goalX - p.x, CY - p.y);
    const toGoal = Math.atan2(CY - p.y, goalX - p.x);
    if (Math.abs(angDiff(ang, toGoal)) > 0.6 || dist > 600) return ang;
    const c = Math.cos(ang);
    if (Math.abs(c) < 0.2) return ang;
    const ty = p.y + Math.tan(ang) * (goalX - p.x);
    const off = ty - CY;
    if (Math.abs(off) > GOAL_HALF - 6 && Math.abs(off) < GOAL_HALF + 75) {
      const target = CY + Math.sign(off) * (GOAL_HALF - 14);
      return Math.atan2(target - p.y, goalX - p.x);
    }
    return ang;
  }

  private humanPass(me: Player, inp: TeamInput) {
    const m = Math.hypot(inp.x, inp.y);
    const hasDir = m > 0.3;
    const ax = hasDir ? inp.x / m : Math.cos(me.face);
    const ay = hasDir ? inp.y / m : Math.sin(me.face);
    const r = this.findPass(me, ax, ay, true, 0.25) ?? this.findPass(me, ax, ay, false, 0.25);
    if (r) this.passTo(me, r.player);
    else this.kick(me, Math.atan2(ay, ax), 520, "clear");
  }

  // ───────────────────────── ações de bola ─────────────────────────

  findPass(
    p: Player,
    ax: number,
    ay: number,
    hasDir: boolean,
    fwdBias: number
  ): { player: Player; score: number } | null {
    const dir = p.team === 0 ? 1 : -1;
    let best: Player | null = null;
    let bs = -1e9;
    for (const t of this.players) {
      if (t.team !== p.team || t === p || t.role === "GK") continue;
      const vx = t.x - p.x;
      const vy = t.y - p.y;
      const d = Math.hypot(vx, vy);
      if (d < 60 || d > 760) continue;
      const cosv = (vx * ax + vy * ay) / d;
      if (hasDir && cosv < 0.45) continue;
      let s = cosv * (hasDir ? 2.2 : 0.5) + ((vx * dir) / d) * fwdBias - d / 1200;
      for (const o of this.players) {
        if (o.team === p.team || o.role === "GK") continue;
        const ld = distToSeg(o.x, o.y, p.x, p.y, t.x, t.y);
        if (ld < 28) s -= 1.4;
        else if (ld < 50) s -= 0.45;
        if (Math.hypot(o.x - t.x, o.y - t.y) < 58) s -= 0.5;
      }
      if (s > bs) {
        bs = s;
        best = t;
      }
    }
    return best ? { player: best, score: bs } : null;
  }

  passTo(p: Player, t: Player) {
    const b = this.ball;
    const lead = 0.38;
    const tx = clamp(t.x + t.vx * lead, L + 10, R - 10);
    const ty = clamp(t.y + t.vy * lead, T + 10, B - 10);
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    const speed = clamp(d * BALL_DAMP + 230, 380, 760);
    this.kick(p, Math.atan2(dy, dx), speed, "pass");
    this.lastPasser = p;
    this.lastPassAt = this.time;
    b.passTarget = t;
    b.passTimer = d / speed + 0.8;
    if (!this.onlineFourPlayers && this.isHuman(p.team) && t.role !== "GK") {
      this.controlled[p.team] = t;
      this.lock[p.team] = 0.5;
    }
  }

  aiPass(p: Player, mode: "pressure" | "advance" | "any"): boolean {
    const dir = p.team === 0 ? 1 : -1;
    const r = this.findPass(p, dir, 0, false, mode === "advance" ? 1.0 : 0.8);
    if (!r) return false;
    const t = r.player;
    if (mode === "advance" && ((t.x - p.x) * dir < 70 || r.score < 0.15)) return false;
    if (mode === "pressure" && r.score < -0.6) return false;
    this.passTo(p, t);
    return true;
  }

  /** Finalização da IA: escolhe o canto mais longe do goleiro e livre de bloqueios. */
  aiShoot(p: Player) {
    const par = this.params(p.team);
    const goalX = p.team === 0 ? R : L;
    const gk = this.players.find((q) => q.team !== p.team && q.role === "GK");
    const dist = Math.hypot(goalX - p.x, CY - p.y);
    let bestY = CY;
    let bs = -1e9;
    for (const f of [-0.8, -0.55, -0.25, 0.25, 0.55, 0.8]) {
      const ty = CY + f * GOAL_HALF;
      let s = gk ? Math.abs(ty - gk.y) : 40;
      for (const o of this.players) {
        if (o.team === p.team || o.role === "GK") continue;
        if (distToSeg(o.x, o.y, p.x, p.y, goalX, ty) < 24) s -= 70;
      }
      s += this.rng() * 36 * (1.05 - par.iq);
      if (s > bs) {
        bs = s;
        bestY = ty;
      }
    }
    const err = this.gauss() * par.shootErr * clamp(dist / 350, 0.5, 1.4);
    const ang = Math.atan2(bestY - p.y, goalX - p.x) + err;
    const power = dist > 380 ? 0.85 + this.rng() * 0.15 : 0.7 + this.rng() * 0.3;
    this.kick(p, ang, 380 + 760 * power, "shot");
  }

  /** velocidade de corrida do jogador (atributo de velocidade e controle de bola) */
  speedOf(p: Player, hasBall: boolean): number {
    let v = BASE_SPEED * (p.role === "GK" ? 1 + (p.att.pac - 60) / 300 : 1 + (p.att.pac - 72) / 200);
    if (hasBall) v *= 0.9 + clamp((p.att.dri - 40) / 60, 0, 1) * 0.09;
    return v;
  }

  /** habilidade do goleiro (parâmetro de dificuldade + atributo do jogador) */
  gkSkill(gk: Player): number {
    return clamp(this.params(gk.team).gk + (gk.att.def - 80) / 100 * 0.6, 0.3, 0.97);
  }

  kick(p: Player, ang: number, speed: number, kind: KickKind) {
    const b = this.ball;
    if (kind === "shot") {
      ang += this.gauss() * ((100 - p.att.sho) / 100) * 0.07;
      speed *= 1 + (p.att.sho - 72) / 200;
    } else if (kind === "pass") {
      ang += this.gauss() * ((100 - p.att.pas) / 100) * 0.05;
    }
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    b.owner = null;
    b.x = p.x + c * (p.r + b.r + 2);
    b.y = p.y + s * (p.r + b.r + 2);
    b.vx = c * speed + p.vx * 0.12;
    b.vy = s * speed + p.vy * 0.12;
    b.lastTouch = p;
    this.noteOnlineTouch(p);
    b.passTarget = null;
    b.shotTeam = -1;
    b.shotOnTarget = false;
    const gkOpp = this.players.find((q) => q.team !== p.team && q.role === "GK");
    const skillOpp = gkOpp ? this.gkSkill(gkOpp) : 0.7;
    b.gkErr = (this.rng() - 0.5) * 2 * (1 - skillOpp) * 120;
    p.noTouch = 0.26;
    p.hold = 0;
    p.kickAnim = 0.22;
    p.charge = 0;

    if (kind === "shot") {
      const goalX = p.team === 0 ? R : L;
      const dx = goalX - b.x;
      let on = false;
      if (c * Math.sign(dx) > 0.05) {
        const t = dx / c;
        on = Math.abs(b.y + s * t - CY) < GOAL_HALF - 2;
      }
      const dist = Math.hypot(dx, CY - b.y);
      const diff = Math.abs(angDiff(ang, Math.atan2(CY - b.y, dx)));
      if (on || (dist < 460 && diff < 0.6)) {
        this.stats.shots[p.team]++;
        if (on) this.stats.onTarget[p.team]++;
        b.shotTeam = p.team;
        b.shotOnTarget = on;
      }
      this.audio?.kick((speed - 380) / 760);
    } else if (kind === "pass") {
      this.audio?.pass();
    } else {
      this.audio?.kick(0.4);
    }
    this.puff(b.x, b.y, 4, "rgba(255,255,255,0.7)");
  }

  startSlide(p: Player, dx: number, dy: number) {
    if (p.slide > 0 || p.recover > 0 || this.phase !== "play") return;
    const m = Math.hypot(dx, dy) || 1;
    p.slide = 0.34;
    p.vx = (dx / m) * 560;
    p.vy = (dy / m) * 560;
    p.face = Math.atan2(dy, dx);
    p.charge = 0;
    this.audio?.slide();
    this.puff(p.x, p.y, 7, "rgba(225,235,210,0.7)");
  }

  takePossession(p: Player) {
    const b = this.ball;
    const prevTeam = b.lastTouch ? b.lastTouch.team : -1;
    if (prevTeam !== p.team) this.gainedAt[p.team] = this.time;
    b.owner = p;
    b.lastTouch = p;
    this.noteOnlineTouch(p);
    b.passTarget = null;
    b.shotTeam = -1;
    b.shotOnTarget = false;
    p.hold = 0;
    p.charge = 0;
    // o jogador assume também o goleiro quando ele pega a bola
    if (!this.onlineFourPlayers && this.isHuman(p.team)) this.controlled[p.team] = p;
  }

  private attemptTackle(tk: Player, o: Player) {
    if (o.protect > 0) return;
    const par = this.params(tk.team);
    tk.tackleCd = 0.5;
    let pr = tk.role === "GK" ? 0.7 : tk.slide > 0 ? 0.85 : par.tackleP;
    pr *= clamp(1 + ((tk.att.def - o.att.dri) / 100) * 0.9, 0.55, 1.45);
    pr = Math.min(pr, 0.95);
    if (o.sprinting) pr *= 0.8;
    if (this.rng() >= pr) return;
    const b = this.ball;
    this.audio?.tackle();
    if (this.rng() < 0.32 && tk.role !== "GK") {
      // bola solta
      const a = Math.atan2(b.y - o.y, b.x - o.x) + (this.rng() - 0.5) * 1.2;
      b.owner = null;
      b.lastTouch = tk;
      this.noteOnlineTouch(tk);
      b.vx = Math.cos(a) * 250;
      b.vy = Math.sin(a) * 250;
      o.noTouch = 0.35;
      this.puff(b.x, b.y, 5, "rgba(255,255,255,0.6)");
    } else {
      this.takePossession(tk);
      tk.protect = 0.45;
      o.noTouch = 0.45;
      if (tk.role === "GK") tk.holdGk = 0.7 + this.rng() * 0.5;
    }
  }

  // ───────────────────────── movimento ─────────────────────────

  private movePlayers(dt: number) {
    const acc = 1 - Math.exp(-9 * dt);
    const b = this.ball;
    for (const p of this.players) {
      if (p.slide > 0) {
        p.slide -= dt;
        const f = Math.exp(-1.6 * dt);
        p.vx *= f;
        p.vy *= f;
        if (p.slide <= 0) p.recover = 0.5;
      } else {
        const k = p.recover > 0 ? 0.3 : 1;
        p.vx += (p.dvx * k - p.vx) * acc;
        p.vy += (p.dvy * k - p.vy) * acc;
      }

      const sp = Math.hypot(p.vx, p.vy);
      if (p.wantSprint && sp > 40) {
        p.stamina -= dt * 0.3;
        p.sprinting = true;
        if (p.stamina <= 0) {
          p.stamina = 0;
          p.exhausted = true;
        }
      } else {
        p.sprinting = false;
        p.stamina = Math.min(1, p.stamina + dt * 0.17);
        if (p.exhausted && p.stamina > 0.3) p.exhausted = false;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // limites
      let minX = L + p.r;
      let maxX = R - p.r;
      let minY = T + p.r;
      let maxY = B - p.r;
      if (p.role === "GK") {
        if (p.team === 0) maxX = L + BOX_W - 18;
        else minX = R - BOX_W + 18;
        minY = CY - BOX_HALF + p.r;
        maxY = CY + BOX_HALF - p.r;
      }
      if (p.x < minX) {
        p.x = minX;
        if (p.vx < 0) p.vx = 0;
      } else if (p.x > maxX) {
        p.x = maxX;
        if (p.vx > 0) p.vx = 0;
      }
      if (p.y < minY) {
        p.y = minY;
        if (p.vy < 0) p.vy = 0;
      } else if (p.y > maxY) {
        p.y = maxY;
        if (p.vy > 0) p.vy = 0;
      }

      // direção do corpo
      if (p.slide > 0) {
        p.face = Math.atan2(p.vy, p.vx);
      } else if (Math.hypot(p.dvx, p.dvy) > 25) {
        const target = Math.atan2(p.dvy, p.dvx);
        p.face += angDiff(target, p.face) * Math.min(1, 15 * dt);
      } else if (b.owner !== p && p.role !== "GK") {
        const target = Math.atan2(b.y - p.y, b.x - p.x);
        p.face += angDiff(target, p.face) * Math.min(1, 5 * dt);
      }
      p.runPhase += sp * dt * 0.075;
    }

    // colisão entre jogadores
    const ps = this.players;
    for (let i = 0; i < ps.length; i++) {
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i];
        const c = ps[j];
        const dx = c.x - a.x;
        const dy = c.y - a.y;
        const min = a.r + c.r;
        if (Math.abs(dx) > min || Math.abs(dy) > min) continue;
        const d = Math.hypot(dx, dy);
        if (d >= min || d < 0.001) continue;
        const nx = dx / d;
        const ny = dy / d;
        const o = (min - d) / 2;
        a.x -= nx * o;
        a.y -= ny * o;
        c.x += nx * o;
        c.y += ny * o;
        const rv = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
        if (rv < 0) {
          a.vx += nx * rv * 0.65;
          a.vy += ny * rv * 0.65;
          c.vx -= nx * rv * 0.65;
          c.vy -= ny * rv * 0.65;
        }
      }
    }

    // restrições de saída de bola
    if (this.kickoffPending && this.phase === "play") {
      const kt = this.kickoffTeam;
      for (const p of ps) {
        const exempt = p.team === kt && p.role === "PIVO";
        if (p.team !== kt) {
          const dx = p.x - CX;
          const dy = p.y - CY;
          const d = Math.hypot(dx, dy) || 1;
          if (d < CIRCLE_R + p.r) {
            p.x = CX + (dx / d) * (CIRCLE_R + p.r);
            p.y = CY + (dy / d) * (CIRCLE_R + p.r);
          }
        }
        if (!exempt) {
          if (p.team === 0 && p.x > CX - p.r) p.x = CX - p.r;
          if (p.team === 1 && p.x < CX + p.r) p.x = CX + p.r;
        }
      }
    }
  }

  // ───────────────────────── bola ─────────────────────────

  private updateBall(dt: number) {
    const b = this.ball;
    if (b.passTimer > 0) {
      b.passTimer -= dt;
      if (b.passTimer <= 0) b.passTarget = null;
    }
    const o = b.owner;
    if (o) {
      const bob = Math.sin(o.runPhase * 2) * 2.2;
      const d = o.r + b.r + 1 + bob;
      const tx = o.x + Math.cos(o.face) * d;
      const ty = o.y + Math.sin(o.face) * d;
      const k = 1 - Math.exp(-26 * dt);
      b.x += (tx - b.x) * k;
      b.y += (ty - b.y) * k;
      b.vx = o.vx;
      b.vy = o.vy;
      b.rot += (Math.hypot(o.vx, o.vy) * dt) / b.r * 0.5;
      this.ballWalls(0);
      return;
    }
    let damp = Math.exp(-BALL_DAMP * dt);
    if (b.x < L || b.x > R) damp *= Math.exp(-2.5 * dt); // rede amortece
    b.vx *= damp;
    b.vy *= damp;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp < 6) {
      b.vx = 0;
      b.vy = 0;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.rot += (sp * dt) / b.r * 0.5;
    this.ballWalls(0.78);
  }

  private ballWalls(e: number) {
    const b = this.ball;
    const r = b.r;
    const owned = !!b.owner;

    // traves
    const posts: [number, number][] = [
      [L, CY - GOAL_HALF],
      [L, CY + GOAL_HALF],
      [R, CY - GOAL_HALF],
      [R, CY + GOAL_HALF],
    ];
    for (const [px, py] of posts) {
      const dx = b.x - px;
      const dy = b.y - py;
      if (Math.abs(dx) > r + POST_R || Math.abs(dy) > r + POST_R) continue;
      const d = Math.hypot(dx, dy);
      const m = r + POST_R;
      if (d < m && d > 0.001) {
        const nx = dx / d;
        const ny = dy / d;
        b.x = px + nx * m;
        b.y = py + ny * m;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          const ee = owned ? 0 : 0.8;
          b.vx -= (1 + ee) * vn * nx;
          b.vy -= (1 + ee) * vn * ny;
          if (!owned && -vn > 180) {
            this.audio?.post();
            this.shake = Math.max(this.shake, 0.3);
          }
        }
      }
    }

    const inL = b.x < L;
    const inR = b.x > R;
    if (inL || inR) {
      // dentro da rede
      if (inL && b.x - r < L - GOAL_DEPTH) {
        b.x = L - GOAL_DEPTH + r;
        b.vx = -b.vx * 0.2;
        b.vy *= 0.6;
      }
      if (inR && b.x + r > R + GOAL_DEPTH) {
        b.x = R + GOAL_DEPTH - r;
        b.vx = -b.vx * 0.2;
        b.vy *= 0.6;
      }
      if (b.y - r < CY - GOAL_HALF) {
        b.y = CY - GOAL_HALF + r;
        b.vy = -b.vy * 0.3;
      }
      if (b.y + r > CY + GOAL_HALF) {
        b.y = CY + GOAL_HALF - r;
        b.vy = -b.vy * 0.3;
      }
      return;
    }

    const hit = (v: number) => {
      if (!owned && v > 160) this.audio?.bounce(v);
    };
    if (b.y - r < T) {
      b.y = T + r;
      if (b.vy < 0) {
        hit(-b.vy);
        b.vy = -b.vy * e;
      }
    } else if (b.y + r > B) {
      b.y = B - r;
      if (b.vy > 0) {
        hit(b.vy);
        b.vy = -b.vy * e;
      }
    }
    const inMouth = Math.abs(b.y - CY) < GOAL_HALF;
    if (!inMouth) {
      if (b.x - r < L) {
        b.x = L + r;
        if (b.vx < 0) {
          hit(-b.vx);
          b.vx = -b.vx * e;
        }
      } else if (b.x + r > R) {
        b.x = R - r;
        if (b.vx > 0) {
          hit(b.vx);
          b.vx = -b.vx * e;
        }
      }
    }
  }

  private ballInteract() {
    const b = this.ball;
    const o = b.owner;
    if (o) {
      if (o.role === "GK") return;
      for (const p of this.players) {
        if (p.team === o.team || p.tackleCd > 0 || p.noTouch > 0 || p.recover > 0.15) continue;
        const d = Math.hypot(p.x - b.x, p.y - b.y);
        if (d < p.r + b.r + 2) this.attemptTackle(p, o);
        if (this.ball.owner !== o) break;
      }
      return;
    }

    let best: Player | null = null;
    let bd = Infinity;
    for (const p of this.players) {
      if (p.noTouch > 0 || p.recover > 0.1) continue;
      const d = Math.hypot(p.x - b.x, p.y - b.y);
      const reach = p.r + b.r + (p.role === "GK" ? 8 : 3);
      if (d < reach && d < bd) {
        bd = d;
        best = p;
      }
    }
    if (!best) return;
    const p = best;
    const sp = Math.hypot(b.vx, b.vy);

    if (p.slide > 0) {
      // bote de carrinho: afasta a bola
      const a = Math.atan2(p.vy, p.vx);
      b.vx = Math.cos(a) * 500;
      b.vy = Math.sin(a) * 500;
      b.lastTouch = p;
    this.noteOnlineTouch(p);
      b.passTarget = null;
      p.noTouch = 0.3;
      this.audio?.tackle();
      return;
    }
    if (p.role === "GK") {
      this.gkTouch(p, sp);
      return;
    }
    if (sp <= CONTROL_SPEED) this.takePossession(p);
    else this.deflect(p, 0.5);
  }

  private deflect(p: Player, e: number) {
    const b = this.ball;
    let nx = b.x - p.x;
    let ny = b.y - p.y;
    const d = Math.hypot(nx, ny) || 1;
    nx /= d;
    ny /= d;
    const vn = (b.vx - p.vx) * nx + (b.vy - p.vy) * ny;
    if (vn >= 0) return;
    b.vx -= (1 + e) * vn * nx;
    b.vy -= (1 + e) * vn * ny;
    b.x = p.x + nx * (p.r + b.r + 1);
    b.y = p.y + ny * (p.r + b.r + 1);
    b.lastTouch = p;
    this.noteOnlineTouch(p);
    b.passTarget = null;
    b.shotOnTarget = false;
    p.noTouch = 0.12;
    this.audio?.block();
  }

  private gkTouch(gk: Player, sp: number) {
    const b = this.ball;
    const skill = this.gkSkill(gk);
    const isShot = b.shotTeam !== -1 && b.shotTeam !== gk.team && b.shotOnTarget;
    if (sp < 280) {
      this.takePossession(gk);
      gk.holdGk = 0.45 + this.rng() * 0.4;
      return;
    }
    if (isShot) this.stats.saves[gk.team]++;
    const pc = clamp(skill * (1.18 - sp / 1250), 0.08, 0.95);
    if (this.rng() < pc) {
      this.takePossession(gk);
      gk.holdGk = 0.5 + this.rng() * 0.5;
      this.audio?.save();
      this.shake = Math.max(this.shake, 0.15);
    } else {
      // espalma
      let nx = b.x - gk.x;
      let ny = b.y - gk.y;
      const d = Math.hypot(nx, ny) || 1;
      nx /= d;
      ny /= d;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        b.vx -= 1.55 * vn * nx;
        b.vy -= 1.55 * vn * ny;
      }
      const a = (this.rng() - 0.5) * 0.7;
      const cs = Math.cos(a);
      const sn = Math.sin(a);
      const vx = b.vx * cs - b.vy * sn;
      const vy = b.vx * sn + b.vy * cs;
      b.vx = vx * 0.8;
      b.vy = vy * 0.8;
      b.x = gk.x + nx * (gk.r + b.r + 1);
      b.y = gk.y + ny * (gk.r + b.r + 1);
      b.lastTouch = gk;
      this.noteOnlineTouch(gk);
      b.shotTeam = -1;
      b.shotOnTarget = false;
      gk.noTouch = 0.2;
      this.audio?.save();
    }
  }

  private checkGoal() {
    const b = this.ball;
    if (b.x < L - b.r) this.onGoal(1);
    else if (b.x > R + b.r) this.onGoal(0);
  }

  private onGoal(scoring: Team) {
    const b = this.ball;
    this.score[scoring]++;
    const lt = b.lastTouch;
    this.scorer = lt && lt.team === scoring ? lt : null;
    this.ownGoal = !!lt && lt.team !== scoring;
    if (this.scorer && this.lastOnlineTouch?.playerId === this.scorer.id) this.onOnlineGoal?.(this.lastOnlineTouch.slot);
    this.lastOnlineTouch = null;
    this.lastScoring = scoring;
    b.owner = null;
    this.phase = "goal";
    this.phaseTimer = 3.4;
    this.kickoffTeam = (1 - scoring) as Team;
    const name = this.cfg.teams[scoring].name;
    this.banner = this.ownGoal ? "GOL CONTRA!" : "GOOOL!";
    this.sub = this.scorer ? `${this.scorer.nick} (${this.scorer.num}) • ${name}` : name;
    this.spawnConfetti(scoring === 0 ? R : L, CY, scoring, 90);
    this.shake = 1;
    this.flash = 1;
    this.rainTimer = 0;
    this.audio?.goal();
    for (const p of this.players) {
      p.charge = 0;
      p.wantSprint = false;
    }
  }

  // ───────────────────────── partículas ─────────────────────────

  puff(x: number, y: number, n: number, color: string) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 30 + Math.random() * 70;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.35 + Math.random() * 0.25,
        max: 0.6,
        size: 2 + Math.random() * 3,
        color,
        kind: "puff",
        rot: 0,
        vr: 0,
      });
    }
  }

  private spawnConfetti(x: number, y: number, team: Team, n: number) {
    const t = this.cfg.teams[team];
    const colors = [t.shirt, t.trim, "#ffffff", "#facc15", "#38bdf8"];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 120 + Math.random() * 380;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 1.6 + Math.random() * 1.4,
        max: 3,
        size: 3 + Math.random() * 4,
        color: colors[(Math.random() * colors.length) | 0],
        kind: "confetti",
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 14,
      });
    }
  }

  private spawnRain() {
    const t = this.cfg.teams[this.lastScoring];
    const colors = [t.shirt, t.trim, "#ffffff", "#facc15"];
    for (let i = 0; i < 2; i++) {
      this.particles.push({
        x: Math.random() * 1100,
        y: -10,
        vx: (Math.random() - 0.5) * 60,
        vy: 140 + Math.random() * 140,
        life: 3.2,
        max: 3.2,
        size: 3 + Math.random() * 3.5,
        color: colors[(Math.random() * colors.length) | 0],
        kind: "confetti",
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 12,
      });
    }
  }

  private updateParticles(dt: number) {
    const ps = this.particles;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life -= dt;
      if (p.life <= 0) {
        ps[i] = ps[ps.length - 1];
        ps.pop();
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const f = Math.exp(-(p.kind === "confetti" ? 1.1 : 4) * dt);
      p.vx *= f;
      if (p.kind === "puff") p.vy *= f;
      else p.vy = p.vy * Math.exp(-0.5 * dt) + 20 * dt;
      p.rot += p.vr * dt;
    }
  }

  // ───────────────────────── HUD ─────────────────────────

  getHud(): Hud {
    const virt = clamp(this.clock / this.cfg.duration, 0, 1) * 5400;
    const m = Math.floor(virt / 60);
    const s = Math.floor(virt % 60);
    return {
      phase: this.phase,
      score: [this.score[0], this.score[1]],
      time: `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`,
      half: this.half,
      paused: this.paused,
      banner: this.banner,
      sub: this.sub,
      kickoffTeam: this.kickoffTeam,
      kickoffPending: this.kickoffPending,
      stats: {
        shots: [...this.stats.shots],
        onTarget: [...this.stats.onTarget],
        saves: [...this.stats.saves],
        poss: [...this.stats.poss],
      } as Stats,
      teams: this.cfg.teams,
    };
  }
}
