// 432 Hz Positive Energy Binaural Beats Engine
// Concert pitch A4 = 432 Hz (all ratios derived from 432 Hz)
const Sound=(()=>{
  const A4=432;
  const note=semi=>A4*Math.pow(2,semi/12);
  // Uplifting A-major progressions: Amaj9 -> Dmaj9 -> F#m9 -> Eadd9
  const CHORDS=[
    {bass:note(-24),pad:[note(-12),note(-5),note(-1),note(2),note(4)],harp:[note(0),note(4),note(7),note(11),note(14),note(16)]},
    {bass:note(-19),pad:[note(-7),note(-3),note(0),note(4),note(7)],harp:[note(2),note(5),note(9),note(12),note(16),note(17)]},
    {bass:note(-27),pad:[note(-15),note(-8),note(-5),note(-1),note(4)],harp:[note(-3),note(0),note(4),note(7),note(11),note(14)]},
    {bass:note(-29),pad:[note(-17),note(-10),note(-5),note(-1),note(2)],harp:[note(-5),note(-1),note(2),note(4),note(7),note(11)]}
  ];
  const MODES={
    alpha:{beat:10,carrier:216,cutoff:1050,binaural:true},
    theta:{beat:6,carrier:180,cutoff:780,binaural:true},
    uplift:{beat:12,carrier:216,cutoff:1280,binaural:true},
    pad:{beat:0,carrier:216,cutoff:1100,binaural:false}
  };

  let ctx=null,master=null,ambientGain=null,fxBus=null,reverbSend=null,delayL=null,delayR=null;
  let binL=null,binR=null,binGain=null,padFilter=null,subOsc=null,padVoices=[];
  let on=false,level=0.65,ducked=false,mode='alpha',melodyOn=true,chimesOn=true;
  let chordIdx=0,chordTimer=null,harpTimer=null,suspendTimer=null;
  let holdNodes=null;
  let muted=true; // follows the Sound on/off button, so off means silent

  function makeReverb(c,dur=4.2,decay=2.8){
    const rate=c.sampleRate,len=Math.floor(rate*dur),buf=c.createBuffer(2,len,rate);
    for(let ch=0;ch<2;ch++){
      const d=buf.getChannelData(ch);
      let prev=0;
      for(let i=0;i<len;i++){
        const env=Math.pow(1-i/len,decay);
        const white=Math.random()*2-1;
        prev=prev*0.72+white*0.28; // warm damped tail
        d[i]=prev*env;
      }
    }
    const conv=c.createConvolver();
    conv.buffer=buf;
    return conv;
  }

  function ensure(){
    if(ctx)return true;
    try{
      const AC=window.AudioContext||window.webkitAudioContext;
      ctx=new AC();
    }catch{return false}

    // Mastering limiter
    const comp=ctx.createDynamicsCompressor();
    comp.threshold.value=-12;comp.knee.value=18;comp.ratio.value=4;comp.attack.value=0.01;comp.release.value=0.25;
    comp.connect(ctx.destination);

    master=ctx.createGain();
    master.gain.value=1;
    master.connect(comp);

    ambientGain=ctx.createGain();
    ambientGain.gain.value=0;
    ambientGain.connect(master);

    // 4.2s stereo cathedral reverb
    const reverb=makeReverb(ctx,4.2,2.7);
    const revWet=ctx.createGain();revWet.gain.value=0.48;
    reverbSend=ctx.createGain();reverbSend.gain.value=1;
    reverbSend.connect(reverb).connect(revWet).connect(ambientGain);

    // Stereo ping-pong delay (420ms L / 630ms R) with 1800 Hz LP feedback
    delayL=ctx.createDelay(1.5);delayL.delayTime.value=0.42;
    delayR=ctx.createDelay(1.5);delayR.delayTime.value=0.63;
    const fbL=ctx.createGain();fbL.gain.value=0.34;
    const fbR=ctx.createGain();fbR.gain.value=0.32;
    const lpL=ctx.createBiquadFilter();lpL.type='lowpass';lpL.frequency.value=1800;
    const lpR=ctx.createBiquadFilter();lpR.type='lowpass';lpR.frequency.value=1800;
    const panL=ctx.createStereoPanner();panL.pan.value=-0.7;
    const panR=ctx.createStereoPanner();panR.pan.value=0.7;
    const delWet=ctx.createGain();delWet.gain.value=0.32;

    delayL.connect(lpL).connect(panL).connect(delWet);
    delayR.connect(lpR).connect(panR).connect(delWet);
    lpL.connect(fbL).connect(delayR);
    lpR.connect(fbR).connect(delayL);
    delWet.connect(ambientGain);
    delWet.connect(reverbSend);

    fxBus=ctx.createGain();
    fxBus.connect(ambientGain);
    fxBus.connect(reverbSend);

    // Pure binaural carrier oscillators (left & right hard-panned)
    binGain=ctx.createGain();binGain.gain.value=0.14;
    binGain.connect(ambientGain);
    binL=ctx.createOscillator();binR=ctx.createOscillator();
    binL.type='sine';binR.type='sine';
    const bPanL=ctx.createStereoPanner();bPanL.pan.value=-1;
    const bPanR=ctx.createStereoPanner();bPanR.pan.value=1;
    binL.connect(bPanL).connect(binGain);
    binR.connect(bPanR).connect(binGain);
    binL.start();binR.start();

    // Warm lowpass-filtered pad bus
    padFilter=ctx.createBiquadFilter();
    padFilter.type='lowpass';
    padFilter.frequency.value=1050;
    padFilter.Q.value=0.6;
    padFilter.connect(fxBus);

    // Gliding sub-bass
    subOsc=ctx.createOscillator();subOsc.type='sine';
    const subGain=ctx.createGain();subGain.gain.value=0.12;
    subOsc.connect(subGain).connect(ambientGain);
    subOsc.frequency.value=CHORDS[0].bass;
    subOsc.start();

    // 5 stereo detuned warm pad voices with independent slow breathing LFOs
    padVoices=CHORDS[0].pad.map((freq,i)=>{
      const o1=ctx.createOscillator(),o2=ctx.createOscillator();
      o1.type='triangle';o2.type='sine';
      o1.frequency.value=freq*0.9985;
      o2.frequency.value=freq*1.0015;
      const g=ctx.createGain();
      const base=0.055/(1+i*0.14);
      g.gain.value=base;
      const pan=ctx.createStereoPanner();
      pan.pan.value=(i%2?1:-1)*(0.25+i*0.1);
      const lfo=ctx.createOscillator(),lg=ctx.createGain();
      lfo.frequency.value=0.05+i*0.017;
      lg.gain.value=base*0.42;
      lfo.connect(lg).connect(g.gain);
      o1.connect(g);o2.connect(g);
      g.connect(pan).connect(padFilter);
      o1.start();o2.start();lfo.start();
      return {o1,o2};
    });

    applyMode(true);
    return true;
  }

  function applyMode(instant){
    if(!ctx)return;
    const cfg=MODES[mode]||MODES.alpha;
    const t=ctx.currentTime,tau=instant?0.02:0.8;
    binL.frequency.setTargetAtTime(cfg.carrier-cfg.beat/2,t,tau);
    binR.frequency.setTargetAtTime(cfg.carrier+cfg.beat/2,t,tau);
    binGain.gain.setTargetAtTime(cfg.binaural?0.13:0,t,tau);
    padFilter.frequency.setTargetAtTime(cfg.cutoff,t,tau);
  }

  function stepChord(){
    if(!ctx||!on)return;
    chordIdx=(chordIdx+1)%CHORDS.length;
    const c=CHORDS[chordIdx],t=ctx.currentTime;
    subOsc.frequency.setTargetAtTime(c.bass,t,1.6);
    padVoices.forEach((v,i)=>{
      const f=c.pad[i]||c.pad[0];
      v.o1.frequency.setTargetAtTime(f*0.9985,t,1.8);
      v.o2.frequency.setTargetAtTime(f*1.0015,t,1.8);
    });
  }

  function pluckHarp(){
    if(!ctx||!on||!melodyOn||document.hidden)return;
    const notes=CHORDS[chordIdx].harp;
    const freq=notes[Math.floor(Math.random()*notes.length)];
    const t=ctx.currentTime;
    const o=ctx.createOscillator(),o2=ctx.createOscillator(),g=ctx.createGain(),p=ctx.createStereoPanner();
    o.type='sine';o2.type='triangle';
    o.frequency.value=freq;o2.frequency.value=freq*2;
    const g2=ctx.createGain();g2.gain.value=0.18;
    g.gain.setValueAtTime(0.0001,t);
    g.gain.exponentialRampToValueAtTime(0.055,t+0.03);
    g.gain.exponentialRampToValueAtTime(0.0001,t+2.6);
    p.pan.value=(Math.random()*1.2)-0.6;
    o.connect(g);o2.connect(g2).connect(g);
    g.connect(p);
    p.connect(reverbSend);
    p.connect(Math.random()>0.5?delayL:delayR);
    o.start(t);o2.start(t);
    o.stop(t+2.7);o2.stop(t+2.7);
  }

  function scheduleLoops(){
    clearInterval(chordTimer);clearTimeout(harpTimer);
    if(!on)return;
    chordTimer=setInterval(stepChord,14000);
    const nextHarp=()=>{
      if(!on)return;
      pluckHarp();
      harpTimer=setTimeout(nextHarp,2600+Math.random()*3400);
    };
    harpTimer=setTimeout(nextHarp,1200);
  }

  function aim(){
    if(!ctx)return;
    const t=ctx.currentTime;
    const target=on?level*(ducked?0.15:1):0;
    ambientGain.gain.cancelScheduledValues(t);
    ambientGain.gain.setTargetAtTime(target,t,on?0.75:0.25);
  }

  // Tactile 432 Hz interactive cues
  function startHold(){
    if(!chimesOn||muted)return;
    if(!ensure())return;
    if(ctx.state!=='running')ctx.resume().catch(()=>{});
    stopHold();
    const t=ctx.currentTime;
    // Rising harmonic fifth: A3 (216 Hz) + E4 (324 Hz)
    const o1=ctx.createOscillator(),o2=ctx.createOscillator(),g=ctx.createGain();
    o1.type='sine';o2.type='triangle';
    o1.frequency.setValueAtTime(216,t);
    o1.frequency.linearRampToValueAtTime(222,t+3);
    o2.frequency.setValueAtTime(324,t);
    o2.frequency.linearRampToValueAtTime(333,t+3);
    const g2=ctx.createGain();g2.gain.value=0.35;
    g.gain.setValueAtTime(0.0001,t);
    g.gain.linearRampToValueAtTime(0.11*level,t+2.95);
    o1.connect(g);o2.connect(g2).connect(g);
    g.connect(master);
    o1.start(t);o2.start(t);
    holdNodes={o1,o2,g};
  }

  function stopHold(){
    if(!holdNodes||!ctx)return;
    const {o1,o2,g}=holdNodes;
    holdNodes=null;
    const t=ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(Math.max(g.gain.value,0.0001),t);
    g.gain.exponentialRampToValueAtTime(0.0001,t+0.12);
    try{o1.stop(t+0.14);o2.stop(t+0.14)}catch{}
  }

  function chime(freqs,step=0.11,dur=1.6,vol=0.11){
    if(!chimesOn||muted)return;
    if(!ensure())return;
    if(ctx.state!=='running')ctx.resume().catch(()=>{});
    const t0=ctx.currentTime;
    freqs.forEach((f,i)=>{
      const t=t0+i*step;
      const o=ctx.createOscillator(),g=ctx.createGain();
      o.type='sine';o.frequency.value=f;
      g.gain.setValueAtTime(0.0001,t);
      g.gain.exponentialRampToValueAtTime(vol*level,t+0.02);
      g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
      o.connect(g).connect(master);
      o.start(t);o.stop(t+dur+0.05);
    });
  }

  return {
    set(v){
      if(v===on)return;
      if(v&&!ensure())return;
      on=v;
      clearTimeout(suspendTimer);
      if(on){ctx.resume().catch(()=>{});scheduleLoops()}
      else{clearInterval(chordTimer);clearTimeout(harpTimer);suspendTimer=setTimeout(()=>{if(!on&&ctx)ctx.suspend()},3200)}
      aim();
    },
    wake(){if(on&&ctx&&ctx.state!=='running')ctx.resume().catch(()=>{})},
    volume(v){level=v;aim()},
    duck(v){ducked=v;aim()},
    setMode(m){mode=m;applyMode(false)},
    setMelody(v){melodyOn=!!v},
    setChimes(v){chimesOn=!!v},
    setMuted(v){muted=v;if(v)stopHold()},
    startHold,
    stopHold,
    unlockChime(){stopHold();chime([note(7),note(12)],0.11,1.7,0.12)}, // E5 -> A5
    finishChime(){chime([note(0),note(4),note(7),note(12)],0.12,2.2,0.11)}, // A4 -> C#5 -> E5 -> A5
    stepTick(){chime([note(7)],0,0.45,0.07)}
  };
})();
