window.makeLabServiceStations = ({
  T,tools,m,grp,mesh,box,cyl,sign,material,stationButton,stationPart,addItem
}) => {
  const button = stationButton;
  const tag = stationPart;
  const neutral=material(0xd8e6e5,{roughness:.48,metalness:.15});
  const labelDark=material(0x263e42,{roughness:.66});
  const blue=material(0x487e97,{roughness:.44});
  const teal=material(0x4a9b91,{roughness:.46});
  const brass=material(0xb78d45,{roughness:.43,metalness:.48});
  const bowl=material(0x232e31,{roughness:.72});
  const green=material(0x94ecbb,{emissive:0x65bca0,emissiveIntensity:.7});
  const amber=material(0xffbf57,{emissive:0xb66a1e,emissiveIntensity:.48});
  const violet=material(0x9071cc,{emissive:0x6334ec,emissiveIntensity:1.75});
  const glass=material(0xb6d5e0,{transparent:true,opacity:.32,depthWrite:false,roughness:.11});
  const pureWater=material(0xb3e6ee,{transparent:true,opacity:.38,depthWrite:false,roughness:.12});

  const add=def=>addItem(def);
  const successful=result=>Boolean(result&&!result.bad);
  const fmt=(n,d=0)=>Number(n).toLocaleString('ca-ES',{maximumFractionDigits:d});
  const cycle=(labels,value)=>labels[(labels.indexOf(value)+1)%labels.length];
  const shift = (root, options) => {
    for(const entry of options) {
      const [key,label,x,y,z,w,h]=entry;
      button(root,key,label,x,y,z,w,h);
    }
  };

  const oven=tools.autoclave;
  // Replace the opaque preview shell with walls around a visible loading chamber.
  for(const node of [...oven.children]) {
    const {x,y,z}=node.position;
    if(node.isMesh&&((Math.abs(x)<.01&&Math.abs(y-.40)<.015&&Math.abs(z)<.015) ||
      (Math.abs(x+.20)<.015&&Math.abs(y-.42)<.015&&Math.abs(z-.531)<.012))) node.removeFromParent();
  }
  box(oven,-.615,.41,0,.051,.77,1.04,m.white);
  box(oven,.360,.41,0,.55,.77,1.04,m.white);
  box(oven,-.247,.752,0,.775,.076,1.04,m.white);
  box(oven,-.247,.054,0,.775,.108,1.04,m.white);
  box(oven,-.247,.41,-.49,.775,.70,.06,m.steel);
  const seal=mesh(oven,new T.TorusGeometry(.326,.031,16,48),bowl,-.20,.42,.531);
  tag(seal,'bay','Junta de la cambra');
  const chamber=mesh(oven,new T.CylinderGeometry(.314,.314,.54,48,1,true,0,Math.PI*2),m.steel,-.20,.42,.245);
  chamber.rotation.x=Math.PI/2;
  chamber.material=material(0x899da1,{metalness:.50,roughness:.36,side:T.DoubleSide});
  tag(chamber,'bay','Cambra de l’autoclau');
  const ovenAnchor=grp(oven,-.19,.280,.352);
  const ovenBay=grp(oven,-.19,.281,.365);
  tag(box(ovenBay,0,-.009,0,.40,.018,.342,m.steel),'bay','Plataforma de càrrega');
  const ovenDoor=oven.children.find(element=>element.isGroup&&Math.abs(element.position.z-.56)<.015);
  if(ovenDoor) tag(ovenDoor,'door','Porta de l’autoclau');
  const ovenPanel=grp(oven,.36,.33,.529);
  box(ovenPanel,0,0,0,.49,.43,.045,neutral);
  const ovenLabel=sign(ovenPanel,'121 °C · STBY',0,.18,.033,.44,.062,true,82);
  const ovenLed=cyl(ovenPanel,.17,-.177,.036,.012,.015,green);
  ovenLed.rotation.x=Math.PI/2;
  shift('autoclave',[
    ['water','AIGUA',.247,.426,.571,.17,.061],['bag','PACKAGE',.457,.426,.571,.18,.061],
    ['121','121 °C',.247,.316,.571,.17,.061],['134','134 °C',.457,.316,.571,.17,.061],
    ['cycle','START',.352,.198,.570,.36,.067]
  ]);
  add({
    id:'sterilization-package',name:'Safata amb paquet virtual',type:'autoclave-load',
    at:[-1.72,.965,-2.61],r:.155,height:.090,
    build(body) {
      box(body,0,.012,0,.275,.023,.20,m.steel);
      for(const x of [-.125,.125]) box(body,x,.034,0,.015,.048,.20,m.steel);
      box(body,0,.049,0,.211,.054,.147,material(0xece7c9,{roughness:.87}));
      box(body,0,.078,0,.055,.004,.15,teal);
      sign(body,'PAQUET',0,.047,.107,.116,.031,false,82);
    }
  });
  const ovenRead = (api,text) => {ovenLabel(text);api.display(text);};
  function ovenProgram(api,action) {
    if(!api.mounted('load')||api.open()||!api.state.temperatureSelected) return;
    if(/Carrega i selecciona/i.test(api.guide?.verb||'')&&api.value.temperature!=='121 °C') {
      api.note('Selecciona el programa de 121 °C d’aquesta pràctica.');
      return;
    }
    const result=api.value.temperature+' · '+api.value.program+'. Porta tancada.';
    api.done(action==='door'?'close':'program',result);
  }
  function autoclave(key,api) {
    const running=Date.now()<(api.state.busyUntil||0);
    if(key==='body'||key==='door') {
      if(running) return api.note('El bloqueig de la porta es manté durant el cicle.');
      if(api.held?.type==='autoclave-load'&&api.open()) return autoclave('bay',api);
      api.setOpen(!api.open());
      ovenRead(api,api.open()?'PORTA OBERTA':api.value.temperature+' · LLEST');
      if(!api.open()) ovenProgram(api,key);
      return;
    }
    if(key==='bay') {
      if(running) return api.note('Espera que el cicle hagi acabat.');
      if(!api.open()) return api.note('Obre primer la porta de l’autoclau.');
      if(api.mounted('load')) {
        if(api.held) return api.note('Retira la safata abans d’introduir-ne una altra.');
        api.unmount('load');
        api.value.loaded=false;
        ovenRead(api,'PORTA OBERTA');
        return api.done('unload','Safata retirada de la cambra.');
      }
      if(api.held?.type!=='autoclave-load') return api.note('Agafa el paquet de la poiata i porta’l a la cambra.');
      if(!successful(api.run('Carregar'))) return;
      api.mount('load',ovenAnchor);
      api.state.finished=false;
      ovenRead(api,'CARREGAT');
      return;
    }
    if(key==='water') {
      if(successful(api.run('Comprovar aigua'))) ovenRead(api,'AIGUA OK');
      return;
    }
    if(running) return api.note('Els ajustos estan bloquejats mentre dura el cicle.');
    if(key==='cycle') {
      if(!api.mounted('load')) return api.note('Falta una safata dins la cambra.');
      const outcome=api.run('Iniciar cicle');
      if(!successful(outcome)) return;
      api.state.busyUntil=Date.now()+2400;
      ovenRead(api,'CICLE · '+api.value.temperature);
      ovenLed.material=amber;
      setTimeout(()=>{
        ovenLed.material=green;
        ovenRead(api,'CICLE COMPLET');
        api.done('Iniciar cicle',outcome.text);
      },2400);
      return;
    }
    if(key==='bag') {
      api.value.program=cycle(['Amb embolcall','Sense embolcall'],api.value.program);
      ovenRead(api,api.value.program==='Amb embolcall'?'AMB EMBOLCALL':'SENSE EMBOLCALL');
      ovenProgram(api,key);
      return;
    }
    if(key==='121'||key==='134') {
      api.value.temperature=key+' °C';
      api.state.temperatureSelected=true;
      ovenRead(api,api.value.temperature+' · CONFIG');
      ovenProgram(api,key);
    }
  }

  const cabinet=tools.hood;
  const cabinetAnchor=grp(cabinet,-.025,.126,.246);
  const cabinetPlate=box(cabinet,.02,.116,.250,.48,.012,.40,m.steel);
  tag(cabinetPlate,'work','Zona de treball de la cabina');
  const glassFrame=cabinet.children.find(element=>element.isGroup&&Math.abs(element.position.z-.60)<.015);
  if(glassFrame) tag(glassFrame,'sash','Vidre frontal');
  const filter=box(cabinet,0,.84,-.456,1.34,.175,.033,neutral);
  tag(filter,'filter','Filtre HEPA');
  for(let i=0;i<15;i++) box(filter,0,-.073+i*.010,.018,1.29,.002,.003,labelDark,false);
  const hoodHeader=grp(cabinet,0,1.095,.649);
  box(hoodHeader,0,0,0,1.58,.17,.030,labelDark);
  const hoodStatus=sign(hoodHeader,'CABINA · ATURADA',0,.052,.023,1.36,.044,true,88);
  const visorLamp=box(cabinet,0,.937,-.041,1.28,.018,.045,green,false);
  visorLamp.visible=false;
  const uvLamp=box(cabinet,0,.911,-.043,1.25,.017,.041,violet,false);
  uvLamp.visible=false;
  const uvLight=new T.PointLight(0x8e50ff,.28,2,.75);
  uvLight.position.set(0,.71,-.09);
  uvLight.visible=false;
  cabinet.add(uvLight);
  shift('hood',[
    ['air','FLUX',-.56,1.074,.678,.22,.059],['light','LLUM',-.282,1.074,.678,.22,.059],
    ['uv','UV',0,1.074,.678,.22,.059],['clean','NETEJA',.282,1.074,.678,.22,.059],
    ['filter','HEPA',.56,1.074,.678,.22,.059]
  ]);
  add({
    id:'hood-sterile-tray',name:'Gradeta de tubs preparats',type:'hood-load',
    at:[-2.03,.964,-2.63],r:.095,height:.112,
    build(body) {
      box(body,0,.014,0,.206,.028,.105,blue);
      for(const x of [-.064,0,.064]) {
        cyl(body,x,.064,0,.015,.088,glass);
        cyl(body,x,.111,0,.017,.014,teal);
      }
    }
  });
  function hoodRead(api,override) {
    visorLamp.visible=Boolean(api.value.light);
    hoodStatus(override||((api.value.air?'FLUX ACTIU':'FLUX ATURAT')+' / '+(api.value.light?'LLUM ON':'LLUM OFF')));
  }
  function hoodReady(api) {
    if(api.value.air&&api.value.light) api.done('hood-ready','Flux estabilitzat i llum de treball encesa.');
    if(api.state.clean&&!api.value.air&&!api.mounted('work')) api.done('hood-clear','Cabina buida, neta i amb el flux aturat.');
  }
  function hood(key,api) {
    const running=Date.now()<(api.state.uvUntil||0);
    if(key==='body'||key==='sash') {
      if(running) return api.note('El vidre queda tancat durant la simulació UV.');
      api.setOpen(!api.open());
      return hoodRead(api,api.open()?'VIDRE OBERT':'VIDRE TANCAT');
    }
    if(key==='filter') return api.done('inspect','Filtre HEPA identificat a la cabina.');
    if(running) return api.note('Espera que el cicle UV s’acabi.');
    if(key==='work') {
      if(!api.open()) return api.note('Obre el vidre per accedir a la zona de treball.');
      if(api.mounted('work')) {
        if(api.held) return api.note('Retira la gradeta que ja hi ha a la cabina.');
        api.unmount('work');
        hoodReady(api);
        return;
      }
      if(api.held?.type!=='hood-load') return api.note('Agafa la gradeta preparada de la poiata.');
      if(!api.state.clean) return api.note('Neteja la superfície abans d’introduir material.');
      if(!api.value.air||!api.value.light) return api.note('Activa el flux i la llum de treball abans d’introduir la gradeta.');
      api.mount('work',cabinetAnchor);
      return api.done('hood-prep','Superfície neta i gradeta col·locada a la cabina.');
    }
    if(key==='uv') {
      if(!successful(api.run('Cicle UV'))) return;
      api.state.uvUntil=Date.now()+1900;
      uvLamp.visible=uvLight.visible=true;
      hoodRead(api,'UV VIRTUAL ACTIU');
      setTimeout(()=>{
        uvLamp.visible=uvLight.visible=false;
        hoodRead(api,'UV VIRTUAL COMPLET');
      },1900);
      return;
    }
    if(key==='clean') {
      if(!successful(api.run('Netejar'))) return;
      api.state.clean=true;
      hoodReady(api);
      if(!api.mounted('work')&&!/Neteja, buida/i.test(api.guide?.verb||'')) api.note('Superfície interior netejada. Obre el vidre i col·loca la gradeta.');
      return;
    }
    if(key==='air'||key==='light') {
      if(!successful(api.run(key==='air'?'Activar flux':'Llums de treball'))) return;
      hoodRead(api);
      hoodReady(api);
    }
  }

  const basin=tools.sink;
  const faucet=grp(basin,-.028,.432,-.348);
  tag(cyl(faucet,0,.036,0,.048,.05,m.steel),'tap','Comandament de l’aixeta');
  const faucetLever=box(faucet,.072,.054,0,.158,.024,.044,neutral);
  tag(faucetLever,'tap','Obre o tanca l’aixeta');
  const flow=grp(basin,0,0,0);
  for(const [x,z,r] of [[-.007,0,.0027],[.003,.009,.0023],[.008,-.004,.003],[-.008,.011,.0022]]) {
    cyl(flow,x,.215,z,r,.304,pureWater);
  }
  flow.visible=false;
  const sinkAnchor=grp(basin,-.23,.09,.13);
  const sinkRack=grp(basin,-.426,.078,.18);
  tag(box(sinkRack,0,0,0,.26,.024,.25,neutral),'rinse-area','Deixa-hi el vidre virtual');
  for(const z of [-.094,0,.094]) box(sinkRack,0,.019,z,.25,.014,.025,m.steel);
  shift('sink',[
    ['tap','AIXETA',-.48,.16,.512,.225,.054],['soap','SABÓ',-.18,.16,.512,.225,.054],
    ['rinse','ESBANDIR',.13,.16,.512,.225,.054],['dry','ASSECAR',.46,.16,.512,.225,.054]
  ]);
  add({
    id:'sink-glass',name:'Vas de vidre per rentar',type:'wash-glass',
    at:[-4.19,.963,-2.72],r:.067,height:.12,
    build(body) {
      cyl(body,0,.061,0,.061,.116,glass,.056);
      cyl(body,0,.007,0,.056,.014,m.steel,.052);
      box(body,.030,.057,.055,.033,.019,.001,brass,false);
    }
  });
  function sink(key,api) {
    if(key==='body') key='tap';
    if(key==='rinse-area') {
      if(api.mounted('glass')) {
        if(api.held) return api.note('Retira el vas de la pica abans de posar-n’hi un altre.');
        api.unmount('glass');
        return;
      }
      if(api.held?.type!=='wash-glass') return api.note('Agafa el vas de vidre que hi ha al costat de la pica.');
      api.mount('glass',sinkAnchor);
      return api.done('sink-load','Vas virtual sobre el reixat de la pica.');
    }
    const actions={tap:'Aixeta',soap:'Sabó',rinse:'Esbandida amb aigua destil·lada',dry:'Assecar'};
    if(!actions[key]) return;
    if(key==='rinse'&&!api.value.water) return api.note('Obre l’aixeta per esbandir.');
    if(!successful(api.run(actions[key]))) return;
    flow.visible=Boolean(api.value.water);
    faucetLever.rotation.y=api.value.water?-.68:0;
  }

  const table=tools.tray;
  const workAnchor=grp(table,0,.060,.261);
  const trayArea=box(table,0,.061,.264,.217,.015,.163,neutral);
  tag(trayArea,'load','Zona per al recipient de treball');
  const trayPlate=grp(table,0,.075,.36);
  box(trayPlate,0,0,0,.99,.17,.038,labelDark);
  const trayRead=sign(trayPlate,'POIATA',0,.049,.026,.91,.041,true,87);
  shift('tray',[
    ['prepare','PREPARA',-.329,.054,.403,.145,.049],['label','RETOLA',-.165,.054,.403,.145,.049],
    ['mix','MESCLA',0,.054,.403,.145,.049],['level','AFORA',.165,.054,.403,.145,.049],
    ['filter','FILTRA',.329,.054,.403,.145,.049],
    ['inspect','REVISA',-.329,.117,.403,.145,.045],['observe','OBSERVA',-.165,.117,.403,.145,.045],
    ['volume-down','mL −',.165,.117,.403,.145,.045],['volume-up','mL +',.329,.117,.403,.145,.045]
  ]);
  add({
    id:'bench-measuring-flask',name:'Matràs aforat',type:'bench-vessel',
    at:[.91,.963,.961],r:.083,height:.206,vessel:'Matràs aforat',
    build(body) {
      const profile=[[0,0],[.041,0],[.074,.014],[.079,.054],[.053,.091],[.019,.126],[.019,.20],[.022,.205]]
        .map(row=>new T.Vector2(...row));
      mesh(body,new T.LatheGeometry(profile,32),glass,0,0,0,false);
      cyl(body,0,.167,0,.020,.006,teal);
    }
  });
  function tray(key,api) {
    if(key==='body') key=api.held?'load':'prepare';
    if(key==='load') {
      if(api.mounted('work')) {
        if(api.held) return api.note('La plataforma ja té un recipient.');
        api.unmount('work');
        trayRead('POIATA');
        return;
      }
      if(!api.held||(!api.held.type&&!api.held.kind)) return api.note('Agafa un recipient abans de col·locar-lo a la safata.');
      const item=api.held;
      if(item.vessel) api.value.vessel=item.vessel;
      api.mount('work',workAnchor);
      return api.done('load',item.name+' a la safata de treball.');
    }
    // Revisar, documentar o retolar demana un recipient real a la safata (abans n'hi havia prou amb el botó).
    if(['inspect','observe','label'].includes(key)&&!api.mounted('work')) return api.note('Col·loca un recipient a la safata abans de revisar-lo o retolar-lo.');
    const marked={prepare:'Zona de treball preparada.',inspect:'Recipient i etiqueta revisats.',observe:'Material de la safata documentat.'};
    if(marked[key]) {
      trayRead(key==='prepare'?'ZONA PREPARADA':key==='inspect'?'ETIQUETA REVISADA':'OBSERVACIÓ ANOTADA');
      return api.done(key,marked[key]);
    }
    if(key==='volume-up'||key==='volume-down') {
      const current=Number(api.value.volume)||0;
      api.value.volume=Math.max(0,Math.min(1000,current+(key==='volume-up'?5:-5)));
      trayRead(fmt(api.value.volume,1)+' mL');
      return api.note(fmt(api.value.volume,1)+' mL seleccionats.');
    }
    const actions={label:'Retolar',mix:'Mesclar',level:'Aforar',filter:'Filtrar'};
    if(!actions[key]) return;
    const outcome=api.run(actions[key]);
    if(!successful(outcome)) return;
    trayRead({label:'ETIQUETA NOVA',mix:'MESCLA PREPARADA',level:fmt(api.value.volume,1)+' mL AFORATS',filter:'FILTRAT LLEST'}[key]);
    const object=api.mounted('work');
    if(object&&key==='label') {
      const tagPlate=grp(object.body,0,.075,.072);
      if(api.state.labelMesh) api.state.labelMesh.removeFromParent();
      api.state.labelMesh=tagPlate;
      sign(tagPlate,api.value.label,0,0,0,.091,.028,false,85);
    }
  }

  const rubbish=tools.waste;
  const binSpecs=[
    ['bio','Biològic','BIO',-.451,0x6a9659],
    ['sharp','Punxants','PUNX',-.153,0xb6914d],
    ['chemical','Químic','QUÍM',.147,0x965c72],
    ['paper','Paper','PAPER',.447,0x4d83a4]
  ];
  const wasteAnchors={};
  for(const [key,name,label,x,color] of binSpecs) {
    const bin=grp(rubbish,x,.44,.248);
    tag(bin,key,'Contenidor '+name.toLowerCase());
    box(bin,0,-.216,0,.251,.432,.245,material(color,{roughness:.55}));
    box(bin,0,.006,0,.263,.045,.268,bowl);
    box(bin,0,.030,0,.114,.009,.131,labelDark);
    sign(bin,label,0,-.087,.130,.211,.094,true,96);
    wasteAnchors[key]=grp(bin,0,-.145,0);
  }
  const staging=grp(rubbish,.057,.54,.633);
  box(staging,0,0,0,.704,.058,.24,neutral);
  box(staging,0,-.288,0,.095,.518,.155,labelDark);
  for(const x of [-.30,.30]) box(staging,x,.029,0,.019,.032,.24,blue);
  const wasteTypes=['Punta de pipeta','Agulla de demostració','Solució de colorant','Paper net'];
  for(const [i,name] of wasteTypes.entries()) {
    add({
      id:'waste-sample-'+i,name,type:'waste-sample',wasteType:name,
      at:[3.484+i*.147,.571,3.023],r:.049,height:.078,
      build(body) {
        const color=[neutral,brass,violet,m.white][i];
        if(i===3) box(body,0,.008,0,.080,.016,.076,color);
        else if(i===2) cyl(body,0,.04,0,.034,.079,color);
        else {
          const object=cyl(body,0,.014,0,i===0?.011:.005,.083,color,i===0?.003:.004);
          object.rotation.z=Math.PI/2;
        }
      }
    });
  }
  function waste(key,api) {
    const bin=binSpecs.find(entry=>entry[0]===key);
    if(!bin) return api.note('Tria un dels quatre contenidors del frontal.');
    const held=api.held;
    if(held?.type==='waste-sample') api.value.type=held.wasteType;
    if(api.guide&&held?.type!=='waste-sample') {
      if(/punxants/i.test(api.guide.verb||'')) api.value.type='Agulla de demostració';
      else if(/punta/i.test(api.guide.verb||'')) api.value.type='Punta de pipeta';
    }
    api.value.bin=bin[1];
    // En mode guiat també cal portar el residu a la mà (excepte puntes i agulles, que ja són a la micropipeta o a la safata).
    if(held?.type!=='waste-sample'&&!(api.guide&&/punxants|punta/i.test(api.guide.verb||''))) return api.note('Agafa un consumible de demostració abans de descartar-lo.');
    const outcome=api.run('Descartar');
    if(!successful(outcome)||!held||held.type!=='waste-sample') return;
    const slot='discard-'+held.id;
    api.mount(slot,wasteAnchors[key]);
    // El residu es veu dins del contenidor un moment i després se'n reposa un de nou a la safata de demostració,
    // perquè els passos de residus de les pràctiques següents sempre tinguin material per descartar.
    setTimeout(()=>api.restore(slot),1600);
  }

  const mannequin=tools.mannequin;
  const markerSite=box(mannequin,-.66,.443,.113,.087,.015,.088,teal,false);
  tag(markerSite,'point','Punt del maniquí de demostració');
  const fixtureAnchor=grp(mannequin,.88,.045,.277);
  tag(box(mannequin,.879,.034,.272,.146,.014,.12,neutral),'fit','Suport per a mostra de simulació');
  const casePanel=grp(mannequin,.34,.08,.488);
  box(casePanel,0,0,0,1.37,.22,.033,labelDark);
  const caseScreen=sign(casePanel,'MANIQUÍ DIDÀCTIC',0,.060,.025,1.255,.055,true,86);
  shift('mannequin',[
    ['case','CAS',.34-.50,.060,.522,.214,.057],['prepare','PREPARA',.34-.25,.060,.522,.214,.057],
    ['point','PUNT',.34,.060,.522,.214,.057],['collect','SIMULA',.34+.25,.060,.522,.214,.057],
    ['label','ETIQUETA',.34+.50,.060,.522,.214,.057]
  ]);
  add({
    id:'mannequin-dummy-sample',name:'Tub de simulació SIM-001',type:'dummy-sample',
    at:[-4.79,.964,3.073],r:.044,height:.128,
    build(body) {
      cyl(body,0,.054,0,.028,.111,glass,.023);
      cyl(body,0,.114,0,.030,.027,teal);
      sign(body,'SIM-001',0,.054,.029,.049,.029,false,112);
    }
  });
  const cases=['Venes','Artèries','Sistema obert','Sistema tancat','Capil·lar','Micció aïllada','Nasal','Faringi','Pell','Cabell','Ungles'];
  function mannequinControl(key,api) {
    if(key==='body') key='point';
    if(key==='case') {
      api.value.sample=cycle(cases,api.value.sample);
      caseScreen(api.value.sample.toUpperCase());
      return api.done('case','Cas de simulació seleccionat · '+api.value.sample);
    }
    if(key==='prepare') {
      const desired=api.guide?.setting;
      if(cases.includes(desired)) api.value.sample=desired;
      caseScreen(api.value.sample.toUpperCase());
      return api.done('prepare','Maniquí virtual preparat per al cas '+api.value.sample+'.');
    }
    if(key==='fit') {
      if(api.mounted('sample')) {
        if(api.held) return api.note('El suport ja té un tub de simulació.');
        api.unmount('sample');
        return;
      }
      if(api.held?.type!=='dummy-sample') return api.note('Agafa el tub SIM-001 del costat de la safata.');
      api.mount('sample',fixtureAnchor);
      return api.done('fit','Tub virtual fixat al suport del maniquí.');
    }
    const actions={point:'Identificar punt',collect:'Simular recollida',label:'Etiquetar mostra'};
    if(!actions[key]) return;
    if(key==='collect'&&!api.guide&&!api.mounted('sample')) return api.note('Col·loca el tub de simulació al suport.');
    if(successful(api.run(actions[key]))) caseScreen({point:'PUNT VIRTUAL',collect:'MOSTRA SIMULADA',label:api.value.code}[key]);
  }
  return {
    autoclave:{handle:autoclave,anchor:ovenAnchor,read:ovenRead,led(busy){ovenLed.material=busy?amber:green;}},
    hood:{handle:hood,anchor:cabinetAnchor},
    sink:{handle:sink},
    tray:{handle:tray},
    waste:{handle:waste},
    mannequin:{handle:mannequinControl}
  };
};
