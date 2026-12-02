window.decorateLabRoom = ({T,room,m,grp,mesh,cyl,sign,material}) => {
  const fixtures = grp(room);
  const enclosure = grp(room);
  enclosure.visible = false;
  const white = material(0xf1f3eb,{roughness:.72});
  const trim = material(0x9caeae,{roughness:.47,metalness:.18});
  const tile = material(0xd2ddda,{roughness:.60});
  const panel = material(0xb9cbc8,{roughness:.56});
  const rubber = material(0x3a4b4d,{roughness:.84});
  const paleGlass = material(0xb8cfd0,{roughness:.33,metalness:.12});
  const lamp = material(0xf5f8ee,{roughness:.24,emissive:0xd9e9e7,emissiveIntensity:1.55});
  const boxes=[];
  const detail = (parent,x,y,z,w,h,d,surface)=>boxes.push({parent,x,y,z,w,h,d,surface});
  let seed=87327;
  const random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)|0;
    return (seed>>>0)/4294967296;
  };

  function finish(surface,kind,repeatX,repeatY) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=256;
    const context=canvas.getContext('2d');
    const pixels=context.createImageData(256,256);
    for(let y=0;y<256;y++) {
      const streak=kind==='metal'?random()*22:0;
      for(let x=0;x<256;x++) {
        const index=(y*256+x)*4;
        const wash=kind==='floor'?5*Math.cos(x*.052+y*.087)+3*Math.cos(y*.11-x*.04):0;
        const speck=kind==='counter'&&random()<.022?random()*49:0;
        const value=Math.min(255,244+wash+speck+streak-(kind==='floor'?17:8)*random());
        pixels.data[index]=pixels.data[index+1]=pixels.data[index+2]=value;
        pixels.data[index+3]=255;
      }
    }
    context.putImageData(pixels,0,0);
    const texture=new T.CanvasTexture(canvas);
    texture.colorSpace=T.SRGBColorSpace;
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.repeat.set(repeatX,repeatY);
    texture.anisotropy=4;
    surface.map=texture;
    surface.needsUpdate=true;
    return texture;
  }
  finish(m.floor,'floor',13,8);
  finish(m.dark,'counter',8,3);
  finish(m.steel,'metal',1,2);
  finish(m.wall,'paint',9,3);
  m.side.map=m.wall.map;
  m.side.needsUpdate=true;
  m.floor.roughness=.70;
  m.dark.roughness=.37;
  m.steel.roughness=.32;

  detail(fixtures,0,1.19,-4.081,13.54,.56,.035,tile);
  for(let x=-6.44;x<6.65;x+=.73) detail(fixtures,x,1.21,-4.058,.011,.52,.008,panel);
  detail(fixtures,0,1.487,-4.046,13.55,.028,.044,trim);
  detail(fixtures,-6.669,.075,-.02,.054,.148,8.05,panel);

  // The inside and outside edges of the existing window frame read separately.
  const windowTrim=grp(fixtures,.23,2.19,-3.992);
  for(const x of [-2.57,2.57]) detail(windowTrim,x,0,0,.048,1.29,.047,trim);
  for(const y of [-.61,.61]) detail(windowTrim,0,y,.001,5.19,.041,.057,white);
  for(const x of [-1.25,0,1.25]) {
    detail(windowTrim,x,0,.016,.029,1.12,.037,trim);
    detail(windowTrim,x+.075,-.135,.045,.086,.029,.03,rubber);
  }
  const shade=material(0xd5e4df,{transparent:true,opacity:.11,depthWrite:false,roughness:.11});
  detail(windowTrim,0,.02,-.029,4.94,1.05,.006,shade);

  function socket(x,y,z,angle=0) {
    const plate=grp(fixtures,x,y,z);
    plate.rotation.y=angle;
    detail(plate,0,0,0,.177,.095,.023,white);
    for(const offset of [-.041,.041]) {
      const recess=cyl(plate,offset,0,.014,.028,.005,panel);
      recess.rotation.x=Math.PI/2;
      recess.castShadow=false;
      for(const pin of [-.011,.011]) detail(plate,offset+pin,0,.018,.006,.010,.003,rubber);
    }
  }
  for(const x of [-5.79,-2.16,-.51,1.81,3.54]) socket(x,1.332,-4.006);
  for(const z of [-2.74,-1.69,1.22]) socket(-6.62,1.332,z,Math.PI/2);

  const air=grp(fixtures,3.79,2.67,-4.027);
  detail(air,0,0,0,1.18,.24,.086,white);
  detail(air,0,-.038,.047,.97,.113,.009,rubber);
  for(let i=0;i<5;i++) detail(air,0,-.087+i*.025,.055,.984,.008,.010,trim);
  const indicator=material(0x92b7a3,{emissive:0x549884,emissiveIntensity:.31});
  detail(air,.46,.075,.05,.024,.016,.006,indicator);

  function placard(x,y,z,angle,heading,lines) {
    const object=grp(fixtures,x,y,z);
    object.rotation.y=angle;
    detail(object,0,0,0,.57,.70,.024,white);
    const canvas=document.createElement('canvas');
    canvas.width=512;
    canvas.height=620;
    const context=canvas.getContext('2d');
    context.fillStyle='#f8faf2';context.fillRect(0,0,512,620);
    context.fillStyle='#214d4b';context.fillRect(0,0,512,127);
    context.fillStyle='#e3f1e4';context.font='bold 34px Arial';context.fillText((window.labT||String)(heading),35,77,445);
    context.fillStyle='#315f5b';
    context.font='29px Arial';
    lines.forEach((line,index)=>{
      const y=197+index*88;
      context.fillRect(38,y-17,12,12);
      context.fillText((window.labT||String)(line),72,y,390);
    });
    context.fillStyle='#c9dcd3';context.fillRect(36,568,441,5);
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    mesh(object,new T.PlaneGeometry(.53,.663),new T.MeshBasicMaterial({map,toneMapped:false}),0,0,.017,false);
  }
  placard(-5.84,2.12,-4.026,0,'RENTAT DE MANS',['Sabó i aigua','Eixuga’t les mans','Renta’t després de treballar']);
  placard(-6.63,2.07,-2.53,Math.PI/2,'PROTECCIÓ PERSONAL',['Bata cordada','Guants adequats','Ulleres de protecció']);

  const height=3.0;
  detail(enclosure,6.81,height/2,-.01,.16,height,8.34,m.side);
  detail(enclosure,0,height/2,4.19,13.76,height,.16,m.wall);
  detail(enclosure,0,height+.05,0,13.86,.13,8.46,white);
  detail(enclosure,6.698,.077,-.02,.055,.152,8.20,panel);
  detail(enclosure,0,.075,4.077,13.64,.148,.055,panel);
  detail(enclosure,6.708,1.45,-.02,.054,.042,8.18,m.blue);
  detail(enclosure,0,1.45,4.085,13.64,.042,.054,m.blue);

  const vision=grp(enclosure,6.706,1.99,1.14);
  vision.rotation.y=-Math.PI/2;
  detail(vision,0,0,0,2.84,1.18,.051,trim);
  detail(vision,0,0,.032,2.74,1.08,.015,paleGlass);
  for(const x of [-.91,0,.91]) detail(vision,x,0,.048,.023,1.10,.020,trim);
  for(const y of [-.34,.27]) detail(vision,0,y,.048,2.73,.019,.016,white);
  detail(vision,0,-.60,.07,2.88,.047,.15,white);

  const door=grp(enclosure,4.68,0,4.075);
  door.rotation.y=Math.PI;
  detail(door,0,1.165,0,1.45,2.33,.047,trim);
  detail(door,0,1.133,.029,1.34,2.24,.050,panel);
  detail(door,0,1.70,.065,.48,.60,.015,trim);
  detail(door,0,1.70,.075,.431,.55,.013,paleGlass);
  detail(door,0,.93,.060,.86,.077,.022,trim);
  detail(door,.43,.93,.089,.092,.11,.056,rubber);
  detail(door,-.43,.93,.089,.092,.11,.056,rubber);
  detail(door,0,.13,.057,1.28,.218,.019,white);
  sign(door,'SORTIDA',0,2.48,.06,.47,.109,false);

  for(let x=-6.0;x<6.6;x+=1.2) detail(enclosure,x,2.974,0,.007,.006,8.35,panel);
  for(let z=-3.6;z<4.2;z+=1.2) detail(enclosure,0,2.974,z,13.77,.006,.007,panel);
  for(const x of [-4.25,0,4.25]) for(const z of [-1.8,1.75]) {
    detail(enclosure,x,2.94,z,1.86,.054,.52,trim);
    detail(enclosure,x,2.911,z,1.79,.019,.466,lamp);
    for(const side of [-.17,.17]) detail(enclosure,x,2.90,z+side,1.79,.006,.008,white);
  }

  // Fixtures do not move independently. Batch boxes by finish and visibility.
  room.updateMatrixWorld(true);
  const unitCube=new T.BoxGeometry(1,1,1);
  const boxPosition=new T.Vector3(), boxScale=new T.Vector3(), boxRotation=new T.Quaternion();
  const localBox=new T.Matrix4(), parentBox=new T.Matrix4();
  for(const root of [fixtures,enclosure]) {
    const groups=new Map();
    for(const piece of boxes) {
      let parent=piece.parent;
      while(parent && parent!==root) parent=parent.parent;
      if(!parent) continue;
      if(!groups.has(piece.surface)) groups.set(piece.surface,[]);
      groups.get(piece.surface).push(piece);
    }
    const inverseRoot=root.matrixWorld.clone().invert();
    for(const [surface,pieces] of groups) {
      const batch=new T.InstancedMesh(unitCube,surface,pieces.length);
      batch.receiveShadow=!surface.transparent;
      pieces.forEach(({parent,x,y,z,w,h,d},index)=>{
        localBox.compose(boxPosition.set(x,y,z),boxRotation,boxScale.set(w,h,d));
        parentBox.multiplyMatrices(inverseRoot,parent.matrixWorld).multiply(localBox);
        batch.setMatrixAt(index,parentBox);
      });
      batch.instanceMatrix.needsUpdate=true;
      batch.computeBoundingSphere();
      root.add(batch);
    }
  }

  return {setWalk(enabled){enclosure.visible=Boolean(enabled);}};
};
