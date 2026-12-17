// 2D: fixed-step simulation accumulator. The simulation only ever advances
// in FIXED_STEP ticks (matching the ragdoll Verlet solver's RAG_DT); rendering
// happens exactly once per RAF with the clamped real frame dt.
const FIXED_STEP=1/60;        // simulation tick
const MAX_STEPS=4;            // hard cap on catch-up ticks per frame
const MAX_FRAME_DT=FIXED_STEP*MAX_STEPS; // bounded frame delta (hidden-tab resume, long GC)
let last=0,acc=0;
function loop(ms){
  requestAnimationFrame(loop);
  if(!last)last=ms;
  let dt=(ms-last)/1000;last=ms;
  if(dt<0)dt=0;
  // Bound the frame delta so a hidden-tab resume / stall cannot burst the
  // simulation; leftover time beyond the step cap is discarded below.
  if(dt>MAX_FRAME_DT)dt=MAX_FRAME_DT;   // clamp render dt for pause/flash timers too
  if(G.paused){
    // True pause: discard accumulated time and consume queued input edges
    // without advancing the frozen world (simulateFrame(0) clears `pressed`).
    acc=0;
    simulateFrame(0);
  }else{
    acc+=dt;
    let steps=0;
    while(acc>=FIXED_STEP-1e-9&&steps<MAX_STEPS){
      // simulateFrame consumes the queued pressed edges exactly once per tick;
      // a frame with zero steps below never calls it, so edges are retained.
      simulateFrame(FIXED_STEP);
      acc-=FIXED_STEP;
      if(acc<0)acc=0;
      steps++;
    }
    // Spiral-of-death guard: if we hit the step cap with time still owed,
    // drop the excess instead of carrying it into the next frames.
    if(acc>FIXED_STEP)acc=FIXED_STEP;
  }
  renderFrame(dt);
}
resetWorld();
requestAnimationFrame(loop);

})();
