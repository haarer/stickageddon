// ---------------------------------------------------------------- props
function propsTick(dt){
  for(const pr of G.props){
    pr.t+=dt;pr.life-=dt;
    if(pr.kind==='limb'||pr.kind==='skull'){
      pr.vy+=GRAV*dt;pr.x+=pr.vx*dt;pr.y+=pr.vy*dt;pr.rot+=pr.vr*dt;
      if(pr.y>GROUND-pr.r){
        pr.y=GROUND-pr.r;pr.vy*=-.5;pr.vx*=.7;pr.vr*=.7;
        if(Math.abs(pr.vy)<30)pr.vy=0;
        if(pr.kind==='limb'&&rnd()<.5)stampBlood(pr.x,GROUND,1,3);
      }
    }else if(pr.kind==='star'){
      pr.x+=pr.vx*dt;pr.rot+=pr.vr*dt;
      const P=G.player;
      if(P&&!P.dead&&Math.abs(pr.x-P.x)<7&&Math.abs(pr.y-(P.y-10))<14){
        if(P.at&&P.at.name==='spin'){pr.life=0;pop(pr.x,pr.y-6,'CUT!',C.ink);sfx.spin();continue}
        if(P.inv<=0&&P.stagger<=0){
          pr.life=0;blood(P.x,P.y-10,8,1);
          damagePlayer(sign(pr.vx),160,140,'SHURIKEN!');
        }
      }
    }else if(pr.kind==='pickup'){
      pr.vy+=GRAV*dt;pr.x+=pr.vx*dt;pr.y+=pr.vy*dt;pr.rot+=pr.vr*dt;
      if(pr.y>GROUND-pr.r){pr.y=GROUND-pr.r;pr.vy*=-.4;pr.vx*=.6;pr.vr*=.6;if(Math.abs(pr.vy)<25)pr.vy=0}
      pr.x=clamp(pr.x,8,W-8);
      const P=G.player;
      if(P&&!P.dead&&Math.abs(pr.x-P.x)<12&&Math.abs(pr.y-(P.y-6))<24){
        P.weapon=pr.weapon;pr.life=0;
        pop(P.x,P.y-40,'+'+(pr.weapon==='staff'?'STAFF':pr.weapon==='axe'?'AXE':'STARS').toUpperCase(),C.ink);
        sfx.ui();
      }
    }
  }
  G.props=G.props.filter(pr=>pr.life>0&&pr.x>-30&&pr.x<W+30);
}
function propsDraw(){
  const p=g;
  for(const pr of G.props){
    if(pr.kind==='limb'){
      const bx=Math.round(Math.cos(pr.rot)*5),by=Math.round(Math.sin(pr.rot)*5);
      p.fillStyle=C.red;p.fillRect((pr.x+bx)|0,(pr.y+by)|0,2,1);
      p.fillStyle=C.bone;
      p.fillRect((pr.x-bx)|0,(pr.y-by)|0,1,1);p.fillRect((pr.x-bx)|0,(pr.y-by+1)|0,1,1);
    }else if(pr.kind==='skull'){
      drawSkull(p,pr.x,pr.y,4,true);
    }else if(pr.kind==='star'){
      p.save();p.translate(pr.x|0,pr.y|0);p.rotate(pr.rot);
      p.fillStyle=C.ink;p.strokeStyle=C.ink;p.lineWidth=1;
      for(let k=0;k<4;k++){const a=k*Math.PI/2;
        p.beginPath();p.moveTo(0,0);p.lineTo(Math.round(Math.cos(a+.5)*2),Math.round(Math.sin(a+.5)*2));
        p.lineTo(Math.round(Math.cos(a)*5),Math.round(Math.sin(a)*5));
        p.lineTo(Math.round(Math.cos(a-.5)*2),Math.round(Math.sin(a-.5)*2));p.closePath();p.fill();}
      p.fillStyle=C.paper;p.fillRect(-1,-1,2,2);
      p.restore();
    }else if(pr.kind==='pickup'){
      const bx=Math.round(pr.x),by=Math.round(pr.y);
      const bob=Math.sin(G.time*6+pr.x)*1;
      p.fillStyle=C.ink;p.fillRect(bx-5,Math.round(by+3),10,2);   // shadow
      p.strokeStyle=C.ink;p.lineWidth=1;
      if(pr.weapon==='staff'){p.strokeStyle='#6b4a26';p.beginPath();p.moveTo(bx-6,by-6+bob);p.lineTo(bx+6,by+2+bob);p.stroke();}
      else if(pr.weapon==='axe'){p.strokeStyle='#6b4a26';p.beginPath();p.moveTo(bx,by+4+bob);p.lineTo(bx,by-4+bob);p.stroke();p.fillStyle=C.gray;p.fillRect(bx,by-6+bob,4,3);}
      else{p.fillStyle=C.ink;for(let k=0;k<4;k++){const a=k*Math.PI/2+G.time*3;
        p.beginPath();p.moveTo(bx,by+bob);p.lineTo(Math.round(bx+Math.cos(a)*4),Math.round(by+bob+Math.sin(a)*4));p.lineTo(Math.round(bx+Math.cos(a+.7)*2),Math.round(by+bob+Math.sin(a+.7)*2));p.closePath();p.fill();}}
    }
  }
}

// ---------------------------------------------------------------- particles
function particlesTick(dt){
  for(const q of G.particles){
    q.t+=dt;
    if(q.t>q.life){q.t=99;continue}
    if(q.type==='shock'||q.type==='slash')continue;
    q.vy+=q.g*dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.vx*=1-1.2*dt;
    if(q.y>GROUND){
      q.y=GROUND;
      if(q.fill===C.red){q.vy*=-.3;if(Math.abs(q.vy)<20)q.t=99}
      else q.t=99;
    }
    if(q.t>q.life)q.t=99;
  }
  G.particles=G.particles.filter(q=>q.t<99);
}
function particlesDraw(){
  const p=g;
  for(const q of G.particles){
    if(q.type==='shock'){
      const k=q.t/q.life,r=(q.r0+(q.r-q.r0)*k)|0;
      if(r>0){p.strokeStyle=q.fill;p.lineWidth=1;p.beginPath();p.arc(q.x|0,q.y|0,r,0,TAU);p.stroke()}
      continue;
    }
    if(q.type==='gib'){p.fillStyle=q.fill;p.fillRect((q.x+ri(0,1))|0,(q.y+ri(0,1))|0,1,1);continue}
    if(q.type==='slash'){
      const k=q.t/q.life,R=16;
      p.strokeStyle=k<.6?C.ink:C.paper;p.globalAlpha=1-k*.7;p.lineWidth=1;
      const s=q.dir>0?1:-1,a0=q.dir>0?q.a0:Math.PI-q.a0;
      p.beginPath();
      p.arc((q.x)|0,(q.y)|0,R,a0-s*q.spread*(1-k*0.5),a0+s*q.spread*(1-k*0.5));
      p.stroke();p.globalAlpha=1;continue;
    }
    p.fillStyle=q.fill;
    if(q.r>=1)p.fillRect((q.x|0)-(q.r>>1),(q.y|0),q.r,q.r);
    else p.fillRect(q.x|0,q.y|0,1,1);
  }
}

