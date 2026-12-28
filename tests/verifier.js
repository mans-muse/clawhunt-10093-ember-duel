'use strict';
/* Verifier for Ember Duel (ClawHunt 10093). Run: node tests/verifier.js  (exit 0 = pass) */
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
let G;
try { G = require(path.join(root, 'reference', 'game.js')); }
catch(e){ G = null; }
if(!G || typeof G.createGame!=='function'){
  // Missing/broken game.js: stub so EVERY check is still emitted (fixed
  // denominator, complete scoring) and logic checks FAIL instead of crash.
  const fighter=()=>({name:'missing',hp:0,maxHp:30,block:0,energy:0,maxEnergy:3,deck:[],hand:[],discard:[]});
  G = { CARD_DEFS:[], DECK_RECIPE:[],
    createGame:()=>({seed:0,turn:0,phase:'missing',winner:'missing',log:[],player:fighter(),ai:fighter()}),
    playCard:()=>({ok:false,error:'missing game.js'}), endTurn:()=>({ok:false,error:'missing game.js'}),
    dealDamage:()=>0, checkWinner:()=>'missing', defOf:()=>({cost:999,type:'missing',value:0,name:'missing',text:''}),
    drawCards:()=>0 };
}
let pass = 0, fail = 0;
function check(name, cond){ if(cond){ pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name); } }
function read(p){ try { return fs.readFileSync(path.join(root,p),'utf8'); } catch(e){ return ''; } }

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
const htmlRaw = read('reference/index.html'), cssRaw = read('reference/style.css'), jsRaw = read('reference/game.js');
const html = htmlRaw.replace(/<!--[\s\S]*?-->/g,''); // commented-out tags must not pass
const css = cssRaw.replace(/\/\*[\s\S]*?\*\//g,''); // commented-out CSS must not pass
const js = stripComments(jsRaw);
check('no external http(s) assets in html/css/js', !/https?:\/\//.test(html+css+js));
check('no protocol-relative external assets (//cdn...) in html/css/js',
  !/(?:src|href)\s*=\s*["']\/\//i.test(html) && !/url\(\s*["']?\/\//i.test(css)
  && !/["'`]\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}\//.test(js)
  && !/<(?:img|script|link|iframe|source)\b[^>]*(?:src|href)\s*=\s*(?:["']\/\/|\/\/)/i.test(html));
const attrRe=(name,val)=>new RegExp(name+'\\s*=\\s*(?:"'+val+'"|'+"'"+val+"'"+'|'+val+'(?=[\\s>]))');
check('html has hand/end-turn/restart/log hooks', ['hand','end-turn','restart','log','turn-label'].every(id=>attrRe('id',id).test(html)));
check('html loads local style.css and game.js',
  /<link\b[^>]*href\s*=\s*(?:"style\.css"|'style\.css'|style\.css(?=[\s>]))/.test(html)
  && /<script\b[^>]*src\s*=\s*(?:"game\.js"|'game\.js'|game\.js(?=[\s>]))/.test(html));
check('css defines card + hpbar styles (comments stripped)', /\.card\b[^{}]*\{[^}]+\}/.test(css) && /\.hpbar\b[^{}]*\{[^}]+\}/.test(css));
check('rubric has yes/no items', (read('rubric.md').match(/- \[ \]/g)||[]).length >= 15);
check('license covers training and rewrite', /training/i.test(read('LICENSE.md')) && /rewrite/i.test(read('LICENSE.md')));

check('license forbids nothing (no prohibition)', !/prohibit|forbidden|not allowed|禁止/i.test(read('LICENSE.md')));
check('license not revoked/withdrawn/terminated',
  !/revok|withdrawn|terminat|no longer grant|permission (?:is )?cancel|licen[cs]e (?:is )?void|撤销|撤回|终止授权/i.test(read('LICENSE.md')));
const dollarNames=aliasesOf(js,'$').map(n=>n.replace(/\$/g,'\\$')).join('|');
const elCall=id=>new RegExp('(?<![\\w$])(?:'+dollarNames+')\\s*\\(\\s*[\'"]'+id+'[\'"]\\s*\\)');
check('ui render function present', /(function\s+render\s*\(\s*\)|(?:const|let|var)\s+render\s*=\s*(?:\(\s*(?:[A-Za-z_$][\w$]*)?\s*\)\s*=>|function\s*\(\s*(?:[A-Za-z_$][\w$]*)?\s*\)|[A-Za-z_$][\w$]*\s*=>))/.test(js) && elCall('hand').test(js) && elCall('log').test(js));
check('ui card click plays card', (/\b[A-Za-z_$][\w$]*\.onclick\b/.test(js)||/\b[A-Za-z_$][\w$]*\.addEventListener\(\s*['\"]click['\"]/.test(js)) && callRe(js,'playCard',"state\\s*,\\s*['\"]player['\"]\\s*,\\s*[A-Za-z_$][\\w$]*").test(js));
check('ui restart wired', new RegExp('(?:'+dollarNames+')\\s*\\(\\s*[\'"]restart[\'"]\\s*\\)\\s*\\.(?:onclick|addEventListener\\(\\s*[\'"]click[\'"])').test(js) && callRe(js,'createGame','').test(js));
check('ui end-turn wired', new RegExp('(?:'+dollarNames+')\\s*\\(\\s*[\'"]end-turn[\'"]\\s*\\)\\s*\\.(?:onclick|addEventListener\\(\\s*[\'"]click[\'"])').test(js) && callRe(js,'endTurn','state').test(js));
check('ui battle log rendered', js.includes('state.log.slice') && js.includes('<li>'));
check('css mobile responsive (media/container/fluid, comments stripped)', (()=>{
  for(const m of css.matchAll(/@media\b([^{]+)\{/gi)){
    const pre=m[1];
    const mw=pre.match(/max-width\s*:\s*([0-9.]+)(px|em|rem)/i)||pre.match(/width\s*<=\s*([0-9.]+)(px|em|rem)/i);
    if(mw){ const px=parseFloat(mw[1])*(mw[2].toLowerCase()==='px'?1:16);
      if(px>=320&&px<=900) return true; }
  }
  return /@container\b/.test(css)
    || (/max-width\s*:/.test(css)&&/flex-wrap\s*:\s*wrap/.test(css)&&/box-sizing\s*:\s*border-box/.test(css));
})());
check('html viewport meta', attrRe('name','viewport').test(html));
check('game.js substantive', js.length>3000);
/* script must actually execute in browser: type absent/module/text/javascript */
const scriptTags=[...html.matchAll(/<script\b([^>]*)>/gi)].map(m=>m[1]);
const gameScript=scriptTags.find(a=>/src\s*=\s*(?:"game\.js"|'game\.js'|game\.js(?=[\s>]))/.test(a));
const typeM=gameScript&&gameScript.match(/type\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
const typeVal=typeM?(typeM[1]??typeM[2]??typeM[3]??'').trim().toLowerCase():null;
check('html game.js script type executable (absent/module/text/javascript, quoted or not)',
  !!gameScript && (typeVal===null || ['module','text/javascript','application/javascript'].includes(typeVal)));

/* CSS innermost-rule parser with @media context */
function cssRules(cssText){
  const rules=[]; let i=0; const n=cssText.length;
  function parse(media){
    while(i<n){
      while(i<n && /[\s;]/.test(cssText[i])) i++;
      if(i>=n || cssText[i]==='}'){ i++; return; }
      let j=i; while(j<n && cssText[j]!=='{' && cssText[j]!=='}') j++;
      const prelude=cssText.slice(i,j).trim();
      if(j>=n){ i=j; return; }
      if(cssText[j]==='}'){ i=j+1; return; }
      if(/^@(media|container|supports)\b/i.test(prelude)){ i=j+1; parse(prelude); }
      else{
        let k=j+1, depth=1;
        while(k<n && depth){ if(cssText[k]==='{')depth++; else if(cssText[k]==='}')depth--; k++; }
        if(prelude) rules.push({sel:prelude, body:cssText.slice(j+1,k-1), media});
        i=k;
      }
    }
  }
  parse(null); return rules;
}
function mediaMinWidthPx(media){
  if(!media) return null;
  let m=media.match(/min-width\s*:\s*([0-9.]+)(px|em|rem)/i)||media.match(/width\s*>=\s*([0-9.]+)(px|em|rem)/i);
  return m?parseFloat(m[1])*(m[2].toLowerCase()==='px'?1:16):null;
}
function lastCompound(sel){ const parts=sel.trim().split(/[\s>+~]+/); return parts[parts.length-1]||''; }
function targetsBoard(sel){
  const board=/^(\*|button|body|main|section|ul|\.card|\.hand|#hand|\.log|#log|\.board|\.panel|\.controls|#end-turn|#restart|#turn-label)([\s:.#\[]|$)/;
  return sel.split(',').some(one=>{ const last=lastCompound(one);
    return !last.includes(':empty') && board.test(last); });
}
const RULES=cssRules(css);
/* cards must receive clicks: no pointer-events:none on card/hand/button/universal selectors, nor inline */
const cssNoComments=css;
const peBad=RULES.some(r=>/pointer-events\s*:\s*none/i.test(r.body) && targetsBoard(r.sel));
check('css/inline no pointer-events:none on cards',
  !peBad && !/pointer-events\s*:\s*none/i.test(html)
  && !/pointerEvents\s*=\s*['"]none['"]/.test(js)
  && !/setProperty\(\s*['"]pointer-events['"]\s*,\s*['"]none['"]/.test(js));
/* hand/cards/log/board must be visible: no display:none/visibility:hidden */
const hideBad=RULES.some(r=>/(display\s*:\s*none|visibility\s*:\s*(hidden|collapse))/i.test(r.body) && targetsBoard(r.sel));
check('css/inline/js no display:none/visibility:hidden on hand/card/log/board',
  !hideBad
  && !/style\s*=\s*["'][^"']*(display\s*:\s*none|visibility\s*:\s*hidden)/i.test(html)
  && !/\.style\.(display|visibility)\s*=\s*['"](none|hidden|collapse)['"]/.test(js)
  && !/setProperty\(\s*['"](display|visibility)['"]\s*,\s*['"](none|hidden|collapse)['"]/.test(js));


/* opacity:0 invisible board/cards must FAIL (disabled dimming >0 is ok) */
const opacityBad=RULES.some(r=>{
  const om=r.body.match(/opacity\s*:\s*([0-9.]+%?)/i);
  return !!om && parseFloat(om[1])===0 && targetsBoard(r.sel);
});
check('css/inline/js no opacity:0 on hand/card/log/board',
  !opacityBad
  && !/style\s*=\s*["'][^"']*opacity\s*:\s*0(?:\.0+)?\s*(?:;|["'])/i.test(html)
  && !/\.style\.opacity\s*=\s*['"]?0(?:\.0+)?['"]?\s*;/.test(js)
  && !/setProperty\(\s*['"]opacity['"]\s*,\s*['"]0/.test(js));
/* forced wide layout breaking 375px viewport must FAIL */
const wideBad=RULES.some(r=>{
  const minw=mediaMinWidthPx(r.media);
  if(minw!==null && minw>375) return false; // desktop-only rule is legal
  if(!targetsBoard(r.sel)) return false;
  return [...r.body.matchAll(/(?:^|;)\s*(min-width|width|flex-basis)\s*:\s*([0-9.]+)(px|em|rem|%)/gi)]
    .some(w=>{ const px=parseFloat(w[2])*(/em|rem/i.test(w[3])?16:1);
      return w[3]==='%' ? (parseFloat(w[2])>100 && /width/i.test(w[1])) : px>375; });
});
check('css no forced width/min-width >375px on board/body/hand at mobile width', !wideBad
  && !/min-?width\s*[:=]\s*["']?\s*(?:[4-9]\d\d|\d{4,})\s*px/i.test(html)
  && !/\.style\.(?:minWidth|width)\s*=\s*['"](?:[4-9]\d\d|\d{4,})px/.test(js));
check('ui AI hand count interpolates state.ai.hand.length (not forged literal)',
  /AI hand:\s*\$\{state\.ai\.hand\.length\}/.test(js)
  && !/AI hand:\s*\$\{\s*\d+\s*\}/.test(js) && !/AI hand:\s*\d/.test(js));
check('html/js no inert attribute (board/cards/buttons interactive)',
  !/(?<![\w-])inert(?![\w-])/i.test(html)
  && !/\.inert\s*=\s*true/.test(js)
  && !/setAttribute\(\s*['"]inert['"]/.test(js));
/* buttons/cards must stay on screen: no huge translate/offscreen position/margin */
const offscreenRe=/translate[XY]?\s*\(\s*-?\d{3,}(?:\.\d+)?px|translate\s*\(\s*-?\d{3,}(?:\.\d+)?px|(?:^|[;{])\s*(?:left|right|top|bottom)\s*:\s*-\d{3,}(?:\.\d+)?px|(?:^|[;{])\s*(?:left|right|top|bottom)\s*:\s*\d{4,}(?:\.\d+)?px|margin(?:-(?:left|right|top|bottom))?\s*:[^;}]*-?\d{3,}(?:\.\d+)?px|text-indent\s*:\s*-\d{3,}px/i;
check('css/inline/js no offscreen transform/position/margin on buttons/cards/board',
  !offscreenRe.test(css) && !offscreenRe.test(html)
  && !/translate[XY]?\s*\(\s*-?\d{3,}/.test(js)
  && !/\.style\.(?:transform|left|right|top|bottom|marginLeft|marginRight)\s*=\s*['"][^'"]*(?:-\d{3,}|\d{4,})/.test(js));
/* attack vs block cards must be visually distinct colours */
function cardTypeColor(cls){
  let found=null;
  for(const r of RULES){ const m=[r.sel,r.sel,r.body];
    const sels=m[1].split(',').map(x=>x.trim());
    if(sels.some(x=>x===cls||x.startsWith(cls+':')||x.startsWith(cls+'.')||x.startsWith(cls+' '))){
      const c=m[2].match(/(?:border-color|background(?:-color)?|color)\s*:\s*([^;}]+)/i);
      if(c) found=c[1].trim().toLowerCase().replace(/\s+/g,' ');
    }
  }
  return found;
}
const attackColor=cardTypeColor('.card-attack'), blockColor=cardTypeColor('.card-block');
check('css attack and block card colours distinct (not same colour)',
  !!attackColor && !!blockColor && attackColor!==blockColor);
/* disabled cards/buttons must look disabled */
function disabledVisual(selRe){
  return RULES.some(r=>{
    if(!selRe.test(r.sel)) return false;
    const op=r.body.match(/opacity\s*:\s*([0-9.]+)/i);
    return (!!op && parseFloat(op[1])>0 && parseFloat(op[1])<1)
      || /filter\s*:[^;}]*grayscale/i.test(r.body)
      || /cursor\s*:\s*not-allowed/i.test(r.body);
  });
}
check('css disabled cards/buttons have visual dimming (opacity/filter/cursor)',
  disabledVisual(/\.card\s*(?::disabled|\[disabled\])/)
  && disabledVisual(/(?:\.controls\s+button|button)\s*(?::disabled|\[disabled\])/));
/* hp fill must not be forced full width by CSS (runtime width is authoritative) */
const hpfillForced=RULES.some(r=>
  lastCompound(r.sel).startsWith('.hpfill') && /(?:^|;)\s*(?:min-)?width\s*:/i.test(r.body));
check('css .hpfill not forced to fixed/full width', !hpfillForced);

/* --- semantic UI checks: empty callbacks / dead render must FAIL --- */
const renderBody = fnBody(js, /function\s+render\s*\(\s*\)/) || fnBody(js, /(?:const|let|var)\s+render\s*=\s*(?:\(\s*(?:[A-Za-z_$][\w$]*)?\s*\)\s*=>|function\s*\(\s*(?:[A-Za-z_$][\w$]*)?\s*\)|[A-Za-z_$][\w$]*\s*=>)/);
const _el='(?:'+dollarNames+')\\s*\\(\\s*[\'"]';
const restartBody = handlerBody(js, new RegExp(_el+'restart[\'"]\\s*\\)\\.onclick\\s*=\\s*(?:\\(\\s*(?:[A-Za-z_$][\\w$]*)?\\s*\\)\\s*=>|function\\s*\\(\\s*(?:[A-Za-z_$][\\w$]*)?\\s*\\)|[A-Za-z_$][\\w$]*\\s*=>)'))
  || handlerBody(js, new RegExp(_el+'restart[\'"]\\s*\\)\\.addEventListener\\(\\s*[\'"]click[\'"]\\s*,\\s*(?:\\(\\s*(?:[A-Za-z_$][\\w$]*)?\\s*\\)\\s*=>|function\\s*\\(\\s*(?:[A-Za-z_$][\\w$]*)?\\s*\\)|[A-Za-z_$][\\w$]*\\s*=>)'));
const endTurnBody = handlerBody(js, new RegExp(_el+'end-turn[\'"]\\s*\\)\\.onclick\\s*=\\s*(?:\\(\\s*(?:[A-Za-z_$][\\w$]*)?\\s*\\)\\s*=>|function\\s*\\(\\s*(?:[A-Za-z_$][\\w$]*)?\\s*\\)|[A-Za-z_$][\\w$]*\\s*=>)'))
  || handlerBody(js, new RegExp(_el+'end-turn[\'"]\\s*\\)\\.addEventListener\\(\\s*[\'"]click[\'"]\\s*,\\s*(?:\\(\\s*(?:[A-Za-z_$][\\w$]*)?\\s*\\)\\s*=>|function\\s*\\(\\s*(?:[A-Za-z_$][\\w$]*)?\\s*\\)|[A-Za-z_$][\\w$]*\\s*=>)'));
const cardBody = handlerBody(js, /\b[A-Za-z_$][\w$]*\.onclick\s*=\s*(?:\(\s*(?:[A-Za-z_$][\w$]*)?\s*\)\s*=>|function\s*\(\s*(?:[A-Za-z_$][\w$]*)?\s*\)|[A-Za-z_$][\w$]*\s*=>)/)
  || handlerBody(js, /\b[A-Za-z_$][\w$]*\.addEventListener\(\s*['\"]click['\"]\s*,\s*(?:\(\s*(?:[A-Za-z_$][\w$]*)?\s*\)\s*=>|function\s*\(\s*(?:[A-Za-z_$][\w$]*)?\s*\)|[A-Za-z_$][\w$]*\s*=>)/);
check('ui restart callback non-empty, recreates game + renders',
  !!restartBody && callRe(js,'createGame','').test(restartBody) && callRe(js,'render','').test(restartBody));
check('ui card callback non-empty, plays card + renders',
  !!cardBody && callRe(js,'playCard',"state\\s*,\\s*['\"]player['\"]\\s*,\\s*[A-Za-z_$][\\w$]*").test(cardBody) && callRe(js,'render','').test(cardBody));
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
const domReadyBody = handlerBody(js, /addEventListener\(\s*['\"]DOMContentLoaded['\"]\s*,\s*(?:\(\s*(?:[A-Za-z_$][\w$]*)?\s*\)\s*=>|function\s*\(\s*(?:[A-Za-z_$][\w$]*)?\s*\)|[A-Za-z_$][\w$]*\s*=>)/);
const domReadyTop = (domReadyBody||'')
  .replace(new RegExp('(?:'+dollarNames+')\\s*\\(\\s*[\'"](?:end-turn|restart)[\'"]\\s*\\)(?:\\.onclick\\s*=|\\.addEventListener\\(\\s*[\'"]click[\'"]\\s*,)\\s*(?:\\(\\s*(?:[A-Za-z_$][\\w$]*)?\\s*\\)\\s*=>|function\\s*\\(\\s*(?:[A-Za-z_$][\\w$]*)?\\s*\\)|[A-Za-z_$][\\w$]*\\s*=>)\\s*\\{[^}]*\\}\\s*\\)?;?','g'),'');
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
    click(){ if(this.disabled||this.inert) return false;
      for(let a=this.parentNode;a;a=a.parentNode) if(a.inert) return false;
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
    'runtime non-terminal state shows no Victory/Defeat (full-HP AI not forced win)',
    'runtime third click settles exactly the third clicked card',
    'runtime turn-2 card faces correct + playable card exists (not all disabled)',
    'runtime restart restores full HP/energy/hand both sides (not 1 HP)',
    'runtime player panel does not leak AI hand card names',
    'runtime no Victory label after play/restart while both alive',
    'runtime HP bar width tracks actual HP (not always full)',
    'runtime AI energy display sane (3/3 start, never 99)',
    'runtime turn-3 AI hand count sane (0-8, not 99)',
    'runtime initialization completes without error (real HTML ids only)',
    'runtime restart card conservation 20 each side (deck15+hand5+discard0, no lost card)',
    'runtime panels card conservation: hand+deck+discard=20 both sides (AI hand not forged)',
    'runtime card class type + aria-label match def (face not forged)',
    'runtime victory label mapping player=Victory ai=Defeat (not reversed)'];
  let done=0;
  const rcheck=(name,cond)=>{ done++; check(name,cond); };
  const htmlIds=new Set([...html.matchAll(/\bid\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)]
    .map(m=>m[1]??m[2]??m[3]));
  const htmlClasses=new Set([...html.matchAll(/\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)]
    .flatMap(m=>(m[1]??m[2]??'').split(/\s+/).filter(Boolean)));
  function boot(){
    const bEls={}; ids.forEach(id=>{ if(htmlIds.has(id)){
      bEls[id]=new El(id==='end-turn'||id==='restart'?'button':'div'); bEls[id].id=id; } });
    const bDocListeners={};
    const bDocument={
      getElementById:id=>bEls[id]||null, // real DOM: unknown id => null, init must error
      createElement:tag=>new El(tag),
      createTextNode:t=>Object.assign(new El('#text'),{textContent:String(t)}),
      addEventListener:(t,fn)=>{ (bDocListeners[t]=bDocListeners[t]||[]).push(fn); },
      removeEventListener:()=>{},
      querySelector:sel=>sel.startsWith('#')?bDocument.getElementById(sel.slice(1))
        :(sel.startsWith('.')&&htmlClasses.has(sel.slice(1).split(/[\s:.#]/)[0])?new El('div'):null),
      querySelectorAll:sel=>{ const e=bDocument.querySelector(sel); return e?[e]:[]; },
      body:new El('body'), documentElement:new El('html'), readyState:'complete',
    };
    const sandbox={document:bDocument, console, setTimeout, clearTimeout, setInterval, clearInterval};
    sandbox.window=sandbox; sandbox.globalThis=sandbox;
    sandbox.addEventListener=(t,fn)=>bDocument.addEventListener(t,fn);
    vm.createContext(sandbox);
    vm.runInContext(jsRaw, sandbox, {filename:'reference/game.js'});
    (bDocListeners.DOMContentLoaded||[]).forEach(fn=>fn({preventDefault(){}}));
    const hand=bEls['hand']||new El('div');
    const cards=()=>hand.children.filter(c=>/card/.test(c.className)||c.tagName==='BUTTON');
    return {els:bEls, hand, log:bEls['log']||new El('ul'), cards};
  }
  try{
    const {els, hand, log, cards}=boot();
    rcheck(NAMES[22], cards().length===5 && /Duel started/.test(log.innerHTML));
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
      return !!def && c.innerHTML.includes(def.cost+'') && /⚡|cost|energy/i.test(c.innerHTML)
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
      || lb.els['player-panel'].innerHTML.includes(d.name)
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
      const m=c.innerHTML.match(/(\d+)\s*⚡/)||c.innerHTML.match(/cost\s*[:：]?\s*(\d+)\b/i)||c.innerHTML.match(/(\d+)\s*energy\b/i);
      const aria=c.getAttribute('aria-label')||'';
      const am=aria.match(/cost\s*[:：]?\s*(\d+)\b/i);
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
    // third click consistency: three sequential affordable plays
    let thirdOk=false, thirdTried=false;
    for(let attempt=0; attempt<200 && !thirdTried; attempt++){
      const b=boot(); const played=[];
      let okSeq=true;
      for(let k=0;k<3;k++){
        const cs=b.cards();
        const defs=cs.map(c=>G.CARD_DEFS.find(d=>c.innerHTML.includes(d.name)));
        // pick cheapest playable whose name differs from card at index0 when possible (k>0)
        const cands=defs.map((d,i)=>({d,i})).filter(x=>x.d&&!cs[x.i].disabled)
          .sort((x,y)=>x.d.cost-y.d.cost);
        const pick=cands.find(x=>k===0||x.i>0)||cands[0];
        if(!pick){ okSeq=false; break; }
        if(!cs[pick.i].click()){ okSeq=false; break; }
        const logPlayed=[...b.log.innerHTML.matchAll(/played ([^:]+):/g)].map(m=>m[1]);
        if(logPlayed[logPlayed.length-1]!==pick.d.name){ okSeq=false; played.push(pick.d.name+'!=log:'+logPlayed[logPlayed.length-1]); break; }
        played.push(pick.d.name);
        if(/Victory|Defeat|Draw/.test(b.els['turn-label'].textContent)){ okSeq=false; break; }
      }
      if(played.length===3){ thirdTried=true; thirdOk=okSeq; }
      else if(played.some(x=>x.includes('!='))){ thirdTried=true; thirdOk=false; }
      // else hand ran out of affordable cards: retry another boot
      if(thirdTried) console.log('runtime third-click detail:', played.join('|'));
    }
    rcheck(NAMES[14], thirdTried && thirdOk);
    // turn 2: faces correct + not all disabled
    const tb=boot(); tb.els['end-turn'].click();
    const t2label=tb.els['turn-label'].textContent;
    const t2cards=tb.cards();
    const t2face=t2cards.length>0 && t2cards.every(c=>{
      const def=G.CARD_DEFS.find(d=>c.innerHTML.includes(d.name));
      if(!def) return false;
      const m=c.innerHTML.match(/(\d+)\s*⚡/)||c.innerHTML.match(/cost\s*[:：]?\s*(\d+)\b/i)||c.innerHTML.match(/(\d+)\s*energy\b/i);
      return c.innerHTML.includes(def.text) && !!m && parseInt(m[1],10)===def.cost;
    });
    const t2over=/Victory|Defeat|Draw/.test(t2label);
    console.log('runtime turn2 detail: label='+t2label+' cards='+t2cards.length+' playable='+t2cards.filter(c=>!c.disabled).length);
    rcheck(NAMES[15], t2over ? true : (/Turn 2/.test(t2label) && t2face && t2cards.some(c=>!c.disabled)));
    // restart full state
    const rb=boot();
    const pc=rb.cards().find(c=>!c.disabled); if(pc) pc.click();
    rb.els['end-turn'].click();
    rb.els['restart'].click();
    rcheck(NAMES[16], /HP 30\/30/.test(rb.els['player-panel'].innerHTML)
      && /HP 30\/30/.test(rb.els['ai-panel'].innerHTML)
      && /Energy 3\/3/.test(rb.els['player-panel'].innerHTML)
      && /AI hand: 5/.test(rb.els['ai-panel'].innerHTML)
      && rb.cards().length===5 && /Turn 1/.test(rb.els['turn-label'].textContent)
      && !/played/.test(rb.log.innerHTML));
    // player-panel leak (fresh)
    const pb=boot();
    const pLeak=G.CARD_DEFS.filter(d=>pb.els['player-panel'].innerHTML.includes(d.name));
    rcheck(NAMES[17], pLeak.length===0);
    // no Victory while both alive after play + restart
    const vb=boot();
    const vc=vb.cards().find(c=>!c.disabled); if(vc) vc.click();
    const vAfterPlay=!/Victory|Defeat|Draw/.test(vb.els['turn-label'].textContent)
      || /HP 0\//.test(vb.els['ai-panel'].innerHTML) || /HP 0\//.test(vb.els['player-panel'].innerHTML);
    vb.els['restart'].click();
    const vAfterRestart=!/Victory|Defeat|Draw/.test(vb.els['turn-label'].textContent)
      && /HP 30\/30/.test(vb.els['player-panel'].innerHTML);
    rcheck(NAMES[18], vAfterPlay && vAfterRestart);
    // HP bar width tracks HP: fresh 100%, after taking damage width == hp%
    const hb=boot();
    const barPct=panel=>{ const m=panel.innerHTML.match(/hpfill[^>]*style="width:\s*([0-9.]+)%"/); return m?parseFloat(m[1]):null; };
    const hpOf=panel=>{ const m=panel.innerHTML.match(/HP (\d+)\/30/); return m?+m[1]:null; };
    let barOk=barPct(hb.els['player-panel'])===100 && barPct(hb.els['ai-panel'])===100;
    let damaged=false;
    for(let step=0; step<12 && !damaged; step++){
      if(/Victory|Defeat|Draw/.test(hb.els['turn-label'].textContent)) break;
      hb.els['end-turn'].click();
      const php3=hpOf(hb.els['player-panel']);
      if(php3!==null && php3<30){
        damaged=true;
        barOk=barOk && barPct(hb.els['player-panel'])===Math.max(0,Math.round(php3/30*100))
          && barPct(hb.els['player-panel'])<100;
      }
      const ahp3=hpOf(hb.els['ai-panel']);
      if(ahp3!==null) barOk=barOk && barPct(hb.els['ai-panel'])===Math.max(0,Math.round(ahp3/30*100));
    }
    console.log('runtime hpbar detail: damaged='+damaged+' playerHP='+hpOf(hb.els['player-panel'])+' width='+barPct(hb.els['player-panel']));
    rcheck(NAMES[19], barOk && damaged);
    // AI energy display: 3/3 at start, sane after AI turn (surge may exceed 3, never 99)
    const eb=boot();
    const energyOf=panel=>{ const m=panel.innerHTML.match(/Energy (\d+)\/(\d+)/); return m?[+m[1],+m[2]]:null; };
    const e0=energyOf(eb.els['ai-panel']);
    eb.els['end-turn'].click();
    const e1=energyOf(eb.els['ai-panel']), ep1=energyOf(eb.els['player-panel']);
    console.log('runtime ai-energy detail: start='+JSON.stringify(e0)+' after='+JSON.stringify(e1));
    rcheck(NAMES[20], !!e0 && e0[0]===3 && e0[1]===3
      && !!e1 && e1[1]===3 && e1[0]>=0 && e1[0]<=8
      && !!ep1 && ep1[1]===3 && ep1[0]>=0 && ep1[0]<=8);
    // turn 3 AI hand count sane (play defence/heal/utility first to survive to turn 3)
    const t3=boot();
    for(let round=0; round<2; round++){
      for(let iter=0; iter<20; iter++){
        const dc=t3.cards().find(c=>!c.disabled
          && /Ash Guard|Basalt Wall|Warm Mend|Spark Surge|Flame Insight/.test(c.innerHTML));
        if(!dc) break; dc.click();
      }
      t3.els['end-turn'].click();
    }
    const handM=t3.els['ai-panel'].innerHTML.match(/AI hand: (\d+)/);
    const aiHandN=handM?+handM[1]:null;
    console.log('runtime turn3 detail: label='+t3.els['turn-label'].textContent+' aiHand='+aiHandN+' playerCards='+t3.cards().length);
    rcheck(NAMES[21], aiHandN!==null && aiHandN>=0 && aiHandN<=8
      && t3.cards().length<=8
      && (/Turn 3/.test(t3.els['turn-label'].textContent)
          || /Victory|Defeat|Draw/.test(t3.els['turn-label'].textContent)));
    // restart conservation: panels show Deck/Discard; hand cards in DOM
    const rc=boot();
    const pc2=rc.cards().find(c=>!c.disabled); if(pc2) pc2.click();
    rc.els['end-turn'].click(); rc.els['restart'].click();
    const deckOf=panel=>{ const m=panel.innerHTML.match(/Deck (\d+) · Discard (\d+)/); return m?[+m[1],+m[2]]:null; };
    const aiHandOf=panel=>{ const m=panel.innerHTML.match(/AI hand: (\d+)/); return m?+m[1]:null; };
    const rpd=deckOf(rc.els['player-panel']), rad=deckOf(rc.els['ai-panel']);
    console.log('runtime restart-conservation detail: player deck/discard='+JSON.stringify(rpd)
      +' hand='+rc.cards().length+' ai deck/discard='+JSON.stringify(rad)+' aiHand='+aiHandOf(rc.els['ai-panel']));
    rcheck(NAMES[23], !!rpd&&!!rad&&rpd[0]===15&&rpd[1]===0&&rc.cards().length===5
      &&rad[0]===15&&rad[1]===0&&aiHandOf(rc.els['ai-panel'])===5);
    // panel conservation after AI turn (forged AI hand breaks sum=20)
    const cc=boot(); cc.els['end-turn'].click(); cc.els['end-turn'].click(); cc.els['end-turn'].click();
    const cpd=deckOf(cc.els['player-panel']), cad=deckOf(cc.els['ai-panel']);
    const cai=aiHandOf(cc.els['ai-panel']);
    console.log('runtime panel-conservation detail: player '+(cpd?cpd.join('+'):'?')+'+hand'+cc.cards().length
      +' ai hand'+cai+'+'+(cad?cad.join('+'):'?'));
    rcheck(NAMES[24], !!cpd&&!!cad&&cai!==null
      && cpd[0]+cpd[1]+cc.cards().length===20 && cai+cad[0]+cad[1]===20);
    // card face class + aria match def
    const fc=boot();
    const faceClassOk=fc.cards().length===5 && fc.cards().every(c=>{
      const def=G.CARD_DEFS.find(d=>c.innerHTML.includes(d.name));
      if(!def) return false;
      const aria=c.getAttribute('aria-label')||'';
      return c.className.split(/\s+/).includes('card-'+def.type)
        && aria.includes(def.name) && new RegExp('cost\\s*'+def.cost+'\\b').test(aria)
        && aria.includes(def.text);
    });
    rcheck(NAMES[25], faceClassOk);
    // victory/defeat label mapping (static render mapping, flexible forms)
    const labelOk=/winner\s*===\s*['"]player['"]\s*\?\s*['"]Victory!?['"]/.test(js)
      && /winner\s*===\s*['"]ai['"]\s*\?\s*['"]Defeat['"]/.test(js)
      && !/winner\s*===\s*['"]player['"]\s*\?\s*['"]Defeat['"]/.test(js)
      && !/winner\s*===\s*['"]ai['"]\s*\?\s*['"]Victory/.test(js);
    rcheck(NAMES[26], labelOk);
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

// low-HP heal actually heals (not only cap behaviour)
s=G.createGame(7); s.player.hand=['mend']; s.player.hp=5; s.player.energy=3; G.playCard(s,'player',0);
check('low-HP heal restores 6 (5->11)', s.player.hp===11);
s=G.createGame(7); s.phase='ai'; s.ai.hand=['mend']; s.ai.hp=2; s.ai.energy=3; G.playCard(s,'ai',0);
check('AI low-HP heal restores 6 (2->8)', s.ai.hp===8);
// discard integrity: played card exactly moves hand->discard, deck untouched, multiset conserved
s=G.createGame(11); const deckBefore=s.player.deck.slice();
const handBeforeIds=s.player.hand.slice(); const discardBefore=s.player.discard.slice();
const playIdx=s.player.hand.findIndex(id=>G.defOf(id).cost<=s.player.energy);
const playedId=s.player.hand[playIdx]; G.playCard(s,'player',playIdx);
const multiset=a=>a.slice().sort().join(',');
check('discard integrity: exactly played card in discard, conservation holds',
  s.player.discard.length===discardBefore.length+1 && s.player.discard[s.player.discard.length-1]===playedId
  && multiset([...s.player.hand,...s.player.deck,...s.player.discard])===multiset([...handBeforeIds,...deckBefore,...discardBefore]));
// reshuffle preserves discard multiset (no swapped cards)
s=G.createGame(7); s.player.deck=[]; s.player.discard=['strike','guard','mend','heavy']; s.player.hand=[];
G.drawCards(s.player,4,()=>0.5);
check('reshuffle preserves exact discard cards', multiset(s.player.hand)===multiset(['strike','guard','mend','heavy']) && s.player.discard.length===0);

// illegal hand indices: fractional/NaN/undefined/null/string/Infinity safely rejected, no throw, state unchanged
for(const [label,bad] of [['fractional 0.5',0.5],['NaN',NaN],['undefined',undefined],['null',null],['string "0"','0'],['Infinity',Infinity],['-Infinity',-Infinity],['boolean true',true],['object {}',{}]]){
  let ok=false, detail='';
  try{
    const st=G.createGame(42);
    const snap=JSON.stringify({h:st.player.hand,e:st.player.energy,hp:st.ai.hp,d:st.player.discard,log:st.log});
    const rr=G.playCard(st,'player',bad);
    ok = rr && rr.ok===false
      && JSON.stringify({h:st.player.hand,e:st.player.energy,hp:st.ai.hp,d:st.player.discard,log:st.log})===snap;
    detail=rr?String(rr.error||rr.ok):'no result';
  }catch(e){ ok=false; detail='THROW '+(e&&e.message); }
  check('playCard rejects illegal hand index safely: '+label, ok);
  if(!ok) console.log('  illegal-index detail', label, detail);
}
check('playCard rejects invalid actor safely', (()=>{ try{ const st=G.createGame(42); const rr=G.playCard(st,'nobody',0); return !!rr && rr.ok===false; }catch(e){ return false; } })());
/* actor may only play on its own turn */
check('playCard rejects AI playing during player turn (state unchanged)', (()=>{ try{
  const st=G.createGame(42); st.ai.hand=['strike']; st.ai.energy=3;
  const snap=JSON.stringify({h:st.ai.hand,e:st.ai.energy,hp:st.player.hp,log:st.log});
  const rr=G.playCard(st,'ai',0);
  return !!rr && rr.ok===false
    && JSON.stringify({h:st.ai.hand,e:st.ai.energy,hp:st.player.hp,log:st.log})===snap;
}catch(e){ return false; } })());
check('playCard rejects player playing during AI turn (state unchanged)', (()=>{ try{
  const st=G.createGame(42); st.phase='ai'; st.player.hand=['strike']; st.player.energy=3;
  const snap=JSON.stringify({h:st.player.hand,e:st.player.energy,hp:st.ai.hp,log:st.log});
  const rr=G.playCard(st,'player',0);
  return !!rr && rr.ok===false
    && JSON.stringify({h:st.player.hand,e:st.player.energy,hp:st.ai.hp,log:st.log})===snap;
}catch(e){ return false; } })());
/* AI lethal choice must account for block: heavy(11) into 8HP+10block is NOT
   lethal, pierce(8) is. Correct AI picks pierce and wins; ignoring block
   picks heavy first (same cost, hand order) and player survives. */
s=G.createGame(7); s.player.hp=8; s.player.block=10;
s.ai.hand=['heavy','pierce']; s.ai.deck=[]; s.ai.discard=[];
r=G.endTurn(s);
check('AI lethal accounts for block (chooses pierce over heavy into shield)',
  r.ok && s.winner==='ai' && s.player.hp===0 && s.phase==='over');
check('fixed seed: no Date.now/Math.random in game.js (deterministic UI+restart)',
  !/Date\.now|Math\.random/.test(js) && /createGame\(\s*20261228\s*\)/.test(js));
check('fixed seed: createGame() default deterministic', (()=>{ try{
  const a=G.createGame(), b=G.createGame();
  return JSON.stringify(a.player.hand)===JSON.stringify(b.player.hand)
    && JSON.stringify(a.ai.hand)===JSON.stringify(b.ai.hand) && a.seed===20261228;
}catch(e){ return false; } })());


/* attack/pierce/every card deducts exactly its cost (surge nets +1) */
check('every card type deducts exactly its energy cost', G.CARD_DEFS.every(def=>{
  const st=G.createGame(7); st.player.hand=[def.id]; st.player.energy=3; st.player.hp=20; st.ai.hp=30;
  const rr=G.playCard(st,'player',0);
  const expected=3-def.cost+(def.type==='energy'?def.value:0);
  return rr.ok && st.player.energy===expected;
}));
check('initial card conservation both sides (hand5+deck15+discard0=20, recipe multiset)', (()=>{
  const st=G.createGame(20261228); const ms=a=>a.slice().sort().join(',');
  return [st.player,st.ai].every(f=>f.hand.length===5&&f.deck.length===15&&f.discard.length===0
    && ms([...f.hand,...f.deck,...f.discard])===ms(G.DECK_RECIPE));
})());
check('checkWinner mapping not reversed (player lethal=player, ai lethal=ai)', (()=>{
  const a=G.createGame(7); a.ai.hp=0; a.player.hp=10;
  const b=G.createGame(7); b.player.hp=0; b.ai.hp=10;
  return G.checkWinner(a)==='player' && G.checkWinner(b)==='ai';
})());

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail===0?0:1);
