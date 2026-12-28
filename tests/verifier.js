'use strict';
/* Verifier for Ember Duel (ClawHunt 10093). Run: node tests/verifier.js  (exit 0 = pass) */
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const G = require(path.join(root, 'reference', 'game.js'));
let pass = 0, fail = 0;
function check(name, cond){ if(cond){ pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name); } }
function read(p){ return fs.readFileSync(path.join(root,p),'utf8'); }

/* --- static / package checks --- */
for(const f of ['README.md','requirement.md','rubric.md','LICENSE.md','reference/index.html','reference/style.css','reference/game.js','materials/card-catalog.md','materials/rules-summary.md'])
  check('file exists: '+f, fs.existsSync(path.join(root,f)));
const html = read('reference/index.html'), css = read('reference/style.css'), js = read('reference/game.js');
check('no external http(s) assets in html/css/js', !/https?:\/\//.test(html+css+js));
check('html has hand/end-turn/restart/log hooks', ['id="hand"','id="end-turn"','id="restart"','id="log"','id="turn-label"'].every(s=>html.includes(s)));
check('html loads local style.css and game.js', html.includes('style.css') && html.includes('game.js'));
check('css defines card + hpbar styles', css.includes('.card') && css.includes('.hpbar'));
check('rubric has yes/no items', (read('rubric.md').match(/- \[ \]/g)||[]).length >= 15);
check('license covers training and rewrite', /training/i.test(read('LICENSE.md')) && /rewrite/i.test(read('LICENSE.md')));

check('license forbids nothing (no prohibition)', !/prohibit|forbidden|not allowed|禁止/i.test(read('LICENSE.md')));
check('ui render function present', /function render\(\)/.test(js) && js.includes("$('hand')") && js.includes("$('log')"));
check('ui card click plays card', js.includes('b.onclick') && js.includes("playCard(state,'player',i)"));
check('ui restart wired', js.includes("$('restart').onclick") && js.includes('createGame'));
check('ui end-turn wired', js.includes("$('end-turn').onclick") && js.includes('endTurn(state)'));
check('ui battle log rendered', js.includes('state.log.slice') && js.includes('<li>'));
check('css mobile responsive', css.includes('@media(max-width:560px)'));
check('html viewport meta', html.includes('name="viewport"'));
check('game.js substantive', js.length>3000);

/* --- logic checks --- */
let s = G.createGame(42);
check('initial HP 30/30', s.player.hp===30 && s.ai.hp===30);
check('initial energy 3', s.player.energy===3 && s.ai.energy===3);
check('initial hand 5 each, deck 15 each', s.player.hand.length===5 && s.ai.hand.length===5 && s.player.deck.length===15);
check('deterministic seed', JSON.stringify(G.createGame(42).player.hand)===JSON.stringify(s.player.hand));
check('deck recipe is 20 cards', G.DECK_RECIPE.length===20);
check('all recipe cards defined', G.DECK_RECIPE.every(id=>!!G.defOf(id)));
check('8 distinct card types', G.CARD_DEFS.length===8);

// attack + block absorption
s = G.createGame(7); s.player.hand=['strike']; s.player.energy=3; s.ai.block=4; const hpBefore=s.ai.hp;
let r = G.playCard(s,'player',0);
check('attack playable, costs energy', r.ok && s.player.energy===2);
check('block absorbs first (6 dmg vs 4 block = 2 HP loss)', s.ai.hp===hpBefore-2 && s.ai.block===0);
check('played card goes to discard', s.player.discard.includes('strike') && s.player.hand.length===0);
// pierce ignores block
s = G.createGame(7); s.player.hand=['pierce']; s.ai.block=10; const h2=s.ai.hp; G.playCard(s,'player',0);
check('pierce ignores block', s.ai.hp===h2-8 && s.ai.block===10);
// insufficient energy rejected, state unchanged
s = G.createGame(7); s.player.hand=['heavy']; s.player.energy=1; r=G.playCard(s,'player',0);
check('unaffordable card rejected unchanged', !r.ok && s.player.hand.length===1 && s.player.energy===1);
// invalid index rejected
check('invalid hand index rejected', !G.playCard(s,'player',9).ok);
// heal caps at max
s = G.createGame(7); s.player.hand=['mend']; s.player.hp=28; G.playCard(s,'player',0);
check('heal caps at max HP', s.player.hp===30);
// block / energy / draw
s = G.createGame(7); s.player.hand=['guard','surge','insight']; s.player.energy=3;
G.playCard(s,'player',0); check('block card adds block', s.player.block===7);
G.playCard(s,'player',0); check('energy card adds energy (3-1+1=3)', s.player.energy===3);
const handBefore=s.player.hand.length; G.playCard(s,'player',0);
check('draw card draws 2', s.player.hand.length===handBefore-1+2);
// end turn: AI acts, turn increments, player refreshed
s = G.createGame(99); s.player.energy=0; s.player.block=9; const t0=s.turn; r=G.endTurn(s);
check('end turn ok, back to player, turn+1', r.ok && s.phase==='player' && s.turn===t0+1);
check('player energy refreshed to 3, block reset', s.player.energy===3 && s.player.block===0);
check('log records AI turn', s.log.some(l=>l.includes('Ember Warden')));
// win / lose
s = G.createGame(7); s.player.hand=['heavy']; s.ai.hp=5; G.playCard(s,'player',0);
check('lethal attack => player wins, phase over', s.winner==='player' && s.phase==='over' && s.ai.hp===0);
check('no plays after game over', !G.playCard(s,'player',0).ok && !G.endTurn(s).ok);
s = G.createGame(7); s.player.hp=3; s.ai.hand=['heavy','heavy']; s.ai.deck=[]; G.endTurn(s);
check('AI lethal => ai wins', s.winner==='ai' && s.player.hp===0);
// full simulated games terminate with a winner, invariants hold
let terminated=0, invariantOk=true;
for(let seed=1; seed<=60; seed++){
  const g=G.createGame(seed*137); let steps=0;
  while(g.phase!=='over' && steps++<200){
    // greedy player: play first affordable card, else end turn
    const idx=g.player.hand.findIndex(id=>G.defOf(id).cost<=g.player.energy);
    if(idx>=0) G.playCard(g,'player',idx); else G.endTurn(g);
    for(const f of [g.player,g.ai]){
      if(f.hp<0||f.hp>f.maxHp||f.energy<0||f.block<0||f.hand.length>8) invariantOk=false;
      if(f.hand.length+f.deck.length+f.discard.length!==20) invariantOk=false;
    }
  }
  if(g.phase==='over' && g.winner) terminated++;
}
check('60 simulated games all terminate with winner', terminated===60);
check('invariants hold in simulation (HP/energy/hand/card conservation=20)', invariantOk);
// reshuffle when deck empty
s=G.createGame(7); s.player.deck=[]; s.player.discard=['strike','guard','mend']; s.player.hand=[];
const drew=G.drawCards(s.player,2,()=>0.5);
check('discard reshuffles into deck when empty', drew===2 && s.player.hand.length===2);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail===0?0:1);
