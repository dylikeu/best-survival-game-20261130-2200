// EMBERFALL world: state, simulation step, gathering, building, combat,
// day/night cycle, quests and medals. No drawing here — render.js owns that.
// The step is pure-ish: it takes (state, input, dt) and mutates state, so the
// screenshot autopilot can drive the real rules forward deterministically.

import {
  BUILDABLES, CYCLE, COLD_DRAIN, DAY_LEN, DAY_REGEN, GATHERABLES, GATHER_ORDER,
  GATHER_RANGE, GATHER_TIME, HOWLER_HIT, HUNGER_DRAIN, LIGHT, MEDALS, NIGHT_LEN,
  PLAYER_SPEED, QUESTS, SHADE_HIT, STARVE_DRAIN, SWING_COOLDOWN, SWING_RANGE,
  UPGRADES, WIN_NIGHTS, WORLD, computeScore, shadesForNight,
} from './config.js';
import { mulberry32, randInt } from './random.js';
import { sfx, startCrackle, stopCrackle } from './audio.js';

export const PHASE_DAY = 'day';
export const PHASE_DUSK = 'dusk';
export const PHASE_NIGHT = 'night';
export const PHASE_DAWN = 'dawn';

const NODE_COUNT = { wood: 9, stone: 7, berry: 7, herb: 5, iron: 5, ember: 4 };

/** Fresh world for a seed. Nodes scatter deterministically; the fire camp
 *  starts at the island centre so the player always has a home base. */
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const nodes = [];
  for (const type of GATHER_ORDER) {
    for (let i = 0; i < NODE_COUNT[type]; i += 1) {
      nodes.push({
        type,
        x: 120 + rng() * (WORLD.w - 240),
        y: 120 + rng() * (WORLD.h - 240),
        hitsLeft: GATHERABLES[type].hits,
        regrow: 0,
        wobble: rng() * Math.PI * 2,
      });
    }
  }
  // Keep the camp clearing free of nodes.
  const cx = WORLD.w / 2;
  const cy = WORLD.h / 2;
  for (const n of nodes) {
    if (Math.hypot(n.x - cx, n.y - cy) < 190) {
      n.x = cx + (n.x < cx ? -1 : 1) * (190 + rng() * 120);
    }
  }
  const decor = [];
  for (let i = 0; i < 90; i += 1) {
    decor.push({
      x: 60 + rng() * (WORLD.w - 120),
      y: 60 + rng() * (WORLD.h - 120),
      kind: i % 3,
      s: 0.7 + rng() * 0.7,
    });
  }
  return {
    seed,
    rng: mulberry32((seed ^ 0x9e3779b9) >>> 0),
    time: 0,
    day: 1,
    phase: PHASE_DAY,
    phaseT: 0, // seconds into the current phase
    player: {
      x: cx, y: cy + 90, hp: 100, hunger: 100, warmth: 100,
      vx: 0, vy: 0, facing: 1, swingT: 0, swingCd: 0, axe: 1,
      gatherT: 0, gatherNode: null, hurtT: 0, walkT: 0, moving: false,
    },
    inv: { wood: 0, stone: 0, berry: 0, herb: 0, iron: 0, ember: 0 },
    carryCap: 99,
    nodes,
    decor,
    buildings: [],
    shades: [],
    particles: [],
    floaters: [], // {x,y,text,color,t}
    toasts: [], // {text,t}
    stats: { gatheredTotal: 0, gathered: {}, built: 0, banished: 0, questsDone: 0, nightsSurvived: 0, eaten: 0 },
    quests: QUESTS.map((q) => ({ ...q, progress: 0, done: false })),
    medals: Object.fromEntries(MEDALS.map((m) => [m.id, false])),
    upgrades: { axe: 1, bonfire: false },
    spawnedThisNight: 0,
    nightSpawned: false,
    over: false,
    won: false,
    freePlay: false,
    winShown: false,
    duskWarned: false,
    dawnShown: false,
    banner: null, // {text, sub, t, dur}
    shake: 0,
  };
}

export function phaseOf(time) {
  const t = time % CYCLE;
  if (t < DAY_LEN - 5) return PHASE_DAY;
  if (t < DAY_LEN) return PHASE_DUSK;
  if (t < DAY_LEN + NIGHT_LEN - 5) return PHASE_NIGHT;
  return PHASE_DAWN;
}

/** Seconds left in the current phase, for the clock dial. */
export function phaseLeft(time) {
  const t = time % CYCLE;
  if (t < DAY_LEN) return DAY_LEN - t;
  return CYCLE - t;
}

export function isNight(s) {
  return s.phase === PHASE_NIGHT || s.phase === PHASE_DUSK;
}

function addToast(s, text) {
  s.toasts.push({ text, t: 0 });
  if (s.toasts.length > 3) s.toasts.shift();
}

export function addFloater(s, x, y, text, color) {
  s.floaters.push({ x, y, text, color: color || '#fff', t: 0 });
}

function burst(s, x, y, color, n) {
  for (let i = 0; i < n; i += 1) {
    const a = s.rng() * Math.PI * 2;
    const sp = 30 + s.rng() * 70;
    s.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 0.5 + s.rng() * 0.4, color, r: 2 + s.rng() * 3 });
  }
}

function nearestNode(s, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const n of s.nodes) {
    if (n.hitsLeft <= 0) continue;
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

function nearestBuilding(s, x, y, type, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const b of s.buildings) {
    if (type && b.type !== type) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}

/** Distance to the nearest light source (player lantern counts at night
 *  only as a small radius; fires and torches are real warmth). */
export function nearestLightDist(s) {
  let best = Infinity;
  for (const b of s.buildings) {
    if (b.type === 'fire') best = Math.min(best, Math.hypot(b.x - s.player.x, b.y - s.player.y) - (b.level >= 2 ? LIGHT.bonfire : LIGHT.fire) * 0.55);
    if (b.type === 'torch') best = Math.min(best, Math.hypot(b.x - s.player.x, b.y - s.player.y) - LIGHT.torch * 0.5);
  }
  return best;
}

function costOf(def) {
  return def.cost;
}

export function canAfford(s, cost) {
  return Object.entries(cost).every(([k, v]) => (s.inv[k] || 0) >= v);
}

function pay(s, cost) {
  for (const [k, v] of Object.entries(cost)) s.inv[k] -= v;
}

function checkQuests(s, silent) {
  for (const q of s.quests) {
    if (q.done) continue;
    let done = false;
    if (q.kind === 'gather') done = (s.stats.gathered[q.res] || 0) >= q.target;
    else if (q.kind === 'eat') done = s.stats.eaten >= q.target;
    else if (q.kind === 'build') done = s.buildings.filter((b) => b.type === q.res).length >= q.target;
    else if (q.kind === 'banish') done = s.stats.banished >= q.target;
    else if (q.kind === 'night') done = s.stats.nightsSurvived >= q.target;
    if (done) {
      q.done = true;
      q.progress = q.target;
      s.stats.questsDone += 1;
      if (!silent) {
        addToast(s, `Quest done: ${q.text}  (+50)`);
        sfx.quest();
      }
    } else if (q.kind === 'gather') q.progress = Math.min(q.target, s.stats.gathered[q.res] || 0);
    else if (q.kind === 'eat') q.progress = Math.min(q.target, s.stats.eaten);
    else if (q.kind === 'build') q.progress = Math.min(q.target, s.buildings.filter((b) => b.type === q.res).length);
    else if (q.kind === 'banish') q.progress = Math.min(q.target, s.stats.banished);
    else if (q.kind === 'night') q.progress = Math.min(q.target, s.stats.nightsSurvived);
  }
}

function checkMedals(s) {
  const give = (id, text) => {
    if (!s.medals[id]) {
      s.medals[id] = true;
      addToast(s, `Medal earned: ${text}`);
      sfx.quest();
    }
  };
  if (s.stats.nightsSurvived >= 1) give('firstNight', 'First Night');
  if (s.stats.gatheredTotal >= 60) give('hoarder', 'Hoarder');
  if (s.stats.built >= 8) give('builder', 'Builder');
  if (s.stats.banished >= 10) give('shadebane', 'Shadebane');
}

/** Try to place a building of `key` at world coords (x, y). Returns a
 *  reason string when it fails, null on success. */
export function tryBuild(s, key, x, y) {
  const def = BUILDABLES.find((b) => b.key === key);
  if (!def) return 'Unknown building';
  if (!canAfford(s, def.cost)) return 'Not enough resources';
  if (x < 70 || y < 70 || x > WORLD.w - 70 || y > WORLD.h - 70) return 'Too close to the shore';
  for (const n of s.nodes) {
    if (n.hitsLeft > 0 && Math.hypot(n.x - x, n.y - y) < 64) return 'Too close to a resource';
  }
  for (const b of s.buildings) {
    if (Math.hypot(b.x - x, b.y - y) < 58) return 'Too close to another building';
  }
  if (Math.hypot(s.player.x - x, s.player.y - y) < 46) return 'Too close to you';
  pay(s, def.cost);
  s.buildings.push({ type: key, x, y, hp: key === 'wall' ? 60 : 100, level: 1, t: 0 });
  s.stats.built += 1;
  burst(s, x, y, '#ffd27a', 14);
  addFloater(s, x, y - 30, `Built ${def.label}!`, '#ffd27a');
  sfx.build();
  if (key === 'fire') startCrackle();
  checkQuests(s);
  checkMedals(s);
  return null;
}

export function eatBerry(s) {
  if (s.over) return;
  if ((s.inv.berry || 0) <= 0) {
    addToast(s, 'No berries — gather from a berry bush!');
    return;
  }
  const nearFire = nearestBuilding(s, s.player.x, s.player.y, 'fire', 170);
  s.inv.berry -= 1;
  s.stats.eaten += 1;
  if (nearFire) {
    s.player.hunger = Math.min(100, s.player.hunger + 35);
    s.player.hp = Math.min(100, s.player.hp + 8);
    addFloater(s, s.player.x, s.player.y - 34, 'Cooked berry  +35 hunger', '#ffb347');
  } else {
    s.player.hunger = Math.min(100, s.player.hunger + 20);
    s.player.hp = Math.min(100, s.player.hp + 3);
    addFloater(s, s.player.x, s.player.y - 34, 'Berry  +20 hunger', '#ff8f8f');
  }
  sfx.eat();
  checkQuests(s);
}

/** Axe / bonfire upgrade when the player stands near the right building. */
export function tryUpgrade(s) {
  const p = s.player;
  const bench = nearestBuilding(s, p.x, p.y, 'bench', 130);
  const fire = nearestBuilding(s, p.x, p.y, 'fire', 130);
  if (bench && s.upgrades.axe === 1) {
    const u = UPGRADES.axe2;
    if (!canAfford(s, u.cost)) { addToast(s, 'Stone Axe needs 3 stone + 2 wood'); return; }
    pay(s, u.cost);
    s.upgrades.axe = 2;
    p.axe = 2;
    addToast(s, 'Stone Axe crafted — gather x2!');
    sfx.build();
    return;
  }
  if (bench && s.upgrades.axe === 2) {
    const u = UPGRADES.axe3;
    if (!canAfford(s, u.cost)) { addToast(s, 'Iron Axe needs 3 iron + 2 wood'); return; }
    pay(s, u.cost);
    s.upgrades.axe = 3;
    p.axe = 3;
    addToast(s, 'Iron Axe crafted — gather x3!');
    sfx.build();
    return;
  }
  if (fire && !s.upgrades.bonfire) {
    const u = UPGRADES.bonfire;
    if (!canAfford(s, u.cost)) { addToast(s, 'Bonfire needs 6 wood + 4 stone + 2 ember'); return; }
    pay(s, u.cost);
    s.upgrades.bonfire = true;
    fire.level = 2;
    addToast(s, 'Bonfire! A much bigger circle of light.');
    sfx.build();
    return;
  }
  if (bench || fire) addToast(s, 'Nothing left to upgrade here');
  else addToast(s, 'Stand near a workbench or fire pit to upgrade (U)');
}

function spawnShades(s) {
  const n = s.stats.nightsSurvived + 1; // night number starting (1-based)
  const { slow, fast } = shadesForNight(n);
  const rng = mulberry32(s.seed * 1000 + n * 77 + 13);
  const total = slow + fast;
  for (let i = 0; i < total; i += 1) {
    const edge = Math.floor(rng() * 4);
    let x;
    let y;
    if (edge === 0) { x = 80 + rng() * (WORLD.w - 160); y = 80; }
    else if (edge === 1) { x = 80 + rng() * (WORLD.w - 160); y = WORLD.h - 80; }
    else if (edge === 2) { x = 80; y = 80 + rng() * (WORLD.h - 160); }
    else { x = WORLD.w - 80; y = 80 + rng() * (WORLD.h - 160); }
    const isFast = i >= slow;
    s.shades.push({
      x, y, hp: isFast ? 2 : 1, fast: isFast,
      speed: isFast ? 108 : 52 + n * 4, hitCd: 0, wob: rng() * Math.PI * 2, burnT: 0,
    });
  }
  s.spawnedThisNight = total;
  s.nightSpawned = true;
  s.banner = { text: `NIGHT ${n}`, sub: `${total} shade${total > 1 ? 's' : ''} hunt the light — stay near fire!`, t: 0, dur: 3.2 };
  sfx.shadeSpawn();
}

function banishShade(s, i) {
  const sh = s.shades[i];
  burst(s, sh.x, sh.y, '#b388ff', 16);
  addFloater(s, sh.x, sh.y - 20, '+25  Banished!', '#d9b8ff');
  s.shades.splice(i, 1);
  s.stats.banished += 1;
  sfx.banish();
  checkQuests(s);
  checkMedals(s);
}

/** One fixed simulation step. `input` is {mx, my, keys:Set, click, swing, gatherHeld}. */
export function stepWorld(s, input, dt) {
  if (s.over) return;
  const p = s.player;
  s.time += dt;
  const prevPhase = s.phase;
  s.phase = phaseOf(s.time);

  // ---- phase transitions ----
  if (s.phase !== prevPhase) {
    if (s.phase === PHASE_DUSK && !s.duskWarned) {
      s.duskWarned = true;
      s.banner = { text: 'DUSK FALLS', sub: 'Shades come at night — get to your fire!', t: 0, dur: 3 };
      sfx.chime();
    }
    if (s.phase === PHASE_NIGHT && !s.nightSpawned) spawnShades(s);
    if (s.phase === PHASE_DAWN) {
      s.stats.nightsSurvived += 1;
      s.day += 1;
      s.nightSpawned = false;
      s.duskWarned = false;
      s.banner = { text: `DAWN — DAY ${s.day}`, sub: `You survived night ${s.stats.nightsSurvived}. The ember holds.`, t: 0, dur: 3.4 };
      sfx.chime();
      checkQuests(s);
      checkMedals(s);
      if (s.stats.nightsSurvived >= WIN_NIGHTS && !s.won) {
        s.won = true;
        s.freePlay = true;
        sfx.win();
      }
    }
    if (s.phase === PHASE_DAY && prevPhase === PHASE_DAWN) {
      s.banner = null;
    }
  }

  // ---- movement ----
  let dx = 0;
  let dy = 0;
  if (input.keys.has('a') || input.keys.has('arrowleft')) dx -= 1;
  if (input.keys.has('d') || input.keys.has('arrowright')) dx += 1;
  if (input.keys.has('w') || input.keys.has('arrowup')) dy -= 1;
  if (input.keys.has('s') || input.keys.has('arrowdown')) dy += 1;
  if (dx !== 0 || dy !== 0) {
    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;
    p.moving = true;
    p.walkT += dt;
    if (dx !== 0) p.facing = dx > 0 ? 1 : -1;
  } else {
    p.moving = false;
  }
  let nx = p.x + dx * PLAYER_SPEED * dt;
  let ny = p.y + dy * PLAYER_SPEED * dt;
  nx = Math.max(48, Math.min(WORLD.w - 48, nx));
  ny = Math.max(48, Math.min(WORLD.h - 48, ny));
  // walls block the player (simple circle push-out)
  for (const b of s.buildings) {
    if (b.type !== 'wall') continue;
    const hw = 30;
    const hh = 16;
    if (Math.abs(nx - b.x) < hw + 14 && Math.abs(ny - b.y) < hh + 14) {
      const px = hw + 14 - Math.abs(nx - b.x);
      const py = hh + 14 - Math.abs(ny - b.y);
      if (px < py) nx = b.x + (nx < b.x ? -1 : 1) * (hw + 14);
      else ny = b.y + (ny < b.y ? -1 : 1) * (hh + 14);
    }
  }
  p.x = nx;
  p.y = ny;

  // ---- gathering (hold E near a node) ----
  const node = nearestNode(s, p.x, p.y, GATHER_RANGE);
  if (input.gatherHeld && node) {
    if (p.gatherNode !== node) { p.gatherNode = node; p.gatherT = 0; }
    p.gatherT += dt * p.axe;
    if (s.rng() < dt * 6) burst(s, node.x, node.y - 10, '#ffe9a8', 1);
    if (p.gatherT >= GATHER_TIME) {
      p.gatherT = 0;
      p.gatherNode = null;
      const def = GATHERABLES[node.type];
      const got = def.yield;
      const room = s.carryCap - (s.inv[node.type] || 0);
      const take = Math.max(0, Math.min(got, room));
      if (take > 0) {
        s.inv[node.type] += take;
        s.stats.gathered[node.type] = (s.stats.gathered[node.type] || 0) + take;
        s.stats.gatheredTotal += take;
        addFloater(s, node.x, node.y - 36, `+${take} ${def.label}`, '#ffe9a8');
        sfx.gather();
        checkQuests(s);
        checkMedals(s);
      } else {
        addToast(s, 'Carrying as much as you can — build a storage chest!');
      }
      node.hitsLeft -= 1;
      if (node.hitsLeft <= 0) {
        node.regrow = 55 + s.rng() * 20;
        burst(s, node.x, node.y, '#c9f2c7', 8);
      } else {
        sfx.chop();
      }
    }
  } else {
    p.gatherNode = null;
    p.gatherT = 0;
  }

  // node regrowth
  for (const n of s.nodes) {
    if (n.hitsLeft <= 0 && n.regrow > 0) {
      n.regrow -= dt;
      if (n.regrow <= 0) n.hitsLeft = GATHERABLES[n.type].hits;
    }
  }

  // ---- lantern swing ----
  if (p.swingCd > 0) p.swingCd -= dt;
  if (p.swingT > 0) p.swingT -= dt;
  if (input.swing && p.swingCd <= 0 && p.swingT <= 0) {
    p.swingT = 0.22;
    p.swingCd = SWING_COOLDOWN;
    sfx.swing();
    const cxp = p.x + p.facing * 46;
    for (let i = s.shades.length - 1; i >= 0; i -= 1) {
      const sh = s.shades[i];
      if (Math.hypot(sh.x - cxp, sh.y - p.y) < SWING_RANGE) {
        sh.hp -= 1;
        burst(s, sh.x, sh.y, '#ffe9a8', 8);
        if (sh.hp <= 0) banishShade(s, i);
        else addFloater(s, sh.x, sh.y - 20, 'Hit!', '#fff');
      }
    }
  }

  // ---- hunger / warmth / health ----
  // A keeper at 0 hp is done, however they got there (a debug damage call
  // sets hp between steps; the drains below would otherwise regen them).
  if (p.hp <= 0) {
    p.hp = 0;
    s.over = true;
    stopCrackle();
    sfx.lose();
    return;
  }
  p.hunger = Math.max(0, p.hunger - HUNGER_DRAIN * dt);
  const night = s.phase === PHASE_NIGHT;
  const nearLight = nearestLightDist(s) < 0;
  if (night) {
    p.warmth = Math.max(0, p.warmth - (nearLight ? 0 : 2.2) * dt);
    if (!nearLight) p.hp -= COLD_DRAIN * dt;
    else p.warmth = Math.min(100, p.warmth + 6 * dt);
  } else {
    p.warmth = Math.min(100, p.warmth + 4 * dt);
  }
  if (p.hunger <= 0) p.hp -= STARVE_DRAIN * dt;
  else if (!night && p.hunger > 50) p.hp = Math.min(100, p.hp + DAY_REGEN * dt);
  if (p.hurtT > 0) p.hurtT -= dt;
  if (p.hp <= 0) {
    p.hp = 0;
    s.over = true;
    stopCrackle();
    sfx.lose();
    return;
  }

  // ---- shades ----
  for (let i = s.shades.length - 1; i >= 0; i -= 1) {
    const sh = s.shades[i];
    sh.wob += dt * 3;
    if (!night && s.phase !== PHASE_DUSK) {
      // daylight burns shades away
      sh.burnT += dt;
      burst(s, sh.x, sh.y, '#ffb347', 1);
      if (sh.burnT > 1.2) { banishShade(s, i); continue; }
    }
    // chase the player, or the fire pit if it is closer
    let tx = p.x;
    let ty = p.y;
    const fire = nearestBuilding(s, sh.x, sh.y, 'fire', 9999);
    if (fire && Math.hypot(fire.x - sh.x, fire.y - sh.y) < Math.hypot(p.x - sh.x, p.y - sh.y)) {
      tx = fire.x;
      ty = fire.y;
    }
    const d = Math.hypot(tx - sh.x, ty - sh.y) || 1;
    let vx = ((tx - sh.x) / d) * sh.speed;
    let vy = ((ty - sh.y) / d) * sh.speed;
    // wobble so they do not march in a straight line
    vx += Math.cos(sh.wob) * 12;
    vy += Math.sin(sh.wob) * 12;
    let sx = sh.x + vx * dt;
    let sy = sh.y + vy * dt;
    // walls block shades
    for (const b of s.buildings) {
      if (b.type !== 'wall') continue;
      if (Math.abs(sx - b.x) < 30 + 12 && Math.abs(sy - b.y) < 16 + 12) {
        const px = 42 - Math.abs(sx - b.x);
        const py = 28 - Math.abs(sy - b.y);
        if (px < py) sx = b.x + (sx < b.x ? -1 : 1) * 42;
        else sy = b.y + (sy < b.y ? -1 : 1) * 28;
      }
    }
    sh.x = Math.max(40, Math.min(WORLD.w - 40, sx));
    sh.y = Math.max(40, Math.min(WORLD.h - 40, sy));
    // spikes hurt shades that cross them
    for (const b of s.buildings) {
      if (b.type === 'spike' && Math.hypot(b.x - sh.x, b.y - sh.y) < 34) {
        sh.hp -= 1;
        burst(s, sh.x, sh.y, '#ff6b6b', 6);
        if (sh.hp <= 0) { banishShade(s, i); break; }
        sh.x += (sh.x - b.x) * 0.4;
        sh.y += (sh.y - b.y) * 0.4;
      }
    }
    if (i >= s.shades.length || s.shades[i] !== sh) continue;
    // attack the player
    if (sh.hitCd > 0) sh.hitCd -= dt;
    if (Math.hypot(p.x - sh.x, p.y - sh.y) < 34 && sh.hitCd <= 0) {
      sh.hitCd = 1.1;
      p.hp -= sh.fast ? HOWLER_HIT : SHADE_HIT;
      p.hurtT = 0.5;
      s.shake = 0.35;
      burst(s, p.x, p.y, '#ff6b6b', 8);
      sfx.hurt();
      if (p.hp <= 0) {
        p.hp = 0;
        s.over = true;
        stopCrackle();
        sfx.lose();
        return;
      }
    }
  }

  // ---- particles / floaters / toasts / banner ----
  for (let i = s.particles.length - 1; i >= 0; i -= 1) {
    const pt = s.particles[i];
    pt.t += dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy -= 12 * dt;
    if (pt.t >= pt.life) s.particles.splice(i, 1);
  }
  for (let i = s.floaters.length - 1; i >= 0; i -= 1) {
    s.floaters[i].t += dt;
    s.floaters[i].y -= 26 * dt;
    if (s.floaters[i].t > 1.1) s.floaters.splice(i, 1);
  }
  for (let i = s.toasts.length - 1; i >= 0; i -= 1) {
    s.toasts[i].t += dt;
    if (s.toasts[i].t > 4) s.toasts.splice(i, 1);
  }
  if (s.banner) {
    s.banner.t += dt;
    if (s.banner.t > s.banner.dur) s.banner = null;
  }
  if (s.shake > 0) s.shake -= dt;
  for (const b of s.buildings) b.t += dt;

  // ambient ember motes drifting up from fires
  if (s.rng() < dt * 6) {
    const fire = s.buildings.find((b) => b.type === 'fire');
    if (fire) {
      s.particles.push({
        x: fire.x + (s.rng() - 0.5) * 30, y: fire.y - 10,
        vx: (s.rng() - 0.5) * 8, vy: -24 - s.rng() * 20,
        t: 0, life: 1.4, color: s.rng() < 0.5 ? '#ff9a3c' : '#ffd27a', r: 2,
      });
    }
  }
}

/** Clock text for the HUD: "DAY 1 · 14:32" style, 24h across one cycle. */
export function clockText(s) {
  const t = s.time % CYCLE;
  const mins = Math.floor((t / CYCLE) * 24 * 60);
  const hh = String(Math.floor(mins / 60)).padStart(2, '0');
  const mm = String(mins % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function scoreOf(s) {
  return computeScore(s);
}
