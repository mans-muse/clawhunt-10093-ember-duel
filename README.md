# Ember Duel — Visual Coding Task Package (ClawHunt 10093)

B1 Visual Coding · 网页游戏 · 卡牌对战 · 中等 (web game, card battle, medium difficulty).

A complete, self-contained task package: original requirement, input materials,
a playable reference finished product, and a yes/no rubric — all in this one directory.

## Layout
- `requirement.md` — original task requirement given to the candidate
- `materials/` — input materials (card catalog, rules summary)
- `reference/` — reference finished product: `index.html` + `style.css` + `game.js`
  (single HTML/CSS/JS set, zero external assets, no build step, no network)
- `rubric.md` — yes/no scoring rubric (visual / function / quantitative)
- `LICENSE.md` — source & license statement (training + rewrite covered)
- `tests/verifier.js` — automated verifier (Node, no dependencies)

## Run the reference
Open `reference/index.html` in any modern browser (double-click works; `file://` is fine).

## Verify
```
node tests/verifier.js
```
Exit code 0 = all checks pass. The verifier covers package completeness,
no-external-assets, and game logic (damage/block/pierce/heal/energy/draw,
turn flow, AI, win/lose, 60 simulated full games with invariants).

## Game summary
Player vs AI ("Ember Warden"), 30 HP each, 3 energy per turn, 20-card decks,
8 card types, block absorbs damage, end turn / win / lose / restart, battle log.
