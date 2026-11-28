import type { Mode } from "./types";

export interface TeamInput {
  x: number;
  y: number;
  sprint: boolean;
  shoot: boolean;
  pass: boolean;
}

export const emptyInput = (): TeamInput => ({ x: 0, y: 0, sprint: false, shoot: false, pass: false });

interface KeySet {
  up: string[];
  down: string[];
  left: string[];
  right: string[];
  shoot: string[];
  pass: string[];
  sprint: string[];
}

const P1: KeySet = {
  up: ["KeyW"],
  down: ["KeyS"],
  left: ["KeyA"],
  right: ["KeyD"],
  shoot: ["KeyF", "Space"],
  pass: ["KeyG"],
  sprint: ["ShiftLeft"],
};

const P2: KeySet = {
  up: ["ArrowUp"],
  down: ["ArrowDown"],
  left: ["ArrowLeft"],
  right: ["ArrowRight"],
  shoot: ["Period", "Enter"],
  pass: ["Comma"],
  sprint: ["ShiftRight"],
};

const SOLO: KeySet = {
  up: ["KeyW", "ArrowUp"],
  down: ["KeyS", "ArrowDown"],
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  shoot: ["KeyF", "Space", "KeyJ", "KeyZ", "Enter"],
  pass: ["KeyG", "KeyE", "KeyK", "KeyX"],
  sprint: ["ShiftLeft", "ShiftRight", "KeyC"],
};

const PREVENT = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Space",
  "Slash",
  "Period",
  "Comma",
  "Enter",
  "Tab",
]);

export class Input {
  onlineRemote: (() => TeamInput) | null = null;
  keys = new Set<string>();
  touch: TeamInput = emptyInput();
  /** chamado em cada tecla pressionada (sem repetição) — usado para pausa / mute */
  onKey: ((code: string) => void) | null = null;
  onChange: (() => void) | null = null;
  changed() { this.onChange?.(); }
  private attached = false;

  private down = (e: KeyboardEvent) => {
    if (PREVENT.has(e.code)) e.preventDefault();
    if (!e.repeat) {
      this.keys.add(e.code);
      this.onKey?.(e.code);
      this.changed();
    }
  };
  private up = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    this.changed();
  };
  private blur = () => {
    this.keys.clear();
    this.touch = emptyInput();
    this.changed();
  };

  attach() {
    if (this.attached) return;
    this.attached = true;
    window.addEventListener("keydown", this.down);
    window.addEventListener("keyup", this.up);
    window.addEventListener("blur", this.blur);
  }

  detach() {
    if (!this.attached) return;
    this.attached = false;
    window.removeEventListener("keydown", this.down);
    window.removeEventListener("keyup", this.up);
    window.removeEventListener("blur", this.blur);
    this.keys.clear();
    this.touch = emptyInput();
  }

  get(team: number, mode: Mode): TeamInput {
    if (this.onlineRemote && mode === "2p") {
      if (team === 1) return this.onlineRemote();
      mode = "1p";
    }
    const k = this.keys;
    const any = (a: string[]) => a.some((c) => k.has(c));
    const set = mode === "2p" ? (team === 0 ? P1 : P2) : SOLO;

    let x = (any(set.right) ? 1 : 0) - (any(set.left) ? 1 : 0);
    let y = (any(set.down) ? 1 : 0) - (any(set.up) ? 1 : 0);
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    let sprint = any(set.sprint);
    let shoot = any(set.shoot);
    let pass = any(set.pass);

    if (team === 0) {
      const t = this.touch;
      if (Math.hypot(t.x, t.y) > 0.05) {
        x = t.x;
        y = t.y;
      }
      sprint = sprint || t.sprint;
      shoot = shoot || t.shoot;
      pass = pass || t.pass;
    }
    return { x, y, sprint, shoot, pass };
  }
}
