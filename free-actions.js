// Mode lliure realista: material nou, accions entre objectes (abocar, pesar, pipetejar, rentar…), EPI i residus.
// S'enganxa a free-lab.js mitjançant window.extendFreeLab(fx) i només actua quan el mode lliure és actiu.
window.extendFreeLab = fx => {
  const {T,world,camera,options,samples}=fx;
  const sound=(kind,strength,where)=>options.onFreeSound?.(kind,strength,where?where.distanceTo(camera.position):1);
  const chem=window.labChem;
  const detail=(()=>{try{return ({baixa:.55,mitjana:.75}[localStorage.getItem('lab3d-nivell')])||1;}catch{return 1;}})();
  const G=window.labGlass({T,detail});
  const hands=window.labHands({T,parent:world,camera,mats:G.mats});
  const clamp=T.MathUtils.clamp, ease=t=>t*t*(3-2*t);
  const note=text=>options.onFreeNotice(text);
  const total=object=>object.layers.reduce((n,layer)=>n+layer.volume,0);
  const amount=chem.amount, num=chem.num;
  const mine=[];                                   // tot el que només existeix al mode lliure
  const epi={gloves:false,coat:false,goggles:false};
  const wash={wet:false,soap:false,rubbed:false,clean:false};
  const warned=new Set();
  let active=false, act=null, counter=0, balanceItem=null;
  const up=new T.Vector3(0,1,0), tmp=new T.Vector3(), tmp2=new T.Vector3(), tmpQ=new T.Quaternion();

  // ——— Feix de líquid i gotes ———
  const beamMaterial=new T.MeshPhysicalMaterial({roughness:.08,transparent:true,opacity:.8});
  const beam=new T.Mesh(new T.CylinderGeometry(1,1,1,10),beamMaterial);
  beam.visible=false;beam.renderOrder=1;world.add(beam);
  const drop=new T.Mesh(new T.SphereGeometry(.006,10,8),beamMaterial);
  drop.visible=false;world.add(drop);
  function showBeam(from,to,radius,parts,solid) {
    const look=chem.look(parts,solid);
    beamMaterial.color.setRGB(look.r,look.g,look.b,T.SRGBColorSpace);
    beamMaterial.opacity=solid?1:Math.max(.55,look.opacity);
    tmp.copy(to).sub(from);
    const length=tmp.length();
    if(length<.002){beam.visible=false;return;}
    beam.position.copy(from).addScaledVector(tmp,.5);
    beam.scale.set(radius,length,radius);
    beam.quaternion.setFromUnitVectors(up,tmp.normalize());
    beam.visible=true;
  }

  // ——— Capes: treure i afegir conservant sòlids ———
  const sameKinds=(a,b)=>{const ka=Object.keys(a.parts),kb=Object.keys(b.parts);return ka.length===kb.length&&ka.every(k=>k in b.parts);};
  function takeTop(object,volume) {
    const chunks=[];
    if(object.infinite) {
      const layer=object.layers.at(-1);
      const scale=volume/layer.volume, parts={};
      for(const [kind,value] of Object.entries(layer.parts)) parts[kind]=value*scale;
      return [{volume,parts,solid:layer.solid}];
    }
    let remaining=volume;
    while(remaining>1e-9&&object.layers.length) {
      const layer=object.layers.at(-1), take=Math.min(remaining,layer.volume), parts={};
      for(const [kind,value] of Object.entries(layer.parts)) {parts[kind]=value*take/layer.volume;layer.parts[kind]-=parts[kind];}
      layer.volume-=take;remaining-=take;
      if(layer.volume<1e-7) object.layers.pop();
      chunks.push({volume:take,parts,solid:layer.solid,temp:object.temp});
    }
    redraw(object);
    return chunks;
  }
  function showResidue(funnel) {
    funnel.residue=chem.sum(funnel.kept||{});
    funnel.bits.residue.visible=funnel.residue>1e-6;
    if(funnel.residue>0) funnel.bits.residue.scale.setScalar(Math.min(2.2,.6+Math.cbrt(funnel.residue/400)));
  }
  function addChunk(object,chunk) {
    if(chunk.volume<=1e-9) return;
    if(object.sterile&&!equip?.inHood(object)) {
      object.sterile=false;
      if(!warned.has('sterile')) {warned.add('sterile');note('En afegir-hi material fora de la cabina, el recipient deixa de ser estèril.');}
    }
    const funnel=object.funnel;
    if(chunk.solid&&funnel?.filter) {
      // El paper de filtre reté el sòlid.
      const kept=funnel.kept||={};
      for(const [kind,volume] of Object.entries(chunk.parts)) kept[kind]=(kept[kind]||0)+volume;
      showResidue(funnel);
      return;
    }
    if(!chunk.solid&&funnel?.filter&&funnel.residue>0) {
      // El líquid que travessa el filtre dissol el sòlid retingut fins a la solubilitat.
      const solvent=chem.waterLike(chunk.parts)+(chunk.parts.bleach||0);
      chunk={volume:chunk.volume,parts:{...chunk.parts}};
      for(const [kind,volume] of Object.entries(funnel.kept)) {
        const s=chem.S[kind];if(!s?.solubility||solvent<=0) continue;
        const room=chem.volumeOf(kind,s.solubility*solvent/1000)-(chunk.parts[kind]||0);
        const moved=Math.min(volume,Math.max(0,room));
        if(moved<=0) continue;
        chunk.parts[kind]=(chunk.parts[kind]||0)+moved;chunk.volume+=moved;
        funnel.kept[kind]-=moved;if(funnel.kept[kind]<1e-7) delete funnel.kept[kind];
      }
      showResidue(funnel);
    }
    const room=object.capacity-total(object);
    if(chunk.volume>room+1e-6) {
      const spilled=chunk.volume-Math.max(0,room), share=Math.max(0,room)/chunk.volume;
      spill(object,{volume:spilled,parts:Object.fromEntries(Object.entries(chunk.parts).map(([k,v])=>[k,v*(1-share)]))});
      chunk={volume:chunk.volume*share,parts:Object.fromEntries(Object.entries(chunk.parts).map(([k,v])=>[k,v*share])),solid:chunk.solid};
      if(chunk.volume<=1e-9) return;
    }
    if(object.temp!=null||chunk.temp!=null) {const before=total(object);object.temp=((object.temp??AMBIENT)*before+(chunk.temp??AMBIENT)*chunk.volume)/(before+chunk.volume);watch.add(object);}
    if(!chunk.solid) {object.dry=false;if(object.type==='ownslide') {object.wetAt=performance.now();object.dried=false;watch.add(object);}}
    const merge=layer=>{layer.volume+=chunk.volume;for(const [kind,value] of Object.entries(chunk.parts))layer.parts[kind]=(layer.parts[kind]||0)+value;};
    if(chunk.solid) {
      if(object.layers[0]?.solid) merge(object.layers[0]);
      else object.layers.unshift({volume:chunk.volume,parts:{...chunk.parts},solid:true});
    } else {
      const top=object.layers.at(-1);
      const aqueous=parts=>Object.keys(parts).every(kind=>chem.S[kind]?.aq!==false);
      if(top&&!top.solid&&(sameKinds(top,chunk)||(aqueous(top.parts)&&aqueous(chunk.parts)))) merge(top);
      else object.layers.push({volume:chunk.volume,parts:{...chunk.parts}});
    }
    object.used=true;
    redraw(object);
    reactIn(object);
  }
  function redraw(object,visible,extra) {
    if(object.gauge) G.refresh(object,visible,extra);
    if(object===balanceItem||object.installation?.id==='balance') refreshBalance();
  }
  function refreshBalance() {fx.invokeStation('balance',{key:'refresh'});}
  function stir(object,how='Remenes') {
    if(!total(object)) {note('El recipient és buit.');return;}
    const result=chem.stir(object.layers);
    object.layers=result.layers;
    redraw(object);
    reactIn(object);
    const liquid=object.layers.find(layer=>!layer.solid);
    fx.log('Poiata',how,object.name+' · '+amount(total(object))+(liquid?' · '+chem.describe(liquid.parts):'')+(result.notes.length?' · '+result.notes.join(' '):''));
    api.events.push({type:'stir',id:object.id});
  }

  // ——— Bassals ———
  const puddles=[];
  const blob=(()=>{const g=new T.CircleGeometry(1,40),p=g.attributes.position;for(let i=1;i<p.count;i++){const a=Math.atan2(p.getY(i),p.getX(i)),k=1+.11*Math.sin(a*3+1)+.07*Math.sin(a*5+2.3)+.05*Math.sin(a*8+.7);p.setXY(i,p.getX(i)*k,p.getY(i)*k);}return g;})();
  function spillAt(x,y,z,chunk) {
    let puddle=puddles.find(p=>p.body.visible&&Math.abs(p.body.position.y-y)<.06&&Math.hypot(p.body.position.x-x,p.body.position.z-z)<.2+(p.r||0)*.5);
    if(!puddle) {
      puddle=puddles.find(p=>!p.body.visible)||makeFixture('puddle-'+puddles.length,'Bassal a la poiata','puddle',[0,0,0],.1,.004,body=>{
        const disc=new T.Mesh(blob,new T.MeshPhysicalMaterial({roughness:.05,transparent:true,opacity:.6,clearcoat:1,envMapIntensity:1.6}));
        disc.rotation.x=-Math.PI/2;disc.rotation.z=Math.random()*6.283;disc.position.y=.0015;body.add(disc);body.userData.disc=disc;
      });
      if(!puddles.includes(puddle)) puddles.push(puddle);
      puddle.volume=0;puddle.parts={};puddle.solids=0;puddle.told=0;
      puddle.body.position.set(x,y+.002,z);
      puddle.rest.copy(puddle.body.position);
      puddle.body.visible=true;puddle.gone=false;
      puddle.floor=y<.3;
      puddle.name=puddle.floor?'Bassal a terra':'Bassal a la poiata';
    }
    puddle.volume+=chunk.volume;
    if(chunk.solid) puddle.solids+=chunk.volume;
    for(const [kind,value] of Object.entries(chunk.parts)) puddle.parts[kind]=(puddle.parts[kind]||0)+value;
    const radius=clamp(.03+Math.sqrt(puddle.volume/1000)*.012,.03,puddle.floor?.42:.24);
    puddle.r=radius;
    const disc=puddle.body.userData.disc, dry=puddle.solids>=puddle.volume*.999, look=chem.look(puddle.parts,dry);
    const wet=puddle.floor&&!dry?.8:1;                                              // el terra mullat es veu més fosc
    disc.scale.setScalar(radius);disc.material.color.setRGB(look.r*wet,look.g*wet,look.b*wet,T.SRGBColorSpace);disc.material.opacity=dry?.95:Math.max(.45,look.opacity);
    disc.material.roughness=dry?.9:.05;disc.material.clearcoat=dry?0:1;
    const nowSplash=performance.now();
    if(!dry&&nowSplash-(puddle.splashAt||0)>160) {puddle.splashAt=nowSplash;fxv.splash(x,y+.004,z,look,clamp(chunk.volume/15000,.3,1.5));}
    const slot='spill-'+Math.floor(performance.now()/4000);
    if(!warned.has(slot)) {warned.add(slot);note(puddle.floor?'S’ha vessat producte a terra. Eixuga-ho amb paper: rellisca.':'S’ha vessat líquid a la poiata. Eixuga-ho amb paper.');}
    if(!puddle.told||puddle.volume-puddle.told>=1000) {puddle.told=puddle.volume;api.events.push({type:'puddle',id:puddle.id,floor:puddle.floor,volume:puddle.volume});}
    return puddle;
  }
  function spill(near,chunk) {
    const where=near.body.getWorldPosition(new T.Vector3());
    tmp.copy(where);tmp.y+=.03;
    const ground=physics.cast(tmp,tmp2.set(0,-1,0),1.2);
    spillAt(where.x+.02,ground?ground.point.y:.96,where.z+near.r+.05,chunk);
  }

  // ——— Creació d'objectes ———
  const tares={beaker:{50:30,100:50,250:100,600:210,1000:320},cylinder:{10:35,25:55,50:85,100:130,250:240,500:420},
    flask:{25:25,50:40,100:60,250:110,500:190,1000:300},erlenmeyer:{100:60,250:110},testtube:{15:12},bloodtube:{4:6.5},
    falcon:{15:6.6,50:13},eppendorf:{.5:.5,1.5:1.0,2:1.1},washbottle:{500:60},dropper:{30:55},solidjar:{400:70}};
  function register(object,spec,extra={}) {
    Object.assign(object,{type:spec.type,freeOnly:true,spec},extra);
    object.restRot=new T.Euler(0,extra.turn||0,spec.long?0:0);
    if(spec.upright&&!extra.stand) {object.restRot.z=Math.PI/2;object.lying=true;}
    object.body.rotation.copy(object.restRot);
    if(object.lying) {object.body.position.y+=spec.r*.6;object.home.copy(object.body.position);object.rest.copy(object.body.position);}
    object.start={position:object.home.clone(),layers:JSON.stringify(object.layers||[]),sealed:object.sealed};
    mine.push(object);
    return object;
  }
  function makeVessel(spec,at,extra={}) {
    const id=extra.id||spec.type+'-'+(++counter);
    const object=fx.item(id,extra.name||spec.name,'vessel',...at,spec.r,spec.height);
    object.profile=spec.profile;
    object.gauge=G.gauge(spec.profile,spec.capacity,spec.nominalY);
    object.nominal=spec.capacity;
    object.capacity=object.gauge.brim;
    object.tare=extra.tare??spec.tare??tares[spec.type]?.[spec.capacity/1000]??20;
    object.bits=spec.build(object.body,object.gauge)||{};
    G.compact(object.body,object.bits);
    object.capped=Boolean(spec.capped||object.bits.setCap);
    object.sealed=object.capped&&extra.open!==true;
    object.opaqueWall=spec.opaqueWall;
    if(extra.fill) object.layers=[{volume:extra.fill.volume,parts:{...extra.fill.parts},solid:extra.fill.solid}];
    if(spec.spin) {object.rotorTube=true;object.slot=null;object.rotorScale=.9;object.rotorLift=.03;}
    Object.defineProperty(object,'mass',{get(){return object.tare+chem.mass(object.layers)+(object.funnel?40:0);},configurable:true});
    register(object,spec,extra);
    setCap(object,object.sealed);
    G.refresh(object);
    return object;
  }
  function makeTool(spec,at,extra={}) {
    const id=extra.id||spec.type+'-'+(++counter);
    const object=fx.item(id,extra.name||spec.name,'tool',...at,spec.r,spec.height);
    object.bits=spec.build(object.body)||{};
    G.compact(object.body,object.bits);
    object.tare=extra.tare??12;
    Object.defineProperty(object,'mass',{get(){return object.tare+(object.load?chem.mass([object.load]):0);},configurable:true});
    return register(object,spec,extra);
  }
  function makeFixture(id,name,type,at,r,height,build,extra={}) {
    const object=fx.item(id,name,'fixture',...at,r,height);
    Object.assign(object,{type,fixed:true,freeOnly:true,spec:{type}},extra);
    object.bits=build(object.body)||{};
    G.compact(object.body,object.bits);
    object.restRot=new T.Euler(0,extra.turn||0,0);
    object.body.rotation.copy(object.restRot);
    object.start={position:object.home.clone(),layers:'[]'};
    mine.push(object);
    return object;
  }
  function setCap(object,closed) {
    if(!object.capped) return;
    object.sealed=closed;
    if(object.bits.cap) object.bits.cap.visible=closed;
    object.bits.setCap?.(closed);
  }

  // ——— Disposició del material ———
  const Y=.96;
  const pure=(kind,volume)=>({volume,parts:{[kind]:volume}});
  const blend=(volume,shares)=>({volume,parts:Object.fromEntries(Object.entries(shares).map(([k,f])=>[k,volume*f]))});
  function row(x,z,specs,gap=.026,extra={}) {
    const made=[];
    for(const spec of specs) {
      x+=spec.r;
      made.push(makeVessel(spec,[x,Y,z],{id:spec.type+'-'+spec.capacity/1000,...(typeof extra==='function'?extra(spec):extra)}));
      x+=spec.r+gap;
    }
    return made;
  }
  // Prestatgeria de material (paret esquerra, entre l'armari i la poiata de preparació): el material de reserva endreçat
  // per famílies. Les poiates queden lliures per treballar; el cercador (B) porta qualsevol peça directament a la mà.
  const STORE={x:-6.47,z:1.06,width:1.96,depth:.42}, LEVELS=[.40,1.02,1.52];
  const store=new T.Group();store.position.set(STORE.x,0,STORE.z);store.rotation.y=Math.PI/2;store.userData.collide=true;world.add(store);
  for(const x of [-STORE.width/2,STORE.width/2]) for(const z of [-STORE.depth/2+.015,STORE.depth/2-.015]) G.box(store,x,.95,z,.03,1.9,.03,G.mats.steel);
  for(const y of [.08,...LEVELS,1.9]) G.box(store,0,y-.011,0,STORE.width+.03,.022,STORE.depth,G.mats.white);
  [['PROVETES · MATRASSOS','vidre aforat i graduat'],['VASOS · PIPETES','vasos, erlenmeyer i pipetes graduades'],['TUBS · CUBETES','gradetes, pasteur i cubetes']].forEach(([text,sub],i)=>{
    const sign=G.label(store,{text,sub,stripe:'#1f6f78',radius:STORE.depth/2+.004,y:LEVELS[i]-.072,height:.1,flat:.2});
    sign.position.x=STORE.width/2-.13;
  });
  // Col·loca peces en fila al llarg d'una lleixa (u: distància des de l'extrem del costat de la poiata de preparació).
  const shelfSpot=(level,u,across=0)=>[STORE.x+across,LEVELS[level],STORE.z+STORE.width/2-u];
  function shelve(level,list,gap=.025,start=.05) {
    let u=start;
    for(const [r,make] of list) {u+=r;make(shelfSpot(level,u));u+=r+gap;}
  }
  const facing={turn:Math.PI/2};
  shelve(0,[
    ...[500,250,100,50,10].map(ml=>{const spec=G.cylinder(ml);return [spec.r,at=>makeVessel(spec,at,{id:'cylinder-'+ml,...facing})];}),
    ...[1000,500,250,100,25].map(ml=>{const spec=G.flask(ml);return [spec.r,at=>makeVessel(spec,at,{id:'flask-'+ml,open:false,...facing})];})
  ]);
  shelve(1,[
    ...[1000,600,250,100].map(ml=>{const spec=G.beaker(ml);return [spec.r,at=>makeVessel(spec,at,{id:'beaker-'+ml,...facing})];}),
    [G.erlenmeyer(250).r,at=>makeVessel(G.erlenmeyer(250),at,{id:'erlenmeyer-250',...facing})]
  ],.03);
  function makeRack(kind,at,fill) {
    const spec=G.rack(kind);
    const rack=makeTool(spec,at,{tare:kind==='micro'?45:120,turn:Math.PI/2});   // de cara a qui mira la prestatgeria
    rack.slotItems=spec.slots.map(()=>null);
    fill.forEach((make,index)=>{
      if(!make) return;
      const tube=make();
      seat(tube,rack,index);
      tube.start.rack=rack;tube.start.slot=index;
    });
    return rack;
  }
  function seat(tube,rack,index) {
    const [x,z]=rack.spec.slots[index];
    rack.body.add(tube.body);
    tube.body.position.set(x,rack.spec.slotY,z);
    tube.body.rotation.set(0,0,0);
    tube.holder=rack;tube.holderSlot=index;
    rack.slotItems[index]=tube;
    tube.body.getWorldPosition(tube.rest);
  }
  function unseat(tube) {
    if(!tube.holder) return;
    tube.holder.slotItems[tube.holderSlot]=null;
    world.attach(tube.body);
    tube.holder=null;tube.holderSlot=null;
  }
  const off=[0,-5,0];
  const blood=()=>makeVessel(G.bloodTube(),off,{fill:pure('blood',4000)});
  const empty=make=>()=>makeVessel(make(),off,{open:false});
  // Lleixa de dalt: una gradeta per tipus de tub, amb els exemplars justos.

  const racks=[];
  shelve(2,[['tube',G.rack('tube').r],['tube',G.rack('tube').r],['tube50',G.rack('tube50').r],['micro',G.rack('micro').r]].map(([kind,r])=>[r,at=>racks.push({kind,at})]),.03);
  makeRack('tube',racks[0].at,[blood,blood,blood,blood,empty(G.testTube),empty(G.testTube),empty(G.testTube),null,null,null,null,null]);
  makeRack('tube',racks[1].at,[...Array(3).fill(empty(()=>G.falcon(15))),null,null,null,null,null,null,null,null,null]);
  makeRack('tube50',racks[2].at,[empty(()=>G.falcon(50)),empty(()=>G.falcon(50)),null]);
  // Gradeta d'Eppendorf: fila 1, sis tubs d'1,5 mL amb 1 mL de sang (mostra virtual); fila 2, sis d'1,5 mL buits per fer-hi alíquotes; fila 3, altres volums.
  const bloodEpp=()=>makeVessel(G.eppendorf(1.5),off,{fill:pure('blood',1000)});
  makeRack('micro',racks[3].at,[...Array(6).fill(bloodEpp),...Array(6).fill(empty(()=>G.eppendorf(1.5))),...Array(2).fill(empty(()=>G.eppendorf(.5))),...Array(2).fill(empty(()=>G.eppendorf(2))),null,null]);
  // Pipetes Pasteur i cubetes al final de la lleixa de dalt; pipetes graduades (estirades) i peres a la del mig.
  const topEnd=.05+[G.rack('tube'),G.rack('tube'),G.rack('tube50'),G.rack('micro')].reduce((n,spec)=>n+2*spec.r+.03,0);
  for(let i=0;i<2;i++) makeTool(G.pasteur(),shelfSpot(2,topEnd+.11,-.05+i*.06),facing);
  for(let i=0;i<3;i++) makeVessel(G.cuvette(),shelfSpot(2,topEnd+.27+i*.07),{id:'cuvette-'+(i+1),name:'Cubeta '+(i+1),...facing});
  const midEnd=.05+[1000,600,250,100].reduce((n,ml)=>n+2*G.beaker(ml).r+.03,0)+2*G.erlenmeyer(250).r+.03;
  [5,10,25].forEach((ml,i)=>makeTool(G.serological(ml),shelfSpot(1,midEnd+.3,-.09+i*.07),facing));
  [2,10,25].forEach((ml,i)=>makeTool(G.pump(ml),shelfSpot(1,midEnd+.66+i*.08),facing));
  // Prestatge de reactius (dos nivells) al fons de la poiata de preparació.
  const shelf=new T.Group();shelf.position.set(-2.52,Y,3.2);shelf.userData.collide=true;world.add(shelf);
  const shelfParts=[shelf,store];
  for(const y of [.36,.72]) G.box(shelf,0,y,0,1.12,.022,.2,G.mats.white);
  for(const x of [-.55,.55]) G.box(shelf,x,.37,0,.022,.74,.2,G.mats.white);
  G.box(shelf,0,.37,.095,1.12,.74,.008,G.mats.white).position.z=.096;
  const dyes=[['mblue','Blau de metilè'],['cviolet','Cristall violeta'],['safranin','Safranina'],['fuchsin','Fucsina'],['mgreen','Verd malaquita'],['eosin','Eosina'],
    ['morange','Taronja de metil'],['tartrazine','Groc de tartrazina'],['lugol','Lugol'],['nigrosin','Nigrosina'],['giemsa','Giemsa'],['red','Colorant vermell'],['blue','Colorant blau']];
  dyes.forEach(([kind,name],i)=>makeVessel(G.dropper(kind,name),[-3.03+i*.085,Y+(i<7?.373:.733),3.16],{id:'dye-'+kind,fill:pure(kind,22000),infinite:true}));
  const bottle=(id,kind,name,stripe,sub,shares,at)=>makeVessel(G.washBottle(kind,name,stripe,sub),at,{id,fill:blend(400000,shares),infinite:true,turn:at[2]>2?Math.PI:0});
  bottle('wash-water-1','distilled','Aigua destil·lada','#2b6a8a','H₂O · flascó rentador',{distilled:1},[-2.95,Y,3.14]);
  bottle('wash-ethanol-96','ethanol','Etanol 96 %','#c8283a','inflamable',{ethanol:.96,distilled:.04},[-2.74,Y,3.14]);
  bottle('wash-saline','distilled','Sèrum fisiològic','#2f9a63','NaCl 0,9 %',{distilled:.99583,nacl:.00417},[-2.53,Y,3.14]);
  bottle('wash-water-2','distilled','Aigua destil·lada','#2b6a8a','H₂O · flascó rentador',{distilled:1},[-.86,Y,.95]);
  // Garrafa d'aigua destil·lada amb aixeta (inesgotable).
  makeFixture('carboy','Garrafa d’aigua destil·lada · 10 L','carboy',[-2.2,Y,2.62],.17,.42,body=>{
    G.box(body,0,.03,0,.3,.06,.3,G.mats.grey);
    G.box(body,0,.25,0,.3,.38,.28,G.mats.ldpe);
    G.put(body,new T.CylinderGeometry(.05,.05,.03,20),G.mats.blue,0,.455,0);
    const tap=G.cyl(body,0,.12,-.165,.014,.06,G.mats.white);tap.rotation.x=Math.PI/2;
    G.cyl(body,0,.105,-.19,.01,.04,G.mats.white);
    G.box(body,0,.145,-.185,.012,.03,.04,G.mats.blue);
    const level=G.box(body,0,.2,0,.285,.27,.265,new T.MeshPhysicalMaterial({color:0xa9dbee,transparent:true,opacity:.45,roughness:.1}));level.renderOrder=1;
    G.label(body,{text:'AIGUA DESTIL·LADA',sub:'10 L',radius:.141,y:.3,height:.14,flat:.24,stripe:'#2b6a8a'});
    body.children.at(-1).rotation.y=Math.PI;body.children.at(-1).position.z=-.141;
  },{source:{distilled:1},spout:new T.Vector3(0,.085,-.19)});
  // Zona de pesada (poiata central, al costat de la balança).
  const saltJar=makeVessel(G.jar('nacl','Clorur de sodi','NaCl · 500 g'),[-3.56,Y,.93],{id:'salt',fill:{volume:231000,parts:{nacl:231000},solid:true},infinite:true});
  for(let i=0;i<2;i++) makeVessel(G.weighBoat(),[-3.32+i*.17,Y,.95],{id:'boat-'+(i+1),open:true});
  makeTool(G.spatula(),[-2.96,Y,.97],{id:'spatula',tare:28});
  // Material de treball a la poiata central: un sol joc, agrupat (la resta és a la prestatgeria).
  // A l'esquerra hi ha el suport de micropipetes i la caixa de puntes (free-lab, layoutKit).
  makeVessel(G.beaker(250),[-.72,Y,.93],{id:'work-beaker'});
  makeTool(G.rod(),[-.62,Y,.99],{id:'glass-rod'});
  makeTool(G.funnel(),[-.5,Y,.95],{id:'funnel',stand:true,tare:40});
  makeTool(G.filterPack(),[-.34,Y,.98],{id:'filters'});
  makeTool(G.marker(),[-.24,Y,1.0],{id:'marker'});
  // Pica: flascons, sabó i paper.
  bottle('wash-water-sink','distilled','Aigua destil·lada','#2b6a8a','H₂O · flascó rentador',{distilled:1},[-4.24,Y,-3.42]);
  bottle('wash-ethanol-70','ethanol','Etanol 70 %','#e8742a','desinfectant · inflamable',{ethanol:.7,distilled:.3},[-4.07,Y,-3.42]);
  bottle('bleach','bleach','Lleixiu','#d0b21c','hipoclorit sòdic · corrosiu',{bleach:1},[-4.16,Y,-3.14]);
  makeFixture('soap','Dispensador de sabó','soap',[-5.62,1.5,-4.04],.07,.2,body=>{
    G.box(body,0,.1,.04,.11,.2,.08,G.mats.white);G.box(body,0,.11,.082,.07,.1,.004,G.mats.ldpe);
    G.box(body,0,.012,.07,.05,.024,.06,G.mats.grey);
  });
  makeFixture('paper','Dispensador de paper de mans','paper',[-4.38,1.52,-4.04],.14,.3,body=>{
    G.box(body,0,.16,.06,.3,.32,.12,G.mats.white);G.box(body,0,.02,.07,.2,.006,.09,G.mats.black);
    G.box(body,0,-.03,.075,.19,.09,.003,G.mats.paper);
  });
  const sheet=makeTool({type:'towel',r:.07,height:.02,name:'Paper de mans',build(body){
    const paper=G.box(body,0,.01,0,.13,.012,.11,G.mats.paper.clone());return {paper};
  }},off,{id:'towel',tare:2});
  sheet.gone=true;
  // EPI: guants al costat de la pica, bata i ulleres al costat de la porta.
  makeFixture('gloves','Guants de nitril (S · M · L)','gloves',[-6.66,1.42,-2.02],.2,.14,body=>{
    body.rotation.y=Math.PI/2;
    ['S','M','L'].forEach((size,i)=>{
      const b=new T.Group();b.position.set((i-1)*.15,0,.07);body.add(b);
      G.box(b,0,.07,0,.13,.14,.12,G.mats.card);G.box(b,0,.07,.061,.07,.05,.002,G.mats.nitrile);
      G.label(b,{text:'NITRIL '+size,sub:'100 u.',radius:.062,y:.12,height:.035,flat:.11,stripe:'#3f74c4'});
    });
  },{turn:Math.PI/2});
  makeFixture('coat','Penjador de bates','coat',[3.25,1.18,4.07],.3,.7,body=>{
    body.rotation.y=Math.PI;
    G.box(body,0,.66,.02,.7,.05,.03,G.mats.grey);
    const garment=new T.Group();body.add(garment);
    G.box(garment,0,.18,.07,.42,.86,.09,G.mats.fabric);
    for(const x of [-.25,.25]) G.box(garment,x,.3,.07,.11,.6,.085,G.mats.fabric);
    G.box(garment,0,.6,.075,.2,.07,.1,G.mats.fabric);
    for(const y of [.4,.2,0,-.2]) G.put(garment,new T.SphereGeometry(.009,8,6),G.mats.grey,.02,y,.118);
    const spare=new T.Group();spare.position.x=.5;body.add(spare);
    G.box(spare,0,.18,.07,.4,.86,.09,G.mats.fabric);
    return {garment};
  },{turn:Math.PI});
  makeFixture('goggles','Ulleres de protecció','goggles',[2.55,1.5,4.07],.12,.1,body=>{
    body.rotation.y=Math.PI;
    G.box(body,0,.06,.02,.2,.012,.04,G.mats.grey);
    const pair=new T.Group();body.add(pair);
    for(const x of [-.04,.04]) G.box(pair,x,.02,.06,.07,.05,.02,G.mats.plastic);
    G.box(pair,0,.045,.06,.16,.008,.022,G.mats.blue);
    return {pair};
  },{turn:Math.PI});
  // Residus.
  const bin=(id,name,type,at,material,text,stripe,hazard)=>makeFixture(id,name,type,at,.17,.5,body=>{
    G.put(body,G.lathe([[0,0],[.13,0],[.16,.46],[.165,.48]]),material);
    G.cyl(body,0,.49,0,.168,.02,G.mats.black);
    G.cyl(body,0,.502,0,.1,.004,G.mats.rubber);
    G.label(body,{text,sub:'',radius:.152,y:.28,height:.13,arc:1.5,stripe,hazard});
  });
  bin('bin-paper','Paperera','bin-paper',[-6.36,0,-2.3],G.mats.grey,'PAPER','#5a6b70');
  bin('bin-bio','Contenidor de residus biològics','bin-bio',[-6.36,0,-1.72],G.mats.bio,'BIOLÒGIC','#b8303c','bio');
  makeFixture('bin-liquid','Bidó de residus líquids','bin-liquid',[-1.95,Y,-2.72],.11,.3,body=>{
    G.box(body,0,.13,0,.2,.26,.16,G.mats.hdpe);G.cyl(body,0,.285,0,.045,.05,G.mats.red);
    G.label(body,{text:'RESIDUS LÍQUIDS',sub:'',radius:.081,y:.14,height:.11,flat:.18,stripe:'#b8303c',hazard:'warn'});
  });
  makeFixture('bin-sharps','Contenidor de punxants','bin-sharps',[4.95,Y,.42],.07,.2,body=>{
    G.put(body,G.lathe([[0,0],[.06,0],[.066,.16],[.05,.19]]),G.mats.yellow);G.cyl(body,0,.195,0,.05,.012,G.mats.red);
    G.label(body,{text:'PUNXANTS',sub:'',radius:.064,y:.09,height:.07,arc:1.6,stripe:'#b8303c',hazard:'bio'});
  });
  // Òptica: oli d'immersió, paper de lents, cobreobjectes.
  makeVessel(G.dropper('oil','Oli d’immersió'),[3.78,Y,.32],{id:'immersion-oil',fill:pure('oil',20000),infinite:true}).type='immersion-oil';
  makeTool(G.lensPaper(),[3.76,Y,.08],{id:'lens-paper'});
  makeTool({type:'dustpan',r:.12,height:.06,long:true,name:'Recollidor i raspall',build(body){
    G.box(body,0,.004,0,.2,.008,.16,G.mats.grey);
    for(const x of [-.1,.1]) G.box(body,x,.022,0,.008,.04,.16,G.mats.grey);
    G.box(body,0,.022,-.08,.2,.04,.008,G.mats.grey);
    G.box(body,0,.03,-.17,.032,.022,.18,G.mats.grey);
    G.box(body,0,.052,.03,.17,.016,.03,G.mats.white);
    G.box(body,0,.034,.03,.16,.022,.024,G.mats.bio);
    const debris=new T.Group();
    for(let i=0;i<7;i++) G.box(debris,(i-3)*.022,.014+(i%2)*.006,-.02+(i%3)*.02,.03,.004,.024,G.mats.glass).rotation.set(i*.4,i*.9,i*.3);
    body.add(debris);debris.visible=false;
    return {debris};
  }},[-6.3,0,-1.22],{id:'dustpan',tare:180});
  makeTool(G.coverslips(),[3.74,Y,-.16],{id:'coverslips'});
  // ——— Química lliure: prestatge de reactius, placa calefactora, tires de pH i preparacions pròpies ———
  const shelf2=new T.Group();shelf2.position.set(-4.415,Y,3.21);shelf2.userData.collide=true;world.add(shelf2);shelfParts.push(shelf2);
  G.box(shelf2,0,.66,0,2.32,.022,.21,G.mats.white);
  for(const x of [-1.1,0,1.1]) G.box(shelf2,x,.6,.07,.022,.12,.06,G.mats.grey);
  const SY=Y+.672;
  const reagent=(id,kind,name,stripe,sub,shares,i,hazard)=>makeVessel(G.washBottle(kind,name,stripe,sub,hazard),[-5.44+i*.2,SY,3.18],{id,fill:blend(400000,shares),infinite:true,turn:Math.PI});
  reagent('reagent-hcl','hcl','Àcid clorhídric 1 M','#c8283a','HCl · corrosiu',{hcl:1},0,'corrosive');
  reagent('reagent-naoh','naoh','Hidròxid de sodi 1 M','#c8283a','NaOH · corrosiu',{naoh:1},1,'corrosive');
  reagent('reagent-vinegar','vinegar','Vinagre','#e8742a','àcid acètic 5 %',{vinegar:1},2);
  reagent('reagent-h2o2','h2o2','Aigua oxigenada 3 %','#2b6a8a','H₂O₂',{h2o2:1},3);
  reagent('reagent-starch','starch','Solució de midó 1 %','#2f9a63','midó',{starch:1},4);
  reagent('reagent-albumin','albumin','Solució d’albúmina','#2f9a63','proteïna',{albumin:1},5);
  reagent('reagent-yeast','yeast','Suspensió de llevat','#2f9a63','llevat de forner',{yeast:1},6);
  reagent('reagent-urine','urine','Orina (mostra fictícia)','#d0b21c','mostra virtual',{urine:1},7,'bio');
  [['bicarb','Bicarbonat de sodi','NaHCO₃ · 500 g',230000],['cuso4','Sulfat de coure(II)','CuSO₄·5H₂O · 250 g',110000],['glucose','Glucosa','C₆H₁₂O₆ · 500 g',320000]]
    .forEach(([kind,name,sub,volume],i)=>makeVessel(G.jar(kind,name,sub),[-3.78+i*.19,SY,3.18],{id:'jar-'+kind,fill:{volume,parts:{[kind]:volume},solid:true},infinite:true,turn:Math.PI}));
  [['phth','Fenolftaleïna','indicador de pH'],['btb','Blau de bromotimol','indicador de pH'],['universal','Indicador universal','indicador de pH'],
    ['agno3','Nitrat de plata 0,1 M','reactiu de clorurs'],['benedict','Reactiu de Benedict','sucres reductors'],['biuret','Reactiu de Biuret','proteïnes']]
    .forEach(([kind,name,sub],i)=>makeVessel(G.dropper(kind,name,sub),[-2.435+i*.085,Y+.373,3.16],{id:'dye-'+kind,fill:pure(kind,22000),infinite:true}));
  makeTool({type:'phstrips',r:.04,height:.09,name:'Tires de pH',build(body){
    G.cyl(body,0,.04,0,.028,.08,G.mats.white);G.cyl(body,0,.086,0,.03,.012,G.mats.blue);
    G.label(body,{text:'pH 1–14',sub:'tires indicadores',radius:.0285,y:.042,height:.05,arc:2.6,stripe:'#3fae49'});
    const strip=G.box(body,0,.135,0,.012,.08,.002,new T.MeshStandardMaterial({color:0xf2ead0,roughness:.85}));strip.visible=false;
    const pad=G.box(body,0,.105,.0004,.012,.022,.0026,new T.MeshStandardMaterial({color:0xf2ead0,roughness:.85}));pad.visible=false;
    return {strip,pad};
  }},[-.13,Y,.99],{id:'ph-strips',tare:25});
  // pH-metre de butxaca: elèctrode de vidre a la punta, pantalla pròpia i calibratge amb tampons (7,00 primer; després 4,01 o 10,01).
  const penScreen=document.createElement('canvas');penScreen.width=192;penScreen.height=96;
  const penTexture=new T.CanvasTexture(penScreen);penTexture.colorSpace=T.SRGBColorSpace;
  function penShow(big,small='') {
    const c=penScreen.getContext('2d');
    c.fillStyle='#b9c6a2';c.fillRect(0,0,192,96);
    c.fillStyle='#1b2216';c.textAlign='right';c.font='bold 56px monospace';c.fillText(big,186,60);
    c.font='bold 22px sans-serif';c.fillText('pH',186,88);c.textAlign='left';c.fillText(small,8,88);
    penTexture.needsUpdate=true;
  }
  const pen=makeTool({type:'phpen',r:.03,height:.21,name:'pH-metre de butxaca',build(body){
    const shell=new T.MeshStandardMaterial({color:0x2b3d4f,roughness:.42});
    G.box(body,0,.128,0,.046,.152,.026,shell);
    G.box(body,0,.209,0,.036,.01,.02,shell);
    const screen=new T.Mesh(new T.PlaneGeometry(.036,.018),new T.MeshBasicMaterial({map:penTexture,toneMapped:false}));
    screen.position.set(0,.172,.0132);body.add(screen);
    for(const x of [-.011,.011]) G.cyl(body,x,.138,.0133,.0055,.003,G.mats.grey).rotation.x=Math.PI/2;
    G.cyl(body,0,.044,0,.012,.016,shell);
    G.cyl(body,0,.022,0,.0062,.03,G.mats.glass);
    G.put(body,new T.SphereGeometry(.0074,16,12),G.mats.glass,0,.007,0);
    const cap=G.cyl(body,0,.03,0,.016,.06,new T.MeshPhysicalMaterial({color:0xd4dfe4,transparent:true,opacity:.6,roughness:.25}));
    return {screen,cap};
  }},[.03,Y,1.02],{id:'ph-pen',tare:60});
  const resetPen=()=>{Object.assign(pen,{cal:[],reading:null,wetWith:null});penShow('--.--');};
  resetPen();
  // Tampons de calibratge en vasets de 50 mL (així no es contamina l'ampolla de reserva).
  [['buf7','Tampó pH 7,00'],['buf4','Tampó pH 4,01'],['buf10','Tampó pH 10,01']]
    .forEach(([kind,name],i)=>makeVessel(G.beaker(50),[.17+i*.12,Y,.99],{id:'buffer-'+kind.slice(3),name,fill:pure(kind,30000)}));
  const PLATE_Y=Y+.081, PLATE=[0,40,60,80,100,150];
  const plate=makeFixture('hotplate','Placa calefactora','hotplate',[-2.74,Y,2.66],.14,.09,body=>{
    G.box(body,0,.034,0,.25,.068,.27,G.mats.white);
    const top=G.cyl(body,0,.074,.012,.105,.012,new T.MeshStandardMaterial({color:0xdcdcd6,roughness:.4,emissive:0xff3a10,emissiveIntensity:0}));
    G.box(body,0,.04,-.137,.2,.05,.004,G.mats.black);
    const knob=G.cyl(body,.06,.04,-.146,.02,.016,G.mats.grey);knob.rotation.x=Math.PI/2;
    const lamp=G.box(body,-.06,.04,-.14,.03,.014,.004,new T.MeshStandardMaterial({color:0x2a2a2a,emissive:0xff5a1e,emissiveIntensity:0}));
    return {top,knob,lamp};
  });
  Object.assign(plate,{setting:0,heat:21,load:null});
  // Preparacions pròpies: portaobjectes nets (cada un és un recipient minúscul) i ceba per a l'epidermis.
  makeFixture('slides-new','Portaobjectes nets','slides-new',[3.5,Y,-.16],.08,.05,body=>{
    G.box(body,0,.02,0,.17,.04,.075,G.mats.card);
    for(let i=0;i<6;i++) G.box(body,-.06+i*.024,.045,0,.003,.03,.06,G.mats.glass).rotation.z=.22;
  });
  makeFixture('onion','Ceba · epidermis per a preparacions','onion',[3.5,Y,-.4],.07,.05,body=>{
    G.cyl(body,0,.008,0,.07,.016,G.mats.glass);
    G.put(body,new T.SphereGeometry(.05,20,12,0,Math.PI*2,0,Math.PI/2),new T.MeshStandardMaterial({color:0xe9dfc2,roughness:.6}),0,.012,0).scale.y=.8;
    G.put(body,new T.SphereGeometry(.051,20,12,0,Math.PI*1.2,0,Math.PI/2),new T.MeshStandardMaterial({color:0xb5652a,roughness:.7}),0,.012,0).scale.y=.8;
  });
  const slideSpec={type:'ownslide',capacity:150,profile:[[0,.0042],[.02,.0042],[.024,.0062]],nominalY:.006,r:.062,height:.0065,tare:5,name:'Portaobjectes',build(body){
    G.box(body,0,.0022,0,.152,.004,.052,G.mats.glass);
    const cover=G.box(body,0,.0072,0,.046,.0012,.046,G.mats.glass);cover.visible=false;
    const frost=G.box(body,-.062,.0043,0,.026,.0004,.05,new T.MeshStandardMaterial({color:0xf4f4f0,roughness:.9}));
    return {cover,frost};
  }};
  const ownSlides=[];
  for(let i=0;i<4;i++) {
    const slide=makeVessel(slideSpec,off,{id:'own-slide-'+(i+1),open:true});
    slide.gone=true;slide.body.visible=false;slide.seed=i+1;
    slide.info=()=>({parts:slide.layers.reduce((all,layer)=>{for(const [kind,volume] of Object.entries(layer.parts)) all[kind]=(all[kind]||0)+volume;return all;},{}),cover:Boolean(slide.cover),smear:Boolean(slide.smear),dried:Boolean(slide.dried),seed:slide.seed});
    ownSlides.push(slide);
  }
  // Cubetes d'espectrofotòmetre per a mostres pròpies.
  // Tubs de sang refrigerats.
  for(let i=0;i<2;i++) {const tube=makeVessel(G.bloodTube(),[5.62+i*.07,1.28,-2.6],{id:'cold-blood-'+(i+1),fill:pure('blood',4000)});tube.source='fridge';}

  const legacy=new Set(['water','blue','red','mix','tube','beaker','weigh-dish','weigh-beaker','weigh-sample','sink-glass','rod','bench-measuring-flask']);
  const isLegacy=object=>legacy.has(object.id)||object.id.startsWith('mannequin')||object.type==='bench-vessel';
  const freeObstacles=[{x:-6.36,z:-2.3,halfX:.17,halfZ:.17,free:true},{x:-6.36,z:-1.72,halfX:.17,halfZ:.17,free:true},{x:STORE.x,z:STORE.z,halfX:STORE.depth/2+.04,halfZ:STORE.width/2+.04,free:true}];
  fx.obstacles.push(...freeObstacles);

  // ——— Classes d'objecte ———
  const isOpen=o=>o?.kind==='vessel'&&!o.sealed;
  const pourable=o=>o?.kind==='vessel'&&!['washbottle','dropper','immersion-oil','solidjar'].includes(o.type);
  const receives=o=>o?.kind==='vessel'&&!['washbottle','dropper','immersion-oil','solidjar'].includes(o.type);
  const doses={
    pour:[1000,5000,10000,25000,50000,100000,250000,500000,Infinity],
    washbottle:[500,1000,5000,10000,25000,50000,100000],
    pasteur:[250,500,1000,2000,3000],
    pasteurOut:[50,250,500,1000,Infinity],
    dropper:[1,2,3,5,10,20],
    spatula:[.05,.1,.25,.5,1,2,5]
  };
  const defaults={pour:8,washbottle:3,pasteur:2,pasteurOut:0,dropper:0,spatula:3};
  function doseKey(o) {
    if(!o) return null;
    if(o.type==='washbottle') return 'washbottle';
    if(o.type==='dropper'||o.type==='immersion-oil') return 'dropper';
    if(o.type==='pasteur') return o.load?'pasteurOut':'pasteur';
    if(o.type==='spatula') return 'spatula';
    if(o.type==='serological') return 'sero';
    if(pourable(o)) return 'pour';
    return null;
  }
  function dose(o) {
    const key=doseKey(o);
    if(!key) return null;
    if(key==='sero') return o.set??(o.set=Math.min(o.spec.capacityMax,5000));
    o.doseIndex||={};
    return doses[key][o.doseIndex[key]??defaults[key]];
  }
  function doseText(o) {
    const key=doseKey(o), value=dose(o);
    if(!key) return '';
    if(key==='dropper') return value+(value===1?' gota':' gotes');
    if(key==='spatula') return num(value)+' g per cullerada';
    if(key==='pasteurOut'&&value===50) return 'gota a gota';
    if(value===Infinity) return 'tot';
    return amount(value);
  }
  function wheel(e) {
    const held=fx.state.held, key=doseKey(held);
    if(!key||act) return Boolean(key);
    const delta=e.deltaY>0?-1:1;
    if(key==='sero') {
      const step=e.shiftKey?1000:100;
      held.set=clamp(Math.round((dose(held)+delta*step)/100)*100,100,held.spec.capacityMax);
    } else {
      held.doseIndex||={};
      held.doseIndex[key]=clamp((held.doseIndex[key]??defaults[key])+delta,0,doses[key].length-1);
    }
    return true;
  }

  // ——— Motor d'accions amb durada ———
  function start(kind,duration,options={}) {act={kind,start:performance.now(),duration,moved:0,...options};api.events.push({type:kind,src:options.src?.id,dst:options.dst?.id});}
  function stepAct(now) {
    if(!act) return;
    const p=clamp((now-act.start)/act.duration,0,1);
    act.p=p;
    act.tick?.(p);
    if(p>=1) {const done=act;act=null;beam.visible=false;drop.visible=false;done.end?.();}
  }
  // Transferència progressiva de volum de src a dst entre p0 i p1.
  function flow(src,dst,volume,p,p0=.25,p1=.85) {
    const t=ease(clamp((p-p0)/(p1-p0),0,1)), target=volume*t, delta=target-act.moved;
    if(delta<=1e-9) return t;
    act.moved=target;
    for(const chunk of takeTop(src,delta)) {act.parts=chunk.parts;act.solid=chunk.solid;addChunk(dst,chunk);}
    return t;
  }

  function pour(src,dst) {
    if(src.sealed) return note('Destapa el recipient abans d’abocar (tecla C).');
    if(dst.sealed) return note('El recipient de destinació està tapat (tecla C per destapar-lo).');
    const available=total(src);
    if(!available) return note('El recipient que tens a la mà és buit.');
    const wanted=Math.min(dose(src),available);
    start('pour',clamp(650+wanted/100000*1300,650,3200),{src,dst,volume:wanted,
      tick(p){flow(src,dst,wanted,p);},
      end(){fx.log(src.name,'Aboca',amount(wanted)+' → '+dst.name+' · '+amount(total(dst))+' en total.');checkEpi(src);}});
  }
  function fillFrom(fixture,dst,shares,label) {
    if(dst.sealed) return note('Destapa el recipient abans d’omplir-lo (tecla C).');
    const key=doseKey(dst), wanted=key==='pour'&&dose(dst)!==Infinity?dose(dst):Math.max(0,dst.nominal*.9-total(dst));
    if(wanted<=0) return note('El recipient ja és ple fins a prop de la marca. Ajusta el volum amb la roda del ratolí.');
    const source={infinite:true,layers:[blend(1e6,shares)]};
    start('fill',clamp(700+wanted/100000*1200,700,3000),{src:source,dst,fixture,volume:wanted,
      tick(p){flow(source,dst,wanted,p,.15,.9);},
      end(){fx.log(label,'Omple',amount(wanted)+' → '+dst.name+' · '+amount(total(dst))+' en total.');}});
  }
  function squirt(bottle,dst) {
    if(dst.sealed) return note('Destapa el recipient (tecla C).');
    const wanted=dose(bottle);
    start('squirt',clamp(500+wanted/20000*900,500,2600),{src:bottle,dst,volume:wanted,
      tick(p){flow(bottle,dst,wanted,p,.2,.9);},
      end(){fx.log(bottle.name,'Dispensa',amount(wanted)+' → '+dst.name+' · '+amount(total(dst))+' en total.');checkEpi(bottle);}});
  }
  function drops(bottle,dst) {
    if(dst.sealed) return note('Destapa el recipient (tecla C).');
    const count=dose(bottle), volume=count*50;
    start('drops',350+count*170,{src:bottle,dst,volume,count,
      tick(p){flow(bottle,dst,volume,p,.2,.95);},
      end(){fx.log(bottle.name,'Gotes',count+(count===1?' gota':' gotes')+' ('+amount(volume)+') → '+dst.name+'.');checkEpi(bottle);}});
  }
  function pasteurUse(tool,dst) {
    if(dst.sealed) return note('Destapa el recipient (tecla C).');
    if(!tool.load) {
      const liquid=dst.layers.filter(layer=>!layer.solid).reduce((n,layer)=>n+layer.volume,0);
      if(!liquid) return note('No hi ha líquid per aspirar.');
      const wanted=Math.min(dose(tool),liquid,tool.spec.capacityMax);
      if(tool.usedFor&&tool.usedFor!==dst.id&&!warned.has('pasteur-'+tool.id)) {warned.add('pasteur-'+tool.id);note('Aquesta pipeta ja ha tocat un altre líquid: en un treball real en faries servir una de nova.');}
      start('aspirate',900,{src:dst,dst:tool,volume:wanted,
        tick(p){const t=ease(clamp((p-.3)/.45,0,1)),target=wanted*t,delta=target-act.moved;if(delta>1e-9){act.moved=target;for(const chunk of takeTop(dst,delta))loadInto(tool,chunk);}},
        end(){tool.usedFor=dst.id;fx.log(tool.name,'Aspira',amount(wanted)+' · '+dst.name+'.');checkEpi(dst);}});
      return;
    }
    const wanted=Math.min(dose(tool),tool.load.volume);
    start('dispense',wanted<=50?420:900,{src:tool,dst,volume:wanted,
      tick(p){const t=ease(clamp((p-.25)/.6,0,1)),target=wanted*t,delta=target-act.moved;if(delta>1e-9){act.moved=target;const chunk=unload(tool,delta);act.parts=chunk.parts;addChunk(dst,chunk);}},
      end(){fx.log(tool.name,'Dispensa',amount(wanted)+' → '+dst.name+' · '+amount(total(dst))+' en total.');}});
  }
  function loadInto(tool,chunk) {
    tool.load||={volume:0,parts:{}};
    tool.load.volume+=chunk.volume;
    for(const [kind,value] of Object.entries(chunk.parts)) tool.load.parts[kind]=(tool.load.parts[kind]||0)+value;
    drawLoad(tool);
  }
  function unload(tool,volume) {
    const load=tool.load, take=Math.min(volume,load.volume), parts={};
    for(const [kind,value] of Object.entries(load.parts)) {parts[kind]=value*take/load.volume;load.parts[kind]-=parts[kind];}
    load.volume-=take;
    if(load.volume<1e-6) tool.load=null;
    drawLoad(tool);
    return {volume:take,parts};
  }
  function drawLoad(tool) {
    const liquid=tool.bits.liquid;
    if(liquid) {
      liquid.visible=Boolean(tool.load);
      if(tool.load) {
        const look=chem.look(tool.load.parts);
        liquid.material.color.setRGB(look.r,look.g,look.b,T.SRGBColorSpace);
        liquid.material.transparent=true;liquid.material.opacity=Math.max(.6,look.opacity);
        if(tool.bits.span) {
          const [y0,y1]=tool.bits.span, share=tool.load.volume/tool.spec.capacityMax;
          liquid.scale.y=(y1-y0)*share;liquid.position.y=y0+(y1-y0)*share/2;
        } else liquid.scale.y=clamp(tool.load.volume/tool.spec.capacityMax,.08,1);
      }
    }
    if(tool.bits.load) {
      tool.bits.load.visible=Boolean(tool.load);
      if(tool.load) tool.bits.load.scale.set(1.15,.5,.75).multiplyScalar(clamp(.5+Math.cbrt(chem.grams('nacl',tool.load.volume))*.45,.5,1.5));
    }
    if(tool.installation?.id==='balance'||tool===balanceItem) refreshBalance();
  }
  function seroUse(tool,dst) {
    if(!tool.pump) return note('Acobla la pera de succió (pi-pump) a la pipeta abans de pipetejar.');
    if(dst.sealed) return note('Destapa el recipient (tecla C).');
    const set=dose(tool);
    if(!tool.load) {
      const liquid=dst.layers.filter(layer=>!layer.solid).reduce((n,layer)=>n+layer.volume,0);
      if(liquid<set) return note('Només hi ha '+amount(liquid)+' al recipient.');
      start('aspirate',900+set/10000*900,{src:dst,dst:tool,volume:set,
        tick(p){const t=ease(clamp((p-.25)/.55,0,1)),target=set*t,delta=target-act.moved;if(delta>1e-9){act.moved=target;for(const chunk of takeTop(dst,delta))loadInto(tool,chunk);}tool.pump.bits.wheel.rotation.z=t*6;},
        end(){fx.log(tool.name,'Aspira',amount(set)+' · '+dst.name+'.');checkEpi(dst);}});
      return;
    }
    const wanted=Math.min(set,tool.load.volume);
    start('dispense',800+wanted/10000*800,{src:tool,dst,volume:wanted,
      tick(p){const t=ease(clamp((p-.2)/.65,0,1)),target=wanted*t,delta=target-act.moved;if(delta>1e-9){act.moved=target;const chunk=unload(tool,delta);act.parts=chunk.parts;addChunk(dst,chunk);}tool.pump.bits.wheel.rotation.z=-t*6;},
      end(){fx.log(tool.name,'Dispensa',amount(wanted)+' → '+dst.name+' · '+amount(total(dst))+' en total.');}});
  }
  function attachPump(pipette,pump) {
    if(pump.spec.fits<pipette.spec.capacityMax/1000) return note('Aquesta pera és massa petita per a la pipeta: tria la del color que correspon al volum.');
    pipette.body.add(pump.body);
    pump.body.position.set(0,pipette.spec.height-.03,0);
    pump.body.rotation.set(0,0,0);
    pipette.pump=pump;pump.attachedTo=pipette;
    pipette.set=Math.min(pipette.spec.capacityMax,5000);
    note('Pera acoblada. Roda del ratolí: volum · Clic sobre un recipient: aspira o dispensa.');
    api.events.push({type:'attach',id:pipette.id});
  }
  function detachPump(pipette) {
    const pump=pipette.pump;
    if(!pump) return;
    world.attach(pump.body);
    pump.body.position.copy(pump.rest);pump.body.rotation.copy(pump.restRot);
    pump.attachedTo=null;pipette.pump=null;
  }
  function scoop(tool,jar) {
    if(jar.sealed) return note('Obre el pot (tecla C) abans d’agafar-ne producte.');
    if(tool.load) return note('L’espàtula ja porta producte. Diposita’l en un recipient.');
    const grams=dose(tool)*(.94+Math.random()*.12), volume=chem.volumeOf(jar.spec.solid,grams);
    start('scoop',700,{src:jar,dst:tool,tick(){},end(){
      tool.load={volume,parts:{[jar.spec.solid]:volume},solid:true};drawLoad(tool);
      fx.log(tool.name,'Agafa',chem.S[jar.spec.solid].name+' · una cullerada.');checkEpi(jar);
    }});
  }
  function deposit(tool,dst,part) {
    if(!tool.load) return note('L’espàtula és buida. Agafa producte del pot.');
    if(dst.sealed) return note('Destapa el recipient (tecla C).');
    const volume=tool.load.volume*(part?.12:1);
    start('deposit',part?380:650,{src:tool,dst,tick(){},end(){
      const chunk=unload(tool,volume);chunk.solid=true;
      addChunk(dst,chunk);
      const kind=Object.keys(chunk.parts)[0];
      fx.log(tool.name,'Diposita',num(chem.grams(kind,chunk.volume),3)+' g de '+chem.S[kind].name+' → '+dst.name+'.');
    }});
  }
  function seatFunnel(funnel,dst) {
    if(dst.sealed) return note('Destapa el recipient (tecla C).');
    if(dst.funnel) return note('Aquest recipient ja té un embut.');
    fx.setHeld(null);
    dst.body.add(funnel.body);
    funnel.body.position.set(0,dst.spec.height-funnel.spec.height*.42,0);
    funnel.body.rotation.set(0,0,0);
    funnel.onVessel=dst;dst.funnel=funnel;
    dst.body.getWorldPosition(funnel.rest);funnel.rest.y+=dst.spec.height;
    note('Embut col·locat. Posa-hi un filtre de paper si vols retenir el sòlid.');
    api.events.push({type:'funnel',id:dst.id});
  }
  function liftFunnel(funnel) {
    const dst=funnel.onVessel;
    if(dst) {world.attach(funnel.body);dst.funnel=null;funnel.onVessel=null;}
  }
  function emptyInto(src,where) {
    if(src.sealed) return note('Destapa el recipient abans de buidar-lo (tecla C).');
    const volume=total(src);
    if(!volume) return note('El recipient ja és buit.');
    const bio=src.layers.some(layer=>Object.keys(layer.parts).some(kind=>chem.S[kind]?.bio));
    start('empty',900,{src,sink:where,volume,tick(p){const t=ease(clamp((p-.2)/.6,0,1)),target=volume*t,delta=target-act.moved;if(delta>1e-9){act.moved=target;const chunks=takeTop(src,delta);act.parts=chunks[0]?.parts;}},
      end(){
        src.used=where!=='sink'||!sinkWater();
        fx.log(src.name,'Buida',amount(volume)+' → '+(where==='sink'?'pica':'bidó de residus líquids')+'.');
        if(bio&&where==='sink') note('Atenció: les mostres biològiques no es llencen per la pica. Fes servir el contenidor de residus.');
        else if(where==='sink'&&sinkWater()) note('Recipient buidat i esbandit sota l’aixeta.');
      }});
  }

  // ——— Física lliure: deixar anar, llançar, empènyer, bolcar, abocar a terra i trencar ———
  const GLASS={ownslide:1.5,beaker:2.6,cylinder:2.4,flask:2.6,erlenmeyer:2.6,testtube:2.0,dropper:3.2,'immersion-oil':3.2,pasteur:1.8,stirrod:2.0,funnel:2.4};
  const FLAT=new Set(['ownslide','rack','weighboat','coverslips','filterpack','lenspaper','slidebox','spatula','marker','dustpan']);
  const ROUND=new Set(['testtube','bloodtube','falcon','eppendorf']);          // fons rodó o cònic: no s'aguanten drets
  const movable=object=>Boolean(object?.freeOnly&&!object.fixed&&object.type!=='towel');
  const loose=object=>movable(object)&&!object.holder&&!object.installation&&object.slot==null&&!object.onVessel&&!object.attachedTo;
  const shardPool=[];
  function makeShards(point,o) {
    let s=shardPool.find(x=>!x.body.visible);
    if(!s) {
      s=makeFixture('shards-'+shardPool.length,'Vidres trencats','shards',[0,0,0],.12,.01,body=>{
        const n=30, position=new Float32Array(n*9);
        for(let i=0;i<n;i++) {
          const a=Math.random()*6.283, d=Math.sqrt(Math.random()), cx=Math.cos(a)*d, cz=Math.sin(a)*d, size=.1+Math.random()*.24, turn=Math.random()*6.283;
          for(let k=0;k<3;k++) {
            const t=turn+k*2.094+(Math.random()-.5)*.9, rr=size*(.5+Math.random()*.6);
            position[i*9+k*3]=cx+Math.cos(t)*rr;position[i*9+k*3+1]=.01+Math.random()*(k===0?.09:.012);position[i*9+k*3+2]=cz+Math.sin(t)*rr;
          }
        }
        const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(position,3));geometry.computeVertexNormals();
        const glass=new T.Mesh(geometry,new T.MeshPhysicalMaterial({color:0xe6f6f4,roughness:.04,transparent:true,opacity:.6,side:T.DoubleSide,clearcoat:1,envMapIntensity:2.6}));
        glass.castShadow=true;body.add(glass);body.userData.glass=glass;
        const pick=new T.Mesh(new T.CircleGeometry(1,16),new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));
        pick.rotation.x=-Math.PI/2;pick.position.y=.02;body.add(pick);
      });
      shardPool.push(s);
    }
    const spread=clamp(o.r*2.4+.04,.07,.24);
    s.body.scale.setScalar(spread);s.r=spread;
    s.body.position.set(point.x,point.y+.001,point.z);s.rest.copy(s.body.position);
    s.body.rotation.y=Math.random()*6.283;
    s.body.userData.glass.material.color.setHex(o.type==='dropper'?0x9a5a1c:0xe6f6f4);
    s.name='Vidres trencats · '+o.name;
    s.gone=false;s.body.visible=active;
    return s;
  }
  function shatter(o,point) {
    const volume=o.layers?.length?o.infinite?Math.min(o.capacity||20000,30000):total(o):0;
    if(volume>0) for(const chunk of takeTop(o,volume)) spillAt(point.x,point.y,point.z,chunk);
    if(o.funnel) {const funnel=o.funnel;liftFunnel(funnel);physics.add(funnel,{velocity:new T.Vector3(Math.random()-.5,1,Math.random()-.5),spin:4});}
    o.load=null;o.gone=true;o.broken=true;o.body.visible=false;
    makeShards(point,o);
    sound('shatter',4,point);
    note('S’ha trencat: '+o.name+'. Recull els vidres amb el recollidor i el raspall, mai amb les mans.');
    fx.log('Seguretat','Trencadissa',o.name+' trencat.'+(volume?' Vessat: '+amount(volume)+'.':''));
    api.events.push({type:'break',id:o.id});
  }
  const physics=window.labPhysics({T,room:fx.room,world,samples,hooks:{
    held:()=>fx.state.held,
    movable,
    shape(o) {const H=o.spec?.height||o.height||.05;return o.spec?.upright&&o.lying?'stick':FLAT.has(o.type)||o.spec?.long||H<o.r*1.1?'flat':'vessel';},
    stands:o=>!ROUND.has(o.type),
    material(o) {
      const breaks=GLASS[o.type];
      if(breaks) return {glass:true,breaks,bounce:.22};
      if(o.type==='spatula') return {metal:true,bounce:.3};
      if(FLAT.has(o.type)) return {bounce:.12,heavy:o.type==='rack'||o.type==='slidebox'};
      return {bounce:.38,heavy:!movable(o)};
    },
    sound,
    onBreak(o,point) {shatter(o,point);},
    onTopple(o,c,floor,axis) {
      if(o.funnel) {const funnel=o.funnel;liftFunnel(funnel);physics.add(funnel,{velocity:new T.Vector3(axis.x*.8,.3,axis.z*.8),topple:true});}
      if(o.kind!=='vessel'||o.sealed||o.infinite||!pourable(o)) return;
      const volume=total(o);
      if(!volume) return;
      const reach=o.spec.height*.5+.03;
      for(const chunk of takeTop(o,volume)) spillAt(c.x+axis.x*reach,floor,c.z+axis.z*reach,chunk);
      sound('splash',2,c);
      fx.log('Poiata','Bolcada',o.name+' bolcat: '+amount(volume)+' vessats.');
      api.events.push({type:'spill',id:o.id,volume});
    },
    onSettle(o) {
      if(o.type==='rack') for(const tube of o.slotItems) if(tube) tube.body.getWorldPosition(tube.rest);
      if(o.gauge) G.refresh(o);
      api.events.push({type:'settle',id:o.id,lying:Boolean(o.fallen),y:o.rest.y});
    },
    onScatter(rack,velocity) {
      for(const tube of [...rack.slotItems]) {
        if(!tube) continue;
        unseat(tube);
        physics.add(tube,{velocity:new T.Vector3(velocity.x*.4+(Math.random()-.5)*1.6,1.2+Math.random()*1.4,velocity.z*.4+(Math.random()-.5)*1.6),spin:4+Math.random()*6});
      }
    }
  }});
  let charge=0;
  // Deixa anar (speed = 0) o llança el que es porta a la mà.
  function letGo(speed=0) {
    const held=fx.state.held;
    if(!held) {note('No tens res a la mà.');return true;}
    if(!movable(held)) {note('Això no es pot deixar anar: torna-ho al seu lloc (Q).');return true;}
    camera.getWorldDirection(tmp);
    fx.setHeld(null);
    const velocity=new T.Vector3();
    if(speed) velocity.copy(tmp).multiplyScalar(speed).add(tmp2.set(0,.5+speed*.12,0));
    physics.add(held,{velocity,spin:speed>1.2?3+speed*1.3:0});
    api.events.push({type:speed?'throw':'drop',id:held.id,speed});
    if(speed>3&&!warned.has('throw')) {warned.add('throw');note('En un laboratori real no es llança mai el material. Aquí pots veure què passaria.');}
    return true;
  }
  function push(hit) {
    const o=hit.object;
    if(!o||!loose(o)) {note('Apunta a una peça solta per empènyer-la.');return true;}
    camera.getWorldDirection(tmp);tmp.y=0;tmp.normalize();
    physics.add(o,{velocity:new T.Vector3(tmp.x*1.5,0,tmp.z*1.5),topple:true,from:'rest'});
    api.events.push({type:'push',id:o.id});
    return true;
  }
  // Aboca la dosi sobre la superfície a què s'apunta (terra, poiata, prestatge…).
  function pourOut() {
    const held=fx.state.held;
    if(!held||!pourable(held)) {note('Agafa un recipient amb líquid per abocar-lo.');return true;}
    if(held.sealed) {note('Destapa el recipient abans d’abocar (tecla C).');return true;}
    if(!total(held)) {note('El recipient és buit.');return true;}
    const aim=fx.aimRay(), hit=physics.cast(aim.origin,aim.direction,2.6);
    if(!hit||hit.normal.y<.5) {note('Apunta a terra, a una poiata o a una altra superfície plana.');return true;}
    const at=hit.point.clone(), volume=Math.min(dose(held)===Infinity?total(held):dose(held),total(held));
    start('pourout',900,{src:held,at,volume,
      tick(p) {
        const t=ease(clamp((p-.2)/.6,0,1)), target=volume*t, delta=target-act.moved;
        if(delta<=1e-9) return;
        act.moved=target;
        for(const chunk of takeTop(held,delta)) {act.parts=chunk.parts;act.solid=chunk.solid;spillAt(at.x,at.y,at.z,chunk);}
      },
      end() {fx.log(held.name,'Aboca',amount(volume)+' sobre la superfície.');sound('splash',1.5,at);api.events.push({type:'poured-out',id:held.id,volume});}});
    return true;
  }
  // Lloc on deixar una peça fora de les poiates: qualsevol superfície plana a l'abast (terra, prestatges, damunt d'un equip…).
  const surfaceCache={time:0,ok:false,point:new T.Vector3(),object:null};
  function surface(object,aim,hit,out) {
    const now=performance.now();
    if(now-surfaceCache.time>=60||surfaceCache.object!==object) {
      surfaceCache.time=now;surfaceCache.object=object;surfaceCache.ok=false;
      const h=physics.cast(aim.origin,aim.direction,2.3);
      if(h&&h.normal.y>.75&&!(hit.distance+.035<h.distance)) {
        const p=h.point;
        const taken=samples.some(other=>other.body.visible&&other!==object&&!other.holder&&!other.attachedTo&&other.type!=='puddle'&&Math.abs(other.rest.y-p.y)<.08&&Math.hypot(other.rest.x-p.x,other.rest.z-p.z)<other.r+object.r+.012);
        if(!taken) {surfaceCache.ok=true;surfaceCache.point.copy(p);}
      }
    }
    return surfaceCache.ok?out.copy(surfaceCache.point):null;
  }
  // Un tub de fons rodó o cònic no s'aguanta dret fora de la gradeta: en deixar-lo, es tomba.
  function onPut(object) {
    if(!ROUND.has(object.type)||!loose(object)) return;
    const turn=Math.random()*6.283;
    physics.add(object,{velocity:new T.Vector3(Math.cos(turn)*.3,0,Math.sin(turn)*.3),topple:true,from:'rest'});
  }
  function keyUp(code) {
    if(code!=='KeyV'||!charge) return;
    const seconds=(performance.now()-charge)/1000;
    charge=0;
    if(fx.state.held&&!act&&!hands.busy()) letGo(1.6+6.2*clamp(seconds/.9,0,1));
  }

  // ——— Química lliure: reaccions visibles, temperatura, placa calefactora, tires de pH i preparacions ———
  const fxv=window.labFreeFx({T,world});
  const equip=window.labFreeEquip({T,fx,chem,h:{note:text=>note(text),log:(...args)=>fx.log(...args),event:e=>api.events.push(e),total:o=>total(o),topLiquid:o=>topLiquid(o),addChunk,takeTop,
    reactIn:o=>reactIn(o),redraw:o=>redraw(o),watch:{add:o=>watch.add(o)},setCap:(o,closed)=>setCap(o,closed),movable:o=>movable(o),round:o=>ROUND.has(o.type),AMBIENT:21}});
  const AMBIENT=21, watch=new Set(), chemAt=new T.Vector3();
  const watery=parts=>Object.keys(parts).every(kind=>chem.S[kind]?.aq!==false);
  const topLiquid=object=>{for(let i=(object.layers?.length||0)-1;i>=0;i--) if(!object.layers[i].solid&&watery(object.layers[i].parts)) return object.layers[i];return null;};
  function reactIn(object,now=performance.now()) {
    if(object.infinite||object.kind!=='vessel'||!object.layers?.length) return null;
    const solid=object.layers[0]?.solid?object.layers[0]:null;
    const liquids=object.layers.filter(layer=>!layer.solid&&watery(layer.parts));
    if(!liquids.length) return null;
    const all={};
    for(const layer of solid?[solid,...liquids]:liquids) for(const [kind,volume] of Object.entries(layer.parts)) all[kind]=(all[kind]||0)+volume;
    const result=chem.react(all,object.temp??AMBIENT);
    if(result.hint&&!warned.has(result.hint)) {warned.add(result.hint);note(result.hint);}
    if(!result.changed) return null;
    // La reacció barreja: el sòlid que no ha reaccionat segueix al fons i la resta forma una sola capa.
    const keep={};
    if(solid) for(const kind of Object.keys(solid.parts)) {
      const left=Math.min(solid.parts[kind],all[kind]||0);
      if(left>1e-7) {keep[kind]=left;all[kind]-=left;if(all[kind]<1e-7) delete all[kind];}
    }
    const others=object.layers.filter(layer=>layer!==solid&&!liquids.includes(layer));
    const next=[];
    if(chem.sum(keep)>1e-7) next.push({volume:chem.sum(keep),parts:keep,solid:true});
    if(chem.sum(all)>1e-7) next.push({volume:chem.sum(all),parts:all});
    object.layers=[...next,...others];
    if(result.heat) object.temp=Math.min(99,(object.temp??AMBIENT)+result.heat/(Math.max(.5,chem.mass(object.layers))*4.18));
    object.body.getWorldPosition(chemAt);
    if(result.gas>0) {
      const litres=Math.max(.001,total(object)/1e6), power=clamp(result.gas/litres*1.2,.3,2.5);
      fxv.bubbles(object,clamp(2.5+result.gas*600,2.5,10),power);
      if(result.foam) fxv.foam(object,clamp(result.gas*14,.015,.3),10);
      if(now-(object.fizzed||0)>900) {object.fizzed=now;sound('fizz',1+power,chemAt);}
    }
    if(result.fumes) fxv.fumes(object,result.fumes,8);
    if(Object.keys(all).some(kind=>chem.S[kind]?.ppt)) object.settleAt=now+7000;
    redraw(object);
    const seen=object.reacted||={}, fresh=result.tags.filter(tag=>now-(seen[tag]||0)>4000);
    for(const tag of result.tags) seen[tag]=now;
    if(fresh.length) {
      for(const text of result.notes) note(text);
      fx.log('Química','Reacció',object.name+' · '+result.notes.join(' '));
      api.events.push({type:'reaction',id:object.id,tags:result.tags});
      if(result.fumes&&result.fumes!=='steam'&&equip.inHood(object)&&!warned.has('hood-fumes')) {warned.add('hood-fumes');note('La cabina extreu els vapors: per això els productes que desprenen gasos es manipulen a dins, amb el flux en marxa.');}
    }
    watch.add(object);
    return result;
  }
  // El precipitat en suspensió acaba dipositant-se al fons.
  function settle(object) {
    delete object.settleAt;
    const moved={};
    for(const layer of object.layers) if(!layer.solid) for(const kind of Object.keys(layer.parts)) if(chem.S[kind]?.ppt) {moved[kind]=(moved[kind]||0)+layer.parts[kind];layer.volume-=layer.parts[kind];delete layer.parts[kind];}
    const volume=chem.sum(moved);
    if(volume<=1e-7) return;
    object.layers=object.layers.filter(layer=>layer.volume>1e-7);
    if(object.layers[0]?.solid) {object.layers[0].volume+=volume;for(const [kind,value] of Object.entries(moved)) object.layers[0].parts[kind]=(object.layers[0].parts[kind]||0)+value;}
    else object.layers.unshift({volume,parts:moved,solid:true});
    redraw(object);
    api.events.push({type:'sediment',id:object.id});
  }
  function cyclePlate() {
    plate.setting=PLATE[(PLATE.indexOf(plate.setting)+1)%PLATE.length];
    plate.bits.knob.rotation.y=PLATE.indexOf(plate.setting)*.9;
    plate.bits.lamp.material.emissiveIntensity=plate.setting?1.6:0;
    sound('clink',.5,plate.body.position);
    note(plate.setting?'Placa calefactora: '+plate.setting+' °C.':'Placa calefactora apagada.');
    fx.log('Placa calefactora','Ajust',plate.setting?plate.setting+' °C.':'Apagada.');
    api.events.push({type:'plate',setting:plate.setting});
  }
  let plateTick=0;
  function stepPlate(now,dt) {
    const target=plate.setting||AMBIENT;
    plate.heat+=(target-plate.heat)*(1-Math.exp(-dt/(target>plate.heat?4:25)));
    plate.bits.top.material.emissiveIntensity=clamp((plate.heat-70)/160,0,.55);
    const v=plate.load;
    if(!v) return;
    if(v.gone||fx.state.held===v||Math.hypot(v.rest.x-plate.rest.x,v.rest.z-plate.rest.z-.012)>.03||Math.abs(v.rest.y-PLATE_Y)>.03) {plate.load=null;return;}
    if(!total(v)) return;
    const liquid=topLiquid(v), temp=v.temp??AMBIENT;
    const limit=liquid&&chem.volatile(liquid.parts)>1e-6?chem.boiling(liquid.parts):250;
    if(plate.heat>temp) v.temp=Math.min(limit,temp+(plate.heat-temp)*(1-Math.exp(-dt/(3+total(v)/40000))));
    watch.add(v);
    const boiling=Boolean(liquid)&&limit<200&&v.temp>=limit-.05&&plate.heat>limit;
    if(boiling) {
      fxv.bubbles(v,.6,1.6);fxv.fumes(v,'steam',1.2);
      const rate=(260+total(v)*.012)*(1+(plate.heat-limit)/50);          // µL/s, accelerat perquè es vegi
      chem.evaporate(liquid.parts,rate*dt);liquid.volume=chem.sum(liquid.parts);
      if(chem.volatile(liquid.parts)<=1e-6) plateTick=0;
      if(now-(v.boilSound||0)>1500) {v.boilSound=now;v.body.getWorldPosition(chemAt);sound('fizz',1.2,chemAt);}
    }
    if(now-plateTick<500) {if(boiling) redraw(v);return;}
    plateTick=now;
    if(boiling) {
      v.layers=chem.stir(v.layers.filter(layer=>layer.volume>1e-7)).layers.filter(layer=>layer.volume>1e-7);     // l'ebullició remena; el que ja no hi cap cristal·litza
      const left=topLiquid(v);
      if((!left||chem.volatile(left.parts)<=1e-6)&&!v.dry) {
        v.dry=true;
        note(v.layers.some(layer=>layer.solid)?'S’ha evaporat tot el dissolvent: al fons queda el residu sòlid.':'S’ha evaporat tot el líquid: el recipient ha quedat sec.');
        fx.log('Placa calefactora','Evaporació',v.name+' · sec.');
        api.events.push({type:'dry',id:v.id});
      }
      redraw(v);
    }
    if(liquid&&(liquid.parts.ethanol||0)/Math.max(1,liquid.volume)>.2&&plate.setting>=60&&!warned.has('hot-ethanol')) {
      warned.add('hot-ethanol');note('Compte: l’etanol i els seus vapors són inflamables. S’escalfa només al bany maria, mai amb flama.');
    }
    reactIn(v,now);
  }
  function stepChem(now,dt) {
    stepPlate(now,dt);
    for(const object of watch) {
      if(object.gone) {watch.delete(object);continue;}
      let keep=false;
      if(object.settleAt) {if(now>=object.settleAt) settle(object); else keep=true;}
      const foam=fxv.find('foam',object);
      if(foam) {
        keep=true;
        if(foam.over&&!foam.spilled&&total(object)>0) {
          foam.spilled=true;
          for(const chunk of takeTop(object,total(object)*.15)) spill(object,chunk);
          note('L’escuma ha sobreeixit del recipient.');
          api.events.push({type:'overflow',id:object.id});
        }
      }
      if(object.temp!=null) {
        const around=object.place?.id==='fridge'?4:AMBIENT;                 // dins la nevera es refreda a 4 °C
        if(plate.load!==object||!plate.setting) object.temp+=(around-object.temp)*(1-Math.exp(-dt/(around<AMBIENT?18:50)));
        if(around===AMBIENT&&Math.abs(object.temp-AMBIENT)<.4&&plate.load!==object) delete object.temp; else keep=true;
        if(object.temp>68&&total(object)>0&&fx.state.held!==object) fxv.fumes(object,'steam',1.2);
      }
      // Una gota sense cobreobjectes s'asseca: el dissolvent marxa i queden els cristalls.
      if(object.type==='ownslide'&&total(object)>0&&!object.cover&&!object.dried) {
        keep=true;
        if(now-(object.wetAt||now)>25000) {
          for(const layer of object.layers) if(!layer.solid) {chem.evaporate(layer.parts,1e9);layer.volume=chem.sum(layer.parts);}
          object.layers=chem.stir(object.layers.filter(layer=>layer.volume>1e-7)).layers;
          object.dried=true;redraw(object);
          if(!warned.has('dried')) {warned.add('dried');note('La gota del portaobjectes s’ha assecat. Per observar-la en fresc, posa-hi un cobreobjectes.');}
          api.events.push({type:'slide-dry',id:object.id});
        }
      }
      if(!keep) watch.delete(object);
    }
    fxv.update(now,dt);
  }
  const PH_NAMES=[[3.5,'vermell'],[5.5,'taronja'],[6.6,'groc'],[7.6,'verd'],[9.5,'blau'],[11.5,'blau fosc'],[99,'violeta']];
  function dipStrip(tool,o) {
    if(o.sealed) return note('Destapa el recipient (tecla C).');
    const liquid=topLiquid(o);
    if(!liquid) return note('Cal un líquid aquós per mesurar-ne el pH.');
    tool.bits.strip.visible=true;tool.bits.pad.visible=true;tool.bits.pad.material.color.setHex(0xf2ead0);
    start('dip',1300,{src:tool,dst:o,tick(){},end(){
      const p=chem.pH(liquid.parts), colour=PH_NAMES.find(([limit])=>p<limit)[1];
      tool.bits.pad.material.color.setHex(chem.strip(p).hex);
      tool.reading=Math.round(p);
      note('Tira de pH: color '+colour+' → pH ≈ '+tool.reading+'.');
      fx.log('Tires de pH','Mesura',o.name+' · pH ≈ '+tool.reading+' ('+colour+').');
      api.events.push({type:'ph',id:o.id,value:p});
    }});
  }
  // ——— pH-metre de butxaca ———
  const penWater=o=>o?.type==='washbottle'&&Object.keys(o.layers.at(-1)?.parts||{}).every(k=>k==='distilled'||k==='water');
  const calibrantOf=parts=>{const all=chem.sum(parts);for(const [kind,v] of Object.entries(parts)) if(chem.S[kind]?.calibrant&&v>all*.9) return chem.S[kind].calibrant;return null;};
  const penFmt=v=>v.toFixed(2), penNum=v=>v.toFixed(2).replace('.',',');
  function penVerb(o) {
    if(penWater(o)) return 'Esbandeix l’elèctrode';
    const liquid=topLiquid(o), c=liquid&&calibrantOf(liquid.parts);
    return c!=null?'Calibra a pH '+penNum(c):'Mesura el pH';
  }
  function rinsePen(tool) {
    tool.wetWith=null;
    note('Elèctrode esbandit amb aigua destil·lada. Eixuga’l a tocs amb paper, sense fregar el bulb de vidre.');
    fx.log('pH-metre de butxaca','Esbandeix','Elèctrode net.');
    api.events.push({type:'phpen-rinse'});
  }
  function penDip(tool,o) {
    if(penWater(o)) return rinsePen(tool);
    if(o.infinite) return note('No fiquis l’elèctrode a l’ampolla de reserva: aboca’n una mica en un vas i mesura-hi.');
    if(o.sealed) return note('Destapa el recipient (tecla C).');
    const liquid=topLiquid(o);
    if(!liquid||chem.solvent(liquid.parts)<=0) return note('Cal un líquid aquós per mesurar-ne el pH.');
    if(o.type==='eppendorf'||total(o)<5000) return note('Hi ha massa poc líquid per submergir l’elèctrode (calen uns 5 mL). Per a volums petits, fes servir una tira de pH.');
    if(tool.wetWith&&tool.wetWith!==o.id&&!warned.has('pen-rinse')) {warned.add('pen-rinse');note('Esbandeix l’elèctrode amb aigua destil·lada entre mostres: si no, arrossegues restes d’una a l’altra.');}
    const calibrant=calibrantOf(liquid.parts), real=chem.pH(liquid.parts);
    const calibrated=()=>tool.cal.includes(7)&&tool.cal.length>=2;
    const shown=clamp(calibrated()?real+(Math.random()-.5)*.02:real*.955+.34+(Math.random()-.5)*.06,0,14);
    const from=tool.reading??7;
    start('probe',2600,{src:tool,dst:o,tick(p){
      if(p<.2) return;
      const k=Math.exp(-(p-.2)*6);
      penShow(penFmt(shown+(from-shown)*k),p<.85?'~':'');
    },end(){
      tool.wetWith=o.id;tool.reading=shown;
      if(calibrant!=null) {
        if(!tool.cal.length&&calibrant!==7) {penShow('Err','CAL');return note('Comença sempre pel tampó de pH 7,00 i després passa al de 4,01 o al de 10,01.');}
        if(!tool.cal.includes(calibrant)) tool.cal.push(calibrant);
        tool.reading=calibrant;
        const done=calibrated();
        penShow(penFmt(calibrant),done?'CAL ✓':'CAL 1');
        note(done?'Calibratge complet (pH '+tool.cal.map(v=>penNum(v)).join(' · ')+'). Esbandeix l’elèctrode i ja pots mesurar.'
          :'Punt de pH 7,00 desat. Esbandeix l’elèctrode i continua amb el tampó de pH 4,01 (mostres àcides) o el de 10,01 (bàsiques).');
        fx.log('pH-metre de butxaca','Calibratge','Punt de pH '+penNum(calibrant)+'.');
        api.events.push({type:'phpen-cal',value:calibrant,calibrated:done});
        return;
      }
      penShow(penFmt(shown),calibrated()?'CAL':'');
      note('pH-metre: pH '+penNum(shown)+(calibrated()?'.':' · sense calibrar, lectura orientativa. Calibra’l amb els tampons de pH 7,00 i 4,01 o 10,01.'));
      fx.log('pH-metre de butxaca','Mesura',o.name+' · pH '+penNum(shown)+(calibrated()?'':' (sense calibrar)')+'.');
      api.events.push({type:'phpen',id:o.id,value:Number(shown.toFixed(2)),real:Number(real.toFixed(2)),calibrated:calibrated()});
    }});
  }
  function clearSlide(slide) {
    slide.layers=[];slide.cover=false;slide.smear=false;slide.dried=false;slide.wetAt=0;
    slide.bits.cover.visible=false;
    redraw(slide);
  }
  function takeSlide() {
    if(fx.state.held) return note('Deixa el que tens a la mà.');
    const slide=ownSlides.find(x=>x.gone);
    if(!slide) return note('Ja tens quatre portaobjectes en ús. Llença’n algun al contenidor de punxants.');
    clearSlide(slide);
    slide.gone=false;slide.body.visible=true;
    slide.body.position.copy(camera.position);
    fx.setHeld(slide);
    api.events.push({type:'slide',id:slide.id});
  }
  function slideText(slide) {
    if(!total(slide)) return slide.name+' · net';
    const parts=slide.info().parts;
    return slide.name+' · '+(slide.dried?'residu sec de ':'gota de ')+chem.describe(parts,slide.layers.every(layer=>layer.solid))+(slide.smear?' · extensió feta':'')+(slide.cover?' · amb cobreobjectes':'');
  }

  // ——— EPI i rentat de mans ———
  function checkEpi(object) {
    const kinds=object.layers?.flatMap(layer=>Object.keys(layer.parts))||[];
    const risky=kinds.find(kind=>chem.S[kind]?.bio||chem.S[kind]?.hazard);
    if(!risky) return;
    if(!epi.gloves&&!warned.has('gloves-'+risky)) {warned.add('gloves-'+risky);note('Estàs manipulant '+chem.S[risky].name+' sense guants. Posa-te’ls (són al costat de la pica).');}
    else if(!epi.coat&&!warned.has('coat')) {warned.add('coat');note('Recorda posar-te la bata: és al penjador, al costat de la porta.');}
    else if(!epi.goggles&&chem.S[risky].hazard==='corrosive'&&!warned.has('goggles')) {warned.add('goggles');note('Amb productes corrosius calen ulleres de protecció.');}
  }
  const sinkWater=()=>Boolean(options.stationDevice('sink')?.water);
  function wetHands() {
    if(epi.gloves) return note('Treu-te els guants abans de rentar-te les mans (contenidor de residus biològics).');
    if(!sinkWater()) return note('Obre l’aixeta.');
    if(wash.soap&&wash.rubbed) {
      hands.play('rub',1500,()=>{Object.assign(wash,{soap:false,rubbed:false,wet:true,rinsed:true});hands.set({soap:false,wet:true});note('Mans esbandides. Eixuga-te-les amb paper.');});
    } else if(wash.soap) note('Frega’t les mans amb el sabó abans d’esbandir (tecla R).');
    else {wash.wet=true;hands.set({wet:true});note('Mans mullades. Posa-t’hi sabó.');}
  }
  function soapHands() {
    if(epi.gloves) return note('Treu-te els guants abans de rentar-te les mans.');
    if(!wash.wet) return note('Mulla’t primer les mans sota l’aixeta.');
    wash.soap=true;wash.rubbed=false;wash.rinsed=false;hands.set({soap:true});
    note('Sabó a les mans. Frega palmells, dors, entre els dits i canells (tecla R).');
  }
  function rubHands() {
    if(!wash.soap) return false;
    hands.play('rub',4200,()=>{wash.rubbed=true;note('Fregat complet (40 segons virtuals). Esbandeix sota l’aixeta.');});
    return true;
  }
  function takePaper() {
    if(fx.state.held) return note('Deixa el que tens a la mà.');
    sheet.gone=false;sheet.body.visible=true;sheet.dirty=false;
    sheet.body.position.copy(camera.position);
    fx.setHeld(sheet);
    if(wash.wet) {
      const complete=wash.rinsed;
      Object.assign(wash,{wet:false,rinsed:false,clean:complete});hands.set({wet:false});sheet.dirty=true;
      if(complete) {fx.log('Pica','Rentat de mans','Rentat de mans complet: mullar, sabó, fregar, esbandir i eixugar.');api.events.push({type:'handwash'});}
      else note('Mans eixutes. Llença el paper a la paperera.');
    } else note('Paper a la mà: eixuga un vessament o llença’l a la paperera.');
  }
  function discard(object,binType) {
    const where={'bin-paper':'paperera','bin-bio':'contenidor de residus biològics','bin-sharps':'contenidor de punxants'}[binType];
    const liquid=object.kind==='vessel'&&total(object)>0;
    const bio=liquid&&object.layers.some(layer=>Object.keys(layer.parts).some(kind=>chem.S[kind]?.bio));
    const disposable=['towel','pasteur','eppendorf','falcon','bloodtube','testtube','weighboat'].includes(object.type);
    if(!disposable) return note('Aquest material és reutilitzable: renta’l a la pica i torna’l al seu lloc.');
    if(binType==='bin-paper'&&(bio||object.type==='bloodtube')) return note('Això és residu biològic: va al contenidor groc.');
    if(binType==='bin-sharps'&&object.type!=='pasteur') return note('Aquest contenidor és per a material punxant o tallant.');
    fx.setHeld(null);
    object.gone=true;object.body.visible=false;
    fx.log('Residus','Llença',object.name+' → '+where+'.');
    api.events.push({type:'discard',id:object.id,bin:binType});
  }
  function toggleGloves(fixture) {
    if(fx.state.held) return note('Deixa el que tens a la mà.');
    if(epi.gloves) return note('Ja portes guants. Per treure-te’ls, llença’ls al contenidor de residus biològics.');
    if(wash.wet) return note('Eixuga’t les mans abans de posar-te els guants.');
    hands.play('don',1100,()=>{epi.gloves=true;hands.set({gloves:true});tintGrips();fx.log('EPI','Guants','Guants de nitril posats.');api.events.push({type:'gloves',on:true});});
  }
  function removeGloves() {
    hands.play('don',900,()=>{epi.gloves=false;wash.clean=false;hands.set({gloves:false});tintGrips();fx.log('EPI','Guants','Guants retirats i llençats. Renta’t les mans.');api.events.push({type:'gloves',on:false});});
  }
  // La mà integrada de les micropipetes segueix l'estat dels guants.
  const gripMaterials=new Set();
  function tintGrips() {
    if(!gripMaterials.size) for(const object of samples) if(object.kind==='pipette') object.body.traverse(o=>{if(o.material?.color?.getHex()===0x507dab)gripMaterials.add(o.material);});
    for(const material of gripMaterials) material.color.setHex(epi.gloves?0x3f74c4:0xd9a184);
  }

  // ——— Ús: què passa en clicar ———
  function onBalance() {return samples.find(o=>o.installation?.id==='balance'&&o.freeOnly);}
  function resolveTarget(hit,held) {
    let o=hit.object;
    if(o?.type==='funnel'&&o.onVessel&&held&&held.type!=='filterpack') o=o.onVessel;
    if(!o&&hit.tool==='balance'&&held) o=onBalance();
    // Amb un tub tapat (o buit) a la mà, apuntar a un tub de la gradeta vol dir «deixa'l a la gradeta».
    if(o?.holder?.type==='rack'&&held?.spec?.rackable===o.holder.spec.holds&&(held.sealed||!total(held))&&o.holder.slotItems.includes(null)) o=o.holder;
    return o;
  }
  function verb(held,o,hit) {
    if(!held||!o||o===held) return null;
    const t=held.type;
    if(o.type==='puddle') return t==='towel'?{text:'Eixuga el vessament',run(){o.body.visible=false;o.gone=true;o.volume=0;o.parts={};held.dirty=true;fx.log('Poiata','Eixuga','Vessament recollit amb paper.');}}:{text:'Agafa paper de mans per eixugar-ho',run(){note('Agafa paper del dispensador per eixugar el vessament.');}};
    if(t==='spatula'&&held.load&&(o.type==='bin-paper'||o.type==='bin-bio')) return {text:'Llença el sòlid que sobra',run(){held.load=null;drawLoad(held);note('Sòlid sobrant llençat. No es torna mai al pot original.');api.events.push({type:'discard',id:'spatula-load'});}};
    if(t==='phstrips'&&o.kind==='vessel'&&!o.infinite&&o.type!=='ownslide') return {text:'Mulla una tira de pH',run(){dipStrip(held,o);}};
    if(t==='phpen'&&o.kind==='vessel'&&o.type!=='ownslide') return {text:penVerb(o),run(){penDip(held,o);}};
    if(penWater(held)&&o.type==='phpen') return {text:'Esbandeix l’elèctrode',run(){rinsePen(o);}};
    if(o.type==='hotplate'&&held.kind==='vessel') {
      if(!['beaker','erlenmeyer','flask'].includes(held.type)) return {text:'A la placa, només vidre resistent',run(){note('A la placa calefactora només s’hi posa vidre resistent a la calor: un vas de precipitats o un matràs.');}};
      return {text:plate.load?'La placa ja està ocupada':'Posa’l sobre la placa',run(){
        if(plate.load) return note('Retira primer el recipient que hi ha a la placa.');
        const vessel=held;
        vessel.rest.set(plate.rest.x,PLATE_Y,plate.rest.z+.012);
        fx.release();
        plate.load=vessel;watch.add(vessel);
        api.events.push({type:'on-plate',id:vessel.id});
      }};
    }
    if(t==='ownslide') {
      if(o.type==='onion') return {text:'Posa-hi un tros d’epidermis de ceba',run(){addChunk(held,{volume:20,parts:{onion:20}});fx.log('Microscòpia','Mostra','Epidermis de ceba sobre el portaobjectes.');api.events.push({type:'onion',id:held.id});}};
      if(o.type==='bin-sharps') return {text:'Llença el portaobjectes',run(){const slide=held;fx.setHeld(null);clearSlide(slide);slide.gone=true;slide.body.visible=false;fx.log('Residus','Llença','Portaobjectes → contenidor de punxants.');api.events.push({type:'discard',id:slide.id,bin:'bin-sharps'});}};
      if(o.type?.startsWith('bin-')) return {text:'El vidre va al contenidor de punxants',run(){note('Els portaobjectes són vidre: van al contenidor de punxants.');}};
      if(o.type==='ownslide'&&total(o)>0) return {text:'Fes l’extensió amb aquest portaobjectes',run(){o.smear=true;fx.log('Microscòpia','Extensió','Gota estesa en capa fina (frotis).');note('Extensió feta: la gota queda en capa fina.');api.events.push({type:'smear',id:o.id});}};
    }
    if(o.type==='ownslide') {
      if(t==='coverslips') return {text:o.cover?'Ja té cobreobjectes':'Posa-hi un cobreobjectes',run(){if(!total(o)) return note('Posa primer una gota de mostra al portaobjectes.');o.cover=true;o.bits.cover.visible=true;fx.log('Microscòpia','Cobreobjectes','Preparació coberta.');api.events.push({type:'cover',id:o.id});}};
      if(t==='lenspaper'||t==='towel') return {text:'Neteja el portaobjectes',run(){clearSlide(o);note('Portaobjectes net.');}};
    }
    if(t==='dustpan') {
      if(o.type==='shards') return {text:'Recull els vidres amb el raspall',run(){start('sweep',1000,{src:held,dst:o,tick(){},end(){o.gone=true;o.body.visible=false;held.debris=(held.debris||0)+1;held.bits.debris.visible=true;sound('clink',1.5,o.body.position);fx.log('Seguretat','Recull','Vidres recollits amb el recollidor i el raspall.');api.events.push({type:'sweep',id:o.id});}});}};
      if(o.type==='bin-sharps'&&held.debris) return {text:'Aboca els vidres al contenidor',run(){held.debris=0;held.bits.debris.visible=false;sound('clink',2.2,o.body.position);fx.log('Residus','Llença','Vidre trencat → contenidor de punxants.');api.events.push({type:'discard',id:'glass',bin:'bin-sharps'});}};
      if(o.type?.startsWith('bin-')&&held.debris) return {text:'El vidre va al contenidor de punxants',run(){note('El vidre trencat va al contenidor de punxants, mai a la paperera.');}};
    }
    if(o.type==='shards') return {text:'Cal el recollidor i el raspall',run(){note('Per recollir vidre trencat cal el recollidor i el raspall (al costat de les papereres).');}};
    if(o.type?.startsWith('bin-')&&o.type!=='bin-liquid') return {text:'Llença-ho aquí',run(){discard(held,o.type);}};
    if(o.type==='bin-liquid'&&pourable(held)) return {text:'Buida al bidó de residus',run(){emptyInto(held,'waste');}};
    if(o.type==='carboy'&&receives(held)) return {text:'Omple amb aigua destil·lada ('+(dose(held)===Infinity?'fins a prop de la marca':amount(dose(held)))+')',run(){fillFrom(o,held,o.source,o.name);}};
    if(t==='spatula') {
      if(o.type==='solidjar') return {text:held.load?'L’espàtula ja porta producte':'Agafa '+doseText(held),run(){scoop(held,o);}};
      if(receives(o)) return {text:held.load?'Diposita el sòlid (Maj + clic: només una mica)':'Espàtula buida',run(e){deposit(held,o,e?.shiftKey||fx.state.shift);}};
    }
    if(t==='pasteur'&&receives(o)) return {text:held.load?'Dispensa '+doseText(held)+' ('+amount(held.load.volume)+' a la pipeta)':'Aspira '+doseText(held),run(){pasteurUse(held,o);}};
    if(t==='serological') {
      if(o.type==='pump') return {text:'Acobla la pera de succió',run(){attachPump(held,o);}};
      if(receives(o)) return {text:!held.pump?'Cal la pera de succió':held.load?'Dispensa '+amount(Math.min(dose(held),held.load.volume)):'Aspira '+amount(dose(held)),run(){seroUse(held,o);}};
    }
    if(t==='pump'&&o.type==='serological') return {text:'Acobla la pera a aquesta pipeta',run(){const pump=held;fx.setHeld(null);fx.setHeld(o);attachPump(o,pump);}};
    if((t==='dropper'||t==='immersion-oil')&&receives(o)) return {text:'Afegeix '+doseText(held),run(){drops(held,o);}};
    if(t==='washbottle'&&receives(o)) return {text:'Afegeix '+doseText(held),run(){squirt(held,o);}};
    if((t==='stirrod'||held.id==='rod')&&o.kind==='vessel') return {text:'Remena amb la vareta',run(){if(o.sealed)return note('Destapa el recipient (tecla C).');start('stir',900,{src:held,dst:o,tick(){},end(){stir(o,'Remenes amb la vareta');}});}};
    if(t==='funnel'&&receives(o)) return {text:'Col·loca l’embut',run(){seatFunnel(held,o);}};
    if(t==='filterpack'&&(o.type==='funnel'||o.funnel)) return {text:'Posa un filtre de paper a l’embut',run(){const funnel=o.type==='funnel'?o:o.funnel;funnel.filter=true;funnel.bits.paper.visible=true;note('Filtre de paper col·locat.');api.events.push({type:'filter'});}};
    if(t==='marker'&&o.kind==='vessel') return {text:'Retola el recipient',run(){options.onFreeAsk?.('Text de l’etiqueta',text=>{if(!text)return;o.tag=text.slice(0,14);fx.putLabel(o,o.tag);o.name=o.spec.name+' «'+o.tag+'»';});}};
    if(o.type==='rack'&&held.spec?.rackable===o.spec.holds) return {text:'Posa el tub a la gradeta',run(){const index=o.slotItems.indexOf(null);if(index<0)return note('La gradeta és plena.');const tube=held;fx.setHeld(null);seat(tube,o,index);api.events.push({type:'rack',id:tube.id});}};
    if(pourable(held)&&receives(o)) return {text:held.sealed?'Destapa el recipient (C)':!total(held)?'El recipient és buit':'Aboca '+(dose(held)===Infinity?'tot':amount(dose(held)))+' aquí',run(){pour(held,o);}};
    return null;
  }
  function use(hit,event) {
    if(act||hands.busy()) return true;
    const held=fx.state.held;
    if(equip.fridge(hit)) return true;
    // Pica.
    if(hit.tool==='sink') {
      const key=hit.station?.key;
      if(key==='tap') return false;
      if(key==='soap') {soapHands();return true;}
      if(key==='dry') {note('Agafa paper del dispensador de la paret per eixugar-te.');return true;}
      if(held&&pourable(held)) {
        if(sinkWater()&&!total(held)&&!held.sealed) {fillFrom({name:'Aixeta'},held,{tap:1},'Aixeta');return true;}
        if(sinkWater()&&!held.sealed&&dose(held)!==Infinity) {fillFrom({name:'Aixeta'},held,{tap:1},'Aixeta');return true;}
        emptyInto(held,'sink');return true;
      }
      if(!held&&(key==='rinse'||!key||key==='rinse-area')) {wetHands();return true;}
      return !held;
    }
    // Microscopi: oli i paper de lents.
    if(hit.tool==='microscope'&&held?.type==='immersion-oil') {fx.invokeStation('microscope',{key:'oil'});return true;}
    if(hit.tool==='microscope'&&held?.type==='lenspaper') {fx.invokeStation('microscope',{key:'wipe'});return true;}
    if(hit.tool==='microscope'&&held?.type==='ownslide') {fx.invokeStation('microscope',{key:'stage'});return true;}
    const o=resolveTarget(hit,held);
    if(o?.fixed&&!held) {
      if(o.type==='gloves') toggleGloves(o);
      else if(o.type==='bin-bio'&&epi.gloves) removeGloves();
      else if(o.type==='paper') takePaper();
      else if(o.type==='soap') soapHands();
      else if(o.type==='coat') {epi.coat=!epi.coat;o.bits.garment.visible=!epi.coat;hands.set({coat:epi.coat});fx.log('EPI','Bata',epi.coat?'Bata posada i cordada.':'Bata penjada.');api.events.push({type:'coat',on:epi.coat});}
      else if(o.type==='goggles') {epi.goggles=!epi.goggles;o.bits.pair.visible=!epi.goggles;options.onFreeGoggles?.(epi.goggles);fx.log('EPI','Ulleres',epi.goggles?'Ulleres de protecció posades.':'Ulleres penjades.');api.events.push({type:'goggles',on:epi.goggles});}
      else if(o.type==='carboy') note('Agafa un recipient i clica la garrafa per omplir-lo.');
      else if(o.type==='puddle') note('Agafa paper del dispensador per eixugar el vessament.');
      else if(o.type==='shards') note('Vidre trencat: no el toquis amb les mans. Fes servir el recollidor i el raspall (al costat de les papereres).');
      else if(o.type==='hotplate') cyclePlate();
      else if(o.type==='slides-new') takeSlide();
      else if(o.type==='onion') note('Agafa un portaobjectes net i clica la ceba per posar-hi un tros d’epidermis.');
      else note(o.name+'.');
      return true;
    }
    if(!held) {
      if(!o||o.kind==='pipette'||!o.freeOnly) return false;
      if(o.type==='funnel'&&o.onVessel) liftFunnel(o);
      if(o.holder) unseat(o);
      if(o.attachedTo) {const pipette=o.attachedTo;detachPump(pipette);}
      fx.setHeld(o);
      checkEpi(o);
      return true;
    }
    const action=verb(held,o,hit);
    if(action) {action.run(event);return true;}
    if(o?.fixed) {note('No pots fer servir això amb '+held.name.toLowerCase()+'.');return true;}
    return false;
  }
  function instructions(hit) {
    if(hands.busy()) return 'Un moment…';
    const held=fx.state.held;
    if(hit.tool==='sink') {
      const key=hit.station?.key;
      if(key==='tap') return null;
      if(key==='soap') return 'Clic · Posa’t sabó';
      if(held&&pourable(held)) return sinkWater()&&!held.sealed&&(!total(held)||dose(held)!==Infinity)?'Clic · Omple amb aigua de l’aixeta':'Clic · Buida el recipient a la pica';
      if(!held) return sinkWater()?'Clic · Posa les mans sota l’aigua':'Obre l’aixeta per rentar-te les mans';
    }
    if(hit.tool==='microscope'&&held?.type==='immersion-oil') return 'Clic · Posa una gota d’oli sobre la preparació';
    if(hit.tool==='microscope'&&held?.type==='lenspaper') return 'Clic · Neteja l’objectiu i la preparació';
    if(hit.tool==='microscope'&&held?.type==='ownslide') return 'Clic · Posa la preparació a la platina';
    const o=resolveTarget(hit,held);
    if(o?.fixed&&!held) return {gloves:epi.gloves?'Ja portes guants':'Clic · Posa’t uns guants',paper:'Clic · Agafa un paper',soap:'Clic · Posa’t sabó',coat:epi.coat?'Clic · Penja la bata':'Clic · Posa’t la bata',
      goggles:epi.goggles?'Clic · Penja les ulleres':'Clic · Posa’t les ulleres','bin-bio':epi.gloves?'Clic · Treu-te els guants i llença’ls':'Residus biològics',carboy:'Agafa un recipient per omplir-lo',shards:'Vidre trencat · cal el recollidor i el raspall',hotplate:'Clic · Canvia la temperatura ('+(plate.setting?plate.setting+' °C':'apagada')+')','slides-new':'Clic · Agafa un portaobjectes net',onion:'Ceba · cal un portaobjectes net'}[o.type]||o.name;
    if(!held) {
      if(o?.freeOnly&&o.kind!=='pipette') return 'Clic · Agafa'+(o.capped?' · C · '+(o.sealed?'Destapa':'Tapa'):'');
      return null;
    }
    const action=verb(held,o,hit);
    if(action) return 'Clic · '+action.text;
    return null;
  }

  // ——— Tecles ———
  function key(code,event) {
    if(act||hands.busy()) return true;
    const held=fx.state.held;
    if(code==='KeyC') {
      const hit=fx.target();
      const o=held?.capped?held:hit.object?.capped?hit.object:null;
      if(!o) {note('Apunta a un recipient amb tap o tapa.');return true;}
      setCap(o,!o.sealed);
      note(o.name+' · '+(o.sealed?'tapat':'destapat')+'.');
      api.events.push({type:'cap',id:o.id,sealed:o.sealed});
      return true;
    }
    if(code==='KeyR') {
      if(!held&&rubHands()) return true;
      if(held?.kind==='vessel'&&held.freeOnly&&pourable(held)) {
        if(!total(held)) {note('El recipient és buit.');return true;}
        start('swirl',850,{src:held,tick(){},end(){stir(held,held.sealed?'Inverteixes i agites el recipient tapat':'Agites amb moviment circular');}});
        return true;
      }
      return Boolean(held?.freeOnly);
    }
    if(code==='KeyG') return letGo(0);
    if(code==='KeyV') {
      if(!held) return push(fx.target());
      if(event?.type==='keydown') {charge=performance.now();return true;}
      return letGo(4.2);
    }
    if(code==='KeyZ') return pourOut();
    if(code==='KeyF'&&held?.type==='serological'&&held.pump) {
      if(held.load) {note('Buida la pipeta abans de treure la pera.');return true;}
      detachPump(held);note('Pera de succió retirada.');return true;
    }
    return false;
  }

  // ——— Postura de l'objecte a la mà ———
  const right=new T.Vector3(), forward=new T.Vector3(), mouth=new T.Vector3(), tipFrom=new T.Vector3();
  function pose(now,hit) {
    const held=fx.state.held;
    if(!held?.freeOnly||!held.spec) return false;
    const yaw=fx.state.yaw;
    right.set(Math.cos(yaw),0,-Math.sin(yaw));
    forward.set(-Math.sin(yaw),0,-Math.cos(yaw));
    const body=held.body, a=act&&(act.src===held||act.dst===held)?act:null;
    const p=a?.p??0, inOut=a?Math.min(1,p/.22,(1-p)/.14):0;
    const other=a?(a.src===held?a.dst:a.src):null;
    if(a&&a.kind==='pour') {
      const dst=a.dst, H=held.spec.height;
      const emptying=1-total(held)/Math.max(1,held.capacity);
      const tilt=inOut*(1.0+.85*emptying);
      dst.body.getWorldPosition(mouth);mouth.y+=dst.spec.height+.035+(dst.funnel?dst.funnel.spec.height*.5:0);
      tmp.copy(mouth).addScaledVector(right,H*Math.sin(tilt)+held.r*.5*Math.cos(tilt)).addScaledVector(up,-H*Math.cos(tilt)+.02+.06*(1-inOut));
      body.position.lerp(tmp,.3);
      body.rotation.set(0,yaw,tilt);
      if(p>.25&&p<.86&&a.parts) {
        tmp2.copy(mouth);tmp2.y-=dst.spec.height+.035-(dst.surfaceY||.01);
        tipFrom.copy(mouth).addScaledVector(right,held.r*.25);
        showBeam(tipFrom,tmp2,clamp(.0025+a.volume/4e7,.0025,.008)*(a.solid?1.6:1),a.parts,a.solid);
        const t=performance.now();
        if(!a.solid&&t-(a.splashAt||0)>170) {a.splashAt=t;fxv.splash(tmp2.x,tmp2.y,tmp2.z,chem.look(a.parts),.3);}
      } else beam.visible=false;
      return true;
    }
    if(a&&(a.kind==='fill')) {
      const f=a.fixture;
      if(f.body) {f.body.getWorldPosition(mouth).add(tmp.copy(f.spout).applyEuler(f.body.rotation));}
      else {fx.tools.sink.getWorldPosition(mouth);mouth.y+=.36;mouth.z+=.01;}
      tmp.copy(mouth);tmp.y-=held.spec.height+.03+.05*(1-inOut);
      body.position.lerp(tmp,.3);body.rotation.set(0,yaw,0);
      if(p>.15&&p<.9) {tmp2.copy(tmp);tmp2.y+=held.surfaceY||.01;showBeam(mouth,tmp2,.004,a.src.layers[0].parts);} else beam.visible=false;
      return true;
    }
    if(a&&a.kind==='empty') {
      fx.tools.sink.getWorldPosition(mouth);
      if(a.sink!=='sink') {const binLiquid=mine.find(o=>o.type==='bin-liquid');binLiquid.body.getWorldPosition(mouth);mouth.y+=.2;} else mouth.y+=.2;
      const H=held.spec.height, tilt=inOut*2.2;
      tmp.copy(mouth).addScaledVector(right,H*Math.sin(tilt)).addScaledVector(up,-H*Math.cos(tilt)+.12);
      body.position.lerp(tmp,.3);body.rotation.set(0,yaw,tilt);
      if(p>.2&&p<.8&&a.parts) {tmp2.copy(mouth);tmp2.y-=.12;tipFrom.copy(mouth);tipFrom.y+=.12;showBeam(tipFrom,tmp2,.006,a.parts);} else beam.visible=false;
      return true;
    }
    if(a&&a.kind==='pourout') {
      const H=held.spec.height, tilt=inOut*1.9;
      mouth.copy(a.at);mouth.y+=.24;
      tmp.copy(mouth).addScaledVector(right,H*Math.sin(tilt)).addScaledVector(up,-H*Math.cos(tilt)+.1);
      body.position.lerp(tmp,.3);body.rotation.set(0,yaw,tilt);
      if(p>.2&&p<.8&&a.parts) {tipFrom.copy(mouth);tipFrom.y+=.08;showBeam(tipFrom,a.at,.006,a.parts,a.solid);} else beam.visible=false;
      return true;
    }
    if(a&&a.kind==='probe'&&other?.body) {
      other.body.getWorldPosition(mouth);mouth.y+=(other.surfaceY||.02)-.035+.16*(1-inOut);
      body.position.lerp(mouth,.35);body.rotation.set(0,yaw,0);
      return true;
    }
    if(a&&a.kind==='dip'&&other?.body) {
      other.body.getWorldPosition(mouth);mouth.y+=(other.surfaceY||.02)-.1+.14*(1-inOut);
      body.position.lerp(mouth,.35);body.rotation.set(0,yaw,0);
      return true;
    }
    if(a&&a.kind==='sweep'&&other?.body) {
      other.body.getWorldPosition(mouth);mouth.x+=Math.sin(now*.016)*.05;mouth.y+=.03;
      body.position.lerp(mouth,.35);body.rotation.set(0,yaw,0);
      return true;
    }
    if(a&&a.kind==='squirt') {
      const dst=a.dst;
      dst.body.getWorldPosition(mouth);mouth.y+=dst.spec.height+.02+(dst.funnel?dst.funnel.spec.height*.5:0);
      const nozzle=held.bits.nozzle;
      tmp.copy(mouth).addScaledVector(right,.16).addScaledVector(up,-held.spec.height*.72);
      body.position.lerp(tmp,.3);body.rotation.set(0,yaw+Math.PI*.75,0);
      if(p>.2&&p<.9) {tipFrom.copy(nozzle).applyEuler(body.rotation).add(body.position);tmp2.copy(mouth);tmp2.y-=dst.spec.height+.02-(dst.surfaceY||.01);showBeam(tipFrom,tmp2,.0022,a.src.layers.at(-1).parts);} else beam.visible=false;
      return true;
    }
    if(a&&(a.kind==='drops')) {
      const dst=a.dst;
      dst.body.getWorldPosition(mouth);mouth.y+=dst.spec.height+.05+(dst.funnel?dst.funnel.spec.height*.5:0);
      tmp.copy(mouth).addScaledVector(up,held.spec.height*.92);
      body.position.lerp(tmp,.3);body.rotation.set(0,yaw,Math.PI);
      const cycle=(p*a.count)%1;
      drop.visible=p>.2&&p<.95;
      if(drop.visible) {const look=chem.look(held.layers[0].parts);beamMaterial.color.setRGB(look.r,look.g,look.b,T.SRGBColorSpace);beamMaterial.opacity=.9;drop.position.copy(mouth);drop.position.y-=cycle*cycle*(dst.spec.height+.05-(dst.surfaceY||.01));}
      return true;
    }
    if(a&&(a.kind==='aspirate'||a.kind==='dispense')&&other?.body) {
      const vessel=other, tool=held;
      vessel.body.getWorldPosition(mouth);
      const surface=(vessel.surfaceY||.012), top=vessel.spec.height+(vessel.funnel?vessel.funnel.spec.height*.5:0);
      const depth=a.kind==='aspirate'?Math.max(.008,surface-.02):Math.min(top+.02,Math.max(surface+.03,top-.04));
      tmp.copy(mouth);tmp.y+=top+.05+(depth-top-.05)*inOut;
      body.position.lerp(tmp,.35);body.rotation.set(0,yaw,0);
      if(tool.bits.bulb) tool.bits.bulb.scale.x=tool.bits.bulb.scale.z=1-.35*Math.sin(Math.PI*clamp((p-.1)/.6,0,1));
      return true;
    }
    if(a&&(a.kind==='scoop'||a.kind==='deposit')&&other?.body) {
      other.body.getWorldPosition(mouth);
      const top=other.spec.height;
      mouth.y+=a.kind==='scoop'?top+.05-.07*inOut:top+.05;
      tmp.copy(mouth).addScaledVector(forward,-.118);
      body.position.lerp(tmp,.35);
      body.rotation.set(a.kind==='deposit'?inOut*1.7:0,yaw+Math.PI/2,a.kind==='scoop'?-.35*inOut:0,'YXZ');
      return true;
    }
    if(a&&a.kind==='stir'&&other?.body) {
      other.body.getWorldPosition(mouth);
      mouth.y+=.02;mouth.x+=Math.cos(now*.02)*other.r*.4;mouth.z+=Math.sin(now*.02)*other.r*.4;
      body.position.lerp(mouth,.4);body.rotation.set(0,yaw,.12);
      return true;
    }
    beam.visible=false;drop.visible=false;
    // Repòs a la mà: davant i a la dreta de la vista.
    camera.getWorldDirection(tmp);
    const reach=held.spec.long||held.lying?.6:.66, down=held.spec.height>.35?.52:held.lying||held.spec.long?.3:.4;
    const wind=charge?clamp((performance.now()-charge)/900,0,1):0;                 // en carregar el llançament, el braç va enrere
    tmp2.copy(camera.position).addScaledVector(tmp,reach-.3*wind).addScaledVector(right,.24+.08*wind);tmp2.y-=down-.16*wind;
    // Sobre un recipient vàlid, l'eina s'hi acosta per mostrar on actuarà.
    const o=resolveTarget(hit,held);
    if(o&&o!==held&&!act&&o.body&&!o.fixed&&o.body.getWorldPosition(mouth).distanceTo(camera.position)<1.3&&verb(held,o,hit)) {
      const top=(o.spec?.height||o.height)+(o.funnel?o.funnel.spec.height*.5:0);
      if(held.type==='spatula') tmp2.copy(mouth).addScaledVector(forward,-.118).setY(mouth.y+top+.07);
      else if(held.lying||held.type==='dropper'||held.type==='immersion-oil') tmp2.copy(mouth).setY(mouth.y+top+.07+(held.type==='dropper'||held.type==='immersion-oil'?held.spec.height:0));
      else if(held.type==='washbottle') tmp2.copy(mouth).addScaledVector(right,.17).setY(mouth.y+top-held.spec.height*.7);
      else if(pourable(held)) tmp2.copy(mouth).addScaledVector(right,held.r+o.r+.05).setY(mouth.y+Math.max(.03,top-held.spec.height*.55));
    }
    body.position.lerp(tmp2,.4);
    if(held.type==='spatula'||held.type==='marker') body.rotation.set(0,yaw+Math.PI/2,0);
    else if(held.type==='dropper'||held.type==='immersion-oil') body.rotation.set(0,yaw,o&&o!==held&&receives(o)?Math.PI:-.1);
    else if(a?.kind==='swirl') {body.rotation.set(Math.sin(now*.03)*.16,yaw,held.sealed?Math.sin(now*.012)*2.6:Math.cos(now*.03)*.16);}
    else body.rotation.set(0,yaw+(held.type==='washbottle'?Math.PI*.75:0),held.lying?0:-.08);
    return true;
  }

  // ——— Cicle per fotograma ———
  const grip={position:new T.Vector3(),quaternion:new T.Quaternion(),radius:.03,gripY:0,style:'grip'};
  const lean=new T.Vector3(), leanTo=new T.Vector3(), REACH=.95;
  // ——— Superfície del líquid: horitzontal quan el recipient s'inclina i onatge quan es mou ———
  const waves=new Set(), waveQ=new T.Quaternion(), waveUp=new T.Vector3(), wavePos=new T.Vector3(), waveVel=new T.Vector3(), waveAcc=new T.Vector3();
  function stepWaves(dt) {
    const held=fx.state.held;
    if(held?.liq&&held.gauge) waves.add(held);
    for(const b of physics.bodies) if(b.object?.liq&&b.object.gauge) waves.add(b.object);
    const step=clamp(dt,.001,.05);
    for(const o of waves) {
      if(o.gone||!o.body.visible) {waves.delete(o);continue;}
      const w=o.wave||(o.wave={x:0,z:0,vx:0,vz:0,last:new T.Vector3(),velocity:new T.Vector3(),on:false,quiet:0});
      o.body.getWorldPosition(wavePos);o.body.getWorldQuaternion(waveQ);
      if(!w.on) {w.last.copy(wavePos);w.velocity.set(0,0,0);w.on=true;w.quiet=0;}
      waveVel.copy(wavePos).sub(w.last).multiplyScalar(1/step);
      waveAcc.copy(waveVel).sub(w.velocity).multiplyScalar(1/step);
      w.velocity.lerp(waveVel,.5);w.last.copy(wavePos);
      if(waveAcc.lengthSq()>64) waveAcc.setLength(8);
      waveQ.invert();
      waveAcc.applyQuaternion(waveQ);                       // acceleració vista des del recipient
      waveUp.set(0,1,0).applyQuaternion(waveQ);             // «amunt» del món vist des del recipient
      const uy=Math.max(.3,waveUp.y), baseX=clamp(-waveUp.x/uy,-1.6,1.6), baseZ=clamp(-waveUp.z/uy,-1.6,1.6);
      w.vx+=((-waveAcc.x*.06-w.x)*190-w.vx*5.2)*step;w.vz+=((-waveAcc.z*.06-w.z)*190-w.vz*5.2)*step;
      w.x=clamp(w.x+w.vx*step,-.45,.45);w.z=clamp(w.z+w.vz*step,-.45,.45);
      const tilt=o.tilt||(o.tilt={x:0,z:0});
      tilt.x=baseX+w.x;tilt.z=baseZ+w.z;
      G.level(o,tilt.x,tilt.z);
      const calm=Math.abs(w.x)+Math.abs(w.z)<.004&&Math.abs(w.vx)+Math.abs(w.vz)<.04;
      w.quiet=calm&&o!==held?w.quiet+dt:0;
      if(w.quiet>1) {w.on=false;w.x=w.z=w.vx=w.vz=0;tilt.x=baseX;tilt.z=baseZ;G.level(o,baseX,baseZ);waves.delete(o);}
    }
  }
  function update(now,dt,hit) {
    if(!active) {lean.set(0,0,0);return;}
    stepAct(now);
    physics.step(dt);
    stepWaves(dt);
    equip.update(now);
    stepChem(now,dt);
    if(charge&&(!fx.state.held||performance.now()-charge>1300)) {if(fx.state.held) keyUp('KeyV'); else charge=0;}
    const held=fx.state.held;
    // En actuar lluny, el cos s'inclina cap a l'objecte perquè el braç hi arribi.
    leanTo.set(0,0,0);
    if(act&&held?.body&&held.kind!=='pipette') {
      const eye=fx.state.position;
      leanTo.copy(held.body.position).sub(eye);
      const far=leanTo.length()-REACH;
      if(far>0) {leanTo.y=0;leanTo.normalize().multiplyScalar(Math.min(.8,far));leanTo.y=-Math.min(.28,far*.4);}
      else leanTo.set(0,0,0);
    }
    lean.lerp(leanTo,Math.min(1,dt*5));
    let info=null;
    if(held&&held.kind!=='pipette') {
      const body=held.body;
      grip.position.copy(body.position);
      grip.radius=held.spec?.long||held.lying||['pasteur','serological','stirrod','marker','spatula'].includes(held.type)?.012:Math.min(held.r,.09);
      const thin=grip.radius<.02;
      grip.style=thin?'pinch':'grip';
      grip.quaternion.copy(body.quaternion);
      if(held.type==='spatula'||held.type==='marker') {
        // Eina horitzontal: la mà l'agafa pel mànec, alineada amb la càmera.
        grip.quaternion.setFromAxisAngle(up,fx.state.yaw);
        grip.position.addScaledVector(forward,-.055);grip.position.y+=.012;grip.gripY=0;grip.style='handle';
      } else grip.gripY=clamp((held.spec?.height||held.height)*(thin?.72:.5),.02,.16);
      info=grip;
    }
    hands.hideRight(held?.kind==='pipette');
    hands.update(now,dt,fx.state.yaw,info);
  }

  function describe(object) {
    if(!object.freeOnly) return null;
    if(object.type==='puddle') return object.name+' · '+amount(object.volume||0);
    if(object.type==='dustpan') return object.name+(object.debris?' · amb vidres trencats':'');
    if(object.type==='hotplate') return object.name+' · '+(plate.setting?plate.setting+' °C':'apagada')+(plate.heat>45?' · superfície calenta':'');
    if(object.type==='phstrips') return object.name+(object.reading!=null?' · última lectura: pH ≈ '+object.reading:'');
    if(object.type==='phpen') return object.name+(object.cal.includes(7)&&object.cal.length>=2?' · calibrat (pH '+object.cal.map(v=>v.toFixed(2).replace('.',',')).join(' · ')+')':object.cal.length?' · calibratge a mitges':' · sense calibrar')+(object.reading!=null?' · última lectura: pH '+object.reading.toFixed(2).replace('.',','):'');
    if(object.type==='ownslide') return slideText(object);
    if(object.type==='funnel') return object.name+(object.filter?' · amb filtre de paper':' · sense filtre')+(object.residue>0?' · reté '+Object.entries(object.kept).map(([kind,volume])=>num(chem.grams(kind,volume),2)+' g de '+(chem.S[kind].short||chem.S[kind].name)).join(', '):'');
    if(object.kind==='vessel') {
      const volume=total(object);
      if(object.type==='solidjar') return object.name+(object.sealed?' · tapat':' · obert');
      if(object.infinite) return object.name+' · '+chem.describe(object.layers.at(-1).parts);
      const solid=object.layers.find(layer=>layer.solid), liquid=object.layers.filter(layer=>!layer.solid);
      const liquidVolume=liquid.reduce((n,layer)=>n+layer.volume,0);
      let text=object.name;
      if(!volume) return text+' · buit'+(object.capped?object.sealed?' · tapat':' · destapat':'')+(object.sterile?' · estèril':'');
      if(liquidVolume) text+=' · '+amount(liquidVolume)+(object.nominal>=1000&&object.type!=='weighboat'?' / '+amount(object.nominal):'');
      if(liquid.length) text+=' · '+liquid.map(layer=>chem.describe(layer.parts)).join(' | ');
      if(solid) text+=' · '+num(chem.mass([solid]),3)+' g de '+chem.describe(solid.parts,true);
      if(object.fractions) text+=' · '+object.fractions;
      if(object.capped&&object.sealed) text+=' · tapat';
      if(object.sterile) text+=' · estèril';
      if(object.temp!=null&&Math.abs(object.temp-AMBIENT)>=2) text+=' · '+Math.round(object.temp)+' °C';
      return text;
    }
    if(object.load) return object.name+' · '+(object.load.solid?num(chem.mass([object.load]),3)+' g':amount(object.load.volume)+' · '+chem.describe(object.load.parts));
    if(object.type==='serological') return object.name+(object.pump?' · pera acoblada · '+amount(dose(object)):' · sense pera');
    return object.name;
  }
  function hud() {
    const held=fx.state.held;
    return {dose:held?.freeOnly?doseText(held):'',epi:{...epi},wash:{...wash},cap:held?.capped?(held.sealed?'tapat':'destapat'):'',free:held?.freeOnly?held.type:'',loose:movable(held),pour:Boolean(held&&pourable(held)&&!held.sealed&&total(held)>0),charge:charge?clamp((performance.now()-charge)/900,0,1):0};
  }

  // ——— Activació, retorn al lloc i reinici ———
  // ——— Buscador de material: el que es busca apareix directament a la mà; el que hi havia torna al seu lloc ———
  const NOT_FINDABLE=new Set(['puddle','shards','towel']);
  const findable=o=>!o.gone&&!NOT_FINDABLE.has(o.type)&&(mine.includes(o)||o.kind==='pipette'||o.type==='scope-slide');
  const inside=o=>Boolean(o.installation)||o.slot!=null;
  function catalog() {
    return samples.filter(findable).map(o=>({id:o.id,name:o.name,type:o.type||o.kind,fixed:Boolean(o.fixed),held:fx.state.held===o,busy:inside(o)}));
  }
  const USE_FIXED=new Set(['gloves','coat','goggles','paper']);
  function take(name) {
    const same=samples.filter(o=>findable(o)&&o.name===name);
    if(!same.length) return {ok:false};
    const held=fx.state.held;
    if(same.includes(held)) {note('Ja tens '+name+' a la mà.');return {ok:true,id:held.id};}
    // Primer el que és lliure a la poiata; després el que és en una gradeta, dins la nevera o la cabina, o ple.
    const score=o=>(inside(o)?100:0)+(o.place?20:0)+(o.attachedTo?10:0)+(o.holder?1:0)+(o.kind==='vessel'&&total(o)>0?3:0);
    const o=[...same].sort((a,b)=>score(a)-score(b))[0];
    if(inside(o)) {note('Ara mateix tots els exemplars de «'+name+'» són dins d’un equip. Treu-ne un abans.');return {ok:false};}
    if(o.fixed&&!USE_FIXED.has(o.type)) return {ok:false,go:o.id};             // garrafa, papereres, placa: t'hi portem
    if(held) {
      fx.release();
      if(fx.state.held) {note('Acaba primer el que estàs fent amb '+held.name+'.');return {ok:false};}
    }
    if(o.fixed) {use({object:o,distance:1});return {ok:true,used:true,id:o.id};}  // bata, guants, ulleres, paper
    if(o.type==='funnel'&&o.onVessel) liftFunnel(o);
    if(o.holder) unseat(o);
    if(o.attachedTo) detachPump(o.attachedTo);
    fx.setHeld(o);
    if(fx.state.held!==o) {note('Ara no es pot agafar '+name+'.');return {ok:false};}
    if(o.freeOnly) checkEpi(o);
    note(name+' a la mà.'+(held?' '+held.name+' torna al seu lloc.':''));
    return {ok:true,id:o.id};
  }
  function onHold(object,previous) {
    if(object?.place) delete object.place;
    if(previous?.freeOnly&&previous!==object) {
      if(previous.type==='towel') {previous.gone=true;previous.body.visible=false;}
      else if(previous.restRot&&!previous.holder&&!previous.installation&&previous.slot==null&&!previous.onVessel&&!previous.attachedTo) previous.body.rotation.copy(previous.restRot);
      if(previous.type==='rack') for(const tube of previous.slotItems) if(tube) tube.body.getWorldPosition(tube.rest);
      if(previous.pump&&previous.lying) {/* la pera viatja amb la pipeta */}
    }
    if(object?.freeOnly&&object.type!=='towel') balanceItem=null;
    if(object) {physics.release(object);if(object.fallen) {object.rest.y=object.fallen.y;delete object.fallen;}}
    if(!object) charge=0;
    if(object?.temp>55&&!warned.has('hot')) {warned.add('hot');note('Compte: el vidre calent té el mateix aspecte que el fred. Deixa’l refredar o fes servir pinces.');}
    if(previous?.type==='phstrips') {previous.bits.strip.visible=false;previous.bits.pad.visible=false;}
    if(previous?.type==='phpen'&&previous!==object) previous.bits.cap.visible=true;
    if(object?.type==='phpen') object.bits.cap.visible=false;
  }
  function setActive(free) {
    active=free;
    for(const object of samples) {
      if(object.freeSlide) {if(!object.installation)object.body.visible=free;}
      else if(object.freeOnly) object.body.visible=free&&!object.gone;
      else if(isLegacy(object)&&!object.installation) object.body.visible=!free&&!object.guideOnly;
    }
    shelfParts.forEach(part=>{part.visible=free;});
    fx.tools.mannequin.visible=!free;
    hands.setVisible(free);
    if(!free) {
      physics.finish(600);physics.clear();charge=0;fxv.clear();
      act=null;beam.visible=false;drop.visible=false;
      for(const object of mine) if(object.slot!=null) {world.attach(object.body);object.slot=null;object.body.scale.setScalar(1);object.body.position.copy(object.rest);object.body.rotation.set(0,0,0);}
    }
    for(const obstacle of freeObstacles) obstacle.off=!free;
  }
  function afterSpin(rotor) {
    for(const tube of rotor.slots) {
      if(!tube?.freeOnly) continue;
      const all={};
      for(const layer of tube.layers) for(const [kind,value] of Object.entries(layer.parts)) all[kind]=(all[kind]||0)+value;
      const blood=all.blood||0;
      if(!blood) continue;
      if(rotor.rpm<1500||rotor.minutes<5) {tube.fractions='separació incompleta';continue;}
      delete all.blood;
      const serum={...all,plasma:(all.plasma||0)+blood*.54};
      tube.layers=[pure('packedCells',blood*.45),pure('buffyCoat',blood*.01),{volume:chem.sum(serum),parts:serum}];
      tube.fractions='sèrum, capa leucocitària i hematies';
      redraw(tube);
    }
  }
  function reset() {
    act=null;beam.visible=false;drop.visible=false;
    physics.clear();charge=0;fxv.clear();watch.clear();waves.clear();equip.reset();
    Object.assign(plate,{setting:0,heat:AMBIENT,load:null});plate.bits.lamp.material.emissiveIntensity=0;plate.bits.top.material.emissiveIntensity=0;
    if(fx.state.held?.freeOnly) fx.setHeld(null);
    for(const object of mine) {
      if(object.type==='puddle'||object.type==='shards') {object.gone=true;object.body.visible=false;continue;}
      delete object.fallen;delete object.temp;delete object.settleAt;delete object.tilt;delete object.wave;delete object.place;delete object.sterile;object.reacted=null;object.dry=false;object.broken=false;object.debris=0;
      if(object.type==='ownslide') {if(object.installation) {fx.setHeld(object);fx.setHeld(null);}clearSlide(object);}
      if(object.type==='phstrips') {object.reading=null;object.bits.strip.visible=false;object.bits.pad.visible=false;}
      if(object.type==='phpen') {resetPen();object.bits.cap.visible=true;}
      if(object.bits.debris) object.bits.debris.visible=false;
      if(object.onVessel) liftFunnel(object);
      if(object.pump) detachPump(object);
      if(object.holder) unseat(object);
      if(object.installation||object.slot!=null) continue;
      object.gone=object===sheet||object.type==='ownslide';
      object.layers=JSON.parse(object.start.layers);
      object.load=null;object.fractions='';object.used=false;object.filter=false;object.residue=0;object.kept=null;
      if(object.bits.paper) object.bits.paper.visible=false;
      if(object.bits.residue) object.bits.residue.visible=false;
      object.home.copy(object.start.position);object.rest.copy(object.home);
      if(object.start.rack) seat(object,object.start.rack,object.start.slot);
      else {world.attach(object.body);object.body.position.copy(object.home);object.body.rotation.copy(object.restRot);}
      if(object.capped) setCap(object,object.start.sealed);
      if(object.gauge) G.refresh(object);
      drawLoad(object);
      object.body.visible=active&&!object.gone;
    }
    Object.assign(wash,{wet:false,soap:false,rubbed:false,clean:false,rinsed:false});
    warned.clear();
    note('Material reposat al seu lloc.');
  }

  const api={
    events:[],epi,wash,hands,mine,chem,
    find:id=>samples.find(o=>o.id===id),
    list:()=>mine.filter(o=>!o.gone&&o.type!=='puddle').map(o=>({id:o.id,name:o.name,type:o.type,kind:o.kind,fixed:Boolean(o.fixed)})),
    catalog,take,
    hold(id){const o=api.find(id);if(!o)return false;if(fx.state.held)fx.release();if(o.onVessel)liftFunnel(o);if(o.holder)unseat(o);fx.setHeld(o);return true;},
    useOn(id,event){const o=api.find(id);return use({object:o,distance:1},event);},
    useTool(tool,key,event){return use({tool,station:key?{key}:null,distance:1},event);},
    key,dose,doseText,
    setDose(value){const held=fx.state.held,k=doseKey(held);if(!k)return false;if(k==='sero'){held.set=value;return true;}const i=doses[k].indexOf(value);if(i<0)return false;(held.doseIndex||={})[k]=i;return true;},
    finish(){let guard=0;while((act||hands.busy())&&guard++<50){if(act){act.start=-1e9;stepAct(performance.now());}else hands.update(performance.now()+1e7,.016,fx.state.yaw,null);}},
    contents:id=>{const o=api.find(id);return o&&{volume:total(o),mass:o.mass,layers:JSON.parse(JSON.stringify(o.layers)),text:describe(o),sealed:o.sealed,load:o.load};},
    station:(id,key)=>fx.invokeStation(id,key?{key}:null),
    cap(id,closed){const o=api.find(id);if(!o?.capped)return false;setCap(o,closed);return true;},
    release:()=>fx.release(),
    held:()=>fx.state.held?.id,
    reset,stir,describe,physics,puddles,fxv,plate,equip,reactIn,cyclePlate,takeSlide,stepChem,
    ph:id=>{const o=api.find(id), liquid=o&&topLiquid(o);return liquid?chem.pH(liquid.parts):null;},
    temp:id=>api.find(id)?.temp??AMBIENT,
    drop:()=>letGo(0),
    throw:(speed=4.2)=>letGo(speed),
    push:id=>push({object:api.find(id)}),
    pourOut,
    settle:()=>physics.finish(900),
    place(id,x,y,z){const o=api.find(id);if(!o)return false;if(fx.state.held===o)fx.setHeld(null);physics.release(o);delete o.fallen;world.attach(o.body);o.body.position.set(x,y,z);o.body.rotation.copy(o.restRot);o.rest.copy(o.body.position);return true;}
  };
  return {busy:()=>Boolean(act||hands.busy()||physics.active()||lean.lengthSq()>1e-6),station:(id,key,sapi,st)=>equip.station(id,key,sapi,st),use,instructions,key,keyUp,surface,onPut,wheel,pose,update,describe,hud,setActive,onHold,afterSpin,redraw,stir,api,add:addChunk,
    refreshVessel:(object,visible,extra)=>G.refresh(object,visible,extra),
    accepts:object=>Boolean(object?.freeOnly&&!object.fixed&&object.type!=='towel'),
    onBalanceMount(object){balanceItem=object;},
    lean
  };
};
