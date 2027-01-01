# Aurora Curling

[![make.fun](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/QiuzhenMeng-code/granite-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/QiuzhenMeng-code/granite-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

**On Arctic ice, let the aurora decide your line.**

A mobile-first, top-down curling game on an arctic night lake: deep-blue
night sky, snow-mountain silhouettes, flowing green-and-purple aurora, and
glowing stones — you are cyan `#38F8D4`, the AI is orange-red `#FF7A45`.
Standard curling rules, plus one signature mechanism: an aurora band sweeps
slowly across the ice, and while it covers your stone it changes the curl.
Built on the official make.fun game starter layout (LICENSE, `main.ts`,
`serve.ts`, `vendor/`, `shots.json`); all game code is original and loads
offline with no CDN or external resources.

## The aurora mechanism

- The green/purple band travels **left → right at a constant speed** and
  wraps around. Its position is always visible, with a dashed outline
  showing where it will be in about 2.5 seconds. Each end gets a new random
  phase, shown in advance — never a surprise.
- A stone inside the band **runs a little freer** (less deceleration) and
  **curls more strongly** at the band's edge.
- In the band's bright **core, the curl direction gradually reverses**.
  The effect is a deterministic function of position and time — observable
  and predictable, not random drift. Stones lit by the aurora glow.
- The drag preview line already simulates the aurora at the times your
  stone will be there (aurora points glow), so you can wait for the band,
  ride it, or route around it.

## How to play

- **Drag back & release** (slingshot): touch anywhere, pull back, let go.
  Drag direction sets the throw direction, drag distance sets power. A
  faint predicted line and ghost stone show the route while you drag;
  aiming is smoothed so it stays slow and steady.
- **⟲ CCW / ⟳ CW buttons** (bottom-left thumb zone) choose rotation.
- **Sweep** (big bottom-right button): tap repeatedly for pulses, or
  hold for continuous sweeping. Both lower deceleration and straighten the
  line, draining stamina (bottom bar, slowly recovering; hold stops when
  empty). Keyboard S works the same way.
- **Rules**: 3 ends, 4 stones per team per end, alternating throws. A stone
  counts as in the house when its disc edge touches the outer ring (centre
  distance ≤ house radius + stone radius); closer is still compared by
  centre distance. Only the closest team scores, one point per stone closer
  than the opponent's best. The non-scoring side gets the hammer (🔨) next
  end; a blank end keeps the hammer. **Tied after 3 ends → extra ends**
  until someone leads. A stone stopping short of the hog line without
  touching anything is removed; stones past the back line are out.
- **Aurora warning**: when your stone enters the aurora core, a banner
  pops up — ⚠️ AURORA CORE! Curl reversed — once per entry.
- **Reward feedback**: stop on the button for a gold halo and 🎯 ON THE BUTTON;
  get knocked out for a red halo; win for a giant 🏆 VICTORY. Scoring
  stones get gold rings at the end of each end.
- **Practice mode**: no AI, unlimited stones, clear-the-ice and
  back-to-menu buttons — for rehearsing aurora prediction.
- First match shows a 3-step guide (remembered in localStorage; safe if
  storage is unavailable).
- **Difficulty** on the start screen: Easy (aims at the centre, big
  errors), Medium (considers collisions and compensates for the
  aurora), Hard (tries to knock your stones out, more accurate).
  Default Medium; the AI is tuned to be beatable.
- **Sound**: fully synthesized with WebAudio — low sliding throw, soft
  stone clack, sweeping shush, rising score chime, short victory melody.
  🔊/🔇 mute button. Audio inits only after a user gesture and degrades
  silently if the browser blocks it.
- Keyboard: arrows fine-tune aim/power, Q/E rotation, Space throw,
  S tap/hold sweep, M mute, R restart.

Extra modes: `?demo=1&seed=N` runs an AI-vs-AI match, `?test=1` runs the
logic self-test, `?seed=N` fixes randomness,
`?shot=match|sweep|end&seed=N` stages the screenshot scenes.

## Run locally

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

Hand-in check (copies `game/` + `screenshots/` and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Repository structure

```
.
├── LICENSE               # from the official starter
├── main.ts               # hand-in entrypoint (Node 22, standard library only)
├── serve.ts              # local static server for game/
├── shots.json            # screenshot scenes (?shot=match|sweep|end)
├── vendor/
│   └── makefun-game.ts   # vendored dossier builder from the starter
├── screenshots/          # 3 JPEG renders of this game (first is the cover)
└── game/
    ├── index.html        # page, menu, buttons, module entry
    └── src/
        ├── config.js     # geometry, palette, aurora + difficulty constants
        ├── random.js     # seeded RNG for repeatable demo/shot scenes
        ├── world.js      # rules, physics, aurora mechanism, AI, drag map
        ├── input.js      # drag-back pointer/touch + keyboard input
        ├── render.js     # canvas: night lake, aurora, stones, HUD, FX
        ├── shots.js      # staged screenshot scenes (real match states)
        └── main.js       # boot, menu wiring, sound, self-test
```

## Status and remaining submission steps

Local entry only — nothing has been submitted. Still to do, each needing the
owner's explicit go-ahead:

1. **Screenshots**: `screenshots/` must hold 3 real renders of this game
   (1280×720, each ≤256 KiB) named as in `shots.json`
   (`1-match.jpg`, `2-sweep.jpg`, `3-end.jpg`). The staged scenes are ready
   at `?shot=match&seed=1`, `?shot=sweep&seed=1`, `?shot=end&seed=1`
   (drag-aim cover, sweeping under the aurora, scored end); capture them in
   a real browser. Until then `node main.ts` correctly refuses to write a
   dossier.
2. Push this Aurora Curling rewrite to the public GitHub repository.
3. Prepare the timestamped build transcript in the format the platform
   accepts.
4. Sign in to make.fun, link the repository/wallet as required, run the
   platform's pre-submit checks, and submit before the deadline
   (2027-01-05 05:25 Asia/Shanghai; Round 3 node 2027-01-03 11:25).
   Entry is free — do not pay any entry fee.
