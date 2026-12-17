// ---------------------------------------------------------------- player
// Moved here from 41-platforms.js in Phase 2C so that file owns only
// platform collision logic; 41-platforms.js now holds the shared swept
// one-way landing helper (actorGroundY / platSurfaceY).
function newPlayer(){
  return{x:240,y:GROUND,vx:0,vy:0,face:1,onGround:true,jumps:0,coyote:0,st:0,
    dead:false,at:null,chain:0,hp:3,inv:0,stagger:0,eye:true,
    weapon:null,wArm:1,spinA:null,band:C.red,
    armP:[[-2.1,-1.0],[-2.5,-1.2]],armT:[[-2.1,-1.0],[-2.5,-1.2]],
    legP:[[2.4,0.2],[2.8,0.2]],legT:[[2.4,0.2],[2.8,0.2]],
    lean:0,leanT:0,maxJ:2};
}
function playerTick(dt){
  const P=G.player;
  if(P.dead)return;
  P.inv-=dt;P.stagger-=dt;P.coyote-=dt;P.st+=dt;
  if(P.cdT>0)P.cdT-=dt;
  const L=keys.KeyA||keys.ArrowLeft,R=keys.KeyD||keys.ArrowRight;
  const inAtk=P.at&&P.at.name!=='fly';
  let ax=0;
  if(P.stagger<=0&&!(inAtk&&P.at.name!=='fly')){
    if(L&&!R)ax=-1;if(R&&!L)ax=1;
    if(ax&&P.onGround)P.face=ax;
  }
  const spd=145,acc=P.onGround?1800:900;
  P.vx+=ax*acc*dt;
  if(!ax)P.vx*=P.onGround?.72:.92;
  P.vx=clamp(P.vx,P.at&&P.at.name==='fly'?-250:-spd,P.at&&P.at.name==='fly'?250:spd);
  // jump (Space or Up)
  const jumpPressed=pressed.Space||pressed.ArrowUp;
  if(P.stagger<=0&&jumpPressed){
    if(P.onGround||P.coyote>0){
      P.vy=-315;P.jumps=1;P.onGround=false;P.coyote=0;
      sfx.jump();dust(P.x,P.y,4);
    }else if(P.jumps<P.maxJ){
      P.jumps++;P.vy=-285;sfx.jump();
      part({type:'shock',x:P.x,y:P.y-8,r0:2,r:10,life:.18,fill:C.ink});
    }
  }
  if(!keys.Space&&!keys.ArrowUp&&P.vy<-120)P.vy=-120;
  // attacks
  if(pressed.KeyB)playerAtk('punch');
  if(pressed.KeyN)playerAtk('kick');           // auto-becomes flying kick in air
  if(pressed.KeyM)playerAtk(P.onGround?'spin':'stomp');
  // physics
  if(!P.onGround)P.vy+=GRAV*dt;
  const prevY=P.y;
  P.x+=P.vx*dt;P.y+=P.vy*dt;
  P.x=clamp(P.x,6,W-6);
  // Shared swept one-way platform landing (41-platforms.js): rejects upward
  // motion, catches high-speed downward crossings, requires horizontal overlap.
  const gy=actorGroundY(prevY,P.y,P.x,P.vy);
  if(P.y>=gy){
    if(!P.onGround){
      if(P.at&&P.at.name==='stomp')stompLand();
      else{sfx.land();dust(P.x,gy,5)}
    }
    P.y=gy;P.vy=0;P.onGround=true;P.jumps=0;P.coyote=.08;
  }else if(P.onGround)P.onGround=false;   // walked off a platform
  // attack windows
  if(P.at){
    const a=P.at,c=a.cfg,tt=P.st/c.dur;
    if(tt>=c.a0&&tt<=c.a1&&!a.hitDone)hitWindow(a,c);
    if(P.at&&tt>=1)endAtk();
  }
  // pose targets
  const t=P.at;
  const tt=t?P.st/t.cfg.dur:0;
  const P2=P.weapon&&P.at&&P.at.name==='spin';
  P.spinA=P2?P.st*TAU*3:null;
  if(P.stagger>0){
    P.leanT=-.4*P.face;P.armT=[[-2.4,-1.6],[-1.2,-0.6]];P.legT=[[1.9,-0.2],[2.6,0.4]];
  }else if(t){
    if(t.name==='punch'){
      const ext=clamp((tt-.25)/.3,0,1)*(1-clamp((tt-.75)/.25,0,1)); // 0 in, 1 punch
      P.armT=[[lerp(-0.9,0.02,ext),lerp(-1.7,0.02,ext)],[ -1.9,-1.7]];  // rear guard
      P.leanT=lerp(-.12,.22,ext)*P.face;P.legT=[[1.5,-0.15],[2.2,0.35]];
    }
    else if(t.name==='kick'){
      const s=clamp((tt-.3)/.35,0,1)*(1-clamp((tt-.8)/.2,0,1));  // chamber -> snap
      P.legT=[[lerp(1.1,0.15,s),lerp(1.9,-0.15,s)],[lerp(1.7,2.15,1),0.1]];  // front leg snap, back plant
      P.leanT=-.3*P.face;P.armT=[[-2.0,-1.5],[-1.0,-1.2]];
    }
    else if(t.name==='fly'){
      const s=clamp((tt-.15)/.4,0,1);
      P.legT=[[lerp(1.2,0.05,s),lerp(1.9,-0.05,s)],[-1.6,-1.7]];  // front kick, rear leg folded
      P.leanT=-.5*P.face;P.armT=[[-2.3,-1.1],[-2.7,-1.1]];         // arms back for momentum
    }
    else if(t.name==='spin'){
      const s=P.st*TAU*2.2;
      P.armT=[[s,0.1],[s+Math.PI,0.1]];                            // arms sweep wide
      P.legT=[[1.7,-0.5],[1.55,0.5]];P.leanT=Math.sin(s)*.15;
    }
    else if(t.name==='stomp'){
      P.legT=[[1.05,0.5],[0.7,0.6]];                               // both knees driving down
      P.armT=[[-2.4,-0.7],[-2.9,-0.7]];P.leanT=0;                  // arms up, balance
    }
    else if(t.name==='throw'){
      const s=clamp((tt-.2)/.5,0,1);                               // cock back then whip forward
      P.armT=[[-2.6,-1.1],[lerp(-2.8,0.15,s),lerp(-1.2,0.05,s)]];
      P.leanT=lerp(-.25,.3,s)*P.face;P.legT=[[1.5,-0.2],[2.1,0.3]];
    }
  }else if(!P.onGround){
    const rise=P.vy<0;
    P.legT=[[rise?1.5:1.2,-0.5],[rise?2.0:-0.2, rise?1.4:0.1]];     // tuck legs in air
    P.armT=[[-2.3,-1.2],[-1.0,-1.3]];P.leanT=clamp(P.vx/400,-.25,.25);
  }else if(ax){
    const ph=P.st*12;
    P.legT=[[1.5+Math.sin(ph)*.45,-Math.max(0,.4+Math.sin(ph)*.4)],[1.95+Math.sin(ph+Math.PI)*.45,-Math.max(0,.4+Math.sin(ph+Math.PI)*.4)]];
    P.armT=[[-2.0+Math.sin(ph+Math.PI)*.3,-1.4],[-1.6+Math.sin(ph)*.3,-1.6]];
    P.leanT=.18*ax;
  }else{
    const br=Math.sin(G.time*3.2)*.08,bob=Math.sin(G.time*6.4)*.02;   // boxer bounce
    P.legT=[[1.5+br*.2,-0.2],[2.05-br*.2,0.25]];
    P.armT=[[-2.05+br,-1.6],[-1.55-br,-1.9]];
    P.leanT=bob;
  }
  // angle lerp — snap fast during a strike, ease back slower (kung-fu flow)
  const k=Math.min(1,dt*(P.at?48:P.stagger>0?40:20));
  for(let i=0;i<2;i++){
    P.armP[i]=[alerp(P.armP[i][0],P.armT[i][0],k),P.armT[i][1]];
    P.legP[i]=[alerp(P.legP[i][0],P.legT[i][0],k),P.legT[i][1]];
  }
  P.lean=alerp(P.lean,P.leanT,Math.min(1,dt*12));
  // hurt blink
  P.eye=!(P.inv>0&&Math.floor(G.time*20)%2===0);
}
function hitWindow(a,c){
  const P=G.player,hitAny=[];
  for(const e of G.enemies){
    if(e.dead||e.state==='spawn')continue;
    const dx=e.x-P.x,d=Math.abs(dx),h=Math.abs(e.y-P.y)<30;
    if(d<=c.range&&h&&(c.front?sign(dx)===P.face||d<8:true)&&!hitAny.includes(e))hitAny.push(e);
  }
  if(!hitAny.length)return;
  a.hitDone=true;
  for(const e of hitAny){
    const dir=sign(e.x-P.x)||P.face;
    hurtEnemy(e,c.dmg,dir,c.kb[0],c.kb[1],a.name);
  }
  hitStop(a.name==='stomp'?.09:.045);
  shake(a.name==='spin'?4:3);
  addCombo();
}
function stompLand(){
  const P=G.player;
  endAtk();
  shake(6);flash(C.ink);dust(P.x,P.y,14);sfx.stomp();hitStop(.1);
  shock(P.x,P.y,46,C.ink);
  let hit=false;
  for(const e of G.enemies)if(!e.dead&&Math.abs(e.x-P.x)<46&&Math.abs(e.y-P.y)<40){
    hurtEnemy(e,3,sign(e.x-P.x)||1,180,320,'stomp');addCombo();hit=true;
  }
  stampBlood(P.x,P.y,8,14);
  if(hit)pop(P.x,P.y-40,'SUPER STOMP!',C.red);
}
function damagePlayer(dir,px,py,label){
  const P=G.player;
  if(P.dead||P.inv>0||P.stagger>0)return;
  if(P.at&&P.at.name==='fly')return;  // flying kick dominates
  P.hp--;
  P.stagger=.42;P.inv=.6;P.vx=dir*px;P.vy=-py;P.onGround=false;
  P.at=null;
  sfx.hurt();flash(C.red);shake(2.5);hitStop(.05);
  blood(P.x,P.y-12,6,.8);
  pop(P.x,P.y-34,label||'OUCH!',C.red);
  if(label==='CHOKE!')yelp('player');
  G.combo=0;
  if(P.hp<=0)playerDie();
}
function playerDie(){
  const P=G.player;
  if(P.dead)return;
  P.dead=true;
  blood(P.x,P.y-12,26,1.2);stampSpray(P.x,P.y-12,sign(P.vx)||P.face,20);
  G.corpses.push(newRagdoll({x:P.x,y:P.y,face:P.face,lean:0,ragColor:C.ink},P.vx,-200));
  slow(.25,1.1);flash(C.red);shake(6);sfx.gib();
  scheduleGameOver();
}
function addCombo(){
  G.combo++;G.comboT=1.8;
  if(G.combo>G.maxCombo)G.maxCombo=G.combo;
  if(G.combo===8)pop(G.player.x,G.player.y-46,'NICE!',C.ink);
  if(G.combo===16)pop(G.player.x,G.player.y-46,'WOW!',C.red);
  if(G.combo===26)pop(G.player.x,G.player.y-46,'KUNGFU!!!',C.red);
}

