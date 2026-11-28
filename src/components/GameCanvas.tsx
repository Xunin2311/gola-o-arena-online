import { useEffect, useRef } from "react";
import { Game } from "../game/game";
import type { OnlineConnection } from "../online/connection";
import type { Input } from "../game/input";
import type { AudioFx } from "../game/audio";
import type { Hud, MatchConfig } from "../game/types";
import { H, W } from "../game/constants";

interface Props {
  cfg: MatchConfig;
  online?: OnlineConnection;
  input: Input;
  audio: AudioFx | null;
  /** fundo decorativo (menu): resolução reduzida */
  cover?: boolean;
  onHud?: (h: Hud) => void;
  gameRef?: { current: Game | null };
}

export default function GameCanvas({ cfg, input, audio, cover, onHud, gameRef, online }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const hudCb = useRef(onHud);
  hudCb.current = onHud;

  useEffect(() => {
    const el = wrap.current!;
    // um <canvas> novo a cada partida: o contexto WebGL anterior é descartado junto
    const canvas = document.createElement("canvas");
    canvas.className = "absolute";
    el.appendChild(canvas);

    const game = new Game(canvas, cfg, input, audio, (h) => hudCb.current?.(h));
    if (online) {
      game.onlineFourPlayers = online.size === 8;
      game.onlineLocalSlot = online.slot;
      if (online.slot !== 0) {
        game.onlineGuest = true;
        game.onlineSample = now => online.snapshots.sample(now);
      }
    }
    if (gameRef) gameRef.current = game;
    // gancho de depuração/testes: só existe com ?debug na URL
    if (/[?&]debug/.test(window.location.search)) (window as unknown as { __game?: Game }).__game = game;

    const fit = () => {
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (!cw || !ch) return;
      const dpr = window.devicePixelRatio || 1;
      if (game.is3D) {
        // 3D: o canvas ocupa toda a área; a câmera se ajusta à proporção
        canvas.style.left = "0px";
        canvas.style.top = "0px";
        canvas.style.width = `${cw}px`;
        canvas.style.height = `${ch}px`;
        game.resize(cw, ch, cover ? 1 : dpr);
      } else {
        // 2D de reserva: mantém a proporção fixa do campo
        const sc = Math.min(cw / W, ch / H);
        const w = Math.floor(W * sc);
        const h = Math.floor(H * sc);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        canvas.style.left = `${Math.round((cw - w) / 2)}px`;
        canvas.style.top = `${Math.round((ch - h) / 2)}px`;
        game.resize(w, h, Math.min(dpr, 2));
      }
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    game.start();

    return () => {
      ro.disconnect();
      game.destroy();
      if (gameRef && gameRef.current === game) gameRef.current = null;
      canvas.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cfg, cover, online]);

  return <div ref={wrap} className="absolute inset-0 overflow-hidden" />;
}
