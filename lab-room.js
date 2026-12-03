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

  // Ruido de valor fractal sobre una rejilla periódica (la textura se repite sin costuras).
  function noiseField(size,cells,octaves) {
    const out=new Float32Array(size*size);
    let amp=1,total=0;
    for(let o=0;o<octaves;o++,cells*=2,amp*=.5) {
      const lattice=new Float32Array(cells*cells).map(()=>random());
      for(let y=0;y<size;y++) {
        const fy=y/size*cells,y0=Math.floor(fy),ty=fy-y0,sy=ty*ty*(3-2*ty);
        for(let x=0;x<size;x++) {
          const fx=x/size*cells,x0=Math.floor(fx),tx=fx-x0,sx=tx*tx*(3-2*tx);
          const at=(i,j)=>lattice[(j%cells)*cells+(i%cells)];
          const v=(at(x0,y0)*(1-sx)+at(x0+1,y0)*sx)*(1-sy)+(at(x0,y0+1)*(1-sx)+at(x0+1,y0+1)*sx)*sy;
          out[y*size+x]+=v*amp;
        }
      }
      total+=amp;
    }
    for(let i=0;i<out.length;i++) out[i]/=total;
    return out;
  }
  function canvasTexture(size,fill,colorData) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    const context=canvas.getContext('2d'),pixels=context.createImageData(size,size);
    for(let i=0;i<size*size;i++){const [r,g,b]=fill(i);pixels.data[i*4]=r;pixels.data[i*4+1]=g;pixels.data[i*4+2]=b;pixels.data[i*4+3]=255;}
    context.putImageData(pixels,0,0);
    const texture=new T.CanvasTexture(canvas);
    if(colorData) texture.colorSpace=T.SRGBColorSpace;
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.anisotropy=16;
    return texture;
  }
  // Acabados: color (map), relieve (bumpMap) y rugosidad (roughnessMap) a partir del mismo campo.
  function finish(surface,kind,repeatX,repeatY) {
    const size=kind==='metal'?512:1024;
    const n=noiseField(size,kind==='paint'?64:8,kind==='paint'?3:5);
    const height=new Float32Array(size*size),tone=new Float32Array(size*size),rough=new Float32Array(size*size);
    let streak=0;
    for(let y=0;y<size;y++) {
      if(kind==='metal') streak=random();
      for(let x=0;x<size;x++) {
        const i=y*size+x,r=random();
        if(kind==='floor') {
          // Vinilo de laboratorio: base clara, motas pequeñas de dos tonos y manchas suaves de desgaste.
          const fleck=r<.035?-.22-random()*.18:r<.06?.09:0;
          tone[i]=.95+(n[i]-.5)*.09+fleck; height[i]=.5+(n[i]-.5)*.4+(fleck?.25:0); rough[i]=.62+(n[i]-.5)*.35;
        } else if(kind==='counter') {
          // Resina epoxi negra: motas finas y brillo irregular.
          const fleck=r<.02?.35*random():0;
          tone[i]=.93+(n[i]-.5)*.06+fleck; height[i]=.5+(n[i]-.5)*.2; rough[i]=.32+(n[i]-.5)*.4+(r<.004?.3:0);
        } else if(kind==='metal') {
          // Acero inoxidable cepillado: estrías horizontales.
          const line=streak*.6+random()*.4;
          tone[i]=.9+line*.1; height[i]=line; rough[i]=.26+line*.18+(n[i]-.5)*.12;
        } else {
          // Pintura plástica mate con piel de naranja muy suave.
          tone[i]=.985+(n[i]-.5)*.03-.01*r; height[i]=n[i]; rough[i]=.78+(n[i]-.5)*.12;
        }
      }
    }
    const byte=v=>Math.max(0,Math.min(255,Math.round(v*255)));
    const map=canvasTexture(size,i=>{const v=byte(tone[i]);return [v,v,v];},true);
    const bump=canvasTexture(size,i=>{const v=byte(height[i]);return [v,v,v];});
    const roughMap=canvasTexture(size,i=>{const v=byte(rough[i]);return [v,v,v];});
    for(const t of [map,bump,roughMap]) t.repeat.set(repeatX,repeatY);
    surface.map=map;
    surface.bumpMap=bump;
    surface.bumpScale={floor:.6,counter:.25,metal:.35,paint:.9}[kind];
    surface.roughnessMap=roughMap;
    surface.roughness=1;
    surface.needsUpdate=true;
    return map;
  }
  finish(m.floor,'floor',13,8);
  finish(m.dark,'counter',8,3);
  finish(m.steel,'metal',1,2);
  finish(m.wall,'paint',9,3);
  for(const key of ['map','bumpMap','roughnessMap','bumpScale','roughness']) m.side[key]=m.wall[key];
  m.side.needsUpdate=true;
  m.dark.clearcoat=.55;m.dark.clearcoatRoughness=.18;
  m.floor.clearcoat=.32;m.floor.clearcoatRoughness=.3;m.floor.envMapIntensity=1.25;   // terra polit: reflecteix les lluminàries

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
