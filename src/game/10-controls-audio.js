// ---------------------------------------------------------------- input
const keys={},pressed={};
addEventListener('keydown',e=>{
  const c=e.code;
  if(['Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(c))e.preventDefault();
  if(!keys[c])pressed[c]=true;
  keys[c]=true;
  if(c==='Space')onSpace();
  // Toggle keys are edge-triggered: ignore browser auto-repeat so holding P/T
  // cannot flicker pause/mute. Held movement is unaffected (keys[] still set,
  // and pressed[] was already edge-guarded above).
  if(!e.repeat){
    if(c==='KeyT'){muted=!muted;say(muted?'MUTED':'SOUND ON')}
    if(c==='KeyP'&&G.mode==='play')G.paused=!G.paused;
  }
});
addEventListener('keyup',e=>{keys[e.code]=false});

// ---------------------------------------------------------------- audio
let AC=null,master=null,muted=false;
function audioInit(){
  if(AC)return;
  AC=new (window.AudioContext||window.webkitAudioContext)();
  master=AC.createGain();master.gain.value=.4;master.connect(AC.destination);
}
function tone(f0,f1,dur,type,vol,when=0){
  if(!AC||muted)return;
  const t=AC.currentTime+when,o=AC.createOscillator(),gn=AC.createGain();
  o.type=type;o.frequency.setValueAtTime(Math.max(f0,1),t);
  o.frequency.exponentialRampToValueAtTime(Math.max(f1,1),t+dur);
  gn.gain.setValueAtTime(vol,t);gn.gain.exponentialRampToValueAtTime(.001,t+dur);
  o.connect(gn);gn.connect(master);o.start(t);o.stop(t+dur+.02);
}
function noise(dur,vol,fc,when=0){
  if(!AC||muted)return;
  const t=AC.currentTime+when,n=Math.floor(AC.sampleRate*dur);
  const b=AC.createBuffer(1,n,AC.sampleRate),d=b.getChannelData(0);
  for(let i=0;i<n;i++)d[i]=(rnd()*2-1)*(1-i/n);
  const s=AC.createBufferSource();s.buffer=b;
  const f=AC.createBiquadFilter();f.type='lowpass';f.frequency.value=fc;
  const gn=AC.createGain();gn.gain.setValueAtTime(vol,t);gn.gain.exponentialRampToValueAtTime(.001,t+dur);
  s.connect(f);f.connect(gn);gn.connect(master);s.start(t);
}
const sfx={
  jump:()=>tone(180,430,.1,'square',.1),
  land:()=>noise(.05,.1,1400),
  punch:()=>{tone(600,90,.06,'square',.06);noise(.05,.08,3000)},
  hit:()=>{noise(.09,.45,900);tone(160,40,.1,'square',.2)},
  kick:()=>{noise(.12,.5,700);tone(120,35,.13,'square',.25)},
  spin:()=>{noise(.1,.3,1200);tone(500,80,.08,'sawtooth',.12)},
  stomp:()=>{noise(.16,.55,500);tone(90,28,.2,'square',.3)},
  wall:()=>{noise(.13,.5,650);tone(70,25,.16,'square',.22)},
  hurt:()=>tone(240,80,.12,'square',.18),
  gib:()=>{noise(.14,.4,1600);tone(90,30,.15,'sawtooth',.15)},
  spawn:()=>tone(70,140,.12,'square',.1),
  wave:()=>{tone(140,140,.1,'square',.15);tone(190,190,.14,'square',.15,0,.1)},
  ui:()=>tone(900,900,.03,'square',.08),
};
// comic yelps
function yelp(kind){
  if(!AC||muted)return;
  const base=pick([260,310,370,430,520]);
  const sh=kind==='fat'?[.7,130]:kind==='red'?[1.65,220]:kind==='fast'?[1.35,150]:[1,180];
  tone(base*sh[0]*.7,base*sh[0]*1.9,.12*sh[1]/180,'sawtooth',.1);
  tone(base*sh[0]*2.4,base*sh[0]*1.1,.14,'square',.05,0,.02);
}

