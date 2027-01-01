// Aurora Curling — sheet geometry, match format and palette.
// Fixed 1280x720 logical field; the renderer scales it to the window.
export const FIELD = { width: 1280, height: 720 };
export const STEP = 1 / 60;

export const ICE = { x: 34, y: 86, w: 1212, h: 520 };
export const HOUSE = { x: 1046, y: 346, r: [152, 102, 56, 20] };
export const HACK = { x: 158, y: 346 };
export const HOG_X = 806;
export const BACK_X = 1200;
export const STONE_R = 17;

// Deceleration of a stone on clean ice, in logical pixels per second squared.
export const FRICTION = 62;
export const ENDS = 3;
export const STONES_PER_END = 4;

// Aurora band: a slow, deterministic sweep across the ice. The band centre
// travels left -> right at AURORA_SPEED px/s and wraps around; its position
// is always visible in advance, so its effect can be predicted and used.
export const AURORA_SPEED = 52;      // px per second, left to right
export const AURORA_CORE = 72;       // half-width of the full-strength core
export const AURORA_EDGE = 185;      // half-width where the effect fades out
export const AURORA_SPAN = 1680;     // wrap distance for the band centre

export const COLORS = {
  night: '#071428',
  ice: '#0B2A4A',
  player: '#38F8D4',
  ai: '#FF7A45',
  auroraPurple: '#7C5CFF',
  auroraGreen: '#3DFF9E',
};

export const TEAMS = [
  { name: 'YOU', color: COLORS.player, dark: '#0E7A66', light: '#B8FFF0' },
  { name: 'AI', color: COLORS.ai, dark: '#9A3D16', light: '#FFD2B8' },
];

// Hard caps so particle / trail arrays can never grow without bound.
export const MAX_PARTICLES = 300;
export const MAX_TRAIL = 120;

export const DIFFICULTIES = {
  easy: { label: 'Easy', angleErr: 0.030, powerErr: 0.090, takeout: 0, guard: 0, auroraComp: 0, sweepChance: 0.15 },
  medium: { label: 'Medium', angleErr: 0.010, powerErr: 0.045, takeout: 0.62, guard: 0.30, auroraComp: 0.6, sweepChance: 0.45 },
  hard: { label: 'Hard', angleErr: 0.005, powerErr: 0.025, takeout: 0.9, guard: 0.45, auroraComp: 1, sweepChance: 0.7 },
};

export const FONT = '"Segoe UI", system-ui, -apple-system, Roboto, Helvetica, Arial, "PingFang SC", "Microsoft YaHei", sans-serif';
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
