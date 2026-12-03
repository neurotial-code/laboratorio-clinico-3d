window.createLabAudio = () => {
  let context, output, tone, harmonics, level, enabled=false;
  const audioType=window.AudioContext||window.webkitAudioContext;
  function initialize() {
    context=new audioType();
    output=context.createGain();
    output.gain.value=0;
    output.connect(context.destination);
    const filter=context.createBiquadFilter();
    filter.type='lowpass';filter.frequency.value=560;filter.Q.value=.4;
    level=context.createGain();
    level.gain.value=0;
    filter.connect(level);
    level.connect(output);
    tone=context.createOscillator();
    tone.type='sine';tone.frequency.value=40;
    const undertone=context.createGain();undertone.gain.value=.54;
    tone.connect(undertone);undertone.connect(filter);
    harmonics=context.createOscillator();
    harmonics.type='triangle';harmonics.frequency.value=105;
    harmonics.connect(filter);
    tone.start();harmonics.start();
  }

  return {
    available:Boolean(audioType),
    async toggle() {
      if(!audioType) return false;
      try {
        if(!context) initialize();
        if(!enabled) await context.resume();
      } catch {
        return false;
      }
      enabled=!enabled;
      output.gain.setTargetAtTime(enabled?.68:0,context.currentTime,.065);
      return enabled;
    },
    motor(rpm,distance=1.5) {
      if(!context) return;
      const t=context.currentTime;
      const revs=Math.max(0,rpm)/60;
      const attenuation=1/Math.max(1,distance*.53);
      tone.frequency.setTargetAtTime(36+revs*1.14,t,.09);
      harmonics.frequency.setTargetAtTime(81+revs*2.7,t,.07);
      level.gain.setTargetAtTime(Math.min(.108,revs*.0023)*attenuation,t,.10);
    },
    pipette(action) {
      if(!enabled||!context) return;
      const time=context.currentTime;
      const snap=context.createOscillator(), envelope=context.createGain();
      snap.type='triangle';
      snap.frequency.setValueAtTime(action==='adjust'?1050:action==='tip'?640:490,time);
      snap.frequency.exponentialRampToValueAtTime(190,time+.028);
      envelope.gain.setValueAtTime(.0001,time);
      envelope.gain.exponentialRampToValueAtTime(action==='adjust'?.035:.065,time+.003);
      envelope.gain.exponentialRampToValueAtTime(.0001,time+.045);
      snap.connect(envelope);envelope.connect(output);
      snap.onended=()=>{snap.disconnect();envelope.disconnect();};
      snap.start(time);snap.stop(time+.05);
    },
    // Cops del material en caure: 'thud' (plàstic), 'clink' (vidre), 'clang' (metall), 'shatter' (vidre trencat) i 'splash'.
    impact(kind,strength=1,distance=1.5) {
      if(!enabled||!context||distance>12) return;
      const t=context.currentTime, gain=Math.min(1,.25+strength/5)/Math.max(1,distance*.55);
      const length={thud:.12,clink:.2,clang:.5,shatter:.55,splash:.32,fizz:.9}[kind]||.15;
      const count=Math.floor(context.sampleRate*length), buffer=context.createBuffer(1,count,context.sampleRate), wave=buffer.getChannelData(0);
      const pings=kind==='shatter'?Array.from({length:9},()=>({at:Math.random()*.3,f:2600+Math.random()*5200,d:28+Math.random()*30})):null;
      for(let i=0;i<count;i++) {
        const m=i/context.sampleRate, noise=Math.random()*2-1;
        if(kind==='thud') wave[i]=(noise*.5+Math.sin(m*820)*.5)*Math.exp(-m*48);
        else if(kind==='clink') wave[i]=(Math.sin(m*13800)*.5+Math.sin(m*22600)*.32+noise*.1*Math.exp(-m*160))*Math.exp(-m*26);
        else if(kind==='clang') wave[i]=(Math.sin(m*6900)*.4+Math.sin(m*18200)*.3+Math.sin(m*27000)*.2)*Math.exp(-m*9);
        else if(kind==='fizz') wave[i]=noise*(.35+.65*Math.random())*Math.sin(Math.min(1,m*8)*1.57)*Math.exp(-m*3.2)*.7;
        else if(kind==='splash') wave[i]=noise*Math.sin(Math.min(1,m*30)*1.57)*Math.exp(-m*13)*.8;
        else {let v=noise*Math.exp(-m*11)*.55;for(const p of pings) if(m>p.at) v+=Math.sin((m-p.at)*p.f*6.283)*Math.exp(-(m-p.at)*p.d)*.2;wave[i]=v;}
      }
      const source=context.createBufferSource(), filter=context.createBiquadFilter(), envelope=context.createGain();
      source.buffer=buffer;
      filter.type=kind==='thud'?'lowpass':kind==='splash'?'bandpass':'highpass';
      filter.frequency.value=kind==='thud'?700:kind==='splash'?1300:kind==='shatter'?1800:kind==='fizz'?3800:900;
      envelope.gain.value=gain*(kind==='shatter'?.22:kind==='thud'?.2:kind==='fizz'?.07:.13);
      source.connect(filter);filter.connect(envelope);envelope.connect(output);
      source.onended=()=>{source.disconnect();filter.disconnect();envelope.disconnect();};
      source.start(t);
    },
    latch(open,distance=1.5) {
      if(!enabled || !context || distance>8) return;
      const t=context.currentTime;
      const count=Math.floor(context.sampleRate*.115);
      const envelope=context.createGain();
      const buffer=context.createBuffer(1,count,context.sampleRate);
      const waveform=buffer.getChannelData(0);
      for(let i=0;i<count;i++) {
        const moment=i/context.sampleRate;
        waveform[i]=((Math.random()*2-1)*.52+Math.sin(moment*(open?860:532))*.48)*Math.exp(-moment*(open?69:56));
      }
      const source=context.createBufferSource();
      source.buffer=buffer;
      const filter=context.createBiquadFilter();
      filter.type='lowpass';filter.frequency.value=open?2400:1140;
      envelope.gain.value=(open?.080:.113)/Math.max(1,distance*.59);
      source.connect(filter);filter.connect(envelope);envelope.connect(output);
      source.onended=()=>{source.disconnect();filter.disconnect();envelope.disconnect();};
      source.start(t);
    }
  };
};
