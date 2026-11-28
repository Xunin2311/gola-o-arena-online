import { useMemo, useState } from "react";
import GameCanvas from "./GameCanvas";
import Jersey from "./Jersey";
import TeamScreen from "./TeamScreen";
import BrasileiraoScreen from "./BrasileiraoScreen";
import { UPDATED_AT } from "../data/brasileirao";
import { QUALITY_LABEL, getQuality, setQuality, type Quality } from "../game/quality";
import { Input } from "../game/input";
import {
  TEAMS,
  defaultSetup,
  resolveMatchTeams,
  teamData,
  teamRatings,
  validLineup,
  type Setup,
} from "../game/teams";
import type { Difficulty, MatchConfig, Mode, TeamDef } from "../game/types";
import { cn } from "../utils/cn";

interface Props {
  onStart: (cfg: MatchConfig) => void;
  onOnline: (cfg: MatchConfig) => void;
  onRanking: () => void;
}

const DURATIONS = [
  { secs: 90, label: "1:30", sub: "Rápida" },
  { secs: 180, label: "3:00", sub: "Média" },
  { secs: 300, label: "5:00", sub: "Longa" },
];

const DIFFS: { id: Difficulty; label: string; desc: string }[] = [
  { id: "easy", label: "Fácil", desc: "Para relaxar e treinar os dribles." },
  { id: "normal", label: "Normal", desc: "IA no nível dos seus companheiros." },
  { id: "hard", label: "Difícil", desc: "Marcação individual, contra-ataques e tabelinhas." },
  { id: "legend", label: "Lendário", desc: "IA no máximo: rápida, precisa e sem piedade." },
];

const STORAGE_KEY = "golaco-arena.setups.v1";

function loadSetups(): [Setup, Setup] {
  const fallback: [Setup, Setup] = [defaultSetup("flamengo"), defaultSetup("palmeiras")];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Setup[];
    if (!Array.isArray(parsed) || parsed.length !== 2) return fallback;
    const out = parsed.map((s) => {
      if (!s || !TEAMS.some((t) => t.id === s.teamId)) return null;
      const t = teamData(s.teamId);
      return {
        teamId: s.teamId,
        kit: s.kit === 1 ? 1 : 0,
        lineup: validLineup(t, s.lineup) ? s.lineup : defaultSetup(s.teamId).lineup,
      } as Setup;
    });
    if (!out[0] || !out[1] || out[0].teamId === out[1].teamId) return fallback;
    return [out[0], out[1]];
  } catch {
    return fallback;
  }
}

function saveSetups(s: [Setup, Setup]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* ignora */
  }
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 font-display text-xs font-bold uppercase tracking-[0.3em] text-white/50">{title}</div>
      {children}
    </div>
  );
}

function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  disabled,
}: {
  options: { id: T; label: string; sub?: string }[];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className={cn("flex gap-1 rounded-xl border border-white/10 bg-black/40 p-1", disabled && "opacity-40")}>
      {options.map((o) => (
        <button
          key={String(o.id)}
          disabled={disabled}
          onClick={() => onChange(o.id)}
          className={cn(
            "flex-1 rounded-lg px-1.5 py-1.5 font-display text-lg font-bold uppercase leading-tight tracking-wide transition",
            value === o.id
              ? "bg-gradient-to-b from-yellow-300 to-amber-500 text-emerald-950 shadow"
              : "text-white/70 hover:bg-white/10"
          )}
        >
          {o.label}
          {o.sub && (
            <span
              className={cn(
                "block text-[10px] font-semibold tracking-[0.2em]",
                value === o.id ? "text-emerald-900/80" : "text-white/40"
              )}
            >
              {o.sub}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

function TeamCard({
  label,
  team,
  setup,
  onEdit,
}: {
  label: string;
  team: TeamDef;
  setup: Setup;
  onEdit: () => void;
}) {
  const data = teamData(setup.teamId);
  const ovr = teamRatings(data, setup.lineup).ovr;
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-3 sm:p-4">
      <div className="flex items-center gap-3">
        <Jersey {...team} className="h-16 w-16 shrink-0 drop-shadow-lg sm:h-[72px] sm:w-[72px]" />
        <div className="min-w-0 flex-1 leading-tight">
          <div className="font-display text-xs font-bold uppercase tracking-[0.3em] text-white/45">{label}</div>
          <div className="truncate font-display text-3xl font-black uppercase italic text-yellow-300">{team.name}</div>
          <div className="truncate text-xs text-white/55">{data.tagline}</div>
        </div>
        <div className="text-center leading-none">
          <div
            className={cn(
              "flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-b font-display text-3xl font-black tabular-nums shadow",
              ovr >= 85
                ? "from-yellow-300 to-amber-500 text-emerald-950"
                : ovr >= 78
                ? "from-emerald-400 to-emerald-600 text-white"
                : "from-slate-500 to-slate-700 text-white"
            )}
          >
            {ovr}
          </div>
          <div className="mt-1 text-[9px] font-bold uppercase tracking-widest text-white/40">Geral</div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {team.lineup.map((p, i) => (
          <span
            key={p.id}
            className="inline-flex items-center gap-1 rounded-md bg-black/35 px-1.5 py-0.5 text-[11px] font-semibold text-white/85"
          >
            <span className="font-display text-sm font-black tabular-nums text-white/50">{p.num}</span>
            {p.nick}
            {i === 0 && <span className="text-[9px] font-bold text-sky-300">GOL</span>}
          </span>
        ))}
      </div>
      <button
        onClick={onEdit}
        className="mt-3 w-full rounded-xl border border-white/15 bg-white/5 py-2 font-display text-lg font-bold uppercase tracking-wide transition hover:bg-white/15 active:scale-[0.99]"
      >
        Escolher time e escalação
      </button>
    </div>
  );
}

function Keys({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex flex-wrap items-center gap-1">{children}</span>;
}

function ControlRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <span className="text-xs text-white/60">{label}</span>
      <Keys>{children}</Keys>
    </div>
  );
}

export default function Menu({ onStart, onOnline, onRanking }: Props) {
  const [mode, setMode] = useState<Mode>("1p");
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [duration, setDuration] = useState(180);
  const [setups, setSetups] = useState<[Setup, Setup]>(loadSetups);
  const [editing, setEditing] = useState<0 | 1 | null>(null);
  const [showTable, setShowTable] = useState(false);
  const [quality, setQualityState] = useState<Quality>(getQuality);

  const input = useMemo(() => new Input(), []);
  const teams = useMemo(() => resolveMatchTeams(setups[0], setups[1]), [setups]);
  const demoCfg = useMemo<MatchConfig>(
    () => ({ mode: "demo", difficulty: "normal", duration: 1e9, teams }),
    [teams]
  );

  const update = (idx: 0 | 1, s: Setup) => {
    const next: [Setup, Setup] = idx === 0 ? [s, setups[1]] : [setups[0], s];
    setSetups(next);
    saveSetups(next);
    setEditing(null);
  };

  const swap = () => {
    const next: [Setup, Setup] = [setups[1], setups[0]];
    setSetups(next);
    saveSetups(next);
  };

  const start = () => onStart({ mode, difficulty, duration, teams });
  const two = mode === "2p";
  const diffDesc = DIFFS.find((d) => d.id === difficulty)!.desc;

  return (
    <div className="fixed inset-0 overflow-y-auto bg-[#06120c]">
      {/* partida de demonstração ao fundo */}
      <div className="pointer-events-none fixed inset-0">
        <GameCanvas cfg={demoCfg} input={input} audio={null} cover />
        <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/55 to-black/85" />
      </div>

      <div className="relative z-10 flex min-h-full items-center justify-center p-3 sm:p-6">
        <div className="anim-fade-up w-full max-w-5xl overflow-hidden rounded-3xl border border-white/10 bg-slate-950/80 shadow-2xl backdrop-blur-md">
          <div className="grid gap-0 lg:grid-cols-[1fr_1.1fr]">
            {/* Coluna esquerda */}
            <div className="flex flex-col gap-5 p-5 sm:p-8">
              <div className="flex items-center gap-4">
                <svg viewBox="0 0 64 64" className="anim-ball h-16 w-16 shrink-0 drop-shadow-lg sm:h-20 sm:w-20" aria-hidden="true">
                  <circle cx="32" cy="32" r="29" fill="#f8fafc" stroke="#0f172a" strokeWidth="3" />
                  <polygon points="32,19 43,27 39,40 25,40 21,27" fill="#0f172a" />
                  <g stroke="#0f172a" strokeWidth="2.5" strokeLinecap="round">
                    <path d="M32 19V5M43 27l13-5M39 40l8 12M25 40l-8 12M21 27 8 22" />
                  </g>
                </svg>
                <div>
                  <h1 className="bg-gradient-to-b from-yellow-200 via-yellow-400 to-amber-500 bg-clip-text font-display text-5xl font-black italic uppercase leading-[0.9] tracking-tight text-transparent sm:text-7xl">
                    Golaço
                    <br />
                    Arena
                  </h1>
                </div>
              </div>
              <p className="-mt-2 text-sm text-white/60">
                Futebol arcade 3D em HD • 5 contra 5 • bola nas paredes, carrinhos e muitos gols.
              </p>

              <button onClick={() => onOnline({mode:"2p", difficulty, duration, teams})} className="w-full rounded-xl bg-emerald-500 px-4 py-3 font-display text-xl font-black uppercase text-white shadow-lg transition hover:bg-emerald-400">🌐 Jogar online</button>

              <button onClick={onRanking} className="w-full rounded-xl border border-yellow-400/40 bg-yellow-400/10 px-4 py-3 font-display text-lg font-bold uppercase text-yellow-300">🏅 Ranking de artilheiros online</button>

              <Section title="Modo de jogo">
                <Segmented<Mode>
                  value={mode}
                  onChange={setMode}
                  options={[
                    { id: "1p", label: "1 Jogador", sub: "Contra a CPU" },
                    { id: "2p", label: "2 Jogadores", sub: "No mesmo teclado" },
                  ]}
                />
              </Section>

              <Section title="Dificuldade da CPU">
                <Segmented<Difficulty>
                  value={difficulty}
                  onChange={setDifficulty}
                  disabled={two}
                  options={DIFFS.map((d) => ({ id: d.id, label: d.label }))}
                />
                <p className="mt-1.5 min-h-[1rem] text-xs text-white/45">{two ? "Indisponível no modo 2 jogadores." : diffDesc}</p>
              </Section>

              <Section title="Duração da partida">
                <Segmented<number>
                  value={duration}
                  onChange={setDuration}
                  options={DURATIONS.map((d) => ({ id: d.secs, label: d.label, sub: d.sub }))}
                />
              </Section>

              <Section title="Gráficos 3D">
                <Segmented<Quality>
                  value={quality}
                  onChange={(q) => {
                    setQuality(q);
                    setQualityState(q);
                  }}
                  options={(["high", "medium", "low"] as Quality[]).map((q) => ({ id: q, label: QUALITY_LABEL[q] }))}
                />
              </Section>

              <button
                onClick={start}
                className="group mt-1 flex items-center justify-center gap-3 rounded-2xl bg-gradient-to-b from-yellow-300 to-amber-500 px-6 py-3.5 font-display text-3xl font-black uppercase italic tracking-wide text-emerald-950 shadow-xl shadow-amber-500/25 transition hover:brightness-110 active:scale-[0.98]"
              >
                <svg viewBox="0 0 24 24" className="h-7 w-7 transition group-hover:translate-x-1" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
                Jogar
              </button>

              <button
                onClick={() => setShowTable(true)}
                className="group flex items-center gap-3 rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-left transition hover:bg-white/10 active:scale-[0.99]"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 text-2xl shadow">
                  🏆
                </span>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block font-display text-xl font-extrabold uppercase tracking-wide">
                    Tabela do Brasileirão
                  </span>
                  <span className="block text-xs text-white/55">
                    Série A e Série B • rumo a 2027 • atualizado em {UPDATED_AT}
                  </span>
                </span>
                <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-white/50 transition group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m9 6 6 6-6 6" />
                </svg>
              </button>
            </div>

            {/* Coluna direita */}
            <div className="flex flex-col gap-3 border-t border-white/10 bg-black/25 p-5 sm:p-8 lg:border-l lg:border-t-0">
              <TeamCard
                label={two ? "Jogador 1" : "Seu time"}
                team={teams[0]}
                setup={setups[0]}
                onEdit={() => setEditing(0)}
              />
              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-white/10" />
                <button
                  onClick={swap}
                  title="Inverter os times"
                  className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-display text-sm font-bold uppercase tracking-widest text-white/70 transition hover:bg-white/15"
                >
                  <span className="text-yellow-300">VS</span>
                  <span aria-hidden>⇅</span>
                </button>
                <div className="h-px flex-1 bg-white/10" />
              </div>
              <TeamCard
                label={two ? "Jogador 2" : "Adversário"}
                team={teams[1]}
                setup={setups[1]}
                onEdit={() => setEditing(1)}
              />

              <div className="rounded-2xl border border-white/10 bg-white/5 p-3 sm:p-4">
                <div className="mb-1 font-display text-xs font-bold uppercase tracking-[0.3em] text-white/50">Controles</div>
                {two ? (
                  <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                    <div>
                      <div className="mb-1 font-display text-sm font-bold uppercase tracking-wider text-white">Jogador 1</div>
                      <ControlRow label="Mover">
                        <span className="kbd">W</span>
                        <span className="kbd">A</span>
                        <span className="kbd">S</span>
                        <span className="kbd">D</span>
                      </ControlRow>
                      <ControlRow label="Chute">
                        <span className="kbd">F</span>
                        <span className="kbd">Espaço</span>
                      </ControlRow>
                      <ControlRow label="Passe / Trocar">
                        <span className="kbd">G</span>
                      </ControlRow>
                      <ControlRow label="Correr">
                        <span className="kbd">Shift esq.</span>
                      </ControlRow>
                    </div>
                    <div>
                      <div className="mb-1 font-display text-sm font-bold uppercase tracking-wider text-yellow-300">Jogador 2</div>
                      <ControlRow label="Mover">
                        <span className="kbd">←</span>
                        <span className="kbd">↑</span>
                        <span className="kbd">↓</span>
                        <span className="kbd">→</span>
                      </ControlRow>
                      <ControlRow label="Chute">
                        <span className="kbd">.</span>
                        <span className="kbd">Enter</span>
                      </ControlRow>
                      <ControlRow label="Passe / Trocar">
                        <span className="kbd">,</span>
                      </ControlRow>
                      <ControlRow label="Correr">
                        <span className="kbd">Shift dir.</span>
                      </ControlRow>
                    </div>
                  </div>
                ) : (
                  <>
                    <ControlRow label="Mover">
                      <span className="kbd">W</span>
                      <span className="kbd">A</span>
                      <span className="kbd">S</span>
                      <span className="kbd">D</span>
                      <span className="text-white/30">ou</span>
                      <span className="kbd">←</span>
                      <span className="kbd">↑</span>
                      <span className="kbd">↓</span>
                      <span className="kbd">→</span>
                    </ControlRow>
                    <ControlRow label="Chute (segure p/ força)">
                      <span className="kbd">Espaço</span>
                      <span className="kbd">F</span>
                    </ControlRow>
                    <ControlRow label="Passe">
                      <span className="kbd">G</span>
                      <span className="kbd">E</span>
                    </ControlRow>
                    <ControlRow label="Correr">
                      <span className="kbd">Shift</span>
                    </ControlRow>
                  </>
                )}
                <div className="mt-2 border-t border-white/10 pt-2 text-xs leading-relaxed text-white/55">
                  Sem a bola: <b className="text-white/80">Chute</b> dá um carrinho e <b className="text-white/80">Passe</b> troca de jogador. Com o{" "}
                  <b className="text-white/80">goleiro</b>: <b className="text-white/80">Chute</b> manda bola comprida e{" "}
                  <b className="text-white/80">Passe</b> sai jogando. Pausa: <span className="kbd">P</span> • Som:{" "}
                  <span className="kbd">M</span> • No celular use os botões na tela.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showTable && <BrasileiraoScreen onClose={() => setShowTable(false)} />}

      {editing !== null && (
        <TeamScreen
          key={editing}
          title={editing === 0 ? (two ? "Time do Jogador 1" : "Escolha o seu time") : two ? "Time do Jogador 2" : "Escolha o adversário"}
          setup={setups[editing]}
          blockedId={setups[editing === 0 ? 1 : 0].teamId}
          onConfirm={(s) => update(editing, s)}
          onCancel={() => setEditing(null)}
        />
      )}
    </div>
  );
}
