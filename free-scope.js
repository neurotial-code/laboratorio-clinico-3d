// Camps de microscopi de les preparacions del mode lliure (dibuix procedural, dades fictícies).
// labScopeDraw(c,d,power): dibuixa dins del sistema de coordenades de la mostra i retorna true si la coneix.
// labScopePost(c,d,canvas): vel d'imatge quan falta oli a 100× o quan n'hi ha amb un objectiu sec.
(() => {
  const rnd=(i,j,k=0)=>{const s=Math.sin(i*127.1+j*311.7+k*74.7)*43758.5453;return s-Math.floor(s);};
  const TAU=Math.PI*2;

  // Recorre una graella amb desplaçament aleatori i només crida «each» per als punts visibles.
  function scatter(view,step,seed,each) {
    const x0=Math.floor((view.x-view.r)/step), x1=Math.ceil((view.x+view.r)/step);
    const y0=Math.floor(-view.r/step), y1=Math.ceil(view.r/step);
    for(let i=x0;i<=x1;i++) for(let j=y0;j<=y1;j++) {
      const x=(i+rnd(i,j,seed)-.5)*step, y=(j+rnd(i,j,seed+1)-.5)*step;
      if(x*x+y*y>232*232) continue;
      each(x,y,i,j);
    }
  }

  function blood(c,view,power) {
    c.fillStyle='rgba(244,226,214,.55)';c.fillRect(-240,-240,480,480);
    const detail=power>=40;
    // Hematies: discos rosats amb el centre més clar.
    scatter(view,5.1,1,(x,y,i,j)=>{
      if(rnd(i,j,9)<.07) return;
      const r=2.25+rnd(i,j,2)*.45;
      c.fillStyle='rgba(214,122,130,'+(.62+rnd(i,j,3)*.2)+')';
      c.beginPath();c.ellipse(x,y,r,r*(.9+rnd(i,j,4)*.1),rnd(i,j,5)*3,0,TAU);c.fill();
      if(detail) {
        c.strokeStyle='rgba(168,78,92,.55)';c.lineWidth=.22;c.stroke();
        c.fillStyle='rgba(248,214,208,.78)';c.beginPath();c.arc(x+.15,y-.1,r*.42,0,TAU);c.fill();
      }
    });
    // Plaquetes.
    scatter(view,13,20,(x,y,i,j)=>{
      if(rnd(i,j,21)>.5) return;
      c.fillStyle='rgba(122,74,150,.8)';
      c.beginPath();c.arc(x,y,.55+rnd(i,j,22)*.3,0,TAU);c.fill();
    });
    // Leucòcits: neutròfils (nucli lobulat), limfòcits (nucli rodó) i algun eosinòfil.
    scatter(view,34,30,(x,y,i,j)=>{
      const kind=rnd(i,j,31);
      if(kind>.62) return;
      const r=kind<.4?4.1:kind<.56?3.1:4.2;
      c.fillStyle='rgba(244,228,222,.96)';c.beginPath();c.arc(x,y,r+.5,0,TAU);c.fill();
      if(kind<.4) {
        c.fillStyle='rgba(236,198,206,.95)';c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
        c.fillStyle='#5b2c8c';
        const lobes=3+Math.floor(rnd(i,j,32)*2), turn=rnd(i,j,33)*TAU;
        for(let k=0;k<lobes;k++) {const a=turn+k*1.25;c.beginPath();c.ellipse(x+Math.cos(a)*r*.42,y+Math.sin(a)*r*.42,r*.36,r*.27,a,0,TAU);c.fill();}
        if(detail) {c.fillStyle='rgba(170,110,160,.5)';for(let k=0;k<14;k++){c.beginPath();c.arc(x+(rnd(i+k,j,34)-.5)*r*1.5,y+(rnd(i,j+k,35)-.5)*r*1.5,.16,0,TAU);c.fill();}}
      } else if(kind<.56) {
        c.fillStyle='rgba(150,186,226,.95)';c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
        c.fillStyle='#432178';c.beginPath();c.arc(x+.2,y-.1,r*.82,0,TAU);c.fill();
      } else {
        c.fillStyle='rgba(240,150,120,.95)';c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
        c.fillStyle='#5b2c8c';
        for(const s of [-1,1]) {c.beginPath();c.ellipse(x+s*r*.38,y,r*.34,r*.44,0,0,TAU);c.fill();}
        if(detail) {c.fillStyle='rgba(226,82,52,.85)';for(let k=0;k<18;k++){c.beginPath();c.arc(x+(rnd(i+k,j,36)-.5)*r*1.6,y+(rnd(i,j+k,37)-.5)*r*1.6,.26,0,TAU);c.fill();}}
      }
    });
  }

  function gramPositive(c,view,power) {
    c.fillStyle='rgba(246,240,236,.5)';c.fillRect(-240,-240,480,480);
    // Cocs violetes en raïms (estafilococs) i alguna cadena curta.
    scatter(view,17,40,(x,y,i,j)=>{
      if(rnd(i,j,41)<.3) return;
      const chain=rnd(i,j,42)>.78, n=chain?5+Math.floor(rnd(i,j,43)*6):7+Math.floor(rnd(i,j,43)*22);
      const turn=rnd(i,j,44)*TAU;
      for(let k=0;k<n;k++) {
        let px,py;
        if(chain) {px=x+Math.cos(turn)*k*1.55+Math.sin(k*.9)*.3;py=y+Math.sin(turn)*k*1.55+Math.cos(k*.7)*.3;}
        else {const a=k*2.4+turn, d=Math.sqrt(k)*1.05;px=x+Math.cos(a)*d;py=y+Math.sin(a)*d;}
        c.fillStyle='rgba('+(70+rnd(i,k,45)*24|0)+',34,'+(138+rnd(j,k,46)*30|0)+',.92)';
        c.beginPath();c.arc(px,py,.78,0,TAU);c.fill();
        if(power>=100) {c.fillStyle='rgba(190,160,230,.5)';c.beginPath();c.arc(px-.2,py-.22,.24,0,TAU);c.fill();}
      }
    });
  }

  function gramNegative(c,view) {
    c.fillStyle='rgba(248,238,236,.5)';c.fillRect(-240,-240,480,480);
    // Bacils rosats (safranina), sols o en parelles.
    scatter(view,6.2,50,(x,y,i,j)=>{
      if(rnd(i,j,51)<.42) return;
      const a=rnd(i,j,52)*Math.PI, length=2.3+rnd(i,j,53)*1.6;
      c.strokeStyle='rgba('+(214+rnd(i,j,54)*20|0)+','+(70+rnd(i,j,55)*30|0)+',104,.9)';
      c.lineWidth=.82;c.lineCap='round';
      c.beginPath();c.moveTo(x-Math.cos(a)*length/2,y-Math.sin(a)*length/2);c.lineTo(x+Math.cos(a)*length/2,y+Math.sin(a)*length/2);c.stroke();
    });
  }

  function urine(c,view,power) {
    c.fillStyle='rgba(236,232,202,.45)';c.fillRect(-240,-240,480,480);
    // Cèl·lules epitelials escamoses: grans, poligonals i pàl·lides, amb nucli petit.
    scatter(view,46,60,(x,y,i,j)=>{
      if(rnd(i,j,61)>.55) return;
      const r=9+rnd(i,j,62)*4, turn=rnd(i,j,63)*TAU;
      c.beginPath();
      for(let k=0;k<7;k++) {const a=turn+k*TAU/7, d=r*(.82+rnd(i+k,j,64)*.3);k?c.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d):c.moveTo(x+Math.cos(a)*d,y+Math.sin(a)*d);}
      c.closePath();c.fillStyle='rgba(206,198,160,.3)';c.fill();c.strokeStyle='rgba(120,112,84,.55)';c.lineWidth=.35;c.stroke();
      c.fillStyle='rgba(104,96,78,.7)';c.beginPath();c.arc(x+1,y-.6,1.5,0,TAU);c.fill();
    });
    // Hematies (cercles petits de doble contorn) i leucòcits (granulosos).
    scatter(view,15,70,(x,y,i,j)=>{
      const kind=rnd(i,j,71);
      if(kind>.5) return;
      if(kind<.3) {
        c.strokeStyle='rgba(150,120,80,.75)';c.lineWidth=.35;c.beginPath();c.arc(x,y,1.7,0,TAU);c.stroke();
        c.strokeStyle='rgba(150,120,80,.35)';c.beginPath();c.arc(x,y,.9,0,TAU);c.stroke();
      } else {
        c.fillStyle='rgba(170,160,120,.5)';c.strokeStyle='rgba(110,102,76,.75)';c.lineWidth=.35;
        c.beginPath();c.arc(x,y,2.5,0,TAU);c.fill();c.stroke();
        if(power>=40) {c.fillStyle='rgba(90,84,62,.7)';for(let k=0;k<7;k++){c.beginPath();c.arc(x+(rnd(i+k,j,72)-.5)*3,y+(rnd(i,j+k,73)-.5)*3,.3,0,TAU);c.fill();}}
      }
    });
    // Cristalls d'oxalat de calci (sobre de carta) i algun cilindre hialí.
    scatter(view,58,80,(x,y,i,j)=>{
      const kind=rnd(i,j,81);
      if(kind<.4) {
        const s=2.6+rnd(i,j,82)*1.6;
        c.save();c.translate(x,y);c.rotate(rnd(i,j,83)*1.5);
        c.fillStyle='rgba(255,255,248,.75)';c.strokeStyle='rgba(96,96,84,.9)';c.lineWidth=.35;
        c.fillRect(-s,-s,2*s,2*s);c.strokeRect(-s,-s,2*s,2*s);
        c.beginPath();c.moveTo(-s,-s);c.lineTo(s,s);c.moveTo(s,-s);c.lineTo(-s,s);c.stroke();
        c.restore();
      } else if(kind>.86) {
        c.save();c.translate(x,y);c.rotate(rnd(i,j,84)*TAU);
        c.fillStyle='rgba(214,210,186,.34)';c.strokeStyle='rgba(124,118,92,.5)';c.lineWidth=.35;
        c.beginPath();c.moveTo(-16,-3.4);c.lineTo(16,-3.1);c.arc(16,0,3.1,-Math.PI/2,Math.PI/2);c.lineTo(-16,3.4);c.arc(-16,0,3.4,Math.PI/2,-Math.PI/2);c.fill();c.stroke();
        c.restore();
      }
    });
  }

  const fields={
    'Frotis de sang':blood,
    'Bacteris grampositius':gramPositive,
    'Bacteris gramnegatius':gramNegative,
    'Sediment urinari':urine
  };

  window.labScopeDraw=(c,d,power)=>{
    const draw=fields[d.sample];
    if(!draw) return false;
    const magnification=Math.sqrt(power/4);
    draw(c,{x:d.shift*2/magnification,r:225/magnification+14},power);
    return true;
  };

  window.labScopePost=(c,d,canvas)=>{
    if(!fields[d.sample]) return;
    const size=canvas.width, dry=d.power==='100×'&&!d.oil, smeared=d.oil&&d.power!=='100×';
    if(!dry&&!smeared) return;
    // Sense oli a 100× (o amb oli sota un objectiu sec) la imatge perd nitidesa i contrast.
    const copy=document.createElement('canvas');copy.width=copy.height=size;
    copy.getContext('2d').drawImage(canvas,0,0);
    c.save();c.filter='blur('+(dry?5:7)+'px)';c.drawImage(copy,0,0);c.filter='none';
    c.fillStyle=dry?'rgba(250,244,220,.34)':'rgba(240,232,190,.42)';c.fillRect(0,0,size,size);
    c.restore();
  };
})();
