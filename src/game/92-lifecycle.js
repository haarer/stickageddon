// ---------------------------------------------------------------- flow
const titleEl=document.getElementById('title'),overEl=document.getElementById('over'),statsEl=document.getElementById('stats');
function onSpace(){
  audioInit();
  if(G.mode==='title'){titleEl.classList.add('hidden');startGame();sfx.ui();delete pressed.Space}  // consume the start-press
  else if(G.mode==='over'){overEl.classList.add('hidden');startGame();sfx.ui();delete pressed.Space}
}
function resetWorld(){
  seed=(Date.now()^0x51ab)|0;
  G.enemies=[];G.props=[];G.particles=[];G.corpses=[];G.decals=[];
  POP=[];G.killLog=[];
  G.combo=0;G.comboT=0;G.maxCombo=0;G.time=0;
  spawnQueue=[];waveBanner=0;between=0;
  G.stats={kills:0,wave:0};
  G.player=newPlayer();
  G.timeScale=1;G.slowAccum=0;G.hitStop=0;G.shakeT=0;G.shakeMax=0;
  G.goAt=0;   // cancel any pending delayed game-over from the previous run
  SAY={t:0,txt:''};
}
function startGame(){resetWorld();G.mode='play';G.paused=false;nextWave()}
// Simulation-time deadline instead of a wall-clock setTimeout, so pause
// freezes the pending game-over. Checked in simulateFrame; cleared here on
// world restart. playerDie() in 60-player.js still calls this site unchanged.
function scheduleGameOver(){G.goAt=G.time+.8}
function gameOver(){
  G.mode='over';
  const S=G.stats;
  if(S.kills>G.best)G.best=S.kills;
  statsEl.innerHTML='kills '+S.kills+' &middot; max combo '+G.maxCombo+'x &middot; reached wave '+S.wave+
    (G.best?'<br>best kills '+G.best:'');
  overEl.classList.remove('hidden');
}
