// ---------------------------------------------------------------- ragdoll
// Fixed simulation step the ragdoll Verlet solver assumes (99-main-loop.js
// runs the RAF accumulator; ragTick is only ever called with RAG_DT, or 0
// while paused/title so edges are consumed without advancing the frozen world).
const RAG_DT=1/60;
function ragVert(x,y,vx,vy,r,m){return{x,y,px:x-vx*RAG_DT,py:y-vy*RAG_DT,r,m}}
function newRagdoll(st,vx,vy){
  const s=st.face;
  return{
    t:0,deadT:0,grounded:false,splatTimer:rr(3.2,5),stuck:0,
    verts:[
      ragVert(st.x+st.lean*11,st.y-20,vx+s*rr(40,140),vy-rr(40,90),3.6,1.2),
      ragVert(st.x,st.y-11,vx,vy,1,.8),
      ragVert(st.x+s*4,st.y-2,vx+s*rr(20,90),vy+rr(-30,20),1,.8),
      ragVert(st.x-s*4,st.y-2,vx-s*rr(10,60),vy+rr(-30,30),1,.8),
      ragVert(st.x+s*8,st.y-16,vx+s*rr(60,160),vy-rr(10,60),1.6,.9),
      ragVert(st.x-s*6,st.y-14,vx-s*rr(30,110),vy+rr(-20,40),1.6,.9),
    ],
    links:[[0,1,17,1],[1,2,14,0],[1,3,14,0],[1,4,12,0],[1,5,12,0]],
    color:st.ragColor||C.ink,
  };
}
// 2D owns the RAF fixed-step accumulator (99-main-loop.js): during gameplay
// ragTick receives exactly the fixed step (RAG_DT) at timeScale=1, so the
// per-tick Verlet damping below is constant and the solver never depends on
// the display refresh rate. dt=0 calls (paused) advance nothing; hitStop/
// slow-mo briefly scale dt (2A's simulateFrame) as an intentional effect.
function ragTick(rd,dt){
  rd.t+=dt;rd.deadT+=dt;
  if(rd.stuck){rd.stuck-=dt;if(rd.stuck<=0){rd.verts[0].x=clamp(rd.verts[0].x,10,W-10);rd.splatTimer=1.2}return}
  for(const v of rd.verts){
    // constant per-tick damping (.99 @60Hz) + fixed gravity term (GRAV*dt*dt*.55)
    const nx=v.x+(v.x-v.px)*.99,ny=v.y+(v.y-v.py)*.99+GRAV*dt*dt*.55;
    v.px=v.x;v.py=v.y;v.x=nx;v.y=ny;
  }
  for(let it=0;it<7;it++){
    for(const[a,b,L,rigid]of rd.links){
      const A=rd.verts[a],B=rd.verts[b];
      let dx=B.x-A.x,dy=B.y-A.y,d=Math.hypot(dx,dy)||1e-6;
      const maxL=L*(rigid?1.02:1.4),k=rigid?.9:.45;
      if(d<maxL)continue;
      const f=(d-maxL)/d*k,wm=A.m+B.m;
      A.x+=dx*f*(B.m/wm);A.y+=dy*f*(B.m/wm);
      B.x-=dx*f*(A.m/wm);B.y-=dy*f*(A.m/wm);
    }
    for(let i=0;i<6;i++){const A=rd.verts[i];
      for(let j=i+1;j<6;j++){const B=rd.verts[j];
        let dx=B.x-A.x,dy=B.y-A.y,d=Math.hypot(dx,dy);
        const md=A.r+B.r+1.6;
        if(d>0&&d<md){const f=(md-d)/d*.35;A.x-=dx*f;A.y-=dy*f;B.x+=dx*f;B.y+=dy*f}
      }}
    rd.verts.forEach((v,i)=>{
      let gy=GROUND;
      if(i===2||i===3)for(const pl of PLAT)
        if(v.x>pl.x&&v.x<pl.x+pl.w&&v.py<=pl.y&&v.y>=pl.y-.5)gy=pl.y;
      if(v.y>gy-v.r){
        // velocities in px/s via the fixed step (RAG_DT == 1/60)
        const vx=(v.x-v.px)/RAG_DT,vy=(v.y-v.py)/RAG_DT;
        v.y=gy-v.r;
        v.py=v.y+(vy<200?vy*.25:vy*.55)*RAG_DT;
        v.px=v.x-(vx*.6)*RAG_DT;
        if(i===0&&vy>260){blood(v.x,gy,4,.5);dust(v.x,gy,3);shake(Math.min(vy/260,2))}
      }
      v.x=clamp(v.x,3,W-3);
    });
  }
}
// wall splat: skull hits wall fast -> stick there with a smear
function ragWalls(rd){
  if(rd.stuck)return;
  const sk=rd.verts[0];
  const vx=(sk.x-sk.px)/RAG_DT;   // px/s via the fixed step
  if(Math.abs(vx)>200){
    for(const norm of[1,-1]){
      const atWall=norm>0?sk.x-sk.r<3:sk.x+sk.r>W-3;
      if(atWall){
        rd.stuck=2.4;sk.px=sk.x;sk.py=sk.y;
        stampSpray(sk.x,sk.y,norm,26);
        for(let i=0;i<10;i++)part({type:'gib',x:sk.x+(norm>0?rr(0,3):rr(-3,0)),y:sk.y-rr(-2,8),vx:0,vy:rr(15,60),g:60,life:rr(1,2),r:1,fill:C.red});
        sfx.wall();shake(4);
        pop(sk.x,sk.y-16,pick(['SPLAT!','SPLAT','OOF.','THWACK']),C.ink);
        return;
      }
    }
  }
}
function ragDraw(rd){
  const p=g;
  for(const[a,b]of rd.links){
    const A=rd.verts[a],B=rd.verts[b];
    p.strokeStyle=rd.color;p.lineWidth=1;
    p.beginPath();p.moveTo(A.x|0,A.y|0);p.lineTo(B.x|0,B.y|0);p.stroke();
  }
  const sk=rd.verts[0];
  if(rd.stuck){
    const nx=sk.x<=W/2?1:-1,len=10;
    p.fillStyle=C.red;
    for(let i=0;i<len;i++)p.fillRect((sk.x+(nx>0?i:-i))|0,(sk.y+ri(2,10))|0,1,1);
    for(let i=0;i<8;i++)p.fillRect((sk.x+ri(-2,2))|0,(sk.y+ri(-8,2))|0,1,1);
    drawSkull(p,sk.x+nx*2,sk.y,3.5,true);
  }else drawSkull(p,sk.x|0,sk.y|0,3.5,true);
}

