window.makeLabAnalysisStations = (ctx) => {
  const {T,tools,m,grp,mesh,box,cyl,sign,material,stationButton,stationPart,addItem}=ctx;
  const clear=material(0xcfe8e7,{transparent:true,opacity:.30,depthWrite:false,roughness:.16,side:T.DoubleSide});
  const rubber=material(0x28504b,{roughness:.72});
  const enamel=material(0xecf3ef,{roughness:.52});
  const colors=[0x3364ad,0x6844a2,0xbf4f79,0x29845a,0xe8a256];
  const dyes=['Blau de metilè','Cristall violeta','Fucsina àcida','Verd malaquita'];
  const gelDyes=['Blau de metilè','Safranina','Fucsina','Verd malaquita','Cristall violeta','Problema'];
  const wavelengths=['545','595','620','660'];
  const liquidMat=color=>material(color,{roughness:.30});
  const num=value=>new Intl.NumberFormat('ca-ES',{maximumFractionDigits:2}).format(value);
  function cycle(values,value,delta=1) {
    return values[(values.length+values.indexOf(value)+delta)%values.length];
  }

  // The movable vessels and the electrode share the same bench and dock.
  const bufferDock=grp(tools.ph,.35,.021,.046);
  const bufferSeat=cyl(bufferDock,0,.002,0,.097,.016,rubber);
  stationPart(bufferSeat,'dock','Porta mostres');
  const phVessels=[
    {id:'ph-cal-7',name:'Patró pH 7,00',label:'7,00',standard:'7,00',color:0x79a8c9,x:-1.43,z:0.42},
    {id:'ph-cal-4',name:'Patró pH 4,01',label:'4,01',standard:'4,01',color:0xd9a74b,x:-1.31,z:0.42},
    {id:'ph-fosfat',name:'Tampó fosfat',label:'FOSFAT',solution:'Tampó fosfat',color:0xa2c5ca,x:-1.19,z:0.42},
    {id:'ph-water',name:'Aigua destil·lada',label:'H₂O',solution:'Aigua destil·lada',color:0xe1e4d7,x:-1.47,z:0.74},
    {id:'ph-diluted',name:'Tampó diluït',label:'DILUÏT',solution:'Tampó diluït',color:0xadcec0,x:-1.35,z:0.74},
    {id:'ph-tae',name:'Tampó TAE',label:'TAE',solution:'TAE',color:0x90b4c3,x:-1.23,z:0.74},
    {id:'ph-control',name:'Control de pH 6,00',label:'CTRL 6',solution:'Tampó fosfat',control:true,color:0xdfd5bd,x:-1.55,z:0.42}
  ];
  for(const sample of phVessels) {
    const {id,name,color,x,z,standard,solution,label,control}=sample;
    const liquid=liquidMat(color);
    addItem({id,name,type:'ph-cup',standard,solution,control,at:[x,.96,z],r:.056,height:.171,build(body){
      cyl(body,0,.083,0,.055,.166,clear,.051);
      cyl(body,0,.059,0,.050,.112,liquid,.047);
      cyl(body,0,.012,0,.054,.018,enamel,.052);
      sign(body,label,0,.094,.056,.084,.040,false,98);
    }});
  }
  // Replace the decorative vessel by the working socket.
  const phChildren=tools.ph.children.slice();
  let probe;
  for(const node of phChildren) {
    const p=node.position;
    if(Math.abs(p.x-.35)>.002||Math.abs(p.z-.046)>.002) continue;
    if(p.y<.2 && node!==bufferDock) tools.ph.remove(node);
    if(p.y>.40&&p.y<.43) {
      probe=node;
      stationPart(probe,'probe','Elèctrode');
    }
  }
  stationButton('ph','probe','SONDA',.293,.095,.331,.143,.062);
  for(const [key,label,x] of [['cal','CAL',-.423],['measure','pH',-.307],['acid','HCl',-.191],['base','NaOH',-.075],['reset','ZERO',.041]]) {
    stationButton('ph',key,label,x,.030,.331,.106,.051);
  }

  function probeDown(api,down) {
    api.state.probeDown=down;
    if(probe) probe.position.y=down?.318:.416;
  }

  function mountBuffer(api) {
    if(api.held) {
      if(api.held.type!=='ph-cup') {api.note('Agafa un vas de patró o de mostra del pH-metre.');return;}
      if(api.mounted('sample')) {api.note('Retira primer el vas que hi ha al porta mostres.');return;}
      probeDown(api,false);
      const sample=api.held;
      if(api.mount('sample',bufferDock)===false) return;
      if(sample.solution) api.value.liquid=sample.solution;
      api.done('Col·locar mostra','Vas instal·lat. Baixa l’elèctrode amb SONDA.');
      return;
    }
    if(api.mounted('sample')) {
      probeDown(api,false);
      api.unmount('sample');
      return;
    }
    api.note('Agafa un vas i col·loca’l sota l’elèctrode.');
  }

  function phHandle(key,api) {
    if(key==='dock'||(!key&&api.held)) {mountBuffer(api);return;}
    if(key==='probe') {
      if(!api.mounted('sample')) {api.note('Col·loca un vas sota l’elèctrode.');return;}
      probeDown(api,!api.state.probeDown);
      api.note(api.state.probeDown?'Elèctrode submergit.':'Elèctrode alçat.');
      return;
    }
    if(key==='reset') {
      api.run('Reiniciar valoració');
      api.display('NOVA MOSTRA');
      return;
    }
    const sample=api.mounted('sample');
    if(!sample||!api.state.probeDown) {api.note('Col·loca un vas i baixa l’elèctrode amb SONDA.');return;}
    if(key==='cal') {
      if(!sample.standard) {api.note('CAL requereix el patró de pH 7,00 o pH 4,01.');return;}
      const result=api.run('Calibrar pH '+sample.standard);
      if(result?.bad) return;
      api.display('CAL '+sample.standard);
      if(api.value.calibration?.length===2) api.done('Calibrar dos punts','Patrons pH 7,00 i 4,01 registrats.');
      return;
    }
    if(!sample.solution) {api.note('Canvia el patró per un vas de mostra.');return;}
    api.value.liquid=sample.solution;
    if(key==='acid'||key==='base') {
      api.value.reagent=key==='acid'?'HCl':'NaOH';
      const result=api.run('Afegir titulant');
      if(!result?.bad&&result?.text) api.display(result.text);
      return;
    }
    if(sample.control) {
      const reading=(api.value.calibration?.length===2?'6,01':'5,72')+' pH';
      api.display(reading);
      api.done('Mesurar','Control: '+reading);
      return;
    }
    const result=api.run('Mesurar');
    if(!result?.bad&&result?.text) api.display(result.text);
  }

  // The cuvette is inserted into a real compartment and stays there during the reading.
  const oldCover=tools.spec.children.find(node=>Math.abs(node.position.x-.22)<.002&&Math.abs(node.position.y-.46)<.002);
  if(oldCover) tools.spec.remove(oldCover);
  const specSlot=grp(tools.spec,.22,.452,-.11);
  const seat=box(specSlot,0,-.015,0,.160,.036,.158,rubber);
  stationPart(seat,'slot','Portacubetes UV-Vis');
  const specLid=grp(tools.spec,.22,.464,-.355);
  box(specLid,0,.038,.259,.474,.081,.526,m.dark);
  box(specLid,0,.044,.516,.248,.055,.057,m.teal);
  stationPart(specLid,'lid','Tapa de mostres');
  const specSlides=[{id:'uv-blank',name:'Cubeta blanca · Aigua destil·lada',label:'BLANC',isBlank:true,color:0xdaedef},
    ...dyes.map((dye,i)=>({id:'uv-color-'+i,name:'Cubeta · '+dye,label:['BLAU','VIOLETA','FUCSINA','VERD'][i],dye,color:colors[i]}))];
  for(let i=0;i<specSlides.length;i++) {
    const {id,name,isBlank,dye,color,label}=specSlides[i];
    const liquid=liquidMat(color);
    addItem({id,name,type:'cuvette',isBlank,dye,at:[isBlank?1.50:1.10+(i-1)*.10,1.408,.40],r:.043,height:.148,build(body){
      box(body,0,.073,0,.061,.145,.055,clear);
      box(body,0,.062,0,.049,.112,.043,liquid);
      box(body,0,.012,0,.064,.022,.059,enamel);
      sign(body,label,0,.093,.0285,.053,.026,false,96);
    }});
  }
  for(const [key,label,x,width] of [['power','ON',-.464,.103],['wave','λ',-.346,.107],['blank','BLANC',-.211,.147],['measure','A / %T',-.035,.167],['concentration','C',.115,.101]]) {
    stationButton('spec',key,label,x,.098,.478,width,.055);
  }
  stationButton('spec','lid','TAPA',.373,.101,.478,.176,.057);

  function specReadout(api) {
    api.display(api.value.wavelength+' nm'+(api.value.blank===api.value.wavelength?' · BLANC':''));
  }
  function specHandle(key,api) {
    const state=api.state;
    const value=api.value;
    if(key==='power') {
      state.power=!state.power;
      value.blank=null;
      api.display(state.power?value.wavelength+' nm':'APAGAT');
      if(state.power) api.done('Engegar','Espectrofotòmetre engegat.');
      else api.note('Espectrofotòmetre apagat.');
      return;
    }
    if(key==='lid') {
      state.lidOpen=!state.lidOpen;
      specLid.rotation.x=state.lidOpen?-1.35:0;
      api.note(state.lidOpen?'Tapa oberta. Col·loca una cubeta.':'Tapa tancada.');
      return;
    }
    if(key==='slot'||(!key&&api.held)) {
      if(!state.lidOpen) {api.note('Obre la tapa abans de canviar la cubeta.');return;}
      if(!api.held) {
        if(api.mounted('cuvette')) api.unmount('cuvette');
        else api.note('Agafa la cubeta del blanc o una de colorant.');
        return;
      }
      if(api.held.type!=='cuvette') {api.note('Aquesta ranura és per a una cubeta UV-Vis.');return;}
      if(api.mounted('cuvette')) {api.note('Retira la cubeta que hi ha al portacubetes.');return;}
      const sample=api.held;
      if(api.mount('cuvette',specSlot)===false) return;
      if(sample.dye) value.dye=sample.dye;
      api.done('Col·locar mostra',sample.name+' instal·lada. Tanca la tapa.');
      return;
    }
    if(!state.power) {api.note('Prem ON per engegar l’espectrofotòmetre.');return;}
    if(key==='wave') {
      value.wavelength=cycle(wavelengths,value.wavelength);
      specReadout(api);
      api.done('Seleccionar longitud d’ona','Longitud d’ona: '+value.wavelength+' nm.');
      return;
    }
    if(key==='concentration') {
      value.concentration=cycle([.1,.2,.4,.6,.8,1],value.concentration);
      api.note('Concentració virtual: '+num(value.concentration)+' mg/ml.');
      api.display(num(value.concentration)+' mg/ml');
      return;
    }
    if(state.lidOpen) {api.note('Tanca la tapa per evitar l’entrada de llum.');return;}
    const sample=api.mounted('cuvette');
    if(!sample) {api.note('Col·loca la cubeta al portacubetes.');return;}
    if(key==='blank') {
      if(!sample.isBlank) {api.note('Per fer el blanc, col·loca la cubeta d’aigua destil·lada.');return;}
      const result=api.run('Fer el blanc');
      if(!result?.bad) specReadout(api);
      return;
    }
    if(sample.isBlank) {api.note('Substitueix el blanc per una cubeta de colorant.');return;}
    value.dye=sample.dye;
    const result=api.run('Mesurar');
    if(!result?.bad&&result?.text) api.display(result.text);
  }

  // A virtual gel cassette with a distinct physical click target for each well.
  const gelMount=grp(tools.gel,0,.188,.04);
  const gelSeat=box(gelMount,0,-.006,0,.49,.010,.38,rubber);
  stationPart(gelSeat,'dock','Cubeta de gel');
  const gelHinge=tools.gel.children.find(node=>node.isGroup&&Math.abs(node.position.y-.206)<.002);
  if(gelHinge) stationPart(gelHinge,'lid','Tapa de la cubeta');
  const dots=[];
  const bands=[];
  const laneMats=gelDyes.map((_,i)=>liquidMat([0x3265aa,0xbd5155,0xa6529d,0x389771,0x694e9d,0x8e5277][i]));
  for(let i=0;i<10;i++) {
    const x=(i-4.5)*.043;
    const well=box(gelMount,x,.039,.096,.037,.014,.067,m.teal);
    stationPart(well,'well-'+(i+1),'Pou '+(i+1));
    const dot=box(gelMount,x,.052,.096,.024,.004,.046,laneMats[0],false);
    dot.visible=false;dots.push(dot);
    const band=box(gelMount,x,.050,-.107,.023,.003,.022,laneMats[0],false);
    band.visible=false;bands.push(band);
  }
  addItem({id:'gel-training',name:'Motlle de gel amb pinta',type:'gel-cassette',at:[2.78,.96,.69],r:.12,height:.044,build(body){
    box(body,0,.012,0,.201,.026,.146,clear);
    box(body,0,.028,0,.178,.018,.118,liquidMat(0x9bd6c8));
    for(let i=0;i<8;i++) box(body,(i-3.5)*.019,.038,.036,.010,.005,.021,rubber);
  }});
  for(const [key,label,x,width] of [['lid','TAPA',-.321,.099],['volts','V',-.216,.098],['amps','mA',-.113,.098],['minutes','MIN',-.009,.100],['dye','COLOR',.102,.111],['run','START',.231,.135],['clear','NET',.343,.084]]) {
    stationButton('gel',key,label,x,.081,.391,width,.053);
  }

  function gelReadout(api) {
    const d=api.value;
    api.display(d.voltage+'V · '+d.current+'mA · '+d.time+' min');
  }

  function gelDots(value,migrated) {
    for(let i=0;i<dots.length;i++) {
      const stain=value.wells?.[i+1];
      dots[i].visible=Boolean(stain);
      bands[i].visible=Boolean(stain&&migrated);
      const index=Math.max(0,gelDyes.indexOf(stain));
      dots[i].material=bands[i].material=laneMats[index];
      bands[i].position.z=-.036-index*.026;
    }
  }

  function gelHandle(key,api) {
    const value=api.value;
    if(api.state.running) {api.note('Espera que acabi la migració. La cubeta està bloquejada.');return;}
    if(key==='lid') {
      api.setOpen(!api.open());
      api.note(api.open()?'Tapa oberta. Pots manipular el gel.':'Tapa tancada.');
      return;
    }
    // Con un gel o un molde en la mano, cualquier clic en la cubeta (también sobre los pocillos) es para colocarlo.
    const gelInHand=api.held&&(api.held.type==='gel-cassette'||api.held.id==='gel-sample');
    if(key==='dock'||(!key&&api.held)||(gelInHand&&key?.startsWith('well-'))) {
      if(!api.open()) {api.note('Obre la tapa de la cubeta.');return;}
      if(!api.held) {
        if(api.mounted('gel')) api.unmount('gel');
        else api.note('Agafa el motlle de gel o la safata de gel refrigerat.');
        return;
      }
      if(api.held.type!=='gel-cassette'&&api.held.id!=='gel-sample') {api.note('Col·loca un gel o el seu motlle a la cubeta.');return;}
      if(api.mounted('gel')) api.restore('gel'); // intercanvi: el que hi havia torna al seu lloc
      if(api.mount('gel',gelMount)===false) return;
      api.done('Col·locar gel','Gel o motlle instal·lat a la cubeta.');
      return;
    }
    if(key==='volts'||key==='amps'||key==='minutes') {
      const settings={volts:['voltage',[30,50,75,100,150,200]],amps:['current',[50,100,150,200,300,400]],minutes:['time',[5,10,15,20,25,30,45,60]]};
      const [field,values]=settings[key];
      value[field]=cycle(values,value[field]);
      gelReadout(api);
      return;
    }
    if(key==='dye') {value.dye=cycle(gelDyes,value.dye);api.note('Colorant seleccionat: '+value.dye+'.');return;}
    if(key==='clear') {
      if(!api.open()) {api.note('Obre la tapa abans de buidar la cubeta.');return;}
      if(api.run('Buidar cubeta')?.bad) return;
      api.state.migrated=false;
      gelDots(value,false);
      return;
    }
    if(!api.mounted('gel')) {api.note('Col·loca el gel a la cubeta abans de continuar.');return;}
    if(key?.startsWith('well-')) {
      if(!api.open()) {api.note('Obre la tapa abans de carregar el pou.');return;}
      value.well=Number(key.slice(5));
      if(api.run('Carregar pou')?.bad) return;
      api.state.migrated=false;
      gelDots(value,false);
      api.display('POU '+value.well);
      return;
    }
    if(key==='run') {
      if(api.open()) {api.note('Tanca la tapa abans de connectar la font.');return;}
      if(api.guide?.practice===14&&(value.voltage!==150||value.current!==300||value.time!==30)) {api.note('Ajusta 150 V, 300 mA i 30 min per a aquesta cursa.');return;}
      const result=api.run('Fer la cursa');
      if(result?.bad) return;
      api.state.running=true;
      api.display('MIGRACIÓ…');
      setTimeout(()=>{
        api.state.running=false;
        api.state.migrated=true;
        gelDots(value,true);
        api.display('CURSA COMPLETA');
        api.done('Fer la cursa',result.text);
      },2600);
      return;
    }
    if(api.state.migrated) api.done('Observar bandes','Bandes visibles a la cubeta.');
    else api.note('Obre la tapa i prepara el motlle abans de carregar els pous.');
  }

  stationButton('gel','prepare','MOTLLE',-.172,.257,-.257,.137,.061);
  stationButton('gel','pour','GEL',-.019,.257,-.257,.137,.061);
  stationButton('gel','inspect','BANDES',.160,.257,-.257,.177,.061);

  return {
    ph:{dock:bufferDock,probeDown,handle:phHandle,onRemove(item,api){probeDown(api,false);}},
    spec:{slot:specSlot,handle:specHandle},
    gel:{mount:gelMount,onRemove(item,api){
      api.value.wells={};
      api.state.migrated=false;
      gelDots(api.value,false);
    },handle(key,api){
      if(key==='prepare'||key==='pour') {
        if(!api.open()||api.mounted('gel')?.type!=='gel-cassette') {api.note('Obre la cubeta i col·loca-hi el motlle abans de preparar el gel.');return;}
        if(key==='prepare') api.done('Preparar motlle','Motlle i pinta preparats.');
        else api.done('Abocar gel','Gel virtual abocat al motlle.');
        return;
      }
      gelHandle(key,api);
    }}
  };
};
