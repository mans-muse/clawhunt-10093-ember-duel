'use strict';
/* Ember Duel — original card battle. Pure logic + optional DOM UI. No external assets. */
const CARD_DEFS = [
  { id:'strike',  name:'Ember Strike', cost:1, type:'attack', value:6,  text:'Deal 6 damage.' },
  { id:'heavy',   name:'Cinder Slam',  cost:2, type:'attack', value:11, text:'Deal 11 damage.' },
  { id:'guard',   name:'Ash Guard',    cost:1, type:'block',  value:7,  text:'Gain 7 block.' },
  { id:'wall',    name:'Basalt Wall',  cost:2, type:'block',  value:13, text:'Gain 13 block.' },
  { id:'mend',    name:'Warm Mend',    cost:1, type:'heal',   value:6,  text:'Heal 6 HP.' },
  { id:'surge',   name:'Spark Surge',  cost:0, type:'energy', value:1,  text:'Gain 1 energy.' },
  { id:'insight', name:'Flame Insight',cost:1, type:'draw',   value:2,  text:'Draw 2 cards.' },
  { id:'pierce',  name:'Piercing Bolt',cost:2, type:'pierce', value:8,  text:'Deal 8 damage ignoring block.' },
];
const DECK_RECIPE = ['strike','strike','strike','strike','heavy','heavy','guard','guard','guard','wall','mend','mend','surge','surge','insight','insight','pierce','pierce','strike','guard'];
function rng(seed){ let s = (seed>>>0) || 1; return function(){ s ^= s<<13; s ^= s>>>17; s ^= s<<5; s>>>=0; return s/4294967296; }; }
function shuffle(arr, rand){ const a=arr.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(rand()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; }
function makeFighter(name){ return { name, hp:30, maxHp:30, block:0, energy:3, maxEnergy:3, deck:[], hand:[], discard:[] }; }
function drawCards(f, n, rand){
  let drawn=0;
  for(let i=0;i<n;i++){
    if(f.hand.length>=8) break;
    if(f.deck.length===0){ if(f.discard.length===0) break; f.deck=shuffle(f.discard, rand); f.discard=[]; }
    f.hand.push(f.deck.pop()); drawn++;
  }
  return drawn;
}
function createGame(seed){
  const rand = rng(seed===undefined?20261228:seed);
  const state = { seed: seed===undefined?20261228:seed, turn:1, phase:'player', winner:null, log:[], player:makeFighter('You'), ai:makeFighter('Ember Warden') };
  state._rand = rand;
  for(const f of [state.player, state.ai]){ f.deck = shuffle(DECK_RECIPE, rand); drawCards(f,5,rand); }
  state.log.push('Duel started. Your turn.');
  return state;
}
function defOf(id){ return CARD_DEFS.find(c=>c.id===id); }
function dealDamage(target, amount, ignoreBlock){
  let remaining = amount;
  if(!ignoreBlock && target.block>0){ const absorbed=Math.min(target.block, remaining); target.block-=absorbed; remaining-=absorbed; }
  target.hp = Math.max(0, target.hp-remaining);
  return remaining;
}
function checkWinner(state){
  if(state.ai.hp<=0 && state.player.hp>0) state.winner='player';
  else if(state.player.hp<=0 && state.ai.hp>0) state.winner='ai';
  else if(state.player.hp<=0 && state.ai.hp<=0) state.winner='draw';
  if(state.winner) state.phase='over';
  return state.winner;
}
function playCard(state, actorKey, handIndex){
  if(!state || typeof state!=='object') return { ok:false, error:'invalid state' };
  if(state.phase==='over') return { ok:false, error:'game over' };
  if(actorKey!=='player' && actorKey!=='ai') return { ok:false, error:'invalid actor' };
  if(state.phase!==actorKey) return { ok:false, error:'not your turn' };
  const actor = state[actorKey]; const foe = actorKey==='player'?state.ai:state.player;
  if(!actor || !Array.isArray(actor.hand)) return { ok:false, error:'invalid actor' };
  if(!Number.isInteger(handIndex) || handIndex<0 || handIndex>=actor.hand.length) return { ok:false, error:'invalid hand index' };
  const id = actor.hand[handIndex]; const card = defOf(id);
  if(!card) return { ok:false, error:'invalid card' };
  if(actor.energy < card.cost) return { ok:false, error:'not enough energy' };
  actor.energy -= card.cost;
  actor.hand.splice(handIndex,1); actor.discard.push(id);
  let detail='';
  if(card.type==='attack'){ const dealt=dealDamage(foe,card.value,false); detail=`dealt ${dealt} damage`; }
  else if(card.type==='pierce'){ const dealt=dealDamage(foe,card.value,true); detail=`dealt ${dealt} piercing damage`; }
  else if(card.type==='block'){ actor.block+=card.value; detail=`gained ${card.value} block`; }
  else if(card.type==='heal'){ const before=actor.hp; actor.hp=Math.min(actor.maxHp, actor.hp+card.value); detail=`healed ${actor.hp-before} HP`; }
  else if(card.type==='energy'){ actor.energy+=card.value; detail=`gained ${card.value} energy`; }
  else if(card.type==='draw'){ const d=drawCards(actor,card.value,state._rand); detail=`drew ${d} card(s)`; }
  state.log.push(`${actor.name} played ${card.name}: ${detail}.`);
  checkWinner(state);
  return { ok:true, card:id, detail };
}
function startTurn(state, actorKey){
  const f=state[actorKey]; f.block=0; f.energy=f.maxEnergy; drawCards(f,2,state._rand);
}
function aiTakeTurn(state){
  // Deterministic greedy AI: lethal/pierce > attack > heal when low > block > utility, cheapest first within tier.
  let guard=0;
  while(state.phase!=='over' && guard++<20){
    const ai=state.ai;
    const playable = ai.hand.map((id,i)=>({id,i,card:defOf(id)})).filter(x=>x.card.cost<=ai.energy);
    if(playable.length===0) break;
    const score = x => {
      // Lethal must account for block: pierce ignores it, attack does not.
      if(x.card.type==='pierce' && state.player.hp<=x.card.value) return 100;
      if(x.card.type==='attack' && state.player.hp+state.player.block<=x.card.value) return 100;
      if(x.card.type==='heal' && ai.hp<=14) return 80;
      if(x.card.type==='attack'||x.card.type==='pierce') return 60+x.card.value;
      if(x.card.type==='block' && ai.block<6) return 40+x.card.value;
      if(x.card.type==='energy'||x.card.type==='draw') return 30;
      if(x.card.type==='heal') return 10;
      return 20;
    };
    playable.sort((a,b)=>score(b)-score(a)||a.card.cost-b.card.cost);
    const pick=playable[0];
    if(score(pick)<=10 && ai.hp>20) break; // don't waste heal at full-ish HP
    const r=playCard(state,'ai',pick.i);
    if(!r.ok) break;
  }
}
function endTurn(state){
  if(state.phase==='over') return { ok:false, error:'game over' };
  if(state.phase!=='player') return { ok:false, error:'not player turn' };
  state.phase='ai'; state.log.push('— Ember Warden turn —');
  startTurn(state,'ai'); aiTakeTurn(state); checkWinner(state);
  if(state.phase!=='over'){
    state.turn++; state.phase='player'; startTurn(state,'player');
    state.log.push(`— Turn ${state.turn}: your move —`);
  }
  return { ok:true, winner:state.winner };
}
const api = { CARD_DEFS, DECK_RECIPE, createGame, playCard, endTurn, dealDamage, checkWinner, defOf, drawCards };
if(typeof module!=='undefined' && module.exports) module.exports=api;

/* ---------- Browser UI (skipped under Node) ---------- */
if(typeof document!=='undefined'){
  let state = createGame(20261228); // fixed seed: deterministic UI/restart
  const $ = id => document.getElementById(id);
  function fighterHTML(f, label){
    const pct = Math.max(0, Math.round(f.hp/f.maxHp*100));
    return `<h2>${label}</h2><div class="hpbar"><div class="hpfill" style="width:${pct}%"></div></div>
      <p class="stats">HP ${f.hp}/${f.maxHp} · Block ${f.block} · Energy ${f.energy}/${f.maxEnergy} · Deck ${f.deck.length} · Discard ${f.discard.length}</p>`;
  }
  function render(){
    $('ai-panel').innerHTML = fighterHTML(state.ai,'Ember Warden (AI)') + `<p class="stats">AI hand: ${state.ai.hand.length} card(s)</p>`;
    $('player-panel').innerHTML = fighterHTML(state.player,'You');
    $('turn-label').textContent = state.phase==='over'
      ? (state.winner==='player'?'Victory!':state.winner==='ai'?'Defeat':'Draw')
      : `Turn ${state.turn} — your move`;
    const hand=$('hand'); hand.innerHTML='';
    state.player.hand.forEach((id,i)=>{
      const c=defOf(id); const b=document.createElement('button');
      b.className='card card-'+c.type; b.disabled = state.phase!=='player' || c.cost>state.player.energy;
      b.innerHTML=`<strong>${c.name}</strong><span class="cost">${c.cost} ⚡</span><span>${c.text}</span>`;
      b.setAttribute('aria-label', `Play ${c.name}, cost ${c.cost}: ${c.text}`);
      b.onclick=()=>{ playCard(state,'player',i); render(); };
      hand.appendChild(b);
    });
    $('end-turn').disabled = state.phase!=='player';
    $('log').innerHTML = state.log.slice(-12).map(l=>`<li>${l}</li>`).join('');
    $('log').scrollTop = $('log').scrollHeight;
  }
  document.addEventListener('DOMContentLoaded', ()=>{
    $('end-turn').onclick=()=>{ endTurn(state); render(); };
    $('restart').onclick=()=>{ state=createGame(20261228); render(); };
    render();
  });
}
