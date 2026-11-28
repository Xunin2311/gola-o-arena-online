/** Qualidade gráfica do modo 3D (salva no navegador). */
export type Quality = "high" | "medium" | "low";

const KEY = "golaco-arena.quality.v1";

export const QUALITY_LABEL: Record<Quality, string> = {
  high: "Alta (HD)",
  medium: "Média",
  low: "Leve",
};

export function defaultQuality(): Quality {
  try {
    // celulares e tablets começam em "Média" para manter a fluidez
    if (window.matchMedia?.("(pointer: coarse)").matches) return "medium";
  } catch {
    /* ignora */
  }
  return "high";
}

export function getQuality(): Quality {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "high" || v === "medium" || v === "low") return v;
  } catch {
    /* ignora */
  }
  return defaultQuality();
}

export function setQuality(q: Quality) {
  try {
    localStorage.setItem(KEY, q);
  } catch {
    /* ignora */
  }
}

export interface QualityProfile {
  /** limite do pixel ratio (resolução interna) */
  maxDpr: number;
  /** tamanho do mapa de sombras (0 = sem sombras) */
  shadowSize: number;
  /** pixels por unidade do mundo na textura do gramado */
  turfScale: number;
  antialias: boolean;
}

export function profileOf(q: Quality, lite: boolean): QualityProfile {
  const base: Record<Quality, QualityProfile> = {
    high: { maxDpr: 2, shadowSize: 2048, turfScale: 2.8, antialias: true },
    medium: { maxDpr: 1.5, shadowSize: 1024, turfScale: 2, antialias: true },
    low: { maxDpr: 1, shadowSize: 0, turfScale: 1.4, antialias: false },
  };
  const p = { ...base[q] };
  if (lite) {
    // fundo do menu: mais leve
    p.maxDpr = Math.min(p.maxDpr, 1);
    p.shadowSize = p.shadowSize ? 1024 : 0;
    p.turfScale = Math.min(p.turfScale, 2);
  }
  return p;
}
