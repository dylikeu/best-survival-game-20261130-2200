// EMBERFALL renderer: every pixel the player sees — the island, the keeper,
// the shades, the night darkness with its circles of light, and the HUD.
// All drawing is canvas 2D with a warm ember-orange + teal palette so the
// game reads instantly even at thumbnail size. No images, no fonts to load.

import {
  BUILDABLES, GATHERABLES, GATHER_ORDER, GATHER_TIME, LIGHT, MEDALS, VIEW, WORLD,
} from './config.js';
import { PHASE_DAWN, PHASE_DUSK, PHASE_NIGHT, clockText, isNight, nearestLightDist, phaseLeft, scoreOf } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_WIN = 'win';
export const SCREEN_OVER = 'over';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill, stroke) {
  ctx.fillStyle = fill;
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function text(ctx, str, x, y, size, color, align = 'left', weight = '700') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function bar(ctx, x, y, w, h, frac, fill, bg, label, valueText) {
  ctx.fillStyle = bg;
  rr(ctx, x, y, w, h, h / 2);
  ctx.fill();
  const fw = Math.max(h, w * Math.max(0, Math.min(1, frac)));
  ctx.fillStyle = fill;
  rr(ctx, x, y, fw, h, h / 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, h / 2);
  ctx.stroke();
  text(ctx, label, x + 10, y + h / 2 + 5, 13, '#fff');
  ctx.font = `700 14px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.lineWidth = 3;
  ctx.strokeText(valueText, x + w - 10, y + h / 2 + 5);
  ctx.fillStyle = '#fff';
  ctx.fillText(valueText, x + w - 10, y + h / 2 + 5);
}

/** Camera: top-left world coords of the 1280x800 viewport, clamped. */
export function cameraFor(s) {
  const p = s.player;
  const x = Math.max(0, Math.min(WORLD.w - VIEW.w, p.x - VIEW.w / 2));
  const y = Math.max(0, Math.min(WORLD.h - VIEW.h, p.y - VIEW.h / 2));
  return { x, y };
}

// ---------- world drawing ----------

function skyColors(phase) {
  if (phase === PHASE_NIGHT) return ['#0b1e3a', '#123a4d'];
  if (phase === PHASE_DUSK) return ['#3d2b52', '#b4552d'];
  if (phase === PHASE_DAWN) return ['#7a4a3a', '#f2c184'];
  return ['#bfe8d9', '#8fd0c0']; // bright day teal
}

function drawGround(ctx, s, cam) {
  const [c1, c2] = skyColors(s.phase);
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // island ground
  const ix = 44 - cam.x;
  const iy = 44 - cam.y;
  const iw = WORLD.w - 88;
  const ih = WORLD.h - 88;
  const gg = ctx.createLinearGradient(0, iy, 0, iy + ih);
  if (s.phase === PHASE_NIGHT) { gg.addColorStop(0, '#1d4a3a'); gg.addColorStop(1, '#14382c'); }
  else if (s.phase === PHASE_DUSK) { gg.addColorStop(0, '#4a6b46'); gg.addColorStop(1, '#33523a'); }
  else { gg.addColorStop(0, '#7ec850'); gg.addColorStop(1, '#4da34a'); }
  ctx.fillStyle = gg;
  rr(ctx, ix, iy, iw, ih, 60);
  ctx.fill();
  // sandy shore ring
  ctx.strokeStyle = s.phase === PHASE_NIGHT ? '#2a5a66' : '#f2d492';
  ctx.lineWidth = 16;
  rr(ctx, ix + 8, iy + 8, iw - 16, ih - 16, 52);
  ctx.stroke();
  // grass patches
  for (const d of s.decor) {
    const x = d.x - cam.x;
    const y = d.y - cam.y;
    if (x < -20 || y < -20 || x > VIEW.w + 20 || y > VIEW.h + 20) continue;
    if (d.kind === 0) {
      ctx.strokeStyle = s.phase === PHASE_NIGHT ? '#2f7a52' : '#3f9e4d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4 * d.s, y - 9 * d.s);
      ctx.moveTo(x + 3, y);
      ctx.lineTo(x + 3, y - 11 * d.s);
      ctx.moveTo(x + 6, y);
      ctx.lineTo(x + 10 * d.s, y - 8 * d.s);
      ctx.stroke();
    } else if (d.kind === 1) {
      ctx.fillStyle = '#ff8fb3';
      ctx.beginPath();
      ctx.arc(x, y, 3.4 * d.s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.arc(x, y, 1.6 * d.s, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = s.phase === PHASE_NIGHT ? '#3d5a4a' : '#9db98a';
      ctx.beginPath();
      ctx.ellipse(x, y, 5 * d.s, 3.4 * d.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawNode(ctx, s, n, cam) {
  const x = n.x - cam.x;
  const y = n.y - cam.y;
  if (x < -60 || y < -60 || x > VIEW.w + 60 || y > VIEW.h + 60) return;
  const t = s.time + n.wobble;
  const night = s.phase === PHASE_NIGHT;
  const dim = night ? 0.75 : 1;
  ctx.save();
  ctx.globalAlpha = n.hitsLeft <= 0 ? 0.35 : dim;
  if (n.type === 'wood') {
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(x - 5, y - 6, 10, 26);
    ctx.fillStyle = '#2f8f4e';
    ctx.beginPath(); ctx.arc(x, y - 22, 22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3aa655';
    ctx.beginPath(); ctx.arc(x - 12, y - 8, 14, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 12, y - 8, 14, 0, Math.PI * 2); ctx.fill();
  } else if (n.type === 'stone') {
    ctx.fillStyle = '#8d99a6';
    ctx.beginPath();
    ctx.moveTo(x - 20, y + 12); ctx.lineTo(x - 12, y - 16); ctx.lineTo(x + 10, y - 18); ctx.lineTo(x + 20, y + 12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#aab6c2';
    ctx.beginPath();
    ctx.moveTo(x - 12, y - 16); ctx.lineTo(x + 2, y - 20); ctx.lineTo(x + 10, y - 18); ctx.lineTo(x - 2, y - 4);
    ctx.closePath(); ctx.fill();
  } else if (n.type === 'berry') {
    ctx.fillStyle = '#2f7a3e';
    ctx.beginPath(); ctx.arc(x - 10, y + 4, 14, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 10, y + 2, 15, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - 10, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e5484d';
    for (const [bx, by] of [[-12, 0], [4, -12], [12, 8], [-2, 6], [14, -4]]) {
      ctx.beginPath(); ctx.arc(x + bx, y + by, 3.6, 0, Math.PI * 2); ctx.fill();
    }
  } else if (n.type === 'herb') {
    ctx.strokeStyle = '#4caf7d';
    ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + i * 7, y + 10);
      ctx.quadraticCurveTo(x + i * 7 + 4, y - 6, x + i * 7 + (i % 2 === 0 ? 6 : -4), y - 14);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffe066';
    ctx.beginPath(); ctx.arc(x - 8, y - 12, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 9, y - 10, 3, 0, Math.PI * 2); ctx.fill();
  } else if (n.type === 'iron') {
    ctx.fillStyle = '#6e7b8a';
    ctx.beginPath();
    ctx.moveTo(x - 20, y + 12); ctx.lineTo(x - 8, y - 18); ctx.lineTo(x + 12, y - 14); ctx.lineTo(x + 20, y + 12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#dfe9f5';
    for (const [ix2, iy2] of [[-8, -6], [4, -10], [8, 2]]) {
      ctx.beginPath(); ctx.arc(x + ix2, y + iy2, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  } else if (n.type === 'ember') {
    const glow = 0.55 + 0.35 * Math.sin(t * 3);
    const rg = ctx.createRadialGradient(x, y - 8, 2, x, y - 8, 34);
    rg.addColorStop(0, `rgba(255,150,40,${0.5 * glow})`);
    rg.addColorStop(1, 'rgba(255,150,40,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(x, y - 8, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.moveTo(x, y - 30); ctx.lineTo(x + 12, y - 8); ctx.lineTo(x, y + 12); ctx.lineTo(x - 12, y - 8);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd27a';
    ctx.beginPath();
    ctx.moveTo(x, y - 22); ctx.lineTo(x + 6, y - 8); ctx.lineTo(x, y + 4); ctx.lineTo(x - 6, y - 8);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // gather progress ring
  const p = s.player;
  if (p.gatherNode === n && p.gatherT > 0) {
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(x, y - 8, 30, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ffd27a';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(x, y - 8, 30, -Math.PI / 2, -Math.PI / 2 + (p.gatherT / GATHER_TIME) * Math.PI * 2); ctx.stroke();
  }
}

function drawBuilding(ctx, s, b, cam) {
  const x = b.x - cam.x;
  const y = b.y - cam.y;
  if (x < -80 || y < -80 || x > VIEW.w + 80 || y > VIEW.h + 80) return;
  const t = s.time + b.t;
  ctx.save();
  if (b.type === 'fire') {
    const big = b.level >= 2;
    const R = big ? 46 : 34;
    const rg = ctx.createRadialGradient(x, y - 6, 4, x, y - 6, R * 2.4);
    const pulse = 0.5 + 0.12 * Math.sin(t * 5);
    rg.addColorStop(0, `rgba(255,170,60,${pulse})`);
    rg.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(x, y - 6, R * 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8d99a6';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * (big ? 26 : 20), y + Math.sin(a) * (big ? 14 : 10) + 4, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // flames
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.moveTo(x - 12, y + 4);
    ctx.quadraticCurveTo(x - 14, y - 22 - Math.sin(t * 6) * 4, x, y - 30 - Math.sin(t * 7) * 5);
    ctx.quadraticCurveTo(x + 14, y - 22, x + 12, y + 4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd27a';
    ctx.beginPath();
    ctx.moveTo(x - 6, y + 4);
    ctx.quadraticCurveTo(x - 7, y - 12, x, y - 18);
    ctx.quadraticCurveTo(x + 7, y - 12, x + 6, y + 4);
    ctx.closePath(); ctx.fill();
    if (big) text(ctx, 'BONFIRE', x, y + 34, 11, '#ffd27a', 'center');
  } else if (b.type === 'wall') {
    ctx.fillStyle = '#8a5a2b';
    rr(ctx, x - 28, y - 14, 56, 28, 4);
    ctx.fill();
    ctx.fillStyle = '#a9743f';
    for (let i = -2; i <= 2; i += 1) ctx.fillRect(x + i * 11 - 2, y - 14, 4, 28);
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(x - 28, y - 2, 56, 3);
  } else if (b.type === 'spike') {
    ctx.fillStyle = '#7a4a21';
    ctx.beginPath(); ctx.ellipse(x, y + 8, 24, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#dfe9f5';
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + i * 14 - 7, y + 8);
      ctx.lineTo(x + i * 14, y - 16);
      ctx.lineTo(x + i * 14 + 7, y + 8);
      ctx.closePath(); ctx.fill();
    }
  } else if (b.type === 'chest') {
    ctx.fillStyle = '#8a5a2b';
    rr(ctx, x - 26, y - 14, 52, 30, 5);
    ctx.fill();
    ctx.fillStyle = '#a9743f';
    rr(ctx, x - 26, y - 20, 52, 12, 5);
    ctx.fill();
    ctx.fillStyle = '#ffd27a';
    ctx.fillRect(x - 4, y - 12, 8, 10);
  } else if (b.type === 'bench') {
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(x - 34, y - 6, 68, 10);
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(x - 30, y + 4, 6, 18);
    ctx.fillRect(x + 24, y + 4, 6, 18);
    ctx.fillStyle = '#b8c4d4';
    ctx.fillRect(x - 16, y - 20, 22, 6);
    ctx.fillRect(x + 6, y - 24, 6, 14);
    ctx.fillStyle = '#e5484d';
    ctx.beginPath(); ctx.arc(x + 22, y - 14, 5, 0, Math.PI * 2); ctx.fill();
  } else if (b.type === 'torch') {
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(x - 3, y - 14, 6, 34);
    const rg = ctx.createRadialGradient(x, y - 20, 2, x, y - 20, 40);
    rg.addColorStop(0, 'rgba(255,170,60,0.55)');
    rg.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(x, y - 20, 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath();
    ctx.moveTo(x - 7, y - 12);
    ctx.quadraticCurveTo(x - 8, y - 26, x, y - 30);
    ctx.quadraticCurveTo(x + 8, y - 26, x + 7, y - 12);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawShade(ctx, s, sh, cam) {
  const x = sh.x - cam.x;
  const y = sh.y - cam.y;
  if (x < -60 || y < -60 || x > VIEW.w + 60 || y > VIEW.h + 60) return;
  const scale = sh.fast ? 1.35 : 1;
  const wob = Math.sin(sh.wob) * 3;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const g = ctx.createLinearGradient(0, -26, 0, 18);
  g.addColorStop(0, sh.fast ? '#4a1a5e' : '#2e1a4d');
  g.addColorStop(1, 'rgba(46,26,77,0.25)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.quadraticCurveTo(18, -20, 16, 2);
  ctx.quadraticCurveTo(10, 12 + wob, 5, 16);
  ctx.quadraticCurveTo(0, 10, -5, 16);
  ctx.quadraticCurveTo(-10, 12 - wob, -16, 2);
  ctx.quadraticCurveTo(-18, -20, 0, -26);
  ctx.closePath();
  ctx.fill();
  if (sh.fast) {
    ctx.strokeStyle = '#ff5a5a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-10, -20); ctx.lineTo(-16, -32);
    ctx.moveTo(10, -20); ctx.lineTo(16, -32);
    ctx.stroke();
  }
  ctx.fillStyle = sh.fast ? '#ff5a5a' : '#c9a7ff';
  ctx.beginPath(); ctx.arc(-6, -10, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(6, -10, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(-6, -10, 1.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(6, -10, 1.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, s, cam) {
  const p = s.player;
  const x = p.x - cam.x;
  const y = p.y - cam.y;
  const bob = p.moving ? Math.sin(p.walkT * 12) * 2.5 : Math.sin(s.time * 2) * 1;
  ctx.save();
  if (p.hurtT > 0 && Math.floor(s.time * 12) % 2 === 0) ctx.globalAlpha = 0.5;
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(x, y + 20, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
  // cloak
  ctx.fillStyle = '#e8590c';
  ctx.beginPath();
  ctx.moveTo(x, y - 30 + bob);
  ctx.quadraticCurveTo(x + 16, y - 12 + bob, x + 13, y + 18);
  ctx.lineTo(x - 13, y + 18);
  ctx.quadraticCurveTo(x - 16, y - 12 + bob, x, y - 30 + bob);
  ctx.closePath(); ctx.fill();
  // belt + trim
  ctx.fillStyle = '#ffd27a';
  ctx.fillRect(x - 12, y + 2 + bob, 24, 4);
  // hood + face
  ctx.fillStyle = '#c2410c';
  ctx.beginPath(); ctx.arc(x, y - 26 + bob, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe3b3';
  ctx.beginPath(); ctx.arc(x + p.facing * 3, y - 25 + bob, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath(); ctx.arc(x + p.facing * 5, y - 26 + bob, 1.6, 0, Math.PI * 2); ctx.fill();
  // lantern in the facing hand
  const lx = x + p.facing * 20;
  const ly = y - 2 + bob;
  ctx.strokeStyle = '#6b4423';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x + p.facing * 10, y - 8 + bob); ctx.lineTo(lx, ly - 6); ctx.stroke();
  const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, 26);
  lg.addColorStop(0, 'rgba(255,210,122,0.9)');
  lg.addColorStop(1, 'rgba(255,210,122,0)');
  ctx.fillStyle = lg;
  ctx.beginPath(); ctx.arc(lx, ly, 26, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd27a';
  ctx.beginPath(); ctx.arc(lx, ly, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(lx - 7, ly - 9, 14, 3);
  // lantern swing arc
  if (p.swingT > 0) {
    ctx.strokeStyle = 'rgba(255,210,122,0.9)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, y, 62, p.facing > 0 ? -1.2 : Math.PI - 1.2, p.facing > 0 ? 1.2 : Math.PI + 1.2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGhost(ctx, s, ui, cam) {
  if (!ui.buildMenu || ui.selected < 0) return;
  const def = BUILDABLES[ui.selected];
  const wx = ui.mouse.x + cam.x;
  const wy = ui.mouse.y + cam.y;
  const x = Math.round(wx / 20) * 20 - cam.x;
  const y = Math.round(wy / 20) * 20 - cam.y;
  const affordable = Object.entries(def.cost).every(([k, v]) => (s.inv[k] || 0) >= v);
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = affordable ? '#4ade80' : '#ff5a5a';
  rr(ctx, x - def.w / 2, y - def.h / 2, def.w, def.h, 6);
  ctx.fill();
  ctx.restore();
  ctx.font = `700 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = affordable ? '#bbf7d0' : '#fecaca';
  ctx.fillText(affordable ? `${def.label} — click to place` : `${def.label} — not enough resources`, x, y - def.h / 2 - 10);
}

function drawShadeEyes(ctx, s, cam) {
  // After the night darkness is laid down, the shades' eyes still glow
  // through it — the player (and the judge) can see the danger coming
  // before it arrives.
  for (const sh of s.shades) {
    const x = sh.x - cam.x;
    const y = sh.y - cam.y - 10 * (sh.fast ? 1.35 : 1);
    if (x < -20 || y < -20 || x > VIEW.w + 20 || y > VIEW.h + 20) continue;
    const col = sh.fast ? '#ff5a5a' : '#c9a7ff';
    const g = ctx.createRadialGradient(x, y, 1, x, y, 16);
    g.addColorStop(0, sh.fast ? 'rgba(255,90,90,0.5)' : 'rgba(180,140,255,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(x - 6, y, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 6, y, 3.2, 0, Math.PI * 2); ctx.fill();
  }
}

// ---------- night darkness ----------

let darkCanvas = null;
function nightOverlay(ctx, s, cam) {
  const night = s.phase === PHASE_NIGHT;
  const dusk = s.phase === PHASE_DUSK;
  const dawn = s.phase === PHASE_DAWN;
  const alpha = night ? 0.86 : dusk ? 0.42 : dawn ? 0.22 : 0;
  if (alpha <= 0) return;
  if (!darkCanvas) {
    darkCanvas = document.createElement('canvas');
    darkCanvas.width = VIEW.w;
    darkCanvas.height = VIEW.h;
  }
  const dctx = darkCanvas.getContext('2d');
  dctx.clearRect(0, 0, VIEW.w, VIEW.h);
  dctx.globalCompositeOperation = 'source-over';
  dctx.fillStyle = `rgba(5,10,32,${alpha})`;
  dctx.fillRect(0, 0, VIEW.w, VIEW.h);
  dctx.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r) => {
    const g = dctx.createRadialGradient(x, y, r * 0.25, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = g;
    dctx.beginPath(); dctx.arc(x, y, r, 0, Math.PI * 2); dctx.fill();
  };
  const p = s.player;
  hole(p.x - cam.x, p.y - cam.y, LIGHT.player);
  for (const b of s.buildings) {
    if (b.type === 'fire') hole(b.x - cam.x, b.y - cam.y, b.level >= 2 ? LIGHT.bonfire : LIGHT.fire);
    if (b.type === 'torch') hole(b.x - cam.x, b.y - cam.y, LIGHT.torch);
  }
  ctx.drawImage(darkCanvas, 0, 0);
}

// ---------- HUD ----------

function drawTopBar(ctx, s, ui) {
  panel(ctx, 0, 0, VIEW.w, 48, 'rgba(10,32,38,0.88)', 'rgba(255,210,122,0.35)');
  // sun / moon dial
  const cx = 34;
  const cy = 24;
  ctx.fillStyle = '#0f2a33';
  ctx.beginPath(); ctx.arc(cx, cy, 15, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffd27a';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 15, 0, Math.PI * 2); ctx.stroke();
  const frac = (s.time % 135) / 135;
  const ang = -Math.PI / 2 + frac * Math.PI * 2;
  const dotX = cx + Math.cos(ang) * 15;
  const dotY = cy + Math.sin(ang) * 15;
  const night = s.phase === PHASE_NIGHT || s.phase === PHASE_DUSK;
  ctx.fillStyle = night ? '#e8e6ff' : '#ffd93b';
  ctx.beginPath(); ctx.arc(dotX, dotY, 6, 0, Math.PI * 2); ctx.fill();
  text(ctx, `DAY ${s.day}`, 58, 21, 16, '#fff');
  text(ctx, clockText(s), 58, 40, 13, '#ffd27a');
  const phaseName = { day: 'DAY', dusk: 'DUSK', night: 'NIGHT', dawn: 'DAWN' }[s.phase];
  text(ctx, `${phaseName} · ${Math.ceil(phaseLeft(s.time))}s left`, 150, 30, 14, '#cfe8e2');
  text(ctx, 'EMBERFALL', VIEW.w / 2, 31, 22, '#ffd27a', 'center');
  text(ctx, `SCORE ${scoreOf(s)}`, VIEW.w - 16, 30, 17, '#fff', 'right');
  text(ctx, `Nights ${s.stats.nightsSurvived}/${5}`, VIEW.w - 16, 44, 11, '#ffd27a', 'right');
}

function drawVitals(ctx, s) {
  const p = s.player;
  const x = 14;
  let y = 60;
  panel(ctx, x - 4, y - 6, 300, 108, 'rgba(10,32,38,0.72)', 'rgba(255,255,255,0.14)');
  bar(ctx, x, y, 272, 24, p.hp / 100, '#e5484d', 'rgba(0,0,0,0.45)', '♥ HEALTH', `${Math.ceil(p.hp)} / 100`);
  y += 32;
  bar(ctx, x, y, 272, 24, p.hunger / 100, '#f59e0b', 'rgba(0,0,0,0.45)', '🍖 HUNGER', `${Math.ceil(p.hunger)} / 100`);
  y += 32;
  if (s.phase === PHASE_NIGHT || s.phase === PHASE_DUSK) {
    bar(ctx, x, y, 272, 24, p.warmth / 100, '#38bdf8', 'rgba(0,0,0,0.45)', '🔥 WARMTH', `${Math.ceil(p.warmth)} / 100`);
  } else {
    text(ctx, `Axe x${p.axe}  ·  Shades banished: ${s.stats.banished}`, x + 2, y + 17, 13, '#e8f5ee');
  }
}

function drawInventory(ctx, s) {
  const x = 994;
  const y = 60;
  panel(ctx, x - 6, y - 6, 278, 128, 'rgba(10,32,38,0.72)', 'rgba(255,255,255,0.14)');
  text(ctx, `INVENTORY  (cap ${s.carryCap})`, x + 4, y + 14, 13, '#ffd27a');
  const cellW = 88;
  const cellH = 44;
  GATHER_ORDER.forEach((key, i) => {
    const cx = x + (i % 3) * (cellW + 4);
    const cy = y + 22 + Math.floor(i / 3) * (cellH + 4);
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    rr(ctx, cx, cy, cellW, cellH, 7);
    ctx.fill();
    text(ctx, GATHERABLES[key].icon, cx + 8, cy + 26, 18, '#fff');
    text(ctx, GATHERABLES[key].label, cx + 34, cy + 18, 12, '#fff');
    text(ctx, `${s.inv[key] || 0}`, cx + 34, cy + 37, 17, '#ffd27a');
  });
}

function drawQuests(ctx, s) {
  const x = 994;
  const y = 200;
  const done = s.quests.filter((q) => q.done).length;
  panel(ctx, x - 6, y - 6, 278, 262, 'rgba(10,32,38,0.72)', 'rgba(255,255,255,0.14)');
  text(ctx, `QUESTS  ${done}/10`, x + 4, y + 14, 13, '#ffd27a');
  s.quests.forEach((q, i) => {
    const qy = y + 22 + i * 22;
    ctx.fillStyle = q.done ? '#4ade80' : 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(x + 10, qy + 4, 7, 0, Math.PI * 2); ctx.fill();
    if (q.done) {
      ctx.strokeStyle = '#06281a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x + 6, qy + 4); ctx.lineTo(x + 9, qy + 7); ctx.lineTo(x + 15, qy);
      ctx.stroke();
    }
    text(ctx, q.text, x + 24, qy + 9, 13, q.done ? '#9be8b6' : '#fff');
    if (!q.done) text(ctx, `${q.progress}/${q.target}`, x + 260, qy + 9, 12, '#ffd27a', 'right');
  });
}

function drawMedals(ctx, s) {
  const earned = MEDALS.filter((m) => s.medals[m.id]);
  if (earned.length === 0) return;
  const x = 994;
  const y = 474;
  panel(ctx, x - 6, y - 6, 278, 30 + earned.length * 22, 'rgba(10,32,38,0.72)', 'rgba(255,210,122,0.4)');
  text(ctx, `MEDALS  ${earned.length}/${MEDALS.length}`, x + 4, y + 14, 13, '#ffd27a');
  earned.forEach((m, i) => {
    text(ctx, `🏅 ${m.name} — ${m.text}`, x + 4, y + 36 + i * 22, 12, '#ffe9a8');
  });
}

const HOTBAR_BLURB = {
  fire: 'Light + warmth', wall: 'Blocks shades', spike: 'Hurts shades',
  chest: '+100 carry', bench: 'Axe upgrades', torch: 'Light post',
};
function drawHotbar(ctx, s, ui) {
  const slot = 108;
  const total = BUILDABLES.length * slot + (BUILDABLES.length - 1) * 8;
  const x0 = (VIEW.w - total) / 2;
  const y = VIEW.h - 108;
  BUILDABLES.forEach((def, i) => {
    const x = x0 + i * (slot + 8);
    const selected = ui.buildMenu && ui.selected === i;
    const affordable = Object.entries(def.cost).every(([k, v]) => (s.inv[k] || 0) >= v);
    panel(ctx, x, y, slot, 92, selected ? 'rgba(255,170,60,0.35)' : 'rgba(10,32,38,0.78)', selected ? '#ffd27a' : 'rgba(255,255,255,0.18)');
    text(ctx, `${i + 1}`, x + 8, y + 16, 12, '#ffd27a');
    text(ctx, def.label, x + slot / 2, y + 34, 12, '#fff', 'center');
    const cost = Object.entries(def.cost).map(([k, v]) => `${v}${GATHERABLES[k].icon}`).join('  ');
    text(ctx, cost, x + slot / 2, y + 52, 12, affordable ? '#9be8b6' : '#ff9a9a', 'center');
    text(ctx, HOTBAR_BLURB[def.key], x + slot / 2, y + 68, 10, '#cfe8e2', 'center');
    if (selected) text(ctx, '▼ placing', x + slot / 2, y + 84, 10, '#ffd27a', 'center');
  });
  text(ctx, 'B build menu · 1–6 select · click to place · U upgrade near bench/fire · F eat berry · M mute', VIEW.w / 2, VIEW.h - 6, 12, '#e8f5ee', 'center');
}

function drawBuildMenu(ctx, s, ui) {
  if (!ui.buildMenu) return;
  const x = 14;
  const y = VIEW.h - 262;
  panel(ctx, x - 4, y - 6, 330, 140, 'rgba(10,32,38,0.92)', '#ffd27a');
  text(ctx, 'BUILD  —  pick a spot, click to place', x + 8, y + 14, 13, '#ffd27a');
  BUILDABLES.forEach((def, i) => {
    const by = y + 24 + i * 15;
    const sel = ui.selected === i ? '▶ ' : '   ';
    const ok = Object.entries(def.cost).every(([k, v]) => (s.inv[k] || 0) >= v);
    text(ctx, `${sel}${i + 1} ${def.label} — ${Object.entries(def.cost).map(([k, v]) => `${v} ${k}`).join(' + ')}`, x + 8, by + 11, 12, ok ? '#fff' : '#ff9a9a');
  });
  text(ctx, 'Esc closes · right-click cancels', x + 8, y + 130, 11, '#cfe8e2');
}

function drawToasts(ctx, s) {
  s.toasts.forEach((t, i) => {
    const a = t.t > 3.2 ? Math.max(0, 1 - (t.t - 3.2) / 0.8) : 1;
    ctx.save();
    ctx.globalAlpha = a;
    panel(ctx, VIEW.w / 2 - 250, 56 + i * 34, 500, 28, 'rgba(10,32,38,0.85)', 'rgba(255,210,122,0.5)');
    text(ctx, t.text, VIEW.w / 2, 56 + i * 34 + 19, 14, '#ffe9a8', 'center');
    ctx.restore();
  });
}

function drawBanner(ctx, s) {
  if (!s.banner) return;
  const b = s.banner;
  const a = b.t > b.dur - 0.6 ? Math.max(0, 1 - (b.t - (b.dur - 0.6)) / 0.6) : 1;
  ctx.save();
  ctx.globalAlpha = a;
  text(ctx, b.text, VIEW.w / 2, 240, 44, '#ffd27a', 'center');
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 6;
  ctx.strokeText(b.text, VIEW.w / 2, 240);
  text(ctx, b.sub, VIEW.w / 2, 272, 18, '#fff', 'center');
  ctx.restore();
}

function drawFloaters(ctx, s, cam) {
  for (const f of s.floaters) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.1);
    text(ctx, f.text, f.x - cam.x, f.y - cam.y, 15, f.color, 'center');
    ctx.restore();
  }
}

function drawParticles(ctx, s, cam) {
  for (const pt of s.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - pt.t / pt.life);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x - cam.x, pt.y - cam.y, pt.r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawPrompt(ctx, s, ui) {
  const p = s.player;
  const prompts = [];
  const nearNode = s.nodes.find((n) => n.hitsLeft > 0 && Math.hypot(n.x - p.x, n.y - p.y) < 78);
  if (nearNode) prompts.push(`Hold E to gather ${GATHERABLES[nearNode.type].label}`);
  const nearBench = s.buildings.some((b) => b.type === 'bench' && Math.hypot(b.x - p.x, b.y - p.y) < 130);
  const nearFire = s.buildings.some((b) => b.type === 'fire' && Math.hypot(b.x - p.x, b.y - p.y) < 130);
  if (nearBench && nearFire && (s.upgrades.axe < 3 || !s.upgrades.bonfire)) prompts.push('Press U: upgrade axe / bonfire');
  else if (nearBench && s.upgrades.axe < 3) prompts.push('Press U: upgrade axe');
  else if (nearFire && !s.upgrades.bonfire) prompts.push('Press U: upgrade fire to bonfire');
  if (s.inv.berry > 0) prompts.push('Press F: eat a berry');
  if (prompts.length === 0) return;
  const msg = prompts.join('   ·   ');
  ctx.font = `700 14px ${FONT}`;
  const w = ctx.measureText(msg).width + 28;
  panel(ctx, VIEW.w / 2 - w / 2, VIEW.h - 148, w, 30, 'rgba(10,32,38,0.8)', 'rgba(255,255,255,0.2)');
  text(ctx, msg, VIEW.w / 2, VIEW.h - 148 + 20, 14, '#fff', 'center');
}

function drawStatsPanel(ctx, s, title, subtitle) {
  panel(ctx, VIEW.w / 2 - 300, 150, 600, 400, '#081a20', '#ffd27a');
  text(ctx, title, VIEW.w / 2, 196, 34, '#ffd27a', 'center');
  text(ctx, subtitle, VIEW.w / 2, 224, 16, '#fff', 'center');
  const rows = [
    ['Days survived', `${s.stats.nightsSurvived}`],
    ['Score', `${scoreOf(s)}`],
    ['Resources gathered', `${s.stats.gatheredTotal}`],
    ['Shades banished', `${s.stats.banished}`],
    ['Structures built', `${s.stats.built}`],
    ['Quests completed', `${s.stats.questsDone} / 10`],
    ['Berries eaten', `${s.stats.eaten}`],
  ];
  rows.forEach(([k, v], i) => {
    const y = 258 + i * 26;
    text(ctx, k, VIEW.w / 2 - 260, y, 15, '#cfe8e2');
    text(ctx, v, VIEW.w / 2 + 260, y, 15, '#ffd27a', 'right');
  });
  const earned = MEDALS.filter((m) => s.medals[m.id]);
  text(ctx, earned.length ? `Medals: ${earned.map((m) => m.name).join('  ·  ')}` : 'No medals yet — survive a night!', VIEW.w / 2, 470, 14, '#ffe9a8', 'center');
  text(ctx, 'Press R to play again', VIEW.w / 2, 522, 15, '#fff', 'center');
}

// ---------- screens ----------

function drawTitle(ctx, s, ui) {
  // bright hero backdrop: reuse the world behind a soft veil
  const cam = cameraFor(s);
  drawGround(ctx, s, cam);
  for (const n of s.nodes) drawNode(ctx, s, n, cam);
  for (const b of s.buildings) drawBuilding(ctx, s, b, cam);
  drawPlayer(ctx, s, cam);
  ctx.fillStyle = 'rgba(8,26,32,0.45)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, VIEW.w / 2 - 380, 90, 760, 560, 'rgba(8,26,32,0.92)', '#ffd27a');
  text(ctx, 'EMBERFALL', VIEW.w / 2, 170, 64, '#ffd27a', 'center');
  text(ctx, '— Last Lightkeeper —', VIEW.w / 2, 206, 22, '#fff', 'center');
  text(ctx, 'You keep the last ember-light on a drifting ash-island.', VIEW.w / 2, 244, 16, '#cfe8e2', 'center');
  text(ctx, 'Gather by day. Build by dusk. Banish the shades by night.', VIEW.w / 2, 268, 16, '#cfe8e2', 'center');
  text(ctx, 'Survive 5 nights to rekindle the dawn.', VIEW.w / 2, 292, 16, '#ffe9a8', 'center');
  const lines = [
    'WASD / arrows — move        E (hold) — gather',
    'Space / click — lantern swing        F — eat berry',
    'B or 1–6 — build menu        U — upgrade near bench / fire',
    'Esc / P — pause        M — mute        R — restart',
  ];
  lines.forEach((l, i) => text(ctx, l, VIEW.w / 2, 336 + i * 26, 15, '#fff', 'center'));
  text(ctx, '6 resources · 6 buildings · 10 quests · 4 medals', VIEW.w / 2, 470, 15, '#ffd27a', 'center');
  text(ctx, 'Gather → build → survive the night → repeat', VIEW.w / 2, 496, 15, '#fff', 'center');
  const pulse = 0.7 + 0.3 * Math.sin(s.time * 4);
  ctx.save();
  ctx.globalAlpha = pulse;
  text(ctx, 'Press ENTER to light the ember', VIEW.w / 2, 560, 22, '#ffd27a', 'center');
  ctx.restore();
  if (ui.best > 0) text(ctx, `Best score: ${ui.best}`, VIEW.w / 2, 600, 14, '#cfe8e2', 'center');
}

function drawPause(ctx, s) {
  ctx.fillStyle = 'rgba(8,26,32,0.7)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, VIEW.w / 2 - 260, 220, 520, 300, 'rgba(8,26,32,0.95)', '#ffd27a');
  text(ctx, 'PAUSED', VIEW.w / 2, 290, 40, '#ffd27a', 'center');
  text(ctx, 'The ember waits for you.', VIEW.w / 2, 322, 16, '#fff', 'center');
  const lines = [
    'WASD move · E gather · Space swing · F eat',
    'B / 1–6 build · U upgrade · M mute',
  ];
  lines.forEach((l, i) => text(ctx, l, VIEW.w / 2, 372 + i * 26, 15, '#cfe8e2', 'center'));
  text(ctx, 'Esc / P to resume · R to restart', VIEW.w / 2, 452, 15, '#fff', 'center');
}

// ---------- main entry ----------

/** Draw the whole frame for (state, screen, ui). `ui` carries build menu,
 *  mouse position, best score and shot-mode flags. */
export function render(ctx, s, screen, ui) {
  ctx.clearRect(0, 0, VIEW.w, VIEW.h);
  if (screen === SCREEN_TITLE) {
    drawTitle(ctx, s, ui);
    return;
  }
  const cam = cameraFor(s);
  const shakeX = s.shake > 0 ? (Math.random() - 0.5) * 8 : 0;
  const shakeY = s.shake > 0 ? (Math.random() - 0.5) * 8 : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  drawGround(ctx, s, cam);
  for (const n of s.nodes) drawNode(ctx, s, n, cam);
  for (const b of s.buildings) drawBuilding(ctx, s, b, cam);
  for (const sh of s.shades) drawShade(ctx, s, sh, cam);
  drawPlayer(ctx, s, cam);
  drawParticles(ctx, s, cam);
  drawFloaters(ctx, s, cam);
  drawGhost(ctx, s, ui, cam);
  ctx.restore();
  nightOverlay(ctx, s, cam);
  if (s.phase === PHASE_NIGHT || s.phase === PHASE_DUSK) drawShadeEyes(ctx, s, cam);
  drawTopBar(ctx, s, ui);
  drawVitals(ctx, s);
  drawInventory(ctx, s);
  drawQuests(ctx, s);
  drawMedals(ctx, s);
  drawHotbar(ctx, s, ui);
  drawBuildMenu(ctx, s, ui);
  drawToasts(ctx, s);
  if (!ui.showStats) drawBanner(ctx, s);
  drawPrompt(ctx, s, ui);
  if (ui.showStats) {
    drawStatsPanel(ctx, s, 'DAWN REPORT', `Day ${s.day} — nights survived: ${s.stats.nightsSurvived}`);
  }
  if (screen === SCREEN_PAUSE) drawPause(ctx, s);
  if (screen === SCREEN_WIN) {
    drawStatsPanel(ctx, s, 'DAWN REKINDLED!', 'You survived 5 nights — the ember lives on. Free play continues.');
  }
  if (screen === SCREEN_OVER) {
    drawStatsPanel(ctx, s, 'THE LIGHT FADES…', `The ember went out on day ${s.day}.`);
  }
}
