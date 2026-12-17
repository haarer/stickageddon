// ---------------------------------------------------------------- simulation
function simulateFrame(dt){
  if(G.mode==='play'&&!G.paused){
    // True pause: when paused, NO simulation state advances at all —
    // hitStop/slow-mo recovery, particles, pops, ragdolls, decals, timers,
    // and the delayed game-over deadline (G.goAt, simulation-time based).
    if(G.hitStop>0){G.hitStop-=dt;dt*=.08}
    if(G.timeScale<1){G.slowAccum+=dt;G.timeScale=Math.min(1,.25+.75*(G.slowAccum/G.slowTotal))}
    const sdt=dt*G.timeScale;
    G.time+=sdt;
    playerTick(sdt);
    for(const e of G.enemies)enemyTick(e,sdt);
    propsTick(sdt);particlesTick(sdt);waveTick(sdt);
    for(const rd of G.corpses){ragTick(rd,sdt);ragWalls(rd)}
    if(G.corpses.length>36)G.corpses.splice(0,G.corpses.length-36);
    for(const d of G.decals)d.life-=sdt;
    G.decals=G.decals.filter(d=>d.life>0);
    if(G.comboT>0){G.comboT-=sdt;if(G.comboT<=0)G.combo=0}
    if(SAY.t>0)SAY.t-=sdt;
    popsTick(dt);
    G.enemies=G.enemies.filter(e=>!e.dead||G.time-e.deadAt<.2);
    // Delayed game-over (scheduleGameOver): simulation-time deadline, so it
    // freezes with pause and resets on world restart (resetWorld).
    if(G.goAt&&G.time>=G.goAt){G.goAt=0;gameOver()}
  }else if(G.mode!=='play'){
    // Title/over screens keep their ambient fx ticking (unchanged behavior).
    particlesTick(dt);popsTick(dt);for(const rd of G.corpses)ragTick(rd,dt)
  }
  // Consume queued input edges once per simulation tick. Runs even while
  // paused so a key pressed during pause cannot leak into gameplay after
  // unpausing. A render frame with zero simulation ticks (2D accumulator)
  // never calls simulateFrame, so its edges are retained for the next tick.
  for(const k in pressed)delete pressed[k];
  return dt;
}
