// Aurora Curling match rules, stone physics, aurora mechanism and AI.
// No DOM or drawing here: the caller advances the world with
// step(dt, { sweep }) and renders state.
import {
  AURORA_CORE, AURORA_EDGE, AURORA_SPAN, AURORA_SPEED, BACK_X, DIFFICULTIES,
  ENDS, FRICTION, HACK, HOG_X, HOUSE, ICE, MAX_PARTICLES, MAX_TRAIL,
  STONES_PER_END, STONE_R, TEAMS, clamp, dist,
} from './config.js';

export const EVENT_THROW = 1;
export const EVENT_HIT = 2;
export const EVENT_END = 4;
export const EVENT_SCORE = 8;
export const EVENT_AURORA_CORE = 16;

const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// --- Aurora ---------------------------------------------------------------
// The band centre is a pure function of time and the end's random phase:
// it sweeps left -> right at a constant speed and wraps. Nothing is random
// during play, so the player can watch it coming, wait for it, or use it.
export function auroraCenterX(time, aurora) {
  const travelled = time * AURORA_SPEED + (aurora ? aurora.phase * AURORA_SPAN : 0);
  return -220 + (travelled % AURORA_SPAN);
}

// Intensity 0..1 of the aurora at ice position x and time t.
// 1 inside the core, fading to 0 at the edge.
export function auroraAt(x, time, aurora) {
  const center = auroraCenterX(time, aurora);
  const d = Math.abs(x - center);
  let intensity = 0;
  if (d <= AURORA_CORE) intensity = 1;
  else if (d < AURORA_EDGE) {
    const t = (d - AURORA_CORE) / (AURORA_EDGE - AURORA_CORE);
    intensity = 0.5 + 0.5 * Math.cos(t * Math.PI);
  }
  return { intensity, core: intensity > 0.85, center };
}

// Lateral curl acceleration. Outside the aurora this is the normal curl.
// Inside the band the curl grows stronger, and in the core it gradually
// reverses sign — deterministic, observable, predictable.
export function curlAccel(spin, speed, intensity, sweeping) {
  const base = spin * 7.5 * (1.25 - speed / 620);
  const stronger = 1 + 0.9 * intensity;
  const signFactor = 1 - 2 * smoothstep(0.55, 0.85, intensity);
  return base * stronger * signFactor * (sweeping ? 0.55 : 1);
}

// Friction under aurora light: the stone runs a little freer (slightly
// faster / farther), and sweeping reduces deceleration further.
export function frictionAt(intensity, sweeping) {
  return FRICTION * (1 - 0.35 * intensity) * (sweeping ? 0.52 : 1);
}

// --- Drag (slingshot) mapping ---------------------------------------------
// Pull back from where you touched: launch direction is opposite the drag,
// drag distance is power. Pure function so it can be unit-tested.
export const DRAG_MIN = 26;    // logical px before a release counts as a throw
export const DRAG_MAX = 230;   // logical px for full power
export function dragToShot(dx, dy) {
  const distance = Math.hypot(dx, dy);
  const angle = clamp(Math.atan2(-dy, -dx), -0.38, 0.38);
  const power = clamp(((distance - 14) / (DRAG_MAX - 14)) * 100, 0, 100);
  return { angle, power, distance, valid: distance >= DRAG_MIN };
}

// Push with a hard cap: oldest items are dropped, arrays never grow forever.
export function pushCapped(arr, item, max) {
  arr.push(item);
  if (arr.length > max) arr.splice(0, arr.length - max);
  return arr;
}

// A stone counts as in the house when its disc edge touches the outer ring:
// centre distance <= house radius + stone radius. (Who is closer is still
// compared by centre distance.) Single definition used by scoring, AI
// stone selection and rendering highlights.
export function inHouseStone(s) {
  return !s.out && dist(s.x, s.y, HOUSE.x, HOUSE.y) <= HOUSE.r[0] + STONE_R;
}

export function scoringStones(list) {
  const live = list
    .filter(inHouseStone)
    .sort((a, b) => dist(a.x, a.y, HOUSE.x, HOUSE.y) - dist(b.x, b.y, HOUSE.x, HOUSE.y));
  if (!live.length) return [];
  const t = live[0].team;
  const out = [];
  for (const s of live) {
    if (s.team === t) out.push(s);
    else break;
  }
  return out;
}

export function computeScore(list) {
  const stones = scoringStones(list);
  if (!stones.length) return { team: -1, points: 0 };
  return { team: stones[0].team, points: stones.length };
}

export function createWorld(random, { demo = false, difficulty = 'medium' } = {}) {
  const state = {
    stones: [], particles: [], trail: [],
    phase: 'menu', // menu | aim | aiAim | sliding | pause | endScore | gameOver
    mode: 'match', // match | practice
    extraEnd: false, // true while a tied match is in extra-end territory
    auroraWarnUntil: 0, // AURORA CORE warning banner visible until this time
    end: 1, thrown: [0, 0], score: [0, 0], endScores: [],
    turn: 0, hammer: 1,
    difficulty: DIFFICULTIES[difficulty] ? difficulty : 'medium',
    aimAngle: 0, power: 26, spin: 1,
    dragging: false, dragDx: 0, dragDy: 0, dragValid: false,
    active: null, aiTimer: 0, aiPlan: null, aiSweepAt: -1, aiSweepUntil: -1,
    banner: '', bannerSub: '', bannerUntil: 0,
    msg: '', sweepOn: false, sweepHeat: 0, sweepUntil: -1,
    stamina: 100,
    aurora: { phase: random() },
    lastScore: { team: -1, points: 0 },
    time: 0, shake: 0, pauseTimer: 0, endTimer: 0, lastHit: 0,
    rewardFx: null, // { type: 'gold' | 'red' | 'victory', started, duration }
  };

  const gauss = () => (random() + random() + random() - 1.5) / 1.5;

  function triggerRewardFx(type, duration = 1.4) {
    state.rewardFx = { type, started: state.time, duration };
  }

  function spawnIce(x, y) {
    pushCapped(state.particles,
      { x, y, vx: random() * 70 - 35, vy: random() * 70 - 35, life: 0.5 + random() * 0.4 },
      MAX_PARTICLES);
  }

  function planAI(team) {
    const cfg = DIFFICULTIES[demo ? 'medium' : state.difficulty];
    const foe = 1 - team;
    const inHouse = state.stones.filter(inHouseStone);
    const foeStones = inHouse.filter((s) => s.team === foe)
      .sort((a, b) => dist(a.x, a.y, HOUSE.x, HOUSE.y) - dist(b.x, b.y, HOUSE.x, HOUSE.y));
    const myStones = inHouse.filter((s) => s.team === team);
    let tx = HOUSE.x, ty = HOUSE.y, kind = 'draw';
    const lastStone = state.thrown[team] === STONES_PER_END - 1;
    if (cfg.takeout > 0 && foeStones.length
      && (!myStones.length || dist(foeStones[0].x, foeStones[0].y, HOUSE.x, HOUSE.y) < 80)
      && random() < cfg.takeout) {
      tx = foeStones[0].x; ty = foeStones[0].y; kind = 'takeout';
    } else if (cfg.guard > 0 && myStones.length && state.score[team] >= state.score[foe]
      && random() < cfg.guard && !lastStone) {
      tx = HOUSE.x - 215; ty = HOUSE.y + (random() < 0.5 ? -46 : 46); kind = 'guard';
    } else {
      const spread = state.difficulty === 'easy' && !demo ? 130 : 70;
      tx = HOUSE.x + (random() * spread - spread / 2);
      ty = HOUSE.y + (random() * spread * 1.3 - spread * 0.65);
      kind = 'draw';
    }
    const d = dist(HACK.x, HACK.y, tx, ty);
    let speed = Math.sqrt(2 * FRICTION * d);
    if (kind === 'takeout') speed *= 1.28;
    if (kind === 'guard') speed *= 0.97;
    const spin = random() < 0.5 ? -1 : 1;
    // Compensate expected curl; medium/hard also compensate the aurora that
    // will cover the house when the stone arrives (~3.5 s from now).
    let drift = spin * 14 * (d / 900);
    if (cfg.auroraComp > 0) {
      const aur = auroraAt(tx, state.time + 3.5, state.aurora);
      const signFactor = 1 - 2 * smoothstep(0.55, 0.85, aur.intensity);
      drift *= (1 + 0.9 * aur.intensity) * signFactor * cfg.auroraComp
        + (1 - cfg.auroraComp);
      speed *= 1 - 0.10 * aur.intensity * cfg.auroraComp;
    }
    const angle = Math.atan2(ty - drift - HACK.y, tx - HACK.x) + gauss() * cfg.angleErr;
    const power = clamp((speed * (1 + gauss() * cfg.powerErr) - 235) / 4.35, 4, 100);
    return { angle, power, spin, kind };
  }

  function throwStone(team, angle, power, spin) {
    const speed = 235 + power * 4.35;
    const s = {
      team, x: HACK.x, y: HACK.y,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      spin, rot: random() * 6.28, out: false, hitSomething: false, inAurora: 0, wasInCore: false,
    };
    state.stones.push(s);
    // Practice is unlimited: keep only the newest stones so physics stays fast.
    if (state.mode === 'practice' && state.stones.length > 24) {
      state.stones.splice(0, state.stones.length - 24);
    }
    state.thrown[team] += 1;
    state.active = s;
    state.trail = [];
    state.dragging = false;
    state.phase = 'sliding';
    state.msg = team === 0 && !demo
      ? 'Stone away · tap or hold to sweep'
      : 'AI delivers…';
    return EVENT_THROW;
  }

  // One tap of the sweep button: a short burst that lowers deceleration and
  // straightens the line, at a small stamina cost. Returns true if applied.
  function sweepPulse() {
    if (demo || state.phase !== 'sliding' || !state.active || state.active.team !== 0) return false;
    if (state.stamina < 8) return false;
    state.stamina -= 8;
    state.sweepUntil = state.time + 0.55;
    state.sweepOn = true;
    return true;
  }

  function stepPhysics(dt) {
    let anyMoving = false;
    let events = 0;
    for (const s of state.stones) {
      if (s.out) continue;
      const sp = Math.hypot(s.vx, s.vy);
      if (sp <= 0.01) continue;
      anyMoving = true;
      const sweeping = state.sweepOn && s === state.active;
      const aur = auroraAt(s.x, state.time, state.aurora);
      s.inAurora = aur.intensity;
      // Player stone entering the aurora core: one warning per entry.
      if (s.team === 0 && !demo && aur.core && !s.wasInCore) {
        state.auroraWarnUntil = state.time + 1.2;
        events |= EVENT_AURORA_CORE;
      }
      s.wasInCore = aur.core;
      const fric = frictionAt(aur.intensity, sweeping);
      const curlA = curlAccel(s.spin, sp, aur.intensity, sweeping);
      const px = -s.vy / sp, py = s.vx / sp;
      s.vx += px * curlA * dt;
      s.vy += py * curlA * dt;
      const nsp = Math.max(0, sp - fric * dt);
      if (nsp === 0) { s.vx = 0; s.vy = 0; }
      else { const k = nsp / Math.hypot(s.vx, s.vy); s.vx *= k; s.vy *= k; }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.spin * dt * 1.4;
      if (s === state.active && sp > 40) {
        pushCapped(state.trail, { x: s.x, y: s.y, a: 0.5 }, MAX_TRAIL);
      }
      if (sweeping && random() < 0.7) spawnIce(s.x + random() * 30 - 15, s.y + random() * 30 - 15);
      if (s.y < ICE.y + STONE_R) { s.y = ICE.y + STONE_R; s.vy = Math.abs(s.vy) * 0.45; }
      if (s.y > ICE.y + ICE.h - STONE_R) { s.y = ICE.y + ICE.h - STONE_R; s.vy = -Math.abs(s.vy) * 0.45; }
      if (s.x > BACK_X + STONE_R || s.x < ICE.x - 10) {
        s.out = true; s.vx = 0; s.vy = 0;
        if (s.team === 0 && !demo && state.mode !== 'practice') triggerRewardFx('red');
      }
    }
    // Equal-mass stone collisions, restitution 0.92: draws, guards and
    // take-outs all come out of this one rule.
    for (let i = 0; i < state.stones.length; i += 1) {
      for (let j = i + 1; j < state.stones.length; j += 1) {
        const a = state.stones[i], b = state.stones[j];
        if (a.out || b.out) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = STONE_R * 2;
        if (d === 0 || d >= min) continue;
        const nx = dx / d, ny = dy / d, overlap = (min - d) / 2;
        a.x -= nx * overlap; a.y -= ny * overlap;
        b.x += nx * overlap; b.y += ny * overlap;
        const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (vn < 0) {
          const imp = (-(1 + 0.92) * vn) / 2;
          a.vx -= imp * nx; a.vy -= imp * ny;
          b.vx += imp * nx; b.vy += imp * ny;
          if (state.active && (a === state.active || b === state.active)) state.active.hitSomething = true;
          if (Math.abs(vn) > 60) {
            events |= EVENT_HIT;
            state.lastHit = Math.min(1, Math.abs(vn) / 260);
            state.shake = Math.min(4, Math.abs(vn) / 90);
            for (let k = 0; k < 10; k += 1) spawnIce((a.x + b.x) / 2, (a.y + b.y) / 2);
          }
        }
      }
    }
    return { anyMoving, events };
  }

  function scoreEnd() {
    const r = computeScore(state.stones);
    state.lastScore = r;
    state.endScores.push([r.team === 0 ? r.points : 0, r.team === 1 ? r.points : 0]);
    if (r.team >= 0) state.score[r.team] += r.points;
    // Hammer for the next end: the side that did not score; on a blank end
    // the hammer stays where it was (standard blank-end rule).
    if (r.team >= 0) state.hammer = 1 - r.team;
    const tied = state.score[0] === state.score[1];
    if (state.end >= ENDS && tied) {
      // Extra end: keep playing ends until someone leads.
      state.extraEnd = true;
      state.phase = 'endScore';
      state.banner = 'Tied · Extra end';
      state.bannerSub = `Score YOU ${state.score[0]} : ${state.score[1]} AI · ${state.hammer === 0 ? 'You have the hammer 🔨' : 'AI has the hammer 🔨'}`;
      state.msg = 'Extra end ▶';
      state.endTimer = demo ? 1.4 : Infinity;
    } else if (state.end >= ENDS) {
      state.phase = 'gameOver';
      state.banner = state.score[0] > state.score[1] ? 'Victory' : 'Defeat';
      state.bannerSub = `Final score YOU ${state.score[0]} : ${state.score[1]} AI`;
      state.msg = 'Match over';
      if (state.score[0] > state.score[1] && !demo) triggerRewardFx('victory', 3.2);
    } else {
      state.phase = 'endScore';
      state.banner = r.team === -1 ? 'Blank end — no score'
        : r.team === 0 ? `You score ${r.points}` : `AI scores ${r.points}`;
      state.bannerSub = `Score YOU ${state.score[0]} : ${state.score[1]} AI`;
      state.msg = 'Next end ▶';
      state.endTimer = demo ? 1.4 : Infinity;
    }
    return EVENT_END | (r.points > 0 ? EVENT_SCORE : 0);
  }

  function beginTurn() {
    state.active = null;
    state.sweepOn = false;
    state.sweepHeat = 0;
    state.sweepUntil = -1;
    state.aiSweepAt = -1;
    state.dragging = false;
    if (state.mode === 'practice') {
      state.phase = 'aim';
      state.turn = 0;
      state.aimAngle = 0;
      state.power = 26;
      state.msg = 'Practice · pull back, release to throw';
      return 0;
    }
    if (state.thrown[0] >= STONES_PER_END && state.thrown[1] >= STONES_PER_END) return scoreEnd();
    if (demo || state.turn === 1) {
      state.phase = 'aiAim';
      state.aiTimer = 0;
      state.aiPlan = planAI(state.turn);
      state.msg = 'AI is lining up…';
    } else {
      state.phase = 'aim';
      state.aimAngle = 0;
      state.power = 26;
      state.msg = 'Pull back, release to throw · watch the aurora →';
    }
    return 0;
  }

  function startEnd() {
    state.stones = [];
    state.trail = [];
    state.thrown = [0, 0];
    state.turn = 1 - state.hammer; // non-hammer throws first
    state.aurora = { phase: random() }; // new path each end, shown in advance
    state.banner = state.end > ENDS ? 'Extra end' : `End ${state.end} of ${ENDS}`;
    state.bannerSub = state.hammer === 0 ? 'You have the hammer 🔨' : 'AI has the hammer 🔨';
    state.bannerUntil = state.time + 2.2;
    return beginTurn();
  }

  function startMatch(difficulty) {
    if (difficulty && DIFFICULTIES[difficulty]) state.difficulty = difficulty;
    state.mode = 'match';
    state.extraEnd = false;
    state.particles = [];
    state.end = 1;
    state.score = [0, 0];
    state.endScores = [];
    state.hammer = 1;
    state.stamina = 100;
    state.rewardFx = null;
    return startEnd();
  }

  // Practice: no AI, no scoring pressure, unlimited stones, aurora as usual.
  function startPractice() {
    state.mode = 'practice';
    state.extraEnd = false;
    state.particles = [];
    state.trail = [];
    state.stones = [];
    state.end = 1;
    state.score = [0, 0];
    state.endScores = [];
    state.thrown = [0, 0];
    state.turn = 0;
    state.hammer = 0;
    state.stamina = 100;
    state.rewardFx = null;
    state.aurora = { phase: random() };
    state.banner = 'Practice mode';
    state.bannerSub = 'Unlimited stones · learn to read the aurora';
    state.bannerUntil = state.time + 2.2;
    return beginTurn();
  }

  function clearPractice() {
    if (state.mode !== 'practice') return 0;
    state.stones = [];
    state.trail = [];
    state.active = null;
    state.sweepOn = false;
    state.stamina = 100;
    state.bannerUntil = -1;
    return beginTurn();
  }

  function exitToMenu() {
    state.mode = 'match';
    state.phase = 'menu';
    state.active = null;
    state.sweepOn = false;
    state.dragging = false;
    return 0;
  }

  function nextEnd() {
    if (state.phase !== 'endScore') return 0;
    state.end += 1;
    return startEnd();
  }

  function settleTurn() {
    // Simplified hog-line rule: a delivered stone stopping short of the hog
    // line without touching anything is removed.
    if (state.mode !== 'practice' && state.active && !state.active.out
      && state.active.x < HOG_X && !state.active.hitSomething) {
      state.active.out = true;
      state.msg = 'Short of the hog line — stone removed';
      if (state.active.team === 0 && !demo) triggerRewardFx('red');
    } else if (state.active && state.active.team === 0 && !state.active.out && !demo
      && dist(state.active.x, state.active.y, HOUSE.x, HOUSE.y) <= HOUSE.r[3] + STONE_R) {
      triggerRewardFx('gold', 1.8);
      state.msg = '🎯 ON THE BUTTON!';
    }
    state.active = null;
    state.sweepOn = false;
    state.turn = 1 - state.turn;
    state.phase = 'pause';
    state.pauseTimer = demo ? 0.25 : 0.65;
  }

  function step(dt, controls = {}) {
    let events = 0;
    state.time += dt;
    // Stamina slowly recovers; sweeping is paid for in pulses.
    state.stamina = clamp(state.stamina + dt * 5, 0, 100);
    if (state.phase === 'sliding' && state.active && state.active.team === 0 && !demo) {
      if (controls.sweep) sweepPulse();
      // Hold-to-sweep: continuous effect, drains stamina, stops when empty.
      let held = false;
      if (controls.sweepHeld && state.stamina > 0) {
        state.stamina = clamp(state.stamina - dt * 14, 0, 100);
        held = state.stamina > 0;
      }
      state.sweepOn = held || state.time < state.sweepUntil;
    }
    if (state.phase === 'aiAim') {
      state.aiTimer += dt;
      if (state.aiTimer > (demo ? 0.55 : 1.05)) {
        events |= throwStone(state.turn, state.aiPlan.angle, state.aiPlan.power, state.aiPlan.spin);
        const cfg = DIFFICULTIES[demo ? 'medium' : state.difficulty];
        if (random() < cfg.sweepChance) {
          state.aiSweepAt = state.time + 0.5;
          state.aiSweepUntil = state.time + 2.4;
        }
      }
    }
    if (state.aiSweepAt > 0 && state.phase === 'sliding') {
      state.sweepOn = state.time >= state.aiSweepAt && state.time < state.aiSweepUntil;
    }
    if (state.phase === 'sliding') {
      let moving = false;
      for (let i = 0; i < 3; i += 1) {
        const r = stepPhysics(dt / 3);
        moving = r.anyMoving || moving;
        events |= r.events;
      }
      state.sweepHeat = clamp(state.sweepHeat + (state.sweepOn ? dt * 1.6 : -dt * 1.2), 0, 1);
      if (!moving && state.active) settleTurn();
    }
    if (state.phase === 'pause') {
      state.pauseTimer -= dt;
      if (state.pauseTimer <= 0) events |= beginTurn();
    }
    if (state.phase === 'endScore' && demo) {
      state.endTimer -= dt;
      if (state.endTimer <= 0) events |= nextEnd();
    }
    for (const p of state.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    state.particles = state.particles.filter((p) => p.life > 0);
    for (const t of state.trail) t.a -= dt * 0.25;
    state.trail = state.trail.filter((t) => t.a > 0);
    state.shake = Math.max(0, state.shake - dt * 14);
    return events;
  }

  // Ghost-stone simulation for the aim guide (no collisions). Includes the
  // aurora effect at the times the stone would actually be there, so the
  // preview line already bends the way the real stone will.
  function predictedPath() {
    let x = HACK.x, y = HACK.y;
    const speed = 235 + state.power * 4.35;
    let vx = Math.cos(state.aimAngle) * speed, vy = Math.sin(state.aimAngle) * speed;
    const pts = [];
    const dt = 1 / 30;
    for (let i = 0; i < 180; i += 1) {
      const sp = Math.hypot(vx, vy);
      if (sp < 6) break;
      const aur = auroraAt(x, state.time + i * dt, state.aurora);
      const curlA = curlAccel(state.spin, sp, aur.intensity, false);
      vx += (-vy / sp) * curlA * dt;
      vy += (vx / sp) * curlA * dt;
      const nsp = Math.max(0, sp - frictionAt(aur.intensity, false) * dt);
      const k = nsp / Math.hypot(vx, vy);
      vx *= k; vy *= k;
      x += vx * dt; y += vy * dt;
      if (i % 4 === 0) pts.push({ x, y, aurora: aur.intensity });
      if (x > BACK_X) break;
    }
    return pts;
  }

  if (demo) startMatch();
  return {
    state, startMatch, newMatch: startMatch, startPractice, clearPractice,
    exitToMenu, nextEnd, throwStone, planAI, scoreEnd, spawnIce,
    step, stepPhysics, predictedPath, sweepPulse,
  };
}
