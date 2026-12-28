# Original Requirement — Card Battle Web Game (中等 / Medium)

## Scene
Build a playable **card battle web game** (player vs AI) as a single
HTML/CSS/JS page set. No external assets, no libraries, no build step;
it must run by opening the HTML file in a browser.

## Functional requirements
1. Player and AI each have HP (30), energy (3 per turn), a hand of cards,
   a draw deck, and a discard pile.
2. At least 6 distinct card types covering: attack, block/defense, heal,
   and at least one utility effect (draw or energy). Each card shows name,
   energy cost, and effect text.
3. Player can play affordable cards by clicking; unaffordable cards are
   visibly disabled and cannot be played.
4. Damage is absorbed by block first; HP never goes below 0 or above max.
5. "End Turn" passes play to the AI, which plays its own cards with a
   visible result in a battle log, then returns control with refreshed
   energy and new cards drawn.
6. Win, lose (and draw if applicable) states are detected and displayed;
   no further plays are accepted after the game ends.
7. A Restart control starts a fresh game.
8. A battle log records plays and turn changes.

## Visual requirements
- Distinct panels for AI and player, HP bars, readable card faces,
  clear turn indicator, responsive layout down to mobile width.

## Deliverable
One directory/repo containing: this requirement, input materials,
the finished game, and a yes/no rubric. Source must be original or
licensed for training use and rewriting (see LICENSE.md).
