// Match rules, stone physics and the AI opponent. No DOM or drawing here:
// the caller advances the world with step(dt, { sweep }) and renders state.
import { BACK_X, ENDS, FRICTION, HACK, HOG_X, HOUSE, ICE, STONES_PER_END, STONE_R, TEAMS, clamp, dist } from './config.js';

export const EVENT_THROW = 1;
export const EVENT_HIT = 2;
export const EVENT_END = 4;

export function computeScore(list) {
  const live = list
    .filter((s) => !s.out && dist(s.x, s.y, HOUSE.x, HOUSE.y) <= HOUSE.r[0] + STONE_R)
    .map((s) => ({ team: s.team, d: dist(s.x, s.y, HOUSE.x, HOUSE.y) }))
    .sort((a, b) => a.d - b.d);
  if (!live.length) return { team: -1, points: 0 };
  const t = live[0].team;
  let points = 0;
  for (const s of live) {
    if (s.team === t) points += 1;
    else break;
  }
  return { team: t, points };
}

export function createWorld(random, { demo = false } = {}) {
  const state = {
    stones: [], particles: [], trail: [],
    phase: 'aim', // aim | aiAim | sliding | pause | endScore | gameOver
    end: 1, thrown: [0, 0], score: [0, 0], endScores: [],
    turn: 0, hammer: 1,
    aimAngle: 0, power: 24, spin: 1, charging: false, chargeDir: 1,
    active: null, aiTimer: 0, aiPlan: null, aiSweepAt: -1, aiSweepUntil: -1,
    banner: '', bannerSub: '', bannerUntil: 0,
    msg: '', sweepOn: false, sweepHeat: 0,
    time: 0, shake: 0, pauseTimer: 0, endTimer: 0, lastHit: 0,
    rewardFx: null, // { type: 'gold' | 'red' | 'victory', started: number, duration: number }
  };

  const gauss = () => (random() + random() + random() - 1.5) / 1.5;

  function triggerRewardFx(type, duration = 1.4) {
    state.rewardFx = { type, started: state.time, duration };
  }

  function spawnIce(x, y) {
    state.particles.push({ x, y, vx: random() * 70 - 35, vy: random() * 70 - 35, life: 0.5 + random() * 0.4 });
  }

  function planAI(team) {
    const foe = 1 - team;
    const inHouse = state.stones.filter((s) => !s.out && dist(s.x, s.y, HOUSE.x, HOUSE.y) < HOUSE.r[0] + STONE_R);
    const foeStones = inHouse.filter((s) => s.team === foe)
      .sort((a, b) => dist(a.x, a.y, HOUSE.x, HOUSE.y) - dist(b.x, b.y, HOUSE.x, HOUSE.y));
    const myStones = inHouse.filter((s) => s.team === team);
    let tx = HOUSE.x, ty = HOUSE.y, kind = 'draw';
    const lastStone = state.thrown[team] === STONES_PER_END - 1;
    if (foeStones.length && (!myStones.length || dist(foeStones[0].x, foeStones[0].y, HOUSE.x, HOUSE.y) < 70) && random() < 0.78) {
      tx = foeStones[0].x; ty = foeStones[0].y; kind = 'takeout';
    } else if (myStones.length && state.score[team] >= state.score[foe] && random() < 0.4 && !lastStone) {
      tx = HOUSE.x - 215; ty = HOUSE.y + (random() < 0.5 ? -46 : 46); kind = 'guard';
    } else {
      tx = HOUSE.x + (random() * 70 - 35); ty = HOUSE.y + (random() * 90 - 45); kind = 'draw';
    }
    const d = dist(HACK.x, HACK.y, tx, ty);
    let speed = Math.sqrt(2 * FRICTION * d);
    if (kind === 'takeout') speed *= 1.28;
    if (kind === 'guard') speed *= 0.97;
    const spin = random() < 0.5 ? -1 : 1;
    const drift = spin * 14 * (d / 900); // compensate expected curl
    const angle = Math.atan2(ty - drift - HACK.y, tx - HACK.x) + gauss() * 0.0075;
    const power = clamp((speed * (1 + gauss() * 0.035) - 235) / 4.35, 4, 100);
    return { angle, power, spin, kind };
  }

  function throwStone(team, angle, power, spin) {
    const speed = 235 + power * 4.35;
    const s = {
      team, x: HACK.x, y: HACK.y,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      spin, rot: random() * 6.28, out: false, hitSomething: false,
    };
    state.stones.push(s);
    state.thrown[team] += 1;
    state.active = s;
    state.trail = [];
    state.phase = 'sliding';
    state.msg = team === 0 && !demo ? 'Stone away! Hold S / mouse to sweep.' : `${TEAMS[team].name} delivers…`;
    return EVENT_THROW;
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
      const fric = FRICTION * (sweeping ? 0.52 : 1);
      // Curl: lateral acceleration that grows as the stone slows.
      const curlA = s.spin * 7.5 * (1.25 - sp / 620) * (sweeping ? 0.55 : 1);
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
        state.trail.push({ x: s.x, y: s.y, a: 0.5 });
        if (state.trail.length > 90) state.trail.shift();
      }
      if (sweeping && random() < 0.7) spawnIce(s.x + random() * 30 - 15, s.y + random() * 30 - 15);
      if (s.y < ICE.y + STONE_R) { s.y = ICE.y + STONE_R; s.vy = Math.abs(s.vy) * 0.45; }
      if (s.y > ICE.y + ICE.h - STONE_R) { s.y = ICE.y + ICE.h - STONE_R; s.vy = -Math.abs(s.vy) * 0.45; }
      if (s.x > BACK_X + STONE_R || s.x < ICE.x - 10) {
        s.out = true; s.vx = 0; s.vy = 0;
        if (s.team === 0 && !demo) triggerRewardFx('red');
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
    state.endScores.push([r.team === 0 ? r.points : 0, r.team === 1 ? r.points : 0]);
    if (r.team >= 0) state.score[r.team] += r.points;
    if (r.team === -1) {
      state.banner = 'BLANK END';
      state.bannerSub = 'No stones in the house — nobody scores.';
    } else {
      state.banner = `${TEAMS[r.team].name} SCORE${r.team === 0 ? '' : 'S'} ${r.points}`;
      state.bannerSub = `End ${state.end} complete.  Match score — YOU ${state.score[0]} : ${state.score[1]} AI`;
    }
    if (state.end >= ENDS) {
      state.phase = 'gameOver';
      state.banner = state.score[0] > state.score[1] ? '🏆 VICTORY!'
        : state.score[0] < state.score[1] ? 'AI WINS THE CUP' : '🤝 A DRAWN MATCH';
      state.bannerSub = `Final score — YOU ${state.score[0]} : ${state.score[1]} AI · Press R or Restart to play again.`;
      state.msg = 'Match over.';
      if (state.score[0] > state.score[1] && !demo) triggerRewardFx('victory', 3.2);
    } else {
      state.phase = 'endScore';
      state.hammer = r.team === -1 ? state.hammer : 1 - r.team; // loser of the end gets hammer
      state.msg = `End complete — click or press Space for end ${state.end + 1}.`;
      state.endTimer = demo ? 1.4 : Infinity;
    }
    return EVENT_END;
  }

  function beginTurn() {
    state.active = null;
    state.sweepOn = false;
    state.sweepHeat = 0;
    state.aiSweepAt = -1;
    if (state.thrown[0] >= STONES_PER_END && state.thrown[1] >= STONES_PER_END) return scoreEnd();
    if (demo || state.turn === 1) {
      state.phase = 'aiAim';
      state.aiTimer = 0;
      state.aiPlan = planAI(state.turn);
      state.msg = `${TEAMS[state.turn].name} is lining up the shot…`;
    } else {
      state.phase = 'aim';
      state.aimAngle = 0;
      state.power = 24;
      state.spin = 1;
      state.charging = false;
      state.msg = 'Your stone — aim with the mouse, hold to charge, release to throw.';
    }
    return 0;
  }

  function startEnd() {
    state.stones = [];
    state.trail = [];
    state.thrown = [0, 0];
    state.turn = 1 - state.hammer; // non-hammer throws first
    state.banner = `END ${state.end} OF ${ENDS}`;
    state.bannerSub = state.hammer === 0 ? 'You have the hammer (last stone).' : 'AI has the hammer (last stone).';
    state.bannerUntil = state.time + 2.4;
    return beginTurn();
  }

  function newMatch() {
    state.particles = [];
    state.end = 1;
    state.score = [0, 0];
    state.endScores = [];
    state.hammer = 1;
    return startEnd();
  }

  function nextEnd() {
    if (state.phase !== 'endScore') return 0;
    state.end += 1;
    return startEnd();
  }

  function settleTurn() {
    // Simplified hog-line rule: a delivered stone stopping short of the hog
    // line without touching anything is removed.
    if (state.active && !state.active.out && state.active.x < HOG_X && !state.active.hitSomething) {
      state.active.out = true;
      state.msg = 'Short of the hog line — stone removed.';
      if (state.active.team === 0 && !demo) triggerRewardFx('red');
    } else if (state.active && state.active.team === 0 && !state.active.out && !demo
      && dist(state.active.x, state.active.y, HOUSE.x, HOUSE.y) <= HOUSE.r[3] + STONE_R) {
      triggerRewardFx('gold', 1.8);
      state.msg = '🎯 ON THE BUTTON! Perfect centre stone!';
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
    if (state.charging && state.phase === 'aim') {
      state.power += state.chargeDir * dt * 30;
      if (state.power >= 100) { state.power = 100; state.chargeDir = -1; }
      if (state.power <= 2) { state.power = 2; state.chargeDir = 1; }
    }
    if (state.phase === 'sliding' && state.active && state.active.team === 0 && !demo) {
      state.sweepOn = Boolean(controls.sweep);
    }
    if (state.phase === 'aiAim') {
      state.aiTimer += dt;
      if (state.aiTimer > (demo ? 0.55 : 1.05)) {
        events |= throwStone(state.turn, state.aiPlan.angle, state.aiPlan.power, state.aiPlan.spin);
        if (random() < 0.55) {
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

  // Ghost-stone simulation for the aim guide (no collisions).
  function predictedPath() {
    let x = HACK.x, y = HACK.y;
    const speed = 235 + state.power * 4.35;
    let vx = Math.cos(state.aimAngle) * speed, vy = Math.sin(state.aimAngle) * speed;
    const pts = [];
    const dt = 1 / 30;
    for (let i = 0; i < 150; i += 1) {
      const sp = Math.hypot(vx, vy);
      if (sp < 6) break;
      const curlA = state.spin * 7.5 * (1.25 - sp / 620);
      vx += (-vy / sp) * curlA * dt;
      vy += (vx / sp) * curlA * dt;
      const nsp = Math.max(0, sp - FRICTION * dt), k = nsp / Math.hypot(vx, vy);
      vx *= k; vy *= k;
      x += vx * dt; y += vy * dt;
      if (i % 4 === 0) pts.push({ x, y });
      if (x > BACK_X) break;
    }
    return pts;
  }

  newMatch();
  return { state, newMatch, nextEnd, throwStone, planAI, step, stepPhysics, predictedPath };
}
