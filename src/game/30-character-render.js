// ---------------------------------------------------------------- stickman drawing
function drawSkull(p,x,y,r,dead){
  x=Math.round(x);y=Math.round(y);
  p.fillStyle=dead?C.bone:C.ink;
  p.fillRect(x-r,y-r,r*2,r*2-1);
  p.fillRect(x-r+1,y-r-1,r*2-2,1);
  p.fillRect(x-r,y+r-1,r*2,1);
  p.fillStyle=dead?C.ink:C.white;
  p.fillRect(x-r+1,y-1,1,2);p.fillRect(x+r-2,y-1,1,2);
  if(dead){p.fillStyle=C.ink;p.fillRect(x,y+1,1,1)}
}
// pose arrays are [upperAngle, bend] authored facing right, mirrored at draw.
// limb: two segments (upper at a, lower at a+b) — elbows/knees give kung-fu shape.
function limb(p,x,y,a,b,L1,L2){
  const x1=Math.round(x+Math.cos(a)*L1),y1=Math.round(y+Math.sin(a)*L1);
  const x2=Math.round(x1+Math.cos(a+b)*L2),y2=Math.round(y1+Math.sin(a+b)*L2);
  p.beginPath();p.moveTo(Math.round(x),Math.round(y));p.lineTo(x1,y1);p.lineTo(x2,y2);p.stroke();
  return{x:x2,y:y2,ang:a+b};
}
function drawWeapon(p,h,st,len=12){
  const a=h.ang;
  if(st.weapon==='staff'){
    p.strokeStyle='#6b4a26';
    p.beginPath();p.moveTo(Math.round(h.x-Math.cos(a)*len),Math.round(h.y-Math.sin(a)*len));
    p.lineTo(Math.round(h.x+Math.cos(a)*len),Math.round(h.y+Math.sin(a)*len));p.stroke();
  }else if(st.weapon==='axe'){
    p.strokeStyle='#6b4a26';
    p.beginPath();p.moveTo(h.x|0,h.y|0);
    p.lineTo(Math.round(h.x+Math.cos(a)*8),Math.round(h.y+Math.sin(a)*8));p.stroke();
    const bx=h.x+Math.cos(a)*8,by=h.y+Math.sin(a)*8,na=a-Math.PI/2;
    p.fillStyle=C.gray;p.beginPath();
    p.moveTo(bx,by);
    p.lineTo(Math.round(bx+Math.cos(a)*4+Math.cos(na)*3),Math.round(by+Math.sin(a)*4+Math.sin(na)*3));
    p.lineTo(Math.round(bx+Math.cos(na)*3-Math.cos(a)),Math.round(by+Math.sin(na)*3-Math.sin(a)));
    p.closePath();p.fill();
  }else if(st.weapon==='star'){
    const cx=Math.round(h.x),cy=Math.round(h.y),sp=(G.time*8)%TAU;
    p.fillStyle=C.gray;
    for(let k=0;k<4;k++){const ang=k*Math.PI/2+sp;
      p.beginPath();p.moveTo(cx,cy);
      p.lineTo(Math.round(cx+Math.cos(ang+.6)*2),Math.round(cy+Math.sin(ang+.6)*2));
      p.lineTo(Math.round(cx+Math.cos(ang)*4),Math.round(cy+Math.sin(ang)*4));
      p.lineTo(Math.round(cx+Math.cos(ang-.6)*2),Math.round(cy+Math.sin(ang-.6)*2));p.closePath();p.fill();}
  }
}
function shPos(s){
  const leanA=-Math.PI/2+s.lean;
  return{x:s.x+Math.cos(leanA)*11,y:s.y-Math.sin(Math.PI/2-s.lean)*11};
}
function armEnd(s,ai){ // front-hand world pos (for trails); includes weapon reach
  const f=s.face,h=shPos(s);
  const A=f>0?s.armP[ai][0]:Math.PI-s.armP[ai][0],B=f>0?s.armP[ai][1]:-s.armP[ai][1];
  const x1=h.x+Math.cos(A)*5,y1=h.y+Math.sin(A)*5;
  return{x:x1+Math.cos(A+B)*(5+(s.weapon?9:2)),y:y1+Math.sin(A+B)*(5+(s.weapon?9:2))};
}
function drawStick(p,st){
  const f=st.face;
  const sx=Math.round(st.x),sy=Math.round(st.y);
  const h=shPos(st);
  const hx=Math.round(h.x),hy=Math.round(h.y);
  const M=a=>f>0?a:Math.PI-a,MB=b=>f>0?b:-b;
  p.strokeStyle=st.color;p.lineWidth=1;
  p.globalAlpha=.55;   // far side, faint for depth
  limb(p,sx,sy,M(st.leg[0][0]),MB(st.leg[0][1]),6,6);
  const armB=limb(p,hx,hy,M(st.arm[0][0]),MB(st.arm[0][1]),5,5);
  if(st.weapon&&st.wArm===0)drawWeapon(p,armB,st);
  p.globalAlpha=1;
  p.beginPath();p.moveTo(sx,sy);p.lineTo(hx,hy);p.stroke();
  const hd=hy-6;
  drawSkull(p,hx-Math.sin(st.lean)*-2,hd,3.5,false);
  if(st.band){p.fillStyle=st.band;p.fillRect(hx-3,hd-4,6,1);p.fillRect(hx+(f>0?3:-4),hd-4,1,1)}
  if(st.eye){p.fillStyle=st.eyeDot||C.white;p.fillRect((hx+f)|0,hd|0,1,1)}
  limb(p,sx,sy,M(st.leg[1][0]),MB(st.leg[1][1]),6,6);
  const armF=limb(p,hx,hy,M(st.arm[1][0]),MB(st.arm[1][1]),5,5);
  if(st.spinA!=null)drawWeapon(p,{x:hx,y:hy,ang:st.spinA},st,16);
  else if(st.weapon&&st.wArm===1)drawWeapon(p,armF,st);
  return{armF,armB};
}
function drawPlayerAttack(p,st){
  if(!st.at)return;
  const nm=st.at.name,c=st.at.cfg||ATK[nm],tt=st.st/c.dur;
  p.strokeStyle=C.ink;p.fillStyle=C.ink;p.lineWidth=1;
  if(c.vfx==='sweep'){ // staff: long broad sweep arc, radius from cfg reach
    const R=(c.range||24)+4,sp=tt*Math.PI*1.6-.8;
    p.beginPath();p.arc(st.x,st.y-11,R,sp,sp+1.6);p.stroke();
    p.beginPath();p.arc(st.x,st.y-11,R-4,sp+.3,sp+1.3);p.stroke();
  }else if(c.vfx==='cleave'){ // axe: heavy telegraphed chop, blade arc from overhead
    const sw=clamp((tt-c.a0)/(Math.max(c.a1,c.dur&&.9)-c.a0+.001),0,1),R=(c.range||22)+3;
    p.lineWidth=2;
    p.beginPath();p.arc(st.x,st.y-11,R,Math.PI*-.85+sw*1.1,Math.PI*-.2+sw*1.1);p.stroke();
    p.lineWidth=1;
  }else if(nm==='punch'){
    const ext=clamp(1-Math.abs(tt-.5)*2,0,1);
    p.fillRect((st.x+st.face*6)|0,(st.y-13)|0,st.face*(2+10*ext),1);
  }else if(nm==='kick'||nm==='fly'){
    p.beginPath();
    if(st.face>0)p.arc(st.x,st.y-10,14,-.6,.6);else p.arc(st.x,st.y-10,14,Math.PI-.6,Math.PI+.6);
    p.stroke();
  }else if(nm==='spin'){
    const R=st.weapon?20:16;
    p.beginPath();p.arc(st.x,st.y-11,R,tt*TAU*2,tt*TAU*2+2);p.stroke();
    p.beginPath();p.arc(st.x,st.y-11,R-5,tt*TAU*2+3,tt*TAU*2+5);p.stroke();
  }else if(nm==='stomp'){
    for(let i=0;i<3;i++)p.fillRect((st.x-4+i*4)|0,(st.y+2)|0,1,4);
  }
}

