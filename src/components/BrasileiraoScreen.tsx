import { useEffect, useMemo, useState } from "react";
import Jersey from "./Jersey";
import {
  CLUB_KITS,
  DIVISIONS,
  NEXT_SEASON,
  SEASON,
  UPDATED_AT,
  pct,
  type Row,
  type Zone,
} from "../data/brasileirao";
import { cn } from "../utils/cn";

interface Props {
  onClose: () => void;
}

const ZONE_STYLE: Record<Zone, { bar: string; chip: string; dot: string }> = {
  champion: { bar: "bg-yellow-400", chip: "bg-yellow-400/15 text-yellow-300", dot: "bg-yellow-400" },
  lib: { bar: "bg-sky-500", chip: "bg-sky-500/15 text-sky-300", dot: "bg-sky-500" },
  libq: { bar: "bg-cyan-400", chip: "bg-cyan-400/15 text-cyan-300", dot: "bg-cyan-400" },
  sula: { bar: "bg-emerald-500", chip: "bg-emerald-500/15 text-emerald-300", dot: "bg-emerald-500" },
  acc: { bar: "bg-emerald-400", chip: "bg-emerald-400/15 text-emerald-300", dot: "bg-emerald-400" },
  playoff: { bar: "bg-amber-400", chip: "bg-amber-400/15 text-amber-300", dot: "bg-amber-400" },
  rel: { bar: "bg-red-500", chip: "bg-red-500/15 text-red-300", dot: "bg-red-500" },
  none: { bar: "bg-transparent", chip: "bg-white/10 text-white/60", dot: "bg-white/30" },
};

function sgText(n: number) {
  return n > 0 ? `+${n}` : String(n);
}

function Highlight({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
      <div className="font-display text-[11px] font-bold uppercase tracking-[0.25em] text-white/45">{label}</div>
      <div className="truncate font-display text-xl font-extrabold uppercase leading-tight">{value}</div>
      <div className="text-[11px] text-white/50">{sub}</div>
    </div>
  );
}

export default function BrasileiraoScreen({ onClose }: Props) {
  const [tab, setTab] = useState<"A" | "B">("A");
  const [picked, setPicked] = useState<string | null>(null);
  const div = DIVISIONS[tab];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const stats = useMemo(() => {
    const rows = div.rows;
    const best = (f: (r: Row) => number, min = false) =>
      rows.reduce((a, b) => ((min ? f(b) < f(a) : f(b) > f(a)) ? b : a), rows[0]);
    return {
      leader: rows[0],
      attack: best((r) => r.gp),
      defense: best((r) => r.gc, true),
      goals: rows.reduce((s, r) => s + r.gp, 0),
    };
  }, [div]);

  const changeTab = (t: "A" | "B") => {
    setTab(t);
    setPicked(null);
  };

  return (
    <div className="anim-fade-in fixed inset-0 z-50 overflow-y-auto bg-slate-950/95 backdrop-blur-md">
      <div className="mx-auto max-w-5xl px-3 pb-8 pt-3 sm:px-6 sm:pt-5">
        {/* cabeçalho */}
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <div className="font-display text-xs font-bold uppercase tracking-[0.2em] text-white/45 sm:tracking-[0.35em]">
              Campeonato Brasileiro • rumo a {NEXT_SEASON}
            </div>
            <h2 className="font-display text-4xl font-black uppercase italic leading-none text-yellow-300 sm:text-5xl">
              Brasileirão
            </h2>
            <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              Atualizado em {UPDATED_AT}
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 transition hover:bg-white/15"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        {/* aviso sobre 2027 */}
        <div className="mb-4 flex gap-2.5 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2.5 text-sm text-amber-100/90">
          <span aria-hidden className="mt-0.5">ℹ️</span>
          <p>
            O <b>Brasileirão {NEXT_SEASON}</b> ainda não começou, então não há pontos de {NEXT_SEASON} para mostrar. Esta é a
            classificação mais recente (<b>temporada {SEASON}</b>), que define quem disputa a Série A e a Série B em{" "}
            {NEXT_SEASON}. <b>Todos os 40 clubes das duas tabelas são jogáveis</b> — escolha em{" "}
            <i>Escolha o seu time</i>.
          </p>
        </div>

        {/* abas: duas tabelas separadas */}
        <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-black/40 p-1.5" role="tablist">
          {(["A", "B"] as const).map((id) => {
            const active = tab === id;
            return (
              <button
                key={id}
                role="tab"
                aria-selected={active}
                onClick={() => changeTab(id)}
                className={cn(
                  "rounded-xl px-3 py-2.5 font-display text-2xl font-black uppercase italic tracking-wide transition",
                  active
                    ? id === "A"
                      ? "bg-gradient-to-b from-yellow-300 to-amber-500 text-emerald-950 shadow-lg shadow-amber-500/20"
                      : "bg-gradient-to-b from-sky-300 to-sky-500 text-sky-950 shadow-lg shadow-sky-500/20"
                    : "text-white/55 hover:bg-white/10"
                )}
              >
                Série {id}
              </button>
            );
          })}
        </div>

        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-2xl font-extrabold uppercase tracking-wide">
            Brasileirão {div.name} <span className="text-white/40">{SEASON}</span>
          </h3>
          <span className="text-xs text-white/50">{div.status}</span>
        </div>

        {/* destaques */}
        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Highlight label="Líder" value={stats.leader.club} sub={`${stats.leader.pts} pontos`} />
          <Highlight label="Melhor ataque" value={stats.attack.club} sub={`${stats.attack.gp} gols`} />
          <Highlight label="Melhor defesa" value={stats.defense.club} sub={`${stats.defense.gc} gols sofridos`} />
          <Highlight label="Gols na competição" value={String(stats.goals)} sub={`${div.rows.length} clubes`} />
        </div>

        {/* tabela */}
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-black/30">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">
              Classificação do Brasileirão {div.name} {SEASON}
            </caption>
            <thead className="bg-white/5 font-display text-xs uppercase tracking-widest text-white/50">
              <tr>
                <th className="w-1.5 p-0" aria-hidden />
                <th className="w-8 py-2 text-center font-bold">#</th>
                <th className="py-2 pl-1 text-left font-bold">Time</th>
                <th className="w-9 py-2 text-center font-bold text-white/80">P</th>
                <th className="w-8 py-2 text-center font-bold">J</th>
                <th className="w-8 py-2 text-center font-bold">V</th>
                <th className="hidden w-8 py-2 text-center font-bold sm:table-cell">E</th>
                <th className="hidden w-8 py-2 text-center font-bold sm:table-cell">D</th>
                <th className="hidden w-9 py-2 text-center font-bold md:table-cell">GP</th>
                <th className="hidden w-9 py-2 text-center font-bold md:table-cell">GC</th>
                <th className="w-10 py-2 text-center font-bold">SG</th>
                <th className="hidden w-10 py-2 text-center font-bold md:table-cell">%</th>
                <th className="hidden py-2 pl-3 text-left font-bold lg:table-cell">Situação</th>
              </tr>
            </thead>
            <tbody>
              {div.rows.map((r) => {
                const z = ZONE_STYLE[r.zone];
                const on = picked === r.id;
                return (
                  <tr
                    key={r.id}
                    onClick={() => setPicked(on ? null : r.id)}
                    className={cn(
                      "cursor-pointer border-t border-white/5 transition-colors",
                      on ? "bg-yellow-400/10" : "hover:bg-white/5"
                    )}
                  >
                    <td className={cn("w-1.5 p-0", z.bar)} />
                    <td className="py-1.5 text-center font-display text-lg font-extrabold tabular-nums text-white/80">{r.pos}</td>
                    <td className="py-1.5 pl-1 pr-2">
                      <div className="flex items-center gap-2">
                        <Jersey {...CLUB_KITS[r.id]} className="h-7 w-7 shrink-0" />
                        <div className="min-w-0 leading-tight">
                          <div className="truncate font-display text-lg font-bold tracking-wide">
                            <span className="sm:hidden">{r.short}</span>
                            <span className="hidden sm:inline">{r.club}</span>
                          </div>
                          {r.note && (
                            <div className={cn("w-fit rounded px-1 text-[10px] font-bold uppercase tracking-wider lg:hidden", z.chip)}>
                              {r.note}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="text-center font-display text-xl font-black tabular-nums text-yellow-300">{r.pts}</td>
                    <td className="text-center tabular-nums text-white/70">{r.j}</td>
                    <td className="text-center tabular-nums text-white/70">{r.v}</td>
                    <td className="hidden text-center tabular-nums text-white/70 sm:table-cell">{r.e}</td>
                    <td className="hidden text-center tabular-nums text-white/70 sm:table-cell">{r.d}</td>
                    <td className="hidden text-center tabular-nums text-white/70 md:table-cell">{r.gp}</td>
                    <td className="hidden text-center tabular-nums text-white/70 md:table-cell">{r.gc}</td>
                    <td
                      className={cn(
                        "text-center font-semibold tabular-nums",
                        r.sg > 0 ? "text-emerald-400" : r.sg < 0 ? "text-red-400" : "text-white/60"
                      )}
                    >
                      {sgText(r.sg)}
                    </td>
                    <td className="hidden text-center tabular-nums text-white/50 md:table-cell">{pct(r)}</td>
                    <td className="hidden py-1.5 pl-3 pr-3 lg:table-cell">
                      {r.note ? (
                        <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wider", z.chip)}>
                          {r.note}
                        </span>
                      ) : (
                        <span className="text-white/25">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-1.5 text-[11px] text-white/40">
          P = pontos • J = jogos • V = vitórias • E = empates • D = derrotas • GP/GC = gols pró/contra • SG = saldo de gols • % =
          aproveitamento. Uniformes ilustrativos (não são os escudos oficiais).
        </p>

        {/* legenda */}
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
          {div.legend.map((l) => (
            <div key={l.zone} className="flex items-center gap-1.5 text-xs text-white/70">
              <span className={cn("h-3 w-1.5 rounded-sm", ZONE_STYLE[l.zone].dot)} />
              {l.label}
            </div>
          ))}
        </div>

        {/* rumo a 2027 */}
        <h3 className="mb-2 mt-6 font-display text-2xl font-extrabold uppercase tracking-wide">
          Rumo a {NEXT_SEASON} <span className="text-white/40">• {div.name}</span>
        </h3>
        <div className={cn("grid gap-3", div.next.length > 2 ? "md:grid-cols-3" : "md:grid-cols-2")}>
          {div.next.map((n) => (
            <div key={n.title} className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
              <div className="mb-1.5 font-display text-lg font-extrabold uppercase tracking-wide text-yellow-300">{n.title}</div>
              <ul className="space-y-1.5 text-sm text-white/75">
                {n.items.map((it) => (
                  <li key={it} className="flex gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-white/35" />
                    <span>{it}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-4 text-center text-[11px] text-white/35">
          Dados compilados de fontes públicas (CBF e imprensa esportiva) em {UPDATED_AT}.
        </p>
      </div>
    </div>
  );
}
