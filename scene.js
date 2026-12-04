window.createLaboratory = (canvas, options = {}) => {
  const T = window.THREE;
  // Calidad de imagen: ?calidad=normal|alta|4k o localStorage «lab3d-calidad». «4k» dibuja a 3840 px de ancho aunque la ventana sea menor.
  const quality=(()=>{let q='';try{q=new URLSearchParams(location.search).get('calidad')||localStorage.getItem('lab3d-calidad')||'';}catch{}return ['normal','alta','4k'].includes(q)?q:'alta';})();
  // Ajustos fins del mode lliure («lab3d-ajustos»): nivell, escala de resolució, ombres, oclusió, límit de fps i ajust automàtic.
  const LEVELS={
    baixa:{ratio:.7,cap:1,shadow:1024,ao:false,fps:60,shadowEvery:3},
    mitjana:{ratio:1,cap:1.25,shadow:2048,ao:false,fps:60,shadowEvery:2},
    alta:{ratio:1,cap:2,shadow:4096,ao:true,post:true,fps:60,shadowEvery:1},
    ultra:{ratio:1.5,cap:3,shadow:4096,ao:true,post:true,fps:60,shadowEvery:1},
    '4k':{ratio:0,cap:3.2,shadow:4096,ao:true,post:true,fps:60,shadowEvery:1}
  };
  const cfg=(()=>{
    let saved={};try{if(!new URLSearchParams(location.search).get('calidad'))saved=JSON.parse(localStorage.getItem('lab3d-ajustos')||'{}');}catch{}
    const level=LEVELS[saved.level]?saved.level:{normal:'mitjana',alta:'alta','4k':'4k'}[quality];
    return {level,scale:1,auto:true,fov:67,sens:1,...LEVELS[level],...saved,level};
  })();
  let autoScale=1;
  const pixelRatio=()=>{
    const base=cfg.level==='4k'?Math.max(devicePixelRatio,3840/Math.max(1,canvas.clientWidth)):devicePixelRatio*cfg.ratio;
    return Math.max(.4,Math.min(cfg.cap,base)*cfg.scale*autoScale);
  };
  const renderer = new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(pixelRatio());
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = T.SRGBColorSpace;
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  const room = new T.Scene();
  // Fondo de estudio: degradado suave (más claro en el centro) en lugar de un color plano.
  room.background = (()=>{
    const c=document.createElement('canvas');c.width=16;c.height=512;
    const g=c.getContext('2d'),grad=g.createLinearGradient(0,0,0,512);
    grad.addColorStop(0,'#c9d6d6');grad.addColorStop(.55,'#e6eeec');grad.addColorStop(1,'#cfd9d7');
    g.fillStyle=grad;g.fillRect(0,0,16,512);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
  })();
  const camera = new T.OrthographicCamera(-1,1,1,-1,.1,100);
  // Luz de laboratorio: cielo frío de fluorescentes, rebote cálido del suelo, luz principal suave y relleno de la ventana.
  const ambient = new T.HemisphereLight(0xeef4ff,0xa89c86,.62);
  const sun = new T.DirectionalLight(0xfff1dc,2.35);
  sun.position.set(-4.8,10,5.4); sun.castShadow = true;
  Object.assign(sun.shadow.camera,{left:-8.2,right:8.2,top:8.2,bottom:-8.2,near:.5,far:30});
  const shadowSize = cfg.shadow||2048;
  sun.castShadow = cfg.shadow>0;
  sun.shadow.mapSize.set(shadowSize,shadowSize); sun.shadow.normalBias = .012; sun.shadow.bias = -.00008; sun.shadow.radius = 3;
  const windowLight = new T.DirectionalLight(0xc9e6ff,.62);
  windowLight.position.set(1,5,-7);
  const fill = new T.DirectionalLight(0xffeedd,.28);
  fill.position.set(6,4,6);
  room.add(ambient,sun,windowLight,fill);
  const ceilingLights=[];
  for(const x of [-4.25,0,4.25]) for(const z of [-1.8,1.75]) {
    const light=new T.SpotLight(0xf3f7ff,4,7.5,1.25,1,2);
    light.position.set(x,2.86,z);light.target.position.set(x,0,z);
    room.add(light,light.target);ceilingLights.push(light);
  }
  // Amb llum dels fluorescents de veritat, l'ambient pla i el «sol» s'abaixen: més contrast i ombres més creïbles.
  const lightingFor=rich=>{
    ceilingLights.forEach(light=>{light.visible=rich;});room.userData.lights={ceilingLights,ambient,sun,fill,windowLight};
    ambient.intensity=rich?.36:.62;sun.intensity=rich?1.85:2.35;fill.intensity=rich?.2:.28;
  };
  const audio = window.createLabAudio();

  function buildReflections() {
    const probe=new T.Scene();
    probe.background=new T.Color(0x56666c);
    const panels=[];
    const lightRows=[];
    // Luminarias del techo en rejilla: dan los reflejos alargados típicos de un laboratorio.
    for(let x=-4.5;x<=4.5;x+=3) for(const z of [-2.2,0,2.2]) lightRows.push([[x,4.2,z],1.3,.42,0xf7fbff,5.2]);
    for(const entry of [
      [[0,2.6,-6],8,2.6,0xd6ecff,3.2],
      [[-6,2.2,0],5,2.4,0xb8c9c9,.9],
      [[6,2.2,0],5,2.4,0xc7d2cf,.9],
      [[0,2.2,6],8,2.4,0xc5cfcc,.8],
      [[0,-2.4,0],10,8,0x9d927f,.55],
      [[3,1.1,3],2,2.2,0xf5dfc2,1.4],
      ...lightRows
    ]) {
      const [position,width,height,color,intensity]=entry;
      const geometry=new T.PlaneGeometry(width,height);
      const material=new T.MeshBasicMaterial({color,toneMapped:false});
      material.color.multiplyScalar(intensity);
      const panel=new T.Mesh(geometry,material);
      panel.position.set(...position);panel.lookAt(0,0,0);
      probe.add(panel);
      panels.push(panel);
    }
    const generator=new T.PMREMGenerator(renderer);
    try {
      room.environment=generator.fromScene(probe,.04,.1,22).texture;
    } catch (error) {
      console.warn('Reflexos del laboratori no disponibles.',error);
    } finally {
      generator.dispose();
      panels.forEach(panel=>{panel.geometry.dispose();panel.material.dispose();});
    }
  }
  const material = (color,props={}) => new T.MeshPhysicalMaterial({color,roughness:.5,...props});
  const m = {
    wall:material(0xd3e0de), side:material(0xc3d6d3), floor:material(0xc6d4d0), line:material(0xa6bbb7),
    teal:material(0x2a5f63,{roughness:.42,clearcoat:.35,clearcoatRoughness:.3}), panel:material(0x33696c,{roughness:.42,clearcoat:.35,clearcoatRoughness:.3}), dark:material(0x26373a),
    steel:material(0xb4c4c6,{roughness:.24,metalness:.92}), white:material(0xf3f2ea,{roughness:.36,clearcoat:.4,clearcoatRoughness:.28}),
    blue:material(0x347993,{roughness:.34,clearcoat:.5,clearcoatRoughness:.2}), cyan:material(0xa1d3d5,{roughness:.3,clearcoat:.5}), red:material(0xcb5a65,{roughness:.34,clearcoat:.5}), purple:material(0x80528d,{roughness:.34,clearcoat:.5}), amber:material(0xd38937,{roughness:.34,clearcoat:.5}),
    green:material(0x4aa696,{roughness:.34,clearcoat:.5}), glass:material(0xdff7f5,{transparent:true,opacity:.2,depthWrite:false,roughness:.03,ior:1.5,clearcoat:1,clearcoatRoughness:.02,specularIntensity:1,envMapIntensity:2.4,side:T.DoubleSide}),
    skin:material(0xd99f86,{roughness:.62,sheen:.4,sheenColor:new T.Color(0xffd2c0),sheenRoughness:.6}), bright:material(0xa7ddc9,{emissive:0x427b6f,emissiveIntensity:.8})
  };
  const grp = (parent,x=0,y=0,z=0) => {
    const g = new T.Group(); g.position.set(x,y,z);parent.add(g);return g;
  };
  const mesh = (g,geo,mat,x,y,z,shade=true) => {
    const o = new T.Mesh(geo,mat);o.position.set(x,y,z);g.add(o);o.castShadow=shade&&!mat.transparent;o.receiveShadow=!mat.transparent;return o;
  };
  // Cajas con los cantos redondeados (radio de pocos mm): el borde atrapa la luz como una pieza fabricada de verdad.
  const boxCache=new Map();
  function roundedBox(w,h,d) {
    const r=Math.min(.012,Math.min(w,h,d)*.2);
    if(r<.002) return new T.BoxGeometry(w,h,d);
    const key=w.toFixed(4)+','+h.toFixed(4)+','+d.toFixed(4);
    if(boxCache.has(key)) return boxCache.get(key);
    const g=new T.BoxGeometry(w,h,d,3,3,3),pos=g.attributes.position,nor=g.attributes.normal,uv=g.attributes.uv;
    const half=[w/2,h/2,d/2],p=new T.Vector3(),inner=new T.Vector3(),n=new T.Vector3();
    // Ejes que recorren u y v en cada cara de BoxGeometry (px,nx,py,ny,pz,nz).
    const faceAxes=[[2,1],[2,1],[0,2],[0,2],[0,1],[0,1]];
    const remapUv=(t,size)=>t<1e-4||t>1-1e-4?t:t<.5?r/size:1-r/size;
    for(let i=0;i<pos.count;i++) {
      const c=[pos.getX(i),pos.getY(i),pos.getZ(i)];
      for(let a=0;a<3;a++) if(Math.abs(c[a])<half[a]-1e-6) c[a]=Math.sign(c[a])*(half[a]-r);
      p.set(...c);
      inner.set(...c.map((v,a)=>Math.max(-half[a]+r,Math.min(half[a]-r,v))));
      n.subVectors(p,inner);
      if(n.lengthSq()>1e-12) {n.normalize();p.copy(inner).addScaledVector(n,r);nor.setXYZ(i,n.x,n.y,n.z);}
      pos.setXYZ(i,p.x,p.y,p.z);
      const [au,av]=faceAxes[Math.floor(i/16)];
      uv.setXY(i,remapUv(uv.getX(i),half[au]*2),remapUv(uv.getY(i),half[av]*2));
    }
    g.computeBoundingBox();g.computeBoundingSphere();
    boxCache.set(key,g);
    return g;
  }
  const box = (g,x,y,z,w,h,d,mat,shade) => mesh(g,roundedBox(w,h,d),mat,x,y,z,shade);
  const cyl = (g,x,y,z,r,h,mat,base=r) => mesh(g,new T.CylinderGeometry(r,base,h,Math.max(r,base)>.05?48:Math.max(r,base)>.02?32:20),mat,x,y,z);
  const orb = (g,x,y,z,sx,sy,sz,mat) => {const o=mesh(g,new T.SphereGeometry(1,40,28),mat,x,y,z);o.scale.set(sx,sy,sz);return o;};
  const dial = (g,x,y,z,r,d,mat) => {const o=cyl(g,x,y,z,r,d,mat);o.rotation.x=Math.PI/2;return o;};
  function rod(g,a,b,r,mat) {
    const p=new T.Vector3(...a),d=new T.Vector3(...b).sub(p);
    const o=cyl(g,...p.addScaledVector(d,.5).toArray(),r,d.length(),mat);
    o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());
    return o;
  }
  const tools={},hinges={},screens={};
  function tool(id,x,y,z,head=.5) {const g=grp(room,x,y,z);g.userData.tool=id;g.userData.head=head;tools[id]=g;return g;}
  function sign(g,label,x,y,z,w,h,screen,fontSize=74) {
    const c=document.createElement('canvas');c.width=512;c.height=128;
    const ctx=c.getContext('2d');
    const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;
    const paint=text=>{
      ctx.fillStyle=screen?'#142e2b':'#235658';ctx.fillRect(0,0,512,128);
      ctx.fillStyle=screen?'#adf7d1':'#eefbf6';ctx.font='bold '+fontSize+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText((window.labT||String)(text),256,64,465);texture.needsUpdate=true;
    };
    paint(label);
    mesh(g,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:texture,toneMapped:false}),x,y,z,false);
    return paint;
  }
  const palette=[m.blue,m.green,m.purple,m.amber,m.red,m.cyan];
  const bottleOutline=new T.LatheGeometry([
    [0,0],[.093,0],[.108,.014],[.111,.044],[.108,.231],[.103,.263],[.091,.284],
    [.071,.301],[.057,.314],[.057,.337],[0,.337]
  ].map(([x,y])=>new T.Vector2(x,y)),28);
  const specimenLabels=new Map();
  const capTexture=(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=256;canvas.height=64;
    const c=canvas.getContext('2d');
    c.fillStyle='#f0f3f2';c.fillRect(0,0,256,64);
    for(let i=0;i<256;i+=8){
      c.fillStyle='#d3dbd9';c.fillRect(i,0,2,64);
      c.fillStyle='#fafdfb';c.fillRect(i+2,0,2,64);
    }
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
    return texture;
  })();
  const bottleCap=new T.MeshPhysicalMaterial({color:0xffffff,map:capTexture,roughness:.48,clearcoat:.22});
  function bottleLabel(index) {
    if(specimenLabels.has(index))return specimenLabels.get(index);
    const canvas=document.createElement('canvas');
    canvas.width=256;canvas.height=140;
    const c=canvas.getContext('2d');
    c.fillStyle='#f0eee3';c.fillRect(0,0,256,140);
    c.fillStyle=['#427487','#47705f','#735c83','#ac8c51','#8e5e62','#61938e'][index];
    c.fillRect(0,0,256,25);
    c.fillStyle='#233b38';c.font='bold 31px Arial';c.fillText((window.labT||String)(['AIGUA','TAMPÓ','MOSTRA','DILUENT','CONTROL','REACTIU'][index]),16,67);
    c.font='18px Arial';c.fillText('250 mL',16,101);
    c.fillStyle='#61706a';for(let i=0;i<18;i++)c.fillRect(159+i*4,84,i%3===0?2:1,26);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const surface=new T.MeshStandardMaterial({map,roughness:.76});
    specimenLabels.set(index,surface);
    return surface;
  }
  function bottle(g,x,y,z,k,mat) {
    const b=grp(g,x,y,z);b.scale.setScalar(k);
    mesh(b,bottleOutline,mat,0,0,0);
    cyl(b,0,.349,0,.065,.052,bottleCap);
    cyl(b,0,.324,0,.065,.010,m.steel);
    mesh(b,new T.PlaneGeometry(.151,.094),bottleLabel(Math.max(0,palette.indexOf(mat))),0,.153,.1085,false);
  }
  function rack(g,x,y,z,n=5,col=m.cyan) {
    const p=grp(g,x,y,z), w=n*.105+.05;
    box(p,0,.018,0,w,.036,.22,col);box(p,0,.121,0,w,.033,.22,col);
    for(const i of [-1,1]) box(p,i*(w/2-.022),.065,0,.033,.125,.22,col);
    for(let i=0;i<n;i++) {
      const px=(i-(n-1)/2)*.103;
      cyl(p,px,.14,0,.033,.237,m.glass);
      cyl(p,px,.087,0,.025,.11,palette[i%6]);cyl(p,px,.255,0,.035,.034,palette[(i+2)%6]);
    }
  }
  box(room,0,-.17,0,13.8,.34,8.5,m.teal);box(room,0,-.028,0,13.67,.063,8.38,m.floor);
  for(let x=-6.75;x<6.8;x+=.68)box(room,x,.009,0,.01,.004,8.36,m.line,false);
  for(let z=-4.14;z<4.2;z+=.68)box(room,0,.008,z,13.65,.004,.01,m.line,false);
  box(room,0,1.49,-4.18,13.70,2.99,.16,m.wall);box(room,-6.8,1.49,-.09,.16,2.99,8.19,m.side);
  box(room,0,.08,-4.07,13.6,.15,.06,m.steel);box(room,-6.69,.08,0,.07,.15,8.15,m.steel);
  box(room,0,1.45,-4.075,13.6,.052,.054,m.blue);box(room,-6.69,1.45,0,.05,.052,8.10,m.blue);
  const windowFrame=grp(room,.23,2.19,-4.07);
  box(windowFrame,0,0,0,5.08,1.21,.10,m.white);box(windowFrame,0,0,.056,4.92,1.04,.018,m.cyan);
  for(let i=-1;i<=1;i++)box(windowFrame,i*1.24,0,.067,.042,1.08,.025,m.white);
  for(let i=0;i<9;i++)box(windowFrame,0,-.45+i*.115,.062,4.92,.013,.024,m.white,false);
  box(windowFrame,0,-.60,.075,5.2,.06,.24,m.white);
  sign(room,'LABORATORI CLÍNIC',-4.34,2.40,-4.09,2.78,.42);
  sign(room,'EPI  ·  HIGIENE',-4.34,1.84,-4.08,1.25,.25);
  const worktops = [];
  function bench(x,z,w,d,n) {
    worktops.push({x,z,halfX:(w+.12)/2,halfZ:(d+.10)/2});
    const q=grp(room,x,0,z);
    box(q,0,.908,0,w+.12,.102,d+.10,m.dark);box(q,0,.455,0,w,.79,d,m.teal);box(q,0,.074,0,w-.1,.108,d-.09,m.dark);
    for(let i=0;i<n;i++){
      const tx=(i+.5)*w/n-w/2;
      box(q,tx,.459,d/2+.011,w/n-.036,.735,.039,i%2?m.panel:m.teal);
      box(q,tx,.688,d/2+.048,.23,.034,.033,m.steel);
    }
  }
  bench(-1.75,-3.18,8.76,1.44,8);bench(-.26,.27,6.91,1.69,7);bench(4.5,-.05,1.94,1.43,2);bench(-3.73,2.72,3.55,1.17,3);
  function cabinet(id,x,z,fridge) {
    const g=tool(id,x,0,z,1.47),w=fridge?1.71:1.26,h=fridge?2.91:2.16,d=fridge?1.34:1.03,mat=fridge?m.white:m.teal;
    for(const i of [-1,1])box(g,i*(w-.10)/2,h/2,0,.1,h,d,mat);
    box(g,0,h/2,-d/2,w,h,.10,mat);
    const inner=grp(g,0,0,0);inner.visible=false;   // contingut: només es dibuixa amb la porta oberta
    for(let i=0;i<=5;i++){
      const y=.12+i*(h-.17)/5;box(g,0,y,0,w,.065,d,fridge?m.cyan:m.panel);
      if(i===5)break;
      for(let j=0;j<4;j++)bottle(inner,-w*.31+j*w*.2,y+.04,-d*.22,.64+(j%2)*.12,palette[(i+j)%6]);
      rack(inner,-w*.08,y+.04,d*.25,fridge?6:5,m.blue);
      box(inner,w*.35,y+.10,d*.24,.25,.13,.23,m.white);
    }
    const door=grp(g,-w/2,0,d/2);
    box(door,w/2,h*.46,.05,w,h*.90,.104,mat);box(door,w/2,h*.46,.108,w*.87,h*.80,.022,fridge?m.white:m.panel);
    if(fridge) {
      for(const y of [h*.40,h*.59]) box(door,w*.89,y,.15,.062,.047,.097,m.steel);
      rod(door,[w*.89,h*.40,.192],[w*.89,h*.59,.192],.025,m.steel);
      box(door,w*.5,h*.89,.102,w*.85,.083,.017,m.steel);
      sign(g,'NEVERA',-.28,h-.064,d/2+.014,.66,.111,false);
      sign(g,'4,0 °C',.40,h-.067,d/2+.014,.315,.092,true,77);
    } else {
      box(door,w*.88,h*.49,.14,.05,.37,.09,m.steel);
      sign(g,'MATERIAL',0,h-.065,d/2+.013,w*.65,.13);
    }
    hinges[id]={door,axis:'y',value:0,open:-1.58,inner};
  }
  cabinet('fridge',5.28,-3.05,true);cabinet('storage',-5.77,-.7,false);
  const sink=tool('sink',-5.05,.96,-3.08,.38);
  box(sink,0,.02,0,1.36,.055,.98,m.steel);box(sink,0,.053,.04,1.09,.02,.70,m.dark);box(sink,0,.065,.04,.89,.02,.55,m.steel);
  rod(sink,[0,.06,-.34],[0,.49,-.34],.043,m.steel);rod(sink,[0,.49,-.34],[0,.49,.01],.043,m.steel);
  rod(sink,[0,.49,.01],[0,.38,.01],.04,m.steel);bottle(sink,.55,.06,-.28,.75,m.green);
  const water=cyl(sink,0,.225,.01,.014,.29,m.cyan);water.visible=false;
  const hood=tool('hood',-3.13,.96,-3.2,.73);
  box(hood,0,.053,0,1.86,.11,1.2,m.steel);box(hood,0,.65,-.54,1.86,1.26,.13,m.white);
  for(const a of [-1,1])box(hood,a*.88,.63,0,.10,1.24,1.2,m.white);
  box(hood,0,1.12,0,1.86,.30,1.22,m.white);box(hood,0,.956,.02,1.6,.04,.88,m.bright);
  const sash=grp(hood,0,0,.60);box(sash,0,.61,0,1.64,.54,.035,m.glass);box(sash,0,.33,0,1.64,.041,.067,m.steel);
  sign(hood,'FLUX LAMINAR',0,1.134,.619,1.12,.148);hinges.hood={door:sash,axis:'y',value:0,open:.53,position:true};rack(hood,-.32,.11,0,5,m.cyan);
  const autoclave=tool('autoclave',-.93,.96,-3.11,.48);
  box(autoclave,0,.40,0,1.27,.79,1.04,m.white);dial(autoclave,-.20,.42,.531,.335,.04,m.dark);
  const autoDoor=grp(autoclave,-.53,.42,.56);
  dial(autoDoor,.33,0,.02,.315,.08,m.steel);dial(autoDoor,.33,0,.069,.244,.034,m.white);box(autoDoor,.49,-.01,.102,.135,.06,.07,m.dark);
  hinges.autoclave={door:autoDoor,axis:'y',value:0,open:-1.45};screens.autoclave=sign(autoclave,'STBY',.39,.56,.528,.34,.12,true);
  const centrifuge=tool('centrifuge',.74,.96,-3.12,.48);
  const model=window.buildLabCentrifuge({T,centrifuge,m,grp,mesh,box,cyl,sign,material});
  const {rotor,wells,lid:rotorLid}=model;
  hinges.centrifuge={door:rotorLid,axis:'x',value:0,open:model.openAngle};
  screens.centrifuge=model.setScreen;
  const balance=tool('balance',-3.0,.96,.29,.45);
  box(balance,0,.107,0,1.11,.214,.89,m.white);cyl(balance,0,.234,-.048,.273,.046,m.steel);
  for(const a of [-1,1])box(balance,a*.37,.477,-.048,.036,.475,.65,m.glass);
  box(balance,0,.47,-.37,.75,.49,.035,m.glass);box(balance,0,.719,-.05,.76,.045,.67,m.white);screens.balance=sign(balance,'0,000 g',0,.125,.453,.54,.137,true);
  const pip=tool('pipette',-1.82,.96,.25,.49);
  box(pip,0,.061,-.12,.65,.116,.51,m.white);box(pip,0,.63,-.25,.63,.057,.18,m.teal);
  for(const a of [-1,1])rod(pip,[a*.25,.09,-.28],[a*.25,.70,-.28],.028,m.steel);
  for(let i=0;i<3;i++){const x=i*.18-.18;cyl(pip,x,.47,-.10,.052,.29,m.white);cyl(pip,x,.67,-.10,.033,.15,palette[i]);cyl(pip,x,.263,-.10,.028,.125,m.steel,.018);cyl(pip,x,.183,-.10,.018,.090,m.glass,.005);}
  rack(pip,0,.003,.31,5,m.amber);
  const ph=tool('ph',-.66,.96,.29,.40);
  box(ph,-.16,.124,0,.62,.245,.62,m.white);screens.ph=sign(ph,'7,00 pH',-.16,.13,.316,.48,.12,true);
  rod(ph,[.25,0,-.22],[.25,.73,-.22],.026,m.steel);rod(ph,[.25,.64,-.22],[.35,.64,.046],.025,m.steel);
  cyl(ph,.35,.416,.046,.026,.41,m.dark);cyl(ph,.35,.134,.046,.084,.26,m.glass,.070);cyl(ph,.35,.065,.046,.067,.115,m.cyan);
  const tray=tool('tray',.43,.96,.27,.39);
  box(tray,0,.02,0,1.00,.044,.74,m.steel);rack(tray,.09,.04,-.16,6,m.red);
  bottle(tray,-.29,.043,.19,.93,m.cyan);bottle(tray,.26,.043,.24,.64,m.amber);
  for(const a of [-1,1]){box(tray,a*.49,.067,0,.033,.09,.73,m.steel);box(tray,0,.067,a*.36,.99,.09,.026,m.steel);}
  const spec=tool('spec',1.57,.96,.16,.38);
  box(spec,0,.225,0,1.10,.447,.90,m.white);box(spec,.22,.46,-.08,.49,.057,.59,m.dark);
  box(spec,0,.056,0,1.11,.103,.92,m.steel);screens.spec=sign(spec,'660 nm',-.16,.23,.456,.50,.124,true);dial(spec,.35,.218,.454,.058,.043,m.blue);
  const gel=tool('gel',2.55,.96,.25,.30);
  box(gel,0,.078,.04,.73,.147,.60,m.dark);box(gel,0,.155,.04,.65,.048,.52,m.cyan);
  const gelLid=grp(gel,0,.206,-.25);box(gelLid,0,.02,.29,.74,.075,.61,m.glass);cyl(gelLid,-.24,.088,.53,.041,.08,m.red);cyl(gelLid,.24,.088,.53,.041,.08,m.dark);
  hinges.gel={door:gelLid,axis:'x',value:0,open:-1.15};
  box(gel,0,.10,-.49,.72,.23,.25,m.white);screens.gel=sign(gel,'000 V',0,.153,-.36,.38,.099,true);
  const scope=tool('microscope',4.52,.96,-.07,.77);
  box(scope,0,.067,0,.88,.134,.87,m.white);box(scope,0,.157,.16,.33,.087,.27,m.bright);
  rod(scope,[0,.14,-.27],[0,1.13,-.14],.13,m.white);box(scope,0,.485,.08,.61,.077,.49,m.dark);box(scope,0,.55,.12,.27,.019,.14,m.glass);
  box(scope,0,1.042,-.03,.49,.28,.40,m.white);cyl(scope,0,.89,.05,.166,.079,m.steel);
  for(let i=-1;i<=1;i++)cyl(scope,i*.11,.754,.07,.043,.19,palette[i+2],.038);
  for(const a of [-1,1]){rod(scope,[a*.115,1.12,-.012],[a*.139,1.34,.21],.069,m.dark);dial(scope,a*.17,.56,-.11,.067,.06,m.steel);}
  const arm=tool('mannequin',-3.75,.96,2.73,.45);
  box(arm,0,.021,0,2.95,.04,.96,m.blue);orb(arm,-.65,.26,0,.58,.23,.23,m.skin);orb(arm,.26,.198,0,.59,.159,.18,m.skin);orb(arm,.82,.16,0,.24,.111,.157,m.skin);
  for(let i=0;i<4;i++){const b=[.19,.25,.26,.22][i],z=i*.068-.103;orb(arm,1.01+b*.35,.138,z,b*.71,.035,.039,m.skin);}
  orb(arm,.92,.128,.16,.143,.044,.069,m.skin);box(arm,-.32,.407,0,.096,.043,.30,m.red);
  const waste=tool('waste',3.65,0,2.39,.50);
  cyl(waste,0,.403,0,.347,.80,m.amber,.29);cyl(waste,0,.802,0,.379,.078,m.dark);cyl(waste,0,.852,0,.341,.044,m.amber);
  sign(waste,'RESIDUS',0,.50,.346,.43,.15);
  for(let i=0;i<4;i++)bottle(room,1.73+i*.26,.96,-3.50,.8,palette[i]);
  rack(room,1.99,.96,-2.87,6,m.green);
  const stool=grp(room,.48,0,1.88);
  cyl(stool,0,.57,0,.28,.087,m.teal);cyl(stool,0,.31,0,.045,.49,m.steel);
  for(let i=0;i<5;i++){const a=i*2*Math.PI/5;rod(stool,[0,.09,0],[Math.cos(a)*.29,.05,Math.sin(a)*.29],.022,m.steel);}
  const zones={overview:[0,.8,-.25,0],bench:[-.40,1.04,.28,7.3],storage:[5.14,1.43,-3.05,5.1],wash:[-3.21,1.19,-3.20,7.1],optics:[4.15,1.27,-.11,4.2],analysis:[.75,1.12,-.9,7.8],samples:[-3.72,1.03,2.72,4.7]};
  const aim = new T.Vector3(),goal = new T.Vector3(...zones.overview.slice(0,3)),view=new T.Vector3(),mouse=new T.Vector2();
  aim.copy(goal);
  const ray = new T.Raycaster(), roots=Object.values(tools);
  const glow=mesh(room,new T.RingGeometry(.36,.39,64),new T.MeshBasicMaterial({color:0x19a18d,side:T.DoubleSide,transparent:true,opacity:.82}),0,0,0,false);
  glow.rotation.x=-Math.PI/2;glow.visible=false;
  let w=1,h=1,z=0,targetZoom=0,az=.49,el=.59,targetAz=az,targetEl=el,pulseUntil=0,rotorUntil=0,waterUntil=0,last=0;
  const clamp=T.MathUtils.clamp;
  const baseZoom=()=>Math.max(10.3,17.4*h/w);
  function frame() {
    camera.left=-z*w/h/2; camera.right=z*w/h/2;camera.top=z/2;camera.bottom=-z/2;
    view.set(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)).multiplyScalar(23);
    camera.position.copy(aim).add(view); camera.lookAt(aim);camera.updateProjectionMatrix();camera.updateMatrixWorld();
  }
  const obstacles = [...worktops,
    {x:5.28,z:-3.05,halfX:.86,halfZ:.67}, {x:-5.77,z:-.7,halfX:.63,halfZ:.52},
    {x:.48,z:1.88,halfX:.27,halfZ:.27}, {x:3.65,z:2.39,halfX:.37,halfZ:.37}
  ];
  const decor = window.decorateLabRoom({T,room,m,grp,mesh,box,cyl,sign,material});
  buildReflections();
  const probeEnv=room.environment;
  let roomEnv=null;
  const mirrored=new Set();
  function roomReflections(on) {
    if(on) {
      if(!captureRoom()) return;
      room.traverse(o=>{
        if(!o.isMesh) return;
        for(const mt of Array.isArray(o.material)?o.material:[o.material]) {
          if(!mt||mt.envMap||!('metalness' in mt)) continue;
          if(mt.metalness>.5||(mt.transparent&&mt.opacity<.7)) {mt.envMap=roomEnv;mt.userData.envI=mt.envMapIntensity;if(mt.transparent)mt.envMapIntensity*=.6;mt.needsUpdate=true;mirrored.add(mt);}
        }
      });
    } else {
      for(const mt of mirrored) {mt.envMap=null;if(mt.userData.envI!=null)mt.envMapIntensity=mt.userData.envI;mt.needsUpdate=true;}
      mirrored.clear();
    }
  }
  function captureRoom() {
    if(roomEnv) return roomEnv;
    try {
      const cubeTarget=new T.WebGLCubeRenderTarget(256,{type:T.HalfFloatType});
      const cube=new T.CubeCamera(.08,40,cubeTarget);
      cube.position.set(0,1.45,.9);room.add(cube);
      const hiddenNow=[];room.traverse(o=>{if(o.userData.noProbe&&o.visible){o.visible=false;hiddenNow.push(o);}});
      cube.update(renderer,room);
      hiddenNow.forEach(o=>{o.visible=true;});room.remove(cube);
      const generator=new T.PMREMGenerator(renderer);
      roomEnv=generator.fromCubemap(cubeTarget.texture).texture;
      generator.dispose();cubeTarget.dispose();
      room.userData.envs={probe:probeEnv,room:roomEnv};
    } catch(error) {console.warn('Reflexos de la sala no disponibles.',error);roomEnv=probeEnv;}
    return roomEnv;
  }
  const centrifugeDistance = () => free.active()?free.camera.position.distanceTo(centrifuge.position):3.1;
  const centrifuge3D = {
    rotor,wells,
    setScreen:text=>screens.centrifuge(text),
    setStatus:status=>model.setStatus?.(status),
    isLidShut:()=>Math.abs(rotorLid.rotation.x)<.06,
    turn(elapsed,rpm,angle){
      rotor.rotation.y=angle??elapsed*rpm*.0013;
      audio.motor(rpm,centrifugeDistance());
    },
    stop(){rotor.rotation.y=0;audio.motor(0);}
  };
  function stationPart(node,key,label) {
    node.userData.stationPart={key,label};
    return node;
  }
  function stationButton(id,key,label,x,y,z,width=.145,height=.072) {
    const button=stationPart(grp(tools[id],x,y,z),key,label);
    button.userData.stationButton=true;
    box(button,0,0,0,width,height,.032,m.dark);
    sign(button,label,0,0,.017,width-.01,height-.011,true,104);
    return button;
  }
  const stationContext={T,tools,m,grp,mesh,box,cyl,sign,material,stationButton,stationPart};
  const free = window.createFreeLab({canvas,T,room,tools,worktops,obstacles,options:{...options,onPipetteSound:kind=>audio.pipette(kind),onFreeSound:(kind,strength,distance)=>audio.impact(kind,strength,distance)},centrifuge3D,stationContext});
  canvas.addEventListener('contextmenu',e=>{if(free.active())e.preventDefault();});
  free.camera.fov=cfg.fov;free.setSensitivity?.(cfg.sens);
  // Oclusión ambiental en pantalla (SSAO propio, sin librerías externas): oscurece rincones, juntas y la base de los objetos.
  // 1) profundidad a media resolución sin objetos transparentes, 2) AO a media resolución, 3) se multiplica sobre la imagen final.
  let aoOn = Boolean(cfg.ao);
  const quadCam = new T.OrthographicCamera(-1,1,1,-1,0,1), quadGeo = new T.PlaneGeometry(2,2);
  const depthTarget = new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),minFilter:T.NearestFilter,magFilter:T.NearestFilter});
  const aoTarget = new T.WebGLRenderTarget(1,1,{minFilter:T.LinearFilter,magFilter:T.LinearFilter});
  const depthOnly = new T.MeshBasicMaterial({colorWrite:false});
  const kernel=[];
  for(let i=0;i<16;i++){const v=new T.Vector3(Math.random()*2-1,Math.random()*2-1,Math.random()*.85+.15).normalize();const k=(i+1)/16;v.multiplyScalar((.15+.85*k*k)*(Math.random()*.4+.6));kernel.push(v);}
  const aoMaterial = new T.ShaderMaterial({
    uniforms:{tDepth:{value:depthTarget.depthTexture},proj:{value:new T.Matrix4()},projInv:{value:new T.Matrix4()},texel:{value:new T.Vector2()},radius:{value:.22},kernel:{value:kernel}},
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`varying vec2 vUv;uniform sampler2D tDepth;uniform mat4 proj,projInv;uniform vec2 texel;uniform float radius;uniform vec3 kernel[16];
      vec3 viewPos(vec2 uv){float d=texture2D(tDepth,uv).x;vec4 c=projInv*vec4(uv*2.-1.,d*2.-1.,1.);return c.xyz/c.w;}
      float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){
        float d=texture2D(tDepth,vUv).x; if(d>=.9999){gl_FragColor=vec4(1.);return;}
        vec3 p=viewPos(vUv);
        vec3 pr=viewPos(vUv+vec2(texel.x,0.)),pl=viewPos(vUv-vec2(texel.x,0.)),pu=viewPos(vUv+vec2(0.,texel.y)),pd=viewPos(vUv-vec2(0.,texel.y));
        vec3 dx=abs(pr.z-p.z)<abs(p.z-pl.z)?pr-p:p-pl, dy=abs(pu.z-p.z)<abs(p.z-pd.z)?pu-p:p-pd;
        vec3 n=normalize(cross(dx,dy));
        vec2 cell=mod(floor(gl_FragCoord.xy),4.);float a=(cell.x*4.+cell.y+hash(cell)*.5)/16.*6.2831853;vec3 rv=vec3(cos(a),sin(a),0.);
        vec3 t=normalize(rv-n*dot(rv,n)),b=cross(n,t);mat3 tbn=mat3(t,b,n);
        float occ=0.,bias=.008+abs(p.z)*.006;
        for(int i=0;i<16;i++){
          vec3 s=p+tbn*kernel[i]*radius;
          vec4 o=proj*vec4(s,1.);o.xy/=o.w;vec2 suv=o.xy*.5+.5;
          if(suv.x<0.||suv.x>1.||suv.y<0.||suv.y>1.)continue;
          float sz=viewPos(suv).z;
          float range=smoothstep(0.,1.,radius/max(abs(p.z-sz),1e-4));
          occ+=(sz>=s.z+bias?1.:0.)*range;
        }
        float ao=1.-occ/16.;
        gl_FragColor=vec4(vec3(pow(ao,1.6)),1.);
      }`,
    depthTest:false,depthWrite:false
  });
  const aoScene=new T.Scene();aoScene.add(new T.Mesh(quadGeo,aoMaterial));
  // Composición: desenfoque 4×4 del AO (anula el patrón de ruido 4×4), viñeta suave y multiplicación sobre lo ya dibujado.
  const compose=new T.ShaderMaterial({
    uniforms:{tAO:{value:aoTarget.texture},texel:{value:new T.Vector2()},strength:{value:.85}},
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`varying vec2 vUv;uniform sampler2D tAO;uniform vec2 texel;uniform float strength;
      void main(){float s=0.;for(int x=0;x<4;x++)for(int y=0;y<4;y++)s+=texture2D(tAO,vUv+(vec2(float(x),float(y))-1.5)*texel).r;
      float ao=mix(1.,s/16.,strength);
      vec2 c=vUv-.5;float vig=1.-.28*smoothstep(.25,.85,dot(c,c)*2.2);
      gl_FragColor=vec4(vec3(ao*vig),1.);}`,
    depthTest:false,depthWrite:false,toneMapped:false,transparent:true,
    blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.DstColorFactor,blendDst:T.ZeroFactor
  });
  const composeScene=new T.Scene();composeScene.add(new T.Mesh(quadGeo,compose));
  // ——— Postprocés HDR (alta, ultra, 4K) ———
  // L'escena es dibuixa una sola vegada en un búfer HDR amb MSAA 4×; d'aquest mateix pas surt la profunditat per a l'oclusió
  // (abans calia tornar a dibuixar tota l'escena), i al final: nitidesa, oclusió, resplendor dels punts de llum (bloom),
  // mapatge de tons, gradació de color, viñeta i un gra molt fi. Tot és feina de la gràfica: no afegeix crides de dibuix.
  const canPost = renderer.capabilities.isWebGL2 && (renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float'));
  let postOn = canPost && Boolean(cfg.post);
  const hdrTarget = new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:4,depthTexture:new T.DepthTexture(1,1)});
  const halfFloat = () => new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false});
  const bloomDown = [halfFloat(),halfFloat(),halfFloat(),halfFloat(),halfFloat()];
  const bloomUp = [halfFloat(),halfFloat(),halfFloat(),halfFloat()];
  const quadVert = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const pass = (fragmentShader,uniforms) => new T.ShaderMaterial({uniforms,vertexShader:quadVert,fragmentShader,depthTest:false,depthWrite:false,toneMapped:false});
  const bloomPrefilter = pass(`varying vec2 vUv;uniform sampler2D tSrc;uniform vec2 texel;uniform float threshold,knee;
    void main(){
      vec3 c=(texture2D(tSrc,vUv+texel*vec2(-1.,-1.)).rgb+texture2D(tSrc,vUv+texel*vec2(1.,-1.)).rgb+texture2D(tSrc,vUv+texel*vec2(-1.,1.)).rgb+texture2D(tSrc,vUv+texel*vec2(1.,1.)).rgb)*.25;
      c=min(c,vec3(24.));
      float br=max(c.r,max(c.g,c.b));
      float soft=clamp(br-threshold+knee,0.,2.*knee);soft=soft*soft/(4.*knee+1e-4);
      gl_FragColor=vec4(c*max(soft,br-threshold)/max(br,1e-4),1.);
    }`,{tSrc:{value:null},texel:{value:new T.Vector2()},threshold:{value:1.25},knee:{value:.6}});
  const bloomDownPass = pass(`varying vec2 vUv;uniform sampler2D tSrc;uniform vec2 texel;
    void main(){
      vec3 a=texture2D(tSrc,vUv).rgb*.5;
      a+=(texture2D(tSrc,vUv+texel*vec2(-1.,-1.)).rgb+texture2D(tSrc,vUv+texel*vec2(1.,-1.)).rgb+texture2D(tSrc,vUv+texel*vec2(-1.,1.)).rgb+texture2D(tSrc,vUv+texel*vec2(1.,1.)).rgb)*.125;
      gl_FragColor=vec4(a,1.);
    }`,{tSrc:{value:null},texel:{value:new T.Vector2()}});
  const bloomUpPass = pass(`varying vec2 vUv;uniform sampler2D tLow,tHigh;uniform vec2 texel;
    void main(){
      vec3 a=texture2D(tLow,vUv).rgb*.25;
      a+=(texture2D(tLow,vUv+vec2(texel.x,0.)).rgb+texture2D(tLow,vUv-vec2(texel.x,0.)).rgb+texture2D(tLow,vUv+vec2(0.,texel.y)).rgb+texture2D(tLow,vUv-vec2(0.,texel.y)).rgb)*.125;
      a+=(texture2D(tLow,vUv+texel).rgb+texture2D(tLow,vUv-texel).rgb+texture2D(tLow,vUv+vec2(texel.x,-texel.y)).rgb+texture2D(tLow,vUv+vec2(-texel.x,texel.y)).rgb)*.0625;
      gl_FragColor=vec4(a+texture2D(tHigh,vUv).rgb,1.);
    }`,{tLow:{value:null},tHigh:{value:null},texel:{value:new T.Vector2()}});
  const finalPass = new T.ShaderMaterial({
    uniforms:{tColor:{value:hdrTarget.texture},tDepth:{value:hdrTarget.depthTexture},tAO:{value:aoTarget.texture},tBloom:{value:bloomUp[0].texture},
      texel:{value:new T.Vector2()},aoTexel:{value:new T.Vector2()},useAO:{value:1},aoStrength:{value:1},bloom:{value:.09},sharp:{value:.32},
      near:{value:.05},far:{value:60},time:{value:0},grain:{value:.010},debug:{value:0}},
    vertexShader:quadVert,
    fragmentShader:`varying vec2 vUv;uniform sampler2D tColor,tDepth,tAO,tBloom;uniform vec2 texel,aoTexel;uniform float useAO,aoStrength,bloom,sharp,near,far,time,grain,debug;
      float lin(float d){return near*far/(far-d*(far-near));}
      float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){
        vec3 c=texture2D(tColor,vUv).rgb;
        vec3 n=texture2D(tColor,vUv+vec2(texel.x,0.)).rgb+texture2D(tColor,vUv-vec2(texel.x,0.)).rgb+texture2D(tColor,vUv+vec2(0.,texel.y)).rgb+texture2D(tColor,vUv-vec2(0.,texel.y)).rgb;
        c=max(c+sharp*(c-n*.25),vec3(0.));
        if(useAO>.5){
          // Desenfocament de l'oclusió que respecta les vores (no s'escampa d'un objecte al fons).
          float z0=lin(texture2D(tDepth,vUv).x),sum=0.,wsum=0.;
          for(int x=0;x<4;x++)for(int y=0;y<4;y++){
            vec2 o=(vec2(float(x),float(y))-1.5)*aoTexel;
            float w=exp(-abs(lin(texture2D(tDepth,vUv+o).x)-z0)/(.03*z0+.01));
            sum+=texture2D(tAO,vUv+o).r*w;wsum+=w;
          }
          c*=mix(1.,sum/max(wsum,1e-4),aoStrength);
          if(debug>.5){gl_FragColor=vec4(vec3(sum/max(wsum,1e-4)),1.);return;}
        }
        c+=texture2D(tBloom,vUv).rgb*bloom;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        vec3 g=gl_FragColor.rgb;
        float l=dot(g,vec3(.2126,.7152,.0722));
        g=mix(vec3(l),g,1.07);                                  // una mica més de color
        g=mix(g,g*g*(3.-2.*g),.14);                             // corba S suau: més contrast al mig
        g*=vec3(1.012,1.,.985);                                 // to lleugerament càlid de llum de laboratori
        vec2 q=vUv-.5;g*=1.-.24*smoothstep(.22,.9,dot(q,q)*2.2);  // viñeta
        gl_FragColor=vec4(clamp(g,0.,1.),1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb+=(hash(gl_FragCoord.xy+fract(time)*61.)-.5)*grain;
      }`,
    depthTest:false,depthWrite:false
  });
  const postQuad=new T.Mesh(quadGeo,finalPass);postQuad.frustumCulled=false;
  const postScene=new T.Scene();postScene.add(postQuad);
  room.userData.post={aoMaterial,finalPass,bloomPrefilter};
  const runPass=(material,target)=>{postQuad.material=material;renderer.setRenderTarget(target);renderer.render(postScene,quadCam);};
  function renderPost(cam,now) {
    renderer.setRenderTarget(hdrTarget);renderer.clear();renderer.render(room,cam);
    drawn.calls=renderer.info.render.calls;drawn.triangles=renderer.info.render.triangles;
    if(aoOn) {
      aoMaterial.uniforms.tDepth.value=hdrTarget.depthTexture;
      aoMaterial.uniforms.proj.value.copy(cam.projectionMatrix);aoMaterial.uniforms.projInv.value.copy(cam.projectionMatrixInverse);
      renderer.setRenderTarget(aoTarget);renderer.render(aoScene,quadCam);
    }
    // Bloom: llindar sobre la imatge HDR i cadena de mitges resolucions (1/2 … 1/32) que es tornen a sumar.
    let src=hdrTarget.texture;
    for(let i=0;i<bloomDown.length;i++) {
      const material=i?bloomDownPass:bloomPrefilter, t=bloomDown[i];
      material.uniforms.tSrc.value=src;material.uniforms.texel.value.set(1/(i?bloomDown[i-1].width:hdrTarget.width),1/(i?bloomDown[i-1].height:hdrTarget.height));
      runPass(material,t);src=t.texture;
    }
    for(let i=bloomUp.length-1;i>=0;i--) {
      const low=i===bloomUp.length-1?bloomDown[i+1]:bloomUp[i+1];
      bloomUpPass.uniforms.tLow.value=low.texture;bloomUpPass.uniforms.tHigh.value=bloomDown[i].texture;
      bloomUpPass.uniforms.texel.value.set(1/low.width,1/low.height);
      runPass(bloomUpPass,bloomUp[i]);
    }
    const u=finalPass.uniforms;
    u.useAO.value=aoOn?1:0;u.near.value=cam.near;u.far.value=cam.far;u.time.value=now*.001;
    runPass(finalPass,null);
    aoMaterial.uniforms.tDepth.value=depthTarget.depthTexture;
  }
  let hidden=[],hiddenAt=-1e9,frameCount=0;
  const drawn={calls:0,triangles:0};
  // En primera persona, si no es mou res ni la càmera, es reaprofiten l'oclusió i les ombres del fotograma anterior.
  let lastView='',stillFrames=0;
  function transparentMeshes(now) {
    if(now-hiddenAt<800) return hidden;
    hiddenAt=now;hidden=[];
    room.traverse(o=>{const mt=o.material;if((o.isMesh||o.isSprite||o.isLine)&&(Array.isArray(mt)?mt.some(x=>x.transparent):mt?.transparent))hidden.push(o);});
    return hidden;
  }
  function sizeTargets() {
    lastView='';stillFrames=0;      // los búferes cambian de tamaño: hay que recalcular la oclusión
    const buf=renderer.getDrawingBufferSize(new T.Vector2()),aw=Math.max(1,Math.round(buf.x/2)),ah=Math.max(1,Math.round(buf.y/2));
    depthTarget.setSize(aw,ah);aoTarget.setSize(aw,ah);
    aoMaterial.uniforms.texel.value.set(1/aw,1/ah);compose.uniforms.texel.value.set(1/aw,1/ah);
    if(postOn) {
      hdrTarget.setSize(buf.x,buf.y);
      let bw=buf.x,bh=buf.y;
      for(let i=0;i<bloomDown.length;i++) {bw=Math.max(1,Math.round(bw/2));bh=Math.max(1,Math.round(bh/2));bloomDown[i].setSize(bw,bh);if(i<bloomUp.length)bloomUp[i].setSize(bw,bh);}
      finalPass.uniforms.texel.value.set(1/buf.x,1/buf.y);finalPass.uniforms.aoTexel.value.set(1/aw,1/ah);
    } else if(hdrTarget.width>1) {hdrTarget.setSize(1,1);for(const t of [...bloomDown,...bloomUp])t.setSize(1,1);}
  }
  function renderFrame(cam,now=performance.now()) {
    let still=false, quiet=1;
    if(cam===free.camera&&free.active()) {
      const e=cam.matrixWorld.elements, view=e[12].toFixed(3)+e[13].toFixed(3)+e[14].toFixed(3)+e[8].toFixed(3)+e[9].toFixed(3)+e[10].toFixed(3)+cam.fov;
      const moving=free.busy?.(), same=view===lastView;
      still=same&&!moving&&stillFrames>2;
      stillFrames=same&&!moving?stillFrames+1:0;
      quiet=moving?1:same?20:5;       // ombres: cada fotograma si hi ha acció, de tant en tant si només es camina o no es mou res
      lastView=view;
    }
    if(postOn) {
      if(++frameCount%((cfg.shadowEvery||1)*(quiet||1))===0) renderer.shadowMap.needsUpdate=true;
      renderPost(cam,now);
      return;
    }
    if(aoOn&&!(still&&stillFrames%30)) {
      const list=transparentMeshes(now),was=list.map(o=>o.visible);
      list.forEach(o=>o.visible=false);
      const bg=room.background;room.background=null;room.overrideMaterial=depthOnly;
      renderer.setRenderTarget(depthTarget);renderer.clear();renderer.render(room,cam);
      room.overrideMaterial=null;room.background=bg;
      list.forEach((o,i)=>o.visible=was[i]);
      aoMaterial.uniforms.proj.value.copy(cam.projectionMatrix);aoMaterial.uniforms.projInv.value.copy(cam.projectionMatrixInverse);
      renderer.setRenderTarget(aoTarget);renderer.render(aoScene,quadCam);
      renderer.setRenderTarget(null);
    }
    if(++frameCount%((cfg.shadowEvery||1)*(quiet||1))===0) renderer.shadowMap.needsUpdate=true;
    renderer.render(room,cam);
    drawn.calls=renderer.info.render.calls;drawn.triangles=renderer.info.render.triangles;
    if(aoOn) {renderer.autoClear=false;renderer.render(composeScene,quadCam);renderer.autoClear=true;}
  }
  // Captura a 3840×2160 (4K UHD) sin cambiar el tamaño visible del lienzo.
  function capture4k(type='image/png',q=.95) {
    const ow=w,oh=h,pr=renderer.getPixelRatio(),cam=free.active()?free.camera:camera,oa=free.camera.aspect;
    renderer.setPixelRatio(1);renderer.setSize(3840,2160,false);w=3840;h=2160;sizeTargets();
    free.camera.aspect=w/h;free.camera.updateProjectionMatrix();
    if(!free.active())frame();
    renderFrame(cam);
    const url=canvas.toDataURL(type,q);
    renderer.setPixelRatio(pr);w=ow;h=oh;renderer.setSize(w,h,false);sizeTargets();
    free.camera.aspect=oa;free.camera.updateProjectionMatrix();if(!free.active())frame();
    renderFrame(cam);
    return url;
  }
  function resize() {
    const before=baseZoom();w=Math.max(1,canvas.clientWidth);h=Math.max(1,canvas.clientHeight);
    if(!targetZoom||Math.abs(before-targetZoom)<.01)targetZoom=baseZoom();
    if(!z)z=targetZoom;renderer.setPixelRatio(pixelRatio());renderer.setSize(w,h,false);sizeTargets();frame();
    free.camera.aspect=w/h;
    free.camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);resize();
  function focus(id) {
    if(free.active()) return;
    const g=tools[id];
    if(g) {goal.copy(g.position);goal.y+=g.userData.head;targetZoom=id==='fridge'||id==='storage'?4.8:3.85;}
    else {const v=zones[id]||zones.overview;goal.set(...v.slice(0,3));targetZoom=v[3]||baseZoom();}
    targetAz=.49;targetEl=.59;
  }
  function highlight(id) {
    const g=tools[id];glow.visible=Boolean(g);
    if(g){glow.position.copy(g.position);glow.position.y+=.018;glow.scale.setScalar(['storage','fridge','mannequin'].includes(id)?1.8:1);}
  }
  function project(id) {
    const g=tools[id];if(!g)return null;
    const v=g.position.clone();v.y+=g.userData.head+.26;v.project(camera);
    return {x:(1+v.x)*w/2,y:(1-v.y)*h/2,visible:Math.abs(v.x)<.97&&Math.abs(v.y)<.98};
  }
  function select(e) {
    const rect=canvas.getBoundingClientRect();
    mouse.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);
    ray.setFromCamera(mouse,camera);
    let g=ray.intersectObjects(roots,true)[0]?.object;
    while(g&&!g.userData.tool)g=g.parent;
    return g?.userData.tool;
  }
  const pointers=new Map();let moved=false;
  canvas.addEventListener('pointerdown',e=>{if(free.pointerDown(e))return;if(e.pointerType==='mouse'&&e.button!==0)return;if(!pointers.size)moved=false;canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY]);});
  canvas.addEventListener('pointermove',e=>{
    if(free.pointerMove(e))return;
    const point=[e.clientX,e.clientY],previous=pointers.get(e.pointerId);
    if(!previous){canvas.style.cursor=select(e)?'pointer':'grab';return;}
    const [dx,dy]=point.map((v,i)=>v-previous[i]);
    if(pointers.size>1) {
      const [,other]=[...pointers].find(([id])=>id!==e.pointerId);
      targetZoom=clamp(targetZoom*Math.hypot(previous[0]-other[0],previous[1]-other[1])/Math.max(1,Math.hypot(point[0]-other[0],point[1]-other[1])),2,25);moved=true;
    } else if(moved||Math.abs(dx)+Math.abs(dy)>4){moved=true;targetAz=clamp(targetAz-dx*.006,-.19,1.4);targetEl=clamp(targetEl+dy*.006,.22,1.24);}
    else return;
    pointers.set(e.pointerId,point);
  });
  const pointerUp=e=>{
    if(free.pointerUp(e))return;
    if(!pointers.delete(e.pointerId))return;
    if(!pointers.size&&!moved&&e.type==='pointerup'){const id=select(e);if(id)options.onSelect?.(id);}
  };
  canvas.addEventListener('pointerup',pointerUp);canvas.addEventListener('pointercancel',pointerUp);
  canvas.addEventListener('wheel',e=>{e.preventDefault();if(free.wheel(e))return;targetZoom=clamp(targetZoom*Math.exp(e.deltaY*.0012),2,Math.max(25,baseZoom()));},{passive:false});
  let wasWalking=false;
  const stat={fps:0,ms:0,frames:0,since:performance.now(),slow:0,fast:0};
  function applySettings(next={}) {
    const levelChanged=next.level&&next.level!==cfg.level&&LEVELS[next.level];
    if(levelChanged) Object.assign(cfg,LEVELS[next.level],{scale:1});
    Object.assign(cfg,next);
    if(levelChanged||next.auto===false) autoScale=1;
    if(levelChanged||'auto' in next) {stat.cpu=false;stat.check=0;}
    aoOn=Boolean(cfg.ao);postOn=canPost&&Boolean(cfg.post);lightingFor(postOn);
    roomReflections(postOn);
    sun.castShadow=cfg.shadow>0;
    if(cfg.shadow>0&&sun.shadow.mapSize.x!==cfg.shadow) {sun.shadow.mapSize.set(cfg.shadow,cfg.shadow);sun.shadow.map?.dispose();sun.shadow.map=null;}
    renderer.shadowMap.needsUpdate=true;
    free.camera.fov=cfg.fov;free.setSensitivity?.(cfg.sens);
    resize();
    try{const {level,scale,auto,fov,sens,shadow,ao,post,fps}=cfg;localStorage.setItem('lab3d-ajustos',JSON.stringify({level,scale,auto,fov,sens,shadow,ao,post,fps}));}catch{}
    return {...cfg};
  }
  function draw(now) {
    requestAnimationFrame(draw);
    const walkingNow=free.active();
    if(now-last<(walkingNow?1000/(cfg.fps||60)-4:30))return;
    const dt=Math.min(.07,(now-last)/1000);
    last=now;
    // Mesura de rendiment i resolució adaptativa (només en primera persona).
    stat.frames++;
    if(!walkingNow) stat.enter=0; else if(!stat.enter) stat.enter=now;   // els primers segons compilen shaders: no compten per a l'ajust automàtic
    if(now-stat.since>=1000) {
      stat.fps=Math.round(stat.frames*1000/(now-stat.since));stat.frames=0;stat.since=now;
      if(walkingNow&&cfg.auto&&!document.hidden&&now-stat.enter>8000) {
        const goal=Math.min(cfg.fps||60,60);
        if(stat.fps<goal*.6){stat.slow++;stat.fast=0;} else if(stat.fps>goal*.8){stat.fast++;stat.slow=0;} else stat.slow=stat.fast=0;
        // Si baixar la resolució no dona fotogrames (el límit és la CPU, no la gràfica), es desfà i no s'hi insisteix.
        if(stat.check&&--stat.check===0&&stat.fps<stat.before*1.12) {autoScale=stat.prev;stat.cpu=true;stat.slow=0;resize();}
        if(stat.slow>=2&&autoScale>.5&&!stat.cpu&&!stat.check) {stat.before=stat.fps;stat.prev=autoScale;autoScale=Math.max(.5,autoScale*.85);stat.slow=0;stat.check=2;resize();}
        if(stat.fast>=6&&autoScale<1) {autoScale=Math.min(1,autoScale*1.1);stat.fast=0;resize();}
      }
    }
    const workStart=performance.now();
    for(const x of Object.values(hinges)){const dest=x.position?x.door.position:x.door.rotation;dest[x.axis]+=(x.value-dest[x.axis])*.19;if(x.inner)x.inner.visible=Math.abs(x.value)>.001||Math.abs(dest[x.axis])>.004;}
    water.visible=now<waterUntil||Boolean(options.stationDevice?.('sink').water); if(now<rotorUntil)rotor.rotation.y+=.57;
    const walking=free.active();
    if(walking!==wasWalking) {decor.setWalk(walking);wasWalking=walking;}
    glow.material.opacity=now<pulseUntil?.78+.18*Math.sin(now*.023):.62;
    if(free.active()) {
      renderFrame(free.step(now,dt),now);
    } else {
      aim.lerp(goal,.20);az+=(targetAz-az)*.21;el+=(targetEl-el)*.21;z+=(targetZoom-z)*.20;
      frame();renderFrame(camera,now);
    }
    stat.ms+=(performance.now()-workStart-stat.ms)*.1;
  }
  lightingFor(postOn);
  // La captura de la sala es fa quan ja hi ha tot el material carregat (una vegada).
  setTimeout(()=>{if(postOn){renderer.shadowMap.needsUpdate=true;roomReflections(true);}},1200);
  draw(performance.now());
  return {
    focus,highlight,project,free,audio,room,
    pulse(id){highlight(id);pulseUntil=performance.now()+900;},
    act(id,effect){if(id==='centrifuge'&&effect==='spin')rotorUntil=performance.now()+1800;if(id==='sink'&&effect==='wash')waterUntil=performance.now()+1600;},
    setOpen(id,open) {
      const hinge=hinges[id];
      if(!hinge) return;
      const value=open?hinge.open:0;
      if(id==='centrifuge'&&value!==hinge.value) audio.latch(open,centrifugeDistance());
      hinge.value=value;
    },
    updateDisplay(id,text){screens[id]?.(text);},
    capture(){renderFrame(free.active()?free.camera:camera);return canvas.toDataURL('image/png');},
    capture4k,quality,
    settings:applySettings,levels:Object.keys(LEVELS),
    stats:()=>({fps:stat.fps,ms:Math.round(stat.ms*10)/10,calls:drawn.calls,triangles:drawn.triangles,ratio:Math.round(renderer.getPixelRatio()*100)/100,auto:Math.round(autoScale*100)/100}),
    reset(){focus('overview');highlight(null);for(const q of Object.values(hinges))q.value=0;}
  };
};
