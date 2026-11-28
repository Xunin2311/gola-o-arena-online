import {
  B,
  BALL_DAMP,
  BOX_HALF,
  BOX_W,
  CX,
  CY,
  GOAL_HALF,
  L,
  PH,
  PW,
  R,
  SPRINT_MULT,
  T,
} from "./constants";
import { angDiff, clamp, distToSeg } from "./math";
import type { Game } from "./game";
import type { AIParams, Ball, Player, Team } from "./types";

type TacticMode = "attack" | "balanced" | "defend";

interface Ctx {
  team: Team;
  dir: 1 | -1;
  owner: Player | null;
  has: boolean;
  oppHas: boolean;
  chaser: Player | null;
  second: Player | null;
  prog: number;
  ownX: number;
  oppX: number;
  mode: TacticMode;
  counter: boolean;
  marks: Map<number, Player>;
}

// ───────────────────────── previsão / avaliação ─────────────────────────

function ballAt(b: Ball, t: number) {
  const f = (1 - Math.exp(-BALL_DAMP * t)) / BALL_DAMP;
  return {
    x: clamp(b.x + b.vx * f, L + 8, R - 8),
    y: clamp(b.y + b.vy * f, T + 8, B - 8),
  };
}

/** Tempo e ponto em que o jogador consegue alcançar a bola solta (considerando o rolar da bola). */
function interceptEta(g: Game, p: Player, maxT = 1.8) {
  const b = g.ball;
  const sp = g.speedOf(p, false) * g.params(p.team).speed * 1.15;
  const reach = p.r + b.r + 4;
  for (let t = 0; t <= maxT; t += 0.06) {
    const q = ballAt(b, t);
    if (Math.hypot(q.x - p.x, q.y - p.y) - reach <= sp * t) return { t, x: q.x, y: q.y };
  }
  const q = ballAt(b, maxT);
  return { t: maxT + Math.hypot(q.x - p.x, q.y - p.y) / sp, x: q.x, y: q.y };
}

/** simula a trajetória da bola (atrito + quique nas paredes) até cruzar a linha do goleiro */
function predictCross(b: Ball, lineX: number, ownDir: number): { t: number; y: number } | null {
  let x = b.x;
  let y = b.y;
  let vx = b.vx;
  let vy = b.vy;
  const dt = 1 / 30;
  const damp = Math.exp(-BALL_DAMP * dt);
  for (let i = 0; i < 60; i++) {
    vx *= damp;
    vy *= damp;
    x += vx * dt;
    y += vy * dt;
    if (y < T + 8) {
      y = T + 8;
      vy = -vy * 0.78;
    } else if (y > B - 8) {
      y = B - 8;
      vy = -vy * 0.78;
    }
    if ((ownDir > 0 && x <= lineX) || (ownDir < 0 && x >= lineX)) return { t: (i + 1) * dt, y };
  }
  return null;
}

/** chance estimada de gol (0..1) a partir de um ponto: ângulo do gol, distância e bloqueios */
export function xg(g: Game, team: Team, x: number, y: number): number {
  const goalX = team === 0 ? R : L;
  const dist = Math.hypot(goalX - x, CY - y);
  const a1 = Math.atan2(CY - GOAL_HALF - y, goalX - x);
  const a2 = Math.atan2(CY + GOAL_HALF - y, goalX - x);
  const ang = Math.abs(angDiff(a1, a2));
  let v = clamp(ang / 0.85, 0, 1) * clamp(1.05 - dist / 620, 0.04, 1);
  for (const o of g.players) {
    if (o.team === team || o.role === "GK") continue;
    if (distToSeg(o.x, o.y, x, y, goalX, CY) < 22 && Math.hypot(o.x - x, o.y - y) > 14) v *= 0.5;
  }
  return v;
}

function laneFree(g: Game, team: Team, ax: number, ay: number, bx: number, by: number, rad = 26): boolean {
  for (const o of g.players) {
    if (o.team === team || o.role === "GK") continue;
    if (distToSeg(o.x, o.y, ax, ay, bx, by) < rad) return false;
  }
  return true;
}

function tacticMode(g: Game, t: Team): TacticMode {
  if (g.cfg.mode === "demo" || g.isHuman(t)) return "balanced";
  const left = 1 - g.clock / g.cfg.duration;
  const diff = g.score[t] - g.score[1 - t];
  if (left < 0.35) {
    if (diff < 0) return "attack";
    if (diff > 0) return "defend";
  }
  if (diff <= -2) return "attack";
  if (diff >= 3) return "defend";
  return "balanced";
}

// ───────────────────────── contexto do time ─────────────────────────

function markPoint(g: Game, o: Player, ownX: number) {
  const b = g.ball;
  const gx = ownX - o.x;
  const gy = CY - o.y;
  const gl = Math.hypot(gx, gy) || 1;
  const bx = b.x - o.x;
  const by = b.y - o.y;
  const bl = Math.hypot(bx, by) || 1;
  const near = clamp(1 - bl / 520, 0.2, 1);
  const back = 26 + 30 * (1 - near);
  return {
    x: o.x + (gx / gl) * back + (bx / bl) * 20 * near,
    y: o.y + (gy / gl) * back + (by / bl) * 20 * near,
  };
}

function assignMarks(
  g: Game,
  t: Team,
  ownX: number,
  defenders: Player[],
  owner: Player,
  marks: Map<number, Player>
) {
  const opps = g.players.filter((o) => o.team !== t && o.role !== "GK" && o !== owner);
  const pairs: { d: Player; o: Player; cost: number }[] = [];
  for (const d of defenders) {
    for (const o of opps) {
      const mp = markPoint(g, o, ownX);
      let cost = Math.hypot(d.x - mp.x, d.y - mp.y);
      cost -= (1 - clamp(Math.abs(o.x - ownX) / PW, 0, 1)) * 90;
      if (d.markId === o.id) cost -= 45;
      pairs.push({ d, o, cost });
    }
  }
  pairs.sort((a, c) => a.cost - c.cost);
  const usedD = new Set<number>();
  const usedO = new Set<number>();
  for (const pr of pairs) {
    if (usedD.has(pr.d.id) || usedO.has(pr.o.id)) continue;
    usedD.add(pr.d.id);
    usedO.add(pr.o.id);
    marks.set(pr.d.id, pr.o);
    pr.d.markId = pr.o.id;
  }
  for (const d of defenders) if (!usedD.has(d.id)) d.markId = -1;
}

function makeCtx(g: Game, t: Team): Ctx {
  const b = g.ball;
  const owner = b.owner;
  const has = !!owner && owner.team === t;
  const oppHas = !!owner && owner.team !== t;
  const dir: 1 | -1 = t === 0 ? 1 : -1;
  const par = g.params(t);
  const human = g.isHuman(t) ? g.controlled[t] : null;
  const prog = clamp(t === 0 ? (b.x - L) / PW : (R - b.x) / PW, 0, 1);
  const smart = par.iq >= 0.4;
  const mode: TacticMode = par.iq > 0.5 ? tacticMode(g, t) : "balanced";
  const counter = has && par.iq >= 0.7 && g.time - g.gainedAt[t] < 3 && !g.kickoffPending;
  const ownX = t === 0 ? L : R;

  let chaser: Player | null = null;
  let second: Player | null = null;
  const marks = new Map<number, Player>();

  if (!has) {
    const etaOf = (p: Player) => {
      if (oppHas) return Math.hypot(p.x - owner!.x, p.y - owner!.y) / 250;
      if (smart) return interceptEta(g, p).t;
      return Math.hypot(p.x - b.x, p.y - b.y) / 250;
    };
    const cands = g.players.filter(
      (p) => p.team === t && p.role !== "GK" && p !== human && p.recover <= 0 && p.slide <= 0
    );
    const eta = new Map<Player, number>();
    for (const p of cands) eta.set(p, etaOf(p) - (p.id === g.chaserId[t] ? 0.12 : 0));
    cands.sort((a, c) => eta.get(a)! - eta.get(c)!);

    if (!owner && b.passTarget && b.passTarget.team === t && b.passTimer > 0 && cands.includes(b.passTarget)) {
      chaser = b.passTarget;
    } else if (cands.length) {
      chaser = cands[0];
      if (human && eta.get(chaser)! + 0.08 > etaOf(human)) chaser = null;
    }

    const tx = oppHas ? owner!.x : b.x + b.vx * 0.15;
    const ty = oppHas ? owner!.y : b.y + b.vy * 0.15;
    const rest = cands.filter((p) => p !== chaser);
    if (rest.length) {
      const s = rest[0];
      const ds = Math.hypot(s.x - tx, s.y - ty);
      if (oppHas && ds < 190 && (human ? true : par.aggr > 0.5)) second = s;
      else if (!oppHas && !human && par.aggr > 0.5 && ds < 130) second = s;
    }

    if (oppHas && par.iq >= 0.5) {
      const defenders = cands.filter((p) => p !== chaser && p !== second);
      assignMarks(g, t, ownX, defenders, owner!, marks);
    }
  }

  return {
    team: t,
    dir,
    owner,
    has,
    oppHas,
    chaser,
    second,
    prog,
    ownX,
    oppX: t === 0 ? R : L,
    mode,
    counter,
    marks,
  };
}

export function updateAI(g: Game, dt: number) {
  const ctx: [Ctx, Ctx] = [makeCtx(g, 0), makeCtx(g, 1)];
  g.chaserId[0] = ctx[0].chaser?.id ?? -1;
  g.chaserId[1] = ctx[1].chaser?.id ?? -1;

  for (const p of g.players) {
    if (g.isControlled(p)) continue;
    p.wantSprint = false;
    const c = ctx[p.team];
    if (p.role === "GK") gkAI(g, p, c, dt);
    else fieldAI(g, p, c, dt);
  }
}

// ───────────────────────── movimento ─────────────────────────

function moveTo(
  g: Game,
  p: Player,
  tx: number,
  ty: number,
  mul: number,
  arrive = 24,
  sprint = false
) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) {
    p.dvx = 0;
    p.dvy = 0;
    p.wantSprint = false;
    return;
  }
  const canSprint = sprint && !p.exhausted && p.stamina > 0.1 && d > 40;
  p.wantSprint = canSprint;
  const par = g.params(p.team);
  const sp =
    g.speedOf(p, g.ball.owner === p) *
    par.speed *
    mul *
    (canSprint ? SPRINT_MULT * 0.9 : 1) *
    Math.min(1, d / arrive);
  p.dvx = (dx / d) * sp;
  p.dvy = (dy / d) * sp;
}

function stop(p: Player) {
  p.dvx = 0;
  p.dvy = 0;
  p.wantSprint = false;
}

function formation(g: Game, p: Player, c: Ctx) {
  const b = g.ball;
  const rf = p.role === "FIXO" ? 0.6 : p.role === "PIVO" ? 1.15 : 1;
  let shift = (c.prog - 0.5) * 0.46 * rf + (c.has ? 0.07 : c.oppHas ? -0.05 : 0);
  shift += c.mode === "attack" ? 0.07 : c.mode === "defend" ? -0.08 : 0;
  if (c.counter && p.role !== "FIXO") shift += 0.14;
  const fx = clamp(p.homeFx + shift, 0.09, 0.9);
  const ballFy = (b.y - T) / PH;
  const fy = clamp(p.homeFy + (ballFy - 0.5) * (p.role === "PIVO" ? 0.2 : 0.3), 0.1, 0.9);
  return g.homePos(c.team, fx, fy);
}

// ───────────────────────── jogador de linha ─────────────────────────

function fieldAI(g: Game, p: Player, c: Ctx, dt: number) {
  const b = g.ball;
  if (b.owner === p) {
    withBall(g, p, c, dt);
    return;
  }
  if (g.kickoffPending) {
    stop(p);
    return;
  }
  if (c.chaser === p) {
    chase(g, p, c, false, dt);
    return;
  }
  if (c.second === p) {
    chase(g, p, c, true, dt);
    return;
  }
  if (c.has) support(g, p, c, dt);
  else defend(g, p, c);
}

function chase(g: Game, p: Player, c: Ctx, second: boolean, dt: number) {
  const b = g.ball;
  const o = b.owner;
  const par = g.params(p.team);

  if (o && o.team !== p.team) {
    const dx = o.x - p.x;
    const dy = o.y - p.y;
    const d = Math.hypot(dx, dy) || 1;

    if (!second && d > 34 && d < 90 && p.recover <= 0 && p.slide <= 0 && o.role !== "GK") {
      const closing = ((p.vx - o.vx) * dx + (p.vy - o.vy) * dy) / d > 80;
      const danger = 1 - clamp(Math.abs(o.x - c.ownX) / (PW * 0.4), 0, 1);
      const ps = par.slideP * dt * (closing ? 1.6 : 0.6) * (1 + danger * 2);
      if (g.rng() < ps) {
        g.startSlide(p, dx + o.vx * 0.1, dy + o.vy * 0.1);
        return;
      }
    }

    let tx: number;
    let ty: number;
    if (second) {
      // cobertura: fecha o caminho do portador até o gol
      const gx = c.ownX - o.x;
      const gy = CY - o.y;
      const gl = Math.hypot(gx, gy) || 1;
      tx = o.x + (gx / gl) * 70;
      ty = o.y + (gy / gl) * 70;
    } else if (d > 110) {
      // aproxima pelo lado do gol, antecipando o movimento
      const gx = c.ownX - o.x;
      const gy = CY - o.y;
      const gl = Math.hypot(gx, gy) || 1;
      tx = o.x + o.vx * 0.35 + (gx / gl) * 22;
      ty = o.y + o.vy * 0.35 + (gy / gl) * 22;
    } else {
      tx = b.x;
      ty = b.y;
    }
    moveTo(g, p, tx, ty, second ? 1.0 : 1.05, 20, d > 65);
    return;
  }

  // bola solta
  const d = Math.hypot(b.x - p.x, b.y - p.y);
  if (par.iq >= 0.5 && d < p.r + b.r + 9 && p.noTouch <= 0 && g.phase === "play") {
    // finalização de primeira
    if (xg(g, p.team, b.x, b.y) >= par.shootXg * 0.9 && g.rng() < 0.9) {
      g.aiShoot(p);
      return;
    }
  }
  let tx: number;
  let ty: number;
  if (par.iq >= 0.4) {
    const e = interceptEta(g, p);
    tx = e.x;
    ty = e.y;
  } else {
    const lead = clamp(d / (g.speedOf(p, false) * par.speed * 1.1), 0, 0.6) * 0.8;
    tx = clamp(b.x + b.vx * lead, L + 10, R - 10);
    ty = clamp(b.y + b.vy * lead, T + 10, B - 10);
  }
  moveTo(g, p, tx, ty, second ? 1.0 : 1.05, 12, d > 55);
}

function supportSpot(g: Game, p: Player, c: Ctx, f: { x: number; y: number }) {
  const o = c.owner!;
  const par = g.params(p.team);
  let best = { x: f.x, y: f.y };
  let bs = -1e9;
  for (let i = -1; i < 8; i++) {
    const cx = i < 0 ? f.x : f.x + Math.cos((i * Math.PI) / 4) * 85;
    const cy = i < 0 ? f.y : f.y + Math.sin((i * Math.PI) / 4) * 85;
    const x = clamp(cx, L + 25, R - 25);
    const y = clamp(cy, T + 25, B - 25);

    let minOpp = 1e9;
    for (const q of g.players) {
      if (q.team === p.team || q.role === "GK") continue;
      const d = Math.hypot(q.x - x, q.y - y);
      if (d < minOpp) minOpp = d;
    }
    let s = (Math.min(minOpp, 170) / 170) * 1.2;
    s += laneFree(g, p.team, o.x, o.y, x, y) ? 0.9 : -0.7;
    const dO = Math.hypot(x - o.x, y - o.y);
    if (dO < 110) s -= (110 - dO) / 110;
    else if (dO > 430) s -= (dO - 430) / 300;
    s += clamp(((x - o.x) * c.dir) / 320, -0.5, 1) * 0.5 * (c.counter ? 1.8 : 1);
    s += xg(g, p.team, x, y) * 1.3;
    for (const q of g.players) {
      if (q.team !== p.team || q === p || q === o) continue;
      const d = Math.hypot(q.x - x, q.y - y);
      if (d < 95) s -= (0.55 * (95 - d)) / 95;
    }
    s -= Math.hypot(x - f.x, y - f.y) / 260;
    if (y < T + 45 || y > B - 45) s -= 0.25;
    s += (g.rng() - 0.5) * 0.15 * (1.1 - par.iq);
    if (s > bs) {
      bs = s;
      best = { x, y };
    }
  }
  return best;
}

function support(g: Game, p: Player, c: Ctx, dt: number) {
  const par = g.params(p.team);
  const f = formation(g, p, c);
  if (par.iq >= 0.5 && c.owner) {
    p.aiT -= dt;
    if (p.aiT <= 0 || (p.aiTx === 0 && p.aiTy === 0)) {
      p.aiT = 0.22 + g.rng() * 0.18;
      const s = supportSpot(g, p, c, f);
      p.aiTx = s.x;
      p.aiTy = s.y;
    }
    const far = Math.hypot(p.aiTx - p.x, p.aiTy - p.y);
    moveTo(g, p, p.aiTx, p.aiTy, 1.0, 30, (c.counter && p.role !== "FIXO") || far > 170);
    return;
  }
  let tx = f.x;
  let ty = f.y;
  const o = c.owner;
  if (o) {
    const dx = tx - o.x;
    const dy = ty - o.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 110) {
      tx += (dx / d) * (110 - d);
      ty += (dy / d) * (110 - d);
    }
  }
  moveTo(g, p, clamp(tx, L + 20, R - 20), clamp(ty, T + 20, B - 20), 1.0, 30);
}

function defend(g: Game, p: Player, c: Ctx) {
  const b = g.ball;
  const f = formation(g, p, c);
  let tx = f.x;
  let ty = f.y;
  let sprint = false;

  const m = c.marks.get(p.id);
  const markOk = !!m && (p.role !== "FIXO" || Math.abs(m.x - c.ownX) < 380);
  if (markOk && m) {
    const mp = markPoint(g, m, c.ownX);
    tx = mp.x;
    ty = mp.y;
    sprint = Math.hypot(mp.x - p.x, mp.y - p.y) > 90;
  } else if (p.role === "FIXO") {
    const gx = c.ownX;
    const vx = b.x - gx;
    const vy = b.y - CY;
    const d = Math.hypot(vx, vy) || 1;
    const rad = Math.min(190, d * 0.6);
    tx = gx + (vx / d) * rad;
    ty = CY + (vy / d) * rad * 0.9;
    if (c.dir > 0) tx = Math.max(tx, L + 70);
    else tx = Math.min(tx, R - 70);
  }
  moveTo(g, p, clamp(tx, L + 20, R - 20), clamp(ty, T + 20, B - 20), 1.0, 30, sprint);
}

// ───────────────────────── com a bola ─────────────────────────

function bestPass(g: Game, p: Player, c: Ctx): { player: Player; score: number } | null {
  const par = g.params(p.team);
  let best: Player | null = null;
  let bs = -1e9;
  for (const t of g.players) {
    if (t.team !== p.team || t === p || t.role === "GK") continue;
    const d = Math.hypot(t.x - p.x, t.y - p.y);
    if (d < 55 || d > 720) continue;
    let s = -d / 1400;
    let minR = 1e9;
    for (const o of g.players) {
      if (o.team === p.team || o.role === "GK") continue;
      const ld = distToSeg(o.x, o.y, p.x, p.y, t.x, t.y);
      if (ld < 26) s -= 1.6;
      else if (ld < 46) s -= 0.5;
      const dr = Math.hypot(o.x - t.x, o.y - t.y);
      if (dr < minR) minR = dr;
    }
    if (minR < 55) s -= 0.6;
    else if (minR > 110) s += 0.15;
    const prog = ((t.x - p.x) * c.dir) / 400;
    s += prog * 0.8 * (c.counter ? 1.6 : 1);
    if (prog < -0.1) s -= 0.4;
    s += xg(g, p.team, t.x, t.y) * 1.8;
    if (par.iq >= 0.7 && g.lastPasser === t && g.time - g.lastPassAt < 1.8) s += 0.35; // tabelinha
    s += clamp((t.vx * c.dir) / 200, -0.3, 0.3);
    s += (g.rng() - 0.5) * 0.5 * (1 - par.iq);
    if (s > bs) {
      bs = s;
      best = t;
    }
  }
  return best ? { player: best, score: bs } : null;
}

function carryTarget(g: Game, p: Player, c: Ctx) {
  const par = g.params(p.team);
  const gtx = c.oppX - c.dir * 110;
  const base = Math.atan2(CY - p.y, gtx - p.x);
  const prevA = Math.atan2(p.aiTy - p.y, p.aiTx - p.x);
  let best = { x: gtx, y: CY, score: -1e9 };
  for (const off of [-1.1, -0.55, 0, 0.55, 1.1]) {
    const a = base + off;
    const x = clamp(p.x + Math.cos(a) * 170, L + 22, R - 22);
    const y = clamp(p.y + Math.sin(a) * 170, T + 22, B - 22);
    let minOpp = 1e9;
    let blocked = 0;
    for (const o of g.players) {
      if (o.team === p.team) continue;
      const d = Math.hypot(o.x - x, o.y - y);
      if (d < minOpp) minOpp = d;
      const ld = distToSeg(o.x, o.y, p.x, p.y, x, y);
      if (ld < 34) blocked += (34 - ld) / 34;
    }
    let s = (Math.min(minOpp, 160) / 160) * 0.9 - blocked * 0.9;
    s += Math.cos(off) * 0.5;
    s += xg(g, p.team, x, y) * 1.1;
    if (y < T + 40 || y > B - 40) s -= 0.25;
    s += Math.cos(a - prevA) * 0.12;
    s += (g.rng() - 0.5) * 0.2 * (1.1 - par.iq);
    if (s > best.score) best = { x, y, score: s };
  }
  return best;
}

function decide(g: Game, p: Player, c: Ctx, par: AIParams, nd: number, near: number): boolean {
  const dGoal = Math.hypot(c.oppX - p.x, CY - p.y);
  const xgHere = xg(g, p.team, p.x, p.y);
  const pressured = nd < 78;
  const carry = carryTarget(g, p, c);
  p.aiTx = carry.x;
  p.aiTy = carry.y;
  const pass = bestPass(g, p, c);

  // 1) finalizar
  if (p.hold > 0.12) {
    const thr = par.shootXg * (c.mode === "attack" ? 0.85 : c.mode === "defend" ? 1.15 : 1);
    let shoot = xgHere >= thr;
    if (!shoot && pressured && xgHere >= thr * 0.65) shoot = true;
    if (!shoot && dGoal < par.shootRange * 1.25 && xgHere > 0.07 && g.rng() < 0.05 * (1.2 - par.iq)) {
      shoot = true;
    }
    if (shoot && pass && par.iq >= 0.6) {
      // toca para quem está em posição bem melhor
      const xr = xg(g, p.team, pass.player.x, pass.player.y);
      if (xr > xgHere + 0.22 && pass.score > 0.2 && g.rng() < par.iq) shoot = false;
    }
    if (shoot) {
      g.aiShoot(p);
      return true;
    }
  }

  // 2) passar
  if (pass && p.hold > 0.15) {
    let want = false;
    if (pressured && pass.score > -0.2) want = true;
    else if (near >= 2 && pass.score > -0.5) want = true;
    else if (pass.score > carry.score + 0.45 + (1 - par.iq) * 0.5) want = true;
    else if (p.hold > 2.6 && pass.score > -0.3) want = true;
    if (want) {
      g.passTo(p, pass.player);
      return true;
    }
  }
  return false;
}

function withBall(g: Game, p: Player, c: Ctx, dt: number) {
  const par = g.params(p.team);

  let nd = 1e9;
  let near = 0;
  for (const o of g.players) {
    if (o.team === p.team || o.role === "GK") continue;
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (d < nd) nd = d;
    if (d < 110) near++;
  }

  p.think -= dt;
  if (p.think <= 0) {
    p.think = par.think * (0.7 + g.rng() * 0.6);
    if (g.kickoffPending) {
      if (p.hold > 0.5 && g.aiPass(p, "any")) return;
    } else if (decide(g, p, c, par, nd, near)) {
      return;
    }
  }
  if (g.kickoffPending) {
    stop(p);
    return;
  }
  if (p.aiTx === 0 && p.aiTy === 0) {
    const t = carryTarget(g, p, c);
    p.aiTx = t.x;
    p.aiTy = t.y;
  }

  // condução rumo ao melhor espaço, desviando de adversários próximos
  let ax = p.aiTx - p.x;
  let ay = p.aiTy - p.y;
  const al = Math.hypot(ax, ay) || 1;
  ax /= al;
  ay /= al;
  let sx = 0;
  let sy = 0;
  for (const o of g.players) {
    if (o.team === p.team) continue;
    const ox = o.x - p.x;
    const oy = o.y - p.y;
    const od = Math.hypot(ox, oy);
    if (od > 120 || od < 1) continue;
    const front = (ox * ax + oy * ay) / od;
    if (front < -0.2) continue;
    const w = 1 - od / 120;
    const cross = ax * oy - ay * ox;
    const side = cross > 0 ? -1 : 1;
    sx += -ay * side * w * 1.6 - (ox / od) * w * 0.7;
    sy += ax * side * w * 1.6 - (oy / od) * w * 0.7;
  }
  let dx = ax + sx;
  let dy = ay + sy;
  if (p.y < T + 40 && dy < 0) dy *= 0.2;
  if (p.y > B - 40 && dy > 0) dy *= 0.2;
  const dl = Math.hypot(dx, dy) || 1;
  dx /= dl;
  dy /= dl;
  const open = nd > 140;
  moveTo(g, p, p.x + dx * 100, p.y + dy * 100, 0.97, 1, open && par.iq >= 0.5);
}

// ───────────────────────── goleiro ─────────────────────────

function gkAI(g: Game, p: Player, c: Ctx, dt: number) {
  const b = g.ball;
  const par = g.params(p.team);
  const skill = g.gkSkill(p);
  const dir = c.dir;
  const gx = c.ownX;

  if (b.owner === p) {
    stop(p);
    p.face += angDiff(dir > 0 ? 0 : Math.PI, p.face) * Math.min(1, 8 * dt);
    if (g.phase === "play") {
      if (p.holdGk <= 0) {
        const r = bestPass(g, p, { ...c, counter: true });
        if (r && r.score > -0.8) g.passTo(p, r.player);
        else if (!g.aiPass(p, "any")) {
          g.kick(p, (dir > 0 ? 0 : Math.PI) + (g.rng() - 0.5) * 0.6, 640, "clear");
        }
      } else if (p.holdGk < -1.5) {
        // garantia: o goleiro nunca fica segurando a bola
        g.kick(p, (dir > 0 ? 0 : Math.PI) + (g.rng() - 0.5) * 0.6, 640, "clear");
      }
    }
    return;
  }

  const lineX = gx + dir * 30;
  const mulBase = 0.85 + 0.3 * skill;
  const approach = -b.vx * dir; // > 0 quando a bola vai em direção ao meu gol

  // chute a caminho do gol: prevê a trajetória (com quique) e reage
  if (!b.owner && approach > 180) {
    const pr = predictCross(b, lineX, dir);
    if (pr && pr.t < 1.5) {
      if (!p.gkSeen) {
        p.gkSeen = true;
        p.gkReact = (1 - skill) * 0.16 + 0.015;
      }
      p.gkReact -= dt;
      if (p.gkReact > 0) {
        stop(p);
      } else {
        const py = clamp(pr.y + b.gkErr, CY - GOAL_HALF + 8, CY + GOAL_HALF - 8);
        moveTo(g, p, lineX, py, 2.4 * mulBase, 6);
      }
      return;
    }
  } else {
    p.gkSeen = false;
  }

  // sai para a bola solta na área quando chega antes do adversário
  const sp = Math.hypot(b.vx, b.vy);
  if (
    !b.owner &&
    par.iq >= 0.4 &&
    Math.abs(b.x - gx) < BOX_W + 30 &&
    Math.abs(b.y - CY) < BOX_HALF + 20
  ) {
    const mine = interceptEta(g, p, 1.3);
    let theirs = 9;
    for (const o of g.players) {
      if (o.team === p.team || o.role === "GK") continue;
      theirs = Math.min(theirs, interceptEta(g, o, 1.3).t);
    }
    if (mine.t < theirs - 0.05 && (sp < 330 || mine.t < 0.5)) {
      moveTo(g, p, mine.x, mine.y, 1.2 * mulBase, 10);
      return;
    }
  }

  // posicionamento em arco; fecha o ângulo quando um atacante se aproxima
  const vx = b.x - gx;
  const vy = b.y - CY;
  const d = Math.hypot(vx, vy) || 1;
  let rad = clamp(d * 0.35, 28, 78);
  const carrier = b.owner && b.owner.team !== p.team ? b.owner : null;
  if (carrier && par.iq >= 0.5) {
    const dc = Math.hypot(carrier.x - gx, carrier.y - CY);
    if (dc < 300) rad = clamp(dc * 0.42, 40, 110);
  }
  const offX = Math.max(22, Math.abs(vx / d) * rad);
  const px = gx + dir * offX;
  const py = clamp(CY + (vy / d) * rad, CY - GOAL_HALF + 4, CY + GOAL_HALF - 4);
  moveTo(g, p, px, py, mulBase, 18);
}

// ───────────────────────── comemoração ─────────────────────────

export function celebrate(g: Game) {
  const win = g.lastScoring;
  const dir = win === 0 ? 1 : -1;
  const s = g.scorer;
  for (const p of g.players) {
    p.wantSprint = false;
    if (p.team !== win || p.role === "GK") {
      p.dvx = 0;
      p.dvy = 0;
      continue;
    }
    if (p === s) {
      const ty = s.y < CY ? T + 40 : B - 40;
      moveTo(g, p, s.x + dir * 60, ty, 0.9, 40);
      continue;
    }
    const cx = s ? s.x : CX + dir * 180;
    const cy = s ? s.y : CY;
    const ang = p.id * 1.3;
    moveTo(g, p, cx + Math.cos(ang) * 55, cy + Math.sin(ang) * 55, 0.85, 30);
  }
}
