import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import GameCanvas from "./GameCanvas";
import type { OnlineConnection } from "../online/connection";
import EndScreen from "./EndScreen";
import Jersey from "./Jersey";
import TouchControls from "./TouchControls";
import { Input } from "../game/input";
import { audio } from "../game/audio";
import type { Game } from "../game/game";
import type { Hud, MatchConfig, TeamDef } from "../game/types";
import { cn } from "../utils/cn";

interface Props {
  cfg: MatchConfig;
  online?: OnlineConnection;
  onExit: () => void;
  onRematch: () => void;
}

const DIFF_LABEL = { easy: "Fácil", normal: "Normal", hard: "Difícil", legend: "Lendário" } as const;

function TeamChip({
  team,
  tag,
  align,
  active,
}: {
  team: TeamDef;
  tag: string;
  align: "left" | "right";
  active: boolean;
}) {
  return (
    <div className={cn("flex min-w-0 items-center gap-1.5 sm:gap-2", align === "right" && "flex-row-reverse text-right")}>
      <Jersey {...team} className={cn("h-8 w-8 shrink-0 transition-transform sm:h-11 sm:w-11", active && "scale-110")} />
      <div className="min-w-0 leading-tight">
        <div className="truncate font-display text-base font-extrabold uppercase tracking-wide sm:text-2xl">
          <span className="sm:hidden">{team.short}</span>
          <span className="hidden sm:inline">{team.name}</span>
        </div>
        <div className="hidden truncate text-[10px] font-semibold uppercase tracking-[0.18em] text-white/50 sm:block sm:text-xs">
          {tag}
        </div>
      </div>
    </div>
  );
}

function IconButton({
  onClick,
  label,
  children,
}: {
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/90 transition hover:bg-white/15 active:scale-95 sm:h-10 sm:w-10"
    >
      {children}
    </button>
  );
}

export default function Match({ cfg, online, onExit, onRematch }: Props) {
  const [netError, setNetError] = useState("");
  const [networkPing, setNetworkPing] = useState<number | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [muted, setMuted] = useState(audio.muted);
  const gameRef = useRef<Game | null>(null);
  const input = useMemo(() => new Input(), []);
  const touch = useMemo(
    () => typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches,
    []
  );

  const togglePause = useCallback(() => {
    const g = gameRef.current;
    if (!g || g.phase === "fulltime" || online) return;
    g.setPaused(!g.paused);
  }, [online]);

  const toggleMute = useCallback(() => {
    audio.setMuted(!audio.muted);
    setMuted(audio.muted);
  }, []);

  useEffect(() => {
    input.attach();
    input.onKey = (code) => {
      if (code === "KeyP" || code === "Escape") togglePause();
      else if (code === "KeyM") toggleMute();
    };
    const vis = () => {
      const g = gameRef.current;
      if (!online && document.hidden && g && !g.paused && g.phase !== "fulltime") g.setPaused(true);
    };
    document.addEventListener("visibilitychange", vis);
    return () => {
      input.onKey = null;
      input.detach();
      document.removeEventListener("visibilitychange", vis);
    };
  }, [input, togglePause, toggleMute, online]);

  useEffect(() => {
    if (!online) return;
    let goalId = 0;
    online.onMessage = (m) => {
      if (m.type === "peer_left" || m.type === "disconnected") setNetError("Um jogador saiu ou a conexão foi perdida.");
      if (m.type === "pong") setNetworkPing(online.pingMs);
    };
    if (online.slot === 0 && online.size === 2) input.onlineRemote = () => online.getInput(1);
    const sendInput = () => {
      const game = gameRef.current;
      if (!game || online.slot === 0 || online.socket.bufferedAmount > 32768) return;
      const controls=input.get(0,"1p");
      if (game.isPortrait()) {const x=controls.x;controls.x=-controls.y;controls.y=x;}
      online.send({type:"input",input:controls});
    };
    // Envia mudanças no momento do toque ou tecla; o intervalo serve como segurança.
    if (online.slot !== 0) input.onChange = sendInput;
    const timer=window.setInterval(() => {
      const game=gameRef.current;
      if(!game) return;
      if(online.slot===0) {
        game.onlineSlotsInput=(slot)=>slot===0?input.get(0,"1p"):online.getInput(slot);
        game.onOnlineGoal=(slot)=>online.send({type:"goal",id:++goalId,slot});
        online.sendSnapshot(game.onlineSnapshot());
      } else sendInput();
    },33);
    const ping=()=>online.send({type:"ping",at:performance.now()});
    ping();const pingTimer=window.setInterval(ping,2000);
    return ()=>{window.clearInterval(timer);window.clearInterval(pingTimer);input.onlineRemote=null;input.onChange=null;online.onMessage=null;};
  }, [online,input]);

  const [t0, t1] = cfg.teams;
  const two = cfg.mode === "2p";
  const tag0 = online ? (online.side === 0 ? "Seu time" : "Adversários") : two ? "Jogador 1" : "Você";
  const tag1 = online ? (online.side === 1 ? "Seu time" : "Adversários") : two ? "Jogador 2" : `CPU • ${DIFF_LABEL[cfg.difficulty]}`;

  const phase = hud?.phase ?? "ready";
  const showKickoff = hud && (phase === "ready" || (phase === "play" && hud.kickoffPending));
  const kickTeam = hud?.kickoffTeam ?? 0;
  const humanKicks = two || kickTeam === 0;

  const halfLabel =
    phase === "halftime" ? "Intervalo" : phase === "fulltime" ? "Fim" : hud?.half === 2 ? "2º tempo" : "1º tempo";

  return (
    <div className="no-select fixed inset-0 flex flex-col bg-[#06120c]">
      {online?.size === 8 && <div className="z-30 bg-emerald-900 px-2 py-1 text-center text-xs text-white">Você: {online.names[online.slot]} • {cfg.teams[online.side].lineup[1 + Math.floor(online.slot / 2)].nick} • Time {online.side === 0 ? '1' : '2'}</div>}
      {online && <div className="z-30 bg-black/70 px-2 py-1 text-center text-[10px] text-white/60" title="Tempo de ida e volta entre seu dispositivo e o servidor. Não inclui todo o caminho até o anfitrião.">Conexão ao servidor: {networkPing === null ? "medindo..." : `${networkPing} ms`}</div>}
      {/* Placar */}
      <header className="relative z-20 flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-black/60 px-2 py-1.5 backdrop-blur sm:px-4 sm:py-2">
        <IconButton onClick={online ? onExit : togglePause} label={online ? "Sair da partida" : "Pausar (P)"}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
            <rect x="6" y="5" width="4" height="14" rx="1" />
            <rect x="14" y="5" width="4" height="14" rx="1" />
          </svg>
        </IconButton>

        <div className="flex min-w-0 flex-1 items-center justify-center gap-2 sm:gap-6">
          <div className="min-w-0 flex-1 basis-0">
            <div className="flex justify-end">
              <TeamChip team={t0} tag={tag0} align="right" active={phase === "goal" && hud?.sub?.includes(t0.name) === true} />
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 rounded-2xl border border-white/10 bg-black/60 px-2 py-0.5 sm:gap-4 sm:px-5">
            <span className="font-display text-3xl font-black tabular-nums sm:text-5xl">{hud?.score[0] ?? 0}</span>
            <div className="flex w-[62px] flex-col items-center leading-none sm:w-24">
              <span className="font-display text-xl font-extrabold tabular-nums tracking-wider text-yellow-300 sm:text-2xl">
                {hud?.time ?? "00:00"}
              </span>
              <span className="mt-0.5 whitespace-nowrap text-[9px] font-semibold uppercase tracking-[0.1em] text-white/55 sm:text-[10px] sm:tracking-[0.2em]">
                {halfLabel}
              </span>
            </div>
            <span className="font-display text-3xl font-black tabular-nums sm:text-5xl">{hud?.score[1] ?? 0}</span>
          </div>

          <div className="min-w-0 flex-1 basis-0">
            <div className="flex justify-start">
              <TeamChip team={t1} tag={tag1} align="left" active={phase === "goal" && hud?.sub?.includes(t1.name) === true} />
            </div>
          </div>
        </div>

        <IconButton onClick={toggleMute} label={muted ? "Ativar som (M)" : "Silenciar (M)"}>
          {muted ? (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5 6 9H2v6h4l5 4V5z" fill="currentColor" />
              <path d="m22 9-6 6M16 9l6 6" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5 6 9H2v6h4l5 4V5z" fill="currentColor" />
              <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
            </svg>
          )}
        </IconButton>
      </header>

      {/* Campo */}
      <main className="relative min-h-0 flex-1">
        <GameCanvas cfg={cfg} input={input} audio={audio} onHud={setHud} gameRef={gameRef} online={online} />

        {/* Saída de bola */}
        {showKickoff && (
          <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-3">
            <div className="anim-fade-up rounded-full border border-white/15 bg-black/65 px-4 py-1.5 text-center backdrop-blur">
              <div className="font-display text-base font-extrabold uppercase tracking-wider sm:text-lg">
                Saída de bola • <span className="text-yellow-300">{cfg.teams[kickTeam].name}</span>
              </div>
              {phase === "play" && humanKicks && (
                <div className="text-[11px] text-white/70 sm:text-xs">
                  {touch
                    ? "Mova o joystick ou toque em PASSE / CHUTE para começar"
                    : two
                    ? `${kickTeam === 0 ? "Jogador 1" : "Jogador 2"}: mova-se, passe ou chute para começar`
                    : "Mova-se, passe (G) ou chute (F) para começar"}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Gol */}
        {phase === "goal" && hud?.banner && (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center">
            <div
              className={cn(
                "anim-goal bg-gradient-to-b from-yellow-100 via-yellow-300 to-amber-500 bg-clip-text px-4 font-display font-black italic leading-none tracking-tight text-transparent",
                hud.banner.length > 7
                  ? "text-[18vw] sm:text-[min(12vw,11rem)]"
                  : "text-[24vw] sm:text-[min(18vw,16rem)]"
              )}
            >
              {hud.banner}
            </div>
            {hud.sub && (
              <div className="anim-fade-up mt-2 rounded-full border border-white/20 bg-black/60 px-5 py-1.5 font-display text-lg font-bold uppercase tracking-widest backdrop-blur sm:text-2xl">
                {hud.sub}
              </div>
            )}
          </div>
        )}

        {/* Intervalo */}
        {phase === "halftime" && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/55 backdrop-blur-[2px]">
            <div className="anim-fade-up rounded-3xl border border-white/10 bg-slate-950/85 px-8 py-6 text-center shadow-2xl">
              <div className="text-xs font-semibold uppercase tracking-[0.35em] text-white/50">Fim do 1º tempo</div>
              <div className="font-display text-5xl font-black italic text-yellow-300 sm:text-6xl">INTERVALO</div>
              <div className="mt-1 font-display text-4xl font-black tabular-nums">
                {hud?.score[0]} <span className="text-white/30">x</span> {hud?.score[1]}
              </div>
              <div className="mt-2 text-sm text-white/60">O 2º tempo já vai começar…</div>
            </div>
          </div>
        )}

        {/* Fim de jogo */}
        {phase === "fulltime" && hud && <EndScreen hud={hud} cfg={cfg} onRematch={online ? onExit : onRematch} onExit={onExit} />}
        {netError && <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 p-5"><div className="rounded-2xl bg-slate-900 p-6 text-center"><p>{netError}</p><button onClick={onExit} className="mt-4 rounded-xl bg-yellow-400 px-6 py-3 font-bold text-black">Voltar ao menu</button></div></div>}

        {/* Pausa */}
        {hud?.paused && phase !== "fulltime" && (
          <div className="anim-fade-in absolute inset-0 z-40 flex items-center justify-center overflow-y-auto bg-black/75 p-3 backdrop-blur-sm">
            <div className="anim-fade-up w-full max-w-sm rounded-3xl border border-white/10 bg-slate-950/95 p-6 shadow-2xl">
              <h2 className="text-center font-display text-5xl font-black italic text-yellow-300">PAUSADO</h2>
              <div className="mt-5 flex flex-col gap-2">
                <button
                  onClick={togglePause}
                  className="rounded-xl bg-gradient-to-b from-yellow-300 to-amber-500 px-5 py-3 font-display text-xl font-extrabold uppercase tracking-wide text-emerald-950 transition hover:brightness-110 active:scale-[0.98]"
                >
                  Continuar
                </button>
                <button
                  onClick={onRematch}
                  className="rounded-xl border border-white/20 bg-white/5 px-5 py-3 font-display text-xl font-bold uppercase tracking-wide transition hover:bg-white/10 active:scale-[0.98]"
                >
                  Reiniciar partida
                </button>
                <button
                  onClick={onExit}
                  className="rounded-xl border border-white/20 bg-white/5 px-5 py-3 font-display text-xl font-bold uppercase tracking-wide transition hover:bg-white/10 active:scale-[0.98]"
                >
                  Sair para o menu
                </button>
              </div>
              <div className="mt-4 space-y-1 rounded-xl bg-white/5 p-3 text-xs leading-relaxed text-white/60">
                <p>
                  <b className="text-white/80">Sem a bola:</b> Chute dá carrinho e Passe troca de jogador.
                </p>
                <p>
                  <b className="text-white/80">Com o goleiro:</b> Chute lança a bola longe e Passe sai jogando.
                </p>
              </div>
              {!touch && (
                <p className="mt-3 text-center text-xs text-white/50">
                  P ou Esc para continuar • M para som
                </p>
              )}
            </div>
          </div>
        )}


        {/* Controles de toque (paisagem: sobre o campo) */}
        {touch && !hud?.paused && phase !== "fulltime" && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 hidden landscape:block">
            <TouchControls input={input} />
          </div>
        )}
      </main>

      {/* Controles de toque (retrato: abaixo do campo) */}
      {touch && (
        <div className="shrink-0 border-t border-white/10 bg-black/60 landscape:hidden">
          <TouchControls input={input} className="h-44" />
        </div>
      )}

      {/* Dica de teclas */}
      {!touch && (
        <footer className="hidden shrink-0 items-center justify-center gap-x-5 gap-y-1 border-t border-white/10 bg-black/60 px-3 py-1.5 text-[11px] text-white/60 md:flex">
          {two && !online ? (
            <>
              <span>
                <b className="text-white/90">J1</b> <span className="kbd">W</span>
                <span className="kbd">A</span>
                <span className="kbd">S</span>
                <span className="kbd">D</span> chute <span className="kbd">F</span> passe <span className="kbd">G</span>{" "}
                correr <span className="kbd">Shift</span>
              </span>
              <span className="text-white/20">|</span>
              <span>
                <b className="text-yellow-300">J2</b> <span className="kbd">←</span>
                <span className="kbd">↑</span>
                <span className="kbd">↓</span>
                <span className="kbd">→</span> chute <span className="kbd">.</span> passe <span className="kbd">,</span>{" "}
                correr <span className="kbd">Shift dir.</span>
              </span>
            </>
          ) : (
            <>
              <span>
                Mover <span className="kbd">WASD</span> / <span className="kbd">Setas</span>
              </span>
              <span>
                Chute <span className="kbd">Espaço</span> (segure p/ força)
              </span>
              <span>
                Passe <span className="kbd">G</span>
              </span>
              <span>
                Correr <span className="kbd">Shift</span>
              </span>
                  <span className="hidden 2xl:inline">
                    Sem a bola: chute = carrinho, passe = trocar • Goleiro: chute = lançamento, passe = saída
                  </span>
            </>
          )}
          <span className="text-white/20">|</span>
          <span>
            {online ? "Online • botão superior para sair" : <>Pausa <span className="kbd">P</span></>}
          </span>
        </footer>
      )}
    </div>
  );
}
