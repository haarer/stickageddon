const ATK={
  punch:{dur:.2,dmg:1,range:15,front:1,kb:[240,60],a0:.35,a1:.8,cd:0},
  kick :{dur:.28,dmg:1,range:19,front:1,kb:[330,120],a0:.35,a1:.8,cd:0},
  fly  :{dur:.32,dmg:1.4,range:17,front:1,kb:[360,90],a0:.35,a1:.8,cd:0},
  spin :{dur:.34,dmg:1.3,range:24,front:0,kb:[300,150],a0:.35,a1:.8,cd:0},
  stomp:{dur:.45,dmg:3,range:0,front:0,kb:[200,60],a0:.35,a1:.8,cd:0,stomp:1},
  throw:{dur:.24,dmg:0,range:0,front:1,kb:[0,0],a0:.35,a1:.8,cd:0},
};
// Per-weapon move overrides, merged over the unarmed defaults above.
// Each entry is a full cfg: reach (range), damage (dmg), knockback (kb),
// duration (dur), active window (a0..a1 fractions of dur), cooldown (cd),
// and the VFX id consumed by drawPlayerAttack (vfx).
// Staff = longer, broad sweeping arc (hits front and back). Axe = slower, heavier hit.
const WATK={
  staff:{
    punch:{dur:.3,dmg:1.6,range:30,front:0,kb:[330,150],a0:.28,a1:.78,cd:.12,vfx:'sweep'},
    spin :{dur:.38,dmg:1.5,range:28,front:0,kb:[320,170],a0:.35,a1:.8,cd:.2,vfx:'sweep'},
  },
  axe:{
    punch:{dur:.42,dmg:2.6,range:22,front:1,kb:[430,230],a0:.42,a1:.85,cd:.34,vfx:'cleave'},
    spin :{dur:.44,dmg:1.8,range:20,front:0,kb:[360,190],a0:.4,a1:.85,cd:.4,vfx:'cleave'},
  },
};
function wMove(w,st){return w&&WATK[w]&&WATK[w][st]||null}
function playerAtk(st){
  const P=G.player;
  if(P.at||P.stagger>0||P.dead||(P.cdT||0)>0)return;
  const w=P.weapon;
  if(st==='punch'){
    if(w==='star'){startAtk('throw');sfx.punch()}           // star stays a ranged throw
    else if(wMove(w,'punch')){startAtk('punch',wMove(w,'punch'));w==='staff'?sfx.spin():sfx.kick()}
    else{startAtk('punch');sfx.punch()}
  }
  else if(st==='kick'){
    if(!P.onGround){startAtk('fly');P.vy=Math.max(P.vy,-40)}else startAtk('kick');
    sfx.punch();
  }
  else if(st==='spin'){
    const m=wMove(w,'spin');
    if(m)startAtk('spin',m);else startAtk('spin');
    sfx.spin();
  }
  else if(st==='stomp'){startAtk('stomp');P.vy=Math.max(P.vy,180);sfx.kick()}
}
function startAtk(name,cfg){
  const P=G.player;
  cfg=cfg||ATK[name];
  P.at={name,cfg};P.hitDone=false;P.st=0;
  P.cdT=0;
  if(name==='throw'){
    const h=armEnd(P,1);
    G.props.push({kind:'star',x:h.x,y:h.y,vx:P.face*rr(320,380),vy:rr(-30,10),rot:0,vr:P.face*22,life:2.4,t:0,dir:P.face});
  }
  else if(!cfg.stomp&&P.onGround)P.vx+=P.face*(name==='punch'?90:name==='kick'?130:60);
}
function endAtk(){
  const P=G.player;
  P.cdT=P.at?.cfg?.cd||0;
  P.at=null;P.chain=0;
}
