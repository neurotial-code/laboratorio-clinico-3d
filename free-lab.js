window.createFreeLab = ({canvas,T,room,tools,worktops,obstacles,options,centrifuge3D,stationContext}) => {
  const camera = new T.PerspectiveCamera(67,1,.04,35);
  let sensitivity = 1;
  camera.rotation.order = 'YXZ';
  const world = new T.Group();
  room.add(world);
  world.visible = false;
  const ray = new T.Raycaster();
  const aim = new T.Vector2();
  const point = new T.Vector3();
  const direction = new T.Vector3();
  const plane = new T.Plane(new T.Vector3(0,1,0),-.96);
  const position = new T.Vector3(-.30,1.66,2.52);
  const clip = T.MathUtils.clamp;
  const samples = [];
  const roots = Object.values(tools);
  const colors = {
    water:0x91d5f3,blue:0x185eff,red:0xdc3e63,plasma:0xf2bc59,
    packedCells:0x7d263a,buffyCoat:0xe7d2ae,sediment:0xad9360,supernatant:0xeedc94
  };
  const names = {water:'aigua',blue:'colorant blau',red:'colorant vermell',plasma:'simulant de plasma'};
  let enabled = false, yaw = 0, pitch = -.40, held, drag, motion, pipetteCycle, lastVessel, previousHUD = '', guide, rotorSession, freePractice=false, ext=null;
  const keys = new Set(), touchKeys = new Set();
  const opaque = (color,extra={}) => new T.MeshStandardMaterial({color,roughness:.43,...extra});
  const glass = opaque(0xbde9ef,{transparent:true,opacity:.30,depthWrite:false,roughness:.13,side:T.DoubleSide});
  const white = opaque(0xfafbf3), teal = opaque(0x316963), dark = opaque(0x293f3c), blue = opaque(0x2362b0);
  const tint = new T.Color();

  function mesh(parent,geometry,material,x,y,z) {
    const object = new T.Mesh(geometry,material);
    object.position.set(x,y,z);
    object.castShadow = !material.transparent;
    object.receiveShadow = !material.transparent;
    parent.add(object);
    return object;
  }
  const cylinder = (g,x,y,z,r,h,m,r2=r) => mesh(g,new T.CylinderGeometry(r,r2,h,24),m,x,y,z);
  const box = (g,x,y,z,w,h,d,m) => mesh(g,new T.BoxGeometry(w,h,d),m,x,y,z);
  const format = n => new Intl.NumberFormat('ca-ES',{maximumFractionDigits:2}).format(n);
  const amount = n => n >= 1000 ? format(n/1000)+' ml' : format(n)+' µL';
  const total = object => object.layers.reduce((n,layer)=>n+layer.volume,0);
  const pure = (kind,volume) => ({parts:{[kind]:volume},volume});
  const standardPose = () => {
    position.set(-.30,1.66,2.52);
    yaw = 0;
    pitch = -.40;
    updateCamera();
  };

  function item(id,name,kind,x,y,z,r,height) {
    const body = new T.Group();
    body.position.set(x,y,z);
    world.add(body);
    const object = {id,name,kind,body,r,height,home:body.position.clone(),rest:body.position.clone(),layers:[],liquid:[]};
    body.userData.labItem = object;
    samples.push(object);
    return object;
  }

  function vessel(id,name,x,y,z,r,height,capacity,kind,filled=0,source) {
    const obj = item(id,name,'vessel',x,y,z,r,height);
    obj.capacity = capacity;
    obj.source = source;
    obj.sealed = Boolean(source && source==='fridge');
    if (kind) obj.layers = [pure(kind,filled)];
    cylinder(obj.body,0,height*.48,0,r,height*.96,glass);
    cylinder(obj.body,0,.009,0,r,.018,teal);
    const rim = mesh(obj.body,new T.TorusGeometry(r*.96,.005,8,36),white,0,height*.975,0);
    rim.rotation.x = Math.PI/2;
    box(obj.body,0,height*.66,r*.984,r*1.12,.034,.006,white);
    for(let i=1;i<=4;i++) box(obj.body,r*.48,height*.15*i,r*.893,.033,.004,.004,dark);
    if(obj.sealed) cylinder(obj.body,0,height,0,r*1.06,.029,blue);
    updateLiquid(obj);
    return obj;
  }
  vessel('water','Vas d’aigua',-1.48,.96,.95,.095,.25,16000,'water',13000);
  vessel('blue','Colorant blau',-.78,.96,.94,.068,.20,6500,'blue',5000);
  vessel('red','Colorant vermell',-.54,.96,.94,.068,.20,6500,'red',5000);
  vessel('mix','Vas de mescla',-.26,.96,.94,.093,.23,12000);
  vessel('tube','Tub graduat',.01,.96,.98,.054,.21,4000);
  vessel('beaker','Vas de precipitats',.55,.96,.96,.091,.22,12000);
  vessel('store','Vas net de l’armari',-5.39,1.34,-.36,.083,.19,12000,null,0,'storage');
  vessel('cold','Simulant refrigerat',5.81,.68,-2.56,.062,.16,4500,'plasma',3100,'fridge');
  vessel('edta','Tub de sang simulada amb EDTA',5.81,1.28,-2.56,.055,.20,5000,'red',4200,'fridge');
  const gelSample = item('gel-sample','Gel d’agarosa en TAE','kit',2.34,.96,.75,.12,.08);
  gelSample.source='fridge';
  gelSample.home.set(5.76,1.80,-2.56);
  box(gelSample.body,0,.022,0,.21,.044,.16,glass);
  box(gelSample.body,0,.045,0,.17,.027,.12,opaque(0x9de8e0));
  const guidedSource = vessel('guided-source','Vas d’origen',.22,.96,.93,.075,.22,30000);
  const guidedTarget = vessel('guided-target','Vas receptor',.83,.96,.94,.085,.20,22000);
  const secondSource = vessel('guided-source-2','Orina simulada',2.55,.96,.93,.079,.22,30000);
  const secondTarget = vessel('guided-target-2','Tub d’orina',2.88,.96,.94,.075,.22,22000);
  const transferVessels=[guidedSource,guidedTarget,secondSource,secondTarget];
  transferVessels.forEach(obj=>{obj.guideOnly=true;});
  function putLabel(obj,text) {
    const label=document.createElement('canvas');
    label.width=256;label.height=72;
    const c=label.getContext('2d');
    c.fillStyle='#f6faf3';c.fillRect(0,0,256,72);
    c.fillStyle='#183d3a';c.font='bold 51px sans-serif';c.textAlign='center';c.textBaseline='middle';
    c.fillText((window.labT||String)(text),128,38,235);
    const map=new T.CanvasTexture(label);
    map.colorSpace=T.SRGBColorSpace;
    mesh(obj.body,new T.PlaneGeometry(obj.r*1.35,.043),new T.MeshBasicMaterial({map}),0,obj.height*.66,obj.r+.009);
  }
  putLabel(samples.find(o=>o.id==='edta'),'EDTA');
  putLabel(guidedSource,'ORIGEN');
  putLabel(guidedTarget,'DESTÍ');
  putLabel(secondSource,'ORINA');
  putLabel(secondTarget,'DESTÍ 2');
  const rotorTubes = [
    vessel('rotor-a','Tub A',1.45,.96,-2.62,.043,.19,15000,'red',10000),
    vessel('rotor-b','Tub B',1.64,.96,-2.61,.043,.19,15000,'plasma',10000),
    vessel('rotor-c','Tub C',1.83,.96,-2.60,.043,.19,15000,'water',7800)
  ];
  rotorTubes.forEach((tube,i)=>{
    tube.rotorTube=true;
    tube.mass=i===2?12.1:14.3;
    tube.slot=null;
    tube.sealed=true;
    tube.body.visible=false;
    const capMaterial=opaque([0x795b9e,0x34688f,0xae7850][i],{roughness:.7});
    cylinder(tube.body,0,.184,0,.047,.034,capMaterial);
    cylinder(tube.body,0,.204,0,.044,.008,capMaterial);
    for(let n=0;n<12;n++) {
      const angle=n*Math.PI/6;
      const ridge=box(tube.body,Math.sin(angle)*.046,.183,Math.cos(angle)*.046,.008,.024,.004,capMaterial);
      ridge.rotation.y=angle;
    }
    putLabel(tube,['A','B','C'][i]);
  });

  const pipetteKit=window.buildPipetteKit({T,item,mesh,box,cylinder,opaque,sign:stationContext.sign,world});
  const {rack,waste:tipWaste}=pipetteKit;
  // Mode lliure: el suport de micropipetes tapava els botons de l'espectrofotòmetre. Va a l'esquerra de la poiata central,
  // davant del lloc de pipeteig (entre la balança i el pH-metre), amb les puntes i el contenidor de puntes usades al costat.
  // Les pràctiques guiades conserven la disposició original.
  const FREE_STAND_X=-1.81, guideStandX=pipetteKit.stand.position.x;
  const kitPlaces=[...samples.filter(o=>o.kind==='pipette').map((o,i)=>({o,guide:o.home.clone(),free:[FREE_STAND_X+(i-3)*.17,o.home.z]})),
    {o:rack,guide:rack.home.clone(),free:[-1.08,rack.home.z]},{o:tipWaste,guide:tipWaste.home.clone(),free:[-1.27,.76]}];
  function layoutKit(free) {
    pipetteKit.stand.position.x=free?FREE_STAND_X:guideStandX;
    for(const {o,guide,free:spot} of kitPlaces) {
      o.home.set(free?spot[0]:guide.x,guide.y,free?spot[1]:guide.z);
      o.rest.copy(o.home);
      if(o!==held) o.body.position.copy(o.home);
    }
  }
  const stirrer = item('rod','Vareta de vidre','rod',.94,.96,.69,.043,.33);
  cylinder(stirrer.body,0,.16,0,.011,.31,glass);
  cylinder(stirrer.body,0,.273,0,.017,.067,teal);
  const outline = mesh(world,new T.TorusGeometry(1,.035,8,36),new T.MeshBasicMaterial({color:0x4ce4b5}),0,0,0);
  outline.rotation.x = Math.PI/2;
  outline.visible = false;
  const liquidMaterial = opaque(0x64c3ff,{transparent:true,opacity:.84});
  const stream = cylinder(world,0,0,0,.003,1,liquidMaterial);
  const liquidPreview=cylinder(world,0,0,0,1,1,opaque(0x64c3ff));
  liquidPreview.visible=false;
  stream.visible = false;

  function makePortable({id,name,type,at,r=.055,height=.10,build,...props}) {
    const portable=item(id,name,type,...at,r,height);
    Object.assign(portable,props,{type});
    build(portable.body);
    return portable;
  }
  const ctx={...stationContext,addItem:makePortable};
  const stations={
    ...window.makeLabPrecisionStations(ctx),
    ...window.makeLabAnalysisStations(ctx),
    ...window.makeLabServiceStations(ctx)
  };
  const stationState={};

  function stationAPI(id) {
    const local=stationState[id]||={};
    const mounted=slot=>samples.find(object=>object.installation?.id===id&&object.installation.slot===slot);
    return {
      get held(){return held;},
      free:freePractice,
      accepts:object=>Boolean(freePractice&&ext?.accepts(object)),
      value:options.stationDevice(id),
      state:local,
      guide:guide?.tool===id?guide:null,
      mounted,
      mount(slot,anchor) {
        if(!held || mounted(slot)) return false;
        const object=held;
        anchor.add(object.body);
        object.body.position.set(0,0,0);
        object.body.rotation.set(0,0,0);
        object.installation={id,slot};
        setHeld(null);
        return object;
      },
      unmount(slot) {
        const object=mounted(slot);
        if(held||!object) return null;
        setHeld(object);
        return object;
      },
      // Torna un objecte instal·lat al seu lloc d'origen sense passar per la mà (p. ex. un residu de demostració ja descartat).
      restore(slot) {
        const object=mounted(slot);
        if(!object) return null;
        world.attach(object.body);
        delete object.installation;
        object.body.position.copy(object.rest);
        object.body.rotation.set(0,0,0);
        return object;
      },
      note:options.onFreeNotice,
      display:text=>options.onStationDisplay(id,text),
      run:action=>options.onStationRun(id,action),
      done:(action,text)=>options.onStationDone(id,action,text),
      open:()=>options.isOpen(id),
      setOpen:open=>options.onStationDoor(id,open)
    };
  }

  function invokeStation(id,part) {
    touched=performance.now();
    const station=stations[id];
    if(!station) return false;
    // Mode lliure: el material propi té preferència (free-equip.js); si no hi intervé, segueix el flux de sempre.
    if(freePractice&&ext?.station?.(id,part?part.key:null,stationAPI(id),station)) return true;
    if(!part) {
      // Amb un objecte a la mà, clicar el cos de l'equip el deixa a la seva zona de càrrega.
      const dropZone={tray:'load',hood:'work',mannequin:'fit',balance:'pan',microscope:'stage',spec:'slot',ph:'dock',gel:'dock',autoclave:'bay',sink:'rinse-area'}[id];
      if(held&&dropZone) {station.handle(dropZone,stationAPI(id));return true;}
      options.onFreeNotice('Fes servir els comandaments i les zones de càrrega de l’equip.');
      return true;
    }
    station.handle(part.key,stationAPI(id));
    return true;
  }

  function assignColor(material,parts) {
    material.color.setRGB(0,0,0);
    const sum = Object.values(parts).reduce((a,b)=>a+b,0);
    for (const [kind,value] of Object.entries(parts)) {
      tint.setHex(colors[kind]);
      material.color.add(tint.multiplyScalar(value/sum));
    }
  }

  function updateLiquid(obj, visibleVolume=Infinity) {
    if(obj.gauge) {ext?.redraw(obj,visibleVolume);return;}
    while (obj.liquid.length < obj.layers.length) {
      obj.liquid.push(cylinder(obj.body,0,0,0,obj.r*.91,1,opaque(0x64c3ff)));
    }
    let bottom = .02;
    obj.liquid.forEach((mesh,i)=>{
      const layer=obj.layers[i];
      if (!layer) return;
      const displayed=Math.max(0,Math.min(layer.volume,visibleVolume));
      visibleVolume-=displayed;
      mesh.visible=displayed>0;
      const height=(obj.height-.04)*displayed/obj.capacity;
      mesh.scale.y=height;
      mesh.position.y=bottom+height/2;
      bottom+=height;
      assignColor(mesh.material,layer.parts);
    });
    for(let i=obj.layers.length;i<obj.liquid.length;i++) obj.liquid[i].visible=false;
  }

  function pull(object,n) {
    const carried={volume:n,parts:{}};
    let remaining=n;
    while(remaining>0 && object.layers.length) {
      const layer=object.layers.at(-1);
      const volume=Math.min(remaining,layer.volume);
      for(const [kind,value] of Object.entries(layer.parts)) {
        const sample=value*volume/layer.volume;
        carried.parts[kind]=(carried.parts[kind]||0)+sample;
        layer.parts[kind]-=sample;
      }
      remaining-=volume;
      layer.volume-=volume;
      if(layer.volume<.00001) object.layers.pop();
    }
    updateLiquid(object);
    return carried;
  }

  function combine(object,incoming) {
    const last=object.layers.at(-1);
    const [kind]=Object.keys(incoming.parts);
    if(last && Object.keys(last.parts).length===1 && Object.keys(incoming.parts).length===1 && kind in last.parts) {
      last.volume+=incoming.volume;last.parts[kind]+=incoming.volume;
    } else object.layers.push(incoming);
    updateLiquid(object);
  }

  function log(equipment,action,result) {
    options.onFreeLog({equipment,action,result});
    options.onFreeNotice(result);
  }

  function updateCamera() {
    camera.position.copy(position);
    if(freePractice&&ext?.lean) camera.position.add(ext.lean);
    camera.rotation.set(pitch,yaw,0);
    camera.updateMatrixWorld();
  }
  function turn(dx,dy) {
    yaw-=dx*.0036*sensitivity;
    pitch=clip(pitch-dy*.0036*sensitivity,-1.34,1.15);
    updateCamera();
  }
  let crouched=false;
  function blocked(x,z) {
    if(x < -6.47 || x > 6.46 || z < -3.94 || z > 3.93) return true;
    return obstacles.some(b=>!b.off && Math.abs(x-b.x)<b.halfX+.19 && Math.abs(z-b.z)<b.halfZ+.19);
  }
  const down = (...ids) => ids.some(id=>keys.has(id)||touchKeys.has(id));
  function stepWalk(dt) {
    // Modo libre: las flechas giran la vista (←→ girar, ↑↓ mirar arriba/abajo); WASD camina.
    const arrowsTurn=freePractice;
    if(arrowsTurn) {
      const spinX=Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft'));
      const spinY=Number(keys.has('ArrowDown'))-Number(keys.has('ArrowUp'));
      if(spinX||spinY) turn(spinX*dt*450,spinY*dt*340);
    }
    const forward=Number(down('KeyW',...(arrowsTurn?[]:['ArrowUp'])))-Number(down('KeyS',...(arrowsTurn?[]:['ArrowDown'])));
    const strafe=Number(down('KeyD',...(arrowsTurn?[]:['ArrowRight'])))-Number(down('KeyA',...(arrowsTurn?[]:['ArrowLeft'])));
    if(!forward&&!strafe) return;
    const speed=(crouched?.9:down('ShiftLeft','ShiftRight')?3.2:1.75)*dt/Math.hypot(forward,strafe);
    const dx=(-Math.sin(yaw)*forward+Math.cos(yaw)*strafe)*speed;
    const dz=(-Math.cos(yaw)*forward-Math.sin(yaw)*strafe)*speed;
    if(!blocked(position.x+dx,position.z)) position.x+=dx;
    if(!blocked(position.x,position.z+dz)) position.z+=dz;
    updateCamera();
  }

  function setAim(e) {
    if(document.pointerLockElement===canvas) { aim.set(0,0);return; }
    const rect=canvas.getBoundingClientRect();
    aim.set(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height);
  }

  function target() {
    ray.setFromCamera(aim,camera);
    ray.far=2.24;
    const eligible=samples.filter(o=>o.body.visible && o.slot == null && !o.installation && o!==held && !(held&&o.holder===held) && !o.attachedTo && (!o.source||o.rest.distanceTo(o.home)>.025||options.isOpen(o.source)));
    const activeInstrument=held?.kind==='pipette'?held:null;
    const hits=ray.intersectObjects([...eligible.map(o=>o.body),...roots,...(activeInstrument?[activeInstrument.body]:[])],true);
    // Una tapa de vidrio no tapa los mandos que se ven a través de ella (p. ej. MOTLLE/GEL/BANDES detrás de la tapa de la cubeta).
    const partOf=o=>{for(let n=o;n;n=n.parent) if(n.userData.stationPart) return n.userData.stationPart;return null;};
    const seeThrough=(x,k)=>{const mat=x.object.material;return partOf(x.object)?.key==='lid'&&mat?.transparent&&(mat.opacity??1)<.6&&hits.slice(k+1,k+6).some(y=>{for(let n=y.object;n;n=n.parent) if(n.userData.stationButton) return n.userData.stationPart?.key!=='lid';return false;});};
    const hit=hits.find((intersection,k)=>{
      if(seeThrough(intersection,k)) return false;
      // Una malla oculta (p. ej. una pieza que solo se muestra en otro estado) no debe captar el clic.
      for(let node=intersection.object;node;node=node.parent) if(node.visible===false) return false;
      let physicalControl=false;
      for(let node=intersection.object;node;node=node.parent) {
        physicalControl ||= Boolean(node.userData.pipetteControl);
        if(activeInstrument&&node===activeInstrument.body) return physicalControl;
      }
      for(let node=intersection.object;node;node=node.parent) if(node.userData.labItem?.installation) return false;
      return true;
    });
    const hitDistance=hit?.distance??Infinity;
    if(!hit) return {distance:hitDistance};
    let model=hit.object,control,station,pipetteControl;
    while(model && !model.userData.labItem && !model.userData.tool) {
      control ||= model.userData.rotorPart;
      station ||= model.userData.stationPart;
      pipetteControl ||= model.userData.pipetteControl;
      model=model.parent;
    }
    const object=model?.userData.labItem;
    if((control?.key==='well'||object?.slot!=null) && !options.isOpen('centrifuge')) {
      return {tool:'centrifuge',control:{key:'lid'},distance:hitDistance};
    }
    // Amb les mans buides, clicar un allotjament ocupat equival a clicar el seu tub (el retira).
    const tubeInWell=control?.key==='well'&&!held?rotorSession?.slots?.[control.slot]:null;
    if(tubeInWell) return {object:tubeInWell,distance:hitDistance};
    return {object,tool:model?.userData.tool,control,station,pipetteControl:object===held?pipetteControl:null,distance:hitDistance};
  }

  function placement(object,hit) {
    ray.setFromCamera(aim,camera);
    const p=ray.ray.intersectPlane(plane,point);
    const reachable=p&&p.distanceTo(position)<=2.24&&!(hit.distance+.035<p.distanceTo(position));
    const table=!reachable?null:freePractice?worktops.find(t=>Math.abs(p.x-t.x)<=t.halfX-object.r&&Math.abs(p.z-t.z)<=t.halfZ-object.r):worktops[1];
    // Mode lliure: fora de les poiates es pot deixar a qualsevol superfície plana (terra, prestatges, damunt d'un equip…).
    if(!table) return freePractice&&ext?.surface&&object.freeOnly?ext.surface(object,ray.ray,hit,point):null;
    if(!freePractice&&(Math.abs(p.x-table.x)>table.halfX-object.r || p.z<table.z+.43 || p.z>table.z+table.halfZ-object.r)) return null;
    if(samples.some(other=>other.body.visible&&other!==object&&!other.holder&&!other.attachedTo&&Math.abs(other.rest.y-p.y)<.06&&Math.hypot(other.rest.x-p.x,other.rest.z-p.z)<other.r+object.r+.017)) return null;
    return p;
  }

  let touched=0;
  function setHeld(object) {
    touched=performance.now();
    const installation=object?.installation;
    if(installation) {
      world.attach(object.body);
      delete object.installation;
    }
    if(object?.slot!=null) {
      if(!options.isOpen('centrifuge') || rotorSession?.cycle) return;
      rotorSession.slots[object.slot]=null;
      object.slot=null;
      object.insertionTime=null;
      world.attach(object.body);
      object.body.scale.setScalar(1);
      if(!rotorSession.finished) refreshRotorScreen(null,'open');
    }
    held?.setGrip?.(false);
    const previous=held;
    held=object;
    held?.setGrip?.(true);
    ext?.onHold(object,previous);
    lastVessel=null;
    outline.visible=false;
    if(!object) return;
    object.body.position.y+=.045;
    if(installation) stations[installation.id].onRemove?.(object,stationAPI(installation.id));
    options.onFreeManipulation?.({action:'pick',id:object.id});
  }

  function put(hit) {
    if(rotorSession && held.rotorTube && hit.tool==='centrifuge') {
      if(hit.control?.key==='well') insertTube(hit.control.slot);
      else options.onFreeNotice('Apunta a un allotjament lliure i numerat del rotor.');
      return;
    }
    if(held.source && held.source===hit.tool) {
      if(!options.isOpen(hit.tool)) {options.onFreeTool(hit.tool);return;}
      const object=held;
      object.rest.copy(object.home);
      release();
      options.onFreeManipulation?.({action:'store',id:object.id,storage:object.source});
      return;
    }
    const place=placement(held,hit);
    if(!place) {
      options.onFreeNotice(freePractice?'Apunta a una superfície plana i lliure. G ho deixa anar, V ho llança i Q ho torna al seu lloc.':'Busca un espai lliure a la vora de la poiata central. Q torna el material al seu lloc.');
      return;
    }
    const object=held;
    object.rest.copy(place);
    release();
    if(freePractice) ext?.onPut?.(object);
    options.onFreeManipulation?.({action:'place',id:object.id});
  }

  function release() {
    if(!held) return;
    if(pipetteCycle?.instrument===held) return;
    held.body.position.copy(held.rest);
    held.body.rotation.set(0,0,0);
    setHeld(null);
  }

  function pipetteOn(obj) {
    const instrument=held;
    if(instrument?.kind!=='pipette'||pipetteCycle) return;
    const {tip,charge,volume,model,spec}=instrument;
    if(!obj) return options.onFreeNotice('Apunta al recipient i prem l’èmbol o clica el recipient.');
    if(obj===tipWaste) {
      if(!tip) return options.onFreeNotice('La micropipeta no porta cap punta.');
      pipetteCycle={instrument,obj,kind:'eject',payload:charge,time:performance.now(),duration:580};
      return;
    }
    if(obj===rack) {
      if(tip) return options.onFreeNotice('Descarta la punta muntada al contenidor abans de posar-ne una de nova.');
      const pin=rack.next(spec.family);
      if(!pin) return options.onFreeNotice('Fila buida. Deixa la micropipeta i clica la caixa per reposar les puntes.');
      if(options.beforeBenchAction?.({action:'tip',id:obj.id,model,volume})===false) return;
      pipetteCycle={instrument,obj,pin,kind:'tip',time:performance.now(),duration:560};
      return;
    }
    if(!tip) {options.onFreeNotice('Clica la caixa de puntes per muntar-ne una.');return;}
    if(obj.sealed) {options.onFreeNotice('El tub està segellat. Pots moure’l i inspeccionar-lo.');return;}
    const dose=charge?.volume??volume;
    const kind=charge?'dispense':'aspirate';
    const liquid=total(obj);
    const sourceKey=obj.id+(obj===guidedSource&&guide?.dilution?'/'+guide.dilution.label:'');
    if(options.beforeBenchAction?.({action:kind,id:obj.id,model,volume:dose})===false) return;
    if(charge&&liquid+dose>obj.capacity) return options.onFreeNotice('El recipient no té prou capacitat.');
    if(!charge&&tip.source&&tip.source!==sourceKey) return options.onFreeNotice('Canvia la punta abans de canviar de mostra. La punta conserva restes del líquid anterior.');
    if(!charge&&liquid+.00001<dose) return options.onFreeNotice('Només hi ha '+amount(liquid)+' al recipient.');
    const payload=charge??sampleTop(obj,dose);
    lastVessel=obj;
    pipetteCycle={instrument,obj,kind,payload,sourceKey,oldVolume:liquid,time:performance.now(),duration:kind==='aspirate'?1330:1110};
    options.onFreeNotice(kind==='aspirate'?'Primer topall · aspira a poc a poc.':'Dispensa i prem al segon topall per buidar la punta.');
  }

  function sampleTop(obj,dose) {
    let remaining=dose;
    const parts={};
    for(let i=obj.layers.length-1;i>=0&&remaining>.00001;i--) {
      const layer=obj.layers[i], take=Math.min(remaining,layer.volume);
      for(const [kind,value] of Object.entries(layer.parts)) parts[kind]=(parts[kind]||0)+value*take/layer.volume;
      remaining-=take;
    }
    return {volume:dose,parts};
  }

  function finishPipette({instrument,obj,pin,kind,payload,sourceKey}) {
    pipetteCycle=null;
    liquidPreview.visible=false;
    if(kind==='tip') {
      pin.visible=false;
      instrument.tip={source:null};
      log(instrument.name,'Munta punta','Punta instal·lada · '+rack.remaining(instrument.spec.family)+' disponibles a la fila.');
      options.onFreeManipulation?.({action:'tip',id:obj.id,model:instrument.model});
    } else if(kind==='eject') {
      instrument.tip=null;
      instrument.charge=null;
      log(instrument.name,'Expulsa punta',payload?'Punta descartada amb '+amount(payload.volume)+' de líquid.':'Punta usada descartada al contenidor.');
      options.onFreeManipulation?.({action:'eject-tip',id:obj.id,model:instrument.model});
    } else if(kind==='aspirate') {
      instrument.tip.source=sourceKey;
      instrument.charge=pull(obj,payload.volume);
      log(instrument.name,'Aspira',amount(payload.volume)+' aspirats · '+obj.name+'.');
    } else if(kind==='dispense') {
      if(obj.gauge&&ext) ext.add(obj,payload); else combine(obj,payload);
      instrument.charge=null;
      log(instrument.name,'Dispensa',amount(payload.volume)+' dispensats · '+obj.name+' · '+amount(total(obj))+' en total.');
      options.onFreeManipulation?.({action:'dispense',id:obj.id,model:instrument.model,volume:payload.volume});
    }
    if(kind==='tip'||kind==='eject') options.onPipetteSound?.(kind);
  }

  function usePipetteControl(key) {
    if(key==='increase'||key==='decrease') adjustVolume(key==='increase'?1:-1,keys.has('ShiftLeft')||keys.has('ShiftRight'));
    if(key==='plunger') {
      if(lastVessel?.body.visible&&lastVessel.body.position.distanceTo(position)<2.24) pipetteOn(lastVessel);
      else options.onFreeNotice('Apunta a un recipient obert per preparar una aspiració o dispensació.');
    }
    if(key==='eject') {
      if(tipWaste.body.position.distanceTo(position)<2.05) pipetteOn(tipWaste);
      else options.onFreeNotice('Acosta’t al contenidor de puntes i prem l’expulsor.');
    }
  }

  function mix(obj) {
    if(freePractice&&ext&&obj.gauge) {ext.stir(obj);return;}
    if(obj.sealed||!total(obj)) {options.onFreeNotice('Tria un recipient obert amb líquid.');return;}
    const contents={volume:0,parts:{}};
    for(const layer of obj.layers) {
      contents.volume+=layer.volume;
      for(const [kind,value] of Object.entries(layer.parts)) contents.parts[kind]=(contents.parts[kind]||0)+value;
    }
    obj.layers=[contents];
    updateLiquid(obj);
    animate(obj,'mix',contents);
    log('Poiata','Mescla',obj.name+' · '+amount(contents.volume)+' · '+Object.keys(contents.parts).map(kind=>names[kind]).join(' + ')+'.');
  }

  function animate(obj,type,liquid) {
    motion={obj,type,time:performance.now(),duration:type==='mix'?780:500};
    assignColor(stream.material,liquid.parts);
  }

  function useTarget() {
    const hit=target();
    if(pipetteCycle) return;
    if(hit.pipetteControl) {usePipetteControl(hit.pipetteControl);return;}
    if(freePractice&&held?.kind!=='pipette'&&ext?.use(hit,{shiftKey:keys.has('ShiftLeft')||keys.has('ShiftRight')})) return;
    if(held?.kind==='pipette' && (hit.object?.kind==='vessel'||hit.object===rack||hit.object===tipWaste)) {pipetteOn(hit.object);return;}
    if(hit.tool && invokeStation(hit.tool,hit.station)) return;
    if(!held && rotorSession && hit.tool==='centrifuge') {
      useRotorControl(hit.control?.key || 'lid');
      return;
    }
    if(held) {
      const obj=hit.object;
      if(held===stirrer && obj?.kind==='vessel') {mix(obj);return;}
      put(hit);
      return;
    }
    if(hit.object===rack) {rack.refill();options.onFreeNotice('Caixa nova de puntes estèrils preparada.');return;}
    if(hit.object===tipWaste) {options.onFreeNotice('Clica la boca del contenidor amb la micropipeta a la mà.');return;}
    if(hit.object) {setHeld(hit.object);return;}
    if(hit.tool) options.onFreeTool(hit.tool);
    else options.onFreeNotice('Acosta’t a la poiata i apunta al material.');
  }

  function contentsText(object) {
    const described=freePractice&&ext?.describe(object);
    if(described) return described;
    if(object.kind==='pipette') return object.name+' · '+amount(object.volume);
    if(object.mass!=null&&!object.rotorTube) return object.name.includes(' g')?object.name:object.name+' · '+format(object.mass)+' g';
    if(object.rotorTube) {
      const state=object.fractions?' · '+object.fractions:'';
      return object.name+' · '+format(object.mass)+' g'+state;
    }
    if(object.kind!=='vessel') return object.name;
    return object.name+' · '+amount(total(object))+' / '+amount(object.capacity);
  }
  function instructions(hit) {
    const obj=hit.object;
    const custom=freePractice&&held?.kind!=='pipette'&&ext?.instructions(hit);
    if(custom) return custom;
    if(rotorSession && hit.tool==='centrifuge') {
      return rotorInstruction(hit);
    }
    if(obj?.slot!=null) return held?'Allotjament '+(obj.slot+1)+' ocupat':'Clic · Retira el tub de la posició '+(obj.slot+1);
    if(obj?.installation) return 'Clic · Retira la mostra de l’equip';
    if(hit.station) return 'Clic · '+hit.station.label;
    if(stations[hit.tool]) return 'Fes servir els comandaments del frontal';
    if(hit.pipetteControl) return {increase:'Clic · Augmenta el volum',decrease:'Clic · Redueix el volum',plunger:'Clic · Prem l’èmbol',eject:'Clic · Expulsa la punta'}[hit.pipetteControl];
    if(held?.kind==='pipette') {
      if(obj===rack) return held.tip?'Treu la punta usada abans de muntar la següent':'Clic · Munta punta compatible ('+rack.remaining(held.spec.family)+')';
      if(obj===tipWaste) return 'Clic · Expulsa la punta al contenidor';
      if(obj?.kind==='vessel') return !held.tip?'Munta una punta abans de pipetejar':held.charge?'Clic · Dispensa '+amount(held.charge.volume):'Clic · Aspira '+amount(held.volume);
    }
    if(held===stirrer && obj?.kind==='vessel') return 'Clic · Remena el líquid';
    if(held?.source && held.source===hit.tool) return options.isOpen(hit.tool)?'Clic · Desa el material al prestatge':'Clic · Obre el prestatge';
    if(held) return placement(held,hit)?'Clic · Deixa el material aquí':freePractice&&held.freeOnly?'G · Deixa-ho anar   ·   V · Llança-ho':'Q · Torna el material a la seva posició';
    if(obj===rack) return 'Clic · Reposa les puntes estèrils';
    if(obj===tipWaste) return 'Contenidor de puntes usades';
    if(obj) return 'Clic · Agafa el material';
    if(hit.tool) return 'Clic · '+options.freeToolAction(hit.tool);
    return 'Acosta’t al material per manipular-lo';
  }

  function posePipette(now,hit) {
    const instrument=held;
    const cycle=pipetteCycle;
    let fill=(instrument.charge?.volume??0)/instrument.spec.max;
    let parts=instrument.charge?.parts, press=0;
    const targetVessel=hit.object?.kind==='vessel'&&!hit.object.sealed?hit.object:null;
    const obj=cycle?.obj||targetVessel||(hit.pipetteControl==='plunger'?lastVessel:null);
    if(targetVessel) lastVessel=targetVessel;
    if(obj) {
      const p=cycle?clip((now-cycle.time)/cycle.duration,0,1):0;
      const liquid=cycle?.oldVolume??(obj.kind==='vessel'?total(obj):0);
      const surface=obj.gauge?obj.gauge.levelOf(liquid):.02+(obj.height-.04)*liquid/(obj.capacity||1);
      let level=obj.height+.058;
      if(cycle?.kind==='tip') {
        level=obj.height+.039-.057*Math.sin(Math.PI*p);
      } else if(cycle?.kind==='eject') {
        level=obj.height+.070;
        press=Math.sin(Math.PI*p);
        if(p>.42) tipWaste.animateDrop((p-.42)/.58);
      } else if(cycle) {
        const aspirating=cycle.kind==='aspirate';
        const t=clip((p-(aspirating?.32:.22))/(aspirating?.45:.54),0,1);
        const transfer=t*t*(3-2*t);
        const dip=Math.min(1,p/(aspirating?.30:.20),(1-p)/.11);
        const range=cycle.payload.volume/instrument.spec.max;
        fill=range*(aspirating?transfer:1-transfer);
        parts=cycle.payload.parts;
        press=aspirating?Math.min(1,p/.20)*(1-transfer)*.71:Math.min(1,p/.76,(1-p)/.10);
        const tipDepth=aspirating?Math.max(.018,surface-.012):Math.max(.038,Math.min(obj.height-.025,surface+.045));
        level+=dip*(tipDepth+.033-level);
        if(aspirating) updateLiquid(obj,liquid-cycle.payload.volume*transfer);
        if(!aspirating&&transfer>0) {
          const height=obj.gauge?obj.gauge.levelOf(liquid+cycle.payload.volume*transfer)-surface:(obj.height-.04)*cycle.payload.volume*transfer/obj.capacity;
          liquidPreview.visible=!obj.gauge;
          if(obj.gauge) ext?.redraw(obj,Infinity,{volume:cycle.payload.volume*transfer,parts});
          liquidPreview.position.copy(obj.body.position);
          liquidPreview.position.y+=surface+height*.5;
          liquidPreview.scale.set(obj.r*.91,height,obj.r*.91);
          assignColor(liquidPreview.material,parts);
          if(transfer<1) {
            const gap=Math.max(.006,level-.033-surface-height);
            stream.visible=true;
            stream.position.copy(obj.body.position);
            stream.position.y+=surface+height+gap*.5;
            stream.scale.y=gap;
            assignColor(stream.material,parts);
          }
        }
      }
      point.copy(obj.body.position);
      point.y+=level;
      if(cycle?.pin) {
        point.x+=cycle.pin.position.x;
        point.z+=cycle.pin.position.z;
      }
      instrument.body.rotation.set(0,yaw,0);
    } else {
      const positioning=hit.object===rack||hit.object===tipWaste;
      if(positioning) {
        point.copy(hit.object.body.position);
        point.y+=hit.object.height+.092;
        instrument.body.rotation.set(0,yaw,0);
      } else {
        camera.getWorldDirection(direction);
        point.copy(camera.position).addScaledVector(direction,.68);
        point.x+=Math.cos(yaw)*.29;
        point.z-=Math.sin(yaw)*.29;
        point.y-=.29;
        instrument.body.rotation.set(0,yaw,-.12);
      }
    }
    instrument.body.position.lerp(point,cycle?.kind==='aspirate'?.53:.43);
    instrument.render(fill,press,parts,assignColor,!(cycle?.kind==='eject'&&now-cycle.time>cycle.duration*.42));
  }

  function poseHeld(now,hit) {
    const active=motion&&now-motion.time<motion.duration;
    stream.visible=false;
    if(!held) return;
    if(held.kind==='pipette') {posePipette(now,hit);return;}
    if(freePractice&&ext?.pose(now,hit)) return;
    const p=placement(held,hit);
    const object=hit.object;
    const onTarget=object?.kind==='vessel'&&held===stirrer;
    const pos=held.body.position;
    if(onTarget || (active&&motion.obj!==held)) {
      const obj=active&&motion.obj!==held?motion.obj:object;
      const f=active?(now-motion.time)/motion.duration:0;
      const bob=active?.065*Math.sin(Math.PI*f):0;
      const stir=held===stirrer&&active?.028:0;
      point.copy(obj.body.position);
      point.y+=obj.height-(held===stirrer?.10:.011)-bob;
      point.x+=Math.cos(f*18)*stir;
      point.z+=Math.sin(f*18)*stir;
      held.body.rotation.set(0,0,stir*Math.sin(f*18)*9);
    } else if(held.rotorTube&&hit.control?.key==='well') {
      hit.control.object.getWorldPosition(point);
      point.y+=.115;
      held.body.rotation.set(0,0,0);
    } else if(p) {
      point.y+=.065;
      held.body.rotation.set(0,0,0);
    } else {
      camera.getWorldDirection(direction);
      point.copy(camera.position).addScaledVector(direction,.71);
      point.x+=Math.cos(yaw)*.25;
      point.z-=Math.sin(yaw)*.25;
      point.y-=.40;
      held.body.rotation.set(0,yaw,-.13);
      if(active&&motion.obj===held) held.body.rotation.z+=.25*Math.sin((now-motion.time)/27);
    }
    pos.lerp(point,.43);
  }

  function update(now,dt) {
    stepWalk(dt);
    position.y+=((crouched&&freePractice?.98:1.66)-position.y)*Math.min(1,dt*7);
    if(freePractice) updateCamera();
    stepRotor(now);
    if(pipetteCycle&&now-pipetteCycle.time>=pipetteCycle.duration) {
      tipWaste.animateDrop(-1);
      finishPipette(pipetteCycle);
    }
    room.updateMatrixWorld(true);
    const hover=target();
    poseHeld(now,hover);
    const obj=hover.object;
    const well=held?.rotorTube&&hover.control?.key==='well'?hover.control.object:null;
    const where=well ? well.getWorldPosition(point) : held&&placement(held,hover);
    outline.visible=Boolean((obj&&obj!==held)||where);
    if(outline.visible) {
      if(obj?.slot!=null) obj.body.getWorldPosition(outline.position);
      else outline.position.copy(obj?obj.rest:where);
      outline.position.y+=.009;
      outline.scale.setScalar(well ? .069 : obj ? obj.r*1.38 : held.r*1.28);
    }
    const itemText = obj ? contentsText(obj) : hover.tool ? options.freeToolName(hover.tool) : '';
    const action = instructions(hover);
    const isPipette=held?.kind==='pipette';
    const inHand=held ? (isPipette?contentsText(held)+(held.charge?' · '+amount(held.charge.volume)+' a la punta':held.tip?(held.tip.source?' · Punta usada':' · Punta nova'):' · Sense punta'):contentsText(held)) : '';
    ext?.update(now,dt,hover);
    const plus=freePractice&&ext?ext.hud():null;
    const hud=JSON.stringify([itemText,action,inHand,isPipette,held?.kind==='vessel',pipetteCycle?.kind,plus]);
    if(hud!==previousHUD) {
      previousHUD=hud;
      options.onFreeHUD({item:itemText,action,hand:inHand,pipette:isPipette,mix:held?.kind==='vessel'&&!held.sealed,plus});
    }
    return camera;
  }

  function setActive(active, autonomous=false) {
    freePractice=active&&autonomous;crouched=false;
    if(freePractice) setRotorTask({type:'rotor-run',practice:0});
    else if(rotorSession?.practice===0) setRotorTask(null);
    enabled=active;
    world.visible=active;
    if(!freePractice&&held?.freeOnly) release();
    layoutKit(freePractice);
    ext?.setActive(freePractice);
    keys.clear();touchKeys.clear();drag=null;
    if(!active) {
      cancelPipette();
      release();
      if(document.pointerLockElement===canvas) document.exitPointerLock();
    } else {
      aim.set(0,0);
      updateCamera();
    }
  }

  function cancelPipette() {
    if(!pipetteCycle) return;
    if(pipetteCycle.kind==='aspirate') updateLiquid(pipetteCycle.obj);
    pipetteCycle=null;
    tipWaste.animateDrop(-1);
    liquidPreview.visible=false;
    stream.visible=false;
  }

  function adjustVolume(delta,coarse=false) {
    if(held?.kind!=='pipette'||pipetteCycle) return;
    if(held.charge) {options.onFreeNotice('Dispensa el líquid abans de canviar el volum.');return;}
    const {min,max,step}=held.spec;
    held.volume=clip(Math.round((held.volume+step*delta*(coarse?10:1))*100)/100,min,max);
    options.onPipetteSound?.('adjust');
  }
  function inspectMix() {
    if(held?.kind==='vessel'&&!held.sealed) mix(held);
  }
  const keySet=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','KeyE','KeyF','KeyQ','KeyR','KeyT','KeyN','KeyC','KeyG','KeyV','KeyZ','KeyX','Minus','Equal']);
  window.addEventListener('keydown',e=>{
    if(!enabled || !keySet.has(e.code) || e.altKey || e.ctrlKey || e.metaKey || e.target.closest('input,textarea,select,dialog') || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    keys.add(e.code);
    if(e.repeat) return;
    press(e.code,e);
  });
  // Mateixa acció per al teclat i per als botons de la pantalla.
  function press(code,e={}) {
    if(!enabled) return;
    if(freePractice&&['KeyC','KeyR','KeyF','KeyG','KeyV','KeyZ'].includes(code)&&held?.kind!=='pipette'&&ext?.key(code,e)) return;
    if(freePractice&&code==='KeyX') {crouched=!crouched;return;}
    if(code==='KeyE') useTarget();
    if(code==='KeyF'&&held?.kind==='pipette') usePipetteControl('eject');
    if(code==='KeyQ') release();
    if(code==='KeyR') inspectMix();
    if(code==='KeyT'||code==='KeyN') options.onFreeShortcut?.(code);
    if(code==='Equal'||code==='Minus') {
      const up=code==='Equal';
      if(freePractice&&held&&held.kind!=='pipette'&&ext?.wheel({deltaY:up?-1:1,shiftKey:e.shiftKey})) return;
      adjustVolume(up?1:-1,e.shiftKey);
    }
  }
  window.addEventListener('keyup', e=>{keys.delete(e.code);if(freePractice) ext?.keyUp?.(e.code);});
  window.addEventListener('blur',()=>{keys.clear();touchKeys.clear();drag=null;});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){keys.clear();touchKeys.clear();drag=null;}});
  function pointerDown(e) {
    if(!enabled) return false;
    if(e.button!==0&&e.button!==2) return true;
    canvas.focus({preventScroll:true});
    setAim(e);
    canvas.setPointerCapture(e.pointerId);
    const hit=target();
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,kind:e.button===2?'look':hit.object&&!held&&hit.object!==rack&&hit.object!==tipWaste&&!hit.object.freeOnly?'grab':(!held&&!hit.object&&!hit.tool?'look':'use'),move:false,object:hit.object};
    return true;
  }
  function pointerMove(e) {
    if(!enabled) return false;
    setAim(e);
    if(document.pointerLockElement===canvas) {turn(e.movementX,e.movementY);return true;}
    if(!drag||drag.id!==e.pointerId) return true;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.move&&Math.abs(dx)+Math.abs(dy)<5) return true;
    if(!drag.move&&drag.kind==='grab') setHeld(drag.object);
    drag.move=true;
    if(drag.kind==='look') turn(dx,dy);
    drag.x=e.clientX;drag.y=e.clientY;
    return true;
  }
  function pointerUp(e) {
    if(!enabled) return false;
    if(!drag||drag.id!==e.pointerId) return true;
    const old=drag;
    drag=null;
    if(e.type==='pointercancel') {if(old.move&&old.kind==='grab') release();return true;}
    setAim(e);
    const hit=target();
    if(old.kind==='grab'&&old.move&&held?.kind==='pipette'&&(hit.object===rack||hit.object===tipWaste||hit.object?.kind==='vessel')) pipetteOn(hit.object);
    else if(old.kind==='grab'&&old.move&&held && hit.station) invokeStation(hit.tool,hit.station);
    else if(old.kind==='grab'&&old.move&&held && (placement(held,hit)||(held.rotorTube&&hit.control?.key==='well'))) put(hit);
    else if(!old.move&&e.button===0) useTarget();
    return true;
  }
  function lock() {
    if(!canvas.requestPointerLock) {options.onFreeNotice('Arrossega amb el botó dret per mirar al teu voltant.');return;}
    try {canvas.requestPointerLock()?.catch(()=>options.onFreeNotice('Arrossega amb el botó dret per mirar al teu voltant.'));}
    catch {options.onFreeNotice('Arrossega amb el botó dret per mirar al teu voltant.');}
  }
  document.addEventListener('pointerlockchange',()=>{aim.set(0,0);drag=null;options.onFreeLock(document.pointerLockElement===canvas);});

  function resetRotorTube(tube) {
    world.add(tube.body);
    tube.body.position.copy(tube.rest);
    tube.body.rotation.set(0,0,0);
    tube.body.scale.setScalar(1);
    tube.slot=null;
    tube.insertionTime=null;
    tube.fractions='';
  }

  function setRotorTask(task) {
    const active=task?.type==='rotor-load'||task?.type==='rotor-run';
    if(active && rotorSession?.practice===task.practice) return;
    if(!active && !rotorSession) return;
    if(held?.rotorTube) release();
    centrifuge3D.stop();
    rotorSession=active?{practice:task.practice,slots:Array(8).fill(null),rpm:2000,minutes:10,cycle:null,balanceReported:false,readout:null,status:null}:null;
    for(const [i,tube] of rotorTubes.entries()) {
      tube.rest.copy(tube.home);
      resetRotorTube(tube);
      const sample=['Sang simulada','Orina simulada'][i];
      tube.body.visible=active&&(i<2||task.practice===28);
      tube.name='Tub '+['A','B','C'][i]+' · '+(task?.practice===9&&sample?sample:'Aigua');
      tube.layers=[pure(task?.practice===9?(i===0?'red':'plasma'):'water',i<2?10000:7800)];
      updateLiquid(tube);
    }
    options.onRotorDoor(false);
    refreshRotorScreen();
  }

  function rotorBalanceError() {
    const occupied=rotorSession.slots.filter(Boolean);
    if(occupied.length!==2) return 'Carrega dos tubs.';
    const [a,b]=occupied;
    if(b.slot-a.slot!==4) return 'Recol·loca un tub a l’allotjament oposat.';
    if(Math.abs(a.mass-b.mass)>=.05) {
      return 'Les masses són diferents ('+format(a.mass)+' g i '+format(b.mass)+' g). Fes servir dos tubs de massa igual.';
    }
    return '';
  }

  function refreshRotorScreen(text,status) {
    if(!rotorSession) {
      centrifuge3D.setScreen('EN REPÒS');
      centrifuge3D.setStatus?.('idle');
      return;
    }
    const r=rotorSession;
    const readout=text || format(r.rpm)+' RPM   ·   '+r.minutes+' MIN';
    const nextStatus=status || (r.finished?'complete':options.isOpen('centrifuge')?'open':rotorBalanceError()?'idle':'ready');
    if(readout!==r.readout) {
      r.readout=readout;
      centrifuge3D.setScreen(readout);
    }
    if(nextStatus!==r.status) {
      r.status=nextStatus;
      centrifuge3D.setStatus?.(nextStatus);
    }
  }

  function insertTube(slot) {
    if(!options.isOpen('centrifuge')) {options.onFreeNotice('Obre la tapa abans de carregar el rotor.');return;}
    if(rotorSession.slots[slot]) {options.onFreeNotice('Aquest allotjament ja té un tub.');return;}
    if(rotorSession.slots.filter(Boolean).length===2) {
      options.onFreeNotice('Retira un tub abans de substituir-lo.');
      return;
    }
    const tube=held;
    const well=centrifuge3D.wells[slot];
    centrifuge3D.rotor.add(tube.body);
    tube.body.position.copy(well.position);
    tube.body.position.y+=.087;
    tube.body.rotation.set(0,0,0);
    tube.body.scale.setScalar(tube.rotorScale||.55);
    tube.slot=slot;
    tube.insertionTime=performance.now();
    rotorSession.slots[slot]=tube;
    setHeld(null);
    const count=rotorSession.slots.filter(Boolean).length;
    if(count===1) {
      refreshRotorScreen(null,'open');
      options.onFreeNotice('Tub a la posició '+(slot+1)+'. Posa un tub de la mateixa massa a la posició '+((slot+4)%8+1)+'.');
      return;
    }
    const failure=rotorBalanceError();
    if(failure) {
      refreshRotorScreen(null,'error');
      options.onFreeNotice('Rotor desequilibrat. '+failure);
      return;
    }
    refreshRotorScreen(null,'ready');
    options.onFreeNotice('Rotor equilibrat · dos tubs de '+format(tube.mass)+' g en posicions oposades.');
    if(guide?.type==='rotor-load'&&!rotorSession.balanceReported) {
      rotorSession.balanceReported=true;
      options.onRotorResult({action:'load'});
    }
  }

  function rotorInstruction({control}) {
    const key=control?.key||'lid';
    const open=options.isOpen('centrifuge');
    if(rotorSession.cycle) return (rotorSession.status==='braking'?'Frenada':'Gir en curs')+' · tapa bloquejada';
    if(key==='well') return held?.rotorTube?'Clic · Col·loca el tub a la posició '+(control.slot+1):'Allotjament '+(control.slot+1)+' · Agafa un tub';
    if(key==='rpm-down'||key==='rpm-up') return 'Clic · '+(key==='rpm-up'?'+':'−')+'250 rpm';
    if(key==='min-down'||key==='min-up') return 'Clic · '+(key==='min-up'?'+':'−')+'1 min';
    if(key==='start') return 'Clic · Inicia el cicle';
    return 'Clic · '+(open?'Tanca':'Obre')+' la tapa';
  }

  function useRotorControl(key) {
    const r=rotorSession;
    if(r.cycle) {options.onFreeNotice('Cicle en curs. La tapa i els controls estan bloquejats.');return;}
    if(key==='well') {options.onFreeNotice('Agafa un tub de la poiata abans de carregar un allotjament.');return;}
    if(key==='lid') {
      const open=!options.isOpen('centrifuge');
      options.onRotorDoor(open);
      refreshRotorScreen(r.finished?'FI · 0 RPM · 00:00':null,r.finished?'complete':open?'open':rotorBalanceError()?'idle':'ready');
      return;
    }
    if(r.finished && !freePractice) {options.onFreeNotice('El cicle ja ha acabat.');return;}
    if(key.startsWith('rpm-')) {
      r.rpm=clip(r.rpm+(key==='rpm-up'?250:-250),250,5000);
      refreshRotorScreen();
      return;
    }
    if(key.startsWith('min-')) {
      r.minutes=clip(r.minutes+(key==='min-up'?1:-1),1,60);
      refreshRotorScreen();
      return;
    }
    if(!freePractice && guide?.type!=='rotor-run') {options.onFreeNotice('Completa l’equilibratge i passa al pas següent.');return;}
    if(options.isOpen('centrifuge') || !centrifuge3D.isLidShut()) {options.onFreeNotice('Tanca la tapa abans de prémer START.');return;}
    const failure=rotorBalanceError();
    if(failure) {
      refreshRotorScreen(null,'error');
      options.onFreeNotice('Rotor desequilibrat. '+failure);
      return;
    }
    if(guide?.requiredRPM && (r.rpm!==guide.requiredRPM || r.minutes!==guide.requiredMinutes)) {
      options.onFreeNotice('Ajusta el programa a '+format(guide.requiredRPM)+' rpm i '+guide.requiredMinutes+' min.');
      return;
    }
    r.finished=false;
    r.cycle={start:performance.now(),acceleration:420+r.rpm*.22,hold:1250+r.minutes*95,braking:580+r.rpm*.20,lastReadout:-Infinity};
    showRotorProgress('accelerating',0,r.minutes*60);
  }

  function showRotorProgress(status,rpm,seconds) {
    const prefix={accelerating:'ACC',running:'RUN',braking:'FRE',complete:'FI'}[status];
    const time=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
    refreshRotorScreen(prefix+' · '+format(rpm)+' RPM · '+time,status);
  }

  function settleRotorTubes(r,now) {
    for(const tube of r.slots) {
      if(tube?.insertionTime==null) continue;
      const progress=clip((now-tube.insertionTime)/200,0,1);
      const remaining=1-progress;
      tube.body.position.y=centrifuge3D.wells[tube.slot].position.y-.027-(tube.rotorLift||0)+.114*remaining*remaining;
      if(progress===1) tube.insertionTime=null;
    }
  }

  function separateTrainingSamples(r) {
    ext?.afterSpin(r);
    if(r.practice!==9) return;
    const [blood,urine]=rotorTubes;
    blood.layers=[pure('packedCells',4300),pure('buffyCoat',200),pure('plasma',5500)];
    blood.fractions='Plasma, capa leucocitària i sediment';
    urine.layers=[pure('sediment',500),pure('supernatant',9500)];
    urine.fractions='Sobrenedant i sediment';
    updateLiquid(blood);
    updateLiquid(urine);
  }

  function stepRotor(now) {
    const r=rotorSession;
    if(!r) return;
    settleRotorTubes(r,now);
    const cycle=r.cycle;
    if(!cycle) return;
    const elapsed=Math.max(0,now-cycle.start);
    const {acceleration,hold,braking}=cycle;
    const steady=Math.min(Math.max(0,elapsed-acceleration),hold);
    const speeding=clip(elapsed/acceleration,0,1);
    const slowing=clip((elapsed-acceleration-hold)/braking,0,1);
    const ease=t=>t*t*(3-2*t);
    const integral=t=>t*t*t*(1-t/2);
    const rpm=r.rpm*(ease(speeding)-ease(slowing));
    const spinTime=acceleration*integral(speeding)+steady+braking*(slowing-integral(slowing));
    // Slow the visible rotation enough to avoid strobing at high speeds.
    centrifuge3D.turn(elapsed,rpm,spinTime*r.rpm*.000009);
    if(slowing<1) {
      if(now-cycle.lastReadout>=135) {
        cycle.lastReadout=now;
        const status=elapsed<acceleration?'accelerating':elapsed<acceleration+hold?'running':'braking';
        showRotorProgress(status,Math.round(rpm),Math.ceil(r.minutes*60*(1-steady/hold)));
      }
      return;
    }
    r.cycle=null;
    r.finished=true;
    showRotorProgress('complete',0,0);
    separateTrainingSamples(r);
    options.onFreeNotice(r.practice===9?'Cicle complet. Obre la tapa i inspecciona el sobrenedant i el sediment.':'Cicle complet. Ja pots obrir la tapa.');
    options.onRotorResult({action:'run',rpm:r.rpm,minutes:r.minutes});
  }

  function goTo(id) {
    const target = samples.find(o=>o.id===id);
    const transfer = id==='transfer' || id==='transfer-2';
    const anchor = transfer ? new T.Vector3(id==='transfer'?.69:2.48,.96,.94) : target?.rest || tools[id]?.position;
    if(!anchor) return;
    const offsets = (stations[id]||target?.kind==='pipette'||id==='tip-waste') ? [[0,1.32],[.56,1.32],[-.56,1.32],[0,1.68],[0,2.14],[1.32,0],[-1.32,0],[0,-1.32]] :
      (transfer?[1.68,1.98,1.32]:[1.32,1.68,1.98]).flatMap(d=>[[0,d],[d,0],[-d,0],[0,-d],[d*.7,d*.7],[-d*.7,d*.7]]);
    // El maniquí té els comandaments al frontal (+z): mira'ls des de davant en lloc de quedar darrere del model.
    // La cabina té el tauler (FLUX, LLUM, UV, NETEJA) a dalt: cal recular perquè hi càpiguen el tauler i la zona de treball.
    const views={
      mannequin:{at:new T.Vector3(.34,.06,.52),near:[[0,.95],[0,.8],[0,.68],[.45,.8],[-.45,.8]],eye:1.62,look:.12},
      hood:{at:new T.Vector3(0,.55,.6),near:[[0,1.3],[0,1.15],[0,1.0]],eye:1.78,look:-.05,shift:-.3}
    };
    if(views[id]) {
      const view=views[id];
      const front=tools[id].position.clone().add(view.at);
      const near=view.near.find(([x,z])=>!blocked(front.x+x,front.z+z));
      if(near) {
        position.set(front.x+near[0],view.eye,front.z+near[1]);
        yaw=Math.atan2(-(front.x-position.x),-(front.z-position.z));
        pitch=Math.atan2(front.y+view.look-position.y,Math.hypot(front.x-position.x,front.z-position.z));
        // shift: desplaza la cámara sin girarla para que los mandos queden a la derecha del panel de guía.
        if(view.shift&&!blocked(position.x+view.shift*Math.cos(yaw),position.z-view.shift*Math.sin(yaw))) {position.x+=view.shift*Math.cos(yaw);position.z-=view.shift*Math.sin(yaw);}
        aim.set(0,0);
        updateCamera();
        return;
      }
    }
    const offset=offsets.find(([x,z])=>!blocked(anchor.x+x,anchor.z+z));
    if(!offset) return;
    position.set(anchor.x+offset[0],id==='centrifuge'&&rotorSession?2.03:stations[id]?1.80:1.66,anchor.z+offset[1]);
    const dx=anchor.x-position.x, dz=anchor.z-position.z;
    yaw=Math.atan2(-dx,-dz);
    pitch=Math.atan2((transfer?.30:target?.height??tools[id].userData.head)*.55+anchor.y-position.y,Math.hypot(dx,dz));
    // pH-metro: los vasos de patrón y muestra están a su izquierda; la cámara se desplaza sin girar para que entren en la vista.
    const side={ph:-.35}[id];
    if(side&&!blocked(position.x+side*Math.cos(yaw),position.z-side*Math.sin(yaw))) {position.x+=side*Math.cos(yaw);position.z-=side*Math.sin(yaw);}
    aim.set(0,0);
    updateCamera();
  }

  function setGuide(task) {
    if((guide?.key??null)===(task?.key??null)) return;
    const newTransfer=task?.type==='transfer'&&task.protocolKey!==guide?.protocolKey;
    if(pipetteCycle?.obj.guideOnly&&(newTransfer||task?.type!=='transfer')) cancelPipette();
    if(held?.guideOnly) release();
    guide=task;
    setRotorTask(task || (freePractice ? {type:'rotor-run',practice:0} : null));
    if(newTransfer) {
      // Each guided procedure starts with a fresh aliquot and its own receiver.
      guidedSource.name=task.sourceName;
      guidedTarget.name=task.targetName;
      for(const o of transferVessels) {
        o.rest.copy(o.home);
        o.body.position.copy(o.home);
        o.layers=o===guidedSource?[pure(task.liquid,Math.min(o.capacity,Math.max(12000,task.volume*2)))]:o===secondSource?[pure('plasma',22000)]:[];
        if(o===guidedSource&&task.dilution?.sourceParts) {
          const parts=task.dilution.sourceParts;
          o.layers=[{volume:Object.values(parts).reduce((sum,value)=>sum+value,0),parts:{...parts}}];
        }
        if(o===guidedTarget&&task.dilution) o.layers=[pure('water',task.dilution.diluent)];
        updateLiquid(o);
      }
    }
    const transfer=task?.type==='transfer';
    guidedSource.body.visible=guidedTarget.body.visible=transfer;
    secondSource.body.visible=secondTarget.body.visible=transfer&&task.twoSamples;
    if(task?.type==='collect' && !options.isOpen('fridge')) {
      const tube=samples.find(o=>o.id==='edta');
      if(held!==tube) {
        tube.rest.copy(tube.home);
        tube.body.position.copy(tube.home);
      }
    }
  }

  transferVessels.forEach(obj=>{obj.body.visible=false;});
  // Mode lliure realista: material nou, accions entre objectes, mans i EPI (free-actions.js).
  ext=window.extendFreeLab?.({T,world,room,camera,canvas,tools,worktops,obstacles,options,samples,item,putLabel,log,setHeld,release,target,invokeStation,
    aimRay:()=>{ray.setFromCamera(aim,camera);return ray.ray;},
    state:{get held(){return held;},get yaw(){return yaw;},get pitch(){return pitch;},get position(){return position;},get free(){return freePractice;},
      get shift(){return keys.has('ShiftLeft')||keys.has('ShiftRight');},get busy(){return Boolean(pipetteCycle);}}})||null;
  if(ext) ext.setActive(false);
  standardPose();
  return {camera,active:()=>enabled,setActive,step:update,home:standardPose,lock,release,mix:inspectMix,adjustVolume,goTo,setGuide,
    ejectTip:()=>usePipetteControl('eject'),
    heldId:()=>held?.id,
    crouch:value=>{crouched=value??!crouched;return crouched;},
    installed:id=>Boolean(samples.find(o=>o.id===id)?.installation),
    heldInfo:()=>held&&{id:held.id,volume:held.volume,charge:held.charge,tip:Boolean(held.tip)},
    pad(code,pressed){if(pressed)touchKeys.add(code);else touchKeys.delete(code);},
    pointerDown,pointerMove,pointerUp,
    wheel(e){if(!enabled)return false;if(freePractice&&held?.kind!=='pipette'&&ext?.wheel(e))return true;adjustVolume(e.deltaY>0?-1:1,e.shiftKey);return true;},
    plus:()=>ext?.api,
    press,
    // Alguna cosa es mou a l'escena (per decidir quan cal refer ombres i oclusió).
    busy:()=>Boolean(pipetteCycle||rotorSession?.cycle||(motion&&performance.now()-motion.time<motion.duration+300)||ext?.busy?.()||performance.now()-touched<1200),
    rotorTest:{load:slot=>insertTube(slot),control:key=>useRotorControl(key),skip(){if(rotorSession?.cycle)rotorSession.cycle.start-=1e8;},state:()=>rotorSession&&{slots:rotorSession.slots.map(t=>t?.id||null),rpm:rotorSession.rpm,minutes:rotorSession.minutes,running:Boolean(rotorSession.cycle),finished:Boolean(rotorSession.finished)}},
    setSensitivity(value){sensitivity=value;},
    view(x,y,z,turnY,turnX){position.set(x,y,z);yaw=turnY;pitch=turnX;aim.set(0,0);updateCamera();},
    pose:()=>({x:position.x,y:position.y,z:position.z,yaw,pitch})
  };
};
