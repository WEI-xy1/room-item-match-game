# Room Item Match — English

> A stacked match-3 puzzle: tap the items on top, drop them into the tray, clear 3 identical ones. Empty the room to win.
> 30 levels · 9-slot tray (2 slots unlocked by watching an ad) · pass rates precisely calibrated

![Level 1](preview/game-1.png)

## Play

Zero dependencies — just open `index.html` in a browser.

If `localStorage` is blocked for local files, run the bundled static server:

```bash
node tools/serve.js          # port 8000
node tools/serve.js 8080     # custom port
```

Then open <http://localhost:8000>. The terminal prints a LAN URL for testing on a phone over the same Wi-Fi.

## Rules

| Item | Rule |
|---|---|
| Board | Multiple stacked layers; upper tiles cover lower ones. Only **free** (uncovered) tiles can be tapped |
| Action | Tap a free tile → it flies into the tray |
| Match | 3 identical items in the tray clear automatically |
| Tray | **9 slots total**; **7 open by default**, **each ad unlocks 1 more slot** (7→8→9, per run) |
| Lose | Tray is full and nothing can be matched |
| Win | Board and tray are both empty |
| Props | Undo / Remove 3 / Shuffle / Hint — one each, refillable via ad |

## Difficulty

Target pass rates (calibrated, not guessed):

| Level | Target |
|---|---|
| 1 | **90%** (tutorial) |
| 2 | **30%** |
| 3 | **20%** |
| 4 | **10%** |
| 5+ | −1% per level (9%, 8%, 7% …) |
| 13–30 | **1%** (floor) |

Measured accuracy: **mean error 0.20%**, max 0.65%. Every level hits its target; nothing is unreachable — the 1% target lands at `h=0.938`, inside the parameter range rather than pinned to its boundary.

### Why this is trustworthy

1. **Reverse generation** — the board is filled, then triples of currently-free tiles are removed and assigned the same item type. That removal order *is* a valid solution, so **every board is guaranteed solvable**.
2. **Player simulator** — models skill tiers (novice / normal / expert) that genuinely pick, stack, match and lose.
3. **Monte Carlo bisection** — pass rate is monotone in `h`, so the tool bisects directly: bracket the target with `h=0` and `h=1`, then halve the interval (~12 evaluations to `h` within 1e-3). Sample size is derived from the target, and the search and the reported figure use different random seeds so a result is never validated on the data it was fitted to.

> The parameter family was widened once: `depthF` cap 2.1 → 3.6 layers, tile cap 96 → 180. The old family bottomed out near 4% at `h=1`, which cannot reach a 1% target; with deeper stacking 1% sits at `h=0.938` and the boards remain 100% solvable.

## Project layout

| File | Purpose |
|---|---|
| `index.html` | Screens: home / level map / game |
| `css/style.css` | Styling and animation |
| `js/engine.js` | Board generation, guaranteed solve path, occlusion, simulator, shuffle regeneration |
| `js/levels.js` | Difficulty parameter family, grid fitting, targets |
| `js/levels.data.js` | Generated per-level parameters — do not edit by hand |
| `js/scenery.js` | 10 hand-drawn room backdrops (inline SVG, no assets) |
| `js/sound.js` | WebAudio-synthesised SFX (no asset files) |
| `js/store.js` | Local save |
| `js/app.js` | Interaction layer |
| `tools/calibrate.js` | Difficulty calibration |
| `tools/test-engine.js` | Engine unit tests |
| `tools/e2e.js` | End-to-end browser test over CDP (no dependencies) |
| `tools/serve.js` | Static server |
| `tools/verify-rooms.js` | Room backdrops + per-ad slot unlock check |
| `tools/render-scenes.js` | Export every room scene to PNG |

## Tests

```bash
node tools/test-engine.js      # structure, solvability, occlusion, shuffle, curve
node tools/e2e.js              # real Chrome, full flow + screenshots
GAMES=480 node tools/calibrate.js   # re-calibrate (~3 min)
```

## Known limitations

This is a playable prototype, not a shippable product:

- **Ads are a 5-second placeholder**, not wired to a real rewarded-video SDK. All of it lives in `playAd()`.
- **Art is emoji placeholders** — 10 rooms × 9 items = 90 icons need real artwork.
- No analytics, no backend, no age rating / privacy policy.
- The simulator's skill distribution is an assumption. Replace it with real telemetry and re-run calibration before launch.
- Delete the `window.__RIMG` debug hook before shipping.
