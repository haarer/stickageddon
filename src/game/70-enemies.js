// ---------------------------------------------------------------- enemies
const POWN=['POW!','BAM!','WHAM!','CRUNCH!','THWACK','OOF!','SMACK!'];
function spawnEnemy(kind,x){
  const e={kind,x,y:GROUND,vx:0,vy:0,face:-sign(x-W/2),r:7,state:'idle',st:0,dead:false,
    hitFlash:0,falling:false,bowl:false,bowlTimer:0,onGround:true,jumpCd:rr(0,.8),
    weapon:null,wArm:1,spinA:null,starCd:rr(1,2.4),
    armP:[[-1.9,-1.3],[-2.3,-1.1]],armT:[[-1.9,-1.3],[-2.3,-1.1]],
    legP:[[1.55,0.2],[2.0,0.2]],legT:[[1.55,0.2],[2.0,0.2]],
    lean:0,leanT:0,color:C.ink,eye:true,
    attackCd:rr(.5,1.5),tele:null,teleMax:.42,hitDone:false,eyeFlick:0};
  if(kind==='white'){e.hp=e.maxHp=3;e.speed=72;e.aggro=34;e.color=C.white}
  if(kind==='red'){e.hp=e.maxHp=4;e.speed=64;e.aggro=26;e.color=C.red;e.weapon='staff'}
  if(kind==='fat'){e.hp=e.maxHp=7;e.speed=38;e.aggro=20;e.big=true;e.weapon='axe'}
  if(kind==='fast'){e.hp=e.maxHp=2;e.speed=112;e.aggro=40;e.weapon='star'}
  e.spawnX=x;
  G.enemies.push(e);sfx.spawn();
  part({type:'shock',x,y:GROUND,r0:2,r:20,life:.2,fill:e.color});
  return e;
}
function enemyTick(e,dt){
  const P=G.player;
  e.st+=dt;e.hitFlash-=dt;e.attackCd-=dt;
  if(e.bowl&&e.bowlTimer>0){e.bowlTimer-=dt;if(e.bowlTimer<=0)killEnemyFromChain(e)}
  if(e.dead)return;
  // falling / knocked down
  if(e.falling){
    const prevY=e.y;   // capture before integration for the swept crossing test
    e.vy+=GRAV*dt;e.y+=e.vy*dt;e.x+=e.vx*dt;e.vx*=.98;
    e.lean=clamp(e.lean+dt*6*sign(e.vx||1),-1.6,1.6);
    if((e.x<6&&e.vx<-140)||(e.x>W-6&&e.vx>140)){wallSplatEnemy(e);return}
    e.x=clamp(e.x,6,W-6);
    // Shared swept one-way platform landing (41-platforms.js): knocked-down
    // enemies resolve against platforms too, not just the ground. Upward
    // bounce velocity is rejected by the helper so the bounce passes through
    // platforms; the high-velocity downward crossing is still caught.
    let gy=GROUND;
    const plY=platSurfaceY(prevY,e.y,e.x,e.vy);
    if(plY!==null)gy=plY;
    if(e.y>=gy){
      e.y=gy;e.vy=-e.vy*.3;e.vx*=.5;
      blood(e.x,gy-4,3,.4);
      if(Math.abs(e.vy)<80){e.vy=0;e.falling=false;e.state='getup';e.st=0;shake(1.5);dust(e.x,gy,4)}
    }
    // bowl: smash into standing enemies (skewer gag)
    for(const o of G.enemies)if(o!==e&&!o.dead&&!o.falling&&o.state!=='getup'&&
      Math.abs(o.x-e.x)<12&&Math.abs(o.y-e.y)<24){
      hurtEnemy(o,1.2,sign(e.vx)||1,Math.abs(e.vx)*.8+140,150,'chain');
      pop(o.x,o.y-30,pick(['SMACK','CLONK','WHAM','THWACK']),C.ink);
      o.bowl=true;o.bowlTimer=.25;o.vx=e.vx*.8;
    }
    poseLerp(e,dt);
    return;
  }
  if(e.state==='getup'){
    e.leanT=0;e.armT=[[-2.3,-1.4],[-2.5,-1.2]];e.legT=[[1.6,-0.3],[2.05,0.3]];
    if(e.st>.6)e.state='idle';
    poseLerp(e,dt);
    return;
  }
  // AI
  const dx=P.x-e.x,adx=Math.abs(dx),dir=dx===0?1:sign(dx);
  if(adx>8)e.face=dir;
  if(e.attackCd<0)e.attackCd=.15;
  const reach=e.weapon==='staff'?26:e.weapon==='axe'?22:15;
  if(e.state==='idle'){
    const sp=e.speed*(e.kind==='fast'?1+Math.sin(G.time*8)*.15:1);
    // ranged ninja keeps distance and throws shurikens
    if(e.weapon==='star'){
      e.starCd-=dt;
      if(adx<120&&e.starCd<=0){e.tele='throw';e.state='tele';e.st=0;e.hitDone=false;e.teleMax=.4;e.vx*=.3;}
      const want=adx<70?-dir:adx>150?dir:0;    // kite
      e.vx=want*sp;e.leanT=.1*want;
      e.jumpCd-=dt;
      if(e.onGround&&e.jumpCd<=0&&P.y<e.y-24&&adx<110){e.vy=-320;e.onGround=false;e.jumpCd=rr(1.2,2.2);}
      e.armT=[[-2.2,-1.3],[-2.6,-1.0]];
      const wk=Math.abs(e.vx)>10?Math.sin(G.time*12)*.45:0;
      e.legT=[[1.5+wk,-Math.max(0,.35+wk*.3)],[2.0-wk,-Math.max(0,.35-wk*.3)]];
      poseLerp(e,dt);
      return;
    }
    const stopDist=e.tele==='choke'?40:reach;
    if(adx>stopDist)e.vx=dir*sp,e.leanT=.18*dir;
    else{e.vx*=(adx>reach+4)?.9:.6;e.leanT=0}
    // chase the player onto platforms: hop when they are above
    e.jumpCd-=dt;
    if(e.onGround&&e.jumpCd<=0&&P.y<e.y-22&&adx<96&&!e.falling){
      e.vy=-335;e.onGround=false;e.jumpCd=rr(1.0,2.0);
      if(adx>stopDist)e.vx=dir*Math.max(sp,120);
    }
    // guard pose (weapon raised); front arm = wArm=1 carries the weapon
    if(e.weapon==='staff'){e.armT=[[-1.0,-1.6],[-1.7,-0.6]];}   // staff held diagonal across body
    else if(e.weapon==='axe'){e.armT=[[-2.2,-1.2],[-2.3,0.7]];}  // axe upright, blade up
    else e.armT=[[-2.05,-1.5],[-1.6,-1.7]];
    const walk=Math.abs(e.vx)>10?Math.sin(G.time*11)*.45:0;
    e.legT=[[1.5+walk,-Math.max(0,.35+walk*.35)],[2.0-walk,-Math.max(0,.35-walk*.35)]];
    if(e.attackCd<=0&&adx<e.aggro+12&&!P.dead){
      const r=rnd();
      if(e.kind==='fat'&&adx<50&&r<.55)e.tele='slam';          // axe chop
      else if(e.weapon==='staff'&&adx<34&&r<.5)e.tele='swing';  // staff sweep
      else if(e.kind==='red'&&adx<70&&r<.4)e.tele='choke';
      else if(adx<20&&r<.5)e.tele='grab';
      else if(e.kind==='white'&&adx<30&&r<.25)e.tele='grab';
      else e.tele='punch';
      e.state='tele';e.st=0;e.hitDone=false;
      e.teleMax=e.tele==='slam'?.6:e.tele==='swing'?.34:e.kind==='fast'?.28:.42;
      e.vx*=.3;
    }
  }
  else if(e.state==='tele'){
    e.vx*=.9;
    const w=Math.min(1,e.st/e.teleMax);
    if(e.tele==='choke')e.armT=[[-1.2-w,-1.4],[-0.6-w,-0.9]];
    else if(e.tele==='slam')e.armT=[[-2.9-w*.6,-0.5],[-2.7-w*.6,-0.5]];      // axe overhead windup
    else if(e.tele==='swing')e.armT=[[-2.6-w*.4,-0.9],[-2.3-w*.4,-0.9]];     // staff raise
    else if(e.tele==='throw')e.armT=[[-2.4,-1.0],[-2.2,-1.2]];               // pull star back
    else e.armT=[[-1.0-w*.9,-1.8],[-2.3,-1.5]];                              // punch windup
    e.eyeFlick=Math.sin(e.st*40)>.2?1:0;
    if(e.st>=e.teleMax){e.state='strike';e.st=0;
      if(e.tele==='throw'){throwStar(e,dir);e.hitDone=true;}
    }
  }
  else if(e.state==='strike'){
    const T=.18;
    if(e.tele==='throw'){
      e.vx*=.7;e.armT=[[-.7,-0.7],[-1.5,-1.0]];   // follow-through, hand thrown forward
    }
    else if(e.tele==='choke'){
      e.vx=adx<60?dir*300:e.vx;e.leanT=.4*dir;e.armT=[[-.35,-0.35],[-.1,-0.35]];
      if(!e.hitDone&&adx<34){e.hitDone=true;damagePlayer(dir,300,80,'CHOKE!')}
    }else if(e.tele==='slam'){
      e.vx=dir*140;e.leanT=.6*dir;e.armT=[[-.1,0.15],[.25,-0.1]];   // axe comes down
      if(e.st>.1&&e.hitDone!==true){
        e.hitDone=true;shake(3);sfx.kick();dust(e.x,GROUND,8);shock(e.x,GROUND,44,C.ink);
        slashFx(e.x-dir*6,e.y-6,dir,-1.4,.8);
        if(Math.abs(dx)<50&&P.onGround)damagePlayer(dir,420,180,'SLAM!');
      }
    }else if(e.tele==='swing'){
      const s=clamp(e.st/.16,0,1);
      e.vx=dir*160;e.leanT=.35*dir;e.spinA=null;
      const a=lerp(-2.4,0.5,s);          // staff sweeps through
      e.armT=[[a,-0.35],[a-0.4,-0.35]];
      if(e.st>.1&&e.hitDone!==true){e.hitDone=true;
        slashFx(e.x+dir*10,e.y-11,dir,-1.2,1.3);sfx.spin();
        if(adx<reach+8&&Math.abs(e.y-P.y)<28)damagePlayer(dir,300,90,'WHACK!');
      }
    }else if(e.tele==='grab'){
      e.vx=dir*200;e.armT=[[-.9,-0.9],[-.6,-0.8]];
      if(!e.hitDone&&adx<18){e.hitDone=true;damagePlayer(dir,260,90,'GRAB!')}
    }else{ // punch
      e.vx=dir*180;e.leanT=.35*dir;
      const ext=clamp(e.st/.12,0,1);
      e.armT=[[lerp(-1.5,0.05,ext),lerp(-1.7,0.02,ext)],[-2.2,-1.6]];
      if(!e.hitDone&&adx<reach){e.hitDone=true;damagePlayer(dir,230,70)}
    }
    if(e.st>T){
      e.state='idle';e.st=0;e.hitDone=false;
      e.attackCd=e.kind==='fast'?rr(.5,.9):rr(1.2,2.4);
    }
  }
  // physics
  const prevY=e.y;
  e.vy+=GRAV*dt;e.x+=e.vx*dt;e.y+=e.vy*dt;
  e.onGround=false;
  // Shared swept one-way platform landing (41-platforms.js): the rising hop
  // (vy<0) is rejected, so enemies hop through platforms from below and can
  // chase the player onto platforms; the falling crossing lands on them.
  const gy=actorGroundY(prevY,e.y,e.x,e.vy);
  if(e.y>=gy){e.y=gy;e.vy=0;e.onGround=true}
  e.x=clamp(e.x,5,W-5);
  poseLerp(e,dt);
}
function poseLerp(e,dt){
  const k=Math.min(1,dt*(e.state==='strike'||e.state==='tele'?44:18));
  for(let i=0;i<2;i++){
    e.armP[i]=[alerp(e.armP[i][0],e.armT[i][0],k),e.armT[i][1]];
    e.legP[i]=[alerp(e.legP[i][0],e.legT[i][0],k),e.legT[i][1]];
  }
  e.lean=alerp(e.lean,e.leanT,Math.min(1,dt*12));
}
function throwStar(e,dir){
  const h=armEnd(e,1);
  G.props.push({kind:'star',x:h.x,y:h.y,vx:dir*rr(300,360),vy:rr(-30,10),rot:0,vr:dir*22,life:2.4,t:0,dir});
  sfx.punch();
}
function slashFx(x,y,dir,a0,spread){
  G.particles.push({type:'slash',x,y,dir,a0,spread,t:0,life:.22});
}
function weaponPickup(x,y,kind){
  G.props.push({kind:'pickup',weapon:kind,x,y:GROUND-3,vx:rr(-40,40),vy:-rr(120,180),rot:0,vr:rr(-6,6),bounce:1,r:4,life:12,t:0});
}
function hurtEnemy(e,dmg,dir,kbx,kby,type){
  e.hp-=dmg;e.hitFlash=.12;
  const x=e.x,y=e.y-10;
  blood(x,y,4+Math.floor(dmg*3),type==='stomp'?1.3:.7);
  pop(x,y-14,pick(POWN),e.kind==='red'?C.red:C.ink,10);
  yelp(e.kind);
  sfx[type==='stomp'?'stomp':type==='chain'?'kick':'hit']();
  if(type==='stomp'||type==='wall'||G.combo>=12)hitStop(.09);
  if(e.hp<=0){killEnemy(e,dir,kbx,kby,type);return}
  e.falling=true;e.state='falling';e.st=0;
  e.vx=dir*kbx*(e.big?.5:1);e.vy=-kby;
  e.armT=[[-2.5,-1.0],[-1.9,-1.1]];
}
function wallSplatEnemy(e){
  e.x=clamp(e.x,6,W-6);
  const norm=e.x<W/2?1:-1;
  e.dead=true;e.deadAt=G.time;e.falling=false;
  const rd=newRagdoll({x:e.x,y:e.y,face:-norm,lean:0,ragColor:e.color},-norm*40,-40);
  rd.stuck=2.4;rd.verts[0].x=e.x+norm*rd.verts[0].r;
  G.corpses.push(rd);
  stampSpray(e.x,e.y-8,norm,24);
  for(let i=0;i<10;i++)part({type:'gib',x:e.x+(norm>0?rr(0,3):rr(-3,0)),y:e.y-8+rr(-6,6),vx:0,vy:rr(10,50),g:80,life:rr(.8,1.6),r:1,fill:C.red});
  pop(e.x,e.y-34,pick(['SPLAT!','SPLAT','THUD.','OOF']),C.ink);
  registerKill();sfx.wall();shake(4);
}
function killEnemy(e,dir,kbx,kby,type){
  e.dead=true;e.deadAt=G.time;e.falling=false;
  G.combo++;G.comboT=1.8;
  if(G.combo>G.maxCombo)G.maxCombo=G.combo;
  const big=G.combo>=8||type==='stomp'||type==='wall';
  const n=3+ri(0,2)+(big?3:0);
  for(let i=0;i<n;i++)limbGib(rnd()<.25?'head':'arm',e.x+rr(-3,3),e.y-rr(4,20),
    dir*kbx*rr(.4,1.2)+rr(-60,60),-rr(80,260),rr(-14,14));
  blood(e.x,e.y-12,big?22:12,1.2);
  stampBlood(e.x,e.y-6+rr(0,8),big?18:10,big?10:6);
  pop(e.x,e.y-30,pick(['K.O.!','POW!','WHAM!','CRUNCH!','GONE!','YEET!']),C.red,big?12:10);
  sfx.gib();shake(big?4:2);
  if(type==='stomp')flash(C.ink);
  registerKill();
  dropWeapon(e);
  G.corpses.push(newRagdoll({x:e.x,y:e.y,face:dir,lean:0,ragColor:e.color},dir*kbx*.8,-kby*.6));
}
function dropWeapon(e){
  if(e.weapon&&e.weapon!=='star'&&rnd()<.55)weaponPickup(e.x,e.y-8,e.weapon);
  else if(e.weapon==='star'&&rnd()<.35)weaponPickup(e.x,e.y-8,'star');
}
function killEnemyFromChain(e){
  e.dead=true;e.deadAt=G.time;
  const dir=sign(e.vx)||1;
  limbGib('arm',e.x,e.y-8,dir*150,-200,10);
  limbGib('arm',e.x,e.y-14,-dir*120,-180,-8);
  blood(e.x,e.y-10,14,1);
  G.corpses.push(newRagdoll({x:e.x,y:e.y,face:dir,lean:0,ragColor:e.color},e.vx*.7,-100));
  registerKill();pop(e.x,e.y-30,'BOWLED!',C.ink);sfx.kick();shake(2);
}
let lastKillLogT=-99;
const KILL_MSGS=['YOU TRIED','BONUS ROUND','STAY WITH US','THAT WAS FREE','DO YOU EVEN FIGHT','L + KUNGFU'];
function registerKill(){
  G.stats.kills++;
  const t=G.time;
  if(t-lastKillLogT>1.2){lastKillLogT=t;G.killLog.push(KILL_MSGS[Math.floor(rnd()*KILL_MSGS.length)])}
  else G.killLog.push(pick(['COMBO!','ANOTHER!','STACK THEM','FLOW STATE','ONE IN A ROW']));
  if(G.killLog.length>99)G.killLog.shift();
}
function enemyDraw(e){
  if(e.dead)return;
  const p=g;
  const a=(e.falling||e.state==='falling')?clamp(e.lean,-1.7,1.7):(Math.abs(e.lean)>.15?clamp(e.lean,-.9,.9):0);
  if(a){
    const tx=e.x+Math.sin(a)*14,ty=e.y-11-Math.cos(a)*14;
    p.strokeStyle=e.color;p.lineWidth=1;
    p.beginPath();p.moveTo(e.x|0,e.y|0);p.lineTo(tx|0,ty|0);p.stroke();
    drawSkull(p,tx,ty,3.5,false);
    if(e.eyeFlick){p.fillStyle=C.ink;p.fillRect((tx-1)|0,ty|0,1,1)}
    else{p.fillStyle=e.kind==='white'?C.ink:C.white;p.fillRect((tx+e.face)|0,(ty-1)|0,1,1)}
  }else{
    drawStick(p,{x:e.x,y:e.y,face:e.face,lean:e.lean,arm:e.armP,leg:e.legP,color:e.color,eye:e.eye,
      eyeDot:e.kind==='white'?C.ink:C.white,weapon:e.weapon,wArm:e.wArm,
      spinA:null,band:e.kind==='red'?C.red:null});
  }
  if(e.hitFlash>0){p.fillStyle=C.white;for(let i=0;i<7;i++)p.fillRect((e.x+rr(-9,9))|0,(e.y-rr(0,22))|0,1,1)}
  if(e.state==='tele'){
    p.fillStyle=e.color;p.font=FONT;p.textAlign='center';
    p.fillText('!',(e.x)|0,(e.y-26+Math.sin(G.time*30)*2)|0);
    p.textAlign='left';
  }
}

