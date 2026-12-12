window.labPipetteModels = {
  P10:{min:.5,max:10,step:.1,start:5,color:0x9a67c7,family:'micro'},
  P20:{min:2,max:20,step:.1,start:10,color:0xb69b28,family:'micro'},
  P100:{min:10,max:100,step:1,start:50,color:0x5796aa,family:'standard'},
  P200:{min:20,max:200,step:1,start:100,color:0xdb922c,family:'standard'},
  P1000:{min:100,max:1000,step:1,start:500,color:0x347abe,family:'large'},
  P5000:{min:500,max:5000,step:10,start:2500,color:0x418c6b,family:'large'},
  Graduada:{min:1000,max:12000,step:100,start:5000,color:0x60878a,family:'large'}
};

window.buildPipetteKit = ({T,item,mesh,box,cylinder,opaque,sign,world}) => {
  const white=opaque(0xe4e9e4,{roughness:.36});
  const rubber=opaque(0x263936,{roughness:.72});
  const metal=opaque(0xa6b8b2,{metalness:.5,roughness:.38});
  const nitrile=opaque(0x507dab,{roughness:.73});
  const cuff=opaque(0xe4ebe7,{roughness:.86});
  const clear=new T.MeshPhysicalMaterial({color:0xc9f0e9,transparent:true,opacity:.32,depthWrite:false,roughness:.17,clearcoat:.76});
  const familyColors={micro:0xa87dcc,standard:0xe2b747,large:0x4b8db9};
  const tipLength=.151, tipBottom=-.033;
  const control=(group,key)=>{group.userData.pipetteControl=key;return group;};
  const bodyLabel=(body,text,x,y,z,w,h,screen=true)=>sign(body,text,x,y,z,w,h,screen,91);
  const stand=new T.Group();
  stand.position.set(1.54,.96,1.008);
  world.add(stand);
  box(stand,0,.013,0,1.16,.025,.146,rubber);
  box(stand,0,.033,-.041,1.13,.027,.039,metal);
  for(let i=0;i<7;i++) {
    const x=(i-3)*.17;
    cylinder(stand,x,.047,.009,.038,.020,rubber);
    mesh(stand,new T.TorusGeometry(.025,.003,8,24),metal,x,.058,.009).rotation.x=Math.PI/2;
  }
  Object.entries(window.labPipetteModels).forEach(([model,spec],index)=>{
    const pipette=item(model.toLowerCase(),model==='Graduada'?'Pipeta graduada':'Micropipeta '+model,'pipette',1.03+index*.17,.96,1.016,.054,.375);
    const {body}=pipette, accent=opaque(spec.color,{roughness:.43});
    pipette.model=model;pipette.spec=spec;pipette.volume=spec.start;
    cylinder(body,0,.139,0,.018,.112,rubber,.014);
    cylinder(body,0,.104,0,.012,.057,metal,.007);
    cylinder(body,0,.237,0,.037,.14,white,.031);
    cylinder(body,0,.310,0,.037,.035,accent,.037);
    box(body,-.035,.287,.004,.046,.023,.031,accent).rotation.z=.22;
    for(let i=0;i<5;i++) box(body,.030,.194+i*.012,-.014,.016,.005,.033,rubber);
    const piston=new T.Group();
    body.add(piston);
    control(piston,'plunger');
    cylinder(piston,0,.341,0,.013,.055,metal);
    cylinder(piston,0,.377,0,.030,.026,accent);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      box(piston,Math.sin(a)*.029,.377,Math.cos(a)*.029,.007,.023,.006,rubber).rotation.y=a;
    }
    box(body,0,.251,.032,.069,.061,.012,rubber);
    const read=bodyLabel(body,'',0,.246,.040,.060,.03);
    bodyLabel(body,model==='Graduada'?'GRAD':model,0,.275,.040,.061,.017,false);
    for(const [key,label,x] of [['decrease','−',-.054],['increase','+',.054]]) {
      const btn=new T.Group();
      control(btn,key);
      body.add(btn);
      btn.position.set(x,.245,.023);
      box(btn,0,0,0,.035,.038,.023,rubber);
      bodyLabel(btn,label,0,0,.013,.028,.027);
    }
    const eject=control(new T.Group(),'eject');
    body.add(eject);
    eject.position.set(.033,.326,.032);
    box(eject,0,0,0,.045,.025,.025,accent);
    bodyLabel(eject,'↑',0,0,.013,.024,.021);

    const tip=new T.Group();
    body.add(tip);
    cylinder(tip,0,tipBottom+tipLength/2,0,.017,tipLength,clear,.003);
    cylinder(tip,0,.107,0,.019,.018,clear,.017);
    for(let i=0;i<4;i++) box(tip,.012-i*.002,.092-i*.021,.008,.009,.002,.001,metal);
    const liquid=opaque(0x237cd1,{roughness:.17});
    const column=cylinder(tip,0,0,0,1,1,liquid,1);
    const meniscus=cylinder(tip,0,0,0,1,.002,liquid);
    column.renderOrder=1;meniscus.renderOrder=1;
    const bead=mesh(tip,new T.SphereGeometry(.006,12,8),liquid,0,tipBottom-.003,0);
    const grip=new T.Group();
    grip.visible=false;
    body.add(grip);
    const palm=mesh(grip,new T.SphereGeometry(1,16,12),nitrile,.041,.201,-.047);
    palm.scale.set(.045,.065,.044);
    const wrist=mesh(grip,new T.CapsuleGeometry(.034,.074,5,12),nitrile,.086,.151,-.072);
    wrist.rotation.z=.84;
    const sleeve=mesh(grip,new T.CapsuleGeometry(.038,.045,4,12),cuff,.130,.112,-.083);
    sleeve.rotation.z=.84;
    for(let i=0;i<4;i++) {
      const finger=mesh(grip,new T.CapsuleGeometry(.0095,.041,4,12),nitrile,.007,.245-i*.021,-.032);
      finger.rotation.z=1.48;
      finger.rotation.x=.22+i*.035;
    }
    const thumb=mesh(grip,new T.CapsuleGeometry(.012,.065,5,12),nitrile,.033,.314,-.038);
    thumb.rotation.z=.26;
    pipette.setGrip=visible=>{grip.visible=visible;};
    let displayed=-1;
    pipette.render=(fill,press,parts,assignColor,tipVisible=true)=>{
      if(displayed!==pipette.volume) {
        displayed=pipette.volume;
        const digits=displayed.toLocaleString('ca-ES',{maximumFractionDigits:2,useGrouping:false});
        read(digits+' µL');
      }
      piston.position.y=-press*.029;
      thumb.position.y=.314-press*.023;
      tip.visible=Boolean(pipette.tip)&&tipVisible;
      const height=Math.sqrt(Math.max(0,fill))*.126;
      column.visible=meniscus.visible=height>.0005;
      bead.visible=height>.004&&press>.96;
      if(parts&&height>.0005) assignColor(liquid,parts);
      const radius=.0026+height*.069;
      column.position.y=tipBottom+height/2+.005;
      column.scale.set(radius,height,radius);
      meniscus.position.y=tipBottom+height+.005;
      meniscus.scale.set(radius,1,radius);
    };
    pipette.tip=null;
    pipette.charge=null;
    pipette.render(0,0);
  });

  const rack=item('tips','Caixa de puntes estèrils','tips',2.30,.96,1.043,.121,.137);
  const kitBase=opaque(0x437286);
  box(rack.body,0,.028,0,.235,.056,.152,kitBase);
  box(rack.body,0,.063,0,.235,.025,.152,white);
  bodyLabel(rack.body,'PUNTES',0,.042,.078,.147,.034);
  const rows={};
  Object.keys(familyColors).forEach((family,i)=>{
    const accent=opaque(familyColors[family]);
    const z=(i-1)*.040;
    box(rack.body,0,.077,z,.218,.007,.032,accent);
    rows[family]=Array.from({length:8},(_,n)=> {
      const x=(n-3.5)*.027;
      const pin=cylinder(rack.body,x,.101,z,.010,.043,clear,.004);
      cylinder(rack.body,x,.080,z,.011,.005,rubber);
      return pin;
    });
  });
  rack.next=family=>rows[family].find(mesh=>mesh.visible);
  rack.refill=()=>Object.values(rows).flat().forEach(pin=>{pin.visible=true;});
  rack.remaining=family=>rows[family].filter(mesh=>mesh.visible).length;
  const waste=item('tip-waste','Contenidor de puntes usades','tip-waste',3.04,.96,.744,.095,.178);
  const orange=opaque(0xe8a537), lip=opaque(0x393e3b);
  cylinder(waste.body,0,.076,0,.088,.151,orange,.075);
  cylinder(waste.body,0,.156,0,.091,.022,lip);
  mesh(waste.body,new T.TorusGeometry(.051,.008,10,26),orange,0,.173,0).rotation.x=Math.PI/2;
  bodyLabel(waste.body,'PUNTES',0,.098,.091,.129,.036,false);
  const discarded=cylinder(waste.body,0,.27,0,.012,.138,clear,.003);
  discarded.visible=false;
  waste.animateDrop=progress=>{
    discarded.visible=progress>=0&&progress<.87;
    discarded.position.y=.32-.20*progress*progress;
    discarded.rotation.z=progress*.4;
  };
  return {rack,waste,stand};
};
