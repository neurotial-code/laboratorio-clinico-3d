// Interfície del mode lliure: HUD, magatzem, reptes, ajustos de qualitat i avisos.
window.createFreeUI = ({viewport,scene,exit,notebook,panel,shot,device}) => {
  const api=()=>scene.free.plus();
  const el=(tag,cls,html)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(html!=null)node.innerHTML=html;return node;};
  const esc=text=>String(text).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const root=el('div','fl');
  root.hidden=true;
  root.innerHTML=`
    <div class="fl-bar">
      <span class="fl-brand"><i></i>Laboratori lliure</span>
      <button type="button" data-do="store" title="Cerca material (B o Tab)">Material <kbd>B</kbd></button>
      <button type="button" data-do="tasks" title="Reptes">Reptes <b id="fl-task-count"></b></button>
      <button type="button" data-do="notebook">Quadern</button>
      <button type="button" data-do="settings" title="Ajustos (O)">Ajustos</button>
      <button type="button" data-do="help" title="Controls (H)">Controls</button>
      <button type="button" data-do="exit" class="fl-exit">Surt</button>
    </div>
    <div class="fl-epi" aria-label="Equip de protecció">
      <span data-epi="coat">Bata</span><span data-epi="gloves">Guants</span><span data-epi="goggles">Ulleres</span><span data-epi="hands">Mans</span>
    </div>
    <div class="fl-fps" id="fl-fps" hidden></div>
    <div class="fl-dot" aria-hidden="true"></div>
    <div class="fl-toasts" id="fl-toasts" role="status"></div>
    <div class="fl-target" id="fl-target" hidden><strong></strong><span></span></div>
    <div class="fl-hand" id="fl-hand" hidden>
      <small>A la mà</small><strong></strong><span class="fl-dose"></span>
      <div class="fl-keys"></div>
    </div>
    <aside class="fl-drawer" id="fl-drawer" hidden></aside>
    <div class="fl-goggles" id="fl-goggles" hidden></div>
    <form class="fl-ask" id="fl-ask" hidden><label></label><input maxlength="14" autocomplete="off"><div><button type="submit">Desa</button><button type="button" data-cancel>Cancel·la</button></div></form>`;
  viewport.appendChild(root);
  const $=selector=>root.querySelector(selector);
  const drawer=$('#fl-drawer');
  let active=false, view='', last={}, fpsTimer=0;

  // ——— Avisos ———
  function notice(message) {
    const box=$('#fl-toasts');
    if(box.lastChild?.textContent===message) {box.lastChild.dataset.t=Date.now();return;}
    const toast=el('div','fl-toast');
    toast.textContent=message;
    box.appendChild(toast);
    while(box.children.length>3) box.firstChild.remove();
    setTimeout(()=>toast.classList.add('out'),4200);
    setTimeout(()=>toast.remove(),4700);
  }

  // ——— HUD ———
  const key=(k,label)=>'<kbd>'+k+'</kbd> '+label;
  function hud(data) {
    last=data;
    const target=$('#fl-target');
    target.hidden=!data.item&&!data.action;
    target.firstElementChild.textContent=data.item||'';
    target.lastElementChild.textContent=data.action||'';
    const hand=$('#fl-hand'), plus=data.plus||{};
    hand.hidden=!data.hand;
    hand.querySelector('strong').textContent=data.hand||'';
    hand.querySelector('.fl-dose').textContent=plus.dose?'Dosi: '+plus.dose:'';
    const keys=[];
    const press=(code,k,label)=>'<button type="button" data-press="'+code+'"><kbd>'+k+'</kbd> '+label+'</button>';
    if(plus.dose||data.pipette) keys.push(press('Minus','−','menys'),press('Equal','+','més'));
    if(plus.cap) keys.push(press('KeyC','C',plus.cap==='tapat'?'destapa':'tapa'));
    if(plus.free&&data.mix) keys.push(press('KeyR','R','agita'));
    if(data.pipette) keys.push(press('KeyF','F','expulsa la punta'));
    if(plus.pour) keys.push(press('KeyZ','Z','aboca aquí'));
    if(plus.loose) keys.push(press('KeyG','G','deixa anar'),press('KeyV','V',plus.charge?'força '+'▮'.repeat(1+Math.round(plus.charge*4)):'llança'));
    if(data.hand) keys.push(press('KeyQ','Q','torna al lloc'));
    const html=keys.join('');
    if(html!==hand.dataset.keys) {hand.dataset.keys=html;hand.querySelector('.fl-keys').innerHTML=html;}
    const epi=plus.epi||{}, wash=plus.wash||{};
    for(const chip of root.querySelectorAll('[data-epi]')) {
      const name=chip.dataset.epi;
      const on=name==='hands'?wash.clean:epi[name];
      chip.classList.toggle('on',Boolean(on));
      if(name==='hands') chip.textContent=wash.soap?'Mans amb sabó':wash.wet?'Mans mullades':wash.clean?'Mans netes':'Mans';
    }
  }

  // ——— Cercador de material (B o Tab): el que tries apareix a la mà; el que portaves torna al seu lloc ———
  const groups=[
    ['Vidre',['beaker','cylinder','flask','erlenmeyer','funnel','stirrod','owncuvette']],
    ['Tubs i gradetes',['testtube','bloodtube','falcon','eppendorf','rack']],
    ['Pipetes',['pipette','pasteur','serological','pump']],
    ['Reactius i aigua',['washbottle','dropper','solidjar','carboy','immersion-oil','phstrips','phpen']],
    ['Pesada',['weighboat','spatula']],
    ['Microscòpia',['scope-slide','ownslide','slides-new','onion','coverslips','lenspaper']],
    ['Protecció i higiene',['coat','goggles','gloves','paper','soap']],
    ['Residus i neteja',['bin-paper','bin-bio','bin-liquid','bin-sharps','dustpan']],
    ['Altres',[]]
  ];
  const groupOf=type=>groups.find(([,types])=>types.includes(type))?.[0]||'Altres';
  const stations=[['balance','Balança'],['microscope','Microscopi'],['centrifuge','Centrífuga'],['sink','Pica'],['ph','pH-metre'],['spec','Espectrofotòmetre'],['hood','Cabina'],['autoclave','Autoclau'],['gel','Electroforesi'],['fridge','Nevera']];
  const tr=text=>window.labT?window.labT(text):text;
  const plain=text=>String(text).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[’'·]/g,' ');
  let found=[], pick=0, wasLocked=false;
  // Una entrada per nom (els exemplars iguals s'agrupen); cada entrada es busca pel nom en català i en castellà i per la seva família.
  function entries() {
    const byName=new Map();
    for(const item of api().catalog()) {
      const entry=byName.get(item.name)||{name:item.name,type:item.type,fixed:item.fixed,count:0,free:0,held:false};
      entry.count++;if(!item.busy)entry.free++;if(item.held)entry.held=true;
      byName.set(item.name,entry);
    }
    const list=[...byName.values()].map(e=>({...e,kind:'item',group:groupOf(e.type)}));
    for(const [id,name] of stations) list.push({kind:'station',id,name,group:'Equips'});
    for(const e of list) e.hay=' '+plain(e.name+' '+tr(e.name)+' '+e.group+' '+tr(e.group))+' ';
    return list;
  }
  function search(query) {
    const words=plain(query).split(/\s+/).filter(Boolean);
    const all=entries();
    if(!words.length) return all;
    const score=e=>{let s=0;for(const w of words){const i=e.hay.indexOf(w);if(i<0)return -1;s+=e.hay[i-1]===' '?2:1;if(e.hay.slice(i,i+w.length+1)===w+' ')s+=2;}return s;};
    return all.map(e=>[score(e),e]).filter(([s])=>s>=0).sort((x,y)=>y[0]-x[0]||(x[1].kind==='station')-(y[1].kind==='station')||x[1].name.length-y[1].name.length).map(([,e])=>e);
  }
  const row=(e,i)=>'<button type="button" class="fl-hit'+(i===pick?' on':'')+'" data-i="'+i+'">'+
    '<span>'+esc(e.name)+(e.count>1?' <b>×'+e.count+'</b>':'')+'</span>'+
    '<small>'+(e.kind==='station'?'Ves-hi':e.held?'Ja el portes':e.fixed&&!['gloves','coat','goggles','paper'].includes(e.type)?'Ves-hi':e.fixed?'Fes servir':e.free?'Agafa':'Dins d’un equip')+'</small></button>';
  function renderResults() {
    const box=drawer.querySelector('.fl-results');
    if(!box) return;
    const query=drawer.querySelector('.fl-search').value;
    found=search(query);pick=Math.min(pick,Math.max(0,found.length-1));
    if(!found.length) {box.innerHTML='<p class="fl-tip">No hi ha cap material amb aquest nom.</p>';return;}
    if(query.trim()) {box.innerHTML='<div class="fl-hits">'+found.slice(0,40).map(row).join('')+'</div>';return;}
    // Sense text, la llista surt agrupada: l'ordre de «found» ha de ser el mateix que es veu (Retorn agafa el ressaltat).
    const order=['Equips',...groups.map(([title])=>title)];
    found=order.flatMap(title=>found.filter(e=>e.group===title));
    let html='',i=0;
    for(const title of order) {
      const part=found.map((e,n)=>[e,n]).filter(([e])=>e.group===title);
      if(!part.length) continue;
      html+='<section><h3>'+title+'</h3><div class="fl-chips">'+part.map(([e,n])=>'<button type="button" data-i="'+n+'"'+(n===pick?' class="on"':'')+'>'+esc(e.name)+(e.count>1?' <b>×'+e.count+'</b>':'')+'</button>').join('')+'</div></section>';
      i+=part.length;
    }
    box.innerHTML=html;
  }
  function renderStore() {
    drawer.innerHTML='<header><h2>Material</h2><button type="button" data-close aria-label="Tanca">×</button></header>'+
      '<input class="fl-search" type="search" placeholder="Cerca: vas 250, P1000, guants, sang…" autocomplete="off" spellcheck="false" aria-label="Cerca material">'+
      '<p class="fl-tip">Escriu i prem Retorn (o clica): el tindràs a la mà. El que portaves torna al seu lloc. Els equips et porten davant seu.</p>'+
      '<div class="fl-results"></div><footer><button type="button" data-reset>Reposa tot el material</button></footer>';
    pick=0;renderResults();
    drawer.querySelector('.fl-search').focus({preventScroll:true});
    setTimeout(()=>{const input=drawer.querySelector('.fl-search');if(input&&document.activeElement!==input&&view==='store')input.focus({preventScroll:true});},20);
  }
  function choose(i) {
    const e=found[i];
    if(!e) return;
    const canvas=viewport.querySelector('canvas'), relock=wasLocked;
    if(e.kind==='station') scene.free.goTo(e.id);
    else {
      const result=api().take(e.name);
      if(result.go) {scene.free.goTo(result.go);notice(e.name+' · t’hi portem.');}
    }
    open(view);
    canvas.focus({preventScroll:true});
    if(relock) try{scene.free.lock();}catch{}
  }
  drawer.addEventListener('input',event=>{if(event.target.classList.contains('fl-search')){pick=0;renderResults();}});
  drawer.addEventListener('keydown',event=>{
    if(!event.target.classList.contains('fl-search')) return;
    const step=event.key==='ArrowDown'?1:event.key==='ArrowUp'?-1:0;
    if(step) {event.preventDefault();pick=(pick+step+found.length)%Math.max(1,found.length);renderResults();drawer.querySelector('.fl-hit.on,.fl-chips .on')?.scrollIntoView({block:'nearest'});}
    else if(event.key==='Enter') {event.preventDefault();choose(pick);}
    else if(event.key==='Escape') {event.preventDefault();open(view);viewport.querySelector('canvas').focus({preventScroll:true});}
  });

  // ——— Reptes ———
  const parts=layers=>{const all={};let volume=0;for(const layer of layers){if(layer.solid)return null;for(const [k,v] of Object.entries(layer.parts)){all[k]=(all[k]||0)+v;volume+=v;}}return {all,volume};};
  const vessels=()=>api().mine.filter(o=>o.kind==='vessel'&&!o.infinite&&!o.gone&&o.layers.length);
  const tasks=[
    {id:'epi',title:'Equipa’t',text:'Posa’t la bata, els guants i les ulleres abans de manipular reactius.',check:()=>{const e=api().epi;return e.coat&&e.gloves&&e.goggles;}},
    {id:'wash',title:'Rentat de mans',text:'Mulla, ensabona, frega 40 s, esbandeix i eixuga amb paper.',check:()=>api().events.some(e=>e.type==='handwash')},
    {id:'saline',title:'Sèrum fisiològic al 0,9 %',text:'Pesa 0,9 g de NaCl, dissol-lo i enrasa a 100 mL al matràs aforat. Tolerància: 8,5–9,5 g/L.',
      check:()=>vessels().some(o=>{const p=parts(o.layers);if(!p||p.volume<50000||!p.all.nacl)return false;const gl=api().chem.grams('nacl',p.all.nacl)/(p.volume/1e6);return gl>=8.5&&gl<=9.5;})},
    {id:'ethanol',title:'Etanol al 70 %',text:'Dilueix etanol de 96 % amb aigua destil·lada fins al 70 % (mínim 50 mL). Tolerància: 68–72 %.',
      check:()=>vessels().some(o=>{const p=parts(o.layers);if(!p||p.volume<50000)return false;const share=(p.all.ethanol||0)/p.volume;return share>=.68&&share<=.72;})},
    {id:'bleach',title:'Lleixiu 1:10',text:'Prepara 100 mL de lleixiu diluït 1:10 (10 mL de lleixiu + 90 mL d’aigua).',
      check:()=>vessels().some(o=>{const p=parts(o.layers);if(!p||p.volume<90000)return false;const share=(p.all.bleach||0)/p.volume;return share>=.09&&share<=.11;})},
    {id:'dye',title:'Dilució d’un colorant',text:'Posa 5 gotes de colorant en 50 mL d’aigua i remena fins que el color sigui uniforme.',
      check:()=>vessels().some(o=>{const p=parts(o.layers);if(!p||p.volume<40000)return false;return Object.entries(p.all).some(([k,v])=>api().chem.S[k]?.dye&&v>=200&&v/p.volume<.02);})},
    {id:'spin',title:'Centrifuga sang',text:'Equilibra dos tubs de sang en posicions oposades i centrifuga’ls (≥ 1.500 rpm, ≥ 5 min).',
      check:()=>api().mine.some(o=>o.type==='bloodtube'&&/hematies/.test(o.fractions||''))},
    {id:'oil',title:'Objectiu d’immersió',text:'Observa el frotis de sang amb l’objectiu de 100× i una gota d’oli d’immersió.',
      check:()=>{const d=device.microscope;return d.power==='100×'&&d.oil&&d.slideMounted&&d.lightOn&&d.sample==='Frotis de sang'&&!document.getElementById('scope-live').hidden;}}
  ];
  let done=new Set();
  try{done=new Set(JSON.parse(localStorage.getItem('lab3d-reptes')||'[]'));}catch{}
  function checkTasks() {
    if(!active) return;
    for(const task of tasks) if(!done.has(task.id)) {
      let ok=false;try{ok=task.check();}catch{}
      if(ok) {done.add(task.id);notice('Repte completat: '+task.title);try{localStorage.setItem('lab3d-reptes',JSON.stringify([...done]));}catch{}if(view==='tasks')renderTasks();}
    }
    $('#fl-task-count').textContent=done.size+'/'+tasks.length;
  }
  setInterval(checkTasks,1200);
  function renderTasks() {
    drawer.innerHTML='<header><h2>Reptes</h2><button type="button" data-close aria-label="Tanca">×</button></header><p class="fl-tip">Són opcionals: el laboratori és lliure. Es comproven sols quan el resultat és correcte.</p>'+
      tasks.map(task=>'<article class="fl-task'+(done.has(task.id)?' done':'')+'"><i></i><div><h3>'+task.title+'</h3><p>'+task.text+'</p></div></article>').join('')+
      '<footer><button type="button" data-clear>Torna a començar els reptes</button></footer>';
  }

  // ——— Ajustos ———
  const levelNames={baixa:'Baixa',mitjana:'Mitjana',alta:'Alta',ultra:'Ultra','4k':'4K'};
  function renderSettings() {
    const cfg=scene.settings();
    const range=(name,label,min,max,step,value,unit='')=>'<label class="fl-range"><span>'+label+'</span><input type="range" data-set="'+name+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"><output>'+value+unit+'</output></label>';
    const choice=(name,label,options,value)=>'<div class="fl-choice"><span>'+label+'</span><div>'+options.map(([v,text])=>'<button type="button" data-set="'+name+'" data-value="'+v+'"'+(String(v)===String(value)?' class="on"':'')+'>'+text+'</button>').join('')+'</div></div>';
    drawer.innerHTML='<header><h2>Ajustos</h2><button type="button" data-close aria-label="Tanca">×</button></header>'+
      '<p class="fl-tip">Tria un nivell segons el teu ordinador. Si va lent, baixa el nivell o deixa activat l’ajust automàtic.</p>'+
      choice('level','Qualitat gràfica',scene.levels.map(v=>[v,levelNames[v]]),cfg.level)+
      range('scale','Escala de resolució',50,150,5,Math.round(cfg.scale*100),' %')+
      choice('shadow','Ombres',[[0,'Sense'],[1024,'Baixes'],[2048,'Mitjanes'],[4096,'Altes']],cfg.shadow)+
      choice('ao','Oclusió ambiental',[[0,'No'],[1,'Sí']],cfg.ao?1:0)+
      choice('fps','Límit de fotogrames',[[30,'30'],[45,'45'],[60,'60']],cfg.fps)+
      choice('auto','Ajust automàtic si va lent',[[0,'No'],[1,'Sí']],cfg.auto?1:0)+
      range('fov','Camp de visió',55,90,1,cfg.fov,'°')+
      range('sens','Sensibilitat del ratolí',40,200,10,Math.round(cfg.sens*100),' %')+
      choice('meter','Comptador de fps',[[0,'No'],[1,'Sí']],$('#fl-fps').hidden?0:1)+
      '<p class="fl-stats" id="fl-stats"></p>'+
      '<footer><button type="button" data-shot>Descarrega una imatge 4K</button><button type="button" data-panel>Tauler d’equip</button></footer>';
    stats();
  }
  function stats() {
    const s=scene.stats();
    const text=s.fps+' fps · '+s.ms+' ms · '+s.calls+' crides · resolució ×'+s.ratio;
    const line=root.querySelector('#fl-stats');
    if(line) line.textContent=text;
    $('#fl-fps').textContent=s.fps+' fps';
  }
  function applySetting(name,raw) {
    if(name==='meter') {$('#fl-fps').hidden=raw==='0';try{localStorage.setItem('lab3d-fps',raw);}catch{}return renderSettings();}
    const value=name==='level'?raw:Number(raw);
    const next=name==='scale'||name==='sens'?{[name]:value/100}:name==='ao'||name==='auto'?{[name]:Boolean(value)}:{[name]:value};
    scene.settings(next);
    if(name==='level') {
      try{localStorage.setItem('lab3d-nivell',value);}catch{}
      notice('Qualitat '+levelNames[value]+'. El detall dels models nous s’aplica en recarregar la pàgina.');
    }
    if(name!=='scale'&&name!=='fov'&&name!=='sens') renderSettings();
  }

  // ——— Ajuda ———
  function renderHelp() {
    const rows=[['W A S D','caminar (Maj: més de pressa)'],['Ratolí','mirar · «Captura el ratolí» per moure’s com en un joc'],['Clic o E','agafar, deixar o fer servir allò que mires'],
      ['Q','tornar al seu lloc el que tens a la mà'],['G','deixar anar el que tens a la mà (cau)'],['V','llançar-ho (mantén per fer més força) · amb la mà buida, empènyer'],['Z','abocar sobre la superfície que mires'],['X','ajupir-se o aixecar-se'],['Roda','canviar la dosi o el volum'],['C','tapar o destapar'],['R','agitar el recipient · fregar les mans'],
      ['F','expulsar la punta · treure la pera'],['Maj + clic','amb l’espàtula, deixar caure només una mica'],['B o Tab','cerca material i agafa’l directament'],['O','ajustos'],['H','aquesta ajuda']];
    drawer.innerHTML='<header><h2>Controls</h2><button type="button" data-close aria-label="Tanca">×</button></header>'+
      '<dl class="fl-help">'+rows.map(([k,text])=>'<dt><kbd>'+k+'</kbd></dt><dd>'+text+'</dd>').join('')+'</dl>'+
      '<p class="fl-tip">Per abocar, agafa un recipient i clica’n un altre. Per pesar, deixa una navecilla al plat de la balança, prem TARA i afegeix-hi el sòlid amb l’espàtula.</p>'+
      '<footer><button type="button" data-lock>Captura el ratolí</button></footer>';
  }

  function open(next) {
    view=view===next?'':next;
    drawer.hidden=!view;
    if(view==='store') renderStore();
    if(view==='tasks') renderTasks();
    if(view==='settings') renderSettings();
    if(view==='help') renderHelp();
    if(view==='store') wasLocked=Boolean(document.pointerLockElement);
    if(view&&document.pointerLockElement) document.exitPointerLock();
    for(const button of root.querySelectorAll('.fl-bar [data-do]')) button.classList.toggle('on',button.dataset.do===view);
  }
  root.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button) return;
    if(button.dataset.press) {scene.free.press(button.dataset.press);button.blur();return;}
    const what=button.dataset.do;
    if(what==='exit') return exit();
    if(what==='notebook') return notebook();
    if(what) return open(what);
    if(button.dataset.close!=null) return open(view);
    if(button.dataset.i!=null) {choose(Number(button.dataset.i));return;}
    if(button.dataset.go) {scene.free.goTo(button.dataset.go);open(view);viewport.querySelector('canvas').focus({preventScroll:true});return;}
    if(button.dataset.reset!=null) {api().reset();return;}
    if(button.dataset.clear!=null) {done=new Set();try{localStorage.removeItem('lab3d-reptes');}catch{}api().events.length=0;renderTasks();return;}
    if(button.dataset.shot!=null) return shot();
    if(button.dataset.panel!=null) {open(view);return panel();}
    if(button.dataset.lock!=null) {open(view);return scene.free.lock();}
    if(button.dataset.set) applySetting(button.dataset.set,button.dataset.value);
  });
  root.addEventListener('input',event=>{
    const input=event.target.closest('input[data-set]');
    if(!input) return;
    input.nextElementSibling.textContent=input.value+(input.dataset.set==='fov'?'°':' %');
    applySetting(input.dataset.set,input.value);
  });
  window.addEventListener('keydown',event=>{
    if(!active||event.ctrlKey||event.metaKey||event.altKey||event.target.closest?.('input,textarea,select')||document.querySelector('dialog[open]')) return;
    // Amb el cercador obert, el que s'escriu fora del camp hi va a parar (no es perd ni mou la càmera).
    if(view==='store'&&event.key.length===1) {drawer.querySelector('.fl-search')?.focus({preventScroll:true});return;}
    if(event.code==='Tab'||event.code==='KeyB') {event.preventDefault();if(view!=='store')open('store');else open(view);}
    else if(event.code==='KeyO') open('settings');
    else if(event.code==='KeyH') open('help');
    else if(event.code==='Escape'&&view) open(view);
  });

  // ——— Etiquetes ———
  const askForm=$('#fl-ask');
  let askDone=null;
  function ask(title,callback) {
    if(document.pointerLockElement) document.exitPointerLock();
    askForm.querySelector('label').textContent=title;
    const input=askForm.querySelector('input');
    input.value='';askForm.hidden=false;askDone=callback;
    setTimeout(()=>input.focus(),30);
  }
  askForm.addEventListener('submit',event=>{event.preventDefault();askForm.hidden=true;askDone?.(askForm.querySelector('input').value.trim());askDone=null;});
  askForm.querySelector('[data-cancel]').addEventListener('click',()=>{askForm.hidden=true;askDone=null;});

  function setActive(on) {
    active=on;
    root.hidden=!on;
    document.body.classList.toggle('free-lab',on);
    clearInterval(fpsTimer);
    if(on) {
      try{$('#fl-fps').hidden=localStorage.getItem('lab3d-fps')!=='1';}catch{}
      fpsTimer=setInterval(()=>{if(!$('#fl-fps').hidden||view==='settings')stats();},1000);
      checkTasks();
      let seen=false;try{seen=localStorage.getItem('lab3d-lliure-vist')==='1';localStorage.setItem('lab3d-lliure-vist','1');}catch{}
      if(!seen) open('help');
    } else {view='';drawer.hidden=true;}
    window.dispatchEvent(new Event('resize'));
  }
  return {setActive,hud,notice,ask,goggles(on){$('#fl-goggles').hidden=!on;},open,tasks,done:()=>[...done]};
};
