// Sheet geometry, match format and colours. The game is designed on a fixed
// 1280x720 logical field; the renderer scales it to the window.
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

export const TEAMS = [
  { name: 'YOU', color: '#e63946', dark: '#9d1c28', light: '#ff8fa0' },
  { name: 'AI', color: '#f4b400', dark: '#9a7200', light: '#ffd968' },
];

export const FONT = '"Segoe UI", system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif';
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
