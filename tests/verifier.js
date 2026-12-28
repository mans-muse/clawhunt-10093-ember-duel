'use strict';
/* Verifier for Ember Duel (ClawHunt 10093). Run: node tests/verifier.js  (exit 0 = pass) */
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const G = require(path.join(root, 'reference', 'game.js'));
let pass = 0, fail = 0;
function check(name, cond){ if(cond){ pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name); } }
function read(p){ return fs.readFileSync(path.join(root,p),'utf8'); }

/* --- comment stripping + semantic UI extraction (GPT counterexamples) --- */
function stripComments(src){
  let out='', i=0; const n=src.length;
  while(i<n){
    const c=src[i];
    if(c==="'"||c==='"'||c==='`'){
      const q=c; out+=c; i++;
      while(i<n){ out+=src[i]; if(src[i]==='\\'){ if(i+1<n){out+=src[i+1]; i+=2; continue;} }
        else if(src[i]===q){ i++; break; } i++; }
    } else if(c==='/'&&src[i+1]==='/'){ while(i<n&&src[i]!=='\n') i++; }
    else if(c==='/'&&src[i+1]==='*'){ i+=2; while(i+1<n&&!(src[i]==='*'&&src[i+1]==='/')){ if(src[i]==='\n')out+='\n'; i++; } i+=2; }
    else { out+=c; i++; }
  }
  return out;
}
function bodyAt(code, openIdx){ // brace-match from '{' at openIdx, skipping strings/templates
  if(openIdx<0) return '';
  let depth=0, i=openIdx;
  while(i<code.length){
    const c=code[i];
    if(c==="'"||c==='"'||c==='`'){ const q=c; i++;
      while(i<code.length){ if(code[i]==='\\') i+=2; else if(code[i]===q){ i++; break; } else i++; }
      continue; }
    if(c==='{') depth++;
    else if(c==='}'){ depth--; if(depth===0) return code.slice(openIdx+1,i); }
    i++;
  }
  return '';
}
function fnBody(code, re){ const m=code.match(re); if(!m) return ''; return bodyAt(code, code.indexOf('{', m.index)); }
function handlerBody(code, re){ const m=code.match(re); if(!m) return null;
  const brace=code.indexOf('{', m.index+m[0].length);
  const semi=code.indexOf(';', m.index+m[0].length);
  if(brace<0||(semi>=0&&semi<brace)) return ''; // e.g. onclick=null / no block body
  return bodyAt(code, brace); }


/* alias resolution: const play = playCard; const el = $; etc. must not false-fail */
function aliasesOf(code, name){
  const set=new Set([name]);
  let changed=true;
  while(changed){ changed=false;
    for(const m of code.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*([A-Za-z_$][\w$]*)\s*;/g)){
      if(set.has(m[2]) && !set.has(m[1])){ set.add(m[1]); changed=true; }
    }
  }
  return [...set];
}
function callRe(code, name, argsPat){
  const names=aliasesOf(code,name).map(n=>n.replace(/\$/g,'\\$')).join('|');
  return new RegExp('\\b(?:'+names+')\\s*\\(\\s*'+argsPat);
}

/* --- static / package checks --- */
for(const f of ['README.md','requirement.md','rubric.md','LICENSE.md','reference/index.html','reference/style.css','reference/game.js','materials/card-catalog.md','materials/rules-summary.md'])
  check('file exists: '+f, fs.existsSync(path.join(root,f)));
const html = read('reference/index.html'), css = read('reference/style.css'), jsRaw = read('reference/game.js');
const js = stripComments(jsRaw);
check('no external http(s) assets in html/css/js', !/https?:\/\//.test(html+css+js));
check('html has hand/end-turn/restart/log hooks', ['id="hand"','id="end-turn"','id="restart"','id="log"','id="turn-label"'].every(s=>html.includes(s)));
check('html loads local style.css and game.js', html.includes('style.css') && html.includes('game.js'));
check('css defines card + hpbar styles', css.includes('.card') && css.includes('.hpbar'));
check('rubric has yes/no items', (read('rubric.md').match(/- \[ \]/g)||[]).length >= 15);
check('license covers training and rewrite', /training/i.test(read('LICENSE.md')) && /rewrite/i.test(read('LICENSE.md')));

check('license forbids nothing (no prohibition)', !/prohibit|forbidden|not allowed|禁止/i.test(read('LICENSE.md')));
const dollarNames=aliasesOf(js,'$').map(n=>n.replace(/\$/g,'\\$')).join('|');
const elCall=id=>new RegExp('(?<![\\w$])(?:'+dollarNames+')\\s*\\(\\s*[\'"]'+id+'[\'"]\\s*\\)');
check('ui render function present', /(function\s+render\s*\(\s*\)|(?:const|let|var)\s+render\s*=\s*(?:\(\s*\)\s*=>|function\s*\(\s*\)))/.test(js) && elCall('hand').test(js) && elCall('log').test(js));
check('ui card click plays card', (/\b[A-Za-z_$][\w$]*\.onclick\b/.test(js)||/\b[A-Za-z_$][\w$]*\.addEventListener\(\s*'click'/.test(js)) && callRe(js,'playCard',"state\\s*,\\s*'player'\\s*,\\s*[A-Za-z_$][\\w$]*").test(js));
check('ui restart wired', new RegExp('(?:'+dollarNames+')\\s*\\(\\s*[\'"]restart[\'"]\\s*\\)\\s*\\.(?:onclick|addEventListener\\(\\s*[\'"]click[\'"])').test(js) && callRe(js,'createGame','').test(js));
check('ui end-turn wired', new RegExp('(?:'+dollarNames+')\\s*\\(\\s*[\'"]end-turn[\'"]\\s*\\)\\s*\\.(?:onclick|addEventListener\\(\\s*[\'"]click[\'"])').test(js) && callRe(js,'endTurn','state').test(js));
check('ui battle log rendered', js.includes('state.log.slice') && js.includes('<li>'));
check('css mobile responsive', /@media\s*\(\s*max-width\s*:\s*560px\s*\)/.test(css));
check('html viewport meta', html.includes('name="viewport"'));
check('game.js substantive', js.length>3000);
/* script must actually execute in browser: type absent/module/text/javascript */
const scriptTags=[...html.matchAll(/<script\b([^>]*)>/gi)].map(m=>m[1]);
const gameScript=scriptTags.find(a=>/src\s*=\s*(?:"game\.js"|'game\.js'|game\.js(?=[\s>]))/.test(a));
const typeM=gameScript&&gameScript.match(/type\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
const typeVal=typeM?(typeM[1]??typeM[2]??typeM[3]??'').trim().toLowerCase():null;
check('html game.js script type executable (absent/module/text/javascript, quoted or not)',
  !!gameScript && (typeVal===null || ['module','text/javascript','application/javascript'].includes(typeVal)));
/* cards must receive clicks: no pointer-events:none on card/hand/button/universal selectors, nor inline */
const cssNoComments=css.replace(/\/\*[\s\S]*?\*\//g,'');
const peBad=[...cssNoComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)].some(m=>
  /pointer-events\s*:\s*none/i.test(m[2]) &&
  /(^|[\s,>+~])(\*|button|body|main|\.card|\.hand|#hand|\.board)([\s,>+~:.#\[]|$)/.test(m[1]));
check('css/inline no pointer-events:none on cards',
  !peBad && !/pointer-events\s*:\s*none/i.test(html)
  && !/pointerEvents\s*=\s*['"]none['"]/.test(js)
  && !/setProperty\(\s*['"]pointer-events['"]\s*,\s*['"]none['"]/.test(js));
/* hand/cards/log/board must be visible: no display:none/visibility:hidden */
const hideBad=[...cssNoComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)].some(m=>
  /(display\s*:\s*none|visibility\s*:\s*(hidden|collapse))/i.test(m[2]) &&
  /(^|[\s,>+~])(\*|button|body|main|section|ul|\.card|\.hand|#hand|\.log|#log|\.board|\.panel|\.controls|#end-turn|#restart|#turn-label)([\s,>+~:.#\[]|$)/.test(m[1]));
check('css/inline/js no display:none/visibility:hidden on hand/card/log/board',
  !hideBad
  && !/style\s*=\s*["'][^"']*(display\s*:\s*none|visibility\s*:\s*hidden)/i.test(html)
  && !/\.style\.(display|visibility)\s*=\s*['"](none|hidden|collapse)['"]/.test(js)
  && !/setProperty\(\s*['"](display|visibility)['"]\s*,\s*['"](none|hidden|collapse)['"]/.test(js));


/* --- semantic UI checks: empty callbacks / dead render must FAIL --- */
const renderBody = fnBody(js, /function\s+render\s*\(\s*\)/) || fnBody(js, /(?:const|let|var)\s+render\s*=\s*(?:\(\s*\)\s*=>|function\s*\(\s*\))/);
const _el='(?:'+dollarNames+')\\s*\\(\\s*[\'"]';
const restartBody = handlerBody(js, new RegExp(_el+'restart[\'"]\\s*\\)\\.onclick\\s*=\\s*(?:\\(\\s*\\)\\s*=>|function\\s*\\(\\s*\\))'))
  || handlerBody(js, new RegExp(_el+'restart[\'"]\\s*\\)\\.addEventListener\\(\\s*[\'"]click[\'"]\\s*,\\s*(?:\\(\\s*\\)\\s*=>|function\\s*\\(\\s*\\))'));
const endTurnBody = handlerBody(js, new RegExp(_el+'end-turn[\'"]\\s*\\)\\.onclick\\s*=\\s*(?:\\(\\s*\\)\\s*=>|function\\s*\\(\\s*\\))'))
  || handlerBody(js, new RegExp(_el+'end-turn[\'"]\\s*\\)\\.addEventListener\\(\\s*[\'"]click[\'"]\\s*,\\s*(?:\\(\\s*\\)\\s*=>|function\\s*\\(\\s*\\))'));
const cardBody = handlerBody(js, /\b[A-Za-z_$][\w$]*\.onclick\s*=\s*(?:\(\s*\)\s*=>|function\s*\(\s*\))/)
  || handlerBody(js, /\b[A-Za-z_$][\w$]*\.addEventListener\(\s*'click'\s*,\s*(?:\(\s*\)\s*=>|function\s*\(\s*\))/);
check('ui restart callback non-empty, recreates game + renders',
  !!restartBody && callRe(js,'createGame','').test(restartBody) && callRe(js,'render','').test(restartBody));
check('ui card callback non-empty, plays card + renders',
  !!cardBody && callRe(js,'playCard',"state\\s*,\\s*'player'\\s*,\\s*[A-Za-z_$][\\w$]*").test(cardBody) && callRe(js,'render','').test(cardBody));
check('ui end-turn callback non-empty, ends turn + renders',
  !!endTurnBody && callRe(js,'endTurn','state').test(endTurnBody) && callRe(js,'render','').test(endTurnBody));
check('ui render does not return immediately',
  renderBody.trim().length>0 && !/^\s*return\b/.test(renderBody));
check('ui render appends card buttons to hand',
  /\.appendChild\s*\(\s*[A-Za-z_$][\w$]*\s*\)/.test(renderBody) || /\.append\s*\(/.test(renderBody));
check('ui render updates battle log DOM from state.log',
  new RegExp('(?:'+dollarNames+')\\s*\\(\\s*[\'"]log[\'"]\\s*\\)\\.innerHTML\\s*=').test(renderBody) && /state\.log/.test(renderBody));
check('ui cards not unconditionally disabled',
  !/\b[A-Za-z_$][\w$]*\.disabled\s*=\s*true\s*;/.test(renderBody)
  && /\b[A-Za-z_$][\w$]*\.disabled\s*=[^;]*(state\.phase|cost\s*>)/.test(renderBody));
const domReadyBody = handlerBody(js, /addEventListener\(\s*'DOMContentLoaded'\s*,\s*(?:\(\s*\)\s*=>|function\s*\(\s*\))/);
const domReadyTop = (domReadyBody||'')
  .replace(new RegExp('(?:'+dollarNames+')\\s*\\(\\s*[\'"](?:end-turn|restart)[\'"]\\s*\\)(?:\\.onclick\\s*=|\\.addEventListener\\(\\s*[\'"]click[\'"]\\s*,)\\s*(?:\\(\\s*\\)\\s*=>|function\\s*\\(\\s*\\))\\s*\\{[^}]*\\}\\s*\\)?;?','g'),'');
check('ui initial render() called on DOMContentLoaded', callRe(js,'render','').test(domReadyTop));

/* --- runtime UI checks: really execute game.js in vm + fake DOM ---
   Static strings cannot pass: callbacks/render must actually run and
   mutate the DOM when clicked. No external packages. */
(function runtimeUI(){
  const vm = require('vm');
  class El{
    constructor(tag){ this.tagName=String(tag||'div').toUpperCase(); this.children=[];
      this._innerHTML=''; this.textContent=''; this.disabled=false; this.className='';
      this.onclick=null; this._listeners={}; this.attributes={}; this.style={};
      this.dataset={}; this.scrollTop=0; this.scrollHeight=100; this.parentNode=null;
      const self=this;
      this.classList={ add(...cs){ const s=new Set(self.className.split(/\s+/).filter(Boolean));
          cs.forEach(c=>s.add(c)); self.className=[...s].join(' '); },
        remove(...cs){ self.className=self.className.split(/\s+/).filter(c=>c&&!cs.includes(c)).join(' '); },
        toggle(c){ this.contains(c)?this.remove(c):this.add(c); },
        contains(c){ return self.className.split(/\s+/).includes(c); } };
    }
    set innerHTML(v){ this._innerHTML=String(v); if(this._innerHTML==='') this.children=[]; }
    get innerHTML(){ return this._innerHTML; }
    appendChild(c){ c.parentNode=this; this.children.push(c); return c; }
    append(...cs){ cs.forEach(c=>this.appendChild(c)); }
    prepend(c){ c.parentNode=this; this.children.unshift(c); }
    insertBefore(c,ref){ const i=this.children.indexOf(ref); c.parentNode=this;
      if(i<0) this.children.push(c); else this.children.splice(i,0,c); return c; }
    replaceChildren(...cs){ this.children=[]; cs.forEach(c=>this.appendChild(c)); }
    removeChild(c){ this.children=this.children.filter(x=>x!==c); return c; }
    remove(){ if(this.parentNode) this.parentNode.removeChild(this); }
    setAttribute(k,v){ this.attributes[k]=String(v); if(k==='class') this.className=String(v); }
    getAttribute(k){ return k in this.attributes?this.attributes[k]:null; }
    addEventListener(t,fn){ (this._listeners[t]=this._listeners[t]||[]).push(fn); }
    removeEventListener(t,fn){ if(this._listeners[t]) this._listeners[t]=this._listeners[t].filter(f=>f!==fn); }
    click(){ if(this.disabled) return false;
      const ev={preventDefault(){},stopPropagation(){},target:this,currentTarget:this};
      if(typeof this.onclick==='function') this.onclick(ev);
      (this._listeners.click||[]).slice().forEach(fn=>fn(ev)); return true; }
    querySelector(){ return null; } querySelectorAll(){ return []; }
  }
  const ids=['ai-panel','player-panel','turn-label','hand','end-turn','restart','log'];
  const els={}; ids.forEach(id=>{ els[id]=new El(id==='end-turn'||id==='restart'?'button':'div'); els[id].id=id; });
  const docListeners={};
  const document={
    getElementById:id=>els[id]||(els[id]=Object.assign(new El('div'),{id})),
    createElement:tag=>new El(tag),
    createTextNode:t=>Object.assign(new El('#text'),{textContent:String(t)}),
    addEventListener:(t,fn)=>{ (docListeners[t]=docListeners[t]||[]).push(fn); },
    removeEventListener:()=>{},
    querySelector:sel=>sel.startsWith('#')?document.getElementById(sel.slice(1)):null,
    querySelectorAll:sel=>{ const e=document.querySelector(sel); return e?[e]:[]; },
    body:new El('body'), documentElement:new El('html'), readyState:'complete',
  };
  const NAMES=['runtime initial render mounts 5 card buttons',
    'runtime initial log + panels + turn label rendered',
    'runtime cards not all disabled (playable card exists)',
    'runtime clicking card plays it (log gains played, DOM re-renders)',
    'runtime end-turn click advances turn (log/label update)',
    'runtime restart click resets game (fresh log, turn 1, 5 cards)',
    'runtime every hand card individually clickable + plays exactly that card',
    'runtime card faces show name + cost + effect text',
    'runtime game-over shows Victory/Defeat/Draw in turn label',
    'runtime AI hand card names not leaked in AI panel/label',
    'runtime second click settles exactly the second clicked card',
    'runtime card face cost exactly matches def cost (not 1->11)',
    'runtime endgame label consistent with HP (defeat path, no Victory on loss)',
    'runtime non-terminal state shows no Victory/Defeat (full-HP AI not forced win)'];
  let done=0;
  const rcheck=(name,cond)=>{ done++; check(name,cond); };
  function boot(){
    const bEls={}; ids.forEach(id=>{ bEls[id]=new El(id==='end-turn'||id==='restart'?'button':'div'); bEls[id].id=id; });
    const bDocListeners={};
    const bDocument={
      getElementById:id=>bEls[id]||(bEls[id]=Object.assign(new El('div'),{id})),
      createElement:tag=>new El(tag),
      createTextNode:t=>Object.assign(new El('#text'),{textContent:String(t)}),
      addEventListener:(t,fn)=>{ (bDocListeners[t]=bDocListeners[t]||[]).push(fn); },
      removeEventListener:()=>{},
      querySelector:sel=>sel.startsWith('#')?bDocument.getElementById(sel.slice(1)):null,
      querySelectorAll:sel=>{ const e=bDocument.querySelector(sel); return e?[e]:[]; },
      body:new El('body'), documentElement:new El('html'), readyState:'complete',
    };
    const sandbox={document:bDocument, console, setTimeout, clearTimeout, setInterval, clearInterval};
    sandbox.window=sandbox; sandbox.globalThis=sandbox;
    sandbox.addEventListener=(t,fn)=>bDocument.addEventListener(t,fn);
    vm.createContext(sandbox);
    vm.runInContext(jsRaw, sandbox, {filename:'reference/game.js'});
    (bDocListeners.DOMContentLoaded||[]).forEach(fn=>fn({preventDefault(){}}));
    const hand=bEls['hand'];
    const cards=()=>hand.children.filter(c=>/card/.test(c.className)||c.tagName==='BUTTON');
    return {els:bEls, hand, log:bEls['log'], cards};
  }
  try{
    const {els, hand, log, cards}=boot();
    rcheck(NAMES[0], cards().length===5 && cards().every(c=>c.innerHTML.length>0));
    rcheck(NAMES[1], /<li>/.test(log.innerHTML) && /Duel started/.test(log.innerHTML)
      && /HP 30\/30/.test(els['player-panel'].innerHTML)
      && /HP 30\/30/.test(els['ai-panel'].innerHTML)
      && /Turn 1/.test(els['turn-label'].textContent));
    rcheck(NAMES[2], cards().length>0 && cards().some(c=>!c.disabled));
    // play a card
    const logBefore=log.innerHTML, firstCard=cards().find(c=>!c.disabled);
    const clicked=firstCard?firstCard.click():false;
    rcheck(NAMES[3], clicked && log.innerHTML!==logBefore && /played/.test(log.innerHTML)
      && cards().length>0 && cards()[0]!==firstCard);
    // end turn
    const logBefore2=log.innerHTML;
    const etClicked=els['end-turn'].click();
    rcheck(NAMES[4], etClicked && log.innerHTML!==logBefore2
      && (/Turn 2/.test(els['turn-label'].textContent)||/Ember Warden/.test(log.innerHTML)));
    // restart
    const rsClicked=els['restart'].click();
    rcheck(NAMES[5], rsClicked && /Duel started/.test(log.innerHTML)
      && !/played/.test(log.innerHTML) && /Turn 1/.test(els['turn-label'].textContent)
      && cards().length===5 && cards().some(c=>!c.disabled));
    // every card individually: fresh boot per index, click exactly that card
    let eachOk=true; const eachDetail=[];
    for(let idx=0; idx<5; idx++){
      const b=boot(); const cs=b.cards(); const card=cs[idx];
      const before=b.log.innerHTML;
      const clickedDef=card?G.CARD_DEFS.find(d=>card.innerHTML.includes(d.name)):null;
      const ok=!!card && !!clickedDef && !card.disabled && card.style.pointerEvents!=='none'
        && card.click() && b.log.innerHTML!==before
        && b.log.innerHTML.includes('played '+clickedDef.name+':')
        && b.cards().length>0 && b.cards()[0]!==card;
      eachDetail.push(idx+':'+(ok?'ok':'FAIL')); if(!ok) eachOk=false;
    }
    console.log('runtime each-card detail:', eachDetail.join(' '));
    rcheck(NAMES[6], eachOk);
    // card faces: name + cost + effect text from CARD_DEFS
    const fb=boot();
    const faceOk=fb.cards().length===5 && fb.cards().every(c=>{
      const def=G.CARD_DEFS.find(d=>c.innerHTML.includes(d.name));
      return !!def && c.innerHTML.includes(def.cost+'') && /⚡|cost/i.test(c.innerHTML)
        && c.innerHTML.includes(def.text);
    });
    rcheck(NAMES[7], faceOk);
    // game over display: drive UI until phase over (click playable, else end turn)
    const gb=boot(); let over=false;
    for(let step=0; step<600 && !over; step++){
      if(/Victory|Defeat|Draw/.test(gb.els['turn-label'].textContent)){ over=true; break; }
      const playable=gb.cards().find(c=>!c.disabled);
      if(playable) playable.click(); else gb.els['end-turn'].click();
    }
    if(/Victory|Defeat|Draw/.test(gb.els['turn-label'].textContent)) over=true;
    rcheck(NAMES[8], over);
    // AI hand leak: AI panel + turn label must contain no card names at start
    const lb=boot();
    const leaked=G.CARD_DEFS.filter(d=>lb.els['ai-panel'].innerHTML.includes(d.name)
      || lb.els['turn-label'].textContent.includes(d.name));
    console.log('runtime ai-leak detail:', leaked.map(d=>d.name).join(',')||'none');
    rcheck(NAMES[9], leaked.length===0 && /AI hand: 5/.test(lb.els['ai-panel'].innerHTML));
    // second click consistency: find a boot where two sequential plays affordable
    let secondOk=false, secondTried=false;
    for(let attempt=0; attempt<80 && !secondTried; attempt++){
      const b=boot(); const cs=b.cards();
      const defs=cs.map(c=>G.CARD_DEFS.find(d=>c.innerHTML.includes(d.name)));
      if(defs.some(d=>!d)) continue;
      // cheapest first leaves most energy for second
      const order=defs.map((d,i)=>({d,i})).sort((x,y)=>x.d.cost-y.d.cost);
      const first=order[0]; if(cs[first.i].disabled) continue;
      const energyAfter=3-first.d.cost+(first.d.type==='energy'?first.d.value:0);
      if(!cs[first.i].click()) continue;
      const played1=[...b.log.innerHTML.matchAll(/played ([^:]+):/g)].map(m=>m[1]);
      if(played1[played1.length-1]!==first.d.name) { secondTried=true; break; }
      const cs2=b.cards();
      const defs2=cs2.map(c=>G.CARD_DEFS.find(d=>c.innerHTML.includes(d.name)));
      const j=defs2.findIndex((d,k)=>k>0 && d && defs2[0] && d.name!==defs2[0].name && !cs2[k].disabled && d.cost<=energyAfter+2);
      if(j<0) continue; // hand not suitable, try another boot
      secondTried=true;
      const secondDef=defs2[j];
      const okClick=cs2[j].click();
      const played2=[...b.log.innerHTML.matchAll(/played ([^:]+):/g)].map(m=>m[1]);
      secondOk=okClick && played2.length>=2 && played2[played2.length-1]===secondDef.name;
      console.log('runtime second-click detail: first='+first.d.name+' second='+secondDef.name+' log='+played2.join('|'));
    }
    rcheck(NAMES[10], secondTried && secondOk);
    // exact cost display
    const cb=boot();
    const costOk=cb.cards().length===5 && cb.cards().every(c=>{
      const def=G.CARD_DEFS.find(d=>c.innerHTML.includes(d.name));
      if(!def) return false;
      const m=c.innerHTML.match(/(\d+)\s*⚡/);
      const aria=c.getAttribute('aria-label')||'';
      const am=aria.match(/cost\s*(\d+)/i);
      return !!m && parseInt(m[1],10)===def.cost && (!am || parseInt(am[1],10)===def.cost);
    });
    rcheck(NAMES[11], costOk);
    // defeat path: pass every turn until over; label must match HP
    const db=boot(); let dOver=false;
    for(let step=0; step<400 && !dOver; step++){
      if(/Victory|Defeat|Draw/.test(db.els['turn-label'].textContent)){ dOver=true; break; }
      db.els['end-turn'].click();
    }
    if(/Victory|Defeat|Draw/.test(db.els['turn-label'].textContent)) dOver=true;
    const php=(db.els['player-panel'].innerHTML.match(/HP (\d+)\//)||[])[1];
    const ahp=(db.els['ai-panel'].innerHTML.match(/HP (\d+)\//)||[])[1];
    const label=db.els['turn-label'].textContent;
    const consistent=dOver && php!==undefined && ahp!==undefined && (
      (label.includes('Victory') && +ahp===0 && +php>0) ||
      (label.includes('Defeat') && +php===0 && +ahp>0) ||
      (label.includes('Draw') && +php===0 && +ahp===0));
    console.log('runtime defeat-path detail: label='+label+' playerHP='+php+' aiHP='+ahp);
    rcheck(NAMES[12], consistent);
    // non-terminal: fresh + after one end-turn, both HP>0 => no win label
    const nb=boot();
    const freshOk=!/Victory|Defeat|Draw/.test(nb.els['turn-label'].textContent)
      && /HP 30\/30/.test(nb.els['ai-panel'].innerHTML);
    nb.els['end-turn'].click();
    const php2=+(nb.els['player-panel'].innerHTML.match(/HP (\d+)\//)||[])[1];
    const ahp2=+(nb.els['ai-panel'].innerHTML.match(/HP (\d+)\//)||[])[1];
    const afterOk=(php2>0&&ahp2>0) ? !/Victory|Defeat|Draw/.test(nb.els['turn-label'].textContent) : true;
    rcheck(NAMES[13], freshOk && afterOk);
  }catch(e){
    console.log('runtime UI error:', e && e.message);
    for(let i=done;i<NAMES.length;i++) check(NAMES[i], false);
  }
})();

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

// winner/HP consistency + no forced win at full HP
s=G.createGame(7);
check('full HP both sides: no winner, phase player', G.checkWinner(s)===null && s.winner===null && s.phase==='player');
s=G.createGame(7); s.player.hp=0; s.ai.hp=30;
check('player HP0 vs AI full HP => ai wins (not player)', G.checkWinner(s)==='ai' && s.phase==='over');
s=G.createGame(7); s.ai.hp=0; s.player.hp=1;
check('AI HP0 vs player alive => player wins', G.checkWinner(s)==='player');
s=G.createGame(7); s.player.hp=0; s.ai.hp=0;
check('both HP0 => draw', G.checkWinner(s)==='draw');
s=G.createGame(7); s.player.hand=['strike']; G.playCard(s,'player',0);
check('non-lethal play at near-full HP: no winner forced', s.winner===null && s.phase==='player' && s.ai.hp>0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail===0?0:1);
