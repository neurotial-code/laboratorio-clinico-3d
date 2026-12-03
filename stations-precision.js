window.makeLabPrecisionStations = ({T,tools,m,grp,mesh,box,cyl,sign,material,stationButton,stationPart,addItem}) => {
  const formatMass = mass => new Intl.NumberFormat('ca-ES', {minimumFractionDigits:3, maximumFractionDigits:3}).format(mass) + ' g';
  const within = (value,min,max) => Math.min(max,Math.max(min,value));
  const specimenNames = ['Lletra a','Fils creuats','Cèl·lules simulades','Frotis de sang','Bacteris grampositius','Bacteris gramnegatius','Sediment urinari'];
  const powers = ['4×','10×','40×','100×'];
  const steel = material(0x9ca9a6,{metalness:.63,roughness:.36});
  const black = material(0x243b36,{roughness:.74});
  const ceramic = material(0xebece0,{roughness:.54});
  const glass = new T.MeshPhysicalMaterial({color:0xc2ece6,transparent:true,opacity:.40,roughness:.12,depthWrite:false,clearcoat:.77,side:T.DoubleSide});
  const dyes = [material(0x3f433d),material(0x8d7060),material(0xa85989),material(0xb0607a),material(0x5a3a9a),material(0xc8506a),material(0xc9b27a)];
  const poweredLens = material(0xefdbab,{emissive:0xffd382,emissiveIntensity:0,roughness:.29});
  const balance=tools.balance;
  const microscope=tools.microscope;

  const pan=grp(balance,0,.259,-.048);
  const panSurface=cyl(pan,0,0,0,.261,.008,steel);
  stationPart(panSurface,'pan','Plat de pesada');
  const bowlAnchor=grp(pan,0,.012,0);
  const loadAnchor=grp(pan,0,.031,0);
  stationButton('balance','tare','TARA',-.326,.131,.461,.19,.075);
  stationButton('balance','weigh','PESA',.318,.131,.461,.19,.075);
  stationButton('balance','zero','ZERO',-.326,.035,.462,.19,.06);
  stationButton('balance','clear','NETEJA',.318,.035,.462,.19,.06);
  const bubble=grp(balance,-.428,.223,.275);
  cyl(bubble,0,0,0,.045,.02,steel);
  cyl(bubble,0,.013,0,.034,.013,glass);
  mesh(bubble,new T.SphereGeometry(.014,12,8),material(0xb2d1bd),0,.017,0);
  stationPart(bubble,'zero','Nivell i zero');

  function dish(body) {
    mesh(body,new T.LatheGeometry([
      [0,.001],[.052,.001],[.102,.008],[.123,.023],[.126,.027],[.12,.028],[.101,.013],[.048,.006],[0,.006]
    ].map(([x,y])=>new T.Vector2(x,y)),40),glass,0,0,0);
  }
  addItem({id:'weigh-dish',name:'Vidre de rellotge · 18,420 g',type:'weigh-dish',mass:18.420,at:[-3.54,.96,.85],r:.13,height:.026,build:dish});
  addItem({id:'weigh-beaker',name:'Vas de precipitats · 45,108 g',type:'weigh-dish',mass:45.108,at:[-3.20,.96,.91],r:.085,height:.14,build(body){
    mesh(body,new T.CylinderGeometry(.075,.067,.135,28,1,true),glass,0,.073,0);
    cyl(body,0,.008,0,.068,.015,glass);
    for(let i=0;i<5;i++) box(body,.016,.034+i*.02,.074,.022,.005,.002,ceramic,false);
  }});
  addItem({id:'weigh-sample',name:'Mostra de pesada',type:'weigh-sample',mass:5.300,at:[-2.83,.96,.89],r:.069,height:.069,build(body){
    cyl(body,0,.008,0,.063,.016,ceramic);
    mesh(body,new T.DodecahedronGeometry(.043,1),material(0xaf9678,{roughness:.84}),0,.043,0);
  }});

  function grossMass(api) {
    return (api.mounted('dish')?.mass||0)+(api.mounted('load')?.mass||0);
  }
  function balanceReading(api,settled=false) {
    const gross=grossMass(api);
    const net=gross-(api.state.tare||0);
    api.state.grossMass=gross;
    api.state.netMass=net;
    const dish=api.mounted('dish');
    api.value.vessel=dish?.id==='weigh-beaker'?'Vas de precipitats':dish?'Vidre de rellotge':'Sense recipient';
    api.value.sample=api.mounted('load')?.mass||0;
    api.value.tare=api.state.tare||0;
    api.display(formatMass(net));
    return settled?'Lectura estable: '+formatMass(net):formatMass(net);
  }
  function placeOnBalance(api) {
    if(!api.held) {
      if(api.mounted('load')) api.unmount('load');
      else if(api.mounted('dish')) api.unmount('dish');
      else api.note('Agafa el vidre, el vas o la mostra i col·loca’l al centre del plat.');
      balanceReading(api);
      return;
    }
    const {held}=api;
    if(api.accepts?.(held)) {
      if(api.mounted('dish')||api.mounted('load')) {api.note('Buida el plat abans de posar-hi una altra peça.');return;}
      if(api.mount('dish',bowlAnchor)===false) return;
      api.note(held.name+' al plat · '+balanceReading(api)+'.');
      return;
    }
    if(held.type==='weigh-dish') {
      if(api.mounted('dish')||api.mounted('load')) {api.note('Buida el plat abans de canviar el recipient.');return;}
      if(api.mount('dish',bowlAnchor)===false) return;
      const reading=balanceReading(api);
      api.done('mount','Recipient centrat al plat · '+reading+'.');
      return;
    }
    if(held.type==='weigh-sample') {
      if(api.mounted('load')) {api.note('Retira la mostra que ja hi ha al plat.');return;}
      held.mass=api.guide?.sampleMass??5.300;
      const dish=api.mounted('dish');
      loadAnchor.position.y=dish?.id==='weigh-beaker'?.022:dish?.id==='weigh-dish'?.021:.008;
      if(api.mount('load',loadAnchor)===false) return;
      const reading=balanceReading(api);
      api.done('mount',(api.guide?.sampleLabel||'Mostra')+' al plat · '+reading+'.');
      return;
    }
    api.note('Aquest plat admet el vidre de rellotge, el vas i la mostra de pesada.');
  }

  const originalStage=microscope.children.find(o=>Math.abs(o.position.y-.485)<.001 && Math.abs(o.position.z-.08)<.001);
  const originalSlide=microscope.children.find(o=>Math.abs(o.position.y-.55)<.001 && Math.abs(o.position.z-.12)<.001);
  if(originalStage) microscope.remove(originalStage);
  if(originalSlide) microscope.remove(originalSlide);
  const stage=grp(microscope,0,.484,.085);
  const stageSurface=box(stage,0,0,0,.61,.067,.48,black);
  stationPart(stageSurface,'stage','Platina');
  const slideTrack=grp(stage,0,.035,.081);
  box(slideTrack,0,.009,0,.31,.013,.21,steel);
  for(const x of [-.135,.135])box(slideTrack,x,.021,0,.027,.025,.21,black);
  const slideAnchor=grp(slideTrack,0,.017,0);
  stationPart(slideTrack,'stage','Suport del portaobjectes');

  const sourceLens=cyl(microscope,0,.181,.16,.091,.029,poweredLens);
  const objectiveWheel=grp(microscope,0,.858,.062);
  for(const child of [...microscope.children]) {
    if(Math.abs(child.position.y-.754)<.001 || Math.abs(child.position.y-.89)<.001) microscope.remove(child);
  }
  cyl(objectiveWheel,0,0,0,.15,.046,steel);
  const objectiveBands=[m.red,m.amber,m.blue,ceramic];
  for(let i=0;i<4;i++) {
    const angle=i*Math.PI/2;
    const length=[.105,.123,.150,.172][i];
    const x=Math.sin(angle)*.10,z=Math.cos(angle)*.10;
    cyl(objectiveWheel,x,-length/2-.022,z,.030,length,steel,.025);
    cyl(objectiveWheel,x,-length+.001,z,.029,.012,objectiveBands[i]);
    cyl(objectiveWheel,x,-length-.019,z,.020,.022,black,.014);
  }
  stationPart(objectiveWheel,'objective','Revòlver dels objectius');
  for(const x of [-.139,.139]) {
    const eye=grp(microscope,x,1.349,.229);
    eye.rotation.x=.685;
    cyl(eye,0,0,0,.083,.036,black);
    cyl(eye,0,.021,0,.055,.010,glass);
    stationPart(eye,'observe','Ocular · observa el camp');
  }

  const focusWheels=[];
  for(const [x,dir] of [[-.316,-1],[.316,1]]) {
    const wheel=grp(microscope,x,.384,.25);
    wheel.rotation.x=Math.PI/2;
    cyl(wheel,0,0,0,.069,.043,black);
    cyl(wheel,0,.026,0,.046,.017,steel);
    box(wheel,0,.038,0,.042,.006,.010,ceramic);
    stationPart(wheel,dir>0?'focus-up':'focus-down',dir>0?'Micromètric +':'Micromètric −');
    focusWheels.push(wheel);
  }

  const controls = [
    ['light','LLUM',-.34],['shift-down','X −',-.205],['shift-up','X +',-.07],
    ['objective','OBJECTIU',.075],['oil','OLI',.22],['clean','NETEJA',.347]
  ];
  for(const [key,label,x] of controls)stationButton('microscope',key,label,x,.086,.454,key==='objective'?.15:.122,.067);
  stationButton('microscope','observe','OCULAR',-.242,.202,.444,.16,.064);
  stationButton('microscope','capture','CAPTURA',.235,.202,.444,.162,.064);
  const scopeScreen=sign(microscope,'4× · F52',0,.169,.457,.30,.064,true,76);

  const slideFoot=[4.15,4.46,4.77,3.70,3.925,5.0,5.225];
  for(const [i,name] of specimenNames.entries()) {
    addItem({id:'scope-slide-'+i,name:'Portaobjectes · '+name,type:'scope-slide',freeSlide:i>2,at:[slideFoot[i],.96,.565],r:.104,height:.023,build(body){
      box(body,0,.011,0,.200,.021,.087,glass);
      box(body,-.066,.023,0,.053,.003,.067,ceramic);
      const marking=grp(body,-.065,.025,0);
      marking.rotation.x=-Math.PI/2;
      sign(marking,['a','FIL','CEL','SANG','G+','G−','ORI'][i],0,0,0,.048,.056,false,i>2?74:101);
      if(i===1){
        box(body,.032,.024,0,.083,.003,.005,dyes[i]).rotation.y=.63;
        box(body,.032,.024,0,.083,.003,.005,dyes[i]).rotation.y=-.63;
      }else cyl(body,.031,.023,0,.025,.004,dyes[i]);
    }});
  }

  function adjustScope(api) {
    const d=api.value;
    const st=api.state;
    d.lightOn=Boolean(st.light);
    d.slideMounted=Boolean(api.mounted('slide'));
    d.oil=Boolean(st.oil);
    const power=powers.includes(d.power)?d.power:'4×';
    objectiveWheel.rotation.y=-powers.indexOf(power)*Math.PI/2;
    stage.position.y=.484+(d.focus-52)*.0008;
    slideTrack.position.x=d.shift*.0016;
    sourceLens.material.emissiveIntensity=st.light?.75:0;
    for(const wheel of focusWheels)wheel.rotation.y=d.focus*.055;
    scopeScreen(power+' · F'+d.focus);
  }

  function mountPreparation(api) {
    if(!api.held) {
      if(api.mounted('slide')) {
        api.unmount('slide');
        api.state.oil=false;
        api.note('Portaobjectes retirat.');
      } else api.note('Agafa una de les preparacions de la poiata i porta-la a la platina.');
      return;
    }
    const own=api.free&&api.held.type==='ownslide';
    if(api.held.type!=='scope-slide'&&!own) {api.note('Utilitza un portaobjectes del microscopi.');return;}
    if(api.mounted('slide')) {api.note('Retira el portaobjectes que ja és a la platina.');return;}
    const specimen=own?'Preparació pròpia':specimenNames[Number(api.held.id.at(-1))];
    const info=own?api.held.info():null;
    if(api.mount('slide',slideAnchor)===false)return;
    api.value.own=info;
    api.state.oil=false;
    api.value.sample=specimen;
    api.value.focus=28;
    api.value.shift=0;
    adjustScope(api);
    api.done('mount','Portaobjectes col·locat · '+specimen+'.');
  }

  return {
    balance:{handle(key,api) {
      if(key==='refresh') {balanceReading(api);return;}
      if(key==='use'||key==='pan') {placeOnBalance(api);return;}
      if(key==='tare') {
        if(!api.mounted('dish')||api.mounted('load')) {api.note('Col·loca un recipient buit al plat abans de tarar.');return;}
        api.state.tare=grossMass(api);
        api.done('tare',balanceReading(api,true)+' · Tara aplicada al recipient.');
        return;
      }
      if(key==='weigh') {
        if(!api.mounted('load')&&!api.mounted('dish')) {api.note('Col·loca un recipient o una mostra al plat.');return;}
        api.done('weigh',balanceReading(api,true)+'.');
        return;
      }
      if(key==='clear'||key==='zero') {
        if(api.mounted('load')||api.mounted('dish')) {
          if(api.held) {api.note('Deixa la peça que tens a la mà.');return;}
          if(api.mounted('load'))api.unmount('load');else api.unmount('dish');
          balanceReading(api);
          api.note('Retira cada peça i deixa el plat completament buit.');
          return;
        }
        api.state.tare=0;
        api.done(key==='zero'?'zero':'clear',balanceReading(api,true)+' · Plat buit.');
      }
    },
    onRemove(item,api) {balanceReading(api);}},
    microscope:{handle(key,api) {
      const st=api.state,d=api.value;
      if(key==='use'||key==='stage') {mountPreparation(api);return;}
      if(key==='light') {
        st.light=!st.light;
        adjustScope(api);
        api.done('light',st.light?'Il·luminació del microscopi encesa.':'Il·luminació apagada.');
        return;
      }
      if(key==='clean') {
        if(api.mounted('slide')) {
          if(api.held){api.note('Deixa la peça de la mà abans de retirar el portaobjectes.');return;}
          api.unmount('slide');
          api.note('Portaobjectes retirat. Torna a prémer NETEJA per recollir el microscopi.');
          return;
        }
        st.light=false;st.oil=false;
        d.power='4×';d.focus=28;d.shift=0;
        adjustScope(api);
        api.done('clean','Platina buida, objectiu de 4× i il·luminació apagada.');
        return;
      }
      if(key==='objective') {
        d.power=powers[(powers.indexOf(d.power)+1)%powers.length];
        adjustScope(api);
        api.done('objective','Objectiu seleccionat: '+d.power+'.');
        if(api.free&&st.oil&&d.power!=='100×') api.note('Compte: hi ha oli a la preparació i aquest objectiu és sec. Neteja amb paper de lents abans de continuar.');
        return;
      }
      if(!api.mounted('slide')) {api.note('Posa un portaobjectes a la platina.');return;}
      if(key==='wipe') {
        st.oil=false;adjustScope(api);
        api.note('Objectiu i preparació nets amb paper de lents.');
        return;
      }
      if(key==='oil') {
        if(api.free&&api.held?.type!=='immersion-oil') {api.note('Agafa el flascó d’oli d’immersió i posa’n una gota sobre la preparació.');return;}
        st.oil=true;adjustScope(api);
        api.done('oil','Gota d’oli d’immersió virtual aplicada.');
        return;
      }
      if(key.startsWith('focus-')||key.startsWith('shift-')) {
        const direction=key.endsWith('-up')?1:-1;
        if(key.startsWith('focus-')) d.focus=within(d.focus+direction*4,0,100);
        else d.shift=within(d.shift+direction*9,-50,50);
        adjustScope(api);
        if(key.startsWith('focus-')) api.done('focus','Enfocament del micromètric: '+d.focus+'.');
        else api.done('shift','Posició de la platina: '+d.shift+'.');
        return;
      }
      if(key==='observe'||key==='capture') {
        if(!st.light) {api.note('Encén la llum abans de mirar per l’ocular.');return;}
        if(d.power==='100×'&&!st.oil&&!api.free) {api.note('Afegeix l’oli d’immersió virtual per treballar a 100×.');return;}
        if(d.power==='100×'&&!st.oil) api.note('Sense oli d’immersió la imatge de 100× queda borrosa i sense contrast.');
        api.run(key==='capture'?'Capturar camp':'Observar');
        api.done(key,'Camp de '+(parseInt(d.power,10)*10)+'× · '+d.sample+' · enfocament '+d.focus+'.');
      }
    },
    onRemove(item,api) {
      api.state.oil=false;
      adjustScope(api);
      api.done('remove','Portaobjectes retirat.');
    }}
  };
};
