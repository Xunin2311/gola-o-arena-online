import {
  B,
  BOX_HALF,
  BOX_W,
  CIRCLE_R,
  CX,
  CY,
  GOAL_DEPTH,
  GOAL_HALF,
  H,
  L,
  PH,
  POST_R,
  PW,
  R,
  SIX_HALF,
  SIX_W,
  T,
  W,
} from "./constants";
import type { Game } from "./game";
import type { Player, TeamDef } from "./types";

const SKINS = ["#f1c27d", "#e0ac69", "#c68642", "#8d5524", "#ffdbac"];
const HAIRS = ["#2b1b10", "#111827", "#5b3a1e", "#c9a227", "#3b2a20"];

function mulberry(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawCrowd(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number) {
  const rnd = mulberry(seed);
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, "#0b1220");
  g.addColorStop(1, "#18243a");
  c.fillStyle = g;
  c.fillRect(x, y, w, h);
  const palette = ["#e11d48", "#f59e0b", "#38bdf8", "#f8fafc", "#22c55e", "#a78bfa", "#fde047", "#fb7185", "#64748b"];
  const step = 8;
  let row = 0;
  for (let yy = y + 4; yy < y + h - 2; yy += step - 1.5) {
    for (let xx = x + 4 + (row % 2) * 4; xx < x + w - 2; xx += step) {
      const col = palette[(rnd() * palette.length) | 0];
      c.globalAlpha = 0.45 + rnd() * 0.45;
      // corpo
      c.fillStyle = col;
      c.beginPath();
      c.arc(xx, yy + 2, 3.3, 0, Math.PI * 2);
      c.fill();
      // cabeça
      c.globalAlpha = 0.9;
      c.fillStyle = SKINS[(rnd() * SKINS.length) | 0];
      c.beginPath();
      c.arc(xx, yy - 1.5, 2, 0, Math.PI * 2);
      c.fill();
    }
    row++;
  }
  c.globalAlpha = 1;
}

function buildStatic(pxW: number, pxH: number, scale: number): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = pxW;
  cv.height = pxH;
  const c = cv.getContext("2d")!;
  c.scale(scale, scale);

  // fundo + arquibancadas
  c.fillStyle = "#07130d";
  c.fillRect(0, 0, W, H);
  drawCrowd(c, 0, 0, W, T - 16, 11);
  drawCrowd(c, 0, B + 16, W, H - (B + 16), 23);
  drawCrowd(c, 0, T - 16, 14, PH + 32, 37);
  drawCrowd(c, W - 14, T - 16, 14, PH + 32, 41);

  // gramado
  const gx0 = 22;
  const gx1 = W - 22;
  c.fillStyle = "#2a9248";
  c.fillRect(gx0, T, gx1 - gx0, PH);
  c.save();
  c.beginPath();
  c.rect(gx0, T, gx1 - gx0, PH);
  c.clip();
  const sw = PW / 12;
  for (let i = -1; i < 13; i++) {
    if (i % 2 !== 0) {
      c.fillStyle = "rgba(255,255,255,0.05)";
      c.fillRect(L + i * sw, T, sw, PH);
    } else {
      c.fillStyle = "rgba(0,0,0,0.045)";
      c.fillRect(L + i * sw, T, sw, PH);
    }
  }
  // textura do gramado
  const rnd = mulberry(7);
  for (let i = 0; i < 700; i++) {
    c.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.05)";
    c.fillRect(gx0 + rnd() * (gx1 - gx0), T + rnd() * PH, 2 + rnd() * 5, 1);
  }
  c.restore();

  // placas de publicidade
  const ads: [string, string, string][] = [
    ["GOLAÇO ARENA", "#facc15", "#14532d"],
    ["TURBO COLA", "#dc2626", "#fff"],
    ["BANCO CRAQUE", "#0ea5e9", "#fff"],
    ["SOL ENERGIA", "#f97316", "#fff"],
    ["NEO TELECOM", "#7c3aed", "#fff"],
    ["PIZZA DO ZÉ", "#16a34a", "#fff"],
  ];
  const drawBoards = (y: number) => {
    const bw = (gx1 - gx0) / 6;
    ads.forEach(([txt, bg, fg], i) => {
      c.fillStyle = bg;
      c.fillRect(gx0 + i * bw, y, bw, 16);
      c.fillStyle = "rgba(0,0,0,0.18)";
      c.fillRect(gx0 + i * bw, y + 12, bw, 4);
      c.fillStyle = fg;
      c.font = "800 11px 'Barlow Condensed', Arial Narrow, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(txt, gx0 + i * bw + bw / 2, y + 8);
      c.fillStyle = "rgba(255,255,255,0.25)";
      c.fillRect(gx0 + i * bw, y, 1.5, 16);
    });
  };
  drawBoards(T - 16);
  drawBoards(B);
  c.fillStyle = "#1f2937";
  c.fillRect(14, T - 16, 8, PH + 32);
  c.fillRect(W - 22, T - 16, 8, PH + 32);
  c.fillStyle = "rgba(255,255,255,0.12)";
  c.fillRect(14, T - 16, 2, PH + 32);
  c.fillRect(W - 16, T - 16, 2, PH + 32);

  // linhas
  c.strokeStyle = "rgba(255,255,255,0.92)";
  c.lineWidth = 3;
  c.lineCap = "round";
  c.strokeRect(L, T, PW, PH);
  c.beginPath();
  c.moveTo(CX, T);
  c.lineTo(CX, B);
  c.stroke();
  c.beginPath();
  c.arc(CX, CY, CIRCLE_R, 0, Math.PI * 2);
  c.stroke();
  c.fillStyle = "rgba(255,255,255,0.92)";
  c.beginPath();
  c.arc(CX, CY, 4, 0, Math.PI * 2);
  c.fill();
  // áreas
  c.strokeRect(L, CY - BOX_HALF, BOX_W, BOX_HALF * 2);
  c.strokeRect(R - BOX_W, CY - BOX_HALF, BOX_W, BOX_HALF * 2);
  c.strokeRect(L, CY - SIX_HALF, SIX_W, SIX_HALF * 2);
  c.strokeRect(R - SIX_W, CY - SIX_HALF, SIX_W, SIX_HALF * 2);
  // marcas de pênalti e arcos
  for (const side of [0, 1]) {
    const sx = side === 0 ? L + 96 : R - 96;
    c.beginPath();
    c.arc(sx, CY, 3.5, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    if (side === 0) c.arc(sx, CY, 62, -0.78, 0.78);
    else c.arc(sx, CY, 62, Math.PI - 0.78, Math.PI + 0.78);
    c.stroke();
  }
  // escanteios
  const corner = (x: number, y: number, a0: number) => {
    c.beginPath();
    c.arc(x, y, 12, a0, a0 + Math.PI / 2);
    c.stroke();
  };
  corner(L, T, 0);
  corner(R, T, Math.PI / 2);
  corner(R, B, Math.PI);
  corner(L, B, Math.PI * 1.5);

  // gols
  for (const side of [0, 1]) {
    const x = side === 0 ? L - GOAL_DEPTH : R;
    c.fillStyle = "rgba(0,0,0,0.38)";
    c.fillRect(x, CY - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
    c.strokeStyle = "rgba(255,255,255,0.95)";
    c.lineWidth = 3;
    c.beginPath();
    if (side === 0) {
      c.moveTo(L, CY - GOAL_HALF);
      c.lineTo(L - GOAL_DEPTH, CY - GOAL_HALF);
      c.lineTo(L - GOAL_DEPTH, CY + GOAL_HALF);
      c.lineTo(L, CY + GOAL_HALF);
    } else {
      c.moveTo(R, CY - GOAL_HALF);
      c.lineTo(R + GOAL_DEPTH, CY - GOAL_HALF);
      c.lineTo(R + GOAL_DEPTH, CY + GOAL_HALF);
      c.lineTo(R, CY + GOAL_HALF);
    }
    c.stroke();
  }
  // traves
  for (const px of [L, R]) {
    for (const py of [CY - GOAL_HALF, CY + GOAL_HALF]) {
      c.fillStyle = "rgba(0,0,0,0.3)";
      c.beginPath();
      c.arc(px + 1.5, py + 2.5, POST_R + 1, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#f8fafc";
      c.beginPath();
      c.arc(px, py, POST_R, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = "#94a3b8";
      c.lineWidth = 1.5;
      c.stroke();
    }
  }

  // vinheta
  const v = c.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.65);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,0.42)");
  c.fillStyle = v;
  c.fillRect(0, 0, W, H);
  return cv;
}

function ell(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private staticLayer: HTMLCanvasElement | null = null;
  private net: CanvasPattern | null = null;
  private scale = 1;
  private pxW = 0;
  private pxH = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
  }

  resize(cssW: number, cssH: number, dpr: number) {
    this.pxW = Math.max(2, Math.round(cssW * dpr));
    this.pxH = Math.max(2, Math.round(cssH * dpr));
    this.canvas.width = this.pxW;
    this.canvas.height = this.pxH;
    this.scale = this.pxW / W;
    this.staticLayer = null;
    this.net = null;
  }

  private ensure() {
    if (!this.staticLayer && this.pxW > 0) {
      this.staticLayer = buildStatic(this.pxW, this.pxH, this.scale);
    }
    if (!this.net) {
      const p = document.createElement("canvas");
      p.width = 8;
      p.height = 8;
      const pc = p.getContext("2d")!;
      pc.strokeStyle = "rgba(255,255,255,0.5)";
      pc.lineWidth = 1;
      pc.beginPath();
      pc.moveTo(0, 0.5);
      pc.lineTo(8, 0.5);
      pc.moveTo(0.5, 0);
      pc.lineTo(0.5, 8);
      pc.stroke();
      this.net = this.ctx.createPattern(p, "repeat");
    }
  }

  draw(g: Game) {
    if (this.pxW === 0) return;
    this.ensure();
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (this.staticLayer) c.drawImage(this.staticLayer, 0, 0);

    const s = this.scale;
    const sh = g.shake * g.shake;
    const ox = sh * (Math.random() - 0.5) * 10;
    const oy = sh * (Math.random() - 0.5) * 10;
    c.setTransform(s, 0, 0, s, ox * s, oy * s);

    const b = g.ball;
    const teams = g.cfg.teams;

    // sombras
    c.fillStyle = "rgba(0,0,0,0.28)";
    for (const p of g.players) {
      ell(c, p.x + 3, p.y + 5, p.r * 1.05, p.r * 0.85);
      c.fill();
    }

    // indicadores de jogador controlado (sob os jogadores)
    for (const t of [0, 1] as const) {
      const p = g.isHuman(t) ? g.controlled[t] : null;
      if (!p) continue;
      const col = g.cfg.mode === "2p" ? (t === 0 ? "#ffffff" : "#fde047") : "#ffffff";
      c.strokeStyle = col;
      c.lineWidth = 2.5;
      c.globalAlpha = 0.9;
      ell(c, p.x, p.y + 3, p.r + 6, p.r + 4);
      c.stroke();
      c.globalAlpha = 1;
    }

    for (const p of g.players) this.player(c, p, teams[p.team]);

    // rastro da bola
    const sp = Math.hypot(b.vx, b.vy);
    if (!b.owner && sp > 520) {
      const len = Math.min(60, sp * 0.045);
      const nx = b.vx / sp;
      const ny = b.vy / sp;
      const gr = c.createLinearGradient(b.x, b.y, b.x - nx * len, b.y - ny * len);
      gr.addColorStop(0, "rgba(255,255,255,0.55)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      c.strokeStyle = gr;
      c.lineWidth = b.r * 1.6;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(b.x, b.y);
      c.lineTo(b.x - nx * len, b.y - ny * len);
      c.stroke();
    }
    this.ball(c, g);

    // redes por cima da bola
    if (this.net) {
      c.fillStyle = this.net;
      c.fillRect(L - GOAL_DEPTH, CY - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
      c.fillRect(R, CY - GOAL_HALF, GOAL_DEPTH, GOAL_HALF * 2);
    }

    // mira / carga do chute e setas
    for (const t of [0, 1] as const) {
      const p = g.isHuman(t) ? g.controlled[t] : null;
      if (!p) continue;
      const col = g.cfg.mode === "2p" ? (t === 0 ? "#ffffff" : "#fde047") : "#ffffff";
      const bob = Math.sin(g.time * 7) * 2.5;
      c.fillStyle = col;
      c.strokeStyle = "rgba(0,0,0,0.5)";
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(p.x - 7, p.y - p.r - 20 + bob);
      c.lineTo(p.x + 7, p.y - p.r - 20 + bob);
      c.lineTo(p.x, p.y - p.r - 9 + bob);
      c.closePath();
      c.fill();
      c.stroke();
      if (g.cfg.mode === "2p") {
        c.fillStyle = "#000";
        c.font = "800 9px Arial, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(String(t + 1), p.x, p.y - p.r - 16.5 + bob);
      }

      // número e nome do jogador controlado
      c.font = "800 12px 'Barlow Condensed', Arial Narrow, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.lineJoin = "round";
      c.lineWidth = 3.5;
      c.strokeStyle = "rgba(0,0,0,0.75)";
      const tag = `${p.num} ${p.nick}`;
      c.strokeText(tag, p.x, p.y + p.r + 22);
      c.fillStyle = col;
      c.fillText(tag, p.x, p.y + p.r + 22);

      if (p.charge > 0.03) {
        const hue = 120 - 120 * p.charge;
        // direção da mira
        const a = p.face;
        c.strokeStyle = `hsla(${hue},95%,60%,0.75)`;
        c.lineWidth = 3;
        c.setLineDash([4, 6]);
        c.beginPath();
        c.moveTo(p.x + Math.cos(a) * (p.r + 8), p.y + Math.sin(a) * (p.r + 8));
        c.lineTo(p.x + Math.cos(a) * (p.r + 30 + 110 * p.charge), p.y + Math.sin(a) * (p.r + 30 + 110 * p.charge));
        c.stroke();
        c.setLineDash([]);
        // anel de força
        c.strokeStyle = `hsl(${hue},95%,58%)`;
        c.lineWidth = 4;
        c.lineCap = "round";
        c.beginPath();
        c.arc(p.x, p.y, p.r + 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p.charge);
        c.stroke();
      }

      if (p.stamina < 0.98) {
        const w = 30;
        const x = p.x - w / 2;
        const y = p.y + p.r + 8;
        c.fillStyle = "rgba(0,0,0,0.5)";
        c.fillRect(x - 1, y - 1, w + 2, 6);
        c.fillStyle = p.exhausted ? "#ef4444" : "#38bdf8";
        c.fillRect(x, y, w * p.stamina, 4);
      }
    }

    // partículas
    for (const p of g.particles) {
      const a = Math.max(0, Math.min(1, p.life / (p.kind === "confetti" ? 0.8 : p.max)));
      c.globalAlpha = a;
      c.fillStyle = p.color;
      if (p.kind === "confetti") {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot);
        c.scale(1, Math.abs(Math.cos(p.rot * 1.7)) * 0.8 + 0.2);
        c.fillRect(-p.size, -p.size * 0.5, p.size * 2, p.size);
        c.restore();
      } else {
        c.beginPath();
        c.arc(p.x, p.y, p.size * (1.4 - a * 0.6), 0, Math.PI * 2);
        c.fill();
      }
    }
    c.globalAlpha = 1;

    if (g.flash > 0) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = `rgba(255,255,255,${g.flash * 0.28})`;
      c.fillRect(0, 0, this.pxW, this.pxH);
    }
  }

  private ball(c: CanvasRenderingContext2D, g: Game) {
    const b = g.ball;
    c.fillStyle = "rgba(0,0,0,0.3)";
    ell(c, b.x + 2.5, b.y + 3.5, b.r, b.r * 0.9);
    c.fill();

    c.save();
    c.translate(b.x, b.y);
    c.rotate(b.rot);
    const gr = c.createRadialGradient(-b.r * 0.3, -b.r * 0.3, 1, 0, 0, b.r);
    gr.addColorStop(0, "#ffffff");
    gr.addColorStop(1, "#cbd5e1");
    c.fillStyle = gr;
    c.beginPath();
    c.arc(0, 0, b.r, 0, Math.PI * 2);
    c.fill();
    c.save();
    c.beginPath();
    c.arc(0, 0, b.r, 0, Math.PI * 2);
    c.clip();
    c.fillStyle = "#1f2937";
    c.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * b.r * 0.42;
      const y = Math.sin(a) * b.r * 0.42;
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.closePath();
    c.fill();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2 + Math.PI / 5;
      c.beginPath();
      c.arc(Math.cos(a) * b.r * 1.0, Math.sin(a) * b.r * 1.0, b.r * 0.34, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
    c.strokeStyle = "rgba(15,23,42,0.55)";
    c.lineWidth = 1;
    c.beginPath();
    c.arc(0, 0, b.r, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }

  private player(c: CanvasRenderingContext2D, p: Player, team: TeamDef) {
    const gk = p.role === "GK";
    const shirt = gk ? team.gk : team.shirt;
    const trim = gk ? "#0f172a" : team.trim;
    const shorts = gk ? "#0f172a" : team.shorts;
    const r = p.r;
    const sliding = p.slide > 0;

    c.save();
    c.translate(p.x, p.y);
    c.rotate(p.face);
    if (sliding) c.scale(1.28, 0.9);
    else if (p.kickAnim > 0) c.scale(1 + p.kickAnim * 0.25, 1);

    const sw = sliding ? 0 : Math.sin(p.runPhase) * 6;
    // pernas
    c.fillStyle = shorts;
    ell(c, -1, -5.5, 6.5, 4.2);
    c.fill();
    ell(c, -1, 5.5, 6.5, 4.2);
    c.fill();
    // chuteiras
    c.fillStyle = "#0b1220";
    ell(c, sw + 3, -5.5, 5.2, 3.3);
    c.fill();
    ell(c, -sw + 3, 5.5, 5.2, 3.3);
    c.fill();
    // braços
    c.fillStyle = shirt;
    ell(c, -sw * 0.5, -r * 0.92, 5, 3.6);
    c.fill();
    ell(c, sw * 0.5, r * 0.92, 5, 3.6);
    c.fill();
    c.fillStyle = SKINS[p.skin % SKINS.length];
    ell(c, -sw * 0.5 + 4, -r * 0.92, 2.6, 2.4);
    c.fill();
    ell(c, sw * 0.5 + 4, r * 0.92, 2.6, 2.4);
    c.fill();
    // tronco
    c.fillStyle = shirt;
    ell(c, 0, 0, r * 0.62, r * 0.98);
    c.fill();
    c.save();
    ell(c, 0, 0, r * 0.62, r * 0.98);
    c.clip();
    c.fillStyle = trim;
    c.globalAlpha = gk ? 0.5 : 0.95;
    c.fillRect(-r * 0.2, -r, r * 0.4, r * 2);
    c.globalAlpha = 1;
    c.restore();
    c.strokeStyle = "rgba(0,0,0,0.4)";
    c.lineWidth = 1.4;
    ell(c, 0, 0, r * 0.62, r * 0.98);
    c.stroke();
    // cabeça
    c.fillStyle = SKINS[p.skin % SKINS.length];
    c.beginPath();
    c.arc(r * 0.1, 0, r * 0.46, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = HAIRS[(p.id + 2) % HAIRS.length];
    c.beginPath();
    c.arc(r * 0.1, 0, r * 0.47, Math.PI * 0.42, Math.PI * 1.58);
    c.closePath();
    c.fill();
    c.restore();
  }
}
