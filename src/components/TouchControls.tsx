import { useRef, useState } from "react";
import type { Input } from "../game/input";
import { cn } from "../utils/cn";

interface Props {
  input: Input;
  className?: string;
}

function Joystick({ input }: { input: Input }) {
  const base = useRef<HTMLDivElement>(null);
  const pid = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const update = (e: React.PointerEvent) => {
    const el = base.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const radius = rect.width / 2;
    const dx = e.clientX - (rect.left + radius);
    const dy = e.clientY - (rect.top + radius);
    const max = radius * 0.72;
    const mag = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, mag / max);
    const nx = (dx / mag) * k;
    const ny = (dy / mag) * k;
    const dead = k < 0.14;
    input.touch.x = dead ? 0 : nx;
    input.touch.y = dead ? 0 : ny;
    input.changed();
    setKnob({ x: nx * max, y: ny * max });
  };

  const release = (e: React.PointerEvent) => {
    if (pid.current !== e.pointerId) return;
    pid.current = null;
    input.touch.x = 0;
    input.touch.y = 0;
    input.changed();
    setKnob({ x: 0, y: 0 });
  };

  return (
    <div
      ref={base}
      className="no-select pointer-events-auto relative h-36 w-36 rounded-full border-2 border-white/25 bg-white/10 backdrop-blur-sm"
      onPointerDown={(e) => {
        pid.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        update(e);
      }}
      onPointerMove={(e) => {
        if (pid.current === e.pointerId) update(e);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="absolute inset-0 m-auto h-24 w-24 rounded-full border border-white/10" />
      <div
        className="absolute left-1/2 top-1/2 h-14 w-14 rounded-full border-2 border-white/60 bg-white/40 shadow-lg"
        style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
      />
    </div>
  );
}

function ActionButton({
  label,
  sub,
  field,
  input,
  className,
}: {
  label: string;
  sub?: string;
  field: "shoot" | "pass" | "sprint";
  input: Input;
  className?: string;
}) {
  const [down, setDown] = useState(false);
  const set = (v: boolean) => {
    input.touch[field] = v;
    input.changed();
    setDown(v);
  };
  return (
    <button
      type="button"
      className={cn(
        "no-select pointer-events-auto absolute flex flex-col items-center justify-center rounded-full border-2 font-display font-extrabold uppercase leading-none tracking-wide shadow-xl backdrop-blur-sm transition-transform",
        down ? "scale-90" : "scale-100",
        className
      )}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        set(true);
      }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onLostPointerCapture={() => set(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="text-lg">{label}</span>
      {sub && <span className="mt-0.5 text-[9px] font-semibold tracking-wider opacity-80">{sub}</span>}
    </button>
  );
}

export default function TouchControls({ input, className }: Props) {
  return (
    <div className={cn("pointer-events-none flex items-end justify-between px-4 pb-3 pt-2", className)}>
      <Joystick input={input} />
      <div className="relative h-40 w-52">
        <ActionButton
          field="shoot"
          input={input}
          label="Chute"
          sub="CARRINHO"
          className="bottom-1 right-0 h-24 w-24 border-yellow-300/80 bg-yellow-400/40 text-yellow-50"
        />
        <ActionButton
          field="pass"
          input={input}
          label="Passe"
          sub="TROCAR"
          className="bottom-0 left-1 h-[76px] w-[76px] border-sky-300/80 bg-sky-500/40 text-sky-50"
        />
        <ActionButton
          field="sprint"
          input={input}
          label="Correr"
          className="right-[88px] top-0 h-16 w-16 border-emerald-300/80 bg-emerald-500/40 text-emerald-50"
        />
      </div>
    </div>
  );
}
