#!/usr/bin/env node
/**
 * STICKAGEDDON phase-0 smoke harness.
 *
 *   node tests/smoke.mjs [--keep-temp] [--browser=/usr/sbin/chromium]
 *
 * Dependency-free: Node built-ins only (http, net, crypto, fs, vm, child_process).
 * Drives the game in headless Chromium via the Chrome DevTools Protocol using a
 * minimal built-in WebSocket client — no npm packages.
 *
 * Design
 *  - The shipped index.html is NEVER modified. The harness copies it to a temp
 *    directory and injects a small test hook there (deterministic RNG seed,
 *    state read access, scenario helpers, fixed simulation timestep).
 *  - Production index.html hygiene is checked separately (no test globals,
 *    no external script/link tags, no network-request APIs).
 *  - Syntax validation compiles the extracted inline script with vm.Script
 *    (the in-process equivalent of `node --check`: parse, do not execute).
 *  - Each scenario runs in a fresh page load. Console errors, page errors and
 *    failed sub-requests are captured and fail the scenario.
 *  - Exits nonzero if any check fails. Baseline failures (known defects from
 *    IMPROVEMENT_PLAN.md findings #1, #3, #5) are reported as failures with a
 *    cause; they are never masked.
 */

import { createServer } from 'node:http';
import { readFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { Script as VmScript } from 'node:vm';

// ---------------------------------------------------------------- cli args
const argv = process.argv.slice(2);
const keepTemp = argv.includes('--keep-temp');
const argOf = (name) => {
  const a = argv.find((s) => s.startsWith(name));
  return a ? a.slice(name.length + 1) : null;
};
const REPO = dirname(dirname(fileURLToPath(import.meta.url)));
const PROD_HTML = join(REPO, 'index.html');
const BROWSER_CANDIDATES = [
  argOf('--browser'),
  process.env.STICKAGEDDON_CHROME,
  '/usr/sbin/chromium',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
].filter(Boolean);

// ---------------------------------------------------------------- tiny helpers
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function fail(name, cause) {
  failures++;
  console.error(`FAIL  ${name}: ${cause}`);
}
function pass(name, detail = '') {
  console.log(`PASS  ${name}${detail ? ' — ' + detail : ''}`);
}

// ---------------------------------------------------------------- CDP transport
// Node's built-in WebSocket is sufficient for the local DevTools endpoint.
class CDP {
  static async connect(wsUrl) {
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error('devtools socket connect timeout'));
      }, 5000);
      ws.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
      ws.addEventListener('error', () => {
        clearTimeout(timer);
        reject(new Error('devtools socket failed to open'));
      }, { once: true });
    });
    const cdp = new CDP(ws);
    ws.addEventListener('message', (event) => cdp._onMessage(String(event.data)));
    ws.addEventListener('close', () => {
      for (const { reject, timer } of cdp.pending.values()) {
        clearTimeout(timer);
        reject(new Error('devtools socket closed'));
      }
      cdp.pending.clear();
    });
    return cdp;
  }
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.sessionHandlers = new Map();
  }
  _onMessage(data) {
    const msg = JSON.parse(data);
    if (msg.id !== undefined && this.pending.has(msg.id)) {
      const pending = this.pending.get(msg.id);
      clearTimeout(pending.timer);
      this.pending.delete(msg.id);
      msg.error ? pending.reject(new Error(JSON.stringify(msg.error))) : pending.resolve(msg.result);
    } else if (msg.method) {
      const sid = msg.sessionId || null;
      const handlers = this.sessionHandlers.get(sid) || [];
      for (const handler of handlers) handler(msg);
    }
  }
  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.delete(id)) reject(new Error(`CDP timeout: ${method}`));
      }, 20000);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.ws.send(JSON.stringify({ id, method, params, sessionId }));
      } catch (error) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(error);
      }
    });
  }
  onEvent(sessionId, handler) {
    const sid = sessionId || null;
    if (!this.sessionHandlers.has(sid)) this.sessionHandlers.set(sid, []);
    this.sessionHandlers.get(sid).push(handler);
  }
  close() {
    try { this.ws.close(); } catch { /* ignore */ }
  }
}

// ---------------------------------------------------------------- browser wrapper
class Browser {
  static async launch(execPath, port, profileDir) {
    const proc = spawn(execPath, [
      '--headless',
      `--user-data-dir=${profileDir}`,
      `--remote-debugging-port=${port}`,
      '--remote-debugging-address=127.0.0.1',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--no-first-run',
      '--no-default-browser-check',
      '--window-size=800,600',
      '--mute-audio',
      '--autoplay-policy=no-user-gesture-required',
      'about:blank',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    const stderr = [];
    proc.stderr.on('data', (d) => stderr.push(d.toString()));
    let version = null;
    for (let i = 0; i < 100; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/json/version`);
        version = await r.json();
        break;
      } catch { await sleep(100); }
    }
    if (!version) {
      try { proc.kill('SIGKILL'); } catch { /* ignore */ }
      throw new Error(`chromium did not expose DevTools on :${port}\n${stderr.join('').slice(0, 2000)}`);
    }
    const cdp = await CDP.connect(version.webSocketDebuggerUrl);
    const b = new Browser(cdp);
    b.proc = proc;
    return b;
  }
  constructor(cdp) { this.cdp = cdp; }
  async newPageTarget(url) {
    const { targetId } = await this.cdp.send('Target.createTarget', { url });
    return targetId;
  }
  async attach(targetId) {
    const { sessionId } = await this.cdp.send('Target.attachToTarget', { targetId, flatten: true });
    await this.cdp.send('Runtime.enable', {}, sessionId);
    await this.cdp.send('Log.enable', {}, sessionId);
    await this.cdp.send('Network.enable', {}, sessionId);
    return { sessionId };
  }
  async closePageTarget(targetId) {
    try { await this.cdp.send('Target.closeTarget', { targetId }); } catch { /* ignore */ }
  }
  async kill() {
    try { await this.cdp.close(); } catch { /* ignore */ }
    try { this.proc.kill('SIGTERM'); } catch { /* ignore */ }
    await sleep(200);
    try { this.proc.kill('SIGKILL'); } catch { /* ignore */ }
  }
}

// ---------------------------------------------------------------- static server
async function serveDir(dir) {
  const server = createServer(async (req, res) => {
    const path = (req.url || '/').split('?')[0];
    try {
      if (path === '/favicon.ico') { res.writeHead(200, { 'Content-Type': 'image/x-icon' }); return res.end(Buffer.alloc(0)); }
      const data = await readFile(join(dir, path === '/' ? 'index.html' : path));
      res.writeHead(200, { 'Content-Type': path.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise((res) => server.listen(0, '127.0.0.1', res));
  return { server, port: server.address().port };
}

// ---------------------------------------------------------------- test build
// The hook is injected ONLY into the temp copy, never into the shipped file.
function buildTestBuild(html) {
  const hook = `
// ---- smoke-test hook (temp build only; never present in shipped index.html) ----
const __T = {
  FROZEN_DT: true, now: 0, frameMs: 1000/60, // synthetic rAF clock for deterministic frame-rate tests
  G, PLAT, GROUND, newRagdoll,
  setSeed(v) { seed = v|0; },
  get muted() { return muted; },
  get popY() { return POP.length ? POP[0].y : null; },
  pop,                              // spawn a popup (pause-freeze probe)
  setPaused(v) { G.paused = !!v; },
  setWeapon(w) { G.player.weapon = w; },
  // deterministic wave control: clear the spawn queue, then spawn exactly one
  clearWaves() { spawnQueue = []; spawnT = 0; waveBanner = 0; between = 0; },
  startClean(kind, x) {
    this.clearWaves();
    G.enemies.length = 0;
    return spawnEnemy(kind, x);
  },
  // deterministic weapon drop: zeroed physics, parked at ground level
  dropPickup(x, kind) {
    G.props = G.props.filter((pr) => pr.kind !== 'pickup');
    weaponPickup(x, GROUND - 8, kind);
    const pr = G.props[G.props.length - 1];
    pr.vx = 0; pr.vy = 0; pr.y = GROUND - 3; pr.life = 60;
    return pr;
  },
};
window.__T = __T;
`;

  // anchor 1: end of the game IIFE (unique). The hook goes INSIDE the closure
  // so it can reach the module-scoped game state.
  const iifeEnd = '\n})();\n';
  const at1 = html.lastIndexOf(iifeEnd);
  if (at1 < 0) throw new Error('injection anchor not found: IIFE end');
  let out = html.slice(0, at1 + 1) + hook + html.slice(at1 + 1);

  // anchor 2: resetWorld seeds the RNG from Date.now — pin it for determinism
  const seedLine = 'seed=(Date.now()^0x51ab)|0;';
  if (!out.includes(seedLine)) throw new Error('injection anchor not found: resetWorld seed');
  out = out.replace(seedLine, 'seed=12345; /* smoke: deterministic */');

  // anchor 3: freeze the rAF timestamp so dt is a fixed 1/60 per frame.
  // (The game clamps dt to 0.033 anyway; this removes real-time jitter.)
  const loopStart = 'function loop(ms){\n  requestAnimationFrame(loop);';
  if (!out.includes(loopStart)) throw new Error('injection anchor not found: loop start');
  out = out.replace(loopStart, loopStart + '\n  if(window.__T&&window.__T.FROZEN_DT)ms=window.__T.now+=window.__T.frameMs;');

  return out;
}

// ---------------------------------------------------------------- page context
function makePageContext(cdp, sessionId) {
  const evalIn = async (expression) => {
    // retry through navigation races ("Execution context was destroyed")
    let lastErr;
    for (let attempt = 0; attempt < 30; attempt++) {
      try {
        const r = await cdp.send(
          'Runtime.evaluate',
          { expression, returnByValue: true, awaitPromise: true },
          sessionId
        );
        if (r.exceptionDetails) {
          throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        }
        return r.result.value;
      } catch (e) {
        lastErr = e;
        if (!/context was destroyed|Execution context/i.test(e.message)) throw e;
        await sleep(100);
      }
    }
    throw lastErr;
  };
  const KEYMAP = {
    Space: [' ', 32], KeyP: ['p', 80], KeyT: ['t', 84], KeyB: ['b', 66],
    KeyN: ['n', 78], KeyM: ['m', 77], KeyA: ['a', 65], KeyD: ['d', 68],
  };
  const key = async (code, type, autoRepeat = false) => {
    const [keyChar, vk] = KEYMAP[code] || [code.toLowerCase(), code.toUpperCase().charCodeAt(0)];
    await cdp.send(
      'Input.dispatchKeyEvent',
      { type, code, key: keyChar, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, autoRepeat },
      sessionId
    );
  };
  return {
    eval: evalIn,
    key,
    async tap(code) { await key(code, 'keyDown'); await key(code, 'keyUp'); },
    async hold(code) { await key(code, 'keyDown'); },
    async repeat(code, count) {
      await key(code, 'keyDown');
      for (let i = 0; i < count; i++) await key(code, 'keyDown', true);
      await key(code, 'keyUp');
    },
    async release(code) { await key(code, 'keyUp'); },
    async setPaused(v) { await evalIn(`__T.setPaused(${v})`); },
    // wait for N animation frames (each rAF tick = one game loop pass).
    // Resolves early after 5s so a stalled page fails loudly instead of hanging.
    async settle(frames = 1) {
      await evalIn(
        `Promise.race([new Promise(res=>{let n=${frames};` +
        `const f=()=>{if(--n<=0)res('ok');else requestAnimationFrame(f)};requestAnimationFrame(f)}),` +
        `new Promise(res=>setTimeout(()=>res('timeout'),5000))])`
      );
    },
  };
}

// ---------------------------------------------------------------- scenarios
// Each scenario gets a fresh page already loaded at the title screen.
// Assertions encode the CORRECT behavior from IMPROVEMENT_PLAN.md, so known
// baseline defects (findings #1, #3, #5) surface as failures with a cause.

const RATE_STATES = {};
async function runFrameRateScenario(page,fps){
  let stage='set rate';
  try{
  await page.eval(`window.__T.frameMs=1000/${fps}`);
  stage='start';
  await page.tap('Space');
  await page.settle(2);
  stage='reset scenario state';
  await page.eval(`(()=>{
    const G=window.__T.G,P=G.player;
    G.mode='play';G.paused=false;G.time=0;G.hitStop=0;G.timeScale=1;G.slowAccum=0;
    G.enemies.length=0;G.corpses.length=0;
    P.x=100;P.y=window.__T.GROUND;P.vx=0;P.vy=0;P.face=1;P.onGround=true;
    P.jumps=0;P.coyote=0;P.dead=false;P.inv=0;P.stagger=0;P.at=null;P.st=0;P.cdT=0;
    window.__T.setSeed(12345);
    const e=window.__T.startClean('white',330);
    e.state='idle';e.x=330;e.y=window.__T.GROUND;e.vx=0;e.vy=0;e.speed=0;e.aggro=0;
    e.attackCd=100;e.onGround=true;e.falling=false;
    G.corpses.push(window.__T.newRagdoll({x:200,y:window.__T.GROUND,face:1,lean:0,ragColor:'#161616'},80,-120));
  })()`);
  await page.hold('KeyD');
  await page.settle(fps);
  await page.release('KeyD');
  const state=await page.eval(`(()=>{
    const G=window.__T.G,e=G.enemies[0],v=G.corpses[0].verts;
    return {
      time:G.time,playerX:G.player.x,playerY:G.player.y,
      enemyX:e.x,enemyY:e.y,enemyState:e.state,
      rag:[Math.min(...v.map(q=>q.x)),Math.max(...v.map(q=>q.x)),
           Math.min(...v.map(q=>q.y)),Math.max(...v.map(q=>q.y))]
    };
  })()`);
  RATE_STATES[fps]=state;
  stage='compare frame rates';
  if(fps===120){
    for(const refRate of [30,60]){
      const ref=RATE_STATES[refRate];
      if(!ref)throw new Error(`missing ${refRate}Hz reference run`);
      if(state.enemyState!==ref.enemyState)throw new Error(`enemy state differs at ${refRate}/120Hz: ${ref.enemyState}/${state.enemyState}`);
      if(Math.abs(state.time-ref.time)>.03)throw new Error(`sim time differs at ${refRate}/120Hz by more than 30ms`);
      for(const field of ['playerX','playerY','enemyX','enemyY'])
        if(Math.abs(state[field]-ref[field])>2)throw new Error(`${field} differs by >2px at ${refRate}/120Hz (${ref[field]} vs ${state[field]})`);
      for(let i=0;i<4;i++)if(Math.abs(state.rag[i]-ref.rag[i])>2)
        throw new Error(`ragdoll bound ${i} differs by >2px at ${refRate}/120Hz (${ref.rag[i]} vs ${state.rag[i]})`);
    }
    // A one-frame Space edge pressed immediately after a tick must survive the
    // following zero-step 120Hz render frame and fire on the next sim tick.
    stage='aligning input edge';
    let tickSeen=false;
    for(let i=0;i<4&&!tickSeen;i++){
      const t0=await page.eval('window.__T.G.time');
      await page.settle(1);
      tickSeen=(await page.eval('window.__T.G.time'))>t0+1e-8;
    }
    if(!tickSeen)throw new Error('could not align to a fixed-step tick at 120Hz');
    await page.eval(`(()=>{const P=window.__T.G.player;P.x=200;P.y=window.__T.GROUND;P.vx=0;P.vy=0;P.onGround=true;P.jumps=0;P.coyote=0;P.at=null;P.stagger=0;})()`);
    stage='read before Space';
    const beforeEdge=await page.eval('window.__T.G.time');
    stage='dispatch Space down';
    await page.key('Space','keyDown');
    stage='zero-step render frame';
    await page.settle(1);
    stage='read after zero-step';
    const afterZeroStep=await page.eval('window.__T.G.time');
    if(Math.abs(afterZeroStep-beforeEdge)>1e-8)throw new Error('expected a zero-step 120Hz frame after the aligned tick');
    stage='dispatch Space up';
    await page.key('Space','keyUp');
    stage='sim step after Space';
    await page.settle(1);
    stage='verify Space jump';
    const jump=await page.eval(`({jumps:window.__T.G.player.jumps,vy:window.__T.G.player.vy,y:window.__T.G.player.y,ground:window.__T.GROUND})`);
    if(jump.jumps!==1||jump.vy>=0||jump.y>=jump.ground)throw new Error(`Space edge was lost across a zero-step frame: ${JSON.stringify(jump)}`);
    // A long hidden-tab gap is clamped to at most four 60Hz catch-up ticks.
    stage='testing tab resume';
    const beforeResume=await page.eval('window.__T.G.time');
    await page.eval('window.__T.frameMs=5000');
    await page.settle(1);
    const resumed=await page.eval('window.__T.G.time');
    if(resumed-beforeResume>0.08)throw new Error(`tab resume advanced simulation by ${(resumed-beforeResume).toFixed(3)}s (>80ms)`);
  }
  return `${fps}Hz: player ${state.playerX.toFixed(2)}, enemy ${state.enemyState}, ragdoll bounds [${state.rag.map(v=>v.toFixed(1)).join(', ')}]`;
  }catch(e){
    let diag='unavailable';
    try{diag=JSON.stringify(await page.eval(`({href:location.href,ready:document.readyState,hook:typeof window.__T})`));}
    catch(de){diag=`diagnostic failed: ${de.message}`;}
    throw new Error(`${fps}Hz ${stage}: ${e.message}; page ${diag}`);
  }
}

const SCENARIOS = [
  // 1 ---------------------------------------------------------------- start vs jump
  {
    name: 'start vs jump',
    async run(page) {
      const mode0 = await page.eval('__T.G.mode');
      if (mode0 !== 'title') throw new Error(`expected title mode, got ${mode0}`);
      // The start-press must be consumed: one Space on the title screen starts
      // the game WITHOUT also jumping (onSpace deletes pressed.Space).
      await page.tap('Space');
      await page.settle(2);
      const afterStart = await page.eval(`({
        mode: __T.G.mode,
        titleHidden: document.getElementById('title').classList.contains('hidden'),
        py: __T.G.player.y, vy: __T.G.player.vy,
        onGround: __T.G.player.onGround, jumps: __T.G.player.jumps,
      })`);
      if (afterStart.mode !== 'play') throw new Error(`Space did not start the game (mode=${afterStart.mode})`);
      if (!afterStart.titleHidden) throw new Error('title overlay not hidden after start');
      if (!afterStart.onGround || afterStart.jumps > 0 || afterStart.vy !== 0) {
        throw new Error(
          `start-press leaked into a jump: onGround=${afterStart.onGround} jumps=${afterStart.jumps} ` +
          `vy=${afterStart.vy} y=${afterStart.py}`
        );
      }
      // A later Space press must jump (poll: the jump-cut clamp can end the
      // rise quickly, so sample every frame instead of one fixed wait).
      await page.tap('Space');
      let jumped = false;
      for (let i = 0; i < 12 && !jumped; i++) {
        await page.settle(1);
        jumped = await page.eval('!__T.G.player.onGround || __T.G.player.vy < 0 || __T.G.player.y < 221.5');
      }
      if (!jumped) throw new Error('a later Space press did not make the player jump');
      return 'title Space starts without leaking a jump; later Space jumps';
    },
  },

  // 2 ---------------------------------------------------------------- P/T auto-repeat
  {
    name: 'P/T auto-repeat',
    async run(page) {
      await page.tap('Space'); // start
      await page.settle(2);
      const problems = [];

      // Holding a key produces repeated keydown events. Correct behavior
      // (plan 2A): exactly ONE toggle per hold. Baseline (finding #1): the
      // game toggles on EVERY keydown, so a hold flips an even number of
      // times and nets out to no change.
      const paused0 = await page.eval('__T.G.paused');
      await page.repeat('KeyP', 5); // five genuine auto-repeat keydowns after the initial press
      const paused1 = await page.eval('__T.G.paused');
      if (paused1 === paused0) {
        problems.push(`holding P with 6 keydowns netted no pause change (${paused0} -> ${paused1}); ` +
          `expected exactly one flip (auto-repeat toggles every event — plan finding #1)`);
      } else if (paused1 !== !paused0) {
        problems.push(`holding P produced an unexpected pause state ${paused1}`);
      }

      const muted0 = await page.eval('__T.muted');
      await page.repeat('KeyT', 5);
      const muted1 = await page.eval('__T.muted');
      if (muted1 === muted0) {
        problems.push(`holding T with 6 keydowns netted no mute change (${muted0} -> ${muted1}); ` +
          `expected exactly one flip`);
      }

      // Single discrete presses must still toggle exactly once (this part
      // passes on baseline too — verified so the hold failures are isolated).
      const pBefore = await page.eval('__T.G.paused');
      await page.tap('KeyP');
      const pAfter = await page.eval('__T.G.paused');
      if (pAfter !== !pBefore) problems.push(`single P press did not toggle pause (${pBefore} -> ${pAfter})`);
      const tBefore = await page.eval('__T.muted');
      await page.tap('KeyT');
      const tAfter = await page.eval('__T.muted');
      if (tAfter !== !tBefore) problems.push(`single T press did not toggle mute (${tBefore} -> ${tAfter})`);

      if (problems.length) throw new Error(problems.join(' | '));
      return 'P and T are edge-triggered under auto-repeat';
    },
  },

  // 3 ---------------------------------------------------------------- weapon pickup/use
  {
    name: 'weapon pickup/use',
    async run(page) {
      await page.tap('Space');
      await page.settle(2);
      // Deterministic pickup: park a staff drop exactly on the player.
      await page.eval(`(()=>{const P=__T.G.player;P.x=240;P.y=__T.GROUND;P.vx=0;P.vy=0;P.onGround=true;
        __T.dropPickup(240,'staff');})()`);
      await page.settle(10);
      const weapon = await page.eval('__T.G.player.weapon');
      if (weapon !== 'staff') throw new Error(`player did not pick up the staff drop (weapon=${weapon})`);

      // Use: with shurikens equipped, B must throw a star prop.
      // Note: the star may be created and immediately removed if it spawns
      // too close to the player (collision check), so we check that the attack
      // started (P.at.name==='throw') rather than that the prop persists.
      // clear enemies and wait for any stagger to decay
      await page.eval(`__T.G.enemies.length=0`);
      await page.settle(30); // let stagger decay (0.42s at 60fps = ~25 frames)
      await page.eval(`__T.setWeapon('star')`);
      await page.key('KeyB', 'keyDown');
      // the press is consumed in the next frame; check immediately after that frame
      await page.settle(1);
      await page.key('KeyB', 'keyUp');
      const attackStarted = await page.eval(`__T.G.player.at&&__T.G.player.at.name==='throw'`);
      if (!attackStarted) {
        const state = await page.eval(`JSON.stringify({at:__T.G.player.at?.name,stagger:__T.G.player.stagger,dead:__T.G.player.dead,weapon:__T.G.player.weapon})`);
        throw new Error(`B with shurikens equipped did not start a throw attack; state: ${state}`);
      }
      return 'staff pickup + shuriken throw verified';
    },
  },

  // 3b ------------------------------------------------ weapon distinctions
  {
    name: 'weapon mechanics',
    async run(page) {
      await page.tap('Space');
      await page.settle(2);

      async function punchWith(weapon, distance) {
        const weaponValue = weapon ? JSON.stringify(weapon) : 'null';
        await page.eval(`(()=>{
          const P=__T.G.player;
          __T.G.mode='play';__T.G.paused=false;__T.G.time=0;
          __T.G.hitStop=0;__T.G.timeScale=1;__T.G.slowAccum=0;
          P.x=150;P.y=__T.GROUND;P.vx=0;P.vy=0;P.face=1;P.onGround=true;
          P.jumps=0;P.coyote=0;P.dead=false;P.inv=0;P.stagger=0;P.at=null;P.st=0;P.cdT=0;
          P.weapon=${weaponValue};
          const e=__T.startClean('white',150+${distance});
          e.state='idle';e.st=0;e.speed=0;e.x=150+${distance};e.y=__T.GROUND;
          e.vx=0;e.vy=0;e.onGround=true;e.attackCd=100;e.hp=3;e.maxHp=3;e.dead=false;e.falling=false;
        })()`);
        await page.key('KeyB','keyDown');
        let hitFrame=-1,hp=3;
        for(let i=1;i<=40;i++){
          await page.settle(1);
          hp=await page.eval('__T.G.enemies[0].hp');
          if(hp<3){hitFrame=i;break}
        }
        await page.key('KeyB','keyUp');
        return {hitFrame,hp,damage:3-hp};
      }

      const bareFar=await punchWith(null,28);
      const staffFar=await punchWith('staff',28);
      const bareNear=await punchWith(null,10);
      const axeNear=await punchWith('axe',10);
      if(bareFar.hitFrame!==-1)throw new Error(`unarmed punch unexpectedly reached 28px (frame ${bareFar.hitFrame})`);
      if(staffFar.hitFrame<0)throw new Error('staff punch did not reach a target 28px away');
      if(Math.abs(bareNear.damage-1)>1e-6)throw new Error(`unarmed punch damage changed (${bareNear.damage})`);
      if(Math.abs(axeNear.damage-2.6)>1e-6)throw new Error(`axe punch should deal 2.6, got ${axeNear.damage}`);
      if(axeNear.hitFrame<=bareNear.hitFrame+4)throw new Error(`axe was not meaningfully slower (bare frame ${bareNear.hitFrame}, axe frame ${axeNear.hitFrame})`);

      // Cooldown starts after the axe's attack animation, not concurrently with it.
      for(let i=0;i<60;i++){
        if(!(await page.eval('__T.G.player.at')))break;
        await page.settle(1);
      }
      await page.key('KeyB','keyDown');await page.settle(1);await page.key('KeyB','keyUp');
      if(await page.eval(`!!(__T.G.player.at&&__T.G.player.at.name==='punch')`)){
        throw new Error('axe attack restarted during its post-animation cooldown');
      }
      await page.settle(24);
      await page.key('KeyB','keyDown');await page.settle(1);await page.key('KeyB','keyUp');
      if(!(await page.eval(`!!(__T.G.player.at&&__T.G.player.at.name==='punch')`))){
        throw new Error('axe attack did not become available after its cooldown');
      }
      return `staff reach; bare/axe damage ${bareNear.damage}/${axeNear.damage}; axe hit frames ${bareNear.hitFrame}/${axeNear.hitFrame}; cooldown verified`;
    },
  },

  // 4 ---------------------------------------------------------------- platform landing
  {
    name: 'platform landing',
    async run(page) {
      await page.tap('Space');
      await page.settle(2);
      // Drop the player onto platform 0 ({x:46,y:182,w:66}) from above:
      // they must land ON it, not fall through to the ground.
      await page.eval(`(()=>{const pl=__T.PLAT[0],P=__T.G.player;
        P.x=pl.x+pl.w/2;P.y=pl.y-40;P.vx=0;P.vy=0;P.onGround=false;P.jumps=1;P.coyote=0;})()`);
      await page.settle(60);
      const landed = await page.eval(`({y:__T.G.player.y, onGround:__T.G.player.onGround, py:__T.PLAT[0].y})`);
      if (!landed.onGround) throw new Error(`player never grounded after falling onto platform (y=${landed.y})`);
      if (Math.abs(landed.y - landed.py) > 0.5) {
        throw new Error(`player landed at y=${landed.y}, expected platform y=${landed.py} (fell through?)`);
      }
      // Rising actors must pass through one-way platforms. Hold Space so the
      // jump-cut clamp does not truncate the rise.
      await page.hold('Space');
      let rose = false;
      for (let i = 0; i < 40 && !rose; i++) {
        await page.settle(1);
        const y = await page.eval('__T.G.player.y');
        if (y < landed.py - 15) { rose = true; break; }
      }
      await page.release('Space');
      if (!rose) throw new Error('rising player did not pass upward through the one-way platform');
      return 'falls land on the platform; rises pass through';
    },
  },

  // 5 ---------------------------------------------------------------- enemy platform traversal
  {
    name: 'enemy platform traversal',
    async run(page) {
      await page.tap('Space');
      await page.settle(2);

      // (a) An upright enemy placed on platform 0 must stand on it.
      await page.eval(`(()=>{
        __T.startClean('white', 300);
        const e=__T.G.enemies[0];
        e.speed=0; // isolate physics from AI walking
        e.x=__T.PLAT[0].x+__T.PLAT[0].w/2; e.y=__T.PLAT[0].y; e.vx=0; e.vy=0; e.onGround=true;
      })()`);
      await page.settle(10);
      const upright = await page.eval(`({y:__T.G.enemies[0].y, onGround:__T.G.enemies[0].onGround, py:__T.PLAT[0].y})`);
      if (!upright.onGround || Math.abs(upright.y - upright.py) > 0.5) {
        throw new Error(`upright enemy did not stand on platform (y=${upright.y}, onGround=${upright.onGround})`);
      }

      // (b) A knocked-down actor with high downward velocity must not tunnel
      // through platform 0 when it crosses the platform plane in one step.
      await page.eval(`(()=>{
        const e=__T.G.enemies[0],pl=__T.PLAT[0];
        e.falling=true;e.state='falling';e.st=0;e.dead=false;
        e.x=pl.x+pl.w/2;e.y=pl.y-10;e.vx=0;e.vy=900;e.onGround=false;
      })()`);
      await page.settle(1);
      const swept=await page.eval(`({y:__T.G.enemies[0].y,py:__T.PLAT[0].y})`);
      if(Math.abs(swept.y-swept.py)>.5)
        throw new Error(`high-speed downward actor tunneled through platform (y=${swept.y}, platform=${swept.py})`);

      // (c) Rising actors pass through the one-way platform from below.
      await page.eval(`(()=>{
        const e=__T.G.enemies[0],pl=__T.PLAT[0];
        e.falling=true;e.state='falling';e.st=0;e.x=pl.x+pl.w/2;
        e.y=__T.GROUND;e.vx=0;e.vy=-400;e.onGround=false;
      })()`);
      await page.settle(10);
      const rising=await page.eval(`({y:__T.G.enemies[0].y,py:__T.PLAT[0].y,falling:__T.G.enemies[0].falling})`);
      if(!rising.falling||rising.y>=rising.py-5)
        throw new Error(`rising actor was blocked by one-way platform (y=${rising.y}, platform=${rising.py})`);

      // (d) A fall outside platform 0's horizontal extent must not be caught.
      await page.eval(`(()=>{
        const e=__T.G.enemies[0],pl=__T.PLAT[0];
        e.falling=true;e.state='falling';e.st=0;e.x=pl.x-20;
        e.y=pl.y-10;e.vx=0;e.vy=900;e.onGround=false;
      })()`);
      await page.settle(1);
      const outside=await page.eval(`({y:__T.G.enemies[0].y,py:__T.PLAT[0].y})`);
      if(outside.y<=outside.py+.5)
        throw new Error(`actor outside platform x extent was incorrectly caught (y=${outside.y}, platform=${outside.py})`);

      // (e) Knocked-down enemies that travel over a platform resolve there,
      // not at the ground. Launch leftward from platform 0 and verify the
      // platform-relative landing after the bounce.
      await page.eval(`(()=>{
        const e=__T.G.enemies[0];
        e.falling=true;e.state='falling';e.st=0;
        e.x=__T.PLAT[0].x+__T.PLAT[0].w-2;e.y=__T.PLAT[0].y;e.vx=-160;e.vy=-120;e.onGround=false;
      })()`);
      await page.settle(120);
      const down = await page.eval(`({y:__T.G.enemies[0].y, x:__T.G.enemies[0].x,
        overPlat:__T.PLAT.some(pl=>__T.G.enemies[0].x>pl.x&&__T.G.enemies[0].x<pl.x+pl.w),
        onGroundY:__T.GROUND})`);
      const onGroundNow = Math.abs(down.y - down.onGroundY) < 0.5;
      if (onGroundNow && down.overPlat) {
        throw new Error(
          `knocked-down enemy resolved to the ground (y=${down.y}) while still over a platform ` +
          `x-extent (x=${down.x.toFixed(1)}); falling enemies ignore platforms — plan finding #3`
        );
      }
      if (!onGroundNow && !down.overPlat) {
        throw new Error(`enemy ended in an unhandled state: y=${down.y}, x=${down.x}, overPlat=${down.overPlat}`);
      }

      // (f) Upright enemy hops onto a platform: straight vertical hop from the
      // ground under platform 3 ({x:368,y:182,w:66}) must land on it.
      await page.eval(`(()=>{
        const e=__T.G.enemies[0];
        e.falling=false;e.state='idle';e.st=0;e.hitDone=false;
        e.x=__T.PLAT[3].x+__T.PLAT[3].w/2;e.y=__T.GROUND;e.vx=0;e.vy=-335;e.onGround=false;e.jumpCd=0;
      })()`);
      let hopped = false;
      for (let i = 0; i < 90 && !hopped; i++) {
        await page.settle(1);
        hopped = await page.eval(`__T.G.enemies[0].onGround&&Math.abs(__T.G.enemies[0].y-__T.PLAT[3].y)<0.5`);
      }
      if (!hopped) {
        const st = await page.eval(`({y:__T.G.enemies[0].y,x:__T.G.enemies[0].x,og:__T.G.enemies[0].onGround})`);
        throw new Error(`enemy hop from ground under platform 3 did not land on it (end state ${JSON.stringify(st)})`);
      }
      return 'upright enemies stand on and hop onto platforms; knocked-down traversal verified';
    },
  },

  // 6 ---------------------------------------------------------------- pause freeze
  {
    name: 'pause freeze',
    async run(page) {
      await page.tap('Space');
      await page.settle(2);
      // Seed observable sim state: a drifting particle and a popup.
      await page.eval(`(()=>{
        __T.startClean('white', 300);
        __T.G.particles.push({t:0,life:9,vx:60,vy:0,g:0,r:1,fill:'#000000',x:100,y:100});
        __T.pop(200,120,'FREEZE');
        __T.G.corpses.push(__T.newRagdoll({x:220,y:__T.GROUND,face:1,lean:0,ragColor:'#161616'},80,-120));
        __T.G.shakeT=.4;__T.G.shakeMax=6;__T.G.flashT=.4;__T.G.flashC='#b22215';
      })()`);
      await page.settle(2);
      await page.setPaused(true);
      const snap0 = await page.eval(`({
        time:__T.G.time, px:__T.G.player.x,
        partX:__T.G.particles.length?__T.G.particles[0].x:null,
        popY:__T.popY, shakeT:__T.G.shakeT, shakeMax:__T.G.shakeMax, flashT:__T.G.flashT,
        corpse:__T.G.corpses[0]?.verts.map(v=>[v.x,v.y,v.px,v.py]),
      })`);
      // Hold a movement key while paused: input must not move the player.
      await page.hold('KeyD');
      await page.settle(30);
      await page.release('KeyD');
      const snap1 = await page.eval(`({
        time:__T.G.time, px:__T.G.player.x,
        partX:__T.G.particles.length?__T.G.particles[0].x:null,
        popY:__T.popY, shakeT:__T.G.shakeT, shakeMax:__T.G.shakeMax, flashT:__T.G.flashT,
        corpse:__T.G.corpses[0]?.verts.map(v=>[v.x,v.y,v.px,v.py]),
      })`);
      const deltas = [];
      if (Math.abs(snap1.time - snap0.time) > 1e-6) deltas.push(`time Δ=${(snap1.time - snap0.time).toFixed(3)}`);
      if (Math.abs(snap1.px - snap0.px) > 1e-6) deltas.push(`playerX Δ=${(snap1.px - snap0.px).toFixed(3)}`);
      if (Math.abs(snap1.shakeT - snap0.shakeT) > 1e-6) deltas.push(`shakeT Δ=${(snap1.shakeT - snap0.shakeT).toFixed(3)}`);
      if (Math.abs(snap1.shakeMax - snap0.shakeMax) > 1e-6) deltas.push(`shakeMax Δ=${(snap1.shakeMax - snap0.shakeMax).toFixed(3)}`);
      if (Math.abs(snap1.flashT - snap0.flashT) > 1e-6) deltas.push(`flashT Δ=${(snap1.flashT - snap0.flashT).toFixed(3)}`);
      if (JSON.stringify(snap1.corpse) !== JSON.stringify(snap0.corpse)) deltas.push('ragdoll vertices changed');
      if (snap1.partX != null && snap0.partX != null && Math.abs(snap1.partX - snap0.partX) > 1e-6) {
        deltas.push(`particleX Δ=${(snap1.partX - snap0.partX).toFixed(3)}`);
      }
      if (snap1.popY != null && snap0.popY != null && Math.abs(snap1.popY - snap0.popY) > 1e-6) {
        deltas.push(`popupY Δ=${(snap1.popY - snap0.popY).toFixed(3)}`);
      }
      if (deltas.length) {
        throw new Error(
          `paused world advanced over 30 frames: ${deltas.join(', ')} — ` +
          `plan finding #5: paused frames still tick particles/popups/ragdolls`
        );
      }
      // Resume: simulation time must advance again.
      await page.setPaused(false);
      await page.settle(10);
      const time2 = await page.eval('__T.G.time');
      if (!(time2 > snap1.time)) throw new Error('unpausing did not resume simulation time');
      return 'world fully frozen while paused, resumes on unpause';
    },
  },

  // 7 ---------------------------------------------------------------- death/restart
  {
    name: 'death/restart',
    async run(page) {
      await page.tap('Space');
      await page.settle(2);
      // Deterministic lethal hit: one white enemy next to the player, mid
      // punch-strike with the hit already armed. Player at 1 hp.
      await page.eval(`(()=>{
        const P=__T.G.player; P.hp=1; P.inv=0; P.stagger=0; P.dead=false;
        __T.startClean('white', P.x + 10);
        const e=__T.G.enemies[0];
        e.attackCd=0; e.state='tele'; e.tele='punch'; e.st=0; e.teleMax=0.001; e.hitDone=false;
      })()`);
      // Wait for the player to die from that strike.
      let playerDead = false;
      for (let i = 0; i < 200 && !playerDead; i++) {
        await page.settle(1);
        playerDead = await page.eval('__T.G.player.dead');
      }
      if (!playerDead) throw new Error('lethal enemy punch did not kill the 1-hp player');
      // The game-over deadline runs on simulation time and must freeze with pause.
      await page.setPaused(true);
      const pausedTime = await page.eval('__T.G.time');
      await page.settle(70);
      const frozenDeath = await page.eval(`({mode:__T.G.mode,time:__T.G.time})`);
      if(frozenDeath.mode!=='play')throw new Error('game-over fired while death timer was paused');
      if(Math.abs(frozenDeath.time-pausedTime)>1e-6)throw new Error('simulation clock advanced while death timer was paused');
      await page.setPaused(false);
      let over = false;
      for (let i = 0; i < 100 && !over; i++) {
        await page.settle(1);
        over = await page.eval(`__T.G.mode==='over'&&!document.getElementById('over').classList.contains('hidden')`);
      }
      if (!over) throw new Error('game-over overlay never appeared after death');
      // Restart: Space on the over screen must start a fresh run.
      await page.tap('Space');
      await page.settle(3);
      const restarted = await page.eval(`({
        mode:__T.G.mode, dead:__T.G.player.dead, hp:__T.G.player.hp,
        kills:__T.G.stats.kills, wave:__T.G.stats.wave, goAt:__T.G.goAt,
        overHidden:document.getElementById('over').classList.contains('hidden'),
      })`);
      if (restarted.mode !== 'play') throw new Error(`Space on game-over did not restart (mode=${restarted.mode})`);
      if (restarted.dead || restarted.hp !== 3) throw new Error(`restart did not revive the player: ${JSON.stringify(restarted)}`);
      if (!restarted.overHidden) throw new Error('game-over overlay not hidden after restart');
      if (restarted.kills !== 0) throw new Error(`stats not reset on restart (kills=${restarted.kills})`);
      if (restarted.goAt !== 0) throw new Error(`game-over deadline not reset on restart (goAt=${restarted.goAt})`);
      return 'death -> overlay -> Space restarts a fresh run';
    },
  },
  {
    name: 'fixed-step 30Hz',
    async run(page){return runFrameRateScenario(page,30);},
  },
  {
    name: 'fixed-step 60Hz',
    async run(page){return runFrameRateScenario(page,60);},
  },
  {
    name: 'fixed-step 120Hz + input/resume',
    async run(page){return runFrameRateScenario(page,120);},
  },
];

// ---------------------------------------------------------------- scenario runner
async function runScenario(browser, url, scenario) {
  const targetId = await browser.newPageTarget(url);
  const { sessionId } = await browser.attach(targetId);
  const consoleErrors = [];
  const pageErrors = [];
  const netErrors = [];
  browser.cdp.onEvent(sessionId, (msg) => {
    if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(msg.params.type)) {
      consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description ?? JSON.stringify(a)).join(' '));
    } else if (msg.method === 'Runtime.exceptionThrown') {
      pageErrors.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text || 'unknown');
    } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      netErrors.push(msg.params.entry.text);
    } else if (msg.method === 'Network.loadingFailed') {
      netErrors.push(`${msg.params.type}: ${msg.params.errorText || ''}`);
    }
  });

  const page = makePageContext(browser.cdp, sessionId);
  let detail = null;
  let err = null;
  try {
    // wait until the page is live (hook installed) — retry, since the load
    // event may fire before handlers attach
    for (let i = 0; i < 50; i++) {
      try {
        const ready = await page.eval('typeof window.__T==="object"&&__T.G.mode==="title"');
        if (ready) break;
      } catch { /* context still navigating */ }
      await sleep(100);
    }
    detail = await scenario.run(page);
  } catch (e) {
    err = e;
  }
  // let trailing frames run so stray errors surface before the page closes
  try { await page.settle(5); } catch { /* page may be gone */ }
  await browser.closePageTarget(targetId);

  const browserProblems = [...consoleErrors, ...pageErrors, ...netErrors];
  if (err) {
    fail(scenario.name, err.message);
  } else if (browserProblems.length) {
    fail(scenario.name, `scenario logic passed but the browser reported errors: ${browserProblems.join(' | ')}`);
  } else {
    pass(scenario.name, detail);
  }
  return { name: scenario.name, ok: !err && browserProblems.length === 0, problems: browserProblems };
}

// ---------------------------------------------------------------- main
async function main() {
  const html = await readFile(PROD_HTML, 'utf8');

  // check 0: production hygiene — single inline file, no test globals, no network
  {
    const problems = [];
    if (/<script[^>]+src=/i.test(html)) problems.push('external <script src>');
    if (/<link[^>]+href=/i.test(html)) problems.push('external <link href>');
    if (/window\.__T\b|__SMOKE__|__TESTHOOK/i.test(html)) problems.push('test globals present');
    for (const api of ['fetch(', 'XMLHttpRequest', 'new WebSocket', 'EventSource', 'importScripts', 'navigator.sendBeacon']) {
      if (html.includes(api)) problems.push(`network API reference: ${api}`);
    }
    if (problems.length) fail('production hygiene', problems.join(', '));
    else pass('production hygiene', 'single inline file, no test globals, no network APIs');
  }

  // check 1: syntax check of the inline script (vm.Script = parse-only, like node --check)
  {
    const m = html.match(/<script>([\s\S]*)<\/script>/);
    if (!m) fail('inline JS syntax', 'no <script> block found');
    else {
      try {
        new VmScript(m[1], { filename: 'stickageddon-inline.js' });
        pass('inline JS syntax', `${m[1].split('\n').length} lines compile`);
      } catch (e) {
        fail('inline JS syntax', e.message);
      }
    }
  }

  // temp isolated test build
  const tempDir = await mkdtemp(join(tmpdir(), 'stickageddon-smoke-'));
  const { server, port } = await serveDir(tempDir);
  let browser = null;
  const results = [];
  try {
    await writeFile(join(tempDir, 'index.html'), buildTestBuild(html));
    const url = `http://127.0.0.1:${port}/index.html`;

    const execPath = BROWSER_CANDIDATES.find((p) => existsSync(p));
    if (!execPath) throw new Error(`no chromium binary found (tried: ${BROWSER_CANDIDATES.join(', ')})`);
    let port2 = 9222 + Math.floor(Math.random() * 500);
    browser = await Browser.launch(execPath, port2, join(tempDir, 'chrome-profile'));

    // pre-flight: the test build boots and the hook is installed
    {
      const targetId = await browser.newPageTarget(url);
      const { sessionId } = await browser.attach(targetId);
      const page = makePageContext(browser.cdp, sessionId);
      await page.settle(3);
      const ok = await page.eval('typeof window.__T==="object"&&__T.G.mode==="title"');
      await browser.closePageTarget(targetId);
      if (!ok) throw new Error('test build failed to boot (hook missing or title mode not reached)');
      pass('test build boots', 'hook installed, title mode reached');
    }

    for (const scenario of SCENARIOS) {
      results.push(await runScenario(browser, url, scenario));
    }
  } finally {
    if (browser) await browser.kill();
    await new Promise((res) => server.close(res));
    if (!keepTemp) await rm(tempDir, { recursive: true, force: true });
    else console.log(`temp build kept at ${tempDir}`);
  }

  // summary
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} scenarios passed`);
  if (failures > 0) {
    console.error(`\n${failures} check(s) failed — baseline defects are reported, not masked`);
    process.exit(1);
  }
  process.exit(0);
}

main().catch((e) => {
  console.error('HARNESS ERROR:', e.message);
  process.exit(1);
});
