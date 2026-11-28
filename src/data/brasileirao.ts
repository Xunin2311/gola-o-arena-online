/**
 * Tabelas do Campeonato Brasileiro — Série A e Série B.
 *
 * ATENÇÃO: o Brasileirão 2027 ainda não começou. Estes são os dados reais mais recentes
 * (temporada 2026), que definem quem disputa cada divisão em 2027.
 * Para atualizar: altere UPDATED_AT, as linhas das divisões e os resumos abaixo.
 *
 * Fontes: CBF, Wikipédia e imprensa esportiva (compilado em 28/11/2026).
 */

export const UPDATED_AT = "28/11/2026";
export const SEASON = 2026;
export const NEXT_SEASON = 2027;

export type Zone = "champion" | "lib" | "libq" | "sula" | "acc" | "playoff" | "rel" | "none";

export interface Row {
  pos: number;
  id: string;
  club: string;
  short: string;
  pts: number;
  j: number;
  v: number;
  e: number;
  d: number;
  gp: number;
  gc: number;
  sg: number;
  zone: Zone;
  note?: string;
}

export interface Division {
  id: "A" | "B";
  name: string;
  totalRounds: number;
  /** texto sobre o andamento da competição */
  status: string;
  rows: Row[];
  legend: { zone: Zone; label: string }[];
  next: { title: string; items: string[] }[];
}

export interface ClubKit {
  shirt: string;
  trim: string;
  shorts: string;
}

/** Cores aproximadas dos uniformes (não são escudos oficiais) */
export const CLUB_KITS: Record<string, ClubKit> = {
  // Série A
  flamengo: { shirt: "#d71920", trim: "#111827", shorts: "#111827" },
  palmeiras: { shirt: "#0b7a3b", trim: "#f8fafc", shorts: "#f8fafc" },
  cruzeiro: { shirt: "#1d4ed8", trim: "#f8fafc", shorts: "#f8fafc" },
  fluminense: { shirt: "#7a1f3d", trim: "#15803d", shorts: "#f8fafc" },
  athletico: { shirt: "#c1121f", trim: "#111827", shorts: "#111827" },
  bahia: { shirt: "#1d4ed8", trim: "#dc2626", shorts: "#f8fafc" },
  atletico_mg: { shirt: "#111827", trim: "#f8fafc", shorts: "#111827" },
  bragantino: { shirt: "#f8fafc", trim: "#dc2626", shorts: "#f8fafc" },
  santos: { shirt: "#f8fafc", trim: "#111827", shorts: "#f8fafc" },
  saopaulo: { shirt: "#f8fafc", trim: "#dc2626", shorts: "#f8fafc" },
  vasco: { shirt: "#111827", trim: "#f8fafc", shorts: "#111827" },
  coritiba: { shirt: "#15803d", trim: "#f8fafc", shorts: "#f8fafc" },
  vitoria: { shirt: "#dc2626", trim: "#111827", shorts: "#111827" },
  botafogo: { shirt: "#111827", trim: "#f8fafc", shorts: "#111827" },
  corinthians: { shirt: "#f8fafc", trim: "#111827", shorts: "#111827" },
  gremio: { shirt: "#2563eb", trim: "#111827", shorts: "#111827" },
  mirassol: { shirt: "#facc15", trim: "#15803d", shorts: "#15803d" },
  internacional: { shirt: "#dc2626", trim: "#f8fafc", shorts: "#f8fafc" },
  remo: { shirt: "#1e3a8a", trim: "#f8fafc", shorts: "#f8fafc" },
  chapecoense: { shirt: "#15803d", trim: "#f8fafc", shorts: "#f8fafc" },
  // Série B
  novorizontino: { shirt: "#facc15", trim: "#111827", shorts: "#111827" },
  juventude: { shirt: "#15803d", trim: "#f8fafc", shorts: "#f8fafc" },
  vilanova: { shirt: "#dc2626", trim: "#f8fafc", shorts: "#f8fafc" },
  fortaleza: { shirt: "#1d4ed8", trim: "#dc2626", shorts: "#f8fafc" },
  criciuma: { shirt: "#facc15", trim: "#111827", shorts: "#111827" },
  atletico_go: { shirt: "#dc2626", trim: "#111827", shorts: "#111827" },
  crb: { shirt: "#dc2626", trim: "#f8fafc", shorts: "#f8fafc" },
  goias: { shirt: "#15803d", trim: "#f8fafc", shorts: "#f8fafc" },
  sport: { shirt: "#dc2626", trim: "#111827", shorts: "#111827" },
  operario: { shirt: "#111827", trim: "#f8fafc", shorts: "#111827" },
  saobernardo: { shirt: "#facc15", trim: "#111827", shorts: "#111827" },
  botafogo_sp: { shirt: "#dc2626", trim: "#111827", shorts: "#f8fafc" },
  athletic: { shirt: "#f8fafc", trim: "#111827", shorts: "#111827" },
  cuiaba: { shirt: "#facc15", trim: "#15803d", shorts: "#15803d" },
  nautico: { shirt: "#dc2626", trim: "#f8fafc", shorts: "#f8fafc" },
  ceara: { shirt: "#111827", trim: "#f8fafc", shorts: "#111827" },
  avai: { shirt: "#1d4ed8", trim: "#f8fafc", shorts: "#f8fafc" },
  londrina: { shirt: "#1d4ed8", trim: "#f8fafc", shorts: "#f8fafc" },
  america_mg: { shirt: "#15803d", trim: "#f8fafc", shorts: "#f8fafc" },
  pontepreta: { shirt: "#111827", trim: "#f8fafc", shorts: "#111827" },
};

// [id, nome, sigla, pts, j, v, e, d, gp, gc, zona, observação]
type Raw = [string, string, string, number, number, number, number, number, number, number, Zone, string?];

function build(raw: Raw[]): Row[] {
  return raw.map(([id, club, short, pts, j, v, e, d, gp, gc, zone, note], i) => ({
    pos: i + 1,
    id,
    club,
    short,
    pts,
    j,
    v,
    e,
    d,
    gp,
    gc,
    sg: gp - gc,
    zone,
    note,
  }));
}

// ───────────────────────── Série A (36ª/37ª rodada de 38 — 28/11/2026) ─────────────────────────
const SERIE_A = build([
  ["flamengo", "Flamengo", "FLA", 80, 36, 24, 8, 4, 74, 31, "champion", "Campeão 2026"],
  ["palmeiras", "Palmeiras", "PAL", 74, 37, 21, 11, 5, 64, 29, "lib", "Vice • Libertadores"],
  ["cruzeiro", "Cruzeiro", "CRU", 69, 37, 21, 6, 10, 60, 50, "lib", "Libertadores"],
  ["fluminense", "Fluminense", "FLU", 63, 37, 18, 9, 10, 57, 43, "lib", "Libertadores"],
  ["athletico", "Athletico-PR", "CAP", 57, 36, 16, 9, 11, 56, 47, "libq", "Libertadores (prévia)"],
  ["bahia", "Bahia", "BAH", 54, 36, 14, 12, 10, 50, 46, "libq", "Libertadores (prévia)"],
  ["atletico_mg", "Atlético-MG", "CAM", 52, 36, 14, 10, 12, 45, 41, "sula", "Sul-Americana"],
  ["bragantino", "Red Bull Bragantino", "RBB", 50, 36, 14, 8, 14, 46, 41, "sula", "Sul-Americana"],
  ["santos", "Santos", "SAN", 50, 36, 13, 11, 12, 51, 51, "sula", "Sul-Americana"],
  ["saopaulo", "São Paulo", "SAO", 48, 37, 13, 9, 15, 43, 42, "sula", "Sul-Americana"],
  ["vasco", "Vasco da Gama", "VAS", 47, 36, 13, 8, 15, 47, 52, "sula", "Sul-Americana"],
  ["coritiba", "Coritiba", "CFC", 45, 36, 12, 9, 15, 41, 52, "sula", "Sul-Americana"],
  ["vitoria", "Vitória", "VIT", 44, 36, 12, 8, 16, 42, 54, "none"],
  ["botafogo", "Botafogo", "BOT", 43, 36, 11, 10, 15, 47, 58, "none"],
  ["corinthians", "Corinthians", "COR", 41, 36, 10, 11, 15, 41, 43, "none"],
  ["gremio", "Grêmio", "GRE", 41, 36, 10, 11, 15, 40, 47, "none"],
  ["mirassol", "Mirassol", "MIR", 41, 36, 10, 11, 15, 39, 49, "rel", "Zona de rebaixamento"],
  ["internacional", "Internacional", "INT", 38, 36, 9, 11, 16, 41, 49, "rel", "Zona de rebaixamento"],
  ["remo", "Remo", "REM", 32, 37, 7, 11, 19, 42, 64, "rel", "Rebaixado"],
  ["chapecoense", "Chapecoense", "CHA", 24, 37, 5, 9, 23, 37, 74, "rel", "Rebaixada"],
]);

// ───────────────────────── Série B (38 rodadas concluídas — 28/11/2026) ─────────────────────────
const SERIE_B = build([
  ["novorizontino", "Novorizontino", "NOV", 73, 38, 21, 10, 7, 67, 32, "champion", "Campeão • acesso"],
  ["juventude", "Juventude", "JUV", 71, 38, 20, 11, 7, 51, 26, "acc", "Acesso à Série A"],
  ["vilanova", "Vila Nova", "VNO", 66, 38, 19, 9, 10, 53, 39, "acc", "Acesso pelos playoffs"],
  ["fortaleza", "Fortaleza", "FOR", 65, 38, 17, 14, 7, 45, 33, "playoff", "Final dos playoffs"],
  ["criciuma", "Criciúma", "CRI", 62, 38, 18, 8, 12, 38, 32, "playoff", "Final dos playoffs"],
  ["atletico_go", "Atlético-GO", "AGO", 61, 38, 16, 13, 9, 46, 35, "none", "Eliminado nos playoffs"],
  ["crb", "CRB", "CRB", 59, 38, 17, 8, 13, 58, 52, "none"],
  ["goias", "Goiás", "GOI", 58, 38, 17, 7, 14, 39, 44, "none"],
  ["sport", "Sport", "SPT", 58, 38, 15, 13, 10, 53, 42, "none"],
  ["operario", "Operário-PR", "OPE", 57, 38, 16, 9, 13, 51, 50, "none"],
  ["saobernardo", "São Bernardo", "SBE", 53, 38, 14, 11, 13, 54, 44, "none"],
  ["botafogo_sp", "Botafogo-SP", "BSP", 51, 38, 14, 9, 15, 45, 41, "none"],
  ["athletic", "Athletic", "ATH", 48, 38, 11, 15, 12, 46, 46, "none"],
  ["cuiaba", "Cuiabá", "CUI", 47, 38, 11, 14, 13, 34, 33, "none"],
  ["nautico", "Náutico", "NAU", 46, 38, 12, 10, 16, 41, 51, "none"],
  ["ceara", "Ceará", "CEA", 44, 38, 11, 11, 16, 39, 48, "none"],
  ["avai", "Avaí", "AVA", 43, 38, 12, 7, 19, 37, 47, "rel", "Rebaixado à Série C"],
  ["londrina", "Londrina", "LON", 35, 38, 9, 8, 21, 47, 59, "rel", "Rebaixado à Série C"],
  ["america_mg", "América-MG", "AME", 29, 38, 8, 5, 25, 27, 57, "rel", "Rebaixado à Série C"],
  ["pontepreta", "Ponte Preta", "PON", 15, 38, 3, 6, 29, 21, 81, "rel", "Rebaixada à Série C"],
]);

export const DIVISIONS: Record<"A" | "B", Division> = {
  A: {
    id: "A",
    name: "Série A",
    totalRounds: 38,
    status: "36ª/37ª rodada de 38 • Flamengo já é campeão • vagas pela posição atual",
    rows: SERIE_A,
    legend: [
      { zone: "champion", label: "Campeão" },
      { zone: "lib", label: "Libertadores 2027 (fase de grupos)" },
      { zone: "libq", label: "Libertadores 2027 (fase prévia)" },
      { zone: "sula", label: "Sul-Americana 2027" },
      { zone: "rel", label: "Rebaixamento" },
    ],
    next: [
      {
        title: "Rebaixados para a Série B 2027",
        items: [
          "Confirmados: Remo e Chapecoense",
          "Faltam 2 vagas no Z4, definidas nas rodadas 37 e 38 (Internacional, Mirassol, Corinthians, Grêmio e Botafogo ainda estão na briga)",
        ],
      },
      {
        title: "Novos na Série A 2027 (vindos da Série B)",
        items: [
          "Confirmados: Novorizontino, Juventude e Vila Nova",
          "4ª vaga: Fortaleza ou Criciúma (jogo decisivo em 28/11)",
        ],
      },
    ],
  },
  B: {
    id: "B",
    name: "Série B",
    totalRounds: 38,
    status: "38 rodadas concluídas • playoffs de acesso em andamento",
    rows: SERIE_B,
    legend: [
      { zone: "champion", label: "Campeão e acesso à Série A 2027" },
      { zone: "acc", label: "Acesso à Série A 2027" },
      { zone: "playoff", label: "Final dos playoffs de acesso" },
      { zone: "rel", label: "Rebaixamento à Série C 2027" },
    ],
    next: [
      {
        title: "Sobem para a Série A 2027",
        items: [
          "Confirmados: Novorizontino (campeão), Juventude e Vila Nova",
          "4ª vaga: Fortaleza ou Criciúma (jogo decisivo em 28/11)",
        ],
      },
      {
        title: "Caem para a Série C 2027",
        items: ["Avaí, Londrina, América-MG e Ponte Preta"],
      },
      {
        title: "Já confirmados na Série B 2027",
        items: [
          "Rebaixados da Série A: Remo e Chapecoense",
          "Permanecem: CRB, Goiás, Sport, Operário-PR, São Bernardo, Botafogo-SP, Athletic, Cuiabá, Náutico e Ceará",
          "Subiram da Série C: Maringá, Ferroviária, Inter de Limeira e Santa Cruz",
          "Faltam 4 vagas: Atlético-GO, o perdedor de Fortaleza × Criciúma e 2 rebaixados da Série A",
        ],
      },
    ],
  },
};

export const pct = (r: Row) => (r.j ? Math.round((r.pts / (r.j * 3)) * 100) : 0);
