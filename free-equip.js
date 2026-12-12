// Equips del laboratori amb material propi (mode lliure): pH-metre, espectrofotòmetre, electroforesi, autoclau, cabina i nevera.
// labFreeEquip({T,fx,chem,h}) → {station, fridge, update, reset, inHood}
// «h» són les utilitats de free-actions: note, log, event, total, topLiquid, addChunk, takeTop, reactIn, redraw, watch, setCap, movable, round, AMBIENT.
window.labFreeEquip = ({T,fx,chem,h}) => {
  const clamp=T.MathUtils.clamp;
  const fmt=(value,digits=2)=>new Intl.NumberFormat('ca-ES',{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value);
  const own=o=>Boolean(o?.freeOnly&&o.kind==='vessel'&&o.gauge);
  const liquidParts=o=>{const parts={};for(const layer of o.layers) if(!layer.solid) for(const [kind,v] of Object.entries(layer.parts)) parts[kind]=(parts[kind]||0)+v;return parts;};
  const warned=new Set();
  const once=(key,text)=>{if(warned.has(key)) return;warned.add(key);h.note(text);};
  const point=new T.Vector3();

  // ——— Llocs dins dels equips: l'objecte hi queda deixat (no instal·lat), així s'hi pot pipetejar o abocar ———
  const SLOTS={autoclave:[[-.1,0,0],[.1,0,0]],hood:[[-.2,0,.15],[.2,0,.15],[0,0,.17]],fridge:[]};
  for(const y of [.702,1.25,1.798]) for(const x of [4.62,4.8,4.98]) SLOTS.fridge.push([x,y,-2.6]);
  const placed=id=>fx.samples.filter(o=>o.place?.id===id&&!o.gone);
  const stands=o=>Boolean(o?.freeOnly&&h.movable(o)&&(o.type==='rack'||(own(o)&&!h.round(o)&&!['washbottle','dropper','solidjar','ownslide','weighboat'].includes(o.type))));
  function stow(id,object,anchor,blocked=[]) {
    const used=new Set([...placed(id).map(o=>o.place.slot),...blocked]);
    const slot=SLOTS[id].findIndex((_,i)=>!used.has(i));
    if(slot<0) return false;
    point.set(...SLOTS[id][slot]);
    if(anchor) {anchor.updateWorldMatrix(true,false);anchor.localToWorld(point);}
    object.rest.copy(point);
    fx.release();
    object.place={id,slot};
    return true;
  }

  // ——— pH-metre: qualsevol vas de fins a 250 mL sota l'elèctrode ———
  function ph(key,api,st) {
    const held=api.held, sample=api.mounted('sample');
    if((key==='dock'||key===null)&&held) {
      if(!own(held)) return false;                              // vasos de patró: el flux de sempre
      if(held.type!=='beaker'||held.nominal>250000) {h.note('Sota l’elèctrode hi cap un vas de precipitats de fins a 250 mL.');return true;}
      if(sample) {h.note('Retira primer el vas que hi ha al porta mostres.');return true;}
      if(!h.total(held)) {h.note('El vas és buit: posa-hi la mostra abans de mesurar-ne el pH.');return true;}
      st.probeDown(api,false);
      if(api.mount('sample',st.dock)===false) return true;
      h.note('Vas col·locat. Baixa l’elèctrode amb SONDA i prem pH.');
      return true;
    }
    if(!own(sample)) return false;
    if(key==='cal') {h.note('CAL requereix el patró de pH 7,00 o pH 4,01.');return true;}
    if(key!=='measure'&&key!=='acid'&&key!=='base') return false;      // retirar el vas, SONDA i ZERO: com sempre
    if(!api.state.probeDown) {h.note('Baixa l’elèctrode amb SONDA abans de mesurar.');return true;}
    if(key!=='measure') {
      const kind=key==='acid'?'hcl':'naoh';
      h.addChunk(sample,{volume:500,parts:{[kind]:500}});
      h.log('pH-metre','Valorant','0,5 mL de '+chem.S[kind].name+' → '+sample.name+'.');
    }
    const liquid=h.topLiquid(sample);
    if(!liquid||chem.solvent(liquid.parts)<=0) {h.note('Cal un líquid aquós per mesurar-ne el pH.');return true;}
    const real=chem.pH(liquid.parts), calibrated=api.value.calibration?.length===2;
    const shown=clamp(calibrated?real+(Math.random()-.5)*.02:real*.955+.34+(Math.random()-.5)*.06,0,14);
    const text=fmt(shown)+' pH';
    api.display(text);
    h.log('pH-metre','Mesura',sample.name+' · '+text+(calibrated?'':' (sense calibrar)')+'.');
    h.event({type:'phmeter',id:sample.id,ph:Number(shown.toFixed(2)),real:Number(real.toFixed(2)),calibrated});
    if(!calibrated) once('ph-cal','Lectura orientativa: el pH-metre no està calibrat. Calibra’l amb els patrons de pH 7,00 i 4,01 (CAL).');
    return true;
  }

  // ——— Espectrofotòmetre: cubetes pròpies, blanc i absorbància segons la composició (llei de Lambert-Beer) ———
  function spec(key,api,st) {
    const held=api.held, state=api.state, value=api.value, cuvette=api.mounted('cuvette');
    if((key==='slot'||key===null)&&held) {
      if(held.type!=='owncuvette') {
        if(!own(held)) return false;
        h.note('Al portacubetes només hi cap una cubeta. Omple’n una amb la micropipeta o una pipeta Pasteur.');return true;
      }
      if(!state.lidOpen) {h.note('Obre la tapa abans de canviar la cubeta.');return true;}
      if(cuvette) {h.note('Retira la cubeta que hi ha al portacubetes.');return true;}
      const name=held.name;
      if(api.mount('cuvette',st.slot)===false) return true;
      h.note(name+' al portacubetes. Tanca la tapa.');
      return true;
    }
    if(cuvette?.type!=='owncuvette'||(key!=='blank'&&key!=='measure')) return false;
    if(!state.power) {h.note('Prem ON per engegar l’espectrofotòmetre.');return true;}
    if(state.lidOpen) {h.note('Tanca la tapa per evitar l’entrada de llum.');return true;}
    if(h.total(cuvette)<1500) {h.note('La cubeta ha de tenir almenys 1,5 mL perquè el feix travessi el líquid.');return true;}
    const nm=Number(value.wavelength), raw=chem.absorbance(liquidParts(cuvette),nm);
    if(key==='blank') {
      if(raw>.06) {h.note('El blanc ha de ser el dissolvent sense colorant (aigua destil·lada o el tampó).');return true;}
      state.ownBlank={nm,base:raw};value.blank=value.wavelength;
      api.display(nm+' nm · BLANC');
      h.log('Espectrofotòmetre','Blanc',nm+' nm · '+cuvette.name+'.');
      h.event({type:'spec-blank',id:cuvette.id,nm});
      return true;
    }
    if(state.ownBlank?.nm!==nm) {h.note('Fes primer el blanc a '+nm+' nm amb una cubeta de dissolvent.');return true;}
    const A=Math.max(0,raw-state.ownBlank.base+(Math.random()-.5)*.004);
    if(A>2.5) {api.display('A > 2,5');h.note('Absorbància fora d’escala: dilueix la mostra i torna-la a mesurar.');}
    else api.display('A '+fmt(A,3)+' · '+fmt(100*Math.pow(10,-A),1)+' %T');
    h.log('Espectrofotòmetre','Mesura',cuvette.name+' · '+nm+' nm · A = '+(A>2.5?'> 2,5':fmt(A,3))+'.');
    h.event({type:'spec',id:cuvette.id,nm,A:Number(A.toFixed(3))});
    return true;
  }

  // ——— Electroforesi: pous carregats amb micropipeta; cada colorant migra segons la seva càrrega i mida ———
  const gel={wells:{},dots:[],bands:[],timer:null,built:false};
  function gelBuild(st) {
    if(gel.built) return;
    gel.built=true;
    const dotGeometry=new T.BoxGeometry(.024,.004,.046), bandGeometry=new T.BoxGeometry(.023,.003,.012);
    for(let i=0;i<10;i++) {
      const dot=new T.Mesh(dotGeometry,new T.MeshStandardMaterial({roughness:.3}));
      dot.position.set((i-4.5)*.043,.0545,.096);dot.visible=false;st.mount.add(dot);gel.dots.push(dot);
      gel.bands.push([0,1,2].map(()=>{const band=new T.Mesh(bandGeometry,new T.MeshStandardMaterial({roughness:.3,transparent:true}));band.visible=false;st.mount.add(band);return band;}));
    }
  }
  function gelDraw(migrated,factor=1) {
    for(let i=0;i<gel.dots.length;i++) {
      const well=gel.wells[i+1], dot=gel.dots[i], bands=gel.bands[i];
      dot.visible=Boolean(well);
      for(const band of bands) band.visible=false;
      if(!well) continue;
      const look=chem.look(well.parts);
      dot.material.color.setRGB(look.r,look.g,look.b,T.SRGBColorSpace);
      if(!migrated) continue;
      const total=chem.sum(well.parts);
      const moving=Object.entries(well.parts).map(([kind,v])=>[kind,v,chem.mobility(kind)]).filter(([,v,m])=>m&&v/total>1e-4).sort((a,b)=>b[1]-a[1]).slice(0,3);
      well.result=[];
      moving.forEach(([kind,v,m],j)=>{
        const d=m*factor*.27, z=.096-d, name=chem.S[kind].name;
        if(z<-.185||z>.165) {well.result.push(name+': ha sortit del gel');return;}
        const band=bands[j];
        band.visible=true;band.position.set((i-4.5)*.043,.0515,z);
        band.material.color.setHex(chem.S[kind].color);band.material.opacity=clamp(.4+v/total*6,.4,1);
        well.result.push(name+' · '+Math.round(Math.abs(d)*350)+' mm cap al pol '+(m>0?'negatiu':'positiu'));
      });
      if(!moving.length) well.result.push('cap banda visible');
    }
  }
  function gelStation(key,api,st) {
    const held=api.held, well=key?.startsWith('well-');
    if(well&&held?.kind==='pipette'&&held.charge) {
      if(api.state.running) return false;
      if(!api.mounted('gel')) {h.note('Col·loca el gel a la cubeta abans de carregar els pous.');return true;}
      if(!api.open()) {h.note('Obre la tapa abans de carregar el pou.');return true;}
      if(held.charge.volume>40) {h.note('Un pou admet uns 20 µL: ajusta la micropipeta entre 5 i 20 µL.');return true;}
      gelBuild(st);
      const n=Number(key.slice(5)), slot=gel.wells[n]||(gel.wells[n]={volume:0,parts:{}});
      for(const [kind,v] of Object.entries(held.charge.parts)) slot.parts[kind]=(slot.parts[kind]||0)+v;
      slot.volume+=held.charge.volume;
      const text=chem.describe(slot.parts);
      held.charge=null;
      api.state.migrated=false;
      gelDraw(false);
      api.display('POU '+n);
      h.log('Electroforesi','Carrega','Pou '+n+' · '+text+'.');
      h.event({type:'gel-load',well:n});
      return true;
    }
    if(well&&held&&(own(held)||held.type==='pasteur'||held.type==='dropper'||held.type==='washbottle')) {h.note('Els pous es carreguen amb micropipeta (5–20 µL).');return true;}
    if(!Object.keys(gel.wells).length) return false;
    if(key==='clear') {gel.wells={};gelDraw(false);return false;}
    if(key==='run'&&!api.state.running&&api.mounted('gel')) {
      if(api.open()) {h.note('Tanca la tapa abans de connectar la font.');return true;}
      const v=api.value;
      api.state.running=true;
      api.display('MIGRACIÓ…');
      gel.timer={at:performance.now()+2600,api,factor:(v.voltage/150)*(v.time/30),text:v.voltage+' V · '+v.time+' min'};
      return true;
    }
    return false;
  }
  function gelFinish() {
    const {api,factor,text}=gel.timer;
    gel.timer=null;api.state.running=false;api.state.migrated=true;
    gelDraw(true,factor);
    api.display('CURSA COMPLETA');
    const lanes=Object.entries(gel.wells).map(([n,well])=>({well:Number(n),result:well.result}));
    h.note('Cursa completa: observa les bandes al gel.');
    h.log('Electroforesi','Cursa',text+' · '+lanes.map(lane=>'pou '+lane.well+': '+lane.result.join(', ')).join(' · ')+'.');
    h.event({type:'gel-run',lanes});
  }

  // ——— Autoclau: esterilitza el material propi deixat a la cambra ———
  // Cicle amb durades reals (autoclau de laboratori de sobretaula): purga, escalfament, meseta, despressurització i assecat.
  // 121 °C: 20 min de meseta (~57 min en total) · 134 °C: 5 min de meseta (~44 min). Les dades són de referència, no d'un model concret.
  let cycle=null;
  const PROGRAMS={
    121:[['PURGA',4,20,100],['ESCALFANT',12,100,121],['ESTERILITZANT',20,121,121],['DESPRESSURITZANT',6,121,100],['ASSECANT',15,100,80]],
    134:[['PURGA',4,20,100],['ESCALFANT',14,100,134],['ESTERILITZANT',5,134,134],['DESPRESSURITZANT',6,134,100],['ASSECANT',15,100,80]]
  };
  // Pressió manomètrica del vapor saturat (equació d'Antoine per a l'aigua): 121 °C ≈ 1,0 bar · 134 °C ≈ 2,0 bar.
  const gauge=t=>Math.max(0,Math.pow(10,8.14019-1810.94/(244.485+t))/750.06-1.013);
  const clock=s=>{s=Math.max(0,Math.ceil(s));const m=Math.floor(s/60);return m+':'+String(s%60).padStart(2,'0');};
  function cycleState(c,t) {
    let start=0;
    for(const [name,min,from,to] of c.program) {
      const length=min*60000;
      if(t<start+length) {const k=(t-start)/length;return {name,temperature:from+(to-from)*k,left:(c.length-t)/1000};}
      start+=length;
    }
    return null;
  }
  function autoclave(key,api,st) {
    const held=api.held;
    if(cycle) return false;                                         // el bloqueig del cicle ja el gestiona l'equip
    if(held?.freeOnly&&h.movable(held)&&(key==='bay'||key===null||key==='body')) {
      if(!api.open()) {if(key!=='bay') return false;h.note('Obre primer la porta de l’autoclau.');return true;}
      if(!stands(held)) {h.note('A l’autoclau hi van recipients que s’aguantin drets (vasos, matrassos, flascons). Els tubs, dins d’una gradeta.');return true;}
      const o=held;
      if(!stow('autoclave',o,st.anchor)) {h.note('La cambra és plena.');return true;}
      st.read(api,'CARREGAT');
      h.log('Autoclau','Càrrega',o.name+' a la cambra.');
      if(o.capped&&o.sealed&&h.total(o)>0) once('auto-cap','Recorda: els recipients amb líquid s’autoclaven amb el tap fluix, mai tancats del tot.');
      return true;
    }
    if(key==='water') {api.state.ownWater=true;return false;}
    const loads=placed('autoclave');
    if(key!=='cycle'||!loads.length||api.mounted('load')) return false;
    if(api.open()) {h.note('Tanca la porta abans d’iniciar el cicle.');return true;}
    if(!api.state.temperatureSelected) {h.note('Selecciona abans el programa: 121 °C o 134 °C.');return true;}
    if(!api.state.ownWater) {h.note('Comprova abans el nivell d’aigua del dipòsit (AIGUA).');return true;}
    const temperature=parseInt(api.value.temperature,10)===134?134:121;
    if(loads.some(o=>own(o)&&(liquidParts(o).ethanol||0)>h.total(o)*.1)) once('auto-ethanol','Compte: els líquids inflamables com l’etanol no s’autoclaven. S’evaporaran dins la cambra.');
    const program=PROGRAMS[temperature], length=program.reduce((n,[, min])=>n+min*60000,0);
    cycle={api,st,start:performance.now(),phase:-1,temperature,program,length,shown:''};
    api.state.busyUntil=Infinity;                                   // la porta es desbloqueja quan acaba el cicle (autoclaveFinish)
    st.led(true);
    const hold=program.find(([name])=>name==='ESTERILITZANT')[1];
    h.note('Cicle iniciat: uns '+Math.round(length/60000)+' min ('+hold+' min a '+temperature+' °C, més escalfament, despressurització i assecat). La porta queda bloquejada; mentrestant pots seguir treballant.');
    h.log('Autoclau','Cicle',temperature+' °C · '+hold+' min de meseta · '+Math.round(length/60000)+' min en total · '+loads.length+' a la cambra.');
    return true;
  }
  function sterilise(o,temperature) {
    if(own(o)&&h.total(o)>0) {
      const tight=o.capped&&o.sealed;
      for(const layer of o.layers) {
        const p=layer.parts;
        if(p.yeast) {p.yeastx=(p.yeastx||0)+p.yeast;delete p.yeast;}
        if(p.h2o2) {p.water=(p.water||0)+p.h2o2;delete p.h2o2;}
        if(p.blood) {p.coag=(p.coag||0)+p.blood*.4;p.water=(p.water||0)+p.blood*.6;delete p.blood;}
        if(p.ethanol) delete p.ethanol;
        if(p.bleach) {p.water=(p.water||0)+p.bleach;delete p.bleach;}
        layer.volume=chem.sum(p);
      }
      o.layers=o.layers.filter(layer=>layer.volume>1e-7);
      o.temp=temperature;
      h.reactIn(o);
      if(tight) {
        h.setCap(o,false);
        h.takeTop(o,h.total(o)*.25);
        h.note('Un recipient tancat del tot dins l’autoclau: la pressió ha fet saltar el tap i s’ha perdut part del contingut.');
      } else {
        const top=h.topLiquid(o);
        if(top) {chem.evaporate(top.parts,h.total(o)*.03);top.volume=chem.sum(top.parts);}
      }
      h.redraw(o);
    }
    o.temp=88;o.sterile=true;
    h.watch.add(o);
  }
  function autoclaveFinish() {
    const c=cycle;
    cycle=null;
    c.api.state.busyUntil=0;
    c.st.led(false);c.st.read(c.api,'CICLE COMPLET');
    const ids=[];
    for(const load of placed('autoclave')) for(const item of [load,...(load.slotItems||[]).filter(Boolean)]) {sterilise(item,c.temperature);ids.push(item.id);}
    h.note('Cicle complet: el material és estèril. Compte, surt calent.');
    h.log('Autoclau','Cicle complet',c.temperature+' °C · '+ids.length+' peces estèrils.');
    h.event({type:'autoclave',ids,temperature:c.temperature});
  }

  // ——— Cabina de seguretat: zona de treball per a material propi ———
  function hood(key,api,st) {
    const held=api.held;
    if(held?.freeOnly&&h.movable(held)&&(key==='work'||key===null)) {
      if(!api.open()) {h.note('Obre el vidre per accedir a la zona de treball.');return true;}
      if(!stands(held)) {h.note('A la cabina hi van recipients que s’aguantin drets. Els tubs, dins d’una gradeta.');return true;}
      const o=held;
      if(!stow('hood',o,st.anchor,api.mounted('work')?[2]:[])) {h.note('La zona de treball és plena.');return true;}
      if(!api.state.clean) once('hood-clean','Abans de treballar-hi, neteja la superfície de la cabina (NETEJA).');
      if(!api.value.air) once('hood-air','Engega el flux (FLUX) abans de treballar a la cabina: és el que protegeix la mostra i a tu.');
      h.log('Cabina','Càrrega',o.name+' a la zona de treball.');
      h.event({type:'hood',id:o.id,air:Boolean(api.value.air)});
      return true;
    }
    if(key==='uv'&&placed('hood').length) once('hood-uv','La llum UV només desinfecta les superfícies exposades i mai s’encén amb material o mans a dins: no substitueix l’autoclau.');
    return false;
  }
  const inHood=o=>o?.place?.id==='hood'&&Boolean(fx.options.stationDevice('hood')?.air);

  // ——— Nevera: es desa material propi als prestatges; es refreda a 4 °C ———
  function fridge(hit) {
    const held=fx.state.held;
    if(hit.tool!=='fridge'||!held?.freeOnly||held.source==='fridge'||held.kind!=='vessel'||!h.movable(held)) return false;
    if(['washbottle','dropper','solidjar','ownslide','weighboat'].includes(held.type)) return false;
    if(!fx.options.isOpen('fridge')) {fx.options.onFreeTool('fridge');return true;}
    const o=held;
    if(!stow('fridge',o,null)) {h.note('La nevera és plena.');return true;}
    o.temp??=h.AMBIENT;
    h.watch.add(o);
    h.log('Nevera','Desa',o.name+' · 4 °C.');
    h.event({type:'fridge',id:o.id});
    once('fridge-label','Retola sempre el que deses a la nevera: contingut, data i qui ho ha preparat.');
    return true;
  }

  function station(id,key,api,st) {
    if(id==='ph') return ph(key,api,st);
    if(id==='spec') return spec(key,api,st);
    if(id==='gel') return gelStation(key,api,st);
    if(id==='autoclave') return autoclave(key,api,st);
    if(id==='hood') return hood(key,api,st);
    return false;
  }
  function update(now) {
    if(cycle) {
      const state=cycleState(cycle,now-cycle.start);
      if(!state) autoclaveFinish();
      else {
        const temperature=Math.round(state.temperature), pressure=gauge(state.temperature);
        const text=state.name+' · '+temperature+' °C'+(pressure>.05?' · '+fmt(pressure,1)+' bar':'')+' · '+clock(state.left);
        if(text!==cycle.shown) {cycle.shown=text;cycle.st.read(cycle.api,text);}
        cycle.now=state;
      }
    }
    if(gel.timer&&now>=gel.timer.at) gelFinish();
  }
  function reset() {
    if(cycle) {cycle.st.led(false);cycle.api.state.busyUntil=0;cycle=null;}
    if(gel.timer) {gel.timer.api.state.running=false;gel.timer=null;}
    gel.wells={};gelDraw(false);
    warned.clear();
  }
  return {station,fridge,update,reset,inHood,placed,gel,cycle:()=>cycle&&{temperature:cycle.temperature,length:cycle.length,...cycle.now},finish(){if(cycle) cycle.start=-1e9;if(gel.timer) gel.timer.at=0;update(performance.now());}};
};
