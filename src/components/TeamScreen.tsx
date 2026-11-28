import { useEffect, useMemo, useState } from "react";
import Jersey from "./Jersey";
import {
  POS_LABEL,
  SLOT_LABELS,
  SLOT_SHORT,
  TEAMS,
  autoLineup,
  roleFit,
  roleScore,
  teamData,
  teamRatings,
  temElencoOficial,
  type Setup,
} from "../game/teams";
import type { Pos, SquadPlayer } from "../game/types";
import { cn } from "../utils/cn";

interface Props {
  title: string;
  setup: Setup;
  /** time já usado pelo outro lado (não pode ser repetido) */
  blockedId: string;
  onConfirm: (s: Setup) => void;
  onCancel: () => void;
}

const TABS = [
  ["ALL", "Todos"],
  ["GK", "Goleiros"],
  ["DEF", "Defensores"],
  ["MEI", "Meias"],
  ["ATA", "Atacantes"],
] as const;
type Tab = (typeof TABS)[number][0];

const inTab = (tab: Tab, pos: Pos) =>
  tab === "ALL" || (tab === "DEF" ? pos === "ZAG" || pos === "LAT" : tab === pos);

// posição dos jogadores no mini-campo (% da largura / altura)
const SLOT_POS = [
  { x: 9, y: 50 },
  { x: 29, y: 50 },
  { x: 55, y: 20 },
  { x: 55, y: 80 },
  { x: 80, y: 50 },
];

const tone = (v: number) => (v >= 85 ? "text-emerald-400" : v >= 72 ? "text-yellow-300" : "text-orange-400");

function luma(hex: string) {
  const n = parseInt(hex.replace("#", ""), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
}

function OvrBadge({ v, size = "md" }: { v: number; size?: "sm" | "md" | "lg" }) {
  const bg =
    v >= 85
      ? "from-yellow-300 to-amber-500 text-emerald-950"
      : v >= 78
      ? "from-emerald-400 to-emerald-600 text-white"
      : "from-slate-500 to-slate-700 text-white";
  const sz = size === "lg" ? "h-14 w-14 text-3xl" : size === "md" ? "h-9 w-9 text-xl" : "h-7 w-7 text-base";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-lg bg-gradient-to-b font-display font-black tabular-nums shadow",
        bg,
        sz
      )}
    >
      {v}
    </span>
  );
}

function RatingBar({ label, value }: { label: string; value: number }) {
  const w = Math.max(4, Math.min(100, ((value - 40) / 60) * 100));
  return (
    <div className="flex items-center gap-2">
      <span className="w-8 font-display text-sm font-bold tracking-wider text-white/60">{label}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
        <div
          className={cn(
            "h-full rounded-full",
            value >= 85 ? "bg-emerald-400" : value >= 72 ? "bg-yellow-400" : "bg-orange-400"
          )}
          style={{ width: `${w}%` }}
        />
      </div>
      <span className={cn("w-7 text-right font-display text-lg font-extrabold tabular-nums", tone(value))}>{value}</span>
    </div>
  );
}

export default function TeamScreen({ title, setup, blockedId, onConfirm, onCancel }: Props) {
  const [teamId, setTeamId] = useState(setup.teamId);
  const [kit, setKit] = useState<0 | 1>(setup.kit);
  const [lineup, setLineup] = useState<string[]>(setup.lineup);
  const [slot, setSlot] = useState(4);
  const [tab, setTab] = useState<Tab>("ALL");
  const [group, setGroup] = useState<"A" | "B">(teamData(setup.teamId).group);

  const team = teamData(teamId);
  const k = team.kits[kit];
  const players = useMemo(() => lineup.map((id) => team.squad.find((p) => p.id === id)!), [lineup, team]);
  const ratings = useMemo(() => teamRatings(team, lineup), [team, lineup]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const pickTeam = (id: string) => {
    if (id === blockedId) return;
    setTeamId(id);
    setKit(0);
    setLineup(autoLineup(teamData(id)));
    setSlot(4);
    setTab("ALL");
  };

  const assign = (p: SquadPlayer) => {
    const cur = lineup.indexOf(p.id);
    const next = [...lineup];
    if (cur >= 0) {
      next[cur] = lineup[slot];
      next[slot] = p.id;
    } else {
      next[slot] = p.id;
    }
    setLineup(next);
    setSlot((slot + 1) % 5);
  };

  const list = useMemo(
    () =>
      team.squad
        .filter((p) => inTab(tab, p.pos))
        .sort((a, b) => {
          const fa = roleFit(a.pos, slot);
          const fb = roleFit(b.pos, slot);
          if (Math.abs(fa - fb) > 0.04 && tab === "ALL") return fb - fa;
          return roleScore(b, slot) - roleScore(a, slot);
        }),
    [team, tab, slot]
  );

  const groupTeams = TEAMS.filter((t) => t.group === group);

  return (
    <div className="anim-fade-in fixed inset-0 z-50 overflow-y-auto bg-slate-950/95 backdrop-blur-md">
      <div className="mx-auto flex min-h-full max-w-6xl flex-col px-3 pt-3 sm:px-6 sm:pt-5">
        {/* cabeçalho */}
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <div className="font-display text-xs font-bold uppercase tracking-[0.35em] text-white/45">Time & escalação</div>
            <h2 className="font-display text-3xl font-black uppercase italic leading-none text-yellow-300 sm:text-4xl">{title}</h2>
          </div>
          <button
            onClick={onCancel}
            aria-label="Fechar"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/5 transition hover:bg-white/15"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div className="grid flex-1 gap-4 pb-4 lg:grid-cols-[290px_1fr]">
          {/* lista de times */}
          <aside className="min-w-0">
            <div className="mb-2 flex gap-1 rounded-xl border border-white/10 bg-black/40 p-1">
              {(
                [
                  ["A", "Série A"],
                  ["B", "Série B"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setGroup(id)}
                  className={cn(
                    "flex-1 rounded-lg px-2 py-1.5 font-display text-lg font-bold uppercase tracking-wide transition",
                    group === id ? "bg-white/15 text-white" : "text-white/50 hover:bg-white/10"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex gap-2 overflow-x-auto pb-2 lg:max-h-[calc(100vh-230px)] lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden lg:pb-0 lg:pr-1">
              {groupTeams.map((t) => {
                const sel = t.id === teamId;
                const blocked = t.id === blockedId;
                const r = teamRatings(t, autoLineup(t));
                return (
                  <button
                    key={t.id}
                    onClick={() => pickTeam(t.id)}
                    disabled={blocked}
                    aria-pressed={sel}
                    className={cn(
                      "flex min-w-[245px] items-center gap-3 rounded-xl border p-2 text-left transition lg:min-w-0",
                      sel
                        ? "border-yellow-400 bg-yellow-400/10 ring-1 ring-yellow-400"
                        : "border-white/10 bg-white/5 hover:bg-white/10",
                      blocked && "cursor-not-allowed opacity-35"
                    )}
                  >
                    <Jersey {...t.kits[0]} className="h-11 w-11 shrink-0" />
                    <div className="min-w-0 flex-1 leading-tight">
                      <div className="truncate font-display text-xl font-extrabold uppercase tracking-wide">{t.name}</div>
                      <div className="truncate text-[11px] text-white/50">
                        {blocked ? "Escolhido pelo outro lado" : t.tagline}
                      </div>
                    </div>
                    <OvrBadge v={r.ovr} size="sm" />
                  </button>
                );
              })}
            </div>
          </aside>

          {/* detalhes */}
          <section className="min-w-0 space-y-4">
            {/* cabeçalho do time */}
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <div className="flex flex-wrap items-center gap-4">
                <Jersey {...k} className="h-20 w-20 shrink-0 drop-shadow-lg" />
                <div className="min-w-[11rem] flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-yellow-400/15 px-1.5 py-0.5 font-display text-[11px] font-bold uppercase tracking-[0.2em] text-yellow-300">
                      Série {team.group}
                    </span>
                    <span className="text-xs text-white/45">{team.squad.length} jogadores no elenco</span>
                    {!temElencoOficial(team.id) && (
                      <span className="rounded bg-orange-500/15 px-1.5 py-0.5 font-display text-[11px] font-bold uppercase tracking-wider text-orange-300">
                        elenco gerado
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-3xl font-black uppercase italic leading-none sm:text-4xl">{team.name}</h3>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="font-display text-xs font-bold uppercase tracking-[0.25em] text-white/45">Uniforme</span>
                    {([0, 1] as const).map((i) => (
                      <button
                        key={i}
                        onClick={() => setKit(i)}
                        aria-label={`Uniforme ${i + 1}`}
                        aria-pressed={kit === i}
                        className={cn(
                          "rounded-lg border p-1 transition",
                          kit === i ? "border-yellow-400 bg-yellow-400/15" : "border-white/10 bg-white/5 hover:bg-white/10"
                        )}
                      >
                        <Jersey {...team.kits[i]} className="h-9 w-9" />
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right leading-none">
                    <div className="font-display text-[11px] font-bold uppercase tracking-[0.25em] text-white/45">Geral</div>
                    <div className="hidden text-[11px] text-white/40 sm:block">escalação atual</div>
                  </div>
                  <OvrBadge v={ratings.ovr} size="lg" />
                </div>
              </div>
              <div className="mt-4 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                <RatingBar label="ATQ" value={ratings.atq} />
                <RatingBar label="MEI" value={ratings.mei} />
                <RatingBar label="DEF" value={ratings.def} />
                <RatingBar label="GOL" value={ratings.gol} />
              </div>
            </div>

            {/* escalação */}
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-display text-xl font-extrabold uppercase tracking-wide">Escalação titular</h4>
                <button
                  onClick={() => {
                    setLineup(autoLineup(team));
                    setSlot(4);
                  }}
                  className="rounded-lg border border-white/15 bg-white/5 px-3 py-1 font-display text-base font-bold uppercase tracking-wide transition hover:bg-white/15"
                >
                  ✨ Escalação automática
                </button>
              </div>
              <div
                className="relative mx-auto aspect-[4/3] w-full max-w-2xl overflow-hidden rounded-xl border border-white/15 sm:aspect-[16/8]"
                style={{
                  background:
                    "repeating-linear-gradient(90deg, #2a9248 0 8.33%, #2f9a4d 8.33% 16.66%)",
                }}
              >
                <div className="absolute inset-2 rounded border-2 border-white/50" />
                <div className="absolute inset-y-2 left-1/2 w-0.5 -translate-x-1/2 bg-white/50" />
                <div className="absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/50" />
                <div className="absolute inset-y-[26%] left-2 w-[13%] rounded-r border-2 border-l-0 border-white/50" />
                <div className="absolute inset-y-[26%] right-2 w-[13%] rounded-l border-2 border-r-0 border-white/50" />
                <div className="absolute bottom-1 right-2 text-[10px] font-bold uppercase tracking-widest text-white/50">Ataque →</div>
                {players.map((p, i) => {
                  const sel = slot === i;
                  const fit = roleFit(p.pos, i);
                  const dark = luma(k.shirt) < 140;
                  return (
                    <button
                      key={`${i}-${p.id}`}
                      onClick={() => setSlot(i)}
                      aria-pressed={sel}
                      aria-label={`${SLOT_LABELS[i]}: ${p.name}`}
                      style={{ left: `${SLOT_POS[i].x}%`, top: `${SLOT_POS[i].y}%` }}
                      className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center transition-transform hover:scale-105"
                    >
                      <span
                        className={cn(
                          "relative flex h-11 w-11 items-center justify-center rounded-full border-[3px] font-display text-xl font-black shadow-lg sm:h-12 sm:w-12",
                          sel ? "scale-110 border-yellow-300 ring-4 ring-yellow-300/40" : "border-white/80"
                        )}
                        style={{
                          background: i === 0 ? k.gk : k.shirt,
                          color: i === 0 ? "#fff" : dark ? "#fff" : "#111827",
                        }}
                      >
                        {p.num}
                        {fit < 0.8 && (
                          <span
                            title="Fora de posição"
                            className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-orange-500 text-[10px] font-black text-white"
                          >
                            !
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 max-w-[92px] truncate rounded bg-black/70 px-1.5 py-px font-display text-[13px] font-bold leading-tight">
                        {p.nick}
                      </span>
                      <span className="text-[9px] font-bold uppercase tracking-widest text-white/80 drop-shadow">
                        {SLOT_SHORT[i]}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-center text-xs text-white/50">
                Toque numa vaga e escolha o jogador na lista abaixo. Jogador fora de posição (<b className="text-orange-400">!</b>) perde um pouco de rendimento.
              </p>
            </div>

            {/* elenco */}
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h4 className="font-display text-xl font-extrabold uppercase tracking-wide">
                    Elenco <span className="text-white/40">({team.squad.length})</span>
                  </h4>
                  <p className="text-xs text-white/50">
                    Escolhendo para: <b className="text-yellow-300">{SLOT_LABELS[slot]}</b> — melhores encaixes primeiro
                  </p>
                </div>
                <div className="flex flex-wrap gap-1">
                  {TABS.map(([id, label]) => (
                    <button
                      key={id}
                      onClick={() => setTab(id)}
                      className={cn(
                        "rounded-lg px-2.5 py-1 font-display text-sm font-bold uppercase tracking-wide transition",
                        tab === id ? "bg-yellow-400 text-emerald-950" : "bg-white/5 text-white/60 hover:bg-white/10"
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="hidden grid-cols-[2.2rem_1fr_repeat(5,2.4rem)_2.4rem] items-center gap-2 px-2 pb-1 text-center text-[10px] font-bold uppercase tracking-widest text-white/35 sm:grid">
                <span>Nº</span>
                <span className="text-left">Jogador</span>
                <span>VEL</span>
                <span>FIN</span>
                <span>PAS</span>
                <span>DEF</span>
                <span>DRI</span>
                <span>GER</span>
              </div>
              <div className="max-h-[430px] space-y-1 overflow-y-auto pr-1">
                {list.map((p) => {
                  const idx = lineup.indexOf(p.id);
                  const fit = roleFit(p.pos, slot);
                  const vals = [p.pac, p.sho, p.pas, p.def, p.dri];
                  return (
                    <button
                      key={p.id}
                      onClick={() => assign(p)}
                      className={cn(
                        "grid w-full grid-cols-[2.2rem_1fr_2.4rem] items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition sm:grid-cols-[2.2rem_1fr_repeat(5,2.4rem)_2.4rem]",
                        idx === slot
                          ? "border-yellow-400 bg-yellow-400/15"
                          : idx >= 0
                          ? "border-emerald-400/40 bg-emerald-400/10 hover:bg-emerald-400/20"
                          : "border-white/10 bg-black/20 hover:bg-white/10"
                      )}
                    >
                      <span className="text-center font-display text-lg font-black tabular-nums text-white/80">{p.num}</span>
                      <span className="min-w-0 leading-tight">
                        <span className="block truncate font-display text-lg font-bold tracking-wide">{p.name}</span>
                        <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-white/50">
                          <span>{POS_LABEL[p.pos]}</span>
                          {idx >= 0 && (
                            <span className="rounded bg-emerald-500/25 px-1 font-bold uppercase tracking-wider text-emerald-300">
                              Titular • {SLOT_SHORT[idx]}
                            </span>
                          )}
                          {idx < 0 && fit >= 0.95 && (
                            <span className="rounded bg-yellow-400/15 px-1 font-bold uppercase tracking-wider text-yellow-300">
                              ★ ideal
                            </span>
                          )}
                          {fit < 0.8 && <span className="text-orange-400">fora de posição</span>}
                        </span>
                      </span>
                      {vals.map((v, i) => (
                        <span
                          key={i}
                          className={cn("hidden text-center font-display text-lg font-bold tabular-nums sm:block", tone(v))}
                        >
                          {Math.round(v)}
                        </span>
                      ))}
                      <span className="text-center">
                        <OvrBadge v={Math.round(roleScore(p, slot))} size="sm" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        {/* rodapé fixo */}
        <div className="sticky bottom-0 -mx-3 mt-auto flex items-center justify-end gap-2 border-t border-white/10 bg-slate-950/95 px-3 py-3 backdrop-blur sm:-mx-6 sm:px-6">
          <button
            onClick={onCancel}
            className="rounded-xl border border-white/20 bg-white/5 px-5 py-2.5 font-display text-xl font-bold uppercase tracking-wide transition hover:bg-white/10"
          >
            Cancelar
          </button>
          <button
            onClick={() => onConfirm({ teamId, kit, lineup })}
            className="rounded-xl bg-gradient-to-b from-yellow-300 to-amber-500 px-7 py-2.5 font-display text-xl font-extrabold uppercase tracking-wide text-emerald-950 shadow-lg shadow-amber-500/20 transition hover:brightness-110 active:scale-[0.98]"
          >
            Confirmar time
          </button>
        </div>
      </div>
    </div>
  );
}
