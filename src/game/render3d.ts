import * as THREE from "three";
import {
  B,
  BOX_HALF,
  BOX_W,
  CIRCLE_R,
  CX,
  CY,
  GOAL_DEPTH,
  GOAL_HALF,
  L,
  PH,
  PW,
  R,
  SIX_HALF,
  SIX_W,
  T,
  W,
} from "./constants";
import type { Game } from "./game";
import type { Player, TeamDef } from "./types";
import { getQuality, profileOf, type QualityProfile } from "./quality";

/** escala: 1 unidade do motor 2D = 0,1 unidade da cena 3D */
const S = 0.1;
const sx = (x: number) => (x - CX) * S;
const sz = (y: number) => (y - CY) * S;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

const SKINS = ["#f1c27d", "#e0ac69", "#c68642", "#8d5524", "#ffdbac"];
const HAIRS = ["#2b1b10", "#111827", "#5b3a1e", "#c9a227", "#3b2a20"];

function mulberry(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lumaOf(hex: string) {
  const n = parseInt(hex.replace("#", ""), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
}

export interface Renderer3DOptions {
  /** versão leve (fundo do menu) */
  lite?: boolean;
}

interface Leg {
  hip: THREE.Group;
  knee: THREE.Group;
}

interface Rig {
  root: THREE.Group;
  body: THREE.Group;
  legs: [Leg, Leg];
  arms: [THREE.Group, THREE.Group];
  head: THREE.Group;
  isGk: boolean;
  tag: THREE.Sprite;
  barBg: THREE.Sprite;
  barFill: THREE.Sprite;
}

export class Renderer3D {
  private r: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(26, 1, 1, 1400);
  private prof: QualityProfile;
  private maxAniso: number;

  private cssW = 2;
  private cssH = 2;
  private basePr = 1;
  private pr = 1;
  private adaptive = true;
  private slow = 0;
  private fast = 0;

  private dist = 120;
  /** true quando a tela é vertical: o campo é exibido "em pé" (câmera girada 90°) */
  portrait = false;
  private dir = new THREE.Vector3(0, Math.sin(0.9), Math.cos(0.9));
  private tgt = new THREE.Vector3();
  private zoom = 1;
  private excite = 0;
  private lastT = performance.now();

  private rigs: Rig[] = [];
  private built = false;

  private ball!: THREE.Mesh;
  private ballPrev = new THREE.Vector3();
  private trail!: THREE.Mesh;
  private ringHuman: THREE.Mesh[] = [];
  private arrowHuman: THREE.Mesh[] = [];
  private chargeRing: THREE.Mesh[] = [];
  private aimLine: THREE.Mesh[] = [];
  private confetti!: THREE.InstancedMesh;
  private puffs!: THREE.InstancedMesh;
  private crowdTex: THREE.CanvasTexture[] = [];
  private disposables: { dispose(): void }[] = [];
  private dummy = new THREE.Object3D();
  private tmpColor = new THREE.Color();

  constructor(canvas: HTMLCanvasElement, opts: Renderer3DOptions = {}) {
    this.prof = profileOf(getQuality(), !!opts.lite);
    this.r = new THREE.WebGLRenderer({
      canvas,
      antialias: this.prof.antialias,
      powerPreference: "high-performance",
      stencil: false,
    });
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.r.toneMapping = THREE.NeutralToneMapping;
    this.r.toneMappingExposure = 1.05;
    this.r.shadowMap.enabled = this.prof.shadowSize > 0;
    this.r.shadowMap.type = THREE.PCFShadowMap;
    this.maxAniso = Math.min(8, this.r.capabilities.getMaxAnisotropy());
    try {
      this.adaptive = !/noadapt/.test(location.search);
    } catch {
      /* ignora */
    }

    this.scene.background = new THREE.Color("#060b18");
    this.scene.fog = new THREE.Fog("#060b18", 300, 900);

    this.buildLights();
    this.buildTurf();
    this.buildBoards();
    this.buildGoals();
    this.buildStands();
    this.buildTowers();
    this.buildBall();
    this.buildEffects();
  }

  // ───────────────────────── utilitários ─────────────────────────

  private track<T extends { dispose(): void }>(o: T): T {
    this.disposables.push(o);
    return o;
  }

  private tex(
    w: number,
    h: number,
    draw: (c: CanvasRenderingContext2D) => void,
    wrap = false
  ): THREE.CanvasTexture {
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    draw(cv.getContext("2d")!);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = this.maxAniso;
    if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return this.track(t);
  }

  private mat<T extends THREE.Material>(m: T): T {
    return this.track(m);
  }

  // ───────────────────────── construção do cenário ─────────────────────────

  private buildLights() {
    const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x1f3a24, 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
    sun.position.set(-34, 78, 42);
    sun.target.position.set(0, 0, 0);
    if (this.prof.shadowSize > 0) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(this.prof.shadowSize, this.prof.shadowSize);
      const sc = sun.shadow.camera;
      sc.left = -66;
      sc.right = 66;
      sc.top = 44;
      sc.bottom = -44;
      sc.near = 20;
      sc.far = 220;
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.06;
    }
    this.scene.add(sun, sun.target);

    const rim = new THREE.DirectionalLight(0x9cc0ff, 0.55);
    rim.position.set(40, 40, -50);
    this.scene.add(rim);
  }

  private buildTurf() {
    // região do gramado em coordenadas do motor
    const X0 = 0;
    const X1 = W;
    const Y0 = T - 50;
    const Y1 = B + 50;
    const k = this.prof.turfScale;
    const tw = Math.round((X1 - X0) * k);
    const th = Math.round((Y1 - Y0) * k);
    const rnd = mulberry(77);

    const map = this.tex(tw, th, (c) => {
      c.scale(k, k);
      c.translate(-X0, -Y0);
      // base
      const g = c.createLinearGradient(0, Y0, 0, Y1);
      g.addColorStop(0, "#2c8f48");
      g.addColorStop(0.5, "#2f9a4d");
      g.addColorStop(1, "#2a8c45");
      c.fillStyle = g;
      c.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
      // faixas de corte
      const sw = PW / 12;
      for (let i = -3; i < 16; i++) {
        c.fillStyle = i % 2 ? "rgba(255,255,255,0.075)" : "rgba(0,0,0,0.07)";
        c.fillRect(L + i * sw, Y0, sw, Y1 - Y0);
      }
      // textura da grama
      for (let i = 0; i < 16000; i++) {
        c.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.035)" : "rgba(0,20,0,0.06)";
        c.fillRect(X0 + rnd() * (X1 - X0), Y0 + rnd() * (Y1 - Y0), 1 + rnd() * 4, 0.6 + rnd() * 1.2);
      }
      // manchas de luz
      for (let i = 0; i < 26; i++) {
        const cx = X0 + rnd() * (X1 - X0);
        const cy = Y0 + rnd() * (Y1 - Y0);
        const rg = c.createRadialGradient(cx, cy, 0, cx, cy, 60 + rnd() * 80);
        rg.addColorStop(0, rnd() > 0.5 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.04)");
        rg.addColorStop(1, "rgba(0,0,0,0)");
        c.fillStyle = rg;
        c.fillRect(cx - 160, cy - 160, 320, 320);
      }
      // linhas do campo
      c.strokeStyle = "rgba(255,255,255,0.95)";
      c.fillStyle = "rgba(255,255,255,0.95)";
      c.lineWidth = 3;
      c.lineCap = "round";
      c.strokeRect(L, T, PW, PH);
      c.beginPath();
      c.moveTo(CX, T);
      c.lineTo(CX, B);
      c.stroke();
      c.beginPath();
      c.arc(CX, CY, CIRCLE_R, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.arc(CX, CY, 4, 0, Math.PI * 2);
      c.fill();
      c.strokeRect(L, CY - BOX_HALF, BOX_W, BOX_HALF * 2);
      c.strokeRect(R - BOX_W, CY - BOX_HALF, BOX_W, BOX_HALF * 2);
      c.strokeRect(L, CY - SIX_HALF, SIX_W, SIX_HALF * 2);
      c.strokeRect(R - SIX_W, CY - SIX_HALF, SIX_W, SIX_HALF * 2);
      for (const side of [0, 1]) {
        const px = side === 0 ? L + 96 : R - 96;
        c.beginPath();
        c.arc(px, CY, 3.5, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        if (side === 0) c.arc(px, CY, 62, -0.78, 0.78);
        else c.arc(px, CY, 62, Math.PI - 0.78, Math.PI + 0.78);
        c.stroke();
      }
      const corner = (x: number, y: number, a0: number) => {
        c.beginPath();
        c.arc(x, y, 12, a0, a0 + Math.PI / 2);
        c.stroke();
      };
      corner(L, T, 0);
      corner(R, T, Math.PI / 2);
      corner(R, B, Math.PI);
      corner(L, B, Math.PI * 1.5);
      // marca d'água no círculo central
      c.save();
      c.translate(CX, CY);
      c.fillStyle = "rgba(255,255,255,0.10)";
      c.font = "900 30px 'Barlow Condensed', Arial Narrow, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("GOLAÇO ARENA", 0, 0);
      c.restore();
    });

    const geo = this.track(new THREE.PlaneGeometry((X1 - X0) * S, (Y1 - Y0) * S));
    const mat = this.mat(new THREE.MeshStandardMaterial({ map, roughness: 0.96, metalness: 0 }));
    const turf = new THREE.Mesh(geo, mat);
    turf.rotation.x = -Math.PI / 2;
    turf.receiveShadow = true;
    this.scene.add(turf);

    // chão escuro ao redor
    const floorGeo = this.track(new THREE.PlaneGeometry(800, 800));
    const floorMat = this.mat(new THREE.MeshStandardMaterial({ color: "#0d1422", roughness: 1 }));
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.05;
    this.scene.add(floor);
  }

  private buildBoards() {
    const ads: [string, string, string][] = [
      ["GOLAÇO ARENA", "#facc15", "#14532d"],
      ["TURBO COLA", "#dc2626", "#ffffff"],
      ["BANCO CRAQUE", "#0ea5e9", "#ffffff"],
      ["SOL ENERGIA", "#f97316", "#ffffff"],
      ["NEO TELECOM", "#7c3aed", "#ffffff"],
      ["PIZZA DO ZÉ", "#16a34a", "#ffffff"],
    ];
    const adTex = this.tex(3072, 128, (c) => {
      const bw = 3072 / ads.length;
      ads.forEach(([txt, bg, fg], i) => {
        c.fillStyle = bg;
        c.fillRect(i * bw, 0, bw, 128);
        c.fillStyle = "rgba(0,0,0,0.18)";
        c.fillRect(i * bw, 96, bw, 32);
        c.fillStyle = fg;
        c.font = "900 78px 'Barlow Condensed', Arial Narrow, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(txt, i * bw + bw / 2, 60);
        c.fillStyle = "rgba(255,255,255,0.3)";
        c.fillRect(i * bw, 0, 4, 128);
      });
    });
    adTex.wrapS = THREE.RepeatWrapping;

    const mkBoard = (len: number, x: number, z: number, rotY: number, offset: number) => {
      const t = adTex.clone();
      t.needsUpdate = true;
      t.wrapS = THREE.RepeatWrapping;
      t.repeat.set(Math.min(1, len / 105.6), 1);
      t.offset.set(offset, 0);
      this.track(t);
      const m = this.mat(
        new THREE.MeshStandardMaterial({
          map: t,
          emissiveMap: t,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.55,
          roughness: 0.5,
        })
      );
      const g = this.track(new THREE.BoxGeometry(len, 1.6, 0.4));
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, 0.8, z);
      mesh.rotation.y = rotY;
      mesh.castShadow = true;
      this.scene.add(mesh);
    };

    const halfW = 105.6;
    mkBoard(halfW, 0, sz(T) - 0.2, 0, 0);
    mkBoard(halfW, 0, sz(B) + 0.2, 0, 0.5);
    const endLen = (CY - GOAL_HALF - T) * S;
    const endZ = (GOAL_HALF * S + (CY - T) * S) / 2;
    mkBoard(endLen, sx(L) - 0.2, -endZ, Math.PI / 2, 0.15);
    mkBoard(endLen, sx(L) - 0.2, endZ, Math.PI / 2, 0.4);
    mkBoard(endLen, sx(R) + 0.2, -endZ, -Math.PI / 2, 0.65);
    mkBoard(endLen, sx(R) + 0.2, endZ, -Math.PI / 2, 0.9);

    // paredes de fundo atrás dos gols
    const wallMat = this.mat(new THREE.MeshStandardMaterial({ color: "#121a2b", roughness: 0.9 }));
    for (const sgn of [-1, 1]) {
      const g = this.track(new THREE.BoxGeometry(0.6, 2.2, (B - T) * S + 4));
      const m = new THREE.Mesh(g, wallMat);
      m.position.set(sgn * (sx(R) + GOAL_DEPTH * S + 0.9), 1.1, 0);
      this.scene.add(m);
    }
  }

  private buildGoals() {
    const metal = this.mat(
      new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.28, metalness: 0.35 })
    );
    const netTex = this.tex(
      128,
      128,
      (c) => {
        c.clearRect(0, 0, 128, 128);
        c.strokeStyle = "rgba(255,255,255,0.85)";
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(0, 1.5);
        c.lineTo(128, 1.5);
        c.moveTo(1.5, 0);
        c.lineTo(1.5, 128);
        c.stroke();
      },
      true
    );
    const netMat = this.mat(
      new THREE.MeshBasicMaterial({
        map: netTex,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
        opacity: 0.85,
      })
    );

    const gh = 5.6; // altura do gol
    const bh = 4.6; // altura do fundo
    const gw = GOAL_HALF * S; // meia largura
    const gd = GOAL_DEPTH * S;
    const post = 0.5;

    for (const side of [-1, 1] as const) {
      const g = new THREE.Group();
      // x da linha de fundo (frente do gol) e do fundo
      const xf = side < 0 ? sx(L) : sx(R);
      const xb = xf + side * gd;
      const postGeo = this.track(new THREE.CylinderGeometry(post, post, gh, 14));
      for (const zz of [-gw, gw]) {
        const p = new THREE.Mesh(postGeo, metal);
        p.position.set(xf, gh / 2, zz);
        p.castShadow = true;
        g.add(p);
        // montante traseiro
        const pb = new THREE.Mesh(this.track(new THREE.CylinderGeometry(post * 0.6, post * 0.6, bh, 10)), metal);
        pb.position.set(xb, bh / 2, zz);
        g.add(pb);
      }
      const bar = new THREE.Mesh(this.track(new THREE.CylinderGeometry(post, post, gw * 2 + post * 2, 14)), metal);
      bar.rotation.x = Math.PI / 2;
      bar.position.set(xf, gh, 0);
      bar.castShadow = true;
      g.add(bar);
      const barB = new THREE.Mesh(this.track(new THREE.CylinderGeometry(post * 0.6, post * 0.6, gw * 2, 10)), metal);
      barB.rotation.x = Math.PI / 2;
      barB.position.set(xb, bh, 0);
      g.add(barB);
      // varas do topo (frente→fundo)
      for (const zz of [-gw, gw]) {
        const len = Math.hypot(gd, gh - bh);
        const rod = new THREE.Mesh(this.track(new THREE.CylinderGeometry(post * 0.5, post * 0.5, len, 8)), metal);
        rod.position.set((xf + xb) / 2, (gh + bh) / 2, zz);
        // eixo do cilindro alinhado com o vetor frente→fundo (descendo de gh para bh)
        rod.rotation.z = Math.atan2(-side * gd, bh - gh);
        g.add(rod);
      }

      // redes (fundo, topo e laterais)
      const quad = (pts: number[], uvs: number[], rep: [number, number]) => {
        const geo = this.track(new THREE.BufferGeometry());
        geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
        geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex([0, 1, 2, 0, 2, 3]);
        const t = netTex.clone();
        t.needsUpdate = true;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(rep[0], rep[1]);
        this.track(t);
        const m = this.mat(
          new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.85 })
        );
        void netMat;
        const mesh = new THREE.Mesh(geo, m);
        mesh.renderOrder = 5;
        g.add(mesh);
      };
      const uv = [0, 0, 1, 0, 1, 1, 0, 1];
      // fundo
      quad([xb, 0, -gw, xb, 0, gw, xb, bh, gw, xb, bh, -gw], uv, [14, 7]);
      // topo
      quad([xf, gh, -gw, xf, gh, gw, xb, bh, gw, xb, bh, -gw], uv, [14, 5]);
      // laterais
      for (const zz of [-gw, gw]) {
        quad([xf, 0, zz, xf, gh, zz, xb, bh, zz, xb, 0, zz], uv, [5, 7]);
      }
      this.scene.add(g);
    }
  }

  private buildStands() {
    const rnd = mulberry(5);
    const palette = ["#9f1239", "#b45309", "#0369a1", "#cbd5e1", "#15803d", "#6d28d9", "#a16207", "#be123c", "#475569", "#c2410c"];
    const skins = SKINS;
    const mkCrowd = (seedShift: number) =>
      this.tex(
        1024,
        512,
        (c) => {
          const g = c.createLinearGradient(0, 0, 0, 512);
          g.addColorStop(0, "#0b1424");
          g.addColorStop(1, "#16223a");
          c.fillStyle = g;
          c.fillRect(0, 0, 1024, 512);
          for (let row = 0; row < 26; row++) {
            for (let x = -8 + (row % 2) * 9; x < 1040; x += 18) {
              const col = palette[(rnd() * palette.length + seedShift) % palette.length | 0];
              c.globalAlpha = 0.55 + rnd() * 0.45;
              c.fillStyle = col;
              c.beginPath();
              c.arc(x, row * 20 + 14, 8.5, 0, Math.PI * 2);
              c.fill();
              c.globalAlpha = 1;
              c.fillStyle = skins[(rnd() * skins.length) | 0];
              c.beginPath();
              c.arc(x, row * 20 + 3, 4.6, 0, Math.PI * 2);
              c.fill();
            }
          }
        },
        true
      );

    const stand = (cx: number, cz: number, len: number, rise: number, run: number, normal: THREE.Vector3, rotY: number, texIdx: number) => {
      const slope = Math.hypot(rise, run);
      const t = mkCrowd(texIdx);
      t.repeat.set(len / 26, slope / 16);
      this.crowdTex.push(t);
      const m = this.mat(
        new THREE.MeshStandardMaterial({
          map: t,
          emissiveMap: t,
          emissive: new THREE.Color(0xffffff),
          emissiveIntensity: 0.3,
          roughness: 1,
        })
      );
      const geo = this.track(new THREE.PlaneGeometry(len, slope));
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(cx, rise / 2, cz);
      const look = mesh.position.clone().add(normal);
      mesh.lookAt(look);
      void rotY;
      this.scene.add(mesh);
      // parede traseira
      const backGeo = this.track(new THREE.PlaneGeometry(len, rise + 6));
      const back = new THREE.Mesh(backGeo, this.mat(new THREE.MeshStandardMaterial({ color: "#0a101d", roughness: 1 })));
      const off = new THREE.Vector3(normal.x, 0, normal.z).normalize().multiplyScalar(-run / 2 - 0.2);
      back.position.set(cx + off.x * 2, (rise + 6) / 2 - 3, cz + off.z * 2);
      back.lookAt(back.position.clone().add(new THREE.Vector3(normal.x, 0, normal.z)));
      this.scene.add(back);
    };

    const rise = 15;
    const run = 24;
    const zt = sz(T) - 3;
    const zb = sz(B) + 3;
    const nrmTop = new THREE.Vector3(0, run, rise).normalize();
    const nrmBot = new THREE.Vector3(0, run, -rise).normalize();
    stand(0, zt - run / 2, 118, rise, run, nrmTop, 0, 0);
    stand(0, zb + run / 2, 118, rise, run, nrmBot, 0, 3);
    const xl = sx(L) - GOAL_DEPTH * S - 3;
    const xr = sx(R) + GOAL_DEPTH * S + 3;
    const endLen = (B - T) * S + 8;
    stand(xl - run / 2, 0, endLen, rise, run, new THREE.Vector3(rise, run, 0).normalize(), 0, 6);
    stand(xr + run / 2, 0, endLen, rise, run, new THREE.Vector3(-rise, run, 0).normalize(), 0, 9);
  }

  private buildTowers() {
    const glow = this.tex(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, "rgba(255,248,220,1)");
      g.addColorStop(0.25, "rgba(255,240,200,0.55)");
      g.addColorStop(1, "rgba(255,240,200,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
    });
    const poleMat = this.mat(new THREE.MeshStandardMaterial({ color: "#222a3a", roughness: 0.6, metalness: 0.4 }));
    const lampMat = this.mat(new THREE.MeshBasicMaterial({ color: "#fff7dd" }));
    const spriteMat = this.mat(
      new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })
    );
    for (const sxn of [-1, 1]) {
      for (const szn of [-1, 1]) {
        const g = new THREE.Group();
        const pole = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.7, 1.0, 38, 10)), poleMat);
        pole.position.y = 19;
        g.add(pole);
        const panel = new THREE.Mesh(this.track(new THREE.BoxGeometry(10, 6, 0.8)), lampMat);
        panel.position.y = 39;
        panel.lookAt(new THREE.Vector3(-sxn * 40, 10, -szn * 24));
        g.add(panel);
        const sp = new THREE.Sprite(spriteMat);
        sp.scale.set(34, 34, 1);
        sp.position.y = 39;
        g.add(sp);
        g.position.set(sxn * 66, 0, szn * 40);
        this.scene.add(g);
      }
    }
  }

  private buildBall() {
    const map = this.tex(1024, 512, (c) => {
      c.fillStyle = "#f4f6f9";
      c.fillRect(0, 0, 1024, 512);
      // pentágonos nas posições dos vértices de um icosaedro
      const t = (1 + Math.sqrt(5)) / 2;
      const verts: [number, number, number][] = [
        [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
        [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
        [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
      ];
      c.fillStyle = "#1b2230";
      for (const [x, y, z] of verts) {
        const n = Math.hypot(x, y, z);
        const lat = Math.asin(y / n);
        const lon = Math.atan2(z / n, x / n);
        const u = ((lon + Math.PI) / (Math.PI * 2)) * 1024;
        const v = (0.5 - lat / Math.PI) * 512;
        const rx = 60 / Math.max(0.25, Math.cos(lat));
        const ry = 60;
        for (const du of [-1024, 0, 1024]) {
          c.beginPath();
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
            const px = u + du + Math.cos(a) * rx;
            const py = v + Math.sin(a) * ry;
            if (i === 0) c.moveTo(px, py);
            else c.lineTo(px, py);
          }
          c.closePath();
          c.fill();
        }
      }
    });
    const geo = this.track(new THREE.SphereGeometry(0.8, 36, 24));
    const mat = this.mat(new THREE.MeshStandardMaterial({ map, roughness: 0.42, metalness: 0.05 }));
    this.ball = new THREE.Mesh(geo, mat);
    this.ball.castShadow = true;
    this.ball.scale.setScalar(1.3); // bola maior para leitura
    this.scene.add(this.ball);

    const tg = this.track(new THREE.CylinderGeometry(0.55, 0.05, 1, 12, 1, true));
    tg.rotateZ(Math.PI / 2); // eixo ao longo de x
    tg.translate(-0.5, 0, 0);
    const tm = this.mat(
      new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide })
    );
    this.trail = new THREE.Mesh(tg, tm);
    this.trail.visible = false;
    this.scene.add(this.trail);
  }

  private buildEffects() {
    const cg = this.track(new THREE.PlaneGeometry(0.7, 0.4));
    const cm = this.mat(new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide }));
    this.confetti = new THREE.InstancedMesh(cg, cm, 700);
    this.confetti.count = 0;
    this.confetti.frustumCulled = false;
    this.scene.add(this.confetti);

    const pg = this.track(new THREE.SphereGeometry(0.5, 8, 6));
    const pm = this.mat(
      new THREE.MeshBasicMaterial({ color: "#e8efe0", transparent: true, opacity: 0.5, depthWrite: false })
    );
    this.puffs = new THREE.InstancedMesh(pg, pm, 160);
    this.puffs.count = 0;
    this.puffs.frustumCulled = false;
    this.scene.add(this.puffs);

    // indicadores dos jogadores controlados (1 por lado)
    const ringGeo = this.track(new THREE.RingGeometry(2.0, 2.35, 48));
    ringGeo.rotateX(-Math.PI / 2);
    const arrowGeo = this.track(new THREE.ConeGeometry(0.75, 1.5, 14));
    arrowGeo.rotateX(Math.PI);
    const chargeGeo = this.track(new THREE.RingGeometry(2.7, 3.2, 48, 1));
    chargeGeo.rotateX(-Math.PI / 2);
    const aimGeo = this.track(new THREE.BoxGeometry(1, 0.06, 0.3));
    aimGeo.translate(0.5, 0, 0);
    for (let i = 0; i < 2; i++) {
      const col = i === 0 ? "#ffffff" : "#fde047";
      const ring = new THREE.Mesh(
        ringGeo,
        this.mat(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95, depthWrite: false }))
      );
      ring.visible = false;
      ring.renderOrder = 3;
      this.scene.add(ring);
      this.ringHuman.push(ring);
      const arrow = new THREE.Mesh(arrowGeo, this.mat(new THREE.MeshBasicMaterial({ color: col })));
      arrow.visible = false;
      arrow.renderOrder = 6;
      this.scene.add(arrow);
      this.arrowHuman.push(arrow);
      const ch = new THREE.Mesh(
        chargeGeo,
        this.mat(new THREE.MeshBasicMaterial({ color: "#22c55e", transparent: true, opacity: 0.95, depthWrite: false }))
      );
      ch.visible = false;
      ch.renderOrder = 3;
      this.scene.add(ch);
      this.chargeRing.push(ch);
      const aim = new THREE.Mesh(
        aimGeo,
        this.mat(new THREE.MeshBasicMaterial({ color: "#22c55e", transparent: true, opacity: 0.8, depthWrite: false }))
      );
      aim.visible = false;
      aim.renderOrder = 3;
      this.scene.add(aim);
      this.aimLine.push(aim);
    }
  }

  // ───────────────────────── jogadores ─────────────────────────

  private shirtTexture(team: TeamDef, p: Player, gk: boolean) {
    const shirt = gk ? team.gk : team.shirt;
    const trim = gk ? "#0f172a" : team.trim;
    const numColor = lumaOf(shirt) > 150 ? "#0f172a" : "#ffffff";
    return this.tex(512, 256, (c) => {
      c.fillStyle = shirt;
      c.fillRect(0, 0, 512, 256);
      c.fillStyle = trim;
      c.globalAlpha = gk ? 0.55 : 0.95;
      // faixa frontal (u = 0 e 1) e faixas laterais
      c.fillRect(0, 0, 22, 256);
      c.fillRect(512 - 22, 0, 22, 256);
      c.fillRect(128 - 6, 0, 12, 256);
      c.fillRect(384 - 6, 0, 12, 256);
      c.globalAlpha = 1;
      // gola
      c.fillStyle = trim;
      c.fillRect(0, 0, 512, 22);
      // costas: nome e número
      c.fillStyle = numColor;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = "800 38px 'Barlow Condensed', Arial Narrow, sans-serif";
      c.fillText(p.nick.toUpperCase().slice(0, 12), 256, 70);
      c.font = "900 130px 'Barlow Condensed', Arial Narrow, sans-serif";
      c.fillText(String(p.num), 256, 160);
    });
  }

  private labelSprite(text: string, accent: string): THREE.Sprite {
    const t = this.tex(512, 112, (c) => {
      c.fillStyle = "rgba(6,10,20,0.78)";
      const r = 28;
      c.beginPath();
      c.moveTo(r, 6);
      c.lineTo(512 - r, 6);
      c.quadraticCurveTo(506, 6, 506, r + 6);
      c.lineTo(506, 106 - r);
      c.quadraticCurveTo(506, 106, 512 - r, 106);
      c.lineTo(r, 106);
      c.quadraticCurveTo(6, 106, 6, 106 - r);
      c.lineTo(6, r + 6);
      c.quadraticCurveTo(6, 6, r, 6);
      c.fill();
      c.strokeStyle = accent;
      c.lineWidth = 4;
      c.stroke();
      c.fillStyle = "#ffffff";
      c.font = "800 60px 'Barlow Condensed', Arial Narrow, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(text, 256, 58);
    });
    const m = this.mat(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
    const s = new THREE.Sprite(m);
    s.scale.set(8.2, 1.8, 1);
    s.renderOrder = 10;
    s.visible = false;
    return s;
  }

  private buildPlayers(g: Game) {
    const geo = {
      thigh: this.track(new THREE.CylinderGeometry(0.42, 0.34, 1.15, 14)),
      shin: this.track(new THREE.CylinderGeometry(0.3, 0.25, 1.0, 12)),
      boot: this.track(new THREE.BoxGeometry(0.58, 0.32, 1.05)),
      torso: this.track(new THREE.CapsuleGeometry(0.8, 0.2, 8, 20)),
      shorts: this.track(new THREE.CylinderGeometry(0.8, 0.92, 0.72, 18)),
      arm: this.track(new THREE.CylinderGeometry(0.27, 0.23, 1.15, 12)),
      sleeve: this.track(new THREE.CylinderGeometry(0.31, 0.29, 0.45, 12)),
      hand: this.track(new THREE.SphereGeometry(0.27, 10, 8)),
      glove: this.track(new THREE.SphereGeometry(0.38, 12, 10)),
      head: this.track(new THREE.SphereGeometry(0.72, 24, 18)),
      hair: this.track(new THREE.SphereGeometry(0.76, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.6)),
      eye: this.track(new THREE.SphereGeometry(0.08, 8, 6)),
      neck: this.track(new THREE.CylinderGeometry(0.28, 0.3, 0.3, 10)),
    };
    const eyeMat = this.mat(new THREE.MeshBasicMaterial({ color: "#10131a" }));
    const bootMat = this.mat(new THREE.MeshStandardMaterial({ color: "#10131a", roughness: 0.5 }));
    const white = this.mat(new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.6 }));

    g.players.forEach((p) => {
      const team = g.cfg.teams[p.team];
      const gk = p.role === "GK";
      const shirt = gk ? team.gk : team.shirt;
      const trim = gk ? "#0f172a" : team.trim;
      const shorts = gk ? "#0f172a" : team.shorts;
      const skin = this.mat(new THREE.MeshStandardMaterial({ color: SKINS[p.skin % SKINS.length], roughness: 0.65 }));
      const hairM = this.mat(new THREE.MeshStandardMaterial({ color: HAIRS[(p.id + 2) % HAIRS.length], roughness: 0.8 }));
      const shirtM = this.mat(
        new THREE.MeshStandardMaterial({ map: this.shirtTexture(team, p, gk), roughness: 0.78, metalness: 0 })
      );
      const shortsM = this.mat(new THREE.MeshStandardMaterial({ color: shorts, roughness: 0.8 }));
      const sockM = this.mat(new THREE.MeshStandardMaterial({ color: gk ? shirt : shirt, roughness: 0.85 }));
      const trimM = this.mat(new THREE.MeshStandardMaterial({ color: trim, roughness: 0.8 }));
      const sleeveM = gk ? shirtM : trimM;

      const root = new THREE.Group();
      const body = new THREE.Group();
      body.scale.setScalar(1.18); // jogadores um pouco maiores para leitura
      root.add(body);
      const mk = (geom: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
        const mesh = new THREE.Mesh(geom, m);
        mesh.position.set(x, y, z);
        mesh.castShadow = true;
        return mesh;
      };

      // pernas
      const HIP = 2.35;
      const makeLeg = (side: number): Leg => {
        const hip = new THREE.Group();
        hip.position.set(side * 0.46, HIP, 0);
        hip.add(mk(geo.thigh, shortsM, 0, -0.575, 0));
        const knee = new THREE.Group();
        knee.position.set(0, -1.15, 0);
        knee.add(mk(geo.shin, sockM, 0, -0.5, 0));
        knee.add(mk(geo.boot, bootMat, 0, -1.08, 0.2));
        hip.add(knee);
        body.add(hip);
        return { hip, knee };
      };
      const legs: [Leg, Leg] = [makeLeg(-1), makeLeg(1)];

      // tronco
      const hipsM = mk(geo.shorts, shortsM, 0, 2.5, 0);
      hipsM.scale.set(1.15, 1, 0.82);
      body.add(hipsM);
      const torso = mk(geo.torso, shirtM, 0, 3.2, 0);
      torso.scale.set(1.18, 1, 0.78);
      body.add(torso);

      // braços
      const makeArm = (side: number) => {
        const arm = new THREE.Group();
        arm.position.set(side * 1.12, 3.85, 0);
        arm.rotation.z = side * 0.1;
        arm.add(mk(geo.arm, skin, 0, -0.575, 0));
        arm.add(mk(geo.sleeve, sleeveM, 0, -0.18, 0));
        arm.add(mk(gk ? geo.glove : geo.hand, gk ? white : skin, 0, -1.2, 0));
        body.add(arm);
        return arm;
      };
      const arms: [THREE.Group, THREE.Group] = [makeArm(-1), makeArm(1)];

      // cabeça
      const head = new THREE.Group();
      head.position.set(0, 4.85, 0);
      head.add(mk(geo.head, skin));
      const hair = mk(geo.hair, hairM, 0, 0.02, -0.05);
      hair.rotation.x = -0.35;
      head.add(hair);
      head.add(mk(geo.eye, eyeMat, -0.27, 0.12, 0.64));
      head.add(mk(geo.eye, eyeMat, 0.27, 0.12, 0.64));
      body.add(head);
      body.add(mk(geo.neck, skin, 0, 4.3, 0));

      this.scene.add(root);

      const tag = this.labelSprite(`${p.num} ${p.nick}`, p.team === 0 ? "#ffffff" : "#fde047");
      tag.position.set(0, 8.9, 0);
      root.add(tag);
      const barBgM = this.mat(new THREE.SpriteMaterial({ color: "#0a0f1c", depthTest: false, transparent: true, opacity: 0.8 }));
      const barFillM = this.mat(new THREE.SpriteMaterial({ color: "#38bdf8", depthTest: false, transparent: true }));
      const barBg = new THREE.Sprite(barBgM);
      barBg.scale.set(4.2, 0.45, 1);
      barBg.position.set(0, 7.6, 0);
      barBg.renderOrder = 10;
      barBg.visible = false;
      const barFill = new THREE.Sprite(barFillM);
      barFill.center.set(0, 0.5);
      barFill.scale.set(4.0, 0.3, 1);
      barFill.position.set(-2.0, 7.6, 0);
      barFill.renderOrder = 11;
      barFill.visible = false;
      root.add(barBg, barFill);

      this.rigs.push({ root, body, legs, arms, head, isGk: gk, tag, barBg, barFill });
    });
    this.built = true;
  }

  private animatePlayer(g: Game, p: Player, rig: Rig) {
    const spd = Math.hypot(p.vx, p.vy);
    const stride = clamp(spd / 240, 0, 1.25);
    const ph = p.runPhase;
    let swing = Math.sin(ph) * stride * 0.9;
    let y = Math.abs(Math.sin(ph)) * 0.28 * stride;
    let lean = stride * 0.17;
    let roll = 0;
    const [legL, legR] = rig.legs;
    const [armL, armR] = rig.arms;

    legL.hip.rotation.x = -swing;
    legR.hip.rotation.x = swing;
    legL.knee.rotation.x = Math.max(0, -swing) * 1.25 + stride * 0.12;
    legR.knee.rotation.x = Math.max(0, swing) * 1.25 + stride * 0.12;
    armL.rotation.x = swing * 0.85;
    armR.rotation.x = -swing * 0.85;
    rig.body.rotation.set(0, 0, 0);

    if (rig.isGk) {
      // postura aberta + mergulho lateral
      const lat = p.vx * -Math.sin(p.face) + p.vy * Math.cos(p.face);
      if (Math.abs(lat) > 240 && g.ball.owner !== p) {
        roll = clamp(lat / 480, -1, 1) * 1.15;
        y += Math.abs(roll) * 0.9;
      }
      armL.rotation.z = -0.5 - stride * 0.1;
      armR.rotation.z = 0.5 + stride * 0.1;
    } else {
      armL.rotation.z = -0.1;
      armR.rotation.z = 0.1;
    }

    if (p.kickAnim > 0) {
      const t = 1 - p.kickAnim / 0.22;
      legR.hip.rotation.x = -Math.sin(t * Math.PI) * 1.35;
      legR.knee.rotation.x = Math.sin(t * Math.PI) * 0.2;
      legL.hip.rotation.x = 0.2;
      lean = -0.1;
      armL.rotation.x = -0.6;
      armR.rotation.x = 0.8;
    }

    if (p.slide > 0) {
      lean = -1.15;
      y = 0.95;
      legL.hip.rotation.x = -1.35;
      legR.hip.rotation.x = -0.95;
      legL.knee.rotation.x = 0.1;
      legR.knee.rotation.x = 0.2;
      armL.rotation.x = 1.1;
      armR.rotation.x = 1.4;
    } else if (p.recover > 0) {
      lean = 0.35;
    }

    if (g.phase === "goal" && p.team === g.lastScoring && !rig.isGk) {
      y = Math.abs(Math.sin(g.time * 7 + p.id)) * 1.25;
      armL.rotation.x = -2.9;
      armR.rotation.x = -2.9;
      armL.rotation.z = -0.35;
      armR.rotation.z = 0.35;
      lean = -0.05;
    }

    rig.body.rotation.x = lean;
    rig.body.rotation.z = roll;
    rig.root.position.set(sx(p.x), y, sz(p.y));
    rig.root.rotation.y = Math.PI / 2 - p.face;
    rig.head.rotation.x = -lean * 0.5;
  }

  // ───────────────────────── câmera e janela ─────────────────────────

  resize(cssW: number, cssH: number, dpr: number) {
    this.cssW = Math.max(2, Math.round(cssW));
    this.cssH = Math.max(2, Math.round(cssH));
    this.basePr = Math.min(dpr, this.prof.maxDpr);
    this.pr = this.basePr;
    this.r.setPixelRatio(this.pr);
    this.r.setSize(this.cssW, this.cssH, false);
    this.camera.aspect = this.cssW / this.cssH;
    this.camera.updateProjectionMatrix();
    // tela vertical: câmera atrás do gol esquerdo, ataque do time 1 para cima
    this.portrait = this.cssW / this.cssH < 0.9;
    const e = 0.9;
    this.dir.set(this.portrait ? -Math.cos(e) : 0, Math.sin(e), this.portrait ? 0 : Math.cos(e));
    this.fitCamera();
  }

  private applyPr(pr: number) {
    this.pr = pr;
    this.r.setPixelRatio(pr);
    this.r.setSize(this.cssW, this.cssH, false);
  }

  /** acha a distância para o campo caber inteiro na tela, qualquer proporção */
  private fitCamera() {
    const cam = this.camera;
    const pts: THREE.Vector3[] = [];
    const hx = (PW / 2 + GOAL_DEPTH + 14) * S;
    const hz = (PH / 2 + 22) * S;
    for (const x of [-hx, hx]) for (const z of [-hz, hz]) pts.push(new THREE.Vector3(x, 0, z));
    pts.push(new THREE.Vector3(-hx + 1, 6, 0), new THREE.Vector3(hx - 1, 6, 0));
    let D = 80;
    for (; D < 1100; D += 1) {
      cam.position.copy(this.dir).multiplyScalar(D);
      cam.lookAt(0, 0, 0);
      cam.updateMatrixWorld(true);
      let ok = true;
      for (const p of pts) {
        const v = p.clone().project(cam);
        if (Math.abs(v.x) > 0.96 || Math.abs(v.y) > 0.94) {
          ok = false;
          break;
        }
      }
      if (ok) break;
    }
    this.dist = D;
  }

  // ───────────────────────── quadro ─────────────────────────

  draw(g: Game) {
    const now = performance.now();
    const dtMs = now - this.lastT;
    this.lastT = now;
    const dt = Math.min(0.05, dtMs / 1000);
    if (!this.built) this.buildPlayers(g);

    // resolução dinâmica: mantém a fluidez em GPUs fracas
    if (this.adaptive && dtMs < 1000) {
      if (dtMs > 36) {
        this.slow++;
        this.fast = 0;
      } else if (dtMs < 19) {
        this.fast++;
        this.slow = 0;
      } else {
        this.slow = 0;
        this.fast = 0;
      }
      if (this.slow > 40 && this.pr > 0.7) {
        this.applyPr(Math.max(0.7, this.pr - 0.2));
        this.slow = 0;
      } else if (this.fast > 420 && this.pr < this.basePr - 0.01) {
        this.applyPr(Math.min(this.basePr, this.pr + 0.2));
        this.fast = 0;
      }
    }

    const b = g.ball;
    const bx = sx(b.x);
    const bz = sz(b.y);

    // ── jogadores
    g.players.forEach((p, i) => this.animatePlayer(g, p, this.rigs[i]));

    // ── bola
    const sp = Math.hypot(b.vx, b.vy);
    const lift = b.owner ? 0 : clamp((sp - 480) / 650, 0, 1) * 1.5;
    const by = 1.04 + lift;
    this.ball.position.set(bx, by, bz);
    const mx = bx - this.ballPrev.x;
    const mz = bz - this.ballPrev.z;
    const mv = Math.hypot(mx, mz);
    if (mv > 1e-5 && mv < 6) {
      const axis = new THREE.Vector3(mz, 0, -mx).normalize();
      this.ball.rotateOnWorldAxis(axis, mv / 1.04);
    }
    this.ballPrev.set(bx, by, bz);

    // rastro de chute
    if (!b.owner && sp > 520) {
      const len = clamp(sp * 0.004, 1, 5.5);
      this.trail.visible = true;
      this.trail.position.set(bx, by, bz);
      this.trail.scale.set(len, 1, 1);
      this.trail.rotation.y = -Math.atan2(b.vy, b.vx);
      (this.trail.material as THREE.MeshBasicMaterial).opacity = clamp((sp - 520) / 900, 0, 0.45);
    } else this.trail.visible = false;

    // ── indicadores dos jogadores controlados
    for (let t = 0; t < 2; t++) {
      const p = g.isHuman(t as 0 | 1) ? g.controlled[t] : null;
      const ring = this.ringHuman[t];
      const arrow = this.arrowHuman[t];
      const ch = this.chargeRing[t];
      const aim = this.aimLine[t];
      if (!p) {
        ring.visible = arrow.visible = ch.visible = aim.visible = false;
        continue;
      }
      const px = sx(p.x);
      const pz = sz(p.y);
      ring.visible = true;
      ring.position.set(px, 0.06, pz);
      arrow.visible = true;
      arrow.position.set(px, 7.9 + Math.sin(g.time * 7) * 0.35, pz);
      arrow.rotation.y = g.time * 2;
      if (p.charge > 0.03) {
        const hue = (120 - 120 * p.charge) / 360;
        ch.visible = true;
        ch.position.set(px, 0.07, pz);
        (ch.material as THREE.MeshBasicMaterial).color.setHSL(hue, 0.9, 0.55);
        const geom = ch.geometry as THREE.RingGeometry;
        const segs = 48;
        const n = Math.max(1, Math.floor(segs * p.charge));
        geom.setDrawRange(0, n * 6);
        aim.visible = true;
        const L2 = 2.4 + 11 * p.charge;
        aim.position.set(px + Math.cos(p.face) * 2.6, 0.08, pz + Math.sin(p.face) * 2.6);
        aim.scale.set(L2, 1, 1);
        aim.rotation.y = -p.face;
        (aim.material as THREE.MeshBasicMaterial).color.setHSL(hue, 0.9, 0.55);
      } else {
        ch.visible = false;
        aim.visible = false;
      }
    }
    g.players.forEach((p, i) => {
      const rig = this.rigs[i];
      const human = g.isHuman(p.team) && g.controlled[p.team] === p;
      rig.tag.visible = human;
      const showBar = human && p.stamina < 0.98;
      rig.barBg.visible = showBar;
      rig.barFill.visible = showBar;
      if (showBar) {
        rig.barFill.scale.x = Math.max(0.05, 4.0 * p.stamina);
        (rig.barFill.material as THREE.SpriteMaterial).color.set(p.exhausted ? "#ef4444" : "#38bdf8");
      }
    });

    // ── partículas
    this.updateParticles(g);

    // ── torcida
    const goal = g.phase === "goal";
    const near = Math.min(Math.abs(b.x - L), Math.abs(b.x - R)) / PW;
    const exTarget = goal ? 1 : g.phase === "play" ? 0.15 + clamp(1 - near * 1.8, 0, 1) * 0.35 : 0.2;
    this.excite += (exTarget - this.excite) * Math.min(1, dt * 2.5);
    const tt = g.time + now * 0.0002;
    this.crowdTex.forEach((t, i) => {
      t.offset.y = Math.sin(tt * (2.6 + this.excite * 5) + i * 1.7) * (0.004 + this.excite * 0.012);
    });

    // ── câmera: segue a bola de leve; aproxima no gol
    const goalDir = g.lastScoring === 0 ? 1 : -1;
    const wantX = goal ? goalDir * 14 : clamp(bx * 0.12, -6, 6);
    const wantZ = goal ? 0 : clamp(bz * 0.08, -3, 3);
    const k = Math.min(1, dt * (goal ? 1.4 : 2.2));
    this.tgt.x += (wantX - this.tgt.x) * k;
    this.tgt.z += (wantZ - this.tgt.z) * k;
    this.zoom += ((goal ? 0.82 : 1) - this.zoom) * Math.min(1, dt * 1.6);
    const sh = g.shake * g.shake * 0.9;
    this.camera.position
      .copy(this.tgt)
      .addScaledVector(this.dir, this.dist * this.zoom)
      .add(new THREE.Vector3((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh));
    this.camera.lookAt(this.tgt);

    this.r.toneMappingExposure = 1.05 + g.flash * 0.7;
    this.r.render(this.scene, this.camera);
  }

  private updateParticles(g: Game) {
    let ci = 0;
    let pi = 0;
    const d = this.dummy;
    for (const p of g.particles) {
      const frac = clamp(p.life / p.max, 0, 1);
      if (p.kind === "confetti") {
        if (ci >= 700) continue;
        const rain = p.max > 3.1;
        const h = rain ? 0.3 + 17 * frac : 0.8 + Math.sin(Math.PI * (1 - frac)) * 11 * (0.6 + frac * 0.4);
        const sc = clamp(p.size * 0.16, 0.45, 1.2) * (frac < 0.12 ? frac / 0.12 : 1);
        d.position.set(sx(p.x), h, sz(p.y));
        d.rotation.set(p.rot * 1.7, p.rot, p.rot * 0.6);
        d.scale.set(sc, sc, sc);
        d.updateMatrix();
        this.confetti.setMatrixAt(ci, d.matrix);
        this.tmpColor.set(p.color);
        this.confetti.setColorAt(ci, this.tmpColor);
        ci++;
      } else {
        if (pi >= 160) continue;
        const s = p.size * 0.16 * (1.4 - frac * 0.6);
        d.position.set(sx(p.x), 0.5 + (1 - frac) * 1.4, sz(p.y));
        d.rotation.set(0, 0, 0);
        d.scale.set(s, s, s);
        d.updateMatrix();
        this.puffs.setMatrixAt(pi, d.matrix);
        pi++;
      }
    }
    this.confetti.count = ci;
    this.puffs.count = pi;
    this.confetti.instanceMatrix.needsUpdate = true;
    if (this.confetti.instanceColor) this.confetti.instanceColor.needsUpdate = true;
    this.puffs.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const d of this.disposables) {
      try {
        d.dispose();
      } catch {
        /* ignora */
      }
    }
    this.disposables = [];
    this.confetti.dispose();
    this.puffs.dispose();
    this.r.dispose();
    this.r.forceContextLoss();
  }
}
