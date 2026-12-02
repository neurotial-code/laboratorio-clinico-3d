window.buildLabCentrifuge = ({T,centrifuge,m,grp,mesh,box,cyl,sign,material}) => {
  const casing=material(0xd7e0e0,{roughness:.36,metalness:.07});
  const inset=material(0x213335,{roughness:.73});
  const gasket=material(0x202826,{roughness:.94});
  const enamel=new T.MeshPhysicalMaterial({color:0xe9eeea,roughness:.36,clearcoat:.32,clearcoatRoughness:.35});
  const chamferedSteel=material(0x869895,{metalness:.68,roughness:.38});
  const rotorMetal=material(0x526361,{metalness:.56,roughness:.46});
  const controlDark=material(0x334748,{roughness:.54});
  const cover=new T.MeshPhysicalMaterial({color:0x719f9d,transparent:true,opacity:.31,roughness:.11,metalness:.1,depthWrite:false,side:T.DoubleSide,clearcoat:.95});
  const accent=material(0x318478,{metalness:.08,roughness:.43});
  const led=new T.MeshStandardMaterial({color:0x5de9b0,emissive:0x36d58b,emissiveIntensity:.8,roughness:.35});

  function roundedBox(g,x,y,z,w,h,d,r,mat) {
    const s=new T.Shape();
    const l=-w/2+r, b=-h/2+r, t=h/2-r, right=w/2-r;
    s.moveTo(l,b);
    s.lineTo(right,b);
    s.lineTo(right,t);
    s.lineTo(l,t);
    s.closePath();
    const geo=new T.ExtrudeGeometry(s,{depth:d-2*r,bevelEnabled:true,bevelThickness:r,bevelSize:r,bevelSegments:3,steps:1});
    geo.translate(0,0,r-d/2);
    geo.computeVertexNormals();
    return mesh(g,geo,mat,x,y,z);
  }

  function annulus(g,x,y,z,profile,mat,segments=56) {
    return mesh(g,new T.LatheGeometry(profile.map(([r,height])=>new T.Vector2(r,height)),segments),mat,x,y,z);
  }

  function hexBolt(g,x,y,z,r,axis='y') {
    const bolt=mesh(g,new T.CylinderGeometry(r*.83,r,.012,6),chamferedSteel,x,y,z);
    if(axis==='z') bolt.rotation.x=Math.PI/2;
    else if(axis==='x') bolt.rotation.z=Math.PI/2;
  }

  const housing=grp(centrifuge);
  roundedBox(housing,0,.165,-.005,1.144,.296,1.04,.034,casing);
  roundedBox(housing,0,.050,-.008,1.154,.093,1.052,.018,inset);
  roundedBox(housing,0,.314,-.011,1.128,.074,1.024,.016,enamel);
  box(housing,0,.103,-.012,1.137,.006,1.046,gasket);
  for(const x of [-.43,.43]) {
    for(const z of [-.37,.37]) cyl(housing,x,.012,z,.058,.031,gasket,.052);
    for(let i=0;i<8;i++) {
      const vent=roundedBox(housing,Math.sign(x)*.568,.194,-.359+i*.050,.014,.078,.024,.004,inset);
      vent.rotation.x=-.14;
    }
  }
  for(const x of [-.485,.485]) for(const z of [-.396,.342]) hexBolt(housing,x,.357,z,.012);

  annulus(centrifuge,0,.340,-.037,[[.456,0],[.456,.027],[.443,.050],[.423,.050],[.413,.028],[.411,0],[.456,0]],gasket);
  annulus(centrifuge,0,.357,-.037,[[.428,0],[.428,.042],[.414,.059],[.403,.059],[.398,.041],[.393,0],[.428,0]],chamferedSteel);
  const rotor=grp(centrifuge,0,.352,-.037);
  const wheel=new T.Shape();
  wheel.absarc(0,0,.387,0,Math.PI*2,false);
  const sockets=Array.from({length:8},(_,slot)=>{
    const a=Math.PI/2+slot*Math.PI/4;
    return {slot,x:Math.cos(a)*.249,z:Math.sin(a)*.249,direction:a};
  });
  for(const {x,z} of sockets) {
    const hole=new T.Path();
    hole.absarc(x,-z,.039,0,Math.PI*2,true);
    wheel.holes.push(hole);
  }
  const rotorGeo=new T.ExtrudeGeometry(wheel,{depth:.045,bevelEnabled:true,bevelThickness:.004,bevelSize:.003,bevelSegments:2,steps:1,curveSegments:26});
  rotorGeo.rotateX(-Math.PI/2);
  mesh(rotor,rotorGeo,rotorMetal,0,.048,0);
  annulus(rotor,0,.034,0,[[.387,0],[.393,.017],[.393,.050],[.382,.052],[.380,.033],[.387,0]],chamferedSteel);
  const clickSurface=new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,colorWrite:false});
  const wells = sockets.map(({slot,x,z,direction})=>{
    const well=grp(rotor,x,.100,z);
    well.userData.rotorPart={key:'well',slot,object:well};
    annulus(well,0,-.013,0,[[.042,0],[.059,0],[.061,.012],[.051,.019],[.034,.017],[.032,.006],[.035,0],[.042,0]],accent,32);
    annulus(well,0,-.063,0,[[.034,0],[.037,.048],[.033,.048],[.027,0],[.034,0]],gasket,26);
    cyl(well,0,-.059,0,.033,.011,inset);
    // Pick the mouth of the recess even when the ray crosses the inner wall at an angle.
    const aperture=mesh(well,new T.CircleGeometry(.058,32),clickSurface,0,.012,0,false);
    aperture.rotation.x=-Math.PI/2;
    const number=grp(well,Math.cos(direction)*.088,.009,Math.sin(direction)*.088);
    number.rotation.x=-Math.PI/2;
    sign(number,String(slot+1),0,0,0,.08,.049,true,111);
    return well;
  });
  const wheelHub=annulus(rotor,0,.086,0,[[.012,0],[.125,0],[.131,.014],[.120,.045],[.084,.055],[.080,.078],[.052,.078],[.048,.013],[.012,0]],chamferedSteel,48);
  wheelHub.userData.centralRotor=true;
  const spindle=mesh(rotor,new T.CylinderGeometry(.040,.052,.033,6),inset,0,.145,0);
  spindle.rotation.y=Math.PI/6;
  hexBolt(rotor,0,.161,0,.024);
  for(let i=0;i<6;i++) {
    const a=i*Math.PI/3;
    hexBolt(rotor,Math.cos(a)*.103,.126,Math.sin(a)*.103,.011);
  }

  const lid=grp(centrifuge,0,.557,-.475);
  lid.userData.rotorPart={key:'lid'};
  const lidCenter=.437;
  annulus(lid,0,0,lidCenter,[[.313,-.022],[.466,-.022],[.485,-.014],[.497,.007],[.493,.046],[.468,.066],[.433,.072],[.320,.073],[.313,.057],[.313,-.022]],enamel);
  annulus(lid,0,0,lidCenter,[[.313,.026],[.329,.029],[.335,.055],[.322,.066],[.308,.061],[.303,.042],[.313,.026]],inset);
  mesh(lid,new T.CylinderGeometry(.315,.308,.011,64),cover,0,.048,lidCenter,false);
  annulus(lid,0,-.018,lidCenter,[[.416,0],[.438,0],[.440,.008],[.425,.013],[.416,.007],[.416,0]],gasket);
  for(const x of [-.236,.236]) {
    roundedBox(lid,x,.004,.079,.102,.069,.112,.014,casing);
    const hinge=mesh(centrifuge,new T.CylinderGeometry(.034,.034,.146,24),chamferedSteel,x,.552,-.479);
    hinge.rotation.z=Math.PI/2;
  }
  for(const x of [-.143,.143]) roundedBox(lid,x,-.007,.888,.056,.055,.103,.015,inset);
  roundedBox(lid,0,.027,.929,.352,.064,.093,.017,accent);
  roundedBox(lid,0,.058,.925,.277,.012,.038,.004,casing);
  const latch=roundedBox(centrifuge,0,.391,.418,.103,.075,.05,.009,inset);
  latch.userData.rotorPart={key:'lid'};

  const panel=grp(centrifuge,0,.160,.511);
  roundedBox(panel,0,0,.016,1.045,.251,.051,.016,inset);
  roundedBox(panel,0,.046,.048,.903,.135,.026,.008,gasket);
  const lcd=document.createElement('canvas');
  lcd.width=1136; lcd.height=180;
  const context=lcd.getContext('2d');
  const texture=new T.CanvasTexture(lcd);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  const display=mesh(panel,new T.PlaneGeometry(.879,.111),new T.MeshBasicMaterial({map:texture,toneMapped:false}),0,.046,.063,false);
  display.userData.rotorPart={key:'lid'};

  const labels=[
    ['rpm-down','RPM −',-.409,.178],['rpm-up','RPM +',-.209,.178],
    ['min-down','MIN −',-.009,.178],['min-up','MIN +',.191,.178],['start','START',.404,.209]
  ];
  labels.forEach(([key,label,x,width])=>{
    const button=grp(panel,x,-.078,.062);
    button.userData.rotorPart={key};
    roundedBox(button,0,0,0,width,.067,.028,.010,key==='start'?accent:controlDark);
    sign(button,label,0,0,.015,width-.014,.045,true,106);
  });
  hexBolt(centrifuge,-.553,.285,.526,.012,'z');
  hexBolt(centrifuge,.553,.285,.526,.012,'z');
  const badge=grp(centrifuge,-.404,.352,.361);
  badge.rotation.x=-Math.PI/2;
  sign(badge,'C8 · CENTRÍFUGA',0,0,0,.228,.045,false,72);
  const lamp=sphereLamp(panel);
  function sphereLamp(g) {
    return mesh(g,new T.SphereGeometry(.012,16,8),led,.479,.054,.054,false);
  }

  const states={
    idle:{color:0x7adac0,emission:0x388b73,screen:'#a6e4d1'},
    open:{color:0xe0b764,emission:0x98742d,screen:'#e9cf9d'},
    ready:{color:0x8cdfb8,emission:0x4ab988,screen:'#b6f0cb'},
    accelerating:{color:0x83dcf0,emission:0x419aa9,screen:'#b0e8ef'},
    running:{color:0x67ecc3,emission:0x38d3a7,screen:'#b3f9e3'},
    braking:{color:0xe8c684,emission:0xb99153,screen:'#ffe0aa'},
    complete:{color:0x9fe5a9,emission:0x55af69,screen:'#c7f5cb'},
    error:{color:0xed7774,emission:0xaa382d,screen:'#ffc4b9'}
  };
  let status='idle', readout='EN REPÒS';
  function paint() {
    const state=states[status]||states.idle;
    context.fillStyle='#122826';context.fillRect(0,0,lcd.width,lcd.height);
    const shading=context.createLinearGradient(0,0,0,lcd.height);
    shading.addColorStop(0,'#1b3934');shading.addColorStop(1,'#0c201e');
    context.fillStyle=shading;context.fillRect(0,0,lcd.width,lcd.height);
    context.fillStyle='rgba(200,254,233,.045)';
    for(let y=1;y<lcd.height;y+=4) context.fillRect(0,y,lcd.width,1);
    const program=readout.match(/([\d.,\s]+)\s*RPM\s*[·-]\s*(\d+)\s*MIN/i);
    const cycle=readout.match(/^([A-Z]+)\s*·\s*([\d.,\s]+)\s*RPM\s*·\s*(\d+:\d+)/i);
    const value=(entry,x,label)=>{
      context.textAlign='left';context.textBaseline='middle';
      context.fillStyle=state.screen;context.font='600 86px monospace';
      context.fillText((window.labT||String)(entry),x,72,448);
      context.font='600 32px Arial';context.fillStyle='#a1cebf';
      context.fillText((window.labT||String)(label),x,147,448);
    };
    if(program||cycle) {
      value((cycle?cycle[2]:program[1]).trim(),56,cycle?'VELOCITAT REAL  /  RPM':'VELOCITAT  /  RPM');
      value(cycle?cycle[3]:program[2],647,cycle?cycle[1]+'  /  MIN:SEG':'TEMPS  /  MIN');
      context.fillStyle='#3d6960';context.fillRect(582,21,2,139);
    } else {
      context.fillStyle=state.screen;context.font='600 74px monospace';context.textAlign='center';context.textBaseline='middle';
      context.fillText((window.labT||String)(String(readout)).slice(0,36),lcd.width/2,lcd.height/2,1040);
    }
    texture.needsUpdate=true;
    lamp.material.color.setHex(state.color);
    lamp.material.emissive.setHex(state.emission);
  }
  function setScreen(text) {
    const next=String(text);
    if(readout===next) return;
    readout=next;
    paint();
  }
  function setStatus(next) {
    if(!(next in states)||status===next) return;
    status=next;
    paint();
  }
  paint();

  return {rotor,wells,lid,openAngle:-1.60,setScreen,setStatus};
};
