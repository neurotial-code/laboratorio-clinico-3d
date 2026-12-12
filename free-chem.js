// Substàncies del mode lliure. Volums en µL, masses en g.
// Cada capa d'un recipient és {volume, parts:{substància: µL}, solid?}. Un sòlid dissolt ocupa el seu volum real (massa/densitat).
window.labChem = (() => {
  // k: força de color per fracció de volum (0 = incolor) · rho: densitat g/mL · aq: miscible amb aigua.
  const S = {
    water:{name:'aigua',color:0x9fd4ea,k:.05,rho:1,aq:true},
    distilled:{name:'aigua destil·lada',color:0xa9dbee,k:.04,rho:1,aq:true},
    tap:{name:'aigua de l’aixeta',color:0x9ccfe0,k:.06,rho:1,aq:true},
    ethanol:{name:'etanol',color:0xc4e6ee,k:.03,rho:.789,aq:true,hazard:'flame'},
    bleach:{name:'lleixiu',color:0xe8ef9c,k:.9,rho:1.08,aq:true,hazard:'corrosive'},
    soap:{name:'sabó',color:0x7fd9a8,k:6,rho:1.03,aq:true},
    saline:{name:'sèrum fisiològic',color:0xa9dbee,k:.04,rho:1.005,aq:true},
    blood:{name:'sang',color:0x8c0f1c,k:90,rho:1.06,aq:true,bio:true},
    red:{name:'colorant vermell',color:0xdc3e63,k:40,rho:1,aq:true},
    blue:{name:'colorant blau',color:0x185eff,k:40,rho:1,aq:true},
    plasma:{name:'plasma',color:0xf2bc59,k:14,rho:1.025,aq:true,bio:true},
    packedCells:{name:'hematies',color:0x6e1424,k:140,rho:1.10,aq:true,bio:true},
    buffyCoat:{name:'capa leucocitària',color:0xe7d2ae,k:60,rho:1.06,aq:true,bio:true},
    sediment:{name:'sediment',color:0xad9360,k:60,rho:1.1,aq:true},
    supernatant:{name:'sobrenedant',color:0xeedc94,k:10,rho:1.01,aq:true},
    oil:{name:'oli d’immersió',color:0xe9d98a,k:5,rho:.93,aq:false},
    nacl:{name:'clorur de sodi',short:'NaCl',color:0xf7f7f2,k:0,rho:2.16,aq:true,solid:true,solubility:.36,molar:58.44},
    mblue:{name:'blau de metilè',color:0x1546c8,k:900,rho:1,aq:true,dye:true},
    cviolet:{name:'cristall violeta',color:0x5a1fb0,k:900,rho:1,aq:true,dye:true},
    safranin:{name:'safranina',color:0xd8243c,k:800,rho:1,aq:true,dye:true},
    fuchsin:{name:'fucsina',color:0xd61f8e,k:800,rho:1,aq:true,dye:true},
    mgreen:{name:'verd malaquita',color:0x0f9a6c,k:900,rho:1,aq:true,dye:true},
    eosin:{name:'eosina',color:0xf0527a,k:700,rho:1,aq:true,dye:true},
    morange:{name:'taronja de metil',color:0xf08a1c,k:700,rho:1,aq:true,dye:true},
    tartrazine:{name:'groc de tartrazina',color:0xf4d21f,k:600,rho:1,aq:true,dye:true},
    lugol:{name:'lugol',color:0x7a3d12,k:500,rho:1,aq:true,dye:true},
    nigrosin:{name:'nigrosina',color:0x18181c,k:900,rho:1,aq:true,dye:true},
    giemsa:{name:'Giemsa',color:0x4a3aa8,k:800,rho:1,aq:true,dye:true},
    // —— Química lliure: àcids, bases, indicadors, reactius i mostres (dissolucions diluïdes d'ús escolar) ——
    // acid/base: mol/L d'àcid o base forts · weak: mol/L d'àcid feble · ph/buffer: pH propi i quant pesa en una barreja.
    hcl:{name:'àcid clorhídric 1 M',short:'HCl',color:0xdfeef2,k:.03,rho:1.016,aq:true,hazard:'corrosive',acid:1},
    naoh:{name:'hidròxid de sodi 1 M',short:'NaOH',color:0xdfeef2,k:.03,rho:1.04,aq:true,hazard:'corrosive',base:1},
    vinegar:{name:'vinagre',color:0xe9dfb0,k:.3,rho:1.006,aq:true,weak:.83},
    h2o2:{name:'aigua oxigenada 3 %',short:'H₂O₂',color:0xdfeef2,k:.03,rho:1.01,aq:true,ph:6},
    agno3:{name:'nitrat de plata 0,1 M',short:'AgNO₃',color:0xdfeef2,k:.03,rho:1.01,aq:true,ph:6},
    benedict:{name:'reactiu de Benedict',color:0x1c7fe6,k:30,rho:1.1,aq:true,base:.02},
    biuret:{name:'reactiu de Biuret',color:0x4aa6f0,k:14,rho:1.05,aq:true,base:.1},
    starch:{name:'solució de midó',color:0xf2f2ea,k:1.2,rho:1,aq:true},
    albumin:{name:'solució d’albúmina',color:0xf3e9c0,k:.6,rho:1.01,aq:true,buffer:8},
    yeast:{name:'suspensió de llevat',color:0xd9c9a0,k:8,rho:1.02,aq:true,ph:5,buffer:3},
    yeastx:{name:'llevat inactivat per la calor',color:0xd3c4a0,k:8,rho:1.02,aq:true,ph:5,buffer:3},
    urine:{name:'orina',color:0xf2d24a,k:1.6,rho:1.015,aq:true,bio:true,ph:6,buffer:4},
    hemolysate:{name:'sang hemolitzada',color:0xb01224,k:22,rho:1.02,aq:true,bio:true,ph:7.4,buffer:20},
    phth:{name:'fenolftaleïna',color:0xffffff,k:0,rho:.9,aq:true,dye:true,indicator:true},
    btb:{name:'blau de bromotimol',color:0x3fae49,k:700,rho:1,aq:true,dye:true,indicator:true},
    universal:{name:'indicador universal',color:0x3fae49,k:800,rho:1,aq:true,dye:true,indicator:true},
    bicarb:{name:'bicarbonat de sodi',short:'NaHCO₃',color:0xfafaf6,k:0,rho:2.2,aq:true,solid:true,solubility:.096,molar:84.01},
    acetate:{name:'acetat de sodi',short:'NaAc',color:0xf7f7f2,k:0,rho:1.53,aq:true,solid:true,solubility:1.2,molar:82.03},
    glucose:{name:'glucosa',color:0xfbfbf8,k:0,rho:1.54,aq:true,solid:true,solubility:.9,molar:180.16},
    cuso4:{name:'sulfat de coure(II)',short:'CuSO₄',color:0x1f78d8,k:55,rho:2.29,aq:true,solid:true,solubility:.32,molar:249.69},
    agcl:{name:'clorur de plata',short:'AgCl',color:0xe9e9ee,k:1500,rho:5.56,aq:true,solid:true,solubility:0,molar:143.32,ppt:true},
    cuoh2:{name:'hidròxid de coure(II)',short:'Cu(OH)₂',color:0x62b4ea,k:1500,rho:3.37,aq:true,solid:true,solubility:0,molar:97.56,ppt:true},
    cu2o:{name:'òxid de coure(I)',short:'Cu₂O',color:0xb5482a,k:2500,rho:6,aq:true,solid:true,solubility:0,molar:143.09,ppt:true},
    onion:{name:'epidermis de ceba',color:0xf1ead2,k:3,rho:1,aq:true},
    coag:{name:'proteïna coagulada',color:0xf6f3e6,k:900,rho:1.3,aq:true,solid:true,solubility:0,ppt:true},
    // Tampons de calibratge del pH-metre (colors habituals dels comercials: vermell, groc i blau). Pesen molt en una barreja.
    buf4:{name:'tampó pH 4,01',color:0xe0402c,k:6,rho:1.01,aq:true,ph:4.01,buffer:60,calibrant:4.01},
    buf7:{name:'tampó pH 7,00',color:0xf2c81f,k:6,rho:1.01,aq:true,ph:7,buffer:60,calibrant:7},
    buf10:{name:'tampó pH 10,01',color:0x2f6fd6,k:6,rho:1.01,aq:true,ph:10.01,buffer:60,calibrant:10.01}
  };
  Object.assign(S.soap,{base:.0004});Object.assign(S.bleach,{base:.02});Object.assign(S.tap,{ph:7.6});
  Object.assign(S.blood,{ph:7.4,buffer:20});Object.assign(S.plasma,{ph:7.4,buffer:20});Object.assign(S.morange,{indicator:true});Object.assign(S.red,{dye:true,k:400});Object.assign(S.blue,{dye:true,k:400});
  const clear=[.72,.88,.93];
  const rgb=hex=>[(hex>>16&255)/255,(hex>>8&255)/255,(hex&255)/255];
  const sum=parts=>Object.values(parts).reduce((a,b)=>a+b,0);
  const waterLike=parts=>(parts.water||0)+(parts.distilled||0)+(parts.tap||0)+(parts.saline||0);
  const WATERY=['water','distilled','tap','saline','hcl','naoh','vinegar','h2o2','agno3','benedict','biuret','starch','albumin','yeast','yeastx','urine','hemolysate','plasma','blood','bleach','buf4','buf7','buf10'];
  const solvent=parts=>WATERY.reduce((n,kind)=>n+(parts[kind]||0),0);       // tot el que dissol com l'aigua
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const molSolid=(parts,kind)=>(parts[kind]||0)/1000*S[kind].rho/S[kind].molar;
  const molLiquid=(parts,kind,conc)=>(parts[kind]||0)*1e-6*conc;

  // pH aproximat d'una barreja aquosa (àcids i bases forts, acètic/acetat, bicarbonat i el pH propi de cada líquid).
  function pH(parts) {
    const V=(sum(parts)-(parts.oil||0))*1e-6;
    if(V<=0) return null;
    let acid=0,base=0;
    for(const [kind,volume] of Object.entries(parts)) {const s=S[kind];if(!s) continue;if(s.acid) acid+=volume*1e-6*s.acid;if(s.base) base+=volume*1e-6*s.base;}
    let h=acid-base, HA=molLiquid(parts,'vinegar',S.vinegar.weak), Ac=molSolid(parts,'acetate'), bic=molSolid(parts,'bicarb');
    if(h>0) {const x=Math.min(h,bic);h-=x;bic-=x;const y=Math.min(h,Ac);h-=y;Ac-=y;HA+=y;}
    else if(h<0) {const x=Math.min(-h,HA);h+=x;HA-=x;Ac+=x;}
    const z=Math.min(HA,bic);HA-=z;bic-=z;Ac+=z;
    if(h>1e-9) return clamp(-Math.log10(h/V),0,14);
    if(h<-1e-9) return clamp(14+Math.log10(-h/V),0,14);
    if(HA>1e-9) return Ac>1e-9?clamp(4.76+Math.log10(Ac/HA),2.4,7):clamp(.5*(4.76-Math.log10(HA/V)),2,7);
    if(bic>1e-9) return 8.3;
    if(Ac>1e-9) return clamp(7+.5*(4.76+Math.log10(Ac/V)),7,9.3);
    let weight=0,value=0;
    for(const [kind,volume] of Object.entries(parts)) {const s=S[kind];if(!s||s.solid||s.aq===false) continue;const w=volume*(s.buffer||1);weight+=w;value+=w*(s.ph??7);}
    return weight?value/weight:7;
  }
  // Color d'un indicador segons el pH: [color, força].
  const ramp=(stops,p)=>{
    if(p<=stops[0][0]) return stops[0][1];
    for(let i=1;i<stops.length;i++) if(p<=stops[i][0]) {
      const [a,ca]=stops[i-1],[b,cb]=stops[i], t=(p-a)/(b-a), x=rgb(ca), y=rgb(cb);
      return (Math.round((x[0]+(y[0]-x[0])*t)*255)<<16)|(Math.round((x[1]+(y[1]-x[1])*t)*255)<<8)|Math.round((x[2]+(y[2]-x[2])*t)*255);
    }
    return stops.at(-1)[1];
  };
  const SCALE=[[1,0xe0221c],[3,0xf08a1c],[5,0xf2d21f],[7,0x3fae49],[9,0x1c6fd6],[11,0x4a2fb0],[13,0x7a1fa0]];
  function indicator(kind,p) {
    if(kind==='phth') return [0xe0218a,900*clamp((p-8.2)/1.2,0,1)];
    if(kind==='btb') return [ramp([[6,0xf2d21f],[7,0x3fae49],[7.6,0x1c53d6]],p),700];
    if(kind==='morange') return [ramp([[3.1,0xe0342a],[4.4,0xf2c11f]],p),700];
    return [ramp(SCALE,p),800];
  }
  // Color d'una tira de pH i el seu nom.
  const strip=p=>{const hex=ramp(SCALE,p);return {hex,css:'#'+hex.toString(16).padStart(6,'0')};};

  // Color i opacitat d'una barreja: els colorants dominen segons la seva força i s'aclareixen en diluir-se.
  function look(parts,solid) {
    if(solid) {
      // Sòlid al fons: blanc (sal, sucre) o del color dels cristalls o del precipitat.
      let r=0,g=0,b=0,n=0;
      for(const [kind,volume] of Object.entries(parts)) {const c=rgb(S[kind]?.k?S[kind].color:0xf5f5f0);r+=c[0]*volume;g+=c[1]*volume;b+=c[2]*volume;n+=volume;}
      return n?{r:r/n,g:g/n,b:b/n,opacity:1,depth:1}:{r:.96,g:.96,b:.94,opacity:1,depth:1};
    }
    const total=sum(parts)||1;
    let r=0,g=0,b=0,weight=0;
    const hasIndicator=Object.keys(parts).some(kind=>S[kind]?.indicator&&parts[kind]>0), p=hasIndicator?pH(parts):7;
    const protein=(parts.albumin||0)+(parts.plasma||0)+(parts.blood||0)*.5+(parts.hemolysate||0)*.5;
    for(const [kind,volume] of Object.entries(parts)) {
      const s=S[kind]; if(!s||volume<=0) continue;
      let color=s.color, k=s.k;
      if(s.indicator) [color,k]=indicator(kind,p);
      else if(kind==='lugol'&&parts.starch>0) {color=0x14143c;k=2600*Math.min(1,parts.starch/volume/8);if(k<s.k){k=s.k;color=s.color;}}   // midó + iode: blau negrós
      else if(kind==='biuret'&&protein>0) {const t=Math.min(1,protein/volume/2);color=ramp([[0,s.color],[1,0x7a3fc0]],t);k=s.k+60*t;}    // proteïna: violeta
      const w=volume/total*k, c=rgb(color);
      r+=c[0]*w;g+=c[1]*w;b+=c[2]*w;weight+=w;
    }
    const depth=1-Math.exp(-weight*1.6);
    const mixTo=Math.min(1,depth*2.4+(weight>.05?.3:0));   // el to es manté saturat; la dilució es veu en la transparència
    if(weight>0){r/=weight;g/=weight;b/=weight;} else {[r,g,b]=clear;}
    return {r:clear[0]+(r-clear[0])*mixTo,g:clear[1]+(g-clear[1])*mixTo,b:clear[2]+(b-clear[2])*mixTo,opacity:.13+.83*depth,depth};
  }

  // Massa del contingut (g) a partir de les capes.
  function mass(layers) {
    let grams=0;
    for(const layer of layers) for(const [kind,volume] of Object.entries(layer.parts)) grams+=volume/1000*(S[kind]?.rho||1);
    return grams;
  }
  const grams=(kind,volume)=>volume/1000*S[kind].rho;
  const volumeOf=(kind,g)=>g/S[kind].rho*1000;

  // Remenar: uneix el que és miscible, dissol els sòlids fins a la solubilitat i deixa l'oli a sobre.
  const SAT='La dissolució està saturada: queda sòlid sense dissoldre.';
  function stir(layers) {
    const all={};
    for(const layer of layers) for(const [kind,volume] of Object.entries(layer.parts)) all[kind]=(all[kind]||0)+volume;
    const notes=[];
    // El lleixiu decolora els colorants (els converteix en aigua incolora).
    const liquid=sum(all)-(all.oil||0);
    const bleachShare=liquid>0?(all.bleach||0)/liquid:0;
    if(bleachShare>.004) {
      let faded=0;
      for(const kind of Object.keys(all)) if(S[kind]?.dye||kind==='red'||kind==='blue') {
        const lost=all[kind]*(1-Math.exp(-bleachShare*260));
        all[kind]-=lost;faded+=lost;
      }
      if(faded>.01){all.water=(all.water||0)+faded;notes.push('El lleixiu ha decolorat el colorant.');}
    }
    const result=[];
    const aqueous={},oily={},solid={};
    for(const [kind,volume] of Object.entries(all)) {
      if(volume<=1e-7) continue;
      const s=S[kind]||{aq:true};
      if(s.solid) {
        // Només l'aigua dissol el sòlid: g de sòlid per mL d'aigua.
        const water=solvent(all);
        const limit=volumeOf(kind,s.solubility*water/1000);
        const dissolved=Math.min(volume,limit);
        if(dissolved>1e-7) aqueous[kind]=dissolved;
        if(volume-dissolved>1e-7) {solid[kind]=volume-dissolved;if(water>0&&!s.ppt&&!notes.includes(SAT))notes.push(SAT);}
      } else if(s.aq) aqueous[kind]=volume;
      else oily[kind]=volume;
    }
    if(sum(solid)>0) result.push({volume:sum(solid),parts:solid,solid:true});
    if(sum(aqueous)>0) result.push({volume:sum(aqueous),parts:aqueous});
    if(sum(oily)>0) result.push({volume:sum(oily),parts:oily});
    return {layers:result,notes};
  }

  const num=(n,digits=2)=>new Intl.NumberFormat('ca-ES',{maximumFractionDigits:digits}).format(n);
  function amount(n) {
    if(n>=1e6) return num(n/1e6,3)+' L';
    if(n>=1000) return num(n/1000,n>=100000?0:n>=10000?1:2)+' mL';
    return num(n,n>=100?0:1)+' µL';
  }

  // Descripció llegible del contingut d'una capa o d'un conjunt de parts.
  function describe(parts,solid) {
    const total=sum(parts);
    if(total<=0) return 'buit';
    const names=Object.entries(parts).filter(([kind,v])=>v/total>(S[kind]?.dye?2e-6:.0005)).sort((a,b)=>b[1]-a[1]);
    if(solid) return names.every(([kind])=>S[kind]?.ppt)?'precipitat de '+names.map(([kind])=>S[kind].name).join(' + '):names.map(([kind])=>S[kind]?.short||S[kind]?.name||kind).join(' + ')+' sòlid';
    const notes=[];
    const water=waterLike(parts);
    if(parts.nacl) {
      const g=grams('nacl',parts.nacl), litres=total/1e6;
      notes.push('NaCl '+num(g/litres,g/litres<10?2:1)+' g/L ('+num(g/(total/1000)*100,2)+' %)');
    }
    for(const kind of ['bicarb','acetate','glucose','cuso4']) if(parts[kind]>total*1e-5) notes.push((S[kind].short||S[kind].name)+' '+num(grams(kind,parts[kind])/(total/1e6),1)+' g/L');
    if(parts.ethanol) notes.push('etanol al '+num(parts.ethanol/total*100,1)+' %');
    const cloud=Object.keys(parts).filter(kind=>S[kind]?.ppt&&parts[kind]>0);
    if(cloud.length) notes.push('precipitat de '+cloud.map(kind=>S[kind].name).join(' + ')+' en suspensió');
    if(parts.bleach&&parts.bleach/total<.999) notes.push('lleixiu 1:'+num(total/parts.bleach,1));
    const rest=names.filter(([kind])=>!['nacl','ethanol','bicarb','acetate','glucose','cuso4'].includes(kind)&&!S[kind]?.ppt&&!(kind==='bleach'&&parts.bleach/total<.999));
    const dyes=rest.filter(([kind])=>S[kind]?.dye);
    let others=rest.filter(([kind])=>!S[kind]?.dye);
    const aqua=others.filter(([kind])=>['water','distilled','tap'].includes(kind));
    if(aqua.length>1) others=[...others.filter(entry=>!aqua.includes(entry)),['water',aqua.reduce((n,[,v])=>n+v,0)]].sort((a,b)=>b[1]-a[1]);
    if(others.length===1&&!notes.length&&!dyes.length) return S[others[0][0]]?.name||others[0][0];
    const mainWater=others.length&&others.every(([kind])=>['water','distilled','tap'].includes(kind));
    let text=notes.join(' · ');
    if(dyes.length) text+=(text?' · ':'')+dyes.map(([kind,v])=>S[kind].name+' '+num(v/total*100,v/total<.0001?4:v/total<.01?3:1)+' %').join(' + ');
    if(!mainWater&&others.length) text+=(text?' · ':'')+others.slice(0,3).map(([kind,v])=>(S[kind]?.name||kind)+' '+num(v/total*100,0)+' %').join(' + ');
    else if(!text) text=S[others[0][0]].name;
    else if(mainWater&&water/total>.01) text+=' en aigua';
    return text;
  }

  // ——— Reaccions ———
  // Modifica «parts» (µL) i torna què ha passat: {changed, tags, notes, gas (mol), heat (J), foam, fumes}.
  function react(parts,temp=21) {
    const out={changed:false,tags:[],notes:[],gas:0,heat:0,foam:false,fumes:null};
    const has=kind=>(parts[kind]||0)>1e-7;
    const add=(kind,volume)=>{if(volume>0) parts[kind]=(parts[kind]||0)+volume;};
    const drop=(kind,volume)=>{parts[kind]=Math.max(0,(parts[kind]||0)-volume);if(parts[kind]<1e-7) delete parts[kind];};
    // Gasta n mols d'una dissolució (conc mol/L) i torna-ne el volum com a aigua.
    const spend=(kind,n,conc)=>{const volume=Math.min(parts[kind]||0,n/conc*1e6);drop(kind,volume);add('water',volume);};
    const spendSolid=(kind,n)=>drop(kind,volumeOf(kind,n*S[kind].molar));
    const makeSolid=(kind,n)=>{const volume=volumeOf(kind,n*S[kind].molar);add(kind,volume);drop('water',Math.min(parts.water||0,volume));};
    const done=(tag,text)=>{out.changed=true;out.tags.push(tag);if(text) out.notes.push(text);};
    const liquid=()=>Math.max(1e-9,sum(parts)-(parts.oil||0));
    // 1. Lleixiu + àcid: allibera clor.
    if(has('bleach')&&(has('hcl')||has('vinegar'))) {
      const acidKind=has('hcl')?'hcl':'vinegar', conc=acidKind==='hcl'?1:S.vinegar.weak;
      const n=Math.min(molLiquid(parts,'bleach',.7),molLiquid(parts,acidKind,conc)/2);
      if(n>1e-9) {spend('bleach',n,.7);spend(acidKind,2*n,conc);makeSolid('nacl',n);out.fumes='chlorine';out.gas+=n*.3;
        done('chlorine','PERILL: lleixiu + àcid allibera clor, un gas tòxic. En un laboratori real no es barregen mai.');}
    }
    // 2. Neutralització àcid fort + base forta.
    if(has('hcl')&&has('naoh')) {
      const n=Math.min(molLiquid(parts,'hcl',1),molLiquid(parts,'naoh',1));
      if(n>1e-9) {spend('hcl',n,1);spend('naoh',n,1);makeSolid('nacl',n);out.heat+=n*57000;done('neutral','Neutralització: àcid + base → sal + aigua (desprèn calor).');}
    }
    // 3. Base forta + vinagre.
    if(has('naoh')&&has('vinegar')) {
      const n=Math.min(molLiquid(parts,'naoh',1),molLiquid(parts,'vinegar',S.vinegar.weak));
      if(n>1e-9) {spend('naoh',n,1);spend('vinegar',n,S.vinegar.weak);makeSolid('acetate',n);out.heat+=n*55000;done('neutral','Neutralització: l’hidròxid de sodi neutralitza l’àcid acètic.');}
    }
    // 4. Àcid + bicarbonat: CO₂.
    for(const [acidKind,conc] of [['hcl',1],['vinegar',S.vinegar.weak]]) if(has(acidKind)&&has('bicarb')) {
      const n=Math.min(molLiquid(parts,acidKind,conc),molSolid(parts,'bicarb'));
      if(n>1e-9) {spend(acidKind,n,conc);spendSolid('bicarb',n);makeSolid(acidKind==='hcl'?'nacl':'acetate',n);out.gas+=n;done('co2','Efervescència: l’àcid i el bicarbonat alliberen diòxid de carboni.');}
    }
    // 5. Nitrat de plata + clorurs: precipitat blanc.
    if(has('agno3')) {
      const chloride=molSolid(parts,'nacl')+molLiquid(parts,'hcl',1)+molLiquid(parts,'tap',.001)+molLiquid(parts,'blood',.1)+molLiquid(parts,'plasma',.1)+molLiquid(parts,'urine',.12)+molLiquid(parts,'bleach',.7);
      const n=Math.min(molLiquid(parts,'agno3',.1),chloride);
      if(n>1e-10) {spend('agno3',n,.1);spendSolid('nacl',Math.min(n,molSolid(parts,'nacl')));makeSolid('agcl',n);done('agcl','Precipitat blanc de clorur de plata: hi ha clorurs.');}
    }
    // 6. Sulfat de coure + hidròxid de sodi: precipitat blau.
    if(has('cuso4')&&has('naoh')) {
      const n=Math.min(molSolid(parts,'cuso4'),molLiquid(parts,'naoh',1)/2);
      if(n>1e-9) {spendSolid('cuso4',n);spend('naoh',2*n,1);makeSolid('cuoh2',n);done('cuoh2','Precipitat blau d’hidròxid de coure(II).');}
    }
    // 7. Aigua oxigenada + catalasa (sang, llevat) o lleixiu: oxigen.
    if(has('h2o2')) {
      const catalyst=(parts.blood||0)+(parts.hemolysate||0)+(parts.yeast||0)+(parts.plasma||0)*.1+(parts.bleach||0);
      if(catalyst>liquid()*.002) {
        const n=molLiquid(parts,'h2o2',.88);
        spend('h2o2',n,.88);out.gas+=n/2;out.heat+=n*98000;out.foam=has('soap')||has('blood')||has('hemolysate')||has('yeast');
        done('o2',has('bleach')&&catalyst===(parts.bleach||0)?'El lleixiu descompon l’aigua oxigenada: bombolles d’oxigen.':'La catalasa descompon l’aigua oxigenada: bombolles d’oxigen i escuma.');
      }
    }
    // 8. Benedict + sucre reductor, només en calent.
    if(has('benedict')&&has('glucose')) {
      if(temp>=75) {
        const n=Math.min(molLiquid(parts,'benedict',.07)/2,molSolid(parts,'glucose'));
        if(n>1e-10) {spend('benedict',2*n,.07);spendSolid('glucose',n);makeSolid('cu2o',n);done('benedict','Benedict positiu: precipitat vermell maó, hi ha sucre reductor.');}
      } else out.hint='El reactiu de Benedict necessita calor: escalfa-ho a 80–100 °C a la placa.';
    }
    // 9. Proteïna: coagula amb molt d'etanol o amb calor.
    if(has('albumin')&&((parts.ethanol||0)/liquid()>.35||temp>=70)) {
      const volume=parts.albumin;drop('albumin',volume);add('coag',volume*.12);add('water',volume*.88);
      done('coag',temp>=70?'La calor desnaturalitza la proteïna: coagula.':'L’etanol desnaturalitza la proteïna: precipita.');
    }
    // 10. Hemòlisi en medi hipotònic, amb sabó o amb etanol.
    if(has('blood')) {
      const diluent=liquid()-parts.blood, salt=diluent>0?(parts.nacl||0)/1000*S.nacl.rho/(diluent/1e6):9;
      if((diluent>parts.blood&&salt<4.5)||(parts.soap||0)/liquid()>.01||(parts.ethanol||0)/liquid()>.2) {
        add('hemolysate',parts.blood);delete parts.blood;done('lysis','Hemòlisi: els hematies es trenquen i la barreja queda vermella i transparent.');
      }
    }
    return out;
  }
  // Treu «volume» µL de dissolvent per evaporació (primer l'etanol). Torna el volum evaporat.
  const VOLATILE=['ethanol','distilled','water','tap','saline','vinegar','h2o2','hcl','naoh','agno3','benedict','biuret','starch','albumin','yeast','yeastx','urine','hemolysate','plasma','bleach'];
  function evaporate(parts,volume) {
    let left=volume;
    for(const kind of VOLATILE) {
      if(left<=0) break;
      const take=Math.min(parts[kind]||0,left);
      if(take<=0) continue;
      parts[kind]-=take;left-=take;if(parts[kind]<1e-7) delete parts[kind];
    }
    return volume-left;
  }
  // Punt d'ebullició aproximat (°C).
  const boiling=parts=>{const total=sum(parts)||1;return 100-22*Math.min(1,(parts.ethanol||0)/total*1.4);};
  const volatile=parts=>VOLATILE.reduce((n,kind)=>n+(parts[kind]||0),0);

  // ——— Espectrofotometria: absorbància a 1 cm segons la composició (bandes gaussianes per colorant + terbolesa) ———
  const SPECTRA={mblue:[[664,1],[612,.5]],cviolet:[[590,1]],safranin:[[520,1]],fuchsin:[[545,1]],mgreen:[[620,1],[425,.25]],eosin:[[517,1]],morange:[[465,1]],tartrazine:[[427,1]],
    lugol:[[460,.5]],nigrosin:[[570,.8],[640,.5]],giemsa:[[650,.7],[550,.6]],red:[[505,1]],blue:[[630,1]],cuso4:[[800,1]],benedict:[[740,1]],blood:[[541,.9],[577,1]],hemolysate:[[541,.9],[577,1]]};
  const TURBID={blood:60,yeast:14,yeastx:14,starch:1.5,agcl:300,cuoh2:300,cu2o:400,coag:200,packedCells:90};
  function absorbance(parts,nm) {
    const total=sum(parts)||1;
    let A=0;
    for(const [kind,volume] of Object.entries(parts)) {
      const share=volume/total;
      if(SPECTRA[kind]) A+=share*(S[kind].k||0)*.25*SPECTRA[kind].reduce((n,[peak,height])=>n+height*Math.exp(-(((nm-peak)/38)**2)),0);
      if(TURBID[kind]) A+=share*TURBID[kind];
    }
    const p=pH(parts);
    if(parts.phth&&p>8.2) A+=parts.phth/total*220*Math.exp(-(((nm-553)/38)**2));
    if(parts.btb) A+=parts.btb/total*175*Math.exp(-(((nm-(p>7?615:430))/38)**2));
    return A;
  }
  // ——— Electroforesi: mobilitat relativa (+ cap al pol negatiu, colorants catiònics; − cap al positiu, aniònics) ———
  const MOBILITY={mblue:.5,safranin:.6,fuchsin:.7,mgreen:.8,cviolet:.9,giemsa:.45,eosin:-.45,morange:-.55,tartrazine:-.7,red:-.5,blue:-.35,btb:-.5,nigrosin:-.2,hemolysate:-.15};
  const mobility=kind=>MOBILITY[kind]||0;

  return {S,look,mass,grams,volumeOf,stir,describe,amount,num,sum,waterLike,solvent,pH,strip,react,evaporate,boiling,volatile,absorbance,mobility};
})();
