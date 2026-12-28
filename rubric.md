# Rubric — Ember Duel (yes/no, 1 point each)

## Visual
- [ ] AI and player panels are visually distinct and labeled
- [ ] HP is shown as both a bar and a numeric value for both sides
- [ ] Each card face shows name, energy cost, and effect text
- [ ] Card types are distinguishable by color or icon
- [ ] Unaffordable cards are visibly disabled (dimmed / not clickable)
- [ ] Current turn / game-over state is clearly displayed
- [ ] Layout is usable at mobile width (≈375px) without horizontal scrolling
- [ ] Battle log is visible and updates after each play

## Function
- [ ] Game starts with 30 HP, 3 energy, 5-card hand for the player
- [ ] Clicking an affordable attack card reduces AI HP (after block) and spends energy
- [ ] Block absorbs damage before HP and resets at the owner's next turn
- [ ] Heal restores HP but never above max HP
- [ ] Utility card (draw and/or energy) produces its stated effect
- [ ] End Turn triggers AI plays, then returns control with energy refreshed and cards drawn
- [ ] Reducing AI HP to 0 shows a win state and blocks further plays
- [ ] Player HP reaching 0 shows a lose state
- [ ] Restart resets HP, energy, hand, deck, and log to a fresh game
- [ ] Game runs from `file://` with no network requests and no console errors

## Quantitative
- [ ] At least 6 distinct card types; deck has at least 15 cards
- [ ] Hand size never exceeds 8; total cards per side are conserved (hand+deck+discard constant)
- [ ] A full game terminates with a winner within 200 player actions in simulation
- [ ] Automated verifier (`node tests/verifier.js`) exits 0 with 0 failures
- [ ] Zero external assets (no http/https URLs in HTML/CSS/JS)

Passing bar: ≥ 20/23 with all Function items = yes.
