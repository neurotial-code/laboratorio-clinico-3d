// Material de vidre i plàstic del mode lliure: perfils de revolució, graduacions impreses i nivell de líquid segons la forma real del recipient.
window.labGlass = ({T,detail=1}) => {
  const chem=window.labChem;
  const G=.002, B=.0026, TALL=.8;                         // escala del vidre i dels tubs petits (m per mm real)
  const seg=Math.max(14,Math.round(30*detail));
  const clamp=T.MathUtils.clamp;
  const tr=text=>(window.labT||String)(text);
  const phys=(color,extra={})=>new T.MeshPhysicalMaterial({color,roughness:.4,...extra});
  // Vidre: més opac i brillant on la paret es veu de cantó (Fresnel), transparent de cara. Sense cap passada extra.
  const fresnel=(material,power,gain,glow)=>{
    material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
        'float rimF=pow(1.0-abs(dot(normalize(normal),normalize(vViewPosition))),'+power.toFixed(2)+');\n'+
        'diffuseColor.a=clamp(diffuseColor.a+rimF*'+gain.toFixed(2)+',0.0,1.0);\n'+
        'outgoingLight+=rimF*vec3(.80,.95,.92)*'+glow.toFixed(2)+';\n#include <opaque_fragment>');
    };
    material.customProgramCacheKey=()=>'fresnel/'+power+'/'+gain+'/'+glow;
    return material;
  };
  // Líquid: la superfície es manté horitzontal quan el recipient s'inclina i oneja quan es mou (uLevel: pendent x, pendent z, base, superfície).
  const liquidMaterial=()=>{
    const material=new T.MeshPhysicalMaterial({roughness:.08,clearcoat:.6,clearcoatRoughness:.1,envMapIntensity:1.3});
    const level={value:new T.Vector4(0,0,0,1)}, rim={value:1};
    material.userData.level=level;material.userData.rim=rim;
    material.onBeforeCompile=shader=>{
      shader.uniforms.uLevel=level;shader.uniforms.uRim=rim;
      shader.vertexShader='uniform vec4 uLevel;\nuniform float uRim;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n'+
        'float lw=clamp((position.y-uLevel.z)/max(1e-4,uLevel.w-uLevel.z),0.0,1.0);\n'+
        'transformed.y=clamp(position.y+(uLevel.x*position.x+uLevel.y*position.z)*lw*lw,uLevel.z+(position.y-uLevel.z)*.12,max(uRim,position.y));');
    };
    material.customProgramCacheKey=()=>'liquid-level';
    return material;
  };
  const mats={
    glass:fresnel(phys(0xeaf7f6,{transparent:true,opacity:.13,roughness:.03,depthWrite:false,side:T.DoubleSide,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:2.6,ior:1.5}),2.4,.5,.16),
    amber:fresnel(phys(0x8a4a12,{transparent:true,opacity:.66,roughness:.06,depthWrite:false,side:T.DoubleSide,clearcoat:1,envMapIntensity:1.9}),2.4,.3,.05),
    plastic:fresnel(phys(0xf2f6f4,{transparent:true,opacity:.36,roughness:.32,depthWrite:false,side:T.DoubleSide,clearcoat:.4}),2.0,.3,.05),
    ldpe:phys(0xf4f6f1,{transparent:true,opacity:.62,roughness:.5,depthWrite:false,side:T.DoubleSide}),
    white:phys(0xf6f7f2,{roughness:.42,clearcoat:.35}),
    hdpe:phys(0xf1f2ec,{roughness:.55}),
    black:phys(0x1c2224,{roughness:.55}),
    rubber:phys(0x2a2f33,{roughness:.8}),
    red:phys(0xc8283a,{roughness:.45,clearcoat:.4}),
    blue:phys(0x2466b8,{roughness:.4,clearcoat:.5}),
    green:phys(0x2f9a63,{roughness:.4,clearcoat:.5}),
    yellow:phys(0xf2c230,{roughness:.42,clearcoat:.4}),
    orange:phys(0xe8742a,{roughness:.42,clearcoat:.4}),
    purple:phys(0x7a4fb0,{roughness:.42,clearcoat:.4}),
    steel:phys(0xc3ccce,{roughness:.2,metalness:.95}),
    paper:phys(0xfbfbf6,{roughness:.92}),
    cork:phys(0xb98b5a,{roughness:.9}),
    salt:phys(0xf8f8f4,{roughness:.95}),
    nitrile:phys(0x3f74c4,{roughness:.5,sheen:.6,sheenColor:new T.Color(0x9cc3ff),sheenRoughness:.4}),
    fabric:phys(0xfafaf7,{roughness:.95,sheen:.3,sheenColor:new T.Color(0xffffff)}),
    card:phys(0xe9eef2,{roughness:.8}),
    bio:phys(0xe9c41c,{roughness:.5,clearcoat:.3}),
    grey:phys(0x8d979b,{roughness:.6})
  };
  const geo=new Map();
  const cached=(key,make)=>{if(!geo.has(key))geo.set(key,make());return geo.get(key);};
  const lathe=(points,n=seg)=>new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(Math.max(0,r),y)),n);
  function put(parent,geometry,material,x=0,y=0,z=0) {
    const o=new T.Mesh(geometry,material);
    o.position.set(x,y,z);
    o.castShadow=!material.transparent;o.receiveShadow=!material.transparent;
    if(material.transparent) o.renderOrder=2;
    parent.add(o);
    return o;
  }
  const cyl=(p,x,y,z,r,h,m,r2=r,n=seg)=>put(p,cached('c'+[r,r2,h,n].map(v=>v.toFixed(4)),()=>new T.CylinderGeometry(r,r2,h,n)),m,x,y,z);
  const box=(p,x,y,z,w,h,d,m)=>put(p,cached('b'+[w,h,d].map(v=>v.toFixed(4)),()=>new T.BoxGeometry(w,h,d)),m,x,y,z);
  const ring=(p,y,r,t,m)=>{const o=put(p,cached('t'+[r,t].map(v=>v.toFixed(4)),()=>new T.TorusGeometry(r,t,8,seg)),m,0,y,0);o.rotation.x=Math.PI/2;return o;};
  const ball=(p,x,y,z,r,m)=>put(p,cached('s'+r.toFixed(4),()=>new T.SphereGeometry(r,Math.max(10,seg-8),Math.max(8,seg-12))),m,x,y,z);

  // Fusiona en una sola malla les peces fixes que comparteixen material (menys crides de dibuix).
  // «bits» són les peces que el codi mou, amaga o tenyeix: es deixen soltes.
  function compact(body,bits) {
    const loose=new Set();
    for(const value of Object.values(bits||{})) if(value?.isObject3D) value.traverse(o=>loose.add(o));
    body.updateMatrixWorld(true);
    const inverse=new T.Matrix4().copy(body.matrixWorld).invert(), m=new T.Matrix4(), nm=new T.Matrix3(), v=new T.Vector3();
    const groups=new Map();
    body.traverse(o=>{
      if(!o.isMesh||o===body||loose.has(o)||o.userData.keep||!o.visible||o.children.length||o.material.map||Array.isArray(o.material)) return;
      for(let p=o.parent;p&&p!==body;p=p.parent) if(!p.visible||loose.has(p)||p.userData.keep) return;
      const g=o.geometry;
      if(!g.index||!g.attributes.normal||!g.attributes.uv||g.attributes.color) return;
      const key=o.material.uuid+'|'+o.castShadow+'|'+o.receiveShadow+'|'+o.renderOrder;
      if(!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(o);
    });
    for(const list of groups.values()) {
      if(list.length<2) continue;
      let vertices=0,indices=0;
      for(const o of list) {vertices+=o.geometry.attributes.position.count;indices+=o.geometry.index.count;}
      const position=new Float32Array(vertices*3), normal=new Float32Array(vertices*3), uv=new Float32Array(vertices*2);
      const index=new (vertices>65535?Uint32Array:Uint16Array)(indices);
      let vo=0,io=0;
      for(const o of list) {
        m.multiplyMatrices(inverse,o.matrixWorld);nm.getNormalMatrix(m);
        const g=o.geometry, P=g.attributes.position, N=g.attributes.normal, U=g.attributes.uv, I=g.index;
        for(let i=0;i<P.count;i++) {
          v.fromBufferAttribute(P,i).applyMatrix4(m);position[(vo+i)*3]=v.x;position[(vo+i)*3+1]=v.y;position[(vo+i)*3+2]=v.z;
          v.fromBufferAttribute(N,i).applyMatrix3(nm).normalize();normal[(vo+i)*3]=v.x;normal[(vo+i)*3+1]=v.y;normal[(vo+i)*3+2]=v.z;
          uv[(vo+i)*2]=U.getX(i);uv[(vo+i)*2+1]=U.getY(i);
        }
        for(let i=0;i<I.count;i++) index[io+i]=I.getX(i)+vo;
        vo+=P.count;io+=I.count;
        o.parent.remove(o);
      }
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.BufferAttribute(position,3));
      geometry.setAttribute('normal',new T.BufferAttribute(normal,3));
      geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
      geometry.setIndex(new T.BufferAttribute(index,1));
      const first=list[0], merged=new T.Mesh(geometry,first.material);
      merged.castShadow=first.castShadow;merged.receiveShadow=first.receiveShadow;merged.renderOrder=first.renderOrder;
      body.add(merged);
    }
  }

  // Taula volum ↔ alçada d'un perfil interior [[r,y]…]. El volum nominal correspon a la marca (nominalY).
  function gauge(profile,capacity,nominalY) {
    const cum=[0];
    for(let i=1;i<profile.length;i++) {
      const [r1,y1]=profile[i-1],[r2,y2]=profile[i];
      cum.push(cum[i-1]+Math.PI*(y2-y1)/3*(r1*r1+r1*r2+r2*r2));
    }
    const top=profile.at(-1)[1], floor=profile[0][1];
    function radiusAt(y) {
      for(let i=1;i<profile.length;i++) {
        const [r1,y1]=profile[i-1],[r2,y2]=profile[i];
        if(y<=y2||i===profile.length-1) return r1+(r2-r1)*(y2>y1?clamp((y-y1)/(y2-y1),0,1):1);
      }
      return profile.at(-1)[0];
    }
    function geometric(y) {
      for(let i=1;i<profile.length;i++) {
        const [r1,y1]=profile[i-1],[,y2]=profile[i];
        if(y<=y2||i===profile.length-1) {
          const t=y2>y1?clamp((y-y1)/(y2-y1),0,1):1, r=radiusAt(y1+(y2-y1)*t);
          return cum[i-1]+Math.PI*(y2-y1)*t/3*(r1*r1+r1*r+r*r);
        }
      }
      return cum.at(-1);
    }
    const scale=capacity/geometric(nominalY);
    const brim=geometric(top)*scale;
    function levelOf(volume) {
      volume=clamp(volume,0,brim);
      let low=floor,high=top;
      for(let i=0;i<24;i++){const mid=(low+high)/2;if(geometric(mid)*scale<volume)low=mid;else high=mid;}
      return (low+high)/2;
    }
    return {brim,levelOf,radiusAt,top,floor,volumeAt:y=>geometric(y)*scale};
  }

  // Graduació impresa: una banda cilíndrica amb línies i xifres a l'alçada real de cada volum.
  function printed(body,{radius,radiusTop=radius,y0,y1,arc=1.25,draw,color='#ffffff'}) {
    const canvas=document.createElement('canvas');
    canvas.width=256;canvas.height=512;
    const c=canvas.getContext('2d');
    c.strokeStyle=c.fillStyle=color;c.lineWidth=5;c.font='bold 40px Arial';c.textBaseline='middle';
    // v ∈ [0,1] mesurat de baix a dalt.
    draw({c,line(v,length=.5,width=5){c.lineWidth=width;c.beginPath();c.moveTo(256*(1-length),512*(1-v));c.lineTo(256,512*(1-v));c.stroke();},
      text(v,label,x=.04,size=40){c.font='bold '+size+'px Arial';c.textAlign='left';c.fillText(label,256*x,512*(1-v));}});
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    const band=new T.Mesh(new T.CylinderGeometry(radiusTop*1.012,radius*1.012,y1-y0,16,1,true,-arc/2,arc),
      new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false}));
    band.position.y=(y0+y1)/2;band.renderOrder=3;
    body.add(band);
    return band;
  }
  // Etiqueta de reactiu amb franja de color, nom i pictograma de perill.
  function label(body,{text,sub='',stripe='#2b6a8a',radius,y,height,arc=1.9,hazard,flat}) {
    const canvas=document.createElement('canvas');
    canvas.width=512;canvas.height=256;
    const c=canvas.getContext('2d');
    c.fillStyle='#fbfaf4';c.fillRect(0,0,512,256);
    c.fillStyle=stripe;c.fillRect(0,0,512,52);
    c.fillStyle='#1c2b2e';c.textBaseline='middle';
    const width=hazard?360:480;
    let size=74;c.font='bold '+size+'px Arial';
    const name=tr(text);
    while(c.measureText(name).width>width&&size>26){size-=4;c.font='bold '+size+'px Arial';}
    c.fillText(name,18,118);
    c.font='34px Arial';c.fillStyle='#44575a';c.fillText(tr(sub),18,198,width);
    if(hazard) {
      c.save();c.translate(428,150);c.rotate(Math.PI/4);
      c.fillStyle='#ffffff';c.strokeStyle='#d21f2b';c.lineWidth=11;c.fillRect(-52,-52,104,104);c.strokeRect(-52,-52,104,104);c.restore();
      c.fillStyle='#161616';c.textAlign='center';c.font='bold 70px Arial';
      c.fillText({flame:'🔥',corrosive:'⚠',bio:'☣',warn:'!'}[hazard]||'!',428,154);
      c.textAlign='left';
    }
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    const material=new T.MeshStandardMaterial({map,roughness:.8});
    const o=flat?new T.Mesh(new T.PlaneGeometry(flat,height),material):new T.Mesh(new T.CylinderGeometry(radius*1.015,radius*1.015,height,20,1,true,-arc/2,arc),material);
    o.position.y=y;if(flat)o.position.z=radius;
    body.add(o);
    return o;
  }

  // Dibuixa el contingut: una peça de revolució per capa que segueix la paret interior.
  function refresh(object,visible=Infinity,extra) {
    const g=object.gauge;
    object.liq||=[];
    const layers=extra?[...object.layers,extra]:object.layers;
    let filled=0,index=0;
    const topLayer=[...layers].reverse().find(layer=>layer.volume>1e-9);
    for(const layer of layers) {
      const shown=Math.max(0,Math.min(layer.volume,visible));
      visible-=shown;
      if(shown<=1e-9) continue;
      const bulk=layer.solid?(Object.keys(layer.parts).some(kind=>chem.S[kind]?.ppt)?14:1.7):1;      // un precipitat és esponjós: ocupa molt més
      const ya=g.levelOf(filled), yb=g.levelOf(filled+shown*bulk);
      filled+=shown*bulk;
      let mesh=object.liq[index];
      if(!mesh) {
        mesh=new T.Mesh(new T.BufferGeometry(),liquidMaterial());mesh.frustumCulled=false;
        mesh.renderOrder=1;mesh.receiveShadow=true;
        object.body.add(mesh);object.liq[index]=mesh;
      }
      // Menisc: el líquid puja una mica per la paret (només la capa de dalt, i si el recipient no és massa estret).
      const rb=g.radiusAt(yb), climb=layer===topLayer&&!layer.solid&&!object.opaqueWall?Math.min(.0024,rb*.14,(yb-ya)*.5):0;
      const key=ya.toFixed(4)+'/'+yb.toFixed(4)+'/'+climb.toFixed(4);
      if(mesh.userData.key!==key) {
        const points=[[0,ya],[g.radiusAt(ya),ya]];
        for(const [r,y] of object.profile) if(y>ya+1e-5&&y<yb-1e-5) points.push([r,y]);
        if(climb>1e-4) points.push([g.radiusAt(yb+climb),yb+climb],[rb*.955,yb+climb*.42],[rb*.89,yb+climb*.12],[rb*.78,yb],[0,yb]);
        else points.push([rb,yb],[0,yb]);
        mesh.geometry.dispose();
        mesh.geometry=lathe(points,object.spec?.sides||Math.max(12,seg-6));
        mesh.rotation.y=object.spec?.sides===4?Math.PI/4:0;
        mesh.userData.key=key;
      }
      const look=chem.look(layer.parts,layer.solid);
      mesh.material.color.setRGB(look.r,look.g,look.b,T.SRGBColorSpace);
      mesh.material.opacity=object.opaqueWall?1:look.opacity;
      mesh.material.transparent=mesh.material.opacity<.985;
      mesh.material.roughness=layer.solid?.95:.08;
      mesh.material.clearcoat=layer.solid?0:.6;
      mesh.castShadow=look.depth>.5;
      mesh.visible=true;
      index++;
    }
    for(let i=index;i<object.liq.length;i++) object.liq[i].visible=false;
    object.surfaceY=g.levelOf(filled);
    level(object,object.tilt?.x||0,object.tilt?.z||0);
  }

  // Pendent de la superfície del líquid en coordenades del recipient (x, z): es manté fins que es torni a cridar.
  function level(object,sx,sz) {
    if(!object.liq) return;
    const top=object.surfaceY||.01, rim=(object.spec?.height||object.height||1)*.985;
    for(const mesh of object.liq) {const u=mesh.material.userData;if(!u.level) continue;u.level.value.set(sx,sz,0,top);u.rim.value=rim;}
  }
  const inner=(points,shrink=.94)=>points.map(([r,y])=>[r*shrink,Math.max(y,points[0][1]+.0015)]);
  const steps=(capacity,count)=>{const out=[];for(let i=1;i<=count;i++)out.push(capacity*i/count);return out;};
  const units=v=>v>=1000?chem.num(v/1000)+'':chem.num(v);

  // ——— Recipients ———
  // Cada funció torna {type,capacity (µL nominals),profile (interior),nominalY,r,height,build(body)→{cap}}.
  function beaker(ml) {
    const [d,h]={50:[42,60],100:[50,70],250:[70,95],600:[90,125],1000:[105,145]}[ml];
    const r=d/2*G,H=h*G, outer=[[0,0],[r*.9,0],[r,H*.05],[r,H*.97],[r*1.05,H]];
    const profile=inner(outer), nominalY=H*.72;
    return {type:'beaker',capacity:ml*1000,profile,nominalY,r:r*1.05,height:H,name:'Vas de precipitats de '+ml+' mL',build(body,g){
      put(body,lathe(outer),mats.glass);ring(body,H,r*1.05,.0022,mats.glass);
      const spout=put(body,cached('spout'+r.toFixed(3),()=>new T.ConeGeometry(r*.24,r*.34,10,1,true)),mats.glass,0,H-.004,r*1.08);
      spout.rotation.x=1.95;
      printed(body,{radius:r,y0:0,y1:H,draw({line,text}){
        for(const v of steps(ml*1000,5)){const y=g.levelOf(v)/H;line(y,.42);text(y,units(v),.08,ml>=600?46:42);}
        text(Math.min(.94,g.levelOf(ml*1000)/H+.1),'mL',.08,34);
      }});
    }};
  }
  function cylinder(ml) {
    const [d,h]={10:[14,140],25:[21,170],50:[26,200],100:[31,255],250:[41,320],500:[53,370]}[ml];
    const r=d/2*G,H=h*G*TALL,foot=.014;
    const outer=[[0,foot],[r,foot],[r,H*.985],[r*1.12,H]];
    const profile=inner(outer,.9), nominalY=H*.86;
    return {type:'cylinder',capacity:ml*1000,profile,nominalY,r:Math.max(r*2.2,.03),height:H,name:'Proveta de '+ml+' mL',build(body,g){
      put(body,lathe(outer),mats.glass);
      put(body,cached('hex'+r.toFixed(3),()=>new T.CylinderGeometry(Math.max(r*2.1,.028),Math.max(r*2.3,.03),foot,6)),mats.glass,0,foot/2,0);
      ring(body,H,r*1.12,.0018,mats.glass);
      const major=ml<=10?10:ml<=25?5:ml<=100?10:ml<=250?5:10;
      printed(body,{radius:r,y0:0,y1:H,arc:Math.min(2.2,.035/r),draw({line,text}){
        for(let i=1;i<=major*5;i++) {
          const v=ml*1000*i/(major*5), y=g.levelOf(v)/H, big=i%5===0;
          line(y,big?.55:.28,big?5:3);
          if(big&&(major<=5||i%10===0||ml<=10)) text(y,units(v),.02,44);
        }
      }});
    }};
  }
  function flask(ml) {
    const [d,h,n]={25:[40,110,9],50:[50,140,11],100:[60,170,13],250:[80,220,15],500:[100,260,19],1000:[125,300,23]}[ml];
    const R=d/2*G,H=h*G*TALL,rn=n/2*G;
    const outer=[[0,0],[R*.62,0],[R*.9,H*.035],[R,H*.13],[R*.97,H*.22],[R*.82,H*.31],[R*.55,H*.39],[rn*1.5,H*.46],[rn,H*.52],[rn,H*.985],[rn*1.25,H]];
    const profile=inner(outer,.93), nominalY=H*.76;
    return {type:'flask',capacity:ml*1000,profile,nominalY,r:R,height:H,capped:true,name:'Matràs aforat de '+ml+' mL',build(body){
      put(body,lathe(outer),mats.glass);
      ring(body,nominalY,rn*1.02,.0012,mats.white);
      label(body,{text:ml+' mL',sub:'± '+({25:'0,04',50:'0,06',100:'0,10',250:'0,15',500:'0,25',1000:'0,40'}[ml])+' mL  20 °C',radius:R*.99,y:H*.16,height:H*.11,arc:1.1,stripe:'#3a6f8c'});
      const cap=new T.Group();cap.position.y=H;body.add(cap);
      cyl(cap,0,-.012,0,rn*.9,.03,mats.plastic,rn*.72);cyl(cap,0,.012,0,rn*1.5,.018,mats.blue);
      return {cap};
    }};
  }
  function erlenmeyer(ml) {
    const [d,h,n]={100:[64,105,22],250:[85,145,34]}[ml];
    const R=d/2*G,H=h*G,rn=n/2*G;
    const outer=[[0,0],[R*.92,0],[R,H*.04],[rn,H*.76],[rn,H*.97],[rn*1.14,H]];
    const profile=inner(outer), nominalY=H*.5;
    return {type:'erlenmeyer',capacity:ml*1000,profile,nominalY,r:R,height:H,name:'Matràs Erlenmeyer de '+ml+' mL',build(body,g){
      put(body,lathe(outer),mats.glass);ring(body,H,rn*1.14,.002,mats.glass);
      const y1=H*.7;
      printed(body,{radius:R*.97,radiusTop:g.radiusAt(y1)*1.06,y0:H*.04,y1,arc:.9,draw({line,text}){
        for(const v of steps(ml*1000,4)){const y=(g.levelOf(v)-H*.04)/(y1-H*.04);if(y<.97){line(y,.4);text(y,units(v),.1,44);}}
      }});
    }};
  }
  const tubeProfile=(r,H,cone)=>cone?[[0,0],[r*.22,H*.012],[r,H*cone],[r,H]]:[[0,0],[r*.5,r*.134],[r*.866,r*.5],[r,r],[r,H]];
  function testTube() {
    const r=8*B,H=150*B*.72, outer=tubeProfile(r,H);
    return {type:'testtube',capacity:15000,profile:inner(outer),nominalY:H*.82,r,height:H,rackable:'tube',name:'Tub d’assaig',build(body){
      put(body,lathe(outer),mats.glass);ring(body,H,r*1.04,.0016,mats.glass);
    }};
  }
  function bloodTube() {
    const r=6.5*B,H=75*B, outer=tubeProfile(r,H);
    return {type:'bloodtube',capacity:4000,profile:inner(outer),nominalY:H*.74,r,height:H,capped:true,rackable:'tube',spin:true,name:'Tub de sang',build(body){
      put(body,lathe(outer),mats.glass);
      label(body,{text:'SANG',sub:'SIM-000',radius:r,y:H*.5,height:H*.32,arc:2.6,stripe:'#b8303c'});
      const cap=new T.Group();cap.position.y=H;body.add(cap);
      cyl(cap,0,.004,0,r*1.22,.03,mats.red);cyl(cap,0,.021,0,r*1.05,.008,mats.red);
      return {cap};
    }};
  }
  function falcon(ml) {
    const [d,h]=ml===15?[17,120]:[30,115];
    const r=d/2*B,H=h*B*(ml===15?.8:.85), outer=tubeProfile(r,H,ml===15?.19:.14);
    return {type:'falcon',capacity:ml*1000,profile:inner(outer),nominalY:H*.88,r,height:H,capped:true,rackable:ml===15?'tube':'tube50',spin:ml===15,name:'Tub cònic de '+ml+' mL',build(body,g){
      put(body,lathe(outer),mats.plastic);
      printed(body,{radius:r,y0:0,y1:H,arc:1.5,color:'#1d4f9a',draw({line,text}){
        const count=ml===15?15:10;
        for(let i=1;i<=count;i++){const v=ml*1000*i/count,y=g.levelOf(v)/H,big=ml===15?i%5===0:i%2===0;line(y,big?.5:.25,big?5:3);if(big)text(y,units(v),.04,46);}
      }});
      const cap=new T.Group();cap.position.y=H;body.add(cap);
      cyl(cap,0,.006,0,r*1.16,.034,mats.blue);
      return {cap};
    }};
  }
  // Cubeta d'espectrofotòmetre (secció quadrada, dues cares esmerilades).
  function cuvette() {
    const side=.056,H=.142,r=side/2*Math.SQRT2, outer=[[0,0],[r,0],[r,H]];
    return {type:'owncuvette',capacity:3500,profile:inner(outer,.88),nominalY:H*.74,r:side/2,height:H,sides:4,name:'Cubeta d’espectrofotòmetre',build(body){
      const wall=put(body,lathe(outer,4),mats.plastic);wall.rotation.y=Math.PI/4;
      for(const x of [-1,1]) box(body,x*side*.5,H*.5,0,.0012,H*.92,side*.82,mats.ldpe);
      box(body,0,.004,0,side*1.02,.008,side*1.02,mats.plastic);
    }};
  }
  function eppendorf(ml) {
    const [d,h]={.5:[8,30],1.5:[10.8,39],2:[10.8,40]}[ml];
    const r=d/2*B,H=h*B, outer=ml===2?tubeProfile(r,H):tubeProfile(r,H,.46);
    return {type:'eppendorf',capacity:ml*1000,profile:inner(outer,.9),nominalY:H*.86,r,height:H,capped:true,rackable:'micro',name:'Tub Eppendorf de '+String(ml).replace('.',',')+' mL',build(body,g){
      put(body,lathe(outer,Math.max(12,seg-10)),mats.plastic);
      ring(body,H,r*1.1,.002,mats.plastic);
      if(ml>=1.5) printed(body,{radius:r,y0:0,y1:H,arc:1.6,color:'#2a3f52',draw({line,text}){
        for(const v of [500,1000,1500].filter(x=>x<=ml*1000)){const y=g.levelOf(v)/H;line(y,.4,6);text(y,chem.num(v/1000),.04,70);}
      }});
      // Tapa amb frontissa: tancada sobre la boca o oberta al darrere.
      const hinge=new T.Group();hinge.position.set(0,H,-r*1.05);body.add(hinge);
      const lid=cyl(hinge,0,.003,r*1.05,r*1.12,.006,mats.plastic,r*1.12,16);
      cyl(hinge,0,-.004,r*1.05,r*.86,.01,mats.plastic,r*.8,16);
      box(hinge,0,.001,0,r*.7,.003,r*.5,mats.plastic);
      lid.userData.lid=true;
      return {setCap(closed){hinge.rotation.x=closed?0:-2.3;}};
    }};
  }
  function washBottle(kind,text,stripe,sub,hazard) {
    const r=37*G,H=165*G;
    const outer=[[0,0],[r*.94,0],[r,H*.03],[r,H*.66],[r*.9,H*.74],[r*.5,H*.84],[r*.46,H*.9]];
    return {type:'washbottle',capacity:500000,profile:inner(outer,.96),nominalY:H*.6,r,height:H*1.25,squirt:kind,name:text,build(body){
      put(body,lathe(outer),mats.ldpe);
      cyl(body,0,H*.93,0,r*.56,H*.07,stripe==='#c8283a'?mats.red:stripe==='#e8742a'?mats.orange:stripe==='#d0b21c'?mats.yellow:stripe==='#2f9a63'?mats.bio:mats.blue);
      const curve=new T.CatmullRomCurve3([[0,H*.06,0],[0,H*.96,0],[0,H*1.13,0],[.012,H*1.2,.012],[.05,H*1.2,.05],[.085,H*1.12,.085]].map(p=>new T.Vector3(...p)));
      put(body,new T.TubeGeometry(curve,24,.0042,8),mats.ldpe);
      label(body,{text,sub,radius:r,y:H*.36,height:H*.34,stripe,hazard:hazard||(kind==='ethanol'?'flame':kind==='bleach'?'corrosive':null)});
      return {nozzle:new T.Vector3(.085,H*1.12,.085)};
    }};
  }
  function dropper(kind,text,sub) {
    const r=16.5*G*1.25,H=70*G*1.25;
    const outer=[[0,0],[r*.92,0],[r,H*.04],[r,H*.6],[r*.55,H*.74],[r*.52,H*.84]];
    const tint='#'+chem.S[kind].color.toString(16).padStart(6,'0');
    return {type:'dropper',capacity:30000,profile:inner(outer),nominalY:H*.58,r,height:H*1.2,drops:kind,name:text,build(body){
      put(body,lathe(outer),kind==='oil'?mats.glass:mats.amber);
      cyl(body,0,H*.89,0,r*.62,H*.11,mats.black);
      ball(body,0,H*1.04,0,r*.42,mats.rubber).scale.set(1,1.5,1);
      label(body,{text,sub:sub||(kind==='oil'?'n = 1,515':'colorant'),radius:r,y:H*.32,height:H*.42,arc:2.4,stripe:tint});
    }};
  }
  function jar(kind,text,sub) {
    const r=43*G,H=130*G;
    const outer=[[0,0],[r*.95,0],[r,H*.03],[r,H*.8],[r*.86,H*.86],[r*.86,H*.93]];
    return {type:'solidjar',capacity:400000,profile:inner(outer,.95),nominalY:H*.8,r,height:H,capped:true,solid:kind,opaqueWall:true,name:text,build(body){
      put(body,lathe(outer),mats.hdpe);
      label(body,{text,sub,radius:r,y:H*.42,height:H*.44,arc:2.2,stripe:'#2f6d9c'});
      const cap=new T.Group();cap.position.y=H*.93;body.add(cap);
      cyl(cap,0,.008,0,r*.95,.03,mats.blue);
      return {cap};
    }};
  }
  function weighBoat() {
    const w=46*G*1.5;
    const outer=[[0,0],[w*.38,0],[w*.5,.012]];
    return {type:'weighboat',capacity:30000,profile:[[0,.001],[w*.36,.001],[w*.48,.012]],nominalY:.011,r:w*.5,height:.014,tare:1.42,name:'Navecilla de pesada',build(body){
      const shell=mats.white.clone();shell.side=T.DoubleSide;shell.flatShading=true;
      put(body,lathe(outer,4),shell).rotation.y=Math.PI/4;
    }};
  }
  function funnel() {
    const r=38*G,H=120*G;
    return {type:'funnel',r,height:H,name:'Embut de vidre',build(body){
      put(body,lathe([[.006,0],[.006,H*.5],[r,H]]),mats.glass);
      ring(body,H,r,.002,mats.glass);
      const paper=put(body,lathe([[.004,H*.52],[r*.93,H*1.02]],18),mats.paper);
      paper.material=mats.paper.clone();paper.material.side=T.DoubleSide;paper.visible=false;
      const residue=put(body,lathe([[0,H*.56],[r*.25,H*.6],[0,H*.66]],12),mats.salt);residue.visible=false;
      return {paper,residue};
    }};
  }

  // ——— Instruments ———
  function spatula() {
    return {type:'spatula',r:.02,height:.03,long:true,name:'Espàtula cullera',build(body){
      const handle=cyl(body,0,.012,0,.0045,.2,mats.steel,.0045,10);handle.rotation.z=Math.PI/2;
      const spoon=ball(body,.118,.012,0,.02,mats.steel);spoon.scale.set(1.25,.28,.8);
      const blade=box(body,-.115,.012,0,.05,.003,.02,mats.steel);blade.userData.keep=true;
      const load=ball(body,.118,.02,0,.016,mats.salt);load.scale.set(1.15,.5,.75);load.visible=false;
      return {load};
    }};
  }
  function pasteur() {
    const H=.2;
    return {type:'pasteur',r:.014,height:H,capacityMax:3000,upright:true,name:'Pipeta Pasteur de 3 mL',build(body){
      put(body,lathe([[.0012,0],[.0025,H*.3],[.0052,H*.55],[.0052,H*.7]],12),mats.ldpe);
      const bulb=ball(body,0,H*.84,0,.014,mats.ldpe);bulb.scale.set(1,2.1,1);
      const liquid=cyl(body,0,H*.35,0,.0038,H*.5,new T.MeshPhysicalMaterial({roughness:.1}),.0016,10);liquid.visible=false;
      return {liquid,bulb,tipY:0};
    }};
  }
  function serological(ml) {
    const [d,l]={5:[7,300],10:[9.5,320],25:[14,340]}[ml];
    const r=d/2*G*1.15,H=l*G*.92;
    return {type:'serological',r:r*1.4,height:H,capacityMax:ml*1000,upright:true,name:'Pipeta graduada de '+ml+' mL',build(body){
      put(body,lathe([[.0014,0],[r*.5,H*.05],[r,H*.1],[r,H*.93],[r*.7,H*.95],[r*.7,H]],14),mats.glass);
      ring(body,H*.965,r*.72,.0012,ml===5?mats.blue:ml===10?mats.orange:mats.white);
      printed(body,{radius:r,y0:H*.1,y1:H*.9,arc:Math.min(2.4,.02/r),color:'#1b2a3a',draw({line,text}){
        for(let i=0;i<=ml*2;i++){const y=1-i/(ml*2)*.96-.02;line(y,i%2?.3:.6,i%2?3:5);if(i%(ml>10?10:2)===0)text(y,String(i/2),.02,ml>10?40:34);}
      }});
      const liquid=new T.Mesh(new T.CylinderGeometry(r*.82,r*.82,1,12),new T.MeshPhysicalMaterial({roughness:.1}));
      liquid.visible=false;liquid.renderOrder=1;body.add(liquid);
      return {liquid,span:[H*.1,H*.9]};
    }};
  }
  function pump(ml) {
    const color={2:mats.blue,10:mats.green,25:mats.red}[ml];
    return {type:'pump',r:.03,height:.2,fits:ml,upright:true,name:'Pera de succió (pi-pump) de '+ml+' mL',build(body){
      cyl(body,0,.018,0,.013,.036,mats.rubber,.009);
      cyl(body,0,.095,0,.017,.13,color);
      const wheel=cyl(body,.016,.085,0,.02,.012,mats.white,.02,18);wheel.rotation.x=Math.PI/2;
      const rack=box(body,0,.19,0,.012,.09,.008,mats.white);
      box(body,-.02,.05,0,.014,.03,.01,mats.white);
      return {wheel,rack};
    }};
  }
  function rod() {
    return {type:'stirrod',r:.012,height:.3,upright:true,name:'Vareta de vidre',build(body){
      cyl(body,0,.15,0,.0045,.3,mats.glass,.0045,10);
    }};
  }
  function marker() {
    return {type:'marker',r:.012,height:.02,long:true,name:'Retolador permanent',build(body){
      const b=cyl(body,0,.011,0,.008,.14,mats.black,.008,12);b.rotation.z=Math.PI/2;
      const c=cyl(body,.085,.011,0,.0085,.035,mats.blue,.0085,12);c.rotation.z=Math.PI/2;
    }};
  }
  function lensPaper() {
    return {type:'lenspaper',r:.05,height:.012,name:'Paper per a lents',build(body){
      box(body,0,.006,0,.11,.012,.075,mats.card);box(body,0,.0125,0,.1,.001,.065,mats.paper);
    }};
  }
  function coverslips() {
    return {type:'coverslips',r:.035,height:.02,name:'Cobreobjectes',build(body){
      box(body,0,.009,0,.06,.018,.06,mats.plastic);box(body,0,.006,0,.045,.008,.045,mats.glass);
    }};
  }
  function filterPack() {
    return {type:'filterpack',r:.06,height:.02,name:'Filtres de paper',build(body){
      cyl(body,0,.008,0,.06,.016,mats.card);cyl(body,0,.018,0,.055,.004,mats.paper);
    }};
  }
  function slideBox() {
    return {type:'slidebox',r:.09,height:.05,name:'Caixa de preparacions',build(body){
      box(body,0,.022,0,.17,.044,.12,mats.blue);
      for(let i=0;i<7;i++) box(body,-.066+i*.022,.047,0,.003,.012,.1,mats.glass);
      const lid=new T.Group();lid.position.set(0,.044,-.06);body.add(lid);
      box(lid,0,.004,.06,.172,.008,.122,mats.blue);lid.rotation.x=-1.9;
    }};
  }

  // ——— Suports ———
  function rack(kind) {
    const spec={
      tube:{cols:6,rows:2,gap:.056,hole:.0245,h:.13,color:mats.blue,name:'Gradeta de tubs'},
      tube50:{cols:3,rows:1,gap:.098,hole:.043,h:.12,color:mats.green,name:'Gradeta de tubs de 50 mL'},
      micro:{cols:6,rows:3,gap:.043,hole:.0162,h:.06,color:mats.orange,name:'Gradeta d’Eppendorf'}
    }[kind];
    const w=spec.cols*spec.gap+.02,d=spec.rows*spec.gap+.02;
    const slots=[];
    for(let j=0;j<spec.rows;j++) for(let i=0;i<spec.cols;i++) slots.push([(i-(spec.cols-1)/2)*spec.gap,(j-(spec.rows-1)/2)*spec.gap]);
    return {type:'rack',holds:kind,slots,slotY:kind==='micro'?.016:.012,r:Math.max(w,d)/2,height:spec.h,footprint:[w,d],name:spec.name,build(body){
      // Placa superior foradada: es dibuixa amb un Shape perquè es vegin els forats.
      const shape=new T.Shape();
      shape.moveTo(-w/2,-d/2);shape.lineTo(w/2,-d/2);shape.lineTo(w/2,d/2);shape.lineTo(-w/2,d/2);shape.closePath();
      for(const [x,z] of slots){const hole=new T.Path();hole.absarc(x,z,spec.hole,0,Math.PI*2,true);shape.holes.push(hole);}
      const plate=new T.ExtrudeGeometry(shape,{depth:.006,bevelEnabled:false,curveSegments:10});
      for(const y of kind==='micro'?[spec.h-.006]:[spec.h-.006,spec.h*.5]) {const o=put(body,plate,spec.color,0,y,0);o.rotation.x=Math.PI/2;o.position.y=y+.006;}
      box(body,0,.004,0,w,.008,d,spec.color);
      for(const x of [-1,1]) box(body,x*(w/2-.004),spec.h/2,0,.008,spec.h,d,spec.color);
    }};
  }

  return {compact,T,mats,G,B,gauge,refresh,level,printed,label,put,cyl,box,ring,ball,lathe,
    beaker,cylinder,flask,erlenmeyer,testTube,bloodTube,falcon,eppendorf,cuvette,washBottle,dropper,jar,weighBoat,funnel,
    spatula,pasteur,serological,pump,rod,marker,lensPaper,coverslips,filterPack,slideBox,rack};
};
