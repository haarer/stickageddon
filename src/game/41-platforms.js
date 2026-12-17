// ---------------------------------------------------------------- platforms
// Shared one-way, swept platform landing for ACTOR bodies (player + enemies).
// Rules, identical for every actor:
//  - Upward motion is rejected (vy < 0): rising actors pass through platforms.
//  - The platform plane must be crossed between prevY (before the move) and
//    y (after the move) — a swept segment test, so even high-velocity falls
//    cannot tunnel through a platform (no per-frame position sampling).
//  - Horizontal overlap is required: the actor's x must lie strictly inside
//    the platform's x extent.
// Returns the highest (smallest y) crossed platform surface, or null.
//
// Scope note (Phase 2C): corpses/ragdolls do NOT use this helper. Ragdoll
// vertices keep their existing per-vertex platform response in 40-ragdoll.js
// (owned by Phase 2D); this helper applies to actor bodies only.
function platSurfaceY(prevY,y,x,vy){
  if(vy<0)return null;                       // reject upward motion
  let hit=null;
  for(const pl of PLAT)
    if(x>pl.x&&x<pl.x+pl.w&&prevY<=pl.y+1&&y>=pl.y)
      if(hit===null||pl.y<hit)hit=pl.y;
  return hit;
}
// Surface to resolve against: ground unless a platform was crossed above it.
function actorGroundY(prevY,y,x,vy){
  const hit=platSurfaceY(prevY,y,x,vy);
  return hit===null?GROUND:Math.min(GROUND,hit);
}