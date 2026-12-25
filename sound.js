// Original generated sound: a 10 Hz binaural beat under a slow, warm major chord. No audio files.
// Left ear 211 Hz, right ear 221 Hz: headphones are needed to hear the difference as a beat.
const Sound=(()=>{
const LEFT=211,RIGHT=221,CHORD=[108,162,216,270,324,432,540];
let ctx,out,on=false,level=.6,ducked=false,timer;
function build(c){
  const master=c.createGain(),tone=(f,type,g,pan,to)=>{const o=c.createOscillator(),v=c.createGain(),p=c.createStereoPanner();o.type=type;o.frequency.value=f;v.gain.value=g;p.pan.value=pan;o.connect(v).connect(p).connect(to);o.start();return v};
  master.gain.value=0;master.connect(c.destination);
  tone(LEFT,'sine',.13,-1,master);tone(RIGHT,'sine',.13,1,master);
  const soft=c.createBiquadFilter();soft.type='lowpass';soft.frequency.value=900;soft.connect(master);
  // Each note swells at its own slow rate, so the chord keeps shifting without a loop
  CHORD.forEach((f,i)=>{const g=.05/(1+i*.18),v=tone(f,'triangle',g,i%2?.35:-.35,soft),l=c.createOscillator(),d=c.createGain();l.frequency.value=.031+i*.011;d.gain.value=g*.8;l.connect(d).connect(v.gain);l.start()});
  return master;
}
const aim=()=>{const t=ctx.currentTime;out.gain.cancelScheduledValues(t);out.gain.setTargetAtTime(on?level*(ducked?.25:1):0,t,on?.7:.25)};
return {build,
  set(v){if(v===on)return;if(v&&!ctx){try{ctx=new AudioContext();out=build(ctx)}catch{ctx=null;return}}
    on=v;clearTimeout(timer);if(on)ctx.resume().catch(()=>{});aim();if(!on)timer=setTimeout(()=>ctx.suspend(),1500)},
  wake(){if(on&&ctx.state!=='running')ctx.resume().catch(()=>{})},
  volume(v){level=v;if(ctx)aim()},duck(v){ducked=v;if(ctx)aim()}};
})();
