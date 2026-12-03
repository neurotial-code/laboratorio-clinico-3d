// Mode lliure realista: material nou, accions entre objectes (abocar, pesar, pipetejar, rentar…), EPI i residus.
// S'enganxa a free-lab.js mitjançant window.extendFreeLab(fx) i només actua quan el mode lliure és actiu.
window.extendFreeLab = fx => {
  const {T,world,camera,options,samples}=fx;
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
      chunks.push({volume:take,parts,solid:layer.solid});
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
    const merge=layer=>{layer.volume+=chunk.volume;for(const [kind,value] of Object.entries(chunk.parts))layer.parts[kind]=(layer.parts[kind]||0)+value;};
    if(chunk.solid) {
      if(object.layers[0]?.solid) merge(object.layers[0]);
      else object.layers.unshift({volume:chunk.volume,parts:{...chunk.parts},solid:true});
    } else {
      const top=object.layers.at(-1);
      const aqueous=parts=>Object.keys(parts).every(kind=>chem.S[kind]?.aq!==false);
      if(top&&!top.solid&&(sameKinds(top,chunk)||(aqueous(top.parts)&&aqueous(chunk.parts)&&chunk.volume>=top.volume*.03))) merge(top);
      else object.layers.push({volume:chunk.volume,parts:{...chunk.parts}});
    }
    object.used=true;
    redraw(object);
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
    const liquid=object.layers.find(layer=>!layer.solid);
    fx.log('Poiata',how,object.name+' · '+amount(total(object))+(liquid?' · '+chem.describe(liquid.parts):'')+(result.notes.length?' · '+result.notes.join(' '):''));
    api.events.push({type:'stir',id:object.id});
  }

  // ——— Bassals ———
  const puddles=[];
  function spill(near,chunk) {
    const where=near.body.getWorldPosition(new T.Vector3());
    let puddle=puddles.find(p=>p.body.visible&&p.body.position.distanceTo(where)<.2);
    if(!puddle) {
      puddle=puddles.find(p=>!p.body.visible)||makeFixture('puddle-'+puddles.length,'Bassal a la poiata','puddle',[0,0,0],.1,.004,body=>{
        const disc=new T.Mesh(new T.CircleGeometry(1,24),new T.MeshPhysicalMaterial({roughness:.05,transparent:true,opacity:.6,clearcoat:1}));
        disc.rotation.x=-Math.PI/2;disc.position.y=.0015;body.add(disc);body.userData.disc=disc;
      });
      if(!puddles.includes(puddle)) puddles.push(puddle);
      puddle.volume=0;puddle.parts={};
      puddle.body.position.set(where.x+.02,.962,where.z+near.r+.05);
      puddle.rest.copy(puddle.body.position);
      puddle.body.visible=true;puddle.gone=false;
    }
    puddle.volume+=chunk.volume;
    for(const [kind,value] of Object.entries(chunk.parts)) puddle.parts[kind]=(puddle.parts[kind]||0)+value;
    const radius=clamp(.03+Math.sqrt(puddle.volume/1000)*.012,.03,.22);
    puddle.r=radius;
    const disc=puddle.body.userData.disc, look=chem.look(puddle.parts);
    disc.scale.setScalar(radius);disc.material.color.setRGB(look.r,look.g,look.b,T.SRGBColorSpace);disc.material.opacity=Math.max(.45,look.opacity);
    if(!warned.has('spill-'+Math.floor(performance.now()/4000))) {warned.add('spill-'+Math.floor(performance.now()/4000));note('S’ha vessat líquid a la poiata. Eixuga-ho amb paper.');}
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
  // Poiata de preparació (on hi havia el braç): vidre, tubs i reactius.
  row(-5.5,3.05,[500,250,100,50,25,10].map(G.cylinder),.03);
  row(-5.5,2.72,[1000,500,250,100,50,25].map(G.flask),.028,{open:false});
  row(-5.5,2.36,[1000,600,250,100,50].map(G.beaker),.024);
  row(-4.42,2.36,[250,100].map(G.erlenmeyer),.03);
  function makeRack(kind,at,fill) {
    const spec=G.rack(kind);
    const rack=makeTool(spec,at,{tare:kind==='micro'?45:120});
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
  makeRack('tube',[-3.92,Y,2.36],[blood,blood,blood,blood,blood,blood,empty(G.testTube),empty(G.testTube),empty(G.testTube),empty(G.testTube),null,null]);
  makeRack('tube',[-3.50,Y,2.36],[...Array(6).fill(empty(()=>G.falcon(15))),null,null,null,null,null,null]);
  makeRack('tube50',[-3.10,Y,2.36],Array(3).fill(empty(()=>G.falcon(50))));
  makeRack('micro',[-3.93,Y,2.68],[...Array(8).fill(empty(()=>G.eppendorf(1.5))),...Array(4).fill(empty(()=>G.eppendorf(2))),...Array(6).fill(null)]);
  makeRack('micro',[-3.60,Y,2.68],[...Array(10).fill(empty(()=>G.eppendorf(.5))),...Array(8).fill(null)]);
  for(let i=0;i<4;i++) makeTool(G.pasteur(),[-3.24,Y,2.62+i*.045],{turn:0});
  [5,10,25].forEach((ml,i)=>makeTool(G.serological(ml),[-3.78,Y,2.98+i*.06]));
  [2,10,25].forEach((ml,i)=>makeTool(G.pump(ml),[-3.22,Y,2.98+i*.075]));
  // Prestatge de reactius (dos nivells) al fons de la poiata de preparació.
  const shelf=new T.Group();shelf.position.set(-2.52,Y,3.2);world.add(shelf);
  const shelfParts=[shelf];
  for(const y of [.36,.72]) G.box(shelf,0,y,0,1.12,.022,.2,G.mats.white);
  for(const x of [-.55,.55]) G.box(shelf,x,.37,0,.022,.74,.2,G.mats.white);
  G.box(shelf,0,.37,.095,1.12,.74,.008,G.mats.white).position.z=.096;
  const dyes=[['mblue','Blau de metilè'],['cviolet','Cristall violeta'],['safranin','Safranina'],['fuchsin','Fucsina'],['mgreen','Verd malaquita'],['eosin','Eosina'],
    ['morange','Taronja de metil'],['tartrazine','Groc de tartrazina'],['lugol','Lugol'],['nigrosin','Nigrosina'],['giemsa','Giemsa'],['red','Colorant vermell'],['blue','Colorant blau']];
  dyes.forEach(([kind,name],i)=>makeVessel(G.dropper(kind,name),[-3.03+i*.085,Y+(i<7?.373:.733),3.16],{id:'dye-'+kind,fill:pure(kind,22000),infinite:true}));
  const bottle=(id,kind,name,stripe,sub,shares,at)=>makeVessel(G.washBottle(kind,name,stripe,sub),at,{id,fill:blend(400000,shares),infinite:true});
  bottle('wash-water-1','distilled','Aigua destil·lada','#2b6a8a','H₂O · flascó rentador',{distilled:1},[-2.95,Y,3.14]);
  bottle('wash-ethanol-96','ethanol','Etanol 96 %','#c8283a','inflamable',{ethanol:.96,distilled:.04},[-2.74,Y,3.14]);
  bottle('wash-saline','distilled','Sèrum fisiològic','#2f9a63','NaCl 0,9 %',{distilled:.99583,nacl:.00417},[-2.53,Y,3.14]);
  bottle('wash-water-2','distilled','Aigua destil·lada','#2b6a8a','H₂O · flascó rentador',{distilled:1},[-.95,Y,.95]);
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
  for(let i=0;i<3;i++) makeVessel(G.weighBoat(),[-3.32+i*.17,Y,.95],{id:'boat-'+(i+1),open:true});
  makeTool(G.spatula(),[-2.78,Y,.97],{id:'spatula',tare:28});
  // Material de treball a la poiata central.
  makeVessel(G.beaker(250),[-1.42,Y,.93],{id:'work-beaker'});
  makeVessel(G.beaker(100),[-1.2,Y,.95],{id:'work-beaker-small'});
  makeVessel(G.cylinder(100),[-.72,Y,.93],{id:'work-cylinder'});
  makeTool(G.rod(),[-.5,Y,.98],{id:'glass-rod'});
  makeTool(G.funnel(),[-.28,Y,.95],{id:'funnel',stand:true,tare:40});
  makeTool(G.filterPack(),[-.05,Y,.98],{id:'filters'});
  makeTool(G.marker(),[.2,Y,1.0],{id:'marker'});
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
  makeTool(G.coverslips(),[3.74,Y,-.16],{id:'coverslips'});
  // Tubs de sang refrigerats.
  for(let i=0;i<2;i++) {const tube=makeVessel(G.bloodTube(),[5.62+i*.07,1.28,-2.6],{id:'cold-blood-'+(i+1),fill:pure('blood',4000)});tube.source='fridge';}

  const legacy=new Set(['water','blue','red','mix','tube','beaker','weigh-dish','weigh-beaker','weigh-sample','sink-glass','rod','bench-measuring-flask']);
  const isLegacy=object=>legacy.has(object.id)||object.id.startsWith('mannequin')||object.type==='bench-vessel';
  const freeObstacles=[{x:-6.36,z:-2.3,halfX:.17,halfZ:.17,free:true},{x:-6.36,z:-1.72,halfX:.17,halfZ:.17,free:true}];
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
    const o=resolveTarget(hit,held);
    if(o?.fixed&&!held) return {gloves:epi.gloves?'Ja portes guants':'Clic · Posa’t uns guants',paper:'Clic · Agafa un paper',soap:'Clic · Posa’t sabó',coat:epi.coat?'Clic · Penja la bata':'Clic · Posa’t la bata',
      goggles:epi.goggles?'Clic · Penja les ulleres':'Clic · Posa’t les ulleres','bin-bio':epi.gloves?'Clic · Treu-te els guants i llença’ls':'Residus biològics',carboy:'Agafa un recipient per omplir-lo'}[o.type]||o.name;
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
    tmp2.copy(camera.position).addScaledVector(tmp,reach).addScaledVector(right,.24);tmp2.y-=down;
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
  function update(now,dt,hit) {
    if(!active) {lean.set(0,0,0);return;}
    stepAct(now);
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
    if(object.type==='funnel') return object.name+(object.filter?' · amb filtre de paper':' · sense filtre')+(object.residue>0?' · reté '+Object.entries(object.kept).map(([kind,volume])=>num(chem.grams(kind,volume),2)+' g de '+(chem.S[kind].short||chem.S[kind].name)).join(', '):'');
    if(object.kind==='vessel') {
      const volume=total(object);
      if(object.type==='solidjar') return object.name+(object.sealed?' · tapat':' · obert');
      if(object.infinite) return object.name+' · '+chem.describe(object.layers.at(-1).parts);
      const solid=object.layers.find(layer=>layer.solid), liquid=object.layers.filter(layer=>!layer.solid);
      const liquidVolume=liquid.reduce((n,layer)=>n+layer.volume,0);
      let text=object.name;
      if(!volume) return text+' · buit'+(object.capped?object.sealed?' · tapat':' · destapat':'');
      if(liquidVolume) text+=' · '+amount(liquidVolume)+(object.nominal>=1000&&object.type!=='weighboat'?' / '+amount(object.nominal):'');
      if(liquid.length) text+=' · '+liquid.map(layer=>chem.describe(layer.parts)).join(' | ');
      if(solid) text+=' · '+num(chem.mass([solid]),3)+' g de sòlid';
      if(object.fractions) text+=' · '+object.fractions;
      if(object.capped&&object.sealed) text+=' · tapat';
      return text;
    }
    if(object.load) return object.name+' · '+(object.load.solid?num(chem.mass([object.load]),3)+' g':amount(object.load.volume)+' · '+chem.describe(object.load.parts));
    if(object.type==='serological') return object.name+(object.pump?' · pera acoblada · '+amount(dose(object)):' · sense pera');
    return object.name;
  }
  function hud() {
    const held=fx.state.held;
    return {dose:held?.freeOnly?doseText(held):'',epi:{...epi},wash:{...wash},cap:held?.capped?(held.sealed?'tapat':'destapat'):'',free:held?.freeOnly?held.type:''};
  }

  // ——— Activació, retorn al lloc i reinici ———
  function onHold(object,previous) {
    if(previous?.freeOnly&&previous!==object) {
      if(previous.type==='towel') {previous.gone=true;previous.body.visible=false;}
      else if(previous.restRot&&!previous.holder&&!previous.installation&&previous.slot==null&&!previous.onVessel&&!previous.attachedTo) previous.body.rotation.copy(previous.restRot);
      if(previous.type==='rack') for(const tube of previous.slotItems) if(tube) tube.body.getWorldPosition(tube.rest);
      if(previous.pump&&previous.lying) {/* la pera viatja amb la pipeta */}
    }
    if(object?.freeOnly&&object.type!=='towel') balanceItem=null;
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
    if(fx.state.held?.freeOnly) fx.setHeld(null);
    for(const object of mine) {
      if(object.type==='puddle') {object.gone=true;object.body.visible=false;continue;}
      if(object.onVessel) liftFunnel(object);
      if(object.pump) detachPump(object);
      if(object.holder) unseat(object);
      if(object.installation||object.slot!=null) continue;
      object.gone=object===sheet;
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
    reset,stir,describe
  };
  return {busy:()=>Boolean(act||hands.busy()||lean.lengthSq()>1e-6),use,instructions,key,wheel,pose,update,describe,hud,setActive,onHold,afterSpin,redraw,stir,api,add:addChunk,
    refreshVessel:(object,visible,extra)=>G.refresh(object,visible,extra),
    accepts:object=>Boolean(object?.freeOnly&&!object.fixed&&object.type!=='towel'),
    onBalanceMount(object){balanceItem=object;},
    lean
  };
};
