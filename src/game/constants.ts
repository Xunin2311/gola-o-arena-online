// Dimensões do mundo (unidades lógicas — o canvas escala automaticamente)
export const W = 1100;
export const H = 700;

// Campo de jogo (linhas)
export const L = 70;
export const R = 1030;
export const T = 62;
export const B = 638;
export const PW = R - L; // 960
export const PH = B - T; // 576
export const CX = (L + R) / 2;
export const CY = (T + B) / 2;

// Gol
export const GOAL_HALF = 80;
export const GOAL_DEPTH = 34;
export const POST_R = 5;

// Medidas
export const BALL_R = 8;
export const PLAYER_R = 16;
export const GK_R = 18;

// Áreas
export const BOX_W = 140;
export const BOX_HALF = 160;
export const SIX_W = 48;
export const SIX_HALF = 100;
export const CIRCLE_R = 76;

// Física / ritmo
export const BALL_DAMP = 0.75;
export const BASE_SPEED = 235;
export const SPRINT_MULT = 1.38;
export const CONTROL_SPEED = 650;
