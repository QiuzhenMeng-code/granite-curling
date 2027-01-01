// Boot and the one loop. ?seed=N fixes the AI's randomness. ?demo=1 runs an
// AI-vs-AI match. ?shot=match|sweep|end stages a screenshot scene, paints it
// twice and sets window.__shotReady. ?test=1 runs the logic self-test.
import { FRICTION, HACK, HOUSE } from './config.js';
import { createRandom } from './random.js';
import { EVENT_HIT, EVENT_THROW, computeScore, createWorld } from './world.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const demo = params.has('demo');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed), { demo });
const renderer = createRenderer(canvas);
const state = world.state;

// Tiny optional sound; created only after a user gesture.
let audioCtx = null;
function audio() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* no sound */ }
  }
  return audioCtx;
}
function blip(freq, dur, type, gain) {
  const ac = audio();
  if (!ac || demo || shot) return;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  o.connect(g).connect(ac.destination);
  o.start();
  o.stop(ac.currentTime + dur);
}

function announce() {
  status.textContent = `${state.msg} End ${state.end}. Score YOU ${state.score[0]}, AI ${state.score[1]}.`;
}

function runShot(name) {
  stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(state, state.phase === 'aim' ? world.predictedPath() : []);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let sweepFromPress = false;
  const input = createInput(canvas, renderer, world, {
    onPress() {
      audio();
      if (state.phase === 'aim') { state.charging = true; state.chargeDir = 1; }
      else if (state.phase === 'sliding' && state.active && state.active.team === 0) sweepFromPress = true;
      else if (state.phase === 'endScore') world.nextEnd();
      else if (state.phase === 'gameOver') world.newMatch();
    },
    onRelease() {
      if (state.phase === 'aim' && state.charging) {
        state.charging = false;
        world.throwStone(0, state.aimAngle, state.power, state.spin);
        blip(220, 0.08, 'sine', 0.05);
      }
      sweepFromPress = false;
    },
    onRestart() { world.newMatch(); },
  });

  let last = performance.now();
  function frame(now) {
    let dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    if (demo) dt *= 2.1;
    const events = world.step(dt, { sweep: input.sweep || sweepFromPress });
    if (events & EVENT_THROW) blip(220, 0.08, 'sine', 0.05);
    if (events & EVENT_HIT) {
      blip(1400 + Math.random() * 600, 0.07, 'triangle', 0.12 * state.lastHit);
      blip(320, 0.1, 'sine', 0.1 * state.lastHit);
    }
    renderer.draw(state, state.phase === 'aim' ? world.predictedPath() : []);
    announce();
    requestAnimationFrame(frame);
  }
  announce();
  requestAnimationFrame(frame);
}

function runTests() {
  const out = [];
  const ok = (name, cond) => out.push(`${cond ? 'PASS' : 'FAIL'} ${name}`);
  const mk = (team, x, y) => ({ team, x, y, out: false });
  let r = computeScore([mk(0, HOUSE.x + 10, HOUSE.y), mk(0, HOUSE.x + 40, HOUSE.y), mk(1, HOUSE.x + 90, HOUSE.y)]);
  ok('score red=2', r.team === 0 && r.points === 2);
  r = computeScore([mk(0, HOUSE.x + 400, HOUSE.y)]);
  ok('blank when none in house', r.team === -1 && r.points === 0);

  const w = createWorld(createRandom(42));
  w.state.stones = [{
    team: 0, x: HACK.x, y: HACK.y,
    vx: Math.sqrt(2 * FRICTION * (HOUSE.x - HACK.x)), vy: 0,
    spin: 0, rot: 0, out: false, hitSomething: false,
  }];
  w.state.active = w.state.stones[0];
  for (let i = 0; i < 60 * 20; i += 1) w.stepPhysics(1 / 60);
  ok('draw stops in house', Math.hypot(w.state.stones[0].x - HOUSE.x, w.state.stones[0].y - HOUSE.y) < HOUSE.r[0]);

  w.state.stones = [
    { team: 0, x: 600, y: 346, vx: 300, vy: 0, spin: 0, rot: 0, out: false },
    { team: 1, x: 700, y: 346, vx: 0, vy: 0, spin: 0, rot: 0, out: false },
  ];
  w.state.active = w.state.stones[0];
  for (let i = 0; i < 60 * 3; i += 1) w.stepPhysics(1 / 60);
  ok('takeout moves target', w.state.stones[1].x > 730);
  ok('shooter slows after hit', Math.abs(w.state.stones[0].vx) < 160);

  w.state.stones = [];
  w.state.thrown = [0, 0];
  const p = w.planAI(1);
  ok('AI plan in range', p.power > 0 && p.power <= 100 && Math.abs(p.angle) < 0.4);

  // A full AI-vs-AI match reaches game over.
  const demoWorld = createWorld(createRandom(7), { demo: true });
  let guard = 0;
  while (demoWorld.state.phase !== 'gameOver' && guard < 60 * 600) {
    demoWorld.step(1 / 60, {});
    guard += 1;
  }
  ok('demo match completes', demoWorld.state.phase === 'gameOver');

  status.textContent = out.join('\n');
  document.title = `TESTS:${out.filter((l) => l.startsWith('PASS')).length}/${out.length}`;
  window.__testResults = out;
}

if (shot) runShot(shot);
else {
  runGame();
  if (params.has('test')) runTests();
}
