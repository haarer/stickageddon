function renderFrame(dt){
  // render
  g.save();
  // Shake timer is a pause-gated visual timer: frozen (and no random jitter)
  // while paused; otherwise it decays and applies screen shake as before.
  if(G.shakeT>0&&!G.paused){
    G.shakeT-=dt;
    const m=G.shakeMax*.7;
    g.translate(Math.round(rr(-1,1)*m),Math.round(rr(-1,1)*m));
    G.shakeMax*=.85;
  }
  drawScene();
  for(const rd of G.corpses)ragDraw(rd);
  propsDraw();
  for(const e of G.enemies)enemyDraw(e);
  const P=G.player;
  if(P&&!P.dead){
    const a=P.stagger>0?-.4*P.face:0;
    if(a){
      const tx=P.x+Math.sin(a)*11,ty=P.y-11-Math.cos(a)*11;
      g.strokeStyle=C.ink;g.lineWidth=1;
      g.beginPath();g.moveTo(P.x|0,P.y|0);g.lineTo(tx|0,ty|0);g.stroke();
      drawSkull(g,tx,ty,3.5,false);
      g.fillStyle=C.ink;
      g.fillRect((tx-2)|0,ty|0,1,1);g.fillRect((tx+1)|0,ty|0,1,1);   // X X eyes (dizzy)
    }else{
      drawStick(g,{x:P.x,y:P.y,face:P.face,lean:P.lean,arm:P.armP,leg:P.legP,color:C.ink,eye:P.eye,
        eyeDot:C.white,weapon:P.weapon,wArm:P.wArm,spinA:P.spinA,band:P.band});
    }
    drawPlayerAttack(g,P);
  }
  particlesDraw();
  popsDraw();
  g.restore();
  if(G.flashT>0){
    if(!G.paused)G.flashT-=dt;   // pause-gated: freeze the flash timer while paused
    g.fillStyle=G.flashC;g.globalAlpha=.35;g.fillRect(0,0,W,H);g.globalAlpha=1
  }
  hud();
  flush();
}
