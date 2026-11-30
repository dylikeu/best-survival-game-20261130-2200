// EMBERFALL screenshot scenes behind ?shot=day|night|build|dawn&seed=1.
// Each scene plays the REAL rules forward from a fresh world for a fixed
// number of steps, steered by a simple autopilot (walk to the nearest node,
// hold E to gather, build the base when it can afford it, stand by the fire
// at night and swing at shades), so the frame is what real play looks like
// and the same seed always gives the same frame.

import { BUILDABLES, STEP } from './config.js';
import { createWorld, eatBerry, isNight, stepWorld, tryBuild } from './world.js';
import { SCREEN_PLAY } from './render.js';

const CAMP = { x: 900, y: 600 };
// Where each building goes in the staged base: a north wall line with gaps
// (so the keeper can walk out), fire in the middle, the rest to the south.
const SPOTS = {
  fire: { x: 900, y: 560 },
  wall: [{ x: 770, y: 470 }, { x: 900, y: 470 }, { x: 1030, y: 470 }],
  spike: { x: 900, y: 690 },
  chest: { x: 810, y: 650 },
  bench: { x: 990, y: 650 },
  torch: { x: 900, y: 760 },
};

function emptyInput() {
  return { keys: new Set(), gatherHeld: false, swing: false, click: false };
}

function nearestNode(s) {
  const p = s.player;
  let best = null;
  let bestD = Infinity;
  for (const n of s.nodes) {
    if (n.hitsLeft <= 0) continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

function countBuilt(s, type) {
  return s.buildings.filter((b) => b.type === type).length;
}

/** Next thing the autopilot wants to build: the first candidate in priority
 *  order that is not already built, not blocked, and affordable right now.
 *  `blocked` holds "key:index" ids of spots that refused placement (too
 *  close to a node, say) so the pilot moves on instead of stalling there.
 *  Returns null when nothing is affordable — then the pilot gathers. */
function nextBuild(s, blocked) {
  const cands = [
    { key: 'fire', at: SPOTS.fire, id: 'fire:0' },
    ...SPOTS.wall.map((at, i) => ({ key: 'wall', at, id: `wall:${i}` })),
    { key: 'spike', at: SPOTS.spike, id: 'spike:0' },
    { key: 'chest', at: SPOTS.chest, id: 'chest:0' },
    { key: 'bench', at: SPOTS.bench, id: 'bench:0' },
    { key: 'torch', at: SPOTS.torch, id: 'torch:0' },
  ];
  for (const c of cands) {
    if (blocked.has(c.id)) continue;
    if (c.key === 'wall' && countBuilt(s, 'wall') > Number(c.id.split(':')[1])) continue;
    if (c.key !== 'wall' && countBuilt(s, c.key) >= 1) continue;
    if (c.key === 'wall' && countBuilt(s, 'wall') >= SPOTS.wall.length) continue;
    const def = BUILDABLES.find((b) => b.key === c.key);
    if (!canAfford(s, def.cost)) continue;
    return c;
  }
  return null;
}

function canAfford(s, cost) {
  return Object.entries(cost).every(([k, v]) => (s.inv[k] || 0) >= v);
}

/** One autopilot step: move toward a target, gather, build, eat, swing.
 *  Includes a stuck-detector: if the keeper barely moved in the last half
 *  second while pushing toward a target (a wall in the way), it sidesteps
 *  perpendicular for a second instead of shoving the wall forever. */
function autopilot(s, wantBase) {
  const input = emptyInput();
  const p = s.player;
  const keys = input.keys;
  const night = isNight(s);

  // Stuck detection, checked every 15 steps (0.5 s).
  s._stuckN = (s._stuckN || 0) + 1;
  if (s._stuckN % 15 === 0) {
    const moved = Math.hypot(p.x - (s._stuckX ?? p.x), p.y - (s._stuckY ?? p.y));
    if (moved < 4 && s._moving) {
      s._detourT = 30; // sidestep for 1 s
      s._detourDir = (s._detourDir || 0) + 1;
    }
    s._stuckX = p.x;
    s._stuckY = p.y;
  }
  if (s._detourT > 0) {
    s._detourT -= 1;
    // sidestep perpendicular to the last travel direction
    if (s._detourDir % 2 === 1) keys.add(s._detourSign > 0 ? 'd' : 'a');
    else keys.add(s._detourSign > 0 ? 's' : 'w');
    return input;
  }

  // Eat when hungry and carrying berries.
  if (p.hunger < 65 && (s.inv.berry || 0) > 0) eatBerry(s);

  // At night: stand by the fire and swing at anything close.
  if (night) {
    const fire = s.buildings.find((b) => b.type === 'fire');
    const anchor = fire || CAMP;
    const d = Math.hypot(anchor.x - p.x, anchor.y - p.y);
    if (d > 60) { moveToward(keys, p, anchor.x, anchor.y); s._moving = true; }
    else s._moving = false;
    for (const sh of s.shades) {
      if (Math.hypot(sh.x - p.x, sh.y - p.y) < 110) {
        p.facing = sh.x >= p.x ? 1 : -1;
        input.swing = true;
      }
    }
    return input;
  }

  // Day: build the base first when affordable, else gather.
  if (wantBase) {
    const nb = nextBuild(s, s._blocked);
    if (nb) {
      // Stand just off the spot: tryBuild refuses a spot under the player.
      const px = nb.at.x + 55;
      const py = nb.at.y;
      const d = Math.hypot(px - p.x, py - p.y);
      if (d > 12) {
        moveToward(keys, p, px, py);
        s._moving = true;
        return input;
      }
      const err = tryBuild(s, nb.key, nb.at.x, nb.at.y);
      if (err) s._blocked.add(nb.id);
      s._moving = false;
      return input;
    }
  }

  const node = nearestNode(s);
  if (!node) { s._moving = false; return input; }
  const d = Math.hypot(node.x - p.x, node.y - p.y);
  if (d > 62) {
    moveToward(keys, p, node.x, node.y);
    s._moving = true;
    s._detourSign = Math.abs(node.x - p.x) > Math.abs(node.y - p.y) ? 1 : -1;
  } else {
    input.gatherHeld = true;
    s._moving = false;
  }
  return input;
}

function moveToward(keys, p, tx, ty) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  if (dx > 8) keys.add('d');
  else if (dx < -8) keys.add('a');
  if (dy > 8) keys.add('s');
  else if (dy < -8) keys.add('w');
}

function run(s, seconds, wantBase) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (s.over) break;
    stepWorld(s, autopilot(s, wantBase), STEP);
  }
}

/**
 * Stage the named shot on a fresh world and return { screen, ui } for the
 * renderer: ui.buildMenu / ui.selected / ui.showStats steer the overlays.
 */
export function stageShot(name, seed) {
  const s = createWorld(seed);
  s._blocked = new Set();
  const ui = { buildMenu: false, selected: -1, showStats: false, best: 0, mouse: { x: 640, y: 400 } };
  if (name === 'night') {
    // One full day of gathering + base building, then just into the night
    // while the shades are still closing in (not yet banished).
    run(s, 78, true);
    run(s, 6, true); // shades ~250px out, eyes visible in the dark
    return { state: s, screen: SCREEN_PLAY, ui };
  }
  if (name === 'build') {
    // Two days: a full base, then open the build menu with a ghost preview.
    run(s, 135, true);
    run(s, 60, true);
    ui.buildMenu = true;
    ui.selected = 2; // spike trap, ghost preview near the camp
    ui.mouse = { x: 760, y: 430 };
    return { state: s, screen: SCREEN_PLAY, ui };
  }
  if (name === 'dawn') {
    // Survive two nights: two cycles land at the start of day 3, so stop
    // 3s into the dawn that closes night 2, with the stats panel up.
    run(s, 135, true);
    run(s, 130, true);
    run(s, 2, false);
    ui.showStats = true;
    return { state: s, screen: SCREEN_PLAY, ui };
  }
  // 'day' (default): a bright morning of real gathering near the camp.
  run(s, 45, false);
  // Frame the shot on a tree being chopped near the island centre, so the
  // camera sits mid-world and the action is clear of the HUD panels.
  let node = null;
  let bestD = Infinity;
  for (const n of s.nodes) {
    if (n.type !== 'wood' || n.hitsLeft <= 0) continue;
    const d = Math.hypot(n.x - 900, n.y - 600);
    if (d < bestD) { bestD = d; node = n; }
  }
  if (node) {
    s.player.x = node.x - 40;
    s.player.y = node.y + 10;
    s.player.gatherNode = node;
    s.player.gatherT = 0.45;
  }
  return { state: s, screen: SCREEN_PLAY, ui };
}
