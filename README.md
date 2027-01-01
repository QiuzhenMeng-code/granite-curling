# Granite & Ice — Curling Cup

A complete curling match in the browser: 3 ends, 4 stones per team per end,
against an AI opponent that plays draws, guards and take-outs. Built on the
official make.fun game starter layout (LICENSE, `main.ts`, `serve.ts`,
`vendor/`, `shots.json`); all game code is original and loads offline with no
CDN or external resources.

## How to play

- **Aim** with the mouse — the dotted line previews the stone's curling path
  and the ghost stone marks where it should stop.
- **Hold and release** (mouse, touch, Space, or the Throw button) to charge
  and deliver. The power meter marks draw weight.
- **Wheel / ↑ ↓** adjust power, **Q / E** set the curl (rotation) from
  strong-up to strong-down.
- **Sweep** while your stone slides — hold **S**, the mouse, or the Sweep
  button. Sweeping lowers friction and straightens the line, so the stone
  runs farther; the brush and its trail are drawn on the ice.
- Stones collide with real momentum transfer: hit-and-stick, run-backs and
  take-outs all work. A stone stopping short of the hog line without touching
  anything is removed; stones past the back line are out.
- Scoring is standard: only the team closest to the button scores, one point
  per stone closer than the opponent's best. The loser of an end gets the
  hammer (last stone) in the next; the 🔨 in the scoreboard shows who holds
  it. **R** or Restart starts a new match.

Extra modes: `?demo=1&seed=N` runs an AI-vs-AI match, `?test=1` runs the
logic self-test, `?seed=N` fixes the AI's randomness.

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
    ├── index.html        # page, buttons, module entry
    └── src/
        ├── config.js     # sheet geometry, match format, colours
        ├── random.js     # seeded RNG for repeatable demo/shot scenes
        ├── world.js      # match rules, stone physics, AI opponent
        ├── input.js      # pointer, touch and keyboard input
        ├── render.js     # canvas drawing: sheet, house, stones, HUD
        ├── shots.js      # staged screenshot scenes (real match states)
        └── main.js       # boot, game loop, sound, self-test
```

## Status and remaining submission steps

Local entry only — nothing has been submitted. Still to do, each needing the
owner's explicit go-ahead:

1. **Screenshots**: `screenshots/` must hold 3 real renders of this game
   (1280×720, each ≤256 KiB) named as in `shots.json`
   (`1-match.jpg`, `2-sweep.jpg`, `3-end.jpg`). The staged scenes are ready
   at `?shot=match&seed=1`, `?shot=sweep&seed=1`, `?shot=end&seed=1`;
   capture them in a real browser. Until then `node main.ts` correctly
   refuses to write a dossier.
2. Create the public GitHub repository under the owner's account and push
   this directory.
3. Prepare the timestamped build transcript in the format the platform
   accepts.
4. Sign in to make.fun, link the repository/wallet as required, run the
   platform's pre-submit checks, and submit before the deadline
   (2027-01-05 05:25 Asia/Shanghai; Round 3 node 2027-01-03 11:25).
   Entry is free — do not pay any entry fee.
