// EMBERFALL input: keyboard set + mouse position/clicks, translated from
// page coordinates into the 1280x800 canvas space (the canvas is CSS-scaled).

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouse: { x: 640, y: 400, wx: 0, wy: 0, down: false },
    clicked: false, // consumed by the game loop each frame
    clickX: 0, clickY: 0,
    swingQueued: false,
    pressed: new Set(), // keys pressed since last frame (edge-triggered)
  };

  function toCanvas(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * 1280,
      y: ((e.clientY - r.top) / r.height) * 800,
    };
  }

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!e.repeat) input.pressed.add(k);
    input.keys.add(k);
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(e.key.toLowerCase());
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });
  canvas.addEventListener('mousemove', (e) => {
    const p = toCanvas(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = toCanvas(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.down = true;
    input.clicked = true;
    input.clickX = p.x;
    input.clickY = p.y;
  });
  window.addEventListener('mouseup', () => {
    input.mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  return input;
}

/** Edge-triggered key: true once per physical press, then cleared. */
export function wasPressed(input, key) {
  return input.pressed.has(key.toLowerCase());
}

/** Clear per-frame edge state after the loop has read it. */
export function endFrame(input) {
  input.pressed.clear();
  input.clicked = false;
  input.swingQueued = false;
}
