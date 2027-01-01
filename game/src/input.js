// Pointer, touch and keyboard input. It mutates only the aim fields of the
// world state and reports presses through callbacks; rules stay in world.js.
import { HACK, clamp } from './config.js';

export function createInput(canvas, renderer, world, { onPress, onRelease, onRestart }) {
  const state = world.state;
  const keys = {};
  let sweepHeld = false;

  function aimAt(event) {
    if (state.phase !== 'aim') return;
    const p = renderer.toField(event);
    const targetAngle = clamp(Math.atan2(p.y - HACK.y, Math.max(60, p.x - HACK.x)), -0.34, 0.34);
    // Ease toward the pointer so aiming feels slower and steadier.
    state.aimAngle += (targetAngle - state.aimAngle) * 0.18;
  }

  canvas.addEventListener('mousemove', aimAt);
  canvas.addEventListener('wheel', (e) => {
    if (state.phase === 'aim') {
      state.power = clamp(state.power + (e.deltaY < 0 ? 2 : -2), 2, 100);
      e.preventDefault();
    }
  }, { passive: false });
  canvas.addEventListener('mousedown', onPress);
  window.addEventListener('mouseup', onRelease);
  canvas.addEventListener('touchstart', (e) => { aimAt(e.touches[0]); onPress(); e.preventDefault(); }, { passive: false });
  canvas.addEventListener('touchmove', (e) => { aimAt(e.touches[0]); e.preventDefault(); }, { passive: false });
  canvas.addEventListener('touchend', (e) => { onRelease(); e.preventDefault(); }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys[e.key.toLowerCase()] = true;
    if (e.key === ' ') { e.preventDefault(); onPress(); }
    if (e.key.toLowerCase() === 'q') state.spin = clamp(state.spin - 1, -2, 2);
    if (e.key.toLowerCase() === 'e') state.spin = clamp(state.spin + 1, -2, 2);
    if (e.key.toLowerCase() === 'r') onRestart();
    if (e.key === 'ArrowLeft') state.aimAngle = clamp(state.aimAngle - 0.002, -0.34, 0.34);
    if (e.key === 'ArrowRight') state.aimAngle = clamp(state.aimAngle + 0.002, -0.34, 0.34);
    if (e.key === 'ArrowUp') state.power = clamp(state.power + 1.5, 2, 100);
    if (e.key === 'ArrowDown') state.power = clamp(state.power - 1.5, 2, 100);
  });
  window.addEventListener('keyup', (e) => {
    keys[e.key.toLowerCase()] = false;
    if (e.key === ' ') onRelease();
  });
  window.addEventListener('blur', () => { for (const k of Object.keys(keys)) keys[k] = false; sweepHeld = false; });

  const btnThrow = document.getElementById('btnThrow');
  const btnSweep = document.getElementById('btnSweep');
  const btnRestart = document.getElementById('btnRestart');
  if (btnThrow) {
    btnThrow.addEventListener('mousedown', onPress);
    btnThrow.addEventListener('mouseup', onRelease);
  }
  if (btnSweep) {
    btnSweep.addEventListener('mousedown', () => { sweepHeld = true; });
    btnSweep.addEventListener('mouseup', () => { sweepHeld = false; });
    btnSweep.addEventListener('mouseleave', () => { sweepHeld = false; });
  }
  if (btnRestart) btnRestart.addEventListener('click', onRestart);

  return {
    get sweep() { return Boolean(keys.s) || sweepHeld; },
    setSweepHeld(v) { sweepHeld = v; },
  };
}
