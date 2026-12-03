// The screenshot scenes behind ?shot=colony|harvest|night|winter.
// Each one stages a real colony — buildings placed on real ground,
// colonists given real roles — then plays the real simulation forward
// to a fixed day and hour, so the frame is what a long game really
// looks like and the same seed always gives the same frame. Every
// scene shows all five things the bounty asks for: the settlement,
// named colonists at work, resources with counts, the build menu
// open, and the day and season readout.
import { BUILDINGS } from './config.js';
import { placeBuilding, spawnMigrants, spawnRaiders, tileAt } from './world.js';
import { stepWorld } from './sim.js';

export const SHOT_NAMES = ['colony', 'harvest', 'night', 'winter'];

// Step the real simulation in small chunks until the clock reads
// the target day and hour.
function advanceTo(world, day, hour) {
  let guard = 0;
  while ((world.day < day || (world.day === day && world.hour < hour)) && guard < 200000) {
    stepWorld(world, 0.25);
    guard++;
    if (world.over) break;
  }
}

function grant(world, kind, amount) {
  world.resources[kind] = (world.resources[kind] || 0) + amount;
}

function raise(world, kind, x, y, instant) {
  const def = BUILDINGS[kind];
  for (const k of Object.keys(def.cost)) grant(world, k, def.cost[k]);
  const placed = placeBuilding(world, kind, x, y, instant !== false);
  return placed.ok ? placed.building : null;
}

function setRole(world, name, role) {
  const c = world.colonists.find((x) => x.name === name);
  if (c) c.role = role;
}

function baseSettlement(world) {
  // Two houses by the road, the farm belt worked, the camps and
  // the workshop around them — the shape every scene shares.
  raise(world, 'house', 10, 8);
  raise(world, 'house', 14, 8);
  raise(world, 'farm', 6, 9);
  raise(world, 'farm', 7, 9);
  raise(world, 'farm', 8, 9);
  raise(world, 'farm', 6, 10);
  raise(world, 'farm', 7, 10);
  raise(world, 'lumber', 16, 7);
  raise(world, 'quarry', 18, 6);
  raise(world, 'workshop', 15, 10);
  raise(world, 'granary', 11, 6);
  raise(world, 'well', 12, 10);
  setRole(world, 'Mira', 'farmer');
  setRole(world, 'Bram', 'woodcutter');
  setRole(world, 'Sella', 'miner');
  setRole(world, 'Tomas', 'builder');
  setRole(world, 'Wren', 'forager');
}

export function stageShot(world, name) {
  grant(world, 'wood', 200);
  grant(world, 'stone', 120);
  grant(world, 'food', 100);
  grant(world, 'gold', 30);
  grant(world, 'tools', 2);
  baseSettlement(world);

  if (name === 'colony') {
    raise(world, 'market', 13, 11);
    raise(world, 'torch', 11, 7);
    raise(world, 'torch', 14, 11);
    spawnMigrants(world, 1);
    setRole(world, world.colonists[5].name, 'farmer');
    advanceTo(world, 12, 11);
    return { selectedBuilding: 'farm' };
  }
  if (name === 'harvest') {
    raise(world, 'market', 13, 11);
    raise(world, 'wall', 10, 6);
    raise(world, 'torch', 11, 7);
    spawnMigrants(world, 2);
    world.traderHere = true;
    advanceTo(world, 19, 10);
    // Ripe fields, ready for the harvest.
    for (const b of world.buildings) {
      if (b.kind === 'farm' && b.done) {
        const tile = tileAt(world, b.x, b.y);
        tile.farmStage = 4;
        tile.farmWork = 4;
      }
    }
    return { selectedBuilding: 'farm' };
  }
  if (name === 'night') {
    raise(world, 'wall', 10, 6);
    raise(world, 'wall', 11, 6);
    raise(world, 'wall', 12, 6);
    raise(world, 'wall', 13, 6);
    raise(world, 'torch', 11, 7);
    raise(world, 'torch', 13, 7);
    raise(world, 'torch', 10, 9);
    raise(world, 'market', 13, 11);
    spawnMigrants(world, 2);
    advanceTo(world, 21, 21.2);
    spawnRaiders(world, 3);
    advanceTo(world, 21, 22);
    return { selectedBuilding: 'wall' };
  }
  // Winter: the Town Hall half-built, the stores full, snow falling.
  raise(world, 'market', 13, 11);
  raise(world, 'torch', 11, 7);
  raise(world, 'torch', 14, 11);
  spawnMigrants(world, 4);
  const hall = raise(world, 'townhall', 12, 5, false);
  if (hall) {
    hall.progress = 0.6;
    hall.done = false;
  }
  // No builder is assigned, so the hall stays half-raised in the shot.
  setRole(world, 'Tomas', 'forager');
  advanceTo(world, 26, 10);
  return { selectedBuilding: 'townhall' };
}
