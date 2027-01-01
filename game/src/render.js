// Drawing only: match state in, pixels out. The 1280x720 field is scaled to
// fit the window and centred; the sheet is seen from above with the house,
// both teams' stones, the brush trail, end, hammer and score on screen.
import { BACK_X, ENDS, FIELD, FONT, HACK, HOG_X, HOUSE, ICE, STONES_PER_END, STONE_R, TEAMS, clamp, dist } from './config.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }
  resize();
  window.addEventListener('resize', resize);

  // Convert a pointer event to logical field coordinates.
  function toField(event) {
    const r = canvas.getBoundingClientRect();
    const px = (event.clientX - r.left) * (canvas.width / r.width);
    const py = (event.clientY - r.top) * (canvas.height / r.height);
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function text(str, x, y, size, color, align = 'left', weight = 600) {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function drawStone(s, ghost = false) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.fillStyle = 'rgba(20,50,80,.28)';
    ctx.beginPath(); ctx.ellipse(3, 5, STONE_R, STONE_R * 0.82, 0, 0, 6.29); ctx.fill();
    const g = ctx.createRadialGradient(-6, -7, 3, 0, 0, STONE_R + 2);
    g.addColorStop(0, '#fdfdfd'); g.addColorStop(0.55, '#cfd8de'); g.addColorStop(1, '#8fa3ae');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, STONE_R, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(60,85,100,.55)'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.strokeStyle = 'rgba(120,140,152,.8)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(0, 0, STONE_R - 4.5, 0, 6.29); ctx.stroke();
    const T = TEAMS[s.team];
    const hg = ctx.createRadialGradient(-3, -4, 2, 0, 0, 11);
    hg.addColorStop(0, T.light); hg.addColorStop(1, T.dark);
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.arc(0, 0, 10.5, 0, 6.29); ctx.fill();
    ctx.rotate(s.rot || 0);
    ctx.fillStyle = T.color; rr(-9, -3.4, 18, 6.8, 3.4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.75)'; rr(-9, -3.4, 18, 2.6, 1.3); ctx.fill();
    ctx.restore();
    if (ghost) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.translate(s.x, s.y);
      ctx.strokeStyle = '#fff'; ctx.setLineDash([4, 4]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, STONE_R + 4, 0, 6.29); ctx.stroke();
      ctx.restore();
    }
  }

  function drawSheet() {
    const bg = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    bg.addColorStop(0, '#12314c'); bg.addColorStop(1, '#0a1e30');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const ig = ctx.createLinearGradient(ICE.x, ICE.y, ICE.x, ICE.y + ICE.h);
    ig.addColorStop(0, '#eaf6fc'); ig.addColorStop(0.5, '#d7edf8'); ig.addColorStop(1, '#c2e2f2');
    ctx.save();
    rr(ICE.x, ICE.y, ICE.w, ICE.h, 14); ctx.clip();
    ctx.fillStyle = ig;
    ctx.fillRect(ICE.x, ICE.y, ICE.w, ICE.h);
    // Pebble texture and skate scratches, deterministic so frames are stable.
    let s = 987654321;
    const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    for (let i = 0; i < 900; i += 1) ctx.fillRect(ICE.x + rnd() * ICE.w, ICE.y + rnd() * ICE.h, 1.6, 1.6);
    ctx.strokeStyle = 'rgba(140,180,205,.35)'; ctx.lineWidth = 1;
    for (let i = 0; i < 46; i += 1) {
      const x = ICE.x + rnd() * ICE.w, y = ICE.y + rnd() * ICE.h, l = 30 + rnd() * 130, a = rnd() * 0.5 - 0.25;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
    }
    const sh = ctx.createLinearGradient(ICE.x, 0, ICE.x + ICE.w, 0);
    sh.addColorStop(0, 'rgba(255,255,255,0)');
    sh.addColorStop(0.45, 'rgba(255,255,255,.20)');
    sh.addColorStop(0.6, 'rgba(255,255,255,0)');
    ctx.fillStyle = sh;
    ctx.fillRect(ICE.x, ICE.y, ICE.w, ICE.h);
    const ringCols = ['#2f6fb4', '#ffffff', '#d63a47', '#ffffff'];
    for (let i = 0; i < 4; i += 1) {
      ctx.fillStyle = ringCols[i];
      ctx.beginPath(); ctx.arc(HOUSE.x, HOUSE.y, HOUSE.r[i], 0, 6.29); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(30,70,110,.35)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath(); ctx.arc(HOUSE.x, HOUSE.y, HOUSE.r[i], 0, 6.29); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(30,70,110,.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ICE.x + 8, HOUSE.y); ctx.lineTo(ICE.x + ICE.w - 8, HOUSE.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(HOUSE.x, ICE.y + 8); ctx.lineTo(HOUSE.x, ICE.y + ICE.h - 8); ctx.stroke();
    ctx.strokeStyle = '#d63a47'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(HOG_X, ICE.y + 6); ctx.lineTo(HOG_X, ICE.y + ICE.h - 6); ctx.stroke();
    ctx.strokeStyle = 'rgba(30,70,110,.65)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(BACK_X, ICE.y + 6); ctx.lineTo(BACK_X, ICE.y + ICE.h - 6); ctx.stroke();
    ctx.fillStyle = '#274b66'; rr(HACK.x - 26, HACK.y - 30, 10, 60, 4); ctx.fill();
    ctx.fillStyle = '#3d6a8c'; rr(HACK.x - 26, HACK.y - 30, 4, 60, 2); ctx.fill();
    text('HOG LINE', HOG_X, ICE.y + ICE.h - 16, 12, 'rgba(160,30,45,.85)', 'center', 700);
    text('THE HOUSE', HOUSE.x, ICE.y + 24, 12, 'rgba(30,70,110,.75)', 'center', 700);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2;
    rr(ICE.x, ICE.y, ICE.w, ICE.h, 14); ctx.stroke();
  }

  function drawAim(state, predicted) {
    ctx.save();
    predicted.forEach((p, i) => {
      ctx.globalAlpha = 0.75 * (1 - i / predicted.length) + 0.15;
      ctx.fillStyle = '#ffcf3f';
      ctx.beginPath(); ctx.arc(p.x, p.y, 4.2, 0, 6.29); ctx.fill();
    });
    ctx.restore();
    if (predicted.length) {
      const last = predicted[predicted.length - 1];
      drawStone({ x: last.x, y: last.y, team: 0, rot: 0 }, true);
    }
    drawStone({ x: HACK.x, y: HACK.y, team: 0, rot: state.spin * 0.5 });
  }

  function drawHUD(state) {
    ctx.fillStyle = 'rgba(6,24,40,.88)'; rr(18, 12, 1244, 62, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.stroke();
    text('🥌 GRANITE & ICE', 36, 34, 21, '#ffffff', 'left', 800);
    text('CURLING CUP · 3 ENDS', 36, 58, 11, '#9fc6e2', 'left', 700);
    for (let t = 0; t < 2; t += 1) {
      const x = 430 + t * 210;
      ctx.fillStyle = TEAMS[t].color; rr(x, 20, 190, 46, 10); ctx.fill();
      text(TEAMS[t].name + (state.hammer === t ? ' 🔨' : ''), x + 16, 43, 17, '#fff', 'left', 800);
      text(String(state.score[t]), x + 168, 43, 30, '#fff', 'right', 800);
    }
    text(`END ${Math.min(state.end, ENDS)} / ${ENDS}`, 900, 32, 15, '#ffd34d', 'left', 800);
    for (let i = 0; i < STONES_PER_END * 2; i += 1) {
      const t = i % 2, idx = (i / 2) | 0, x = 900 + idx * 30 + (t ? 14 : 0);
      ctx.globalAlpha = state.thrown[t] > idx ? 0.25 : 1;
      ctx.fillStyle = TEAMS[t].color;
      ctx.beginPath(); ctx.arc(x, 56, 7, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(x, 56, 3, 0, 6.29); ctx.fill();
      ctx.globalAlpha = 1;
    }
    text('ENDS', 1064, 26, 10, '#9fc6e2', 'left', 700);
    state.endScores.forEach((e, i) => text(`${e[0]}–${e[1]}`, 1064 + i * 44, 52, 15, '#fff', 'left', 700));

    ctx.fillStyle = 'rgba(6,24,40,.88)'; rr(18, 616, 1244, 92, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.stroke();
    text(state.msg, 36, 640, 16, '#eaf6ff', 'left', 600);
    text('Mouse aim · hold & release to throw · wheel/↑↓ power · Q/E curl · hold S to sweep · R restart',
      36, 688, 13, '#8fb8d4', 'left', 500);
    const mx = 560, mw = 300;
    text('POWER', mx, 640, 11, '#9fc6e2', 'left', 700);
    ctx.fillStyle = 'rgba(255,255,255,.14)'; rr(mx, 652, mw, 16, 8); ctx.fill();
    const pg = ctx.createLinearGradient(mx, 0, mx + mw, 0);
    pg.addColorStop(0, '#37c978'); pg.addColorStop(0.55, '#ffd34d'); pg.addColorStop(1, '#e63946');
    ctx.fillStyle = pg; rr(mx, 652, mw * clamp(state.power, 0, 100) / 100, 16, 8); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(mx + mw * 0.20, 648, 2, 24);
    text('draw', mx + mw * 0.20, 686, 10, '#cfe9f7', 'center', 600);
    text(`${Math.round(state.power)}%`, mx + mw + 12, 660, 15, '#fff', 'left', 700);
    const cx = 950;
    text('CURL', cx, 640, 11, '#9fc6e2', 'left', 700);
    for (let i = -2; i <= 2; i += 1) {
      ctx.fillStyle = i === state.spin ? '#ffd34d' : 'rgba(255,255,255,.22)';
      ctx.beginPath(); ctx.arc(cx + 14 + (i + 2) * 24, 660, 8, 0, 6.29); ctx.fill();
    }
    text(state.spin < 0 ? '◀ bends up' : state.spin > 0 ? 'bends down ▶' : 'straight', cx + 14, 688, 11, '#cfe9f7', 'left', 600);
    if (state.phase === 'sliding' && state.sweepOn) {
      text('🧹 SWEEPING! friction down, stone runs farther', 560, 640, 15, '#7fd4ff', 'left', 800);
    }
  }

  function drawBanner(state) {
    const show = state.phase === 'endScore' || state.phase === 'gameOver' || state.time < state.bannerUntil;
    if (!show) return;
    ctx.save();
    ctx.fillStyle = 'rgba(6,24,40,.72)'; rr(340, 258, 600, 128, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(255,211,77,.7)'; ctx.lineWidth = 2; ctx.stroke();
    text(state.banner, 640, 302, 36, '#ffd34d', 'center', 800);
    text(state.bannerSub, 640, 344, 16, '#eaf6ff', 'center', 600);
    ctx.restore();
  }

  function drawRewardFx(state) {
    const fx = state.rewardFx;
    if (!fx) return;
    const age = state.time - fx.started;
    if (age < 0 || age > fx.duration) return;
    const progress = age / fx.duration;
    const fade = Math.sin(Math.min(1, progress) * Math.PI);
    const gold = fx.type !== 'red';
    const rgb = gold ? '255,190,40' : '255,45,65';
    ctx.save();
    // Screen-edge halo flash.
    const edge = ctx.createRadialGradient(640, 360, 250, 640, 360, 760);
    edge.addColorStop(0, `rgba(${rgb},0)`);
    edge.addColorStop(0.72, `rgba(${rgb},${0.10 * fade})`);
    edge.addColorStop(1, `rgba(${rgb},${0.55 * fade})`);
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Expanding reward rings from the house (gold) or screen centre (red).
    const cx = fx.type === 'gold' ? HOUSE.x : 640;
    const cy = fx.type === 'gold' ? HOUSE.y : 360;
    for (let i = 0; i < 3; i += 1) {
      const ringProgress = Math.max(0, progress - i * 0.14);
      if (ringProgress <= 0) continue;
      ctx.globalAlpha = Math.max(0, (1 - ringProgress) * fade);
      ctx.strokeStyle = gold ? '#ffd34d' : '#ff4658';
      ctx.lineWidth = 10 - i * 2;
      ctx.shadowColor = gold ? '#ffbe28' : '#ff2d41';
      ctx.shadowBlur = 28;
      ctx.beginPath();
      ctx.arc(cx, cy, 45 + ringProgress * 430, 0, 6.29);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    if (fx.type === 'gold') {
      text('🎯 ON THE BUTTON!', 640, 132, 34, '#ffd34d', 'center', 900);
    } else if (fx.type === 'red') {
      text('💥 KNOCKED OUT!', 640, 132, 34, '#ff5b6a', 'center', 900);
    } else if (fx.type === 'victory') {
      const scale = 0.82 + Math.min(1, progress * 3) * 0.18;
      ctx.translate(640, 330);
      ctx.scale(scale, scale);
      ctx.shadowColor = '#ffbe28';
      ctx.shadowBlur = 42;
      text('🏆 VICTORY!', 0, 0, 96, '#ffd34d', 'center', 900);
      ctx.shadowBlur = 0;
      text('YOU WIN THE CUP', 0, 76, 28, '#ffffff', 'center', 800);
    }
    ctx.restore();
  }

  function drawSweepBrush(state) {
    if (!state.sweepOn || !state.active || state.phase !== 'sliding') return;
    const s = state.active, sp = Math.hypot(s.vx, s.vy);
    if (sp < 10) return;
    const nx = s.vx / sp, ny = s.vy / sp, wob = Math.sin(state.time * 26) * 16;
    const bx = s.x + nx * 34 - ny * wob, by = s.y + ny * 34 + nx * wob;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(Math.atan2(ny, nx));
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(46, -34); ctx.stroke();
    ctx.fillStyle = '#37c9d9'; rr(-6, -13, 14, 26, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    for (let i = -10; i <= 10; i += 5) ctx.fillRect(-8, i, 3, 3);
    ctx.restore();
  }

  function draw(state, predicted) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0b1c2c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    ctx.save();
    if (state.shake > 0) ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    drawSheet();
    for (const t of state.trail) {
      ctx.globalAlpha = Math.max(0, t.a) * 0.5;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(t.x, t.y, 9, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (state.phase === 'aim') drawAim(state, predicted);
    if (state.phase === 'aiAim' && state.aiPlan) {
      drawStone({ x: HACK.x, y: HACK.y, team: state.turn, rot: Math.sin(state.time * 3) * 0.3 });
      ctx.save();
      ctx.setLineDash([6, 7]);
      ctx.strokeStyle = 'rgba(244,180,0,.75)'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(HACK.x, HACK.y);
      ctx.lineTo(HACK.x + Math.cos(state.aiPlan.angle) * 330, HACK.y + Math.sin(state.aiPlan.angle) * 330);
      ctx.stroke();
      ctx.restore();
    }
    const sorted = [...state.stones].sort((a, b) => a.y - b.y);
    for (const s of sorted) if (!s.out) drawStone(s);
    const live = state.stones
      .filter((s) => !s.out && dist(s.x, s.y, HOUSE.x, HOUSE.y) <= HOUSE.r[0] + STONE_R)
      .sort((a, b) => dist(a.x, a.y, HOUSE.x, HOUSE.y) - dist(b.x, b.y, HOUSE.x, HOUSE.y));
    if (live.length && state.phase !== 'sliding') {
      const s = live[0];
      ctx.save();
      ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 3; ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.arc(s.x, s.y, STONE_R + 7, 0, 6.29); ctx.stroke();
      text('SHOT', s.x, s.y - STONE_R - 16, 11, '#8a6400', 'center', 800);
      ctx.restore();
    }
    drawSweepBrush(state);
    for (const p of state.particles) {
      ctx.globalAlpha = clamp(p.life, 0, 1);
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    drawHUD(state);
    drawBanner(state);
    drawRewardFx(state);
  }

  return { draw, toField };
}
