import { CLUB_KITS, DIVISIONS, SEASON, type Row } from "../data/brasileirao";
import { CRAQUES, ELENCOS, ELENCOS_GERADOS } from "../data/elencos";
import type { Attrs, Pos, SquadPlayer, TeamDef } from "./types";

const CRAQUE = new Set(CRAQUES);

/** nome curto usado no rótulo em campo */
function shortName(name: string): string {
  const t = name.split(/\s+/).filter(Boolean);
  if (t.length <= 1) return name;
  return t[0].length <= 2 ? t[t.length - 1] : t[0];
}

/** elenco oficial do clube (Wikipédia) com atributos do jogo derivados da posição e da força do time */
function officialSquad(teamId: string, strength: number): SquadPlayer[] | null {
  const list = ELENCOS[teamId];
  if (!list || list.length < 6) return null;
  const r = rng(seedOf(teamId));
  const clamp = (v: number) => Math.max(40, Math.min(95, Math.round(v)));
  return list.map((p) => {
    const o = ARCH[p.pos];
    const n = () => (r() - 0.5) * 12;
    const star = CRAQUE.has(p.name) ? 7 : 0;
    const numBonus = p.num === 10 || p.num === 9 ? 3 : 0;
    const a: Attrs = {
      pac: clamp(strength + o[0] + n() + (p.pos === "ATA" || p.pos === "LAT" ? numBonus : 0)),
      sho: clamp(strength + o[1] + n() + (p.pos === "ATA" ? numBonus : 0)),
      pas: clamp(strength + o[2] + n() + star * 0.5),
      def: clamp(strength + o[3] + n()),
      dri: clamp(strength + o[4] + n() + (p.pos === "MEI" || p.pos === "ATA" ? numBonus : 0)),
    };
    return {
      id: `${teamId}-${p.num}`,
      name: p.name,
      nick: shortName(p.name),
      num: p.num,
      pos: p.pos,
      pac: clamp(a.pac + star),
      sho: clamp(a.sho + star),
      pas: a.pas,
      def: clamp(a.def + star * 0.5),
      dri: clamp(a.dri + star),
      ovr: 0,
    };
  }).map((p) => ({ ...p, ovr: ovrOf(p.pos, { pac: p.pac, sho: p.sho, pas: p.pas, def: p.def, dri: p.dri }) }));
}

/** clube tem elenco oficial (senão, recebe elenco gerado) */
export const temElencoOficial = (teamId: string): boolean => !ELENCOS_GERADOS.includes(teamId);

export interface Kit {
  shirt: string;
  trim: string;
  shorts: string;
  gk: string;
}

export interface TeamData {
  id: string;
  name: string;
  short: string;
  /** divisão do Brasileirão: "A" ou "B" */
  group: "A" | "B";
  tagline: string;
  kits: [Kit, Kit];
  squad: SquadPlayer[];
}

/** Configuração escolhida pelo jogador para um lado: time, uniforme e 5 titulares (GK, FIXO, ALA_T, ALA_B, PIVO) */
export interface Setup {
  teamId: string;
  kit: 0 | 1;
  lineup: string[];
}

export const SLOT_LABELS = ["Goleiro", "Fixo", "Ala superior", "Ala inferior", "Pivô"] as const;
export const SLOT_SHORT = ["GOL", "FIX", "ALA", "ALA", "PIV"] as const;
export const POS_LABEL: Record<Pos, string> = {
  GK: "Goleiro",
  ZAG: "Zagueiro",
  LAT: "Lateral",
  MEI: "Meio-campo",
  ATA: "Atacante",
};

// ───────────────────────── atributos / função ─────────────────────────

function ovrOf(pos: Pos, a: Attrs): number {
  let v: number;
  switch (pos) {
    case "GK":
      v = a.def;
      break;
    case "ZAG":
      v = a.def * 0.45 + a.pas * 0.15 + a.pac * 0.15 + a.dri * 0.15 + a.sho * 0.1;
      break;
    case "LAT":
      v = a.pac * 0.25 + a.def * 0.25 + a.pas * 0.2 + a.dri * 0.2 + a.sho * 0.1;
      break;
    case "MEI":
      v = a.pas * 0.3 + a.dri * 0.25 + a.def * 0.15 + a.sho * 0.15 + a.pac * 0.15;
      break;
    default:
      v = a.sho * 0.3 + a.dri * 0.25 + a.pac * 0.25 + a.pas * 0.12 + a.def * 0.08;
  }
  return Math.round(v);
}

/** encaixe (0..1) de cada posição de origem em cada vaga do time */
const FIT: Record<number, Record<Pos, number>> = {
  0: { GK: 1, ZAG: 0.2, LAT: 0.2, MEI: 0.2, ATA: 0.2 },
  1: { GK: 0.2, ZAG: 1, LAT: 0.85, MEI: 0.8, ATA: 0.55 },
  2: { GK: 0.2, ZAG: 0.55, LAT: 0.9, MEI: 1, ATA: 0.95 },
  3: { GK: 0.2, ZAG: 0.55, LAT: 0.9, MEI: 1, ATA: 0.95 },
  4: { GK: 0.2, ZAG: 0.5, LAT: 0.5, MEI: 0.85, ATA: 1 },
};

export const roleFit = (pos: Pos, slot: number): number => FIT[slot][pos];

/** atributos efetivos do jogador jogando em determinada vaga (penaliza fora de posição) */
export function effectiveAttrs(p: SquadPlayer, slot: number): Attrs {
  const f = roleFit(p.pos, slot);
  const m = 0.88 + 0.12 * f;
  if (slot === 0) {
    return {
      pac: p.pac * m,
      sho: p.sho,
      pas: p.pas * m,
      def: p.pos === "GK" ? p.def : p.def * 0.55,
      dri: p.dri * m,
    };
  }
  return { pac: p.pac * m, sho: p.sho * m, pas: p.pas * m, def: p.def * m, dri: p.dri * m };
}

/** nota do jogador numa vaga (usada para sugerir e montar escalação automática) */
export function roleScore(p: SquadPlayer, slot: number): number {
  const a = effectiveAttrs(p, slot);
  let s: number;
  switch (slot) {
    case 0:
      s = a.def;
      break;
    case 1:
      s = a.def * 0.4 + a.pas * 0.2 + a.pac * 0.15 + a.dri * 0.15 + a.sho * 0.1;
      break;
    case 4:
      s = a.sho * 0.4 + a.dri * 0.2 + a.pac * 0.15 + a.pas * 0.15 + a.def * 0.1;
      break;
    default:
      s = a.pac * 0.25 + a.dri * 0.2 + a.pas * 0.2 + a.sho * 0.15 + a.def * 0.2;
  }
  return s;
}

// ───────────────────────── elenco gerado por clube ─────────────────────────

function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = [
  "Rafael", "Thiago", "Lucas", "Gustavo", "Mateus", "Caio", "Bruno", "Diego", "Felipe", "Henrique",
  "Igor", "Jonas", "Murilo", "Nando", "Otávio", "Pedro", "Renan", "Samuel", "Tiago", "Vitor",
  "Wallace", "Yuri", "Davi", "Enzo",
];
const LAST = [
  "Silva", "Souza", "Costa", "Rocha", "Lima", "Alves", "Ramos", "Dias", "Moura", "Pinto",
  "Nunes", "Freitas", "Cardoso", "Barros", "Teixeira", "Araújo", "Mendes", "Campos", "Ribeiro", "Farias",
  "Lopes", "Matos", "Braga", "Vieira",
];

/** ajuste de atributos por função: [vel, finalização, passe, defesa, drible] */
const ARCH: Record<Pos, [number, number, number, number, number]> = {
  GK: [-18, -40, -8, 6, -20],
  ZAG: [-6, -18, -6, 8, -12],
  LAT: [4, -10, 0, 2, 0],
  MEI: [-2, 0, 8, -2, 6],
  ATA: [4, 8, -2, -24, 6],
};

/** 14 jogadores: 2 goleiros, 3 zagueiros, 3 laterais, 3 meias e 3 atacantes */
const TEMPLATE: [Pos, number][] = [
  ["GK", 1],
  ["GK", 12],
  ["ZAG", 2],
  ["ZAG", 3],
  ["ZAG", 15],
  ["LAT", 4],
  ["LAT", 6],
  ["LAT", 16],
  ["MEI", 5],
  ["MEI", 8],
  ["MEI", 10],
  ["ATA", 7],
  ["ATA", 9],
  ["ATA", 11],
];

/** elenco determinístico: o mesmo clube sempre gera os mesmos jogadores */
function generateClub(id: string, strength: number, seed: number): SquadPlayer[] {
  const r = rng(seed);
  const used = new Set<string>();
  const clamp = (v: number) => Math.max(40, Math.min(94, Math.round(v)));
  return TEMPLATE.map(([pos, num]) => {
    let nick = "";
    do {
      nick = LAST[(r() * LAST.length) | 0];
    } while (used.has(nick));
    used.add(nick);
    const first = FIRST[(r() * FIRST.length) | 0];
    const o = ARCH[pos];
    const n = () => (r() - 0.5) * 10;
    const a: Attrs = {
      pac: clamp(strength + o[0] + n()),
      sho: clamp(strength + o[1] + n()),
      pas: clamp(strength + o[2] + n()),
      def: clamp(strength + o[3] + n()),
      dri: clamp(strength + o[4] + n()),
    };
    return { id: `${id}-${num}`, name: `${first} ${nick}`, nick, num, pos, ...a, ovr: ovrOf(pos, a) };
  });
}

// ───────────────────────── uniformes ─────────────────────────

const GK_COLORS = ["#f97316", "#7c3aed", "#22d3ee", "#f472b6", "#a3e635", "#facc15", "#f8fafc"];

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

export function colorDist(a: string, b: string): number {
  const x = rgb(a);
  const y = rgb(b);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/** cor de goleiro contrastante com a camisa */
function gkColor(shirt: string): string {
  let best = GK_COLORS[0];
  let bd = -1;
  for (const c of GK_COLORS) {
    const d = colorDist(shirt, c);
    if (d > bd) {
      bd = d;
      best = c;
    }
  }
  return best;
}

/** uniforme alternativo: camisa na cor complementar à principal */
function altKit(k: Kit): Kit {
  const hex = k.shirt.replace("#", "");
  const n = parseInt(hex, 16);
  const luma = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  const shirt = luma > 170 ? "#1e293b" : "#f1f5f9";
  return {
    shirt,
    trim: k.shirt,
    shorts: luma > 170 ? "#0f172a" : k.shirt,
    gk: gkColor(shirt),
  };
}

// ───────────────────────── catálogo: 40 clubes do Brasileirão ─────────────────────────

/**
 * Força do elenco pela posição na tabela de 2026 — o Brasileirão vira o ranking do jogo.
 * Média (~72) igual à dos clubes fictícios anteriores, para não desafinar a IA.
 */
function strengthFor(div: "A" | "B", pos: number): number {
  const t = (pos - 1) / 19; // 0 (líder) … 1 (último)
  return div === "A" ? 80 - t * 9 : 73 - t * 10;
}

function seedOf(id: string): number {
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h) + 1;
}

function makeTeam(row: Row, div: "A" | "B"): TeamData {
  const divName = DIVISIONS[div].name;
  const base = CLUB_KITS[row.id];
  const home: Kit = { ...base, gk: gkColor(base.shirt) };
  return {
    id: row.id,
    name: row.club,
    short: row.short,
    group: div,
    tagline: row.note ? row.note : `${divName} • ${row.pos}º em ${SEASON}`,
    kits: [home, altKit(home)],
    squad: officialSquad(row.id, strengthFor(div, row.pos)) ?? generateClub(row.id, strengthFor(div, row.pos), seedOf(row.id)),
  };
}

export const TEAMS: TeamData[] = [
  ...DIVISIONS.A.rows.map((r) => makeTeam(r, "A")),
  ...DIVISIONS.B.rows.map((r) => makeTeam(r, "B")),
];

export const teamData = (id: string): TeamData => TEAMS.find((t) => t.id === id) ?? TEAMS[0];

// ───────────────────────── escalação ─────────────────────────

/** Escalação automática: melhor goleiro + melhor encaixe para cada vaga */
export function autoLineup(t: TeamData): string[] {
  const used = new Set<string>();
  const out: string[] = new Array(5).fill("");
  const order = [0, 4, 1, 2, 3];
  for (const slot of order) {
    let best: SquadPlayer | null = null;
    let bs = -1;
    for (const p of t.squad) {
      if (used.has(p.id)) continue;
      const s = roleScore(p, slot) + (slot === 0 && p.pos !== "GK" ? -100 : 0);
      if (s > bs) {
        bs = s;
        best = p;
      }
    }
    if (best) {
      out[slot] = best.id;
      used.add(best.id);
    }
  }
  return out;
}

export function validLineup(t: TeamData, ids: string[]): boolean {
  if (!Array.isArray(ids) || ids.length !== 5) return false;
  const set = new Set(ids);
  return set.size === 5 && ids.every((id) => t.squad.some((p) => p.id === id));
}

export const defaultSetup = (teamId: string): Setup => ({
  teamId,
  kit: 0,
  lineup: autoLineup(teamData(teamId)),
});

export function lineupPlayers(t: TeamData, ids: string[]): SquadPlayer[] {
  const ok = validLineup(t, ids) ? ids : autoLineup(t);
  return ok.map((id) => t.squad.find((p) => p.id === id)!);
}

/** nota geral do time com a escalação escolhida + médias por setor */
export function teamRatings(t: TeamData, ids: string[]) {
  const pl = lineupPlayers(t, ids);
  const eff = pl.map((p, i) => effectiveAttrs(p, i));
  const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const ovr = Math.round(avg(pl.map((p, i) => roleScore(p, i))));
  return {
    ovr,
    atq: Math.round(avg([2, 3, 4].map((i) => (eff[i].sho + eff[i].dri + eff[i].pac) / 3))),
    mei: Math.round(avg([1, 2, 3].map((i) => eff[i].pas))),
    def: Math.round(avg([1, 2, 3].map((i) => eff[i].def))),
    gol: Math.round(eff[0].def),
  };
}

// ───────────────────────── resolução para a partida ─────────────────────────

function resolve(t: TeamData, kitIdx: 0 | 1, lineup: string[]): TeamDef {
  const k = t.kits[kitIdx];
  return {
    id: t.id,
    name: t.name,
    short: t.short,
    shirt: k.shirt,
    trim: k.trim,
    shorts: k.shorts,
    gk: k.gk,
    lineup: lineupPlayers(t, lineup),
  };
}

/** Resolve os dois lados da partida e troca para o uniforme 2 do segundo time se as camisas forem parecidas. */
export function resolveMatchTeams(a: Setup, b: Setup): [TeamDef, TeamDef] {
  const ta = teamData(a.teamId);
  const tb = teamData(b.teamId);
  const home = resolve(ta, a.kit, a.lineup);
  let away = resolve(tb, b.kit, b.lineup);
  if (colorDist(home.shirt, away.shirt) < 110) {
    const alt = resolve(tb, (1 - b.kit) as 0 | 1, b.lineup);
    if (colorDist(home.shirt, alt.shirt) > colorDist(home.shirt, away.shirt)) away = alt;
  }
  return [home, away];
}
