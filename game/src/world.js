// The valley itself: terrain, buildings, colonists and raiders, with
// no drawing and no browser in it. step() is not here — sim.js owns
// the clock — but every rule that moves a body or spends a resource
// lives in this file, so the world can be driven fast for screenshots.
import {
  BUILDINGS, CARRY_CAPACITY, FOUNDER_NAMES, MAP_H, MAP_W, MIGRANT_NAMES,
  NEEDS, RAIDERS, ROLE_LABEL, ROLE_YIELD, ROLES, SEASONS, START_RESOURCES,
  T_FOREST, T_GRASS, T_PATH, T_ROCK, T_SOIL, T_WATER, TOOL_GATHER_BONUS,
} from './config.js';
import { pick, shuffle } from './random.js';

let colonistId = 0;

export function tileAt(world, x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return null;
  return world.tiles[y * MAP_W + x];
}

export function tileCenter(x, y) {
  return { x: (x + 0.5) * 30, y: (y + 0.5) * 30 };
}

// Breadth-first pathfinding on the tile grid. Buildings block the
// tile they stand on except for the destination itself, water and
// rock block everything, and the path is a list of tile centres.
export function findPath(world, fromX, fromY, toX, toY) {
  const key = (x, y) => y * MAP_W + x;
  const seen = new Uint8Array(MAP_W * MAP_H);
  const prev = new Int32Array(MAP_W * MAP_H).fill(-1);
  const queue = [key(fromX, fromY)];
  seen[key(fromX, fromY)] = 1;
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const cx = cur % MAP_W;
    const cy = Math.floor(cur / MAP_W);
    if (cx === toX && cy === toY) break;
    const neighbours = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let i = 0; i < 4; i++) {
      const nx = cx + neighbours[i][0];
      const ny = cy + neighbours[i][1];
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
      if (seen[key(nx, ny)]) continue;
      const tile = tileAt(world, nx, ny);
      if (tile.terrain === T_WATER || tile.terrain === T_ROCK) continue;
      if (tile.building && !(nx === toX && ny === toY)) continue;
      seen[key(nx, ny)] = 1;
      prev[key(nx, ny)] = cur;
      queue.push(key(nx, ny));
    }
  }
  if (!seen[key(toX, toY)]) return null;
  const path = [];
  let cur = key(toX, toY);
  while (cur !== -1) {
    path.push({ x: cur % MAP_W, y: Math.floor(cur / MAP_W) });
    cur = prev[cur];
  }
  path.reverse();
  return path;
}

export function createWorld(random, seed) {
  const tiles = [];
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      tiles.push({ x, y, terrain: T_GRASS, variant: random(), building: null, farmStage: 0, farmWork: 0 });
    }
  }
  // The pond in the north-west, the rock ridge in the east, the
  // fertile soil belt across the middle, forest ringing the rest.
  const pond = [[4, 2], [5, 2], [4, 3], [5, 3], [6, 3], [5, 4]];
  for (const [x, y] of pond) tileAt({ tiles }, x, y).terrain = T_WATER;
  for (let y = 2; y < 16; y++) {
    for (const x of [22, 23]) {
      if (random() < 0.75) tileAt({ tiles }, x, y).terrain = T_ROCK;
    }
  }
  for (let y = 8; y < 12; y++) {
    for (let x = 3; x < 20; x++) {
      if (random() < 0.8) tileAt({ tiles }, x, y).terrain = T_SOIL;
    }
  }
  for (let i = 0; i < 46; i++) {
    const x = Math.floor(random() * MAP_W);
    const y = Math.floor(random() * MAP_H);
    const t = tileAt({ tiles }, x, y);
    if (t.terrain === T_GRASS && random() < 0.8) t.terrain = T_FOREST;
  }
  // A dirt road from the south gate to the centre, where the
  // settlement starts.
  for (let y = 9; y < MAP_H; y++) {
    const t = tileAt({ tiles }, 12, y);
    if (t.terrain === T_GRASS || t.terrain === T_SOIL) t.terrain = T_PATH;
  }
  for (let x = 9; x <= 15; x++) {
    const t = tileAt({ tiles }, x, 9);
    if (t.terrain === T_GRASS || t.terrain === T_SOIL) t.terrain = T_PATH;
  }

  const world = {
    seed, random, tiles,
    day: 1, hour: 7, seasonIndex: 0,
    resources: { ...START_RESOURCES },
    foodCap: 60,
    buildings: [],
    colonists: [],
    raiders: [],
    traderHere: false,
    log: [],
    stats: { built: 0, harvested: 0, raidsBeaten: 0, colonistsLost: 0, trades: 0 },
    over: false, won: false, overReason: '',
    weather: 'clear', weatherTimer: 0,
    migrantPool: shuffle(random, MIGRANT_NAMES.slice()),
  };

  // The founders arrive with a campfire and a plan.
  const startSpots = [[11, 8], [12, 8], [13, 8], [11, 9], [13, 9]];
  FOUNDER_NAMES.forEach((f, i) => {
    const spot = startSpots[i];
    world.colonists.push(makeColonist(f.name, f.role, spot[0], spot[1]));
  });
  return world;
}

export function makeColonist(name, role, tx, ty) {
  const c = tileCenter(tx, ty);
  return {
    id: ++colonistId, name, role,
    x: c.x, y: c.y, tx, ty,
    path: [], pathIndex: 0, speed: 34,
    state: 'idle', stateText: 'Settling in', workTimer: 0,
    workTarget: null, carry: 0, carryKind: null,
    hunger: 80, energy: 85, morale: 60, health: 100,
    swing: 0, bobPhase: Math.random() * 6.28, alive: true,
  };
}

export function seasonOf(world) {
  return SEASONS[world.seasonIndex];
}

export function popCap(world) {
  let cap = 5;
  for (const b of world.buildings) {
    const def = BUILDINGS[b.kind];
    if (def.popCap) cap += def.popCap;
  }
  return cap;
}

export function foodCapOf(world) {
  let cap = 60;
  for (const b of world.buildings) {
    const def = BUILDINGS[b.kind];
    if (def.foodCap) cap += def.foodCap;
  }
  return cap;
}

export function hasBuilding(world, kind) {
  return world.buildings.some((b) => b.kind === kind && b.done);
}

export function wellCount(world) {
  return world.buildings.filter((b) => b.kind === 'well' && b.done).length;
}

export function canAfford(world, cost) {
  for (const k of Object.keys(cost)) {
    if ((world.resources[k] || 0) < cost[k]) return false;
  }
  return true;
}

export function payCost(world, cost) {
  for (const k of Object.keys(cost)) world.resources[k] -= cost[k];
}

export function addResource(world, kind, amount) {
  if (kind === 'food') {
    world.resources.food = Math.min(foodCapOf(world), world.resources.food + amount);
  } else {
    world.resources[kind] = (world.resources[kind] || 0) + amount;
  }
}

// A tile accepts a building when the terrain allows it, nothing
// stands there already, and the Town Hall's population rule holds.
export function placementOk(world, kind, x, y) {
  const tile = tileAt(world, x, y);
  if (!tile || tile.building) return { ok: false, why: 'Occupied' };
  const def = BUILDINGS[kind];
  if (!def.terrain.includes(tile.terrain)) return { ok: false, why: 'Wrong ground' };
  if (kind === 'farm' && tile.terrain !== T_SOIL) return { ok: false, why: 'Needs fertile soil' };
  if (kind === 'townhall' && world.colonists.filter((c) => c.alive).length < def.needsPop) {
    return { ok: false, why: `Needs ${def.needsPop} colonists` };
  }
  if (!canAfford(world, def.cost)) return { ok: false, why: 'Not enough resources' };
  return { ok: true };
}

export function placeBuilding(world, kind, x, y, instant) {
  const check = placementOk(world, kind, x, y);
  if (!check.ok) return check;
  payCost(world, BUILDINGS[kind].cost);
  const tile = tileAt(world, x, y);
  const building = {
    kind, x, y, done: !!instant,
    progress: instant ? 1 : 0, hp: BUILDINGS[kind].hp || 0, maxHp: BUILDINGS[kind].hp || 0,
    growTimer: 0, lit: kind === 'torch',
  };
  tile.building = building;
  world.buildings.push(building);
  world.stats.built++;
  return { ok: true, building };
}

// The nearest tile a role can work on: a farm for a farmer, a forest
// tile for a woodcutter, a rock tile for a miner, a construction site
// for a builder, a forest edge for a forager.
export function workSiteFor(world, colonist) {
  if (colonist.role === 'farmer') {
    const farms = world.buildings.filter((b) => b.kind === 'farm' && b.done);
    if (farms.length) return pick(world.random, farms);
    return null;
  }
  if (colonist.role === 'builder') {
    const sites = world.buildings.filter((b) => !b.done);
    if (sites.length) return sites[0];
    return null;
  }
  if (colonist.role === 'woodcutter' || colonist.role === 'forager') {
    if (colonist.role === 'woodcutter') {
      // A finished lumber camp is where a woodcutter works; without
      // one, they fell trees in the forest directly.
      const camps = world.buildings.filter((b) => b.kind === 'lumber' && b.done);
      if (camps.length) return pick(world.random, camps);
    }
    const spots = [];
    for (const t of world.tiles) {
      if (t.terrain === T_FOREST) spots.push(t);
    }
    if (spots.length) return pick(world.random, spots);
    return null;
  }
  if (colonist.role === 'miner') {
    const quarries = world.buildings.filter((b) => b.kind === 'quarry' && b.done);
    if (quarries.length) return pick(world.random, quarries);
    const spots = [];
    for (const t of world.tiles) {
      if (t.terrain === T_ROCK) spots.push(t);
    }
    if (spots.length) return pick(world.random, spots);
    return null;
  }
  return null;
}

export function nearestFreeTile(world, tx, ty) {
  const candidates = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const t = tileAt(world, tx + dx, ty + dy);
      if (!t) continue;
      if (t.terrain === T_WATER || t.terrain === T_ROCK) continue;
      if (t.building) continue;
      candidates.push(t);
    }
  }
  return candidates.length ? pick(world.random, candidates) : tileAt(world, tx, ty);
}

// Move one body along its path for dt seconds. Returns true when it
// arrives at the last tile.
export function walkAlong(colonist, dt) {
  if (!colonist.path || colonist.pathIndex >= colonist.path.length) return true;
  const target = colonist.path[colonist.pathIndex];
  const c = tileCenter(target.x, target.y);
  const dx = c.x - colonist.x;
  const dy = c.y - colonist.y;
  const dist = Math.hypot(dx, dy);
  const step = colonist.speed * dt;
  if (dist <= step) {
    colonist.x = c.x;
    colonist.y = c.y;
    colonist.tx = target.x;
    colonist.ty = target.y;
    colonist.pathIndex++;
    return colonist.pathIndex >= colonist.path.length;
  }
  colonist.x += (dx / dist) * step;
  colonist.y += (dy / dist) * step;
  colonist.bobPhase += dt * 10;
  return false;
}

export function setDestination(world, colonist, tx, ty) {
  const path = findPath(world, colonist.tx, colonist.ty, tx, ty);
  if (!path) return false;
  colonist.path = path;
  colonist.pathIndex = 1;
  return true;
}

// One work cycle finishes: the yield lands in the colony's stores,
// or the building gains progress, and the colonist's needs move.
export function finishWorkCycle(world, colonist) {
  if (colonist.role === 'builder' && colonist.workTarget && !colonist.workTarget.done) {
    colonist.workTarget.progress += 0.25;
    if (colonist.workTarget.progress >= 1) {
      colonist.workTarget.done = true;
      colonist.workTarget.progress = 1;
      logLine(world, `${colonist.workTarget.kind === 'townhall' ? 'The Town Hall' : BUILDINGS[colonist.workTarget.kind].name} is finished.`);
      return 'built';
    }
    return 'build';
  }
  if (colonist.role === 'farmer' && colonist.workTarget && colonist.workTarget.kind === 'farm') {
    const tile = tileAt(world, colonist.workTarget.x, colonist.workTarget.y);
    if (tile.farmStage >= 4) {
      const amount = 6 + (world.resources.tools > 0 ? 2 : 0);
      addResource(world, 'food', amount);
      tile.farmStage = 0;
      tile.farmWork = 0;
      world.stats.harvested++;
      return 'harvest';
    }
    tile.farmWork += 0.25;
    return 'tend';
  }
  const yieldDef = ROLE_YIELD[colonist.role];
  if (yieldDef && yieldDef.resource) {
    let amount = yieldDef.amount;
    if (world.resources.tools > 0) amount += 1;
    if (colonist.role === 'woodcutter') {
      const tile = tileAt(world, colonist.tx, colonist.ty);
      if (tile && tile.terrain === T_FOREST) {
        tile.terrain = T_GRASS;
        tile.variant = world.random();
      }
    }
    if (colonist.role === 'miner') {
      const tile = tileAt(world, colonist.tx, colonist.ty);
      if (tile && tile.terrain === T_ROCK && world.random() < 0.5) {
        tile.terrain = T_GRASS;
        tile.variant = world.random();
      }
    }
    addResource(world, yieldDef.resource, amount);
    colonist.carry = Math.min(CARRY_CAPACITY, colonist.carry + amount);
    colonist.carryKind = yieldDef.resource;
    return 'gather';
  }
  return 'idle';
}

export function workSpeed(world, colonist) {
  let speed = 1;
  if (colonist.morale < 30) speed *= NEEDS.workSpeedMoraleLow;
  else if (colonist.morale > 75) speed *= NEEDS.workSpeedMoraleHigh;
  if (world.resources.tools > 0) speed *= 1 + TOOL_GATHER_BONUS;
  if (world.weather === 'blizzard') speed *= 0.6;
  return speed;
}

export function logLine(world, text) {
  // The same line twice in a row is noise, not news.
  if (world.log[0] === text) return;
  world.log.unshift(text);
  if (world.log.length > 40) world.log.pop();
}

export function spawnRaiders(world, size) {
  for (let i = 0; i < size; i++) {
    const edge = world.random() < 0.5 ? 0 : MAP_W - 1;
    const y = 2 + Math.floor(world.random() * 12);
    const c = tileCenter(edge, y);
    world.raiders.push({
      x: c.x, y: c.y, tx: edge, ty: y, path: [], pathIndex: 0,
      hp: RAIDERS.hp, speed: RAIDERS.speed, attackTimer: 0,
      target: null, swing: 0, alive: true,
    });
  }
}

export function spawnMigrants(world, count) {
  for (let i = 0; i < count; i++) {
    const name = world.migrantPool.pop() || `Traveller ${i + 1}`;
    const role = pick(world.random, ROLES);
    const spot = nearestFreeTile(world, 12, 17);
    const m = makeColonist(name, role, spot.x, spot.y);
    world.colonists.push(m);
    logLine(world, `${name} joins the colony as a ${ROLE_LABEL[role]}.`);
  }
}
