// ---------------------------------------------------------------- game state
const G={mode:'title',paused:false,time:0,wave:0,killLog:[],
  player:null,enemies:[],props:[],particles:[],corpses:[],decals:[],
  shakeT:0,shakeMax:0,flashT:0,flashC:'#b22215',timeScale:1,
  hitStop:0,slowAccum:0,slowTotal:1,
  combo:0,comboT:0,maxCombo:0,best:0,stats:{kills:0,wave:0}};
let SAY={t:0,txt:''},POP=[];
function say(t){SAY={txt:t,t:1.6}}
function pop(x,y,txt,color=C.ink,size=10){POP.push({x,y,txt,color,size,t:.85})}
function shake(m){G.shakeMax=Math.max(G.shakeMax,m);G.shakeT=Math.max(G.shakeT,.12)}
function hitStop(s){G.hitStop=Math.max(G.hitStop,s)}
function flash(c){G.flashC=c;G.flashT=.08}
function slow(scale,total){G.timeScale=scale;G.slowAccum=0;G.slowTotal=total}

// ---------------------------------------------------------------- fx
function part(o){G.particles.push(Object.assign({t:0,life:.8,vx:0,vy:0,g:0,r:1,fill:C.ink},o))}
function blood(x,y,n,pow=1){
  for(let i=0;i<n;i++){
    const a=rr(-Math.PI,Math.PI),sp=rr(40,260)*pow;
    part({x,y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-rr(30,120),g:900,life:rr(.5,1.1),r:rnd()<.3?1:2,fill:pick([C.red,C.red,C.red2])});
  }
}
function dust(x,y,n=6){for(let i=0;i<n;i++)part({x:x+rr(-6,6),y,vx:rr(-40,40),vy:rr(-70,-10),g:400,life:rr(.25,.5),r:1,fill:C.paperDim})}
function shock(x,y,r,fill){part({type:'shock',x,y,r0:2,r,life:.15,fill})}

// blood decal stamped into the decal buffer
function stampBlood(x,y,n=12,rMax=8){
  const blob=[];
  for(let i=0;i<n;i++){
    const a=rnd()*TAU,d=rnd()*rMax;
    blob.push({x:x+Math.cos(a)*d,y:y+Math.sin(a)*d*.6,r:rr(.8,2.4)});
    if(rnd()<.4)blob.push({x:x+Math.cos(a)*d,y:y+Math.sin(a)*d*.6+rr(1,4),r:rr(.4,1)});
  }
  G.decals.push({blob,life:rr(6,11)});
}
function stampSpray(x,y,dir,n=20){
  const blob=[];
  for(let i=0;i<n;i++){
    const a=(dir>0?rr(-.7,.7):Math.PI+rr(-.7,.7))+rr(-.3,.3),d=rr(2,rr(18,34));
    blob.push({x:x+Math.cos(a)*d,y:y+Math.sin(a)*d*.55-rr(0,6),r:rr(.6,2.2)});
  }
  G.decals.push({blob,life:rr(5,9)});
}

// ---------------------------------------------------------------- gib props
function limbGib(type,x,y,vx,vy,spin){
  G.props.push({kind:type==='head'?'skull':'limb',x,y,vx,vy,rot:rnd()*TAU,vr:spin,bounce:1,r:3,life:4,t:0});
}

