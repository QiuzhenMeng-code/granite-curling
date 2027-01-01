// Aurora Curling boot and the one loop. ?seed=N fixes randomness.
// ?demo=1 runs an AI-vs-AI match. ?shot=match|sweep|end stages a screenshot
// scene, paints it twice and sets window.__shotReady. ?test=1 self-test.
import { FRICTION, HACK, HOUSE, MAX_PARTICLES, MAX_TRAIL, STONE_R } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_AURORA_CORE, EVENT_END, EVENT_HIT, EVENT_SCORE, EVENT_THROW,
  auroraAt, computeScore, createWorld, curlAccel, dragToShot, inHouseStone,
  pushCapped,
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
let audioUnlocked = false; // only init after a user gesture (autoplay policy)
function audio() {
  if (!audioUnlocked) return null;
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended' || audioCtx.state === 'interrupted') {
      const p = audioCtx.resume();
      if (p && p.catch) p.catch(() => { /* stay silent */ });
    }
    if (audioCtx.state === 'closed') return null;
    return audioCtx;
  } catch { return null; } // degrade silently, never throw
}
function unlockAudio() {
  audioUnlocked = true;
  audio();
}
function tone(freq, dur, type, gain, delay = 0, slideTo = null) {
  const ac = audio();
  if (!ac || muted || demo || shot) return;
  try { toneInner(ac, freq, dur, type, gain, delay, slideTo); } catch { /* silent */ }
}
function toneInner(ac, freq, dur, type, gain, delay, slideTo) {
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
  try { noiseInner(ac, dur, gain, filterType, freq, delay); } catch { /* silent */ }
}
function noiseInner(ac, dur, gain, filterType, freq, delay) {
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
  auroraCore() { tone(880, 0.18, 'sine', 0.07, 0, 1320); tone(1320, 0.22, 'sine', 0.05, 0.1, 880); },
};

function announce() {
  statusEl.textContent = state.mode === 'practice'
    ? `${state.msg} Practice mode.`
    : `${state.msg} End ${state.end}. Score YOU ${state.score[0]}, AI ${state.score[1]}.`;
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
  const guideEl = document.getElementById('guide');
  const guideStepEl = document.getElementById('guideStep');
  const guideDotsEl = document.getElementById('guideDots');
  const guideNextBtn = document.getElementById('btnGuideNext');
  const GUIDE_KEY = 'aurora-curling-guide-seen';
  const GUIDE_STEPS = [
    '① Pull back and release to throw. The farther you pull, the more power; the dashed line is your predicted route.',
    '② The aurora band sweeps the ice and changes your curl; in its core, curl reverses. Use the dashed outline to predict its position.',
    '③ While your stone slides, tap or hold to sweep — it runs farther and straighter. Watch your stamina.',
  ];
  let guideStep = -1; // -1 = guide closed
  const guideSeen = () => {
    try { return window.localStorage.getItem(GUIDE_KEY) === '1'; } catch { return false; }
  };
  const markGuideSeen = () => {
    try { window.localStorage.setItem(GUIDE_KEY, '1'); } catch { /* private mode: ignore */ }
  };
  function showGuideStep(i) {
    guideStep = i;
    guideStepEl.textContent = GUIDE_STEPS[i];
    guideDotsEl.textContent = GUIDE_STEPS.map((_, j) => (j === i ? '●' : '○')).join('');
    guideNextBtn.textContent = i === GUIDE_STEPS.length - 1 ? 'Start throwing' : 'Next';
    guideEl.classList.remove('hidden');
  }
  function closeGuide() {
    guideStep = -1;
    guideEl.classList.add('hidden');
    markGuideSeen();
  }
  guideNextBtn.addEventListener('click', () => {
    unlockAudio();
    if (guideStep >= GUIDE_STEPS.length - 1) closeGuide();
    else showGuideStep(guideStep + 1);
  });
  document.getElementById('btnGuideSkip').addEventListener('click', () => {
    unlockAudio();
    closeGuide();
  });
  const practiceBtns = [document.getElementById('btnClear'), document.getElementById('btnMenu')];
  const setPracticeUi = (on) => practiceBtns.forEach((b) => b.classList.toggle('hidden', !on));

  document.querySelectorAll('[data-diff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      unlockAudio();
      chosenDifficulty = btn.dataset.diff;
      document.querySelectorAll('[data-diff]').forEach((b) => b.classList.toggle('selected', b === btn));
    });
  });
  document.getElementById('btnStart').addEventListener('click', () => {
    unlockAudio();
    menuEl.classList.add('hidden');
    howEl.classList.add('hidden');
    setPracticeUi(false);
    world.startMatch(chosenDifficulty);
    if (!guideSeen() && !demo && !shot) showGuideStep(0);
  });
  document.getElementById('btnPractice').addEventListener('click', () => {
    unlockAudio();
    menuEl.classList.add('hidden');
    howEl.classList.add('hidden');
    setPracticeUi(true);
    world.startPractice();
  });
  document.getElementById('btnClear').addEventListener('click', () => {
    unlockAudio();
    world.clearPractice();
  });
  document.getElementById('btnMenu').addEventListener('click', () => {
    unlockAudio();
    world.exitToMenu();
    setPracticeUi(false);
    actionBtn.classList.add('hidden');
    menuEl.classList.remove('hidden');
  });
  document.getElementById('btnHow').addEventListener('click', () => {
    unlockAudio();
    menuEl.classList.add('hidden');
    howEl.classList.remove('hidden');
  });
  document.getElementById('btnBack').addEventListener('click', () => {
    howEl.classList.add('hidden');
    menuEl.classList.remove('hidden');
  });
  actionBtn.addEventListener('click', () => {
    unlockAudio();
    if (state.phase === 'endScore') world.nextEnd();
    else if (state.phase === 'gameOver') world.startMatch(chosenDifficulty);
  });
  muteBtn.addEventListener('click', () => {
    muted = !muted;
    muteBtn.textContent = muted ? '🔇' : '🔊';
    muteBtn.title = muted ? 'Unmute' : 'Mute';
  });
  restartBtn.addEventListener('click', () => {
    unlockAudio();
    if (state.phase === 'menu') return;
    if (state.mode === 'practice') world.clearPractice();
    else world.startMatch(chosenDifficulty);
  });
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'm') muteBtn.click();
    if (e.key.toLowerCase() === 'r' && state.phase !== 'menu') {
      if (state.mode === 'practice') world.clearPractice();
      else world.startMatch(chosenDifficulty);
    }
    if (e.key === ' ' && state.phase === 'menu') document.getElementById('btnStart').click();
  });

  const input = createInput(canvas, renderer, world, {
    onAnyGesture() { unlockAudio(); },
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
      actionBtn.textContent = state.extraEnd && state.end >= 3 ? 'Extra end ▶' : 'Next end ▶';
      actionBtn.classList.remove('hidden');
    } else if (state.phase === 'gameOver') {
      actionBtn.textContent = 'Play again ▶';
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
    const events = guideStep >= 0 ? 0 : world.step(dt, { sweepHeld: input.sweepHeld });
    if (events & EVENT_THROW) sfx.throwStone();
    if (events & EVENT_HIT) sfx.hit(state.lastHit);
    if (events & EVENT_AURORA_CORE) sfx.auroraCore();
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

  // Edge-touch scoring: centre outside the ring but disc edge touching counts.
  const edgeX = HOUSE.x + HOUSE.r[0] + STONE_R;
  ok('edge touching counts', inHouseStone(mk(0, edgeX, HOUSE.y))
    && computeScore([mk(0, edgeX, HOUSE.y)]).points === 1);
  ok('edge just missing does not count', !inHouseStone(mk(0, edgeX + 0.5, HOUSE.y))
    && computeScore([mk(0, edgeX + 0.5, HOUSE.y)]).team === -1);

  // Particle / trail caps.
  const capArr = [];
  for (let i = 0; i < MAX_PARTICLES + 50; i += 1) pushCapped(capArr, i, MAX_PARTICLES);
  ok('particle cap enforced', capArr.length === MAX_PARTICLES && capArr[0] === 50);
  const trailArr = [];
  for (let i = 0; i < MAX_TRAIL + 30; i += 1) pushCapped(trailArr, i, MAX_TRAIL);
  ok('trail cap enforced', trailArr.length === MAX_TRAIL);

  // Hold-to-sweep drains stamina and stops when empty.
  const hw = createWorld(createRandom(4));
  hw.startMatch('medium');
  hw.throwStone(0, 0, 40, 1);
  const stam0 = hw.state.stamina;
  for (let i = 0; i < 60; i += 1) hw.step(1 / 60, { sweepHeld: true });
  ok('hold sweep drains stamina', hw.state.stamina < stam0 - 5 && hw.state.sweepOn);
  hw.state.stamina = 0.5;
  for (let i = 0; i < 30; i += 1) hw.step(1 / 60, { sweepHeld: true });
  ok('hold sweep stops when stamina empty', hw.state.stamina <= 0.5 && !hw.state.sweepOn);

  // Tied after 3 ends -> extra end, then a decider ends the match.
  const ew = createWorld(createRandom(6));
  ew.startMatch('medium');
  ew.state.end = 3; ew.state.score = [2, 1]; ew.state.hammer = 0;
  ew.state.stones = [mk(1, HOUSE.x + 10, HOUSE.y)]; // AI scores 1 -> 2:2 tie
  ew.scoreEnd();
  ok('tie after 3 ends -> extra end', ew.state.phase === 'endScore' && ew.state.extraEnd
    && ew.state.score[0] === 2 && ew.state.score[1] === 2);
  ok('extra-end hammer to non-scorer', ew.state.hammer === 0);
  ew.nextEnd();
  ok('extra end is end 4', ew.state.end === 4);
  ew.state.stones = [mk(0, HOUSE.x + 10, HOUSE.y)]; // player scores -> decider
  ew.scoreEnd();
  ok('extra end decider ends match', ew.state.phase === 'gameOver' && ew.state.score[0] === 3);

  // Practice mode: unlimited stones, clear, exit.
  const pw2 = createWorld(createRandom(8));
  pw2.startPractice();
  ok('practice starts aiming', pw2.state.mode === 'practice' && pw2.state.phase === 'aim');
  pw2.throwStone(0, 0, 27, 1);
  let pGuard = 0;
  while (pw2.state.phase !== 'aim' && pGuard < 60 * 30) { pw2.step(1 / 60, {}); pGuard += 1; }
  ok('practice returns to aim (unlimited)', pw2.state.phase === 'aim');
  pw2.clearPractice();
  ok('practice clear empties ice', pw2.state.stones.length === 0 && pw2.state.phase === 'aim');
  pw2.exitToMenu();
  ok('practice exit to menu', pw2.state.phase === 'menu');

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
