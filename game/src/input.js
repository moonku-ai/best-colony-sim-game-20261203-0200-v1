// Input is state, not events: pointer and key handlers only write
// into a small state object, and the game reads it once per frame.
// That keeps a click and a keypress in the same frame from racing
// each other, which is how the gardening build lost clicks.
import { BUILDINGS, BUILD_ORDER, MAP_H, MAP_W, TILE } from './config.js';
import { MAP_OFFSET_X, MAP_OFFSET_Y } from './render.js';
import { placementOk, tileAt } from './world.js';

export function createInput(canvas, hooks) {
  const state = {
    hoverTile: null,
    selectedBuilding: 'house',
    selectedColonist: null,
    mouseX: 0,
    mouseY: 0,
  };
  const pressed = [];

  function tileFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const tx = Math.floor((x - MAP_OFFSET_X) / TILE);
    const ty = Math.floor((y - MAP_OFFSET_Y) / TILE);
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return null;
    return { x: tx, y: ty };
  }

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    state.mouseX = e.clientX - rect.left;
    state.mouseY = e.clientY - rect.top;
    state.hoverTile = tileFromEvent(e);
  });
  canvas.addEventListener('pointerleave', () => { state.hoverTile = null; });

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const tile = tileFromEvent(e);
    if (!tile) return;
    pressed.push({ kind: 'tile', tile });
  });

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const key = e.key.toLowerCase();
    if (key === ' ') { pressed.push({ kind: 'pause' }); e.preventDefault(); return; }
    if (key === 'escape') { pressed.push({ kind: 'cancel' }); return; }
    if (key === 'm') { pressed.push({ kind: 'mute' }); return; }
    if (key === '+' || key === '=') { pressed.push({ kind: 'faster' }); return; }
    if (key === '-') { pressed.push({ kind: 'slower' }); return; }
    const building = BUILD_ORDER.find((k) => BUILDINGS[k].hotkey.toLowerCase() === key);
    if (building) pressed.push({ kind: 'select', building });
  });

  return {
    state,
    // Drain the arrival-ordered queue: the game handles each press
    // exactly once, in the order it arrived.
    drain() {
      const out = pressed.splice(0, pressed.length);
      return out;
    },
    selectBuilding(kind) {
      state.selectedBuilding = kind;
    },
    // The placement ghost: the tile under the cursor, with the
    // validity check the renderer paints green or red.
    ghostFor(world) {
      if (!state.hoverTile) return null;
      const t = tileAt(world, state.hoverTile.x, state.hoverTile.y);
      if (!t) return null;
      const check = placementOk(world, state.selectedBuilding, t.x, t.y);
      return { x: t.x, y: t.y, ok: check.ok, why: check.why || null };
    },
  };
}
