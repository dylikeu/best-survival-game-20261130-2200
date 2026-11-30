// EMBERFALL: Last Lightkeeper — tuning constants and content tables.
// One file holds every number a designer would tweak: gather yields,
// build costs, quest targets, night escalation, medals.

export const VIEW = { w: 1280, h: 800 };
export const WORLD = { w: 1800, h: 1200 };
export const STEP = 1 / 30;

export const DAY_LEN = 75; // seconds of daylight per cycle
export const NIGHT_LEN = 60; // seconds of night per cycle
export const CYCLE = DAY_LEN + NIGHT_LEN;
export const WIN_NIGHTS = 5;

export const PLAYER_SPEED = 175;
export const GATHER_RANGE = 78;
export const GATHER_TIME = 0.85; // seconds per gather (divided by axe level)
export const SWING_RANGE = 96;
export const SWING_COOLDOWN = 0.38;

export const HUNGER_DRAIN = 100 / 300; // 100 hunger over ~5 minutes
export const STARVE_DRAIN = 2.2; // hp per second while hunger is 0
export const COLD_DRAIN = 1.6; // hp per second at night, away from light
export const DAY_REGEN = 0.9; // hp per second in daylight while fed
export const SHADE_HIT = 12;
export const HOWLER_HIT = 16;

export const LIGHT = { player: 170, torch: 210, fire: 300, bonfire: 470 };

// ---- gatherables: key, label, colour, node yield, gathers before it rests ----
export const GATHERABLES = {
  wood: { label: 'Wood', color: '#8a5a2b', yield: 3, hits: 3, icon: '🌲' },
  stone: { label: 'Stone', color: '#8d99a6', yield: 2, hits: 3, icon: '🪨' },
  berry: { label: 'Berries', color: '#e5484d', yield: 3, hits: 2, icon: '🫐' },
  herb: { label: 'Herbs', color: '#4caf7d', yield: 2, hits: 2, icon: '🌿' },
  iron: { label: 'Iron', color: '#b8c4d4', yield: 2, hits: 3, icon: '⛏️' },
  ember: { label: 'Ember', color: '#ff7a1a', yield: 2, hits: 2, icon: '🔥' },
};
export const GATHER_ORDER = ['wood', 'stone', 'berry', 'herb', 'iron', 'ember'];

// ---- buildables: key, label, cost, size, effect ----
export const BUILDABLES = [
  { key: 'fire', label: 'Fire Pit', cost: { wood: 4, stone: 2 }, w: 64, h: 64, blurb: 'Light + warmth, cooks berries' },
  { key: 'wall', label: 'Wooden Wall', cost: { wood: 3 }, w: 56, h: 28, blurb: 'Blocks shades' },
  { key: 'spike', label: 'Spike Trap', cost: { wood: 2, iron: 1 }, w: 56, h: 56, blurb: 'Hurts shades that cross' },
  { key: 'chest', label: 'Storage Chest', cost: { wood: 4, stone: 2 }, w: 56, h: 48, blurb: '+100 carry per resource' },
  { key: 'bench', label: 'Workbench', cost: { wood: 5, stone: 3 }, w: 72, h: 52, blurb: 'Unlocks axe upgrades' },
  { key: 'torch', label: 'Torch', cost: { wood: 2, ember: 1 }, w: 28, h: 48, blurb: 'Portable light post' },
];
export const BUILD_KEYS = ['1', '2', '3', '4', '5', '6'];

// ---- quests: id, text, target, how progress is counted ----
export const QUESTS = [
  { id: 'wood10', text: 'Gather 10 wood', target: 10, kind: 'gather', res: 'wood' },
  { id: 'stone5', text: 'Gather 5 stone', target: 5, kind: 'gather', res: 'stone' },
  { id: 'eat3', text: 'Eat 3 berries', target: 3, kind: 'eat' },
  { id: 'fire1', text: 'Build a fire pit', target: 1, kind: 'build', res: 'fire' },
  { id: 'torch1', text: 'Craft a torch', target: 1, kind: 'build', res: 'torch' },
  { id: 'wall4', text: 'Build 4 walls', target: 4, kind: 'build', res: 'wall' },
  { id: 'spike1', text: 'Build a spike trap', target: 1, kind: 'build', res: 'spike' },
  { id: 'banish3', text: 'Banish 3 shades', target: 3, kind: 'banish' },
  { id: 'night1', text: 'Survive night 1', target: 1, kind: 'night' },
  { id: 'night3', text: 'Survive 3 nights', target: 3, kind: 'night' },
];

// ---- medals: id, name, text, when it unlocks ----
export const MEDALS = [
  { id: 'firstNight', name: 'First Night', text: 'Survived your first night' },
  { id: 'hoarder', name: 'Hoarder', text: 'Gathered 60 resources' },
  { id: 'builder', name: 'Builder', text: 'Built 8 structures' },
  { id: 'shadebane', name: 'Shadebane', text: 'Banished 10 shades' },
];

export const UPGRADES = {
  axe2: { name: 'Stone Axe', cost: { stone: 3, wood: 2 }, text: 'Gather x2' },
  axe3: { name: 'Iron Axe', cost: { iron: 3, wood: 2 }, text: 'Gather x3' },
  bonfire: { name: 'Bonfire', cost: { wood: 6, stone: 4, ember: 2 }, text: 'Bigger light radius' },
};

/** Shades for a given night number: slow shades + fast howlers. */
export function shadesForNight(n) {
  if (n <= 1) return { slow: 2, fast: 0 };
  if (n === 2) return { slow: 4, fast: 0 };
  return { slow: 6, fast: 1 };
}

/** Score from the running totals. */
export function computeScore(s) {
  return (
    s.stats.gatheredTotal * 2 +
    s.stats.banished * 25 +
    s.stats.built * 30 +
    s.stats.questsDone * 50 +
    s.stats.nightsSurvived * 100
  );
}
