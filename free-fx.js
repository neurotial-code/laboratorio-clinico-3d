// Efectes visuals de la química lliure: bombolles dins del líquid, escuma, fums i vapor. Tot procedural i amb molt poques crides de dibuix.
// labFreeFx({T,world}) → {bubbles, foam, fumes, stop, update, clear, count}
window.labFreeFx = ({T,world}) => {
  const soft=(()=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
    const c=canvas.getContext('2d'), g=c.createRadialGradient(32,32,2,32,32,31);
    g.addColorStop(0,'rgba(255,255,255,.9)');g.addColorStop(.45,'rgba(255,255,255,.42)');g.addColorStop(1,'rgba(255,255,255,0)');
    c.fillStyle=g;c.fillRect(0,0,64,64);
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;return texture;
  })();
  const ring=(()=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
    const c=canvas.getContext('2d');
    c.strokeStyle='rgba(255,255,255,.95)';c.lineWidth=7;c.beginPath();c.arc(32,32,24,0,Math.PI*2);c.stroke();
    c.fillStyle='rgba(255,255,255,.28)';c.beginPath();c.arc(32,32,24,0,Math.PI*2);c.fill();
    c.fillStyle='rgba(255,255,255,.9)';c.beginPath();c.arc(23,23,5,0,Math.PI*2);c.fill();
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;return texture;
  })();
  const LIMIT={bubbles:5,foam:4,fumes:4};
  const live=[];
  const world3=new T.Vector3();
  const count=kind=>live.filter(e=>e.kind===kind).length;
  const find=(kind,object,tag)=>live.find(e=>e.kind===kind&&e.object===object&&(tag==null||e.tag===tag));
  const radiusAt=(object,y)=>Math.max(.004,(object.gauge?.radiusAt?object.gauge.radiusAt(y):object.r*.8)*.82);
  const surface=object=>Math.max(.006,object.surfaceY||object.spec?.nominalY*.3||.02);

  // Bombolles que pugen pel líquid (en coordenades del recipient: es mouen amb ell).
  function bubbles(object,seconds=3,strength=1) {
    let e=find('bubbles',object);
    const now=performance.now();
    if(!e) {
      if(count('bubbles')>=LIMIT.bubbles) return;
      const n=42, position=new Float32Array(n*3).fill(-9), speed=new Float32Array(n);
      const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(position,3));
      const points=new T.Points(geometry,new T.PointsMaterial({map:ring,size:.014,transparent:true,opacity:.95,depthWrite:false,color:0xffffff,sizeAttenuation:true}));
      points.frustumCulled=false;points.renderOrder=.5;       // després del vidre i abans del líquid, que les tenyeix
      object.body.add(points);
      e={kind:'bubbles',object,points,position,speed,n,until:0,strength:0,spawn:0};
      live.push(e);
    }
    e.until=Math.max(e.until,now+seconds*1000);e.strength=Math.max(e.strength*.6,strength);
    e.points.material.size=.012+.005*Math.min(2,e.strength);
  }
  // Capa d'escuma sobre el líquid. «height» en metres; creix i després es desfà.
  function foam(object,height=.03,seconds=9) {
    let e=find('foam',object);
    if(!e) {
      if(count('foam')>=LIMIT.foam) return null;
      const mesh=new T.Mesh(new T.CylinderGeometry(1,1,1,20,1),new T.MeshStandardMaterial({color:0xfbfbf4,roughness:1}));
      mesh.renderOrder=2;object.body.add(mesh);
      e={kind:'foam',object,mesh,height:0,target:0,until:0};
      live.push(e);
    }
    e.target=Math.min(.4,Math.max(e.target,height));e.until=performance.now()+seconds*1000;
    return e;
  }
  // Fums (clor, groc verdós) o vapor (blanc) que surten de la boca del recipient.
  function fumes(object,tag='steam',seconds=4) {
    let e=find('fumes',object,tag);
    if(!e) {
      if(count('fumes')>=LIMIT.fumes) return;
      const n=20, position=new Float32Array(n*3).fill(-9), color=new Float32Array(n*4), age=new Float32Array(n).fill(9), drift=new Float32Array(n*2);
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.BufferAttribute(position,3));geometry.setAttribute('color',new T.BufferAttribute(color,4));
      const points=new T.Points(geometry,new T.PointsMaterial({map:soft,size:tag==='steam'?.13:.17,transparent:true,vertexColors:true,depthWrite:false,sizeAttenuation:true}));
      points.frustumCulled=false;points.renderOrder=4;
      world.add(points);
      e={kind:'fumes',object,tag,points,position,color,age,drift,n,until:0,spawn:0,tint:tag==='chlorine'?[.74,.84,.25,.55]:[.9,.92,.94,.5]};
      live.push(e);
    }
    e.until=Math.max(e.until,performance.now()+seconds*1000);
  }
  // Esquitxos: gotes balístiques al punt d'impacte (un sol objecte de punts per esquitx).
  function splash(x,y,z,rgb,strength=1) {
    if(count('splash')>=4) return;
    const n=Math.round(8+10*Math.min(1.6,strength)), position=new Float32Array(n*3), velocity=new Float32Array(n*3);
    for(let i=0;i<n;i++) {
      const a=Math.random()*6.283, v=(.25+Math.random()*.55)*Math.min(1.5,.6+strength*.5);
      position[i*3]=x;position[i*3+1]=y+.004;position[i*3+2]=z;
      velocity[i*3]=Math.cos(a)*v*.55;velocity[i*3+1]=v*(.9+Math.random()*.8);velocity[i*3+2]=Math.sin(a)*v*.55;
    }
    const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(position,3));
    const material=new T.PointsMaterial({map:soft,size:.011+.006*Math.min(1.5,strength),transparent:true,opacity:.9,depthWrite:false,sizeAttenuation:true});
    material.color.setRGB(Math.min(1,rgb.r*.8+.2),Math.min(1,rgb.g*.8+.2),Math.min(1,rgb.b*.8+.2),T.SRGBColorSpace);
    const points=new T.Points(geometry,material);points.frustumCulled=false;points.renderOrder=3;world.add(points);
    live.push({kind:'splash',object:{body:points},points,position,velocity,n,floor:y-.002,age:0});
  }
  function remove(e) {
    live.splice(live.indexOf(e),1);
    const node=e.points||e.mesh;
    node.parent?.remove(node);node.geometry.dispose();node.material.dispose();
  }
  function stop(object) {for(const e of live.filter(x=>x.object===object)) remove(e);}
  function clear() {for(const e of [...live]) remove(e);}

  function update(now,dt) {
    for(const e of [...live]) {
      const object=e.object;
      if(e.kind==='splash') {
        e.age+=dt;
        for(let i=0;i<e.n;i++) {
          e.velocity[i*3+1]-=5.5*dt;
          e.position[i*3]+=e.velocity[i*3]*dt;e.position[i*3+1]=Math.max(e.floor,e.position[i*3+1]+e.velocity[i*3+1]*dt);e.position[i*3+2]+=e.velocity[i*3+2]*dt;
          if(e.position[i*3+1]<=e.floor) {e.velocity[i*3]=0;e.velocity[i*3+2]=0;}
        }
        e.points.geometry.attributes.position.needsUpdate=true;e.points.material.opacity=Math.max(0,.9*(1-e.age/.55));
        if(e.age>=.55) remove(e);
        continue;
      }
      if(object.gone||!object.body.visible) {remove(e);continue;}
      if(e.kind==='bubbles') {
        const top=surface(object), on=now<e.until&&top>.008;
        let alive=0;
        e.spawn+=dt*(10+22*e.strength);
        for(let i=0;i<e.n;i++) {
          let y=e.position[i*3+1];
          if(y>-1) {
            y+=e.speed[i]*dt;
            if(y>=top) y=-9; else alive++;
            e.position[i*3+1]=y;
          } else if(on&&e.spawn>=1) {
            e.spawn-=1;
            const y0=.004+Math.random()*top*.5, a=Math.random()*6.283, d=Math.sqrt(Math.random())*radiusAt(object,y0);
            e.position[i*3]=Math.cos(a)*d;e.position[i*3+1]=y0;e.position[i*3+2]=Math.sin(a)*d;
            e.speed[i]=.05+Math.random()*.09;alive++;
          }
        }
        e.spawn=Math.min(e.spawn,3);
        e.points.geometry.attributes.position.needsUpdate=true;
        if(!on&&!alive) remove(e);
      } else if(e.kind==='foam') {
        const top=surface(object), on=now<e.until;
        e.height+=((on?e.target:0)-e.height)*Math.min(1,dt*(on?2.2:.5));
        if(!on) e.target=0;
        if(!on&&e.height<.0015) {remove(e);continue;}
        const rim=(object.spec?.height||object.height||.1), h=Math.max(.001,e.height), shown=Math.min(h,Math.max(.002,rim-top+.012));
        const r=radiusAt(object,Math.min(top+shown*.5,rim*.98))/.82*.97;
        e.mesh.position.set(0,top+shown/2,0);e.mesh.scale.set(r,shown,r);
        e.over=top+h>rim+.004;
      } else {
        const on=now<e.until;
        object.body.getWorldPosition(world3);
        const mouthY=world3.y+(object.spec?.height||object.height||.1);
        let alive=0;
        e.spawn+=dt*7;
        for(let i=0;i<e.n;i++) {
          if(e.age[i]<2.6) {
            e.age[i]+=dt;alive++;
            e.position[i*3]+=e.drift[i*2]*dt;e.position[i*3+1]+=(.16-.03*e.age[i])*dt;e.position[i*3+2]+=e.drift[i*2+1]*dt;
            const fade=Math.max(0,Math.min(1,e.age[i]*4)*(1-e.age[i]/2.6));
            e.color[i*4+3]=e.tint[3]*fade;
          } else if(on&&e.spawn>=1) {
            e.spawn-=1;e.age[i]=0;alive++;
            const spread=(object.r||.04)*.5;
            e.position[i*3]=world3.x+(Math.random()-.5)*spread;e.position[i*3+1]=mouthY+.01;e.position[i*3+2]=world3.z+(Math.random()-.5)*spread;
            e.drift[i*2]=(Math.random()-.5)*.05;e.drift[i*2+1]=(Math.random()-.5)*.05;
            e.color[i*4]=e.tint[0];e.color[i*4+1]=e.tint[1];e.color[i*4+2]=e.tint[2];e.color[i*4+3]=0;
          } else e.color[i*4+3]=0;
        }
        e.spawn=Math.min(e.spawn,2);
        e.points.geometry.attributes.position.needsUpdate=true;e.points.geometry.attributes.color.needsUpdate=true;
        if(!on&&!alive) remove(e);
      }
    }
  }
  return {bubbles,foam,fumes,splash,stop,update,clear,count,active:()=>live.length,find};
};
