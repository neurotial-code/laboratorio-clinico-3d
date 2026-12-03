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
    giemsa:{name:'Giemsa',color:0x4a3aa8,k:800,rho:1,aq:true,dye:true}
  };
  const clear=[.72,.88,.93];
  const rgb=hex=>[(hex>>16&255)/255,(hex>>8&255)/255,(hex&255)/255];
  const sum=parts=>Object.values(parts).reduce((a,b)=>a+b,0);
  const waterLike=parts=>(parts.water||0)+(parts.distilled||0)+(parts.tap||0)+(parts.saline||0);

  // Color i opacitat d'una barreja: els colorants dominen segons la seva força i s'aclareixen en diluir-se.
  function look(parts,solid) {
    if(solid) return {r:.96,g:.96,b:.94,opacity:1,depth:1};
    const total=sum(parts)||1;
    let r=0,g=0,b=0,weight=0;
    for(const [kind,volume] of Object.entries(parts)) {
      const s=S[kind]; if(!s||volume<=0) continue;
      const w=volume/total*s.k, c=rgb(s.color);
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
        const solvent=waterLike(all)+(all.bleach||0)+(all.plasma||0)+(all.blood||0);
        const limit=volumeOf(kind,s.solubility*solvent/1000);
        const dissolved=Math.min(volume,limit);
        if(dissolved>1e-7) aqueous[kind]=dissolved;
        if(volume-dissolved>1e-7) {solid[kind]=volume-dissolved;if(solvent>0)notes.push('La dissolució està saturada: queda sòlid sense dissoldre.');}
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
    if(solid) return names.map(([kind])=>S[kind]?.short||S[kind]?.name||kind).join(' + ')+' sòlid';
    const notes=[];
    const water=waterLike(parts);
    if(parts.nacl) {
      const g=grams('nacl',parts.nacl), litres=total/1e6;
      notes.push('NaCl '+num(g/litres,g/litres<10?2:1)+' g/L ('+num(g/(total/1000)*100,2)+' %)');
    }
    if(parts.ethanol) notes.push('etanol al '+num(parts.ethanol/total*100,1)+' %');
    if(parts.bleach&&parts.bleach/total<.999) notes.push('lleixiu 1:'+num(total/parts.bleach,1));
    const rest=names.filter(([kind])=>!['nacl','ethanol'].includes(kind)&&!(kind==='bleach'&&parts.bleach/total<.999));
    const dyes=rest.filter(([kind])=>S[kind]?.dye);
    const others=rest.filter(([kind])=>!S[kind]?.dye);
    if(others.length===1&&!notes.length&&!dyes.length) return S[others[0][0]]?.name||others[0][0];
    const mainWater=others.length&&others.every(([kind])=>['water','distilled','tap'].includes(kind));
    let text=notes.join(' · ');
    if(dyes.length) text+=(text?' · ':'')+dyes.map(([kind,v])=>S[kind].name+' '+num(v/total*100,v/total<.0001?4:v/total<.01?3:1)+' %').join(' + ');
    if(!mainWater&&others.length) text+=(text?' · ':'')+others.slice(0,3).map(([kind,v])=>(S[kind]?.name||kind)+' '+num(v/total*100,0)+' %').join(' + ');
    else if(!text) text=S[others[0][0]].name;
    else if(mainWater&&water/total>.01) text+=' en aigua';
    return text;
  }

  return {S,look,mass,grams,volumeOf,stir,describe,amount,num,sum,waterLike};
})();
