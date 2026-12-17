'use strict';
/* STICKAGEDDON — stickman kung fu x pixel brutality.
   All rendering is 1px on a 480x270 backbuffer, blitted 2x for the chunky look. */
(() => {

// ---------------------------------------------------------------- constants
const W=480,H=270,GROUND=222;
// one-way platforms, staggered so they chain ground -> mid -> high (double-jump reachable)
const PLAT=[
  {x:46,y:182,w:66},
  {x:150,y:150,w:64},
  {x:256,y:150,w:70},
  {x:368,y:182,w:66},
  {x:214,y:112,w:52},
];
const GRAV=1050,TAU=Math.PI*2;
const C={
  ink:'#161616',paper:'#efece0',paperDim:'#d9d4c6',
  red:'#b22215',red2:'#d8432b',
  white:'#ffffff',gray:'#9a958a',
  bone:'#f2ecdd',
  wall1:'#d3cebf',wall2:'#c2bcab',wall3:'#ded9ca',
};
const FONT="bold 10px 'Courier New',monospace";
const FONT_S="bold 8px 'Courier New',monospace";

// ---------------------------------------------------------------- canvas
const cvs=document.getElementById('c'),ctx=cvs.getContext('2d',{alpha:false});
ctx.imageSmoothingEnabled=false;
const buf=document.createElement('canvas');buf.width=W;buf.height=H;
const g=buf.getContext('2d');g.imageSmoothingEnabled=false;
function flush(){ctx.imageSmoothingEnabled=false;ctx.drawImage(buf,0,0)}

// ---------------------------------------------------------------- rng/util
let seed=0x9e3779b9;
function rnd(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
const rr=(a,b)=>a+rnd()*(b-a),ri=(a,b)=>Math.floor(rr(a,b+1));
const clamp=(v,a,b)=>v<a?a:v>b?b:v,sign=x=>x<0?-1:1;
const alerp=(a,b,k)=>a+(b-a)*k,lerp=alerp;
function pick(a){return a[Math.floor(rnd()*a.length)]}

// static scene grime (precomputed so it doesn't flicker)
const GRIME=[];
for(let i=0;i<260;i++)GRIME.push({x:Math.floor(Math.random()*W),y:GROUND+2+Math.floor(Math.random()*(H-GROUND-4))});
const PGRIME=PLAT.flatMap(pl=>{const a=[];for(let x=pl.x+3;x<pl.x+pl.w-2;x+=6)if(Math.random()<.5)a.push({x,y:pl.y+2});return a});

