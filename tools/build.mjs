#!/usr/bin/env node
/**
 * STICKAGEDDON build tool.
 *
 *   node tools/build.mjs          assemble src/ into the standalone index.html
 *   node tools/build.mjs --check  fail (exit 1) if index.html is stale
 *
 * Concatenates the ordered src/game/*.js fragments (one shared lexical scope,
 * inside the existing IIFE) and substitutes them for the inline-script marker in
 * src/index.template.html. Node built-ins only; the generated index.html is the
 * single-file GitHub Pages artifact (no external scripts/styles/assets).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = dirname(dirname(fileURLToPath(import.meta.url)));
const MARKER = '/*__STICKAGEDDON_GAME_SCRIPT__*/';

// Concatenation order == Phase-1 source layout (IMPROVEMENT_PLAN.md). Do not
// reorder: the fragments share one lexical scope and rely on this order.
const FRAGMENTS = [
  '00-core.js',
  '10-controls-audio.js',
  '20-state-effects.js',
  '30-character-render.js',
  '40-ragdoll.js',
  '41-platforms.js',
  '50-combat.js',
  '60-player.js',
  '70-enemies.js',
  '80-world-effects.js',
  '90-world-ui.js',
  '91-simulation.js',
  '92-lifecycle.js',
  '98-frame-render.js',
  '99-main-loop.js',
];

function assemble() {
  const template = readFileSync(join(REPO, 'src', 'index.template.html'), 'utf8');
  const markerLine = MARKER + '\n';
  const idx = template.indexOf(markerLine);
  if (idx < 0) throw new Error(`template missing inline-script marker line: ${MARKER}`);
  const script = FRAGMENTS
    .map((f) => readFileSync(join(REPO, 'src', 'game', f), 'utf8'))
    .join('');
  return template.slice(0, idx) + script + template.slice(idx + markerLine.length);
}

const outPath = join(REPO, 'index.html');
const out = assemble();

if (process.argv.includes('--check')) {
  let current = null;
  try { current = readFileSync(outPath, 'utf8'); } catch { /* missing */ }
  if (current === out) {
    console.log('index.html is current.');
  } else {
    console.error('index.html is stale: run `node tools/build.mjs` to regenerate it from src/.');
    process.exit(1);
  }
} else {
  writeFileSync(outPath, out);
  console.log(`wrote index.html (${Buffer.byteLength(out)} bytes, ${out.split('\n').length - 1} lines).`);
}
