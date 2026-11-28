import type { Hud, MatchConfig } from "../game/types";
import Jersey from "./Jersey";

interface Props {
  hud: Hud;
  cfg: MatchConfig;
  onRematch: () => void;
  onExit: () => void;
}

function StatRow({
  label,
  a,
  b,
  colors,
  suffix = "",
}: {
  label: string;
  a: number;
  b: number;
  colors: [string, string];
  suffix?: string;
}) {
  const total = a + b || 1;
  const pa = (a / total) * 100;
  return (
    <div>
      <div className="mb-1 flex items-center justify-between font-display text-lg font-bold tabular-nums">
        <span>
          {a}
          {suffix}
        </span>
        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-white/60">{label}</span>
        <span>
          {b}
          {suffix}
        </span>
      </div>
      <div className="flex h-2 overflow-hidden rounded-full bg-white/10">
        <div style={{ width: `${a + b === 0 ? 50 : pa}%`, background: colors[0] }} className="transition-all" />
        <div style={{ width: `${a + b === 0 ? 50 : 100 - pa}%`, background: colors[1] }} className="transition-all" />
      </div>
    </div>
  );
}

export default function EndScreen({ hud, cfg, onRematch, onExit }: Props) {
  const [s0, s1] = hud.score;
  const [t0, t1] = hud.teams;
  const winner = s0 > s1 ? 0 : s1 > s0 ? 1 : -1;

  let title = "EMPATE";
  let tone = "from-slate-200 to-slate-400";
  if (cfg.mode === "1p") {
    if (winner === 0) {
      title = "VITÓRIA!";
      tone = "from-yellow-200 via-yellow-400 to-amber-500";
    } else if (winner === 1) {
      title = "DERROTA";
      tone = "from-rose-300 to-red-500";
    }
  } else if (winner >= 0) {
    title = `${winner === 0 ? "JOGADOR 1" : "JOGADOR 2"} VENCEU!`;
    tone = "from-yellow-200 via-yellow-400 to-amber-500";
  }

  const possTotal = hud.stats.poss[0] + hud.stats.poss[1] || 1;
  const p0 = Math.round((hud.stats.poss[0] / possTotal) * 100);
  const colors: [string, string] = [t0.shirt, t1.shirt === t0.shirt ? t1.trim : t1.shirt];

  return (
    <div className="anim-fade-in absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-black/70 p-3 backdrop-blur-sm sm:p-6">
      <div className="anim-fade-up w-full max-w-lg rounded-3xl border border-white/10 bg-slate-950/90 p-5 shadow-2xl sm:p-7">
        <p className="text-center text-xs font-semibold uppercase tracking-[0.35em] text-white/50">Fim de jogo</p>
        <h2
          className={`bg-gradient-to-b ${tone} bg-clip-text text-center font-display text-5xl font-black italic leading-tight text-transparent sm:text-6xl`}
        >
          {title}
        </h2>

        <div className="my-4 flex items-center justify-center gap-3 sm:gap-6">
          <div className="flex flex-1 flex-col items-center gap-1">
            <Jersey {...t0} className="h-14 w-14 sm:h-16 sm:w-16" />
            <span className="font-display text-lg font-bold uppercase tracking-wide">{t0.name}</span>
          </div>
          <div className="font-display text-6xl font-black tabular-nums sm:text-7xl">
            {s0}
            <span className="mx-2 text-white/30">:</span>
            {s1}
          </div>
          <div className="flex flex-1 flex-col items-center gap-1">
            <Jersey {...t1} className="h-14 w-14 sm:h-16 sm:w-16" />
            <span className="font-display text-lg font-bold uppercase tracking-wide">{t1.name}</span>
          </div>
        </div>

        <div className="space-y-3 rounded-2xl bg-white/5 p-4">
          <StatRow label="Posse de bola" a={p0} b={100 - p0} suffix="%" colors={colors} />
          <StatRow label="Finalizações" a={hud.stats.shots[0]} b={hud.stats.shots[1]} colors={colors} />
          <StatRow label="No alvo" a={hud.stats.onTarget[0]} b={hud.stats.onTarget[1]} colors={colors} />
          <StatRow label="Defesas" a={hud.stats.saves[0]} b={hud.stats.saves[1]} colors={colors} />
        </div>

        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <button
            onClick={onRematch}
            className="flex-1 rounded-xl bg-gradient-to-b from-yellow-300 to-amber-500 px-5 py-3 font-display text-xl font-extrabold uppercase tracking-wide text-emerald-950 shadow-lg shadow-amber-500/20 transition hover:brightness-110 active:scale-[0.98]"
          >
            Jogar novamente
          </button>
          <button
            onClick={onExit}
            className="flex-1 rounded-xl border border-white/20 bg-white/5 px-5 py-3 font-display text-xl font-bold uppercase tracking-wide transition hover:bg-white/10 active:scale-[0.98]"
          >
            Menu principal
          </button>
        </div>
      </div>
    </div>
  );
}
