// EMBERFALL: Last Lightkeeper — entry point. Owns the game loop, the screen
// state machine (title / play / pause / win / over), the build-menu UI state
// and the ?shot= staging mode. The simulation itself lives in world.js.

import { BUILDABLES, BUILD_KEYS, STEP, VIEW } from './config.js';
import { createWorld, eatBerry, stepWorld, tryBuild, tryUpgrade } from './world.js';
import { SCREEN_OVER, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, render } from './render.js';
import { createInput, endFrame, wasPressed } from './input.js';
import { stageShot } from './shots.js';
import { sfx, setSilent, stopCrackle, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.w;
canvas.height = VIEW.h;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '1') || 1;

const input = createInput(canvas);

let state;
let screen;
let ui;
let best = 0;
try {
  best = Number(window.localStorage.getItem('emberfall-best') || '0') || 0;
} catch {
  best = 0;
}

function freshUI() {
  return {
    buildMenu: false,
    selected: -1,
    showStats: false,
    best,
    mouse: input.mouse,
  };
}

function newGame() {
  state = createWorld(seed);
  screen = SCREEN_PLAY;
  ui = freshUI();
  stopCrackle();
}

function toWorld(sx, sy) {
  const p = state.player;
  const camX = Math.max(0, Math.min(1800 - VIEW.w, p.x - VIEW.w / 2));
  const camY = Math.max(0, Math.min(1200 - VIEW.h, p.y - VIEW.h / 2));
  return { x: sx + camX, y: sy + camY };
}

/** Handle one click: hotbar slots, build-menu rows, or world placement. */
function handleClick() {
  if (screen !== SCREEN_PLAY) return;
  const mx = input.mouse.x;
  const my = input.mouse.y;
  // Hotbar (bottom centre): click a slot to select that building.
  const slot = 108;
  const total = BUILDABLES.length * slot + (BUILDABLES.length - 1) * 8;
  const x0 = (VIEW.w - total) / 2;
  const hy = VIEW.h - 108;
  if (my >= hy && my <= hy + 92 && mx >= x0 && mx <= x0 + total) {
    const i = Math.floor((mx - x0) / (slot + 8));
    if (i >= 0 && i < BUILDABLES.length) {
      ui.buildMenu = true;
      ui.selected = i;
      sfx.click();
      return;
    }
  }
  // Build menu rows (bottom left when open).
  if (ui.buildMenu) {
    const bx = 14;
    const by = VIEW.h - 262;
    if (mx >= bx - 4 && mx <= bx + 326 && my >= by - 6 && my <= by + 134) {
      const i = Math.floor((my - (by + 24)) / 15);
      if (i >= 0 && i < BUILDABLES.length) {
        ui.selected = i;
        sfx.click();
      }
      return;
    }
  }
  // World: place the selected building, or swing the lantern.
  if (ui.buildMenu && ui.selected >= 0) {
    const w = toWorld(mx, my);
    const def = BUILDABLES[ui.selected];
    const err = tryBuild(state, def.key, Math.round(w.x / 20) * 20, Math.round(w.y / 20) * 20);
    if (err) {
      state.toasts.push({ text: err, t: 0 });
    }
    return;
  }
  // Otherwise a click is a lantern swing.
  input.swingQueued = true;
}

function frame(dt) {
  // ---- global keys ----
  if (wasPressed(input, 'm')) {
    const muted = toggleMute();
    state.toasts.push({ text: muted ? 'Sound muted' : 'Sound on', t: 0 });
  }
  if (wasPressed(input, 'r') && screen !== SCREEN_TITLE) {
    newGame();
    return;
  }

  if (screen === SCREEN_TITLE) {
    state.time += dt; // keep the backdrop alive
    if (wasPressed(input, 'enter') || input.clicked) {
      newGame();
      sfx.chime();
    }
    render(ctx, state, screen, ui);
    return;
  }

  if (screen === SCREEN_PLAY) {
    if (wasPressed(input, 'escape') || wasPressed(input, 'p')) {
      screen = SCREEN_PAUSE;
      render(ctx, state, screen, ui);
      return;
    }
    if (wasPressed(input, 'b')) {
      ui.buildMenu = !ui.buildMenu;
      if (ui.buildMenu && ui.selected < 0) ui.selected = 0;
      sfx.click();
    }
    for (let i = 0; i < BUILD_KEYS.length; i += 1) {
      if (wasPressed(input, BUILD_KEYS[i])) {
        ui.buildMenu = true;
        ui.selected = i;
        sfx.click();
      }
    }
    if (wasPressed(input, 'f')) eatBerry(state);
    if (wasPressed(input, 'u')) tryUpgrade(state);
    if (wasPressed(input, ' ')) input.swingQueued = true;
    if (input.clicked) handleClick();
    if (wasPressed(input, 'tab')) ui.showStats = !ui.showStats;

    const sim = {
      keys: input.keys,
      gatherHeld: input.keys.has('e'),
      swing: input.swingQueued || (input.keys.has(' ') && state.player.swingCd <= 0),
      click: input.clicked,
    };
    stepWorld(state, sim, dt);

    if (state.over) {
      screen = SCREEN_OVER;
      const sc = state.stats.gatheredTotal * 2 + state.stats.banished * 25 + state.stats.built * 30 + state.stats.questsDone * 50 + state.stats.nightsSurvived * 100;
      if (sc > best) {
        best = sc;
        try { window.localStorage.setItem('emberfall-best', String(best)); } catch { /* private mode */ }
      }
      ui.best = best;
    } else if (state.won && !state.winShown) {
      state.winShown = true;
      screen = SCREEN_WIN;
    }
    render(ctx, state, screen, ui);
    return;
  }

  if (screen === SCREEN_PAUSE) {
    if (wasPressed(input, 'escape') || wasPressed(input, 'p') || wasPressed(input, 'enter')) {
      screen = SCREEN_PLAY;
    }
    render(ctx, state, screen, ui);
    return;
  }

  // WIN / OVER screens: Enter or R restarts (R handled above), click restarts too.
  if (screen === SCREEN_WIN || screen === SCREEN_OVER) {
    if (wasPressed(input, 'enter') || input.clicked) newGame();
    render(ctx, state, screen, ui);
  }
}

// ---------- boot ----------

if (shotName) {
  // Screenshot mode: stage a fixed scene and render one frame. The game
  // never starts its loop here — the shot IS the render.
  setSilent(true);
  const staged = stageShot(shotName, seed);
  state = staged.state;
  screen = staged.screen;
  ui = staged.ui;
  ui.best = best;
  render(ctx, state, screen, ui);
  window.__emberfallShot = { done: true, state };
} else {
  state = createWorld(seed);
  screen = SCREEN_TITLE;
  ui = freshUI();
  let last = performance.now();
  let acc = 0;
  function loop(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    let guard = 0;
    while (acc >= STEP && guard < 8) {
      frame(STEP);
      // Consume edge-triggered input once per simulated step, right here:
      // clearing it once per animation frame instead would drop about half
      // of all key presses (a step runs only every other frame at 60 fps),
      // and clearing it never would let one press toggle pause twice.
      endFrame(input);
      acc -= STEP;
      guard += 1;
    }
    if (acc >= STEP) acc = 0;
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

// Exposed for the play-test driver: read-only snapshots of live state, plus
// two tiny debug controls the play-test uses to force night / game over
// (they are not part of the game UI and nothing in the game calls them).
window.__emberfall = {
  get state() { return state; },
  get screen() { return screen; },
  newGame,
  debug: {
    setTime(t) { state.time = t; },
    damage(n) { state.player.hp = Math.max(0, state.player.hp - n); },
  },
};
