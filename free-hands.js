// Mans en primera persona del mode lliure: pell o guant de nitril, màniga de bata i postures d'agafada.
window.labHands = ({T,parent,camera,mats}) => {
  const K=1.8;                                    // escala de la mà respecte a la mida real
  // Textures procedurals de la pell (taques suaus i plecs fins) i arrugues del guant.
  let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
  function canvasTexture(size,draw,color) {
    const c=document.createElement('canvas');c.width=c.height=size;draw(c.getContext('2d'),size);
    const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(3,3);t.anisotropy=4;if(color)t.colorSpace=T.SRGBColorSpace;return t;
  }
  const skinMap=canvasTexture(256,(g,s)=>{
    g.fillStyle='#ffffff';g.fillRect(0,0,s,s);
    for(let i=0;i<260;i++) {
      const x=rnd()*s,y=rnd()*s,r=7+rnd()*24,red=rnd()<.55;
      for(const [dx,dy] of [[0,0],[s,0],[-s,0],[0,s],[0,-s]]) {
        const q=g.createRadialGradient(x+dx,y+dy,0,x+dx,y+dy,r);
        q.addColorStop(0,red?'rgba(205,104,96,.075)':'rgba(236,206,150,.085)');q.addColorStop(1,'rgba(255,255,255,0)');
        g.fillStyle=q;g.fillRect(x+dx-r,y+dy-r,2*r,2*r);
      }
    }
  },true);
  const skinBump=canvasTexture(256,(g,s)=>{
    g.fillStyle='#808080';g.fillRect(0,0,s,s);g.lineCap='round';
    for(let i=0;i<1500;i++) {
      const x=rnd()*s,y=rnd()*s,a=(rnd()<.5?.5:-.6)+(rnd()-.5)*.5,l=4+rnd()*11;
      g.strokeStyle='rgba(52,52,52,'+(.12+rnd()*.2)+')';g.lineWidth=.6+rnd()*.7;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);g.stroke();
    }
    g.fillStyle='rgba(40,40,40,.22)';for(let i=0;i<900;i++) g.fillRect(rnd()*s,rnd()*s,1,1);
  });
  const gloveBump=canvasTexture(256,(g,s)=>{
    g.fillStyle='#808080';g.fillRect(0,0,s,s);g.lineCap='round';
    for(let i=0;i<70;i++) {
      const x=rnd()*s,y=rnd()*s,a=(rnd()-.5)*.7,l=30+rnd()*70;
      g.strokeStyle=rnd()<.5?'rgba(170,170,170,.35)':'rgba(70,70,70,.3)';g.lineWidth=1.5+rnd()*2.5;
      g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+Math.cos(a)*l*.5,y+Math.sin(a)*l*.5+(rnd()-.5)*14,x+Math.cos(a)*l,y+Math.sin(a)*l);g.stroke();
    }
  });
  const skin=new T.MeshPhysicalMaterial({color:0xd9a184,map:skinMap,bumpMap:skinBump,bumpScale:.55,vertexColors:true,roughness:.52,sheen:.5,sheenColor:new T.Color(0xffd0bd),sheenRoughness:.55,
    clearcoat:.1,clearcoatRoughness:.45,emissive:0x4a1810,emissiveIntensity:.4});
  const nail=new T.MeshPhysicalMaterial({color:0xe9bdae,roughness:.28,clearcoat:1,clearcoatRoughness:.12});
  const nitrile=mats.nitrile, fabric=mats.fabric;
  const sleeveBare=skin.clone();sleeveBare.vertexColors=false;sleeveBare.map=null;   // braç: sense colors per vèrtex ni taques estirades
  const scrub=mats.fabric.clone();scrub.color.set(0x2c6f8c);   // màniga curta del pijama sanitari
  const L1=.5, L2=.46;                             // braç i avantbraç (escala de l'escena)
  const surface=skin.clone();                     // material compartit de la mà: canvia entre pell i nitril
  const foam=new T.MeshPhysicalMaterial({color:0xffffff,roughness:.6,transparent:true,opacity:.85});
  const capsule=(r,l)=>new T.CapsuleGeometry(r,l,5,12);
  const state={gloves:false,coat:false,wet:false,soap:false};
  const v=new T.Vector3(),elbow=new T.Vector3(),span=new T.Vector3(),shoulder=new T.Vector3(),dir=new T.Vector3(),pole=new T.Vector3(),wristPoint=new T.Vector3(),q=new T.Quaternion(),e=new T.Euler(),yawQ=new T.Quaternion(),up=new T.Vector3(0,1,0);

  // ——— Geometria: falanges amb artells i tou del dit, palmell modelat i peces foses per estalviar crides de dibuix ———
  const cache=new Map();
  const colour=(geometry,fn)=>{const p=geometry.attributes.position,c=new Float32Array(p.count*3);for(let i=0;i<p.count;i++){const k=fn(p.getX(i),p.getY(i),p.getZ(i));c[i*3]=k[0];c[i*3+1]=k[1];c[i*3+2]=k[2];}geometry.setAttribute('color',new T.BufferAttribute(c,3));return geometry;};
  const M=(x,y,z,sx,sy,sz,rx=0,ry=0)=>new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,0)),new T.Vector3(sx,sy,sz));
  function merge(parts) {
    let count=0,indices=0;
    const ready=parts.map(([geometry,matrix])=>{const g=geometry.clone();if(matrix)g.applyMatrix4(matrix);count+=g.attributes.position.count;indices+=g.index.count;return g;});
    const P=new Float32Array(count*3),N=new Float32Array(count*3),U=new Float32Array(count*2),C=new Float32Array(count*3).fill(1),I=new Uint16Array(indices);
    let at=0,ia=0;
    for(const g of ready) {
      P.set(g.attributes.position.array,at*3);N.set(g.attributes.normal.array,at*3);U.set(g.attributes.uv.array,at*2);
      if(g.attributes.color) C.set(g.attributes.color.array,at*3);
      for(let i=0;i<g.index.count;i++) I[ia++]=g.index.getX(i)+at;
      at+=g.attributes.position.count;g.dispose();
    }
    const out=new T.BufferGeometry();
    out.setAttribute('position',new T.BufferAttribute(P,3));out.setAttribute('normal',new T.BufferAttribute(N,3));out.setAttribute('uv',new T.BufferAttribute(U,2));out.setAttribute('color',new T.BufferAttribute(C,3));
    out.setIndex(new T.BufferAttribute(I,1));
    return out;
  }
  // Falange al llarg de −z: artell a la base, cintura al mig i, a l'última, tou arrodonit que s'aprima.
  function phalanx(r,length,k) {
    const key=[r.toFixed(4),length.toFixed(4),k].join('/');
    if(cache.has(key)) return cache.get(key);
    const L=length+r*(k===2?.55:1.15), taper=k===2?.2:.07;
    const radius=t=>r*(1+.08*Math.exp(-(((t-.05)/.13)**2))+(k<2?.06*Math.exp(-(((t-.98)/.12)**2)):0))*(1-.06*Math.sin(Math.PI*t))*(1-taper*t*t);
    const points=[];
    for(let i=0;i<=3;i++){const a=i/3*Math.PI/2;points.push([Math.sin(a)*radius(0),-Math.cos(a)*radius(0)*.8]);}
    for(let i=1;i<=10;i++){const t=i/10;points.push([radius(t),t*L]);}
    const end=radius(1);
    for(let i=1;i<=5;i++){const a=i/5*Math.PI/2;points.push([Math.cos(a)*end,L+Math.sin(a)*end*(k===2?1:.8)]);}
    const g=new T.LatheGeometry(points.map(([x,y])=>new T.Vector2(Math.max(1e-5,x),y)),14);
    g.rotateX(-Math.PI/2);g.scale(1,k===2?.9:.94,1);
    colour(g,(x,y,z)=>{
      const t=Math.min(1,Math.max(0,-z/L));
      let m=1,red=0;
      if(y>0) m-=.1*Math.exp(-(((t-.04)/.05)**2))+(k<2?.08*Math.exp(-(((t-.97)/.05)**2)):0);      // plecs dels artells al dors
      else m-=.07*Math.exp(-(((t-.02)/.04)**2));                                                   // plec palmar
      if(k===2) red=.5*t*(y<0?1:.5);                                                                // tou del dit més rosat
      if(k===0&&y>0) red+=.25*Math.exp(-(((t-.05)/.12)**2));
      return [m*(1+.03*red),m*(1-.07*red),m*(1-.06*red)];
    });
    cache.set(key,g);return g;
  }
  function palmGeometry() {
    if(cache.has('palm')) return cache.get('palm');
    const g=new T.SphereGeometry(1,40,26), p=g.attributes.position, sq=v=>Math.sign(v)*Math.pow(Math.abs(v),.6);
    const tint=new Float32Array(p.count*3);
    for(let i=0;i<p.count;i++) {
      const u=sq(p.getX(i)), w=sq(p.getZ(i)), y=p.getY(i), a=Math.pow(Math.abs(y),.75);
      let Y,red;
      if(y>=0) {                                   // dors: més pla, amb els tendons i els artells marcats
        Y=a*(.0108+.0026*(.5-w*.5))+a*.0009*Math.cos(u*Math.PI*3.3+.4)*(1-Math.abs(w)*.6);
        red=.35*Math.exp(-(((w+.85)/.22)**2));
      } else {                                     // palmell: taló, eminència tenar i hipotenar, coixinets sota els dits
        const heel=Math.exp(-(((w-.8)/.45)**2)), thenar=Math.exp(-((((u+.6)/.42)**2)+(((w-.3)/.62)**2))), hypo=Math.exp(-((((u-.72)/.38)**2)+(((w-.25)/.75)**2))), pads=Math.exp(-(((w+.82)/.22)**2));
        Y=-a*(.0098+.004*heel+.0082*thenar+.0036*hypo+.0026*pads);
        red=.5*thenar+.4*hypo+.45*pads+.25*heel;
      }
      p.setXYZ(i,u*.0405*(1-.15*Math.max(0,w)**2)-.002*Math.max(0,w),Y,w*.05-.047);
      tint[i*3]=1+.02*red;tint[i*3+1]=1-.075*red;tint[i*3+2]=1-.065*red;
    }
    g.setAttribute('color',new T.BufferAttribute(tint,3));g.computeVertexNormals();
    const parts=[[g,null],[new T.CapsuleGeometry(.024,.03,5,14),M(0,0,.03,1.12,1,.72,Math.PI/2)]];
    const ball=colour(new T.SphereGeometry(1,12,10),()=>[1.01,.94,.95]);
    for(let i=0;i<4;i++) {const x=-.0295+i*.0192, R=[.0080,.0083,.0078,.0069][i]*1.22;parts.push([ball,M(x,.0035,-.088+Math.abs(i-1.3)*.007,R,R*.8,R)]);}
    parts.push([new T.SphereGeometry(1,12,10),M(-.031,-.004,-.058,.012,.0085,.02,0,.35)]);          // membrana entre el polze i l'índex
    const out=merge(parts);cache.set('palm',out);return out;
  }
  function cuffGeometry() {
    if(cache.has('cuff')) return cache.get('cuff');
    const out=merge([[new T.CylinderGeometry(.031,.034,.05,18,1,true),null],[new T.TorusGeometry(.0318,.0024,8,20),M(0,.025,0,1,1,1,Math.PI/2)]]);   // vora enrotllada del guant
    cache.set('cuff',out);return out;
  }
  const nailGeometry=new T.SphereGeometry(1,10,8);

  function build(side) {
    const root=new T.Group();                     // posició i orientació de la mà al món
    const flip=new T.Group();flip.scale.set(side*K,K,K);root.add(flip);
    const add=(g,geometry,material,x,y,z)=>{const o=new T.Mesh(geometry,material);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;g.add(o);return o;};
    // Palmell (dits cap a −z, palmell cap avall, polze cap a −x): una sola peça amb canell i artells.
    add(flip,palmGeometry(),surface,0,0,0);
    const cuff=add(flip,cuffGeometry(),nitrile,0,0,.07);cuff.rotation.x=Math.PI/2;cuff.scale.set(1.12,1,.82);
    const fingers=[];
    const lengths=[[.043,.026,.021],[.048,.030,.022],[.044,.028,.021],[.034,.021,.018]];
    for(let i=0;i<4;i++) {
      const x=-.0295+i*.0192, radius=[.0080,.0083,.0078,.0069][i];
      let joint=new T.Group();joint.position.set(x,.001,-.09+Math.abs(i-1.3)*.007);joint.rotation.y=(1.4-i)*.04;flip.add(joint);
      const chain=[];
      lengths[i].forEach((length,k)=>{
        const r=radius*(1-k*.11);
        add(joint,phalanx(r,length,k),surface,0,0,r*.3);
        chain.push(joint);
        const next=new T.Group();next.position.set(0,0,-length-r*.55);joint.add(next);
        if(k===2) {const n=add(joint,nailGeometry,nail,0,r*.6,-length*.7);n.scale.set(r*.74,r*.22,r);n.userData.nail=true;n.castShadow=false;}
        joint=next;
      });
      fingers.push(chain);
    }
    const thumbBase=new T.Group();thumbBase.position.set(-.036,-.004,-.03);flip.add(thumbBase);
    add(thumbBase,phalanx(.0105,.034,1),surface,0,0,.006);
    const thumbTip=new T.Group();thumbTip.position.set(0,0,-.043);thumbBase.add(thumbTip);
    add(thumbTip,phalanx(.0092,.029,2),surface,0,0,.004);
    const tn=add(thumbTip,nailGeometry,nail,0,.0056,-.022);tn.scale.set(.0068,.0021,.0098);tn.userData.nail=true;tn.castShadow=false;
    const bubbles=new T.Group();flip.add(bubbles);
    for(let i=0;i<9;i++) {const b=add(bubbles,new T.SphereGeometry(.008+(i%3)*.004,8,6),foam,Math.sin(i*2.4)*.03,.014+(i%2)*.006,-.05+Math.cos(i*1.7)*.045);b.castShadow=false;}
    bubbles.visible=false;
    // Avantbraç: peça independent que va del canell al colze (fora de la vista).
    const forearm=new T.Mesh(new T.CylinderGeometry(.03*K,.043*K,1,18),sleeveBare);
    forearm.castShadow=true;forearm.receiveShadow=true;
    const upper=new T.Mesh(new T.CylinderGeometry(.051*K,.058*K,1,16),scrub);
    const joint=new T.Mesh(new T.SphereGeometry(.045*K,14,10),sleeveBare);
    const sleeveCuff=new T.Mesh(new T.CylinderGeometry(.044*K,.046*K,.03,18),fabric);
    forearm.add(sleeveCuff);sleeveCuff.position.y=.47;sleeveCuff.scale.y=1/1;
    parent.add(root,forearm,upper,joint);
    return {side,root,flip,fingers,thumbBase,thumbTip,forearm,upper,joint,sleeveCuff,cuff,bubbles,
      tip:-lengths[0][2]-.007,pinch:new T.Vector3(),
      pose:{curl:[.3,.35,.4,.45],thumb:[.3,.2]},pos:new T.Vector3(),quat:new T.Quaternion(),started:false};
  }
  const right=build(1), left=build(-1);
  const all=[right,left];

  const poses={
    idle:{curl:[.28,.34,.4,.46],thumb:[.25,.2]},
    open:{curl:[.06,.08,.1,.14],thumb:[.05,.05]},
    grip:{curl:[.62,.66,.7,.76],thumb:[.75,.35]},
    wide:{curl:[.36,.4,.44,.5],thumb:[.5,.2]},
    pinch:{curl:[.95,1.05,1.15,1.2],thumb:[.95,.55]},
    press:{curl:[1.0,1.1,1.15,1.2],thumb:[.2,.9]},
    rub:{curl:[.2,.25,.3,.35],thumb:[.3,.2]}
  };
  const wrap={curl:[.6,.64,.68,.74],thumb:[.75,.35]};
  function applyPose(hand,target,rate) {
    const p=hand.pose;
    for(let i=0;i<4;i++) p.curl[i]+=(target.curl[i]-p.curl[i])*rate;
    for(let i=0;i<2;i++) p.thumb[i]+=(target.thumb[i]-p.thumb[i])*rate;
    hand.fingers.forEach((chain,i)=>{
      const c=p.curl[i];
      chain[0].rotation.x=-c*.95;chain[1].rotation.x=-c*1.15;chain[2].rotation.x=-c*.8;
    });
    // El polze s'oposa als dits: gira cap avall (cap al palmell) i cap endins.
    hand.thumbBase.rotation.set(-p.thumb[0]*.55,.75-p.thumb[0]*.35,-p.thumb[0]*.9);
    hand.thumbTip.rotation.x=-p.thumb[1]*.9;
  }

  // Punt de pinça (entre la punta de l'índex i la del polze) en coordenades de la mà: l'eina fina hi passa.
  for(const hand of all) {
    const keep={curl:[...hand.pose.curl],thumb:[...hand.pose.thumb]};
    applyPose(hand,poses.pinch,1);
    hand.root.updateMatrixWorld(true);
    const a=hand.fingers[0][2].localToWorld(new T.Vector3(0,0,hand.tip)), b=hand.thumbTip.localToWorld(new T.Vector3(0,0,-.036));
    hand.pinch.copy(hand.root.worldToLocal(a.add(b).multiplyScalar(.5)));
    applyPose(hand,keep,1);
  }

  function refreshMaterials() {
    surface.copy(state.gloves?nitrile:skin);
    if(state.gloves) {surface.bumpMap=gloveBump;surface.bumpScale=.9;}
    for(const hand of all) {
      hand.cuff.visible=state.gloves;
      hand.flip.traverse(o=>{if(o.userData.nail)o.visible=!state.gloves;});
      hand.forearm.material=hand.joint.material=state.coat?fabric:sleeveBare;
      hand.upper.material=state.coat?fabric:scrub;
      hand.forearm.scale.x=hand.forearm.scale.z=state.coat?1.22:1;
      hand.sleeveCuff.visible=state.coat;
      hand.bubbles.visible=state.soap;
    }
    surface.roughness=state.wet&&!state.gloves?.22:surface.roughness;
    surface.needsUpdate=true;
  }
  refreshMaterials();

  let action=null;                                // animació temporal de les dues mans (fregar, posar-se els guants…)
  function play(kind,duration,done) {action={kind,start:performance.now(),duration,done};}

  // held: {position (món), radius, gripY, style} o null. yaw de la càmera en radians.
  function update(now,dt,yaw,held) {
    yawQ.setFromAxisAngle(up,yaw);
    const rate=Math.min(1,dt*14);
    const sway=Math.sin(now*.0016)*.004;
    let busy=null;
    if(action) {
      const t=(now-action.start)/action.duration;
      if(t>=1) {const done=action.done;action=null;done?.();}
      else busy={kind:action.kind,t};
    }
    for(const hand of all) {
      const side=hand.side;
      let pose=poses.idle;
      if(busy) {
        // Les dues mans al centre, palmell contra palmell, amb un moviment de fregament.
        const rub=Math.sin(now*.018)*.035;
        v.set(side*(.062+(busy.kind==='rub'?Math.abs(Math.sin(now*.009))*.016:.028)),-.3,-.62+side*(busy.kind==='rub'?rub*1.4:0)).applyQuaternion(camera.quaternion).add(camera.position);
        hand.pos.copy(v);
        e.set(.5,side*.25,side*-1.25+Math.sin(now*.012)*.12*side,'YXZ');
        hand.quat.copy(camera.quaternion).multiply(q.setFromEuler(e));
        pose=poses.rub;
      } else if(held&&side===1) {
        const style=held.style||'grip';
        const radius=held.radius||.03, thin=style==='pinch';
        // Agafada: palmell contra el recipient; en pinça, les puntes dels dits sobre l'eina.
        if(style==='handle') e.set(-.55,.6,-.8,'YXZ');
        else e.set(thin?-.18:-.06,.14,-Math.PI/2+.08,'YXZ');
        hand.quat.copy(held.quaternion).multiply(q.setFromEuler(e));
        if(thin||style==='handle') {
          hand.pos.set(0,held.gripY||0,0).applyQuaternion(held.quaternion).add(held.position).sub(v.copy(hand.pinch).applyQuaternion(hand.quat));
          pose=poses.pinch;
        } else {
          v.set(radius+.012*K,held.gripY||0,Math.min(.05*K,radius*.9)).applyQuaternion(held.quaternion).add(held.position);
          hand.pos.copy(v);
          // Com més prim el recipient, més es tanquen els dits.
          const c=Math.min(1.1,.38+.021/radius);
          wrap.curl[0]=c;wrap.curl[1]=c+.04;wrap.curl[2]=c+.08;wrap.curl[3]=c+.14;
          pose=style==='press'?poses.press:wrap;
        }
      } else {
        v.set(side*.3,-.43+sway*side,-.7).applyQuaternion(camera.quaternion).add(camera.position);
        hand.pos.copy(v);
        e.set(.42,side*.22,side*-.34,'YXZ');
        hand.quat.copy(camera.quaternion).multiply(q.setFromEuler(e));
      }
      if(!hand.started) {hand.root.position.copy(hand.pos);hand.root.quaternion.copy(hand.quat);hand.started=true;}
      hand.root.position.lerp(hand.pos,rate);
      hand.root.quaternion.slerp(hand.quat,rate);
      applyPose(hand,pose,rate);
      // Braç de dos ossos: espatlla fixa sota la vista, colze cap avall i enfora.
      wristPoint.set(0,0,.06*K).applyQuaternion(hand.root.quaternion).add(hand.root.position);
      shoulder.set(side*.27,-.46,.16).applyQuaternion(yawQ).add(camera.position);
      dir.copy(wristPoint).sub(shoulder);
      const d=Math.max(.05,dir.length());dir.multiplyScalar(1/d);
      let l1=L1,l2=L2;const most=(L1+L2)*.985;
      if(d>most){l1*=d/most;l2*=d/most;}
      const along=(l1*l1-l2*l2+d*d)/(2*d), out=Math.sqrt(Math.max(0,l1*l1-along*along));
      pole.set(side*.75,-1,.35).applyQuaternion(yawQ);pole.addScaledVector(dir,-pole.dot(dir)).normalize();
      elbow.copy(shoulder).addScaledVector(dir,along).addScaledVector(pole,out);
      const length=limb(hand.forearm,elbow,wristPoint);
      limb(hand.upper,shoulder,elbow);
      hand.joint.position.copy(elbow);
      hand.sleeveCuff.scale.y=1/Math.max(.05,length);
    }
  }

  // Cilindre unitari estirat de «from» a «to» (+y cap a «to»).
  function limb(mesh,from,to) {
    span.copy(to).sub(from);
    const length=Math.max(1e-4,span.length());
    mesh.position.copy(from).addScaledVector(span,.5);
    mesh.scale.y=length;
    mesh.quaternion.setFromUnitVectors(up,span.multiplyScalar(1/length));
    return length;
  }
  function setVisible(visible) {for(const hand of all){hand.root.visible=hand.forearm.visible=hand.upper.visible=hand.joint.visible=visible;}}
  function hideRight(hidden) {right.root.visible=!hidden&&left.root.visible;right.forearm.visible=right.upper.visible=right.joint.visible=right.root.visible;}
  function set(next) {Object.assign(state,next);refreshMaterials();}
  setVisible(false);
  return {debug:{right,left},state,set,update,play,setVisible,hideRight,busy:()=>Boolean(action),skin,nitrile:mats.nitrile};
};
