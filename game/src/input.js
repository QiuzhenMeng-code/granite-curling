// Pointer (drag-back slingshot), touch and keyboard input. It mutates only
// the aim fields of the world state and reports actions through callbacks;
// rules stay in world.js. Aiming is smoothed so it feels slow and steady.
import { clamp } from './config.js';
import { dragToShot } from './world.js';

export function createInput(canvas, renderer, world, { onThrow, onSweep, onAnyGesture }) {
  const state = world.state;
  const keys = {};
  let dragStart = null;
  let pointerId = null;
  let sweepButtonHeld = false;

  function applyDrag(p) {
    const dx = p.x - dragStart.x;
    const dy = p.y - dragStart.y;
    const shot = dragToShot(dx, dy);
    state.dragDx = dx;
    state.dragDy = dy;
    state.dragValid = shot.valid;
    // Ease toward the drag target: slow, steady aiming, no jumping.
    state.aimAngle += (shot.angle - state.aimAngle) * 0.35;
    state.power += (shot.power - state.power) * 0.35;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (onAnyGesture) onAnyGesture();
    if (state.phase !== 'aim' || pointerId !== null) return;
    pointerId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
    dragStart = renderer.toField(e);
    state.dragging = true;
    state.dragDx = 0; state.dragDy = 0; state.dragValid = false;
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!state.dragging || e.pointerId !== pointerId || state.phase !== 'aim') return;
    applyDrag(renderer.toField(e));
    e.preventDefault();
  });
  function endDrag(e, cancelled) {
    if (!state.dragging || e.pointerId !== pointerId) return;
    pointerId = null;
    state.dragging = false;
    if (!cancelled && state.phase === 'aim') {
      // Snap to the final drag values, then throw if the pull was enough.
      const shot = dragToShot(state.dragDx, state.dragDy);
      if (shot.valid) {
        state.aimAngle = shot.angle;
        state.power = shot.power;
        onThrow(state.aimAngle, state.power, state.spin);
        return;
      }
      state.msg = 'Pull back a bit more, then release';
    }
    state.dragValid = false;
  }
  canvas.addEventListener('pointerup', (e) => endDrag(e, false));
  canvas.addEventListener('pointercancel', (e) => endDrag(e, true));

  window.addEventListener('keydown', (e) => {
    if (onAnyGesture) onAnyGesture();
    if (e.key.toLowerCase() === 's' && !e.repeat) onSweep(); // tap pulse; hold handled via keys
    if (e.repeat) return;
    keys[e.key.toLowerCase()] = true;
    if (state.phase === 'aim') {
      if (e.key === 'ArrowLeft') state.aimAngle = clamp(state.aimAngle - 0.004, -0.38, 0.38);
      if (e.key === 'ArrowRight') state.aimAngle = clamp(state.aimAngle + 0.004, -0.38, 0.38);
      if (e.key === 'ArrowUp') state.power = clamp(state.power + 2, 2, 100);
      if (e.key === 'ArrowDown') state.power = clamp(state.power - 2, 2, 100);
      if (e.key.toLowerCase() === 'q') state.spin = -1;
      if (e.key.toLowerCase() === 'e') state.spin = 1;
      if (e.key === ' ') {
        e.preventDefault();
        onThrow(state.aimAngle, state.power, state.spin);
      }
    }
  });
  window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => {
    for (const k of Object.keys(keys)) keys[k] = false;
    state.dragging = false;
    pointerId = null;
    sweepButtonHeld = false;
  });

  const btnSpinL = document.getElementById('btnSpinL');
  const btnSpinR = document.getElementById('btnSpinR');
  const btnSweep = document.getElementById('btnSweep');
  if (btnSpinL) btnSpinL.addEventListener('click', () => { if (onAnyGesture) onAnyGesture(); state.spin = -1; });
  if (btnSpinR) btnSpinR.addEventListener('click', () => { if (onAnyGesture) onAnyGesture(); state.spin = 1; });
  if (btnSweep) {
    // Tap = one sweep pulse; hold = continuous sweeping (drains stamina).
    btnSweep.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (onAnyGesture) onAnyGesture();
      sweepButtonHeld = true;
      onSweep();
    });
    const release = () => { sweepButtonHeld = false; };
    btnSweep.addEventListener('pointerup', release);
    btnSweep.addEventListener('pointerleave', release);
    btnSweep.addEventListener('pointercancel', release);
    btnSweep.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  return { get sweepHeld() { return Boolean(keys.s) || sweepButtonHeld; } };
}
