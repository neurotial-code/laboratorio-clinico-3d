// Física del mode lliure: caiguda, rebot, bolcada, rodolament, cops entre peces i trencament del vidre.
// Sense biblioteques externes: cada cos és una esfera al centre de la peça que xoca amb la geometria real de la sala
// (raigs contra les malles estàtiques) i amb la resta de material. Només treballa mentre alguna peça es mou.
window.labPhysics = ({T,room,world,samples,hooks}) => {
  const GRAVITY=9.81, BOUNDS={x0:-6.62,x1:6.62,z0:-4.08,z1:4.08};
  const ray=new T.Raycaster(), hits=[];
  const up=new T.Vector3(0,1,0), down=new T.Vector3(0,-1,0);
  const v1=new T.Vector3(), v2=new T.Vector3(), v3=new T.Vector3(), nrm=new T.Vector3(), dir=new T.Vector3();
  const qYaw=new T.Quaternion(), qTilt=new T.Quaternion(), qRoll=new T.Quaternion(), axisZ=new T.Vector3(0,0,1);
  const bodies=[];
  let colliders=null;

  // ——— Geometria estàtica ———
  function scan() {
    colliders=[];
    room.updateMatrixWorld(true);
    const sphere=new T.Sphere();
    room.traverse(o=>{
      if(!o.isMesh||!o.geometry||o.isSkinnedMesh) return;
      const material=Array.isArray(o.material)?o.material[0]:o.material;
      if(!material||(material.transparent&&(material.opacity??1)<.12)||material.isMeshBasicMaterial&&material.transparent) return;
      let inWorld=false, allowed=false;
      for(let n=o;n;n=n.parent) {
        if(n.userData.labItem||n.userData.noCollide) return;
        if(n.userData.collide) allowed=true;
        if(n===world) inWorld=true;
      }
      if(inWorld&&!allowed) return;
      if(!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      sphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
      colliders.push({mesh:o,center:sphere.center.clone(),radius:sphere.radius});
    });
  }
  const shown=o=>{for(let n=o;n;n=n.parent) if(!n.visible) return false;return true;};
  // Primer impacte d'un raig amb la sala. Torna {point,normal,distance} o null.
  const result={point:new T.Vector3(),normal:new T.Vector3(),distance:0};
  function cast(origin,direction,far) {
    if(!colliders) scan();
    ray.set(origin,direction);ray.near=0;ray.far=far;
    let best=null;
    for(const c of colliders) {
      const reach=c.radius+far;
      if(c.center.distanceToSquared(origin)>reach*reach||!shown(c.mesh)) continue;
      hits.length=0;
      c.mesh.raycast(ray,hits);
      for(const h of hits) if(!best||h.distance<best.distance) best=h;
    }
    let distance=best?best.distance:Infinity;
    if(best) {
      result.point.copy(best.point);
      if(best.face&&best.instanceId==null) result.normal.copy(best.face.normal).transformDirection(best.object.matrixWorld);
      else result.normal.copy(direction).negate();
      if(result.normal.dot(direction)>0) result.normal.negate();
    }
    // Terra i parets com a plans (xarxa de seguretat: res no surt de la sala).
    const plane=(coordinate,value,nx,ny,nz)=>{
      const speed=direction[coordinate];
      if(Math.abs(speed)<1e-6) return;
      const t=(value-origin[coordinate])/speed;
      if(t<0||t>far||t>=distance) return;
      if(speed*(coordinate==='x'?nx:coordinate==='y'?ny:nz)>0) return;
      distance=t;result.point.copy(origin).addScaledVector(direction,t);result.normal.set(nx,ny,nz);
    };
    plane('y',0,0,1,0);plane('x',BOUNDS.x0,1,0,0);plane('x',BOUNDS.x1,-1,0,0);plane('z',BOUNDS.z0,0,0,1);plane('z',BOUNDS.z1,0,0,-1);
    if(distance===Infinity) return null;
    result.distance=distance;
    return result;
  }

  // ——— Cossos ———
  const kindOf=object=>hooks.shape(object);         // 'vessel' (dret o tombat), 'stick' (sempre tombat) o 'flat' (no bolca)
  function add(object,{velocity,spin=0,topple=false,from}={}) {
    let b=bodies.find(x=>x.object===object);
    const H=Math.max(.012,object.spec?.height||object.height||.05), r=Math.max(.008,object.r||.02);
    const shape=kindOf(object);
    if(!b) {
      b={object,H,r,shape,vel:new T.Vector3(),c:new T.Vector3(),heading:0,tilt:0,roll:0,spin:0,mode:'fly',pose:'upright',age:0,quiet:0};
      b.lyingR=shape==='stick'?Math.max(.008,(object.spec?.r||r)*.6):shape==='flat'?H/2:r;
      b.R=T.MathUtils.clamp(shape==='flat'?Math.min(r,H/2+.01):Math.min(r,H/2),.012,.09);
      bodies.push(b);
      // Postura de partida a partir de com és ara a l'escena.
      object.body.updateMatrixWorld(true);
      v1.set(0,1,0).applyQuaternion(object.body.quaternion);
      if(shape==='flat') {b.tilt=0;b.heading=object.body.rotation.y;b.c.copy(object.body.position);b.c.y+=H/2;}
      else {
        b.tilt=Math.acos(T.MathUtils.clamp(v1.y,-1,1));
        b.heading=b.tilt>.05?Math.atan2(v1.z,-v1.x):object.body.rotation.y;
        b.c.copy(object.body.position).addScaledVector(v1,H/2);
      }
      b.pose=b.tilt>.9?'lying':'upright';
    }
    if(velocity) b.vel.copy(velocity);
    if(from==='rest'&&b.mode!=='ground') b.floor=object.fallen?object.fallen.y:object.body.position.y-(shape==='stick'?b.lyingR:0);
    b.spin=spin;b.mode=from==='rest'?'ground':'fly';b.quiet=0;b.age=0;
    if(topple&&shape==='vessel') b.pose='lying';
    if(shape==='stick') b.pose='lying';
    if(velocity&&(b.spin||topple)&&Math.hypot(velocity.x,velocity.z)>.05&&b.tilt<.05) b.heading=Math.atan2(velocity.z,-velocity.x);
    delete object.fallen;
    return b;
  }
  function remove(b) {const i=bodies.indexOf(b);if(i>=0) bodies.splice(i,1);}
  function release(object) {const b=bodies.find(x=>x.object===object);if(b) remove(b);}
  const axisOf=(b,out)=>{qYaw.setFromAxisAngle(up,b.heading);qTilt.setFromAxisAngle(axisZ,b.tilt);return out.set(0,1,0).applyQuaternion(qYaw.multiply(qTilt));};
  function draw(b) {
    const body=b.object.body;
    qYaw.setFromAxisAngle(up,b.heading);qTilt.setFromAxisAngle(axisZ,b.tilt);
    body.quaternion.copy(qYaw).multiply(qTilt);
    if(b.roll) {qRoll.setFromAxisAngle(up,b.roll);body.quaternion.multiply(qRoll);}
    v1.set(0,1,0).applyQuaternion(body.quaternion);
    body.position.copy(b.c).addScaledVector(v1,-b.H/2);
  }
  // Alçada del centre sobre la superfície segons la inclinació.
  const lift=b=>b.shape==='flat'?b.H/2:Math.abs(Math.cos(b.tilt))*b.H/2+Math.abs(Math.sin(b.tilt))*b.lyingR;

  // Altres peces en repòs amb què pot topar.
  function obstacle(b,from,to) {
    for(const o of samples) {
      if(o===b.object||!o.body.visible||o.gone||o.holder||o.installation||o.slot!=null||o.attachedTo||o.onVessel||o===hooks.held()||o.type==='puddle'||o.type==='shards'||o.type==='towel') continue;
      if(o.body.parent!==world) continue;
      const other=bodies.find(x=>x.object===o);
      if(other&&other.mode==='fly') continue;
      const p=o.body.position, H=o.fallen?o.r*2:(o.spec?.height||o.height||.05), y0=o.fallen?p.y-o.r:p.y;
      if(to.y<y0-b.R||to.y>y0+H+b.R) continue;
      const dx=to.x-p.x, dz=to.z-p.z, reach=b.R+o.r*(o.fallen?1.2:1);
      const d2=dx*dx+dz*dz;
      if(d2>=reach*reach) continue;
      // Ja estava a dins (p. ex. neix tocant-la): no compta.
      const fx=from.x-p.x, fz=from.z-p.z;
      if(fx*fx+fz*fz<reach*reach*.9&&b.age<.12) continue;
      const d=Math.sqrt(d2)||1e-4;
      return {object:o,nx:dx/d,nz:dz/d,reach,p};
    }
    return null;
  }

  function impact(b,speed,surfaceY,pointY) {
    const info=hooks.material(b.object);
    hooks.sound(info.glass?'clink':info.metal?'clang':'thud',speed,b.c);
    if(info.breaks&&speed>info.breaks) {
      v1.copy(b.c);v1.y=pointY;
      remove(b);
      hooks.onBreak(b.object,v1.clone(),speed);
      return true;
    }
    if(b.object.type==='rack'&&speed>2.4) hooks.onScatter(b.object,b.vel);
    return false;
  }

  function settle(b) {
    remove(b);
    const o=b.object, body=o.body;
    b.roll=0;
    if(b.shape==='vessel') b.tilt=b.pose==='lying'?Math.PI/2:0;
    else if(b.shape==='stick') b.tilt=Math.PI/2;
    else b.tilt=0;
    b.c.y=b.floor+lift(b);
    draw(b);
    if(b.shape==='stick'||b.shape==='flat'||b.pose!=='lying') {
      // Postura de repòs pròpia de la peça (les eines llargues descansen ajagudes).
      if(o.restRot) {o.restRot.y=b.heading;body.rotation.copy(o.restRot);}
      body.position.set(b.c.x,b.floor+(b.shape==='stick'?b.lyingR:0),b.c.z);
      if(b.shape==='stick') {v1.set(0,1,0).applyQuaternion(body.quaternion);body.position.addScaledVector(v1,-b.H/2);body.position.y=b.floor+b.lyingR;}
    } else o.fallen={y:b.floor};
    o.rest.copy(body.position);
    hooks.onSettle(o,b);
  }

  function integrate(b,h) {
    b.age+=h;
    if(b.mode==='fly') {
      b.vel.y-=GRAVITY*h;
      const length=b.vel.length()*h;
      if(length>1e-6) {
        dir.copy(b.vel).normalize();
        v2.copy(b.c).addScaledVector(dir,length);
        const hit=cast(b.c,dir,length+b.R);
        const item=obstacle(b,b.c,v2);
        if(item&&(!hit||hit.distance>length*.5+b.R)) {
          knock(b,item);
        } else if(hit) {
          nrm.copy(hit.normal);
          const vn=b.vel.dot(nrm), speed=-vn;
          b.c.copy(hit.point).addScaledVector(nrm,b.R*1.002);
          if(impact(b,speed,hit.point.y,hit.point.y)) return;
          const info=hooks.material(b.object);
          b.vel.addScaledVector(nrm,-(1+info.bounce)*vn);
          // Fregament tangencial de l'impacte.
          v3.copy(nrm).multiplyScalar(b.vel.dot(nrm));
          b.vel.sub(v3).multiplyScalar(.72).add(v3);
          b.spin*=.55;
          if(nrm.y>.7&&Math.abs(b.vel.y)<1.1) {
            // Aterra: decideix si queda dret o tombat.
            b.floor=hit.point.y;b.mode='ground';b.vel.y=0;
            const slide=Math.hypot(b.vel.x,b.vel.z);
            if(b.shape==='vessel') {
              const tilted=Math.abs(Math.sin(b.tilt))>.33||Math.cos(b.tilt)<0;
              const steady=b.r/b.H>.13;
              if(b.pose==='lying'||tilted||slide>.5||speed>3.1||!steady&&(slide>.25||speed>2.2)||hooks.stands&&!hooks.stands(b.object)) {
                if(b.pose!=='lying'&&slide>.05&&b.tilt<.05) b.heading=Math.atan2(b.vel.z,-b.vel.x);
                b.pose='lying';
              }
            }
            if(b.shape==='stick') b.pose='lying';
          }
        } else b.c.copy(v2);
      }
      if(b.spin) b.tilt+=b.spin*h;
      if(b.c.y<-.5) {b.c.y=b.R;b.vel.set(0,0,0);b.floor=0;b.mode='ground';}
      else if(b.age>8&&b.mode==='fly') {const g=cast(b.c,down,4);b.floor=g?g.point.y:0;b.vel.set(0,0,0);b.mode='ground';}
    } else {
      // A terra o sobre un moble: llisca o rodola fins a aturar-se.
      const target=b.shape==='flat'?0:b.pose==='lying'?Math.PI/2:0;
      let tilt=((b.tilt+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
      if(target&&tilt<0) {tilt=-tilt;b.heading+=Math.PI;}
      if(Math.abs(tilt)>Math.PI*.75&&!target) b.pose='lying';
      b.tilt=tilt+(target-tilt)*Math.min(1,h*11);
      if(b.pose==='lying'&&b.shape==='vessel'&&!b.spilled&&b.tilt>=1.0) {b.spilled=true;hooks.onTopple(b.object,b.c,b.floor,axisOf(b,v3));}
      const speed=Math.hypot(b.vel.x,b.vel.z);
      if(speed>1e-4) {
        // Un cilindre tombat rodola de costat i frena molt més de punta.
        let drag=5.5;
        if(b.pose==='lying'&&b.shape!=='flat') {
          axisOf(b,v1);v1.y=0;v1.normalize();
          const along=b.vel.x*v1.x+b.vel.z*v1.z;
          const px=b.vel.x-v1.x*along, pz=b.vel.z-v1.z*along, side=Math.hypot(px,pz);
          const a2=Math.max(0,Math.abs(along)-6*h)*Math.sign(along), s2=Math.max(0,side-1.1*h);
          b.vel.x=v1.x*a2+(side>1e-5?px/side*s2:0);b.vel.z=v1.z*a2+(side>1e-5?pz/side*s2:0);
          // Sentit del gir segons cap on rodola.
          b.roll+=(v1.x*pz-v1.z*px>0?1:-1)*side*h/Math.max(.01,b.lyingR);
          drag=0;
        }
        if(drag) {const k=Math.max(0,speed-drag*h)/speed;b.vel.x*=k;b.vel.z*=k;}
        const step=Math.hypot(b.vel.x,b.vel.z)*h;
        if(step>1e-6) {
          dir.set(b.vel.x,0,b.vel.z).normalize();
          v2.copy(b.c).addScaledVector(dir,step);
          const wall=cast(b.c,dir,step+b.R);
          const item=obstacle(b,b.c,v2);
          if(item) knock(b,item);
          else if(wall&&wall.normal.y<.5) {
            nrm.copy(wall.normal);nrm.y=0;nrm.normalize();
            const vn=b.vel.x*nrm.x+b.vel.z*nrm.z;
            b.vel.x-=1.35*vn*nrm.x;b.vel.z-=1.35*vn*nrm.z;
            if(-vn>.6) hooks.sound(hooks.material(b.object).glass?'clink':'thud',-vn,b.c);
          } else b.c.copy(v2);
        }
      }
      // Suport sota la peça: si s'acaba la taula, cau.
      v2.copy(b.c);v2.y=b.floor+.05;
      const ground=cast(v2,down,.16);
      if(!ground) {b.mode='fly';b.vel.y=0;if(b.shape==='vessel'&&Math.hypot(b.vel.x,b.vel.z)>.2)b.spin=3;return;}
      b.floor=ground.point.y;
      b.c.y=b.floor+lift(b);
      const resting=Math.hypot(b.vel.x,b.vel.z)<.04&&Math.abs(b.tilt-target)<.03;
      b.quiet=resting?b.quiet+h:0;
      if(b.quiet>.12||b.age>9) {settle(b);return;}
    }
    draw(b);
  }

  // Cop contra una altra peça: la fixa o pesant fa de paret; la lleugera surt empesa i pot bolcar.
  function knock(b,item) {
    const o=item.object, speed=Math.hypot(b.vel.x,b.vel.z);
    b.c.x=item.p.x+item.nx*(item.reach+.002);b.c.z=item.p.z+item.nz*(item.reach+.002);
    const vn=b.vel.x*item.nx+b.vel.z*item.nz;
    const heavy=o.fixed||hooks.material(o).heavy||!hooks.movable(o);
    if(vn<0) {b.vel.x-=(heavy?1.4:1.25)*vn*item.nx;b.vel.z-=(heavy?1.4:1.25)*vn*item.nz;}
    b.vel.multiplyScalar(heavy?.75:.6);
    hooks.sound(hooks.material(o).glass||hooks.material(b.object).glass?'clink':'thud',Math.max(speed,Math.abs(b.vel.y)*.5),b.c);
    if(heavy||speed<.35) return;
    v1.set(-item.nx*speed*.55,0,-item.nz*speed*.55);
    add(o,{velocity:v1,topple:speed>.7||o.r/(o.spec?.height||o.height||.05)<.2,from:'rest'});
  }

  function step(dt) {
    if(!bodies.length) return false;
    dt=Math.min(dt,.04);
    for(const b of [...bodies]) {
      const n=Math.min(8,Math.max(1,Math.ceil(b.vel.length()*dt/(b.R*1.4))));
      for(let i=0;i<n&&bodies.includes(b);i++) integrate(b,dt/n);
    }
    return true;
  }
  function clear() {bodies.length=0;}
  function finish(limit=600) {let guard=0;while(bodies.length&&guard++<limit) step(1/60);return guard;}

  return {add,step,cast,clear,finish,scan,release,active:()=>bodies.length>0,moving:object=>bodies.some(b=>b.object===object),bodies};
};
