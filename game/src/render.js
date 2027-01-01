// Aurora Curling drawing: arctic night, snow mountains, flowing aurora,
// translucent deep-blue ice, glowing stones, HUD and reward effects.
// Match state in, pixels out. 1280x720 logical field scaled to the window.
import {
  BACK_X, COLORS, DIFFICULTIES, ENDS, FIELD, FONT, HACK, HOG_X, HOUSE, ICE,
  STONES_PER_END, STONE_R, TEAMS, clamp, dist,
} from './config.js';
import { auroraAt, auroraCenterX, inHouseStone, scoringStones } from './world.js';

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
  // Deterministic pseudo-random for stars / ice crystals (stable frames).
  function seeded(seed) {
    let s = seed;
    return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  }

  function drawSky(state) {
    const bg = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    bg.addColorStop(0, COLORS.night);
    bg.addColorStop(0.55, '#0A1E38');
    bg.addColorStop(1, '#06101F');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Stars.
    const rnd = seeded(20270101);
    for (let i = 0; i < 170; i += 1) {
      const x = rnd() * FIELD.width, y = rnd() * 300, r = rnd() * 1.4 + 0.3;
      ctx.globalAlpha = 0.25 + rnd() * 0.65;
      ctx.fillStyle = '#DFF6FF';
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Flowing aurora ribbons in the sky (green + purple, slow sine drift).
    for (let band = 0; band < 3; band += 1) {
      const baseY = 26 + band * 30;
      const grad = ctx.createLinearGradient(0, baseY - 26, 0, baseY + 66);
      const col = band === 1 ? '124,92,255' : '61,255,158';
      grad.addColorStop(0, `rgba(${col},0)`);
      grad.addColorStop(0.45, `rgba(${col},${0.20 - band * 0.045})`);
      grad.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      for (let x = 0; x <= FIELD.width; x += 32) {
        const y = baseY + Math.sin(x / 260 + state.time * 0.22 + band * 1.7) * 16
          + Math.sin(x / 97 - state.time * 0.13 + band) * 6;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      for (let x = FIELD.width; x >= 0; x -= 32) {
        const y = baseY + 58 + Math.sin(x / 260 + state.time * 0.22 + band * 1.7) * 16;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    }
    // Snow-mountain silhouettes along the horizon behind the ice.
    ctx.fillStyle = '#0D2440';
    ctx.beginPath();
    ctx.moveTo(0, ICE.y + 4);
    const peaks = [[0, 66], [120, 30], [230, 58], [360, 22], [500, 52], [640, 34],
      [790, 60], [930, 26], [1070, 54], [1190, 36], [1280, 62]];
    for (const [x, y] of peaks) ctx.lineTo(x, y);
    ctx.lineTo(FIELD.width, ICE.y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(223,246,255,.5)';
    for (const [x, y] of peaks.slice(1, -1)) {
      ctx.beginPath();
      ctx.moveTo(x - 13, y + 13); ctx.lineTo(x, y); ctx.lineTo(x + 13, y + 13);
      ctx.lineTo(x + 4, y + 9); ctx.lineTo(x, y + 14); ctx.lineTo(x - 5, y + 9);
      ctx.closePath(); ctx.fill();
    }
  }

  function drawIce(state) {
    ctx.save();
    rr(ICE.x, ICE.y, ICE.w, ICE.h, 16);
    ctx.clip();
    const ig = ctx.createLinearGradient(ICE.x, ICE.y, ICE.x, ICE.y + ICE.h);
    ig.addColorStop(0, 'rgba(18,58,96,.96)');
    ig.addColorStop(0.5, COLORS.ice);
    ig.addColorStop(1, 'rgba(8,32,58,.97)');
    ctx.globalAlpha = 0.97;
    ctx.fillStyle = ig;
    ctx.fillRect(ICE.x, ICE.y, ICE.w, ICE.h);
    ctx.globalAlpha = 1;
    // Ice-crystal texture: faint sparkles and hairline cracks.
    const rnd = seeded(987654321);
    for (let i = 0; i < 650; i += 1) {
      ctx.globalAlpha = 0.05 + rnd() * 0.16;
      ctx.fillStyle = '#BDEBFF';
      ctx.fillRect(ICE.x + rnd() * ICE.w, ICE.y + rnd() * ICE.h, 1.7, 1.7);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(150,220,255,.13)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 42; i += 1) {
      const x = ICE.x + rnd() * ICE.w, y = ICE.y + rnd() * ICE.h;
      const l = 26 + rnd() * 120, a = rnd() * 0.7 - 0.35;
      ctx.beginPath(); ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.lineTo(x + Math.cos(a + 0.5) * l * 0.45, y + Math.sin(a + 0.5) * l * 0.45);
      ctx.stroke();
    }
    // House: white / blue / red / white concentric rings.
    const ringCols = ['rgba(245,250,255,.92)', 'rgba(47,111,180,.92)',
      'rgba(214,58,71,.92)', 'rgba(245,250,255,.95)'];
    for (let i = 0; i < 4; i += 1) {
      ctx.fillStyle = ringCols[i];
      ctx.beginPath(); ctx.arc(HOUSE.x, HOUSE.y, HOUSE.r[i], 0, 6.29); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(10,30,55,.4)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath(); ctx.arc(HOUSE.x, HOUSE.y, HOUSE.r[i], 0, 6.29); ctx.stroke();
    }
    ctx.fillStyle = '#12314C';
    ctx.beginPath(); ctx.arc(HOUSE.x, HOUSE.y, 4, 0, 6.29); ctx.fill();
    // Centre / tee / hog / back lines.
    ctx.strokeStyle = 'rgba(190,230,255,.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ICE.x + 8, HOUSE.y); ctx.lineTo(ICE.x + ICE.w - 8, HOUSE.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(HOUSE.x, ICE.y + 8); ctx.lineTo(HOUSE.x, ICE.y + ICE.h - 8); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,90,105,.85)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(HOG_X, ICE.y + 6); ctx.lineTo(HOG_X, ICE.y + ICE.h - 6); ctx.stroke();
    ctx.strokeStyle = 'rgba(190,230,255,.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(BACK_X, ICE.y + 6); ctx.lineTo(BACK_X, ICE.y + ICE.h - 6); ctx.stroke();
    ctx.fillStyle = '#16324E'; rr(HACK.x - 26, HACK.y - 30, 10, 60, 4); ctx.fill();
    ctx.fillStyle = COLORS.player; rr(HACK.x - 26, HACK.y - 30, 3, 60, 2); ctx.fill();
    text('THE HOUSE', HOUSE.x, ICE.y + 24, 13, 'rgba(220,245,255,.85)', 'center', 700);

    drawAuroraBand(state);
    ctx.restore();
    ctx.strokeStyle = 'rgba(140,220,255,.35)'; ctx.lineWidth = 2;
    rr(ICE.x, ICE.y, ICE.w, ICE.h, 16); ctx.stroke();
  }

  // The gameplay aurora band sweeping the ice, plus a faint outline of
  // where it will be in ~2.5 s so the player can plan around it.
  function drawAuroraBand(state) {
    const center = auroraCenterX(state.time, state.aurora);
    const future = auroraCenterX(state.time + 2.5, state.aurora);
    const slant = 46; // slight diagonal, like light falling across the lake
    const bandPath = (cx, half) => {
      ctx.beginPath();
      ctx.moveTo(cx - half + slant, ICE.y);
      ctx.lineTo(cx + half + slant, ICE.y);
      ctx.lineTo(cx + half - slant, ICE.y + ICE.h);
      ctx.lineTo(cx - half - slant, ICE.y + ICE.h);
      ctx.closePath();
    };
    if (future > ICE.x - 200 && future < ICE.x + ICE.w + 200 && Math.abs(future - center) > 40) {
      ctx.save();
      ctx.setLineDash([7, 9]);
      ctx.strokeStyle = 'rgba(124,92,255,.45)';
      ctx.lineWidth = 2;
      bandPath(future, 72);
      ctx.stroke();
      ctx.restore();
      text('AURORA →', future, ICE.y + 18, 13, 'rgba(190,170,255,.85)', 'center', 700);
    }
    if (center < ICE.x - 260 || center > ICE.x + ICE.w + 260) return;
    const grad = ctx.createLinearGradient(center - 185, 0, center + 185, 0);
    grad.addColorStop(0, 'rgba(61,255,158,0)');
    grad.addColorStop(0.32, 'rgba(61,255,158,.16)');
    grad.addColorStop(0.5, 'rgba(140,255,205,.34)');
    grad.addColorStop(0.68, 'rgba(124,92,255,.20)');
    grad.addColorStop(1, 'rgba(124,92,255,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = grad;
    bandPath(center, 185);
    ctx.fill();
    // Bright core where curl reverses.
    const core = ctx.createLinearGradient(center - 72, 0, center + 72, 0);
    core.addColorStop(0, 'rgba(61,255,158,0)');
    core.addColorStop(0.5, 'rgba(190,255,225,.30)');
    core.addColorStop(1, 'rgba(124,92,255,0)');
    ctx.fillStyle = core;
    bandPath(center, 72);
    ctx.fill();
    ctx.restore();
    text('✦ AURORA BAND · CORE REVERSES CURL ✦',
      clamp(center, ICE.x + 190, ICE.x + ICE.w - 190), ICE.y + ICE.h - 16,
      12, 'rgba(200,255,230,.9)', 'center', 700);
  }

  function drawStone(state, s, ghost = false) {
    const T = TEAMS[s.team];
    const aur = s.inAurora || auroraAt(s.x, state.time, state.aurora).intensity;
    ctx.save();
    ctx.translate(s.x, s.y);
    if (aur > 0.08 && !ghost) {
      // Stone lit by the aurora: green-purple halo, brighter in the core.
      const pulse = 0.75 + Math.sin(state.time * 5 + s.x * 0.02) * 0.25;
      const halo = ctx.createRadialGradient(0, 0, STONE_R * 0.6, 0, 0, STONE_R * 2.5);
      halo.addColorStop(0, `rgba(61,255,158,${0.5 * aur * pulse})`);
      halo.addColorStop(0.6, `rgba(124,92,255,${0.28 * aur * pulse})`);
      halo.addColorStop(1, 'rgba(124,92,255,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(0, 0, STONE_R * 2.5, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = 'rgba(2,10,22,.45)';
    ctx.beginPath(); ctx.ellipse(3, 5, STONE_R, STONE_R * 0.82, 0, 0, 6.29); ctx.fill();
    const g = ctx.createRadialGradient(-6, -7, 3, 0, 0, STONE_R + 2);
    g.addColorStop(0, '#5E7C94'); g.addColorStop(0.55, '#33506B'); g.addColorStop(1, '#1B3049');
    ctx.fillStyle = g;
    ctx.shadowColor = T.color;
    ctx.shadowBlur = ghost ? 0 : 14;
    ctx.beginPath(); ctx.arc(0, 0, STONE_R, 0, 6.29); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = T.color; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.strokeStyle = 'rgba(220,245,255,.35)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(0, 0, STONE_R - 4.5, 0, 6.29); ctx.stroke();
    const hg = ctx.createRadialGradient(-3, -4, 2, 0, 0, 11);
    hg.addColorStop(0, T.light); hg.addColorStop(1, T.dark);
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.arc(0, 0, 10.5, 0, 6.29); ctx.fill();
    ctx.rotate(s.rot || 0);
    ctx.fillStyle = T.color; rr(-9, -3.4, 18, 6.8, 3.4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.8)'; rr(-9, -3.4, 18, 2.6, 1.3); ctx.fill();
    ctx.restore();
    if (ghost) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.translate(s.x, s.y);
      ctx.strokeStyle = '#fff'; ctx.setLineDash([4, 4]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, STONE_R + 4, 0, 6.29); ctx.stroke();
      ctx.restore();
    }
  }

  function drawAim(state, predicted) {
    // Faint predicted line; points inside the aurora glow green/purple.
    ctx.save();
    predicted.forEach((p, i) => {
      const fade = 0.75 * (1 - i / Math.max(1, predicted.length)) + 0.15;
      ctx.globalAlpha = fade;
      ctx.fillStyle = p.aurora > 0.55 ? '#B8FFD9' : p.aurora > 0.08 ? '#7CFFC4' : '#DFF6FF';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.aurora > 0.08 ? 4.6 : 3.6, 0, 6.29); ctx.fill();
    });
    ctx.restore();
    if (predicted.length) {
      const last = predicted[predicted.length - 1];
      drawStone(state, { x: last.x, y: last.y, team: 0, rot: 0 }, true);
    }
    // Slingshot elastic while dragging back.
    if (state.dragging) {
      const pullX = HACK.x + state.dragDx * 0.45;
      const pullY = HACK.y + state.dragDy * 0.45;
      ctx.save();
      ctx.strokeStyle = state.dragValid ? COLORS.player : 'rgba(220,245,255,.6)';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(HACK.x, HACK.y - 16); ctx.lineTo(pullX, pullY);
      ctx.lineTo(HACK.x, HACK.y + 16);
      ctx.stroke();
      ctx.restore();
      drawStone(state, { x: pullX, y: pullY, team: 0, rot: state.spin * 0.5 });
    } else {
      drawStone(state, { x: HACK.x, y: HACK.y, team: 0, rot: state.spin * 0.5 });
    }
  }

  function drawHUD(state) {
    ctx.fillStyle = 'rgba(4,16,32,.88)'; rr(18, 10, 1244, 64, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(140,220,255,.22)'; ctx.stroke();
    text('✦ Aurora Curling', 36, 32, 20, '#FFFFFF', 'left', 800);
    text('ARCTIC ICE', 36, 56, 12, '#9FD8F2', 'left', 600);
    for (let t = 0; t < 2; t += 1) {
      const x = 452 + t * 196;
      ctx.fillStyle = 'rgba(255,255,255,.07)'; rr(x, 18, 180, 48, 10); ctx.fill();
      ctx.strokeStyle = TEAMS[t].color; ctx.lineWidth = 1.6; ctx.stroke();
      text(TEAMS[t].name + (state.hammer === t ? ' 🔨' : ''), x + 14, 42, 16, TEAMS[t].color, 'left', 800);
      text(String(state.score[t]), x + 162, 42, 30, '#fff', 'right', 800);
    }
    text(state.mode === 'practice' ? 'PRACTICE'
      : state.end > ENDS ? 'EXTRA END' : `END ${state.end}/${ENDS}`,
    866, 30, 15, '#B8FFD9', 'left', 800);
    text(state.mode === 'practice' ? 'Unlimited stones' : DIFFICULTIES[state.difficulty].label,
      866, 54, 12, '#9FD8F2', 'left', 600);
    for (let i = 0; i < STONES_PER_END * 2; i += 1) {
      const t = i % 2, idx = (i / 2) | 0, x = 1010 + idx * 30 + (t ? 14 : 0);
      ctx.globalAlpha = state.thrown[t] > idx ? 0.22 : 1;
      ctx.fillStyle = TEAMS[t].color;
      ctx.beginPath(); ctx.arc(x, 42, 7, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#0B2A4A';
      ctx.beginPath(); ctx.arc(x, 42, 3, 0, 6.29); ctx.fill();
      ctx.globalAlpha = 1;
    }
    state.endScores.forEach((e, i) => text(`${e[0]}–${e[1]}`, 1150 + i * 40, 42, 14, '#DFF6FF', 'left', 700));

    // Bottom bar: message, power, stamina, spin (buttons are DOM, right side).
    ctx.fillStyle = 'rgba(4,16,32,.88)'; rr(18, 616, 1244, 92, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(140,220,255,.22)'; ctx.stroke();
    text(state.msg, 36, 638, 16, '#EAF6FF', 'left', 600);
    const mx = 36, mw = 300;
    text('POWER', mx, 664, 12, '#9FD8F2', 'left', 700);
    ctx.fillStyle = 'rgba(255,255,255,.14)'; rr(mx + 86, 656, mw, 15, 8); ctx.fill();
    const pg = ctx.createLinearGradient(mx + 86, 0, mx + 86 + mw, 0);
    pg.addColorStop(0, COLORS.player); pg.addColorStop(0.55, '#FFD34D'); pg.addColorStop(1, '#FF5B6A');
    ctx.fillStyle = pg;
    rr(mx + 86, 656, mw * clamp(state.power, 0, 100) / 100, 15, 8); ctx.fill();
    text(`${Math.round(state.power)}%`, mx + 86 + mw + 10, 664, 14, '#fff', 'left', 700);
    text('STAMINA', mx, 692, 12, '#9FD8F2', 'left', 700);
    ctx.fillStyle = 'rgba(255,255,255,.14)'; rr(mx + 86, 684, mw, 12, 6); ctx.fill();
    ctx.fillStyle = state.stamina < 16 ? '#FF5B6A' : '#3DFF9E';
    rr(mx + 86, 684, mw * clamp(state.stamina, 0, 100) / 100, 12, 6); ctx.fill();
    text(state.spin < 0 ? '⟲ CCW ↖' : '⟳ CW ↙', 520, 664, 14, '#B8FFD9', 'left', 700);
    if (state.phase === 'sliding' && state.sweepOn) {
      text('🧹 SWEEPING', 520, 692, 14, '#7FD4FF', 'left', 800);
    }
  }

  function drawBanner(state) {
    const show = state.phase === 'endScore' || state.phase === 'gameOver'
      || (state.bannerUntil > 0 && state.time < state.bannerUntil);
    if (!show || !state.banner) return;
    if (state.phase === 'gameOver' && state.rewardFx && state.rewardFx.type === 'victory') return;
    ctx.save();
    ctx.fillStyle = 'rgba(4,16,32,.78)'; rr(340, 252, 600, 134, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(61,255,158,.65)'; ctx.lineWidth = 2; ctx.stroke();
    text(state.banner, 640, 298, 40, '#B8FFD9', 'center', 800);
    text(state.bannerSub, 640, 342, 16, '#EAF6FF', 'center', 600);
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
    const edge = ctx.createRadialGradient(640, 360, 250, 640, 360, 760);
    edge.addColorStop(0, `rgba(${rgb},0)`);
    edge.addColorStop(0.72, `rgba(${rgb},${0.10 * fade})`);
    edge.addColorStop(1, `rgba(${rgb},${0.55 * fade})`);
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const cx = fx.type === 'gold' ? HOUSE.x : 640;
    const cy = fx.type === 'gold' ? HOUSE.y : 360;
    for (let i = 0; i < 3; i += 1) {
      const ringProgress = Math.max(0, progress - i * 0.14);
      if (ringProgress <= 0) continue;
      ctx.globalAlpha = Math.max(0, (1 - ringProgress) * fade);
      ctx.strokeStyle = gold ? '#FFD34D' : '#FF4658';
      ctx.lineWidth = 10 - i * 2;
      ctx.shadowColor = gold ? '#FFBE28' : '#FF2D41';
      ctx.shadowBlur = 28;
      ctx.beginPath();
      ctx.arc(cx, cy, 45 + ringProgress * 430, 0, 6.29);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    if (fx.type === 'gold') {
      text('🎯 ON THE BUTTON!', 640, 132, 34, '#FFD34D', 'center', 900);
    } else if (fx.type === 'red') {
      text('💥 KNOCKED OUT!', 640, 132, 34, '#FF5B6A', 'center', 900);
    } else if (fx.type === 'victory') {
      const scale = 0.82 + Math.min(1, progress * 3) * 0.18;
      ctx.translate(640, 330);
      ctx.scale(scale, scale);
      ctx.shadowColor = '#FFBE28';
      ctx.shadowBlur = 42;
      text('🏆 VICTORY!', 0, 0, 96, '#FFD34D', 'center', 900);
      ctx.shadowBlur = 0;
      text('You win under the aurora', 0, 78, 26, '#FFFFFF', 'center', 800);
    }
    ctx.restore();
  }

  // ⚠️ warning when the player's stone enters the aurora core (~1.2 s).
  function drawAuroraWarn(state) {
    const remain = state.auroraWarnUntil - state.time;
    if (remain <= 0) return;
    const alpha = clamp(remain / 0.35, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(60,20,90,.82)';
    rr(340, 96, 600, 56, 14); ctx.fill();
    ctx.strokeStyle = '#B8FFD9'; ctx.lineWidth = 2.5;
    ctx.shadowColor = '#3DFF9E'; ctx.shadowBlur = 22;
    ctx.stroke();
    ctx.shadowBlur = 0;
    text('⚠️ AURORA CORE! Curl reversed', 640, 124, 30, '#EFFFF9', 'center', 900);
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
    ctx.strokeStyle = '#8A5A2B'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(46, -34); ctx.stroke();
    ctx.fillStyle = '#37C9D9'; rr(-6, -13, 14, 26, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = -10; i <= 10; i += 5) ctx.fillRect(-8, i, 3, 3);
    ctx.restore();
  }

  function draw(state, predicted) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = COLORS.night;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    ctx.save();
    if (state.shake > 0) ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    drawSky(state);
    drawIce(state);
    for (const t of state.trail) {
      ctx.globalAlpha = Math.max(0, t.a) * 0.5;
      ctx.fillStyle = '#DFF6FF';
      ctx.beginPath(); ctx.arc(t.x, t.y, 9, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (state.phase === 'aim') drawAim(state, predicted);
    if (state.phase === 'aiAim' && state.aiPlan) {
      drawStone(state, { x: HACK.x, y: HACK.y, team: state.turn, rot: Math.sin(state.time * 3) * 0.3 });
      ctx.save();
      ctx.setLineDash([6, 7]);
      ctx.strokeStyle = 'rgba(255,122,69,.8)'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(HACK.x, HACK.y);
      ctx.lineTo(HACK.x + Math.cos(state.aiPlan.angle) * 330, HACK.y + Math.sin(state.aiPlan.angle) * 330);
      ctx.stroke();
      ctx.restore();
    }
    const sorted = [...state.stones].sort((a, b) => a.y - b.y);
    for (const s of sorted) if (!s.out) drawStone(state, s);
    // Scoring-stone halos at end of an end / match; shot stone otherwise.
    const scoring = (state.phase === 'endScore' || state.phase === 'gameOver')
      ? scoringStones(state.stones) : [];
    if (scoring.length) {
      for (const s of scoring) {
        ctx.save();
        ctx.strokeStyle = '#FFD34D'; ctx.lineWidth = 3;
        ctx.shadowColor = '#FFBE28'; ctx.shadowBlur = 16;
        ctx.beginPath(); ctx.arc(s.x, s.y, STONE_R + 8 + Math.sin(state.time * 4) * 2, 0, 6.29); ctx.stroke();
        ctx.restore();
      }
    } else if (state.phase !== 'sliding' && state.phase !== 'menu') {
      const live = state.stones
        .filter(inHouseStone)
        .sort((a, b) => dist(a.x, a.y, HOUSE.x, HOUSE.y) - dist(b.x, b.y, HOUSE.x, HOUSE.y));
      if (live.length) {
        const s = live[0];
        ctx.save();
        ctx.strokeStyle = '#FFD34D'; ctx.lineWidth = 3; ctx.setLineDash([5, 5]);
        ctx.beginPath(); ctx.arc(s.x, s.y, STONE_R + 7, 0, 6.29); ctx.stroke();
        text('SHOT', s.x, s.y - STONE_R - 16, 11, '#FFE9A8', 'center', 800);
        ctx.restore();
      }
    }
    drawSweepBrush(state);
    for (const p of state.particles) {
      ctx.globalAlpha = clamp(p.life, 0, 1);
      ctx.fillStyle = '#EAF6FF';
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    if (state.phase !== 'menu') drawHUD(state);
    drawBanner(state);
    drawRewardFx(state);
    drawAuroraWarn(state);
  }

  return { draw, toField };
}
