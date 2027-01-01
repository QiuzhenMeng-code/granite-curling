// Screenshot scenes behind ?shot=match|sweep|end&seed=N. Each scene is a real
// match state rendered by the normal renderer: stones in play from both
// teams, the house, end, hammer and score on screen. The match scene is the
// cover (first by filename); sweep shows the brush and its trail mid-slide;
// end shows a scored end. Deterministic for a given seed.
import { HOUSE } from './config.js';

function stone(team, x, y, rot = 0) {
  return { team, x, y, vx: 0, vy: 0, spin: 1, rot, out: false, hitSomething: true };
}

function baseMatch(state) {
  state.end = 2;
  state.score = [2, 1];
  state.endScores = [[2, 0]];
  state.hammer = 0; // player throws last this end
  state.bannerUntil = -1;
  state.time = 30;
}

export function stageShot(name, world) {
  const state = world.state;
  world.newMatch();
  baseMatch(state);

  if (name === 'sweep') {
    state.thrown = [2, 2];
    state.turn = 0;
    state.stones = [
      stone(1, HOUSE.x - 18, HOUSE.y - 30, 0.6),
      stone(0, HOUSE.x + 44, HOUSE.y + 38, 2.1),
      stone(1, HOUSE.x - 150, HOUSE.y + 64, 1.2),
      // The player's stone, mid-slide and being swept toward the house.
      { team: 0, x: 700, y: 318, vx: 265, vy: 14, spin: 1, rot: 0.8, out: false, hitSomething: false },
    ];
    state.active = state.stones[3];
    state.phase = 'sliding';
    state.sweepOn = true;
    state.power = 38;
    state.spin = 1;
    state.msg = 'Stone away! Hold S / mouse to sweep.';
    state.trail = [];
    for (let i = 0; i < 26; i += 1) {
      state.trail.push({ x: 700 - i * 13, y: 318 - i * 0.7 + Math.sin(i * 0.7) * 3, a: 0.5 - i * 0.014 });
    }
    for (let i = 0; i < 22; i += 1) {
      state.particles.push({
        x: 724 + (i % 7) * 5 - 15, y: 306 + ((i * 37) % 30),
        vx: 0, vy: 0, life: 0.45 + (i % 5) * 0.1,
      });
    }
    return;
  }

  if (name === 'end') {
    state.thrown = [4, 4];
    state.turn = 1;
    state.stones = [
      stone(0, HOUSE.x - 8, HOUSE.y + 6, 0.4),
      stone(0, HOUSE.x + 52, HOUSE.y - 34, 1.7),
      stone(1, HOUSE.x - 74, HOUSE.y + 48, 2.6),
      stone(1, HOUSE.x - 190, HOUSE.y - 58, 0.9),
      stone(0, HOUSE.x + 96, HOUSE.y + 72, 3.1),
      stone(1, HOUSE.x + 18, HOUSE.y - 104, 1.1),
    ];
    state.phase = 'endScore';
    state.banner = 'YOU SCORE 2';
    state.bannerSub = 'End 2 complete.  Match score — YOU 4 : 1 AI';
    state.score = [4, 1];
    state.endScores = [[2, 0], [2, 0]];
    state.msg = 'End complete — click or press Space for end 3.';
    return;
  }

  // match (cover): mid-end, player aiming with the guide visible.
  state.thrown = [1, 2];
  state.turn = 0;
  state.stones = [
    stone(1, HOUSE.x - 26, HOUSE.y - 22, 0.6),
    stone(0, HOUSE.x + 58, HOUSE.y + 44, 2.0),
    stone(1, HOUSE.x - 205, HOUSE.y - 52, 1.3),
  ];
  state.phase = 'aim';
  state.aimAngle = -0.012;
  state.power = 27;
  state.spin = 1;
  state.msg = 'Your stone — aim with the mouse, hold to charge, release to throw.';
}
