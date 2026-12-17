// ---------------------------------------------------------------- waves
let spawnQueue=[],spawnT=0,waveBanner=0,between=0;
function nextWave(){
  G.wave++;G.stats.wave=G.wave;
  const w=G.wave,kinds=[];
  const add=(k,n)=>{for(let i=0;i<n;i++)kinds.push(k)};
  add('white',Math.ceil(w*.7)+1);
  if(w>=2)add('red',Math.floor(w*.6));
  if(w>=3)add('fast',Math.floor((w-1)*.5));
  if(w>=4)add('fat',Math.floor((w-2)*.35));
  kinds.sort(()=>rnd()-.5);
  spawnQueue=kinds;spawnT=.8;waveBanner=2;between=0;
  say(w===6?'WAVE 6 — THEY REACTIVATE':w===10?'WAVE 10 — THE HORDE':'WAVE '+w);
  sfx.wave();
}
function waveTick(dt){
  if(waveBanner>0)waveBanner-=dt;
  if(spawnQueue.length){
    spawnT-=dt;
    if(spawnT<=0&&G.enemies.filter(e=>!e.dead).length<8){
      const k=spawnQueue.shift();
      const side=rnd()<.5?1:-1;
      spawnEnemy(k,side>0?W+8:-8);
      spawnT=Math.max(.35,1.4-G.wave*.08)-rnd()*.2;
    }
  }else if(!G.enemies.some(e=>!e.dead)&&!G.player.dead){
    between+=dt;
    if(between>.9){
      G.corpses=G.corpses.filter(c=>c.deadT<8);
      nextWave();
    }
  }
}

// ---------------------------------------------------------------- scene
function drawScene(){
  const p=g;
  p.fillStyle=C.paper;p.fillRect(0,0,W,H);
  p.strokeStyle=C.wall3;p.lineWidth=1;
  for(let y=8;y<GROUND;y+=14)
    for(let x=-14;x<W+14;x+=36){
      const off=(Math.floor(y/14)%2)*18;
      p.strokeRect((x+off)+.5,y+.5,34,12);
    }
  // ground slab
  p.fillStyle=C.wall1;p.fillRect(0,GROUND,W,H-GROUND);
  p.strokeStyle=C.ink;p.beginPath();p.moveTo(0,GROUND+.5);p.lineTo(W,GROUND+.5);p.stroke();
  p.fillStyle=C.wall2;for(const gr of GRIME)p.fillRect(gr.x,gr.y,1,1);
  // platforms
  for(const pl of PLAT){
    p.fillStyle=C.wall1;p.fillRect(pl.x,pl.y,pl.w,4);
    p.strokeStyle=C.ink;p.strokeRect(pl.x+.5,pl.y+.5,pl.w-1,3);
  }
  p.fillStyle=C.wall2;for(const gr of PGRIME)p.fillRect(gr.x,gr.y,1,1);
  // decals
  for(const d of G.decals){
    p.globalAlpha=clamp(d.life/4,0,1)*.85;
    p.fillStyle=C.red;
    for(const b of d.blob)p.fillRect(b.x|0,b.y|0,Math.max(1,b.r|0),Math.max(1,b.r|0));
  }
  p.globalAlpha=1;
}

// ---------------------------------------------------------------- HUD
function hud(){
  const p=g,P=G.player,S=G.stats;
  p.font=FONT;p.fillStyle=C.ink;p.textBaseline='top';
  p.textAlign='left';p.fillText('WAVE '+G.wave,6,4);
  p.textAlign='right';p.fillText('KILLS '+S.kills,W-6,4);
  p.textAlign='center';if(G.best)p.fillText('BEST '+G.best,W/2,4);
  // lives as skulls (bottom left)
  for(let i=0;i<3;i++){
    const on=i<P.hp;
    if(on)drawSkull(p,12+i*12,H-10,3.5,true);
    else{p.strokeStyle=C.gray;p.strokeRect(12+i*12-3,H-14,7,7)}
  }
  // combo
  if(G.combo>1&&G.comboT>0){
    p.font='bold '+(G.combo>11?15:11)+'px "Courier New",monospace';
    p.textAlign='center';
    p.fillStyle=G.combo>11?C.red:C.ink;
    p.fillText('COMBO '+G.combo+'x',W/2,18);
  }
  // kill feed
  if(G.killLog.length){
    p.font=FONT_S;p.textAlign='right';p.fillStyle=C.gray;
    const n=Math.min(G.killLog.length,5);
    for(let i=0;i<n;i++){
      p.globalAlpha=.2+.6*(i/Math.max(1,n-1));
      p.fillText(G.killLog[G.killLog.length-1-i],W-6,H-6-n+i*9);
    }
    p.globalAlpha=1;
  }
  // wave banner
  if(SAY.t>0){
    p.textAlign='center';p.fillStyle=C.ink;
    p.font='bold 16px "Courier New",monospace';
    p.fillText(SAY.txt,W/2,60-(1-Math.min(1,SAY.t*3))*6);
  }
  if(G.paused){
    p.fillStyle='rgba(239,236,224,.75)';p.fillRect(0,0,W,H);
    p.fillStyle=C.ink;p.textAlign='center';p.font='bold 20px "Courier New",monospace';
    p.fillText('PAUSED',W/2,H/2-8);
    p.font=FONT;p.fillText('P to resume',W/2,H/2+12);
  }
  p.textBaseline='alphabetic';p.textAlign='left';p.font=FONT;
}
function popsTick(dt){for(const q of POP){q.t-=dt;q.y-=22*dt;if(q.t>.72)q.x+=rr(-1,1)}POP=POP.filter(q=>q.t>0)}
function popsDraw(){
  const p=g;p.textAlign='center';
  for(const q of POP){
    const sc=q.t>.7?1.4:1;
    p.font='bold '+Math.round(q.size*sc)+'px "Courier New",monospace';
    p.fillStyle=C.paper;p.fillText(q.txt,(q.x+1)|0,(q.y+1)|0);
    p.fillStyle=q.color;p.fillText(q.txt,q.x|0,q.y|0);
  }
  p.textAlign='left';p.font=FONT;
}


