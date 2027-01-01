// Aurora Curling boot and the one loop. ?seed=N fixes randomness.
// ?demo=1 runs an AI-vs-AI match. ?shot=match|sweep|end stages a screenshot
// scene, paints it twice and sets window.__shotReady. ?test=1 self-test.
import { FRICTION, HACK, HOUSE } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_END, EVENT_HIT, EVENT_SCORE, EVENT_THROW, auroraAt, computeScore,
  createWorld, curlAccel, dragToShot,
} from './world.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const demo = params.has('demo');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const world = createWorld(createRandom(seed), { demo });
const renderer = createRenderer(canvas);
const state = world.state;
if (shot || demo) document.body.classList.add('no-ui');

// --- Sound: all WebAudio synthesis, no external files ----------------------
let audioCtx = null;
let muted = false;
function audio() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* no sound */ }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
function tone(freq, dur, type, gain, delay = 0, slideTo = null) {
  const ac = audio();
  if (!ac || muted || demo || shot) return;
  const t0 = ac.currentTime + delay;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ac.destination);
  o.start(t0);
  o.stop(t0 + dur);
}
function noise(dur, gain, filterType, freq, delay = 0) {
  const ac = audio();
  if (!ac || muted || demo || shot) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}
const sfx = {
  throwStone() { noise(0.7, 0.10, 'lowpass', 420); tone(160, 0.5, 'sine', 0.05, 0, 80); },
  hit(v) { tone(1500 + Math.random() * 500, 0.07, 'triangle', 0.10 * v); tone(340, 0.1, 'sine', 0.08 * v); },
  sweep() { noise(0.28, 0.07, 'bandpass', 2600); },
  score() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'sine', 0.08, i * 0.11)); },
  victory() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.09, i * 0.16)); },
  defeat() { [392, 330, 262].forEach((f, i) => tone(f, 0.32, 'sine', 0.07, i * 0.18)); },
};

function announce() {
  statusEl.textContent = `${state.msg} End ${state.end}. Score YOU ${state.score[0]}, AI ${state.score[1]}.`;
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
  const menuEl = document.getElementById('menu');
  const howEl = document.getElementById('howto');
  const actionBtn = document.getElementById('btnAction');
  const muteBtn = document.getElementById('btnMute');
  const restartBtn = document.getElementById('btnRestart');
  let chosenDifficulty = 'medium';
  let lastPhase = '';

  document.querySelectorAll('[data-diff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio();
      chosenDifficulty = btn.dataset.diff;
      document.querySelectorAll('[data-diff]').forEach((b) => b.classList.toggle('selected', b === btn));
    });
  });
  document.getElementById('btnStart').addEventListener('click', () => {
    audio();
    menuEl.classList.add('hidden');
    howEl.classList.add('hidden');
    world.startMatch(chosenDifficulty);
  });
  document.getElementById('btnHow').addEventListener('click', () => {
    audio();
    menuEl.classList.add('hidden');
    howEl.classList.remove('hidden');
  });
  document.getElementById('btnBack').addEventListener('click', () => {
    howEl.classList.add('hidden');
    menuEl.classList.remove('hidden');
  });
  actionBtn.addEventListener('click', () => {
    audio();
    if (state.phase === 'endScore') world.nextEnd();
    else if (state.phase === 'gameOver') world.startMatch(chosenDifficulty);
  });
  muteBtn.addEventListener('click', () => {
    muted = !muted;
    muteBtn.textContent = muted ? '🔇' : '🔊';
    muteBtn.title = muted ? 'Unmute 取消静音' : 'Mute 静音';
  });
  restartBtn.addEventListener('click', () => {
    audio();
    if (state.phase === 'menu') return;
    world.startMatch(chosenDifficulty);
  });
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'm') muteBtn.click();
    if (e.key.toLowerCase() === 'r' && state.phase !== 'menu') world.startMatch(chosenDifficulty);
    if (e.key === ' ' && state.phase === 'menu') document.getElementById('btnStart').click();
  });

  createInput(canvas, renderer, world, {
    onAnyGesture() { audio(); },
    onThrow(angle, power, spin) {
      world.throwStone(0, angle, power, spin);
      sfx.throwStone();
    },
    onSweep() {
      if (world.sweepPulse()) sfx.sweep();
    },
  });

  function syncUi() {
    if (state.phase === lastPhase) return;
    lastPhase = state.phase;
    if (state.phase === 'endScore') {
      actionBtn.textContent = 'Next end 下一局 ▶';
      actionBtn.classList.remove('hidden');
    } else if (state.phase === 'gameOver') {
      actionBtn.textContent = 'Play again 再来一局 ▶';
      actionBtn.classList.remove('hidden');
    } else {
      actionBtn.classList.add('hidden');
    }
    const spinL = document.getElementById('btnSpinL');
    const spinR = document.getElementById('btnSpinR');
    if (spinL && spinR) {
      spinL.classList.toggle('selected', state.spin < 0);
      spinR.classList.toggle('selected', state.spin > 0);
    }
  }

  let last = performance.now();
  function frame(now) {
    let dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    if (demo) dt *= 2.1;
    const prevPhase = state.phase;
    const events = world.step(dt, {});
    if (events & EVENT_THROW) sfx.throwStone();
    if (events & EVENT_HIT) sfx.hit(state.lastHit);
    if (events & EVENT_END) {
      if (state.phase === 'gameOver') {
        if (state.score[0] > state.score[1]) sfx.victory();
        else if (state.score[0] < state.score[1]) sfx.defeat();
      } else if (events & EVENT_SCORE) sfx.score();
    }
    if (prevPhase !== state.phase) syncUi();
    // Keep spin button highlight fresh even within a phase.
    const spinL = document.getElementById('btnSpinL');
    const spinR = document.getElementById('btnSpinR');
    if (spinL && spinR) {
      spinL.classList.toggle('selected', state.spin < 0);
      spinR.classList.toggle('selected', state.spin > 0);
    }
    renderer.draw(state, state.phase === 'aim' ? world.predictedPath() : []);
    announce();
    requestAnimationFrame(frame);
  }
  if (demo) {
    menuEl.classList.add('hidden');
  }
  announce();
  requestAnimationFrame(frame);
}

function runTests() {
  const out = [];
  const ok = (name, cond) => out.push(`${cond ? 'PASS' : 'FAIL'} ${name}`);
  const mk = (team, x, y) => ({ team, x, y, out: false });
  let r = computeScore([mk(0, HOUSE.x + 10, HOUSE.y), mk(0, HOUSE.x + 40, HOUSE.y), mk(1, HOUSE.x + 90, HOUSE.y)]);
  ok('score you=2', r.team === 0 && r.points === 2);
  r = computeScore([mk(0, HOUSE.x + 400, HOUSE.y)]);
  ok('blank when none in house', r.team === -1 && r.points === 0);
  r = computeScore([mk(1, HOUSE.x + 5, HOUSE.y), mk(0, HOUSE.x + 30, HOUSE.y), mk(0, HOUSE.x + 40, HOUSE.y)]);
  ok('only closer-than-opponent stones count', r.team === 1 && r.points === 1);

  // Aurora: deterministic band, core reverses curl sign, edge strengthens it.
  const aurora = { phase: 0.3 };
  const center = auroraAt(0, 10, aurora).center;
  ok('aurora core intensity 1', auroraAt(center, 10, aurora).intensity === 1);
  ok('aurora far away intensity 0', auroraAt(center + 600, 10, aurora).intensity === 0);
  ok('aurora moves right', auroraAt(0, 20, aurora).center > auroraAt(0, 10, aurora).center);
  ok('curl normal outside aurora', curlAccel(1, 200, 0, false) > 0);
  ok('curl stronger at aurora edge', curlAccel(1, 200, 0.4, false) > curlAccel(1, 200, 0, false));
  ok('curl reversed in aurora core', curlAccel(1, 200, 1, false) < 0);
  ok('curl reversed for ccw too', curlAccel(-1, 200, 1, false) > 0);

  // Drag mapping: pull back-left = throw right; distance = power.
  let shotDrag = dragToShot(-160, 0);
  ok('drag back throws forward', Math.abs(shotDrag.angle) < 0.01 && shotDrag.valid);
  ok('drag distance is power', dragToShot(-230, 0).power > 95 && dragToShot(-60, 0).power < 30);
  ok('tiny drag is not a throw', !dragToShot(-10, 4).valid);
  ok('drag down-left throws up-right', dragToShot(-120, 60).angle < -0.3);

  const w = createWorld(createRandom(42));
  w.startMatch('medium');
  w.state.stones = [{
    team: 0, x: HACK.x, y: HACK.y,
    vx: Math.sqrt(2 * FRICTION * (HOUSE.x - HACK.x)), vy: 0,
    spin: 0, rot: 0, out: false, hitSomething: false,
  }];
  w.state.active = w.state.stones[0];
  w.state.aurora = { phase: 0 }; // band far left at t=0..20 moving right slowly
  for (let i = 0; i < 60 * 20; i += 1) { w.state.time += 1 / 60; w.stepPhysics(1 / 60); }
  ok('draw stops near house', Math.hypot(w.state.stones[0].x - HOUSE.x, w.state.stones[0].y - HOUSE.y) < HOUSE.r[0] + 60);

  w.state.stones = [
    { team: 0, x: 600, y: 346, vx: 300, vy: 0, spin: 0, rot: 0, out: false },
    { team: 1, x: 700, y: 346, vx: 0, vy: 0, spin: 0, rot: 0, out: false },
  ];
  w.state.active = w.state.stones[0];
  for (let i = 0; i < 60 * 3; i += 1) w.stepPhysics(1 / 60);
  ok('takeout moves target', w.state.stones[1].x > 730);
  ok('shooter slows after hit', Math.abs(w.state.stones[0].vx) < 160);

  for (const diff of ['easy', 'medium', 'hard']) {
    const dw = createWorld(createRandom(11), { difficulty: diff });
    dw.startMatch(diff);
    dw.state.stones = [];
    dw.state.thrown = [0, 0];
    const p = dw.planAI(1);
    ok(`AI ${diff} plan in range`, p.power > 0 && p.power <= 100 && Math.abs(p.angle) < 0.4);
  }

  // Sweep pulse costs stamina and only works while sliding.
  const sw = createWorld(createRandom(3));
  sw.startMatch('medium');
  ok('sweep rejected while aiming', sw.sweepPulse() === false);
  sw.throwStone(0, 0, 30, 1);
  const before = sw.state.stamina;
  ok('sweep pulse applies while sliding', sw.sweepPulse() === true && sw.state.stamina === before - 8);

  const demoWorld = createWorld(createRandom(7), { demo: true });
  let guard = 0;
  while (demoWorld.state.phase !== 'gameOver' && guard < 60 * 600) {
    demoWorld.step(1 / 60, {});
    guard += 1;
  }
  ok('demo match completes', demoWorld.state.phase === 'gameOver');

  statusEl.textContent = out.join('\n');
  document.title = `TESTS:${out.filter((l) => l.startsWith('PASS')).length}/${out.length}`;
  window.__testResults = out;
}

if (shot) runShot(shot);
else {
  runGame();
  if (params.has('test')) runTests();
}
