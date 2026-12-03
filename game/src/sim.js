// The simulation: the clock, the colonists' day, the colony's needs,
// the seeded events and the win and lose lines. One step advances
// the world by dt seconds of game time at the current speed; the
// renderer and the UI only read what this file writes.
import {
  BUILDINGS, DAY_SECONDS, DAYS_PER_SEASON, EVENTS, NEEDS, RAIDERS,
  ROLE_CYCLE_SECONDS, SEASONS, WIN_DAY, WIN_POP, YEAR_DAYS,
} from './config.js';
import {
  addResource, finishWorkCycle, foodCapOf, hasBuilding,
  logLine, nearestFreeTile, popCap, seasonOf,
  setDestination, spawnMigrants, spawnRaiders, tileAt,
  walkAlong, wellCount, workSiteFor, workSpeed,
} from './world.js';

export const HOUR_DAWN = 6;
export const HOUR_DUSK = 18;
export const HOUR_NIGHT = 21;

export function isNight(world) {
  return world.hour >= HOUR_NIGHT || world.hour < HOUR_DAWN;
}

export function isDaytime(world) {
  return world.hour >= HOUR_DAWN && world.hour < HOUR_DUSK;
}

function seasonGrowth(world) {
  if (seasonOf(world) === 'Summer') return 1.25;
  if (seasonOf(world) === 'Winter') return 0;
  return 1;
}

// Advance the clock by dt game-seconds. A day is DAY_SECONDS long;
// at its end the colony eats, the season may turn, and the next
// seeded event fires.
export function stepClock(world, dt) {
  const hoursPerSecond = 24 / DAY_SECONDS;
  world.hour += dt * hoursPerSecond;
  if (world.hour >= 24) {
    world.hour -= 24;
    endOfDay(world);
  }
}

function endOfDay(world) {
  world.day += 1;
  if (world.day > YEAR_DAYS) {
    finishYear(world);
    return;
  }
  if ((world.day - 1) % DAYS_PER_SEASON === 0) {
    world.seasonIndex = Math.floor((world.day - 1) / DAYS_PER_SEASON) % 4;
    logLine(world, `${SEASONS[world.seasonIndex]} arrives in the vale.`);
  }
  // Dusk meal: every living colonist eats, one food in the warm
  // seasons and two in winter, when the cold burns food fast.
  const meal = seasonOf(world) === 'Winter' ? 2 : 1;
  const living = world.colonists.filter((c) => c.alive);
  let hungry = 0;
  for (const c of living) {
    if (world.resources.food >= meal) {
      world.resources.food -= meal;
      c.hunger = Math.min(100, c.hunger + 30);
    } else {
      c.hunger = Math.max(0, c.hunger - NEEDS.hungerPerDay);
      c.health -= NEEDS.starveHealthLoss;
      hungry++;
    }
  }
  if (hungry > 0) logLine(world, `${hungry} colonist${hungry > 1 ? 's go' : ' goes'} hungry tonight.`);
  // Farms grow one stage a day when tended and the season allows it.
  const growth = seasonGrowth(world);
  if (growth > 0) {
    for (const b of world.buildings) {
      if (b.kind === 'farm' && b.done) {
        const tile = tileAt(world, b.x, b.y);
        if (tile.farmStage < 4) {
          tile.farmWork += growth;
          tile.farmStage = Math.min(4, Math.floor(tile.farmWork));
        }
      }
    }
  }
  // Passive yields from worked production buildings.
  for (const b of world.buildings) {
    if (!b.done) continue;
    const def = BUILDINGS[b.kind];
    if (!def.yieldPerDay) continue;
    const worked = world.colonists.some(
      (c) => c.alive && c.workTarget === b && (c.state === 'working' || c.state === 'walking'),
    );
    if (worked) {
      const kind = b.kind === 'lumber' ? 'wood' : 'stone';
      addResource(world, kind, def.yieldPerDay);
    }
  }
  // The workshop turns wood into tools, one a day, when a builder
  // tends it.
  if (hasBuilding(world, 'workshop')) {
    const tended = world.colonists.some(
      (c) => c.alive && c.role === 'builder' && c.state !== 'resting',
    );
    if (tended && world.resources.wood >= 4 && world.resources.tools < 5) {
      world.resources.wood -= 4;
      world.resources.tools += 1;
    }
  }
  fireEvent(world);
  checkEnd(world);
}

function finishYear(world) {
  const hall = hasBuilding(world, 'townhall');
  const pop = world.colonists.filter((c) => c.alive).length;
  if (hall && pop >= WIN_POP) {
    world.over = true;
    world.won = true;
    world.overReason = `The Town Hall stands and ${pop} colonists call the vale home.`;
  } else {
    world.over = true;
    world.won = false;
    world.overReason = hall
      ? `The year ends with only ${pop} colonists. The vale needed ${WIN_POP}.`
      : 'The year ends with no Town Hall. The vale stays a camp, not a town.';
  }
}

function fireEvent(world) {
  for (const ev of EVENTS) {
    if (ev.day !== world.day) continue;
    if (ev.kind === 'trader') {
      world.traderHere = true;
      logLine(world, ev.text);
    } else if (ev.kind === 'raid') {
      spawnRaiders(world, ev.size);
      logLine(world, ev.text);
    } else if (ev.kind === 'storm') {
      world.weather = 'storm';
      world.weatherTimer = 2;
      for (const b of world.buildings) {
        if (b.kind === 'farm' && b.done) {
          const tile = tileAt(world, b.x, b.y);
          tile.farmStage = Math.max(0, tile.farmStage - 1);
          tile.farmWork = tile.farmStage;
        }
      }
      logLine(world, ev.text);
    } else if (ev.kind === 'blizzard') {
      world.weather = 'blizzard';
      world.weatherTimer = 3;
      logLine(world, ev.text);
    } else if (ev.kind === 'migrants') {
      const room = popCap(world) - world.colonists.filter((c) => c.alive).length;
      const count = Math.min(ev.count, Math.max(0, room));
      if (count > 0) spawnMigrants(world, count);
      logLine(world, ev.text);
    }
  }
  if (world.weatherTimer > 0) {
    world.weatherTimer -= 1;
    if (world.weatherTimer <= 0 && world.weather !== 'clear') {
      world.weather = 'clear';
      logLine(world, 'The sky clears over the vale.');
    }
  }
}

export function checkEnd(world) {
  if (world.over) return;
  const living = world.colonists.filter((c) => c.alive).length;
  if (living === 0) {
    world.over = true;
    world.won = false;
    world.overReason = 'The last colonist falls. Emberfall Vale is empty.';
  }
}

// One colonist's day: walk to the work site, work in cycles, rest
// at night, eat at dusk. The state text is what the roster shows.
export function stepColonist(world, c, dt) {
  if (!c.alive) return;
  c.swing = Math.max(0, c.swing - dt * 3);
  const night = isNight(world);
  const atHome = world.buildings.some(
    (b) => b.kind === 'house' && b.done && b.x === c.tx && b.y === c.ty,
  );

  if (c.health <= 0) {
    c.alive = false;
    c.state = 'dead';
    c.stateText = 'Has died';
    world.stats.colonistsLost++;
    logLine(world, `${c.name} has died.`);
    return;
  }

  // Night rest: a tired colonist walks home and sleeps.
  if (night && c.energy < 70 && c.state !== 'resting') {
    const house = world.buildings.find((b) => b.kind === 'house' && b.done);
    if (house) {
      const spot = nearestFreeTile(world, house.x, house.y);
      if (setDestination(world, c, spot.x, spot.y)) {
        c.state = 'walking';
        c.stateText = 'Heading home';
        c.workTarget = null;
      }
    } else {
      c.state = 'resting';
      c.stateText = 'Sleeping rough';
    }
  }
  if (c.state === 'resting') {
    c.energy = Math.min(100, c.energy + NEEDS.energyRestNight * dt * 0.08);
    if (!night || c.energy >= 98) {
      c.state = 'idle';
      c.stateText = 'Waking up';
    }
    return;
  }
  if (c.state === 'walking') {
    const arrived = walkAlong(c, dt);
    if (arrived) {
      if (night && c.energy < 70) {
        c.state = 'resting';
        c.stateText = atHome || c.energy < 40 ? 'Sleeping' : 'Resting';
      } else {
        c.state = 'working';
        c.workTimer = 0;
      }
    }
    return;
  }

  // Daytime work: find a site, walk to it, then work in cycles. A
  // farmer re-picks when their field is still under construction;
  // a builder never does, because unfinished work is their job.
  const farmUnfinished = c.workTarget && c.workTarget.kind === 'farm'
    && !c.workTarget.done && c.role === 'farmer';
  if (!c.workTarget || farmUnfinished) {
    const site = workSiteFor(world, c);
    if (site) {
      c.workTarget = site;
      const spot = nearestFreeTile(world, site.x, site.y);
      if (spot && setDestination(world, c, spot.x, spot.y)) {
        c.state = 'walking';
        c.stateText = c.role === 'builder' ? 'Going to build' : `Going to ${workVerb(c.role)}`;
        return;
      }
      c.state = 'working';
      c.workTimer = 0;
    } else {
      c.state = 'idle';
      c.stateText = c.role === 'builder' ? 'No work to build' : 'Looking for work';
      c.energy = Math.min(100, c.energy + NEEDS.energyDrainIdle * dt * 0.02);
      return;
    }
  }
  if (c.state === 'working' || c.state === 'idle') {
    c.state = 'working';
    const speed = workSpeed(world, c);
    c.workTimer += dt * speed;
    c.swing = 1;
    c.energy = Math.max(0, c.energy - NEEDS.energyDrainWork * dt * 0.02);
    c.stateText = workText(world, c);
    if (c.workTimer >= ROLE_CYCLE_SECONDS[c.role]) {
      c.workTimer = 0;
      const result = finishWorkCycle(world, c);
      if (result === 'built') {
        c.workTarget = null;
        c.state = 'idle';
      } else if (result === 'harvest') {
        c.stateText = 'Harvesting';
      }
    }
  }
}

function workVerb(role) {
  if (role === 'farmer') return 'farm';
  if (role === 'woodcutter') return 'chop wood';
  if (role === 'miner') return 'mine stone';
  if (role === 'builder') return 'build';
  return 'forage';
}

function workText(world, c) {
  if (c.role === 'builder') return c.workTarget && !c.workTarget.done ? 'Building' : 'Tending workshop';
  if (c.role === 'farmer') {
    const tile = c.workTarget ? tileAt(world, c.workTarget.x, c.workTarget.y) : null;
    if (tile && tile.farmStage >= 4) return 'Harvesting crops';
    return 'Tending crops';
  }
  if (c.role === 'woodcutter') return 'Chopping wood';
  if (c.role === 'miner') return 'Mining stone';
  if (c.role === 'forager') return 'Foraging berries';
  return 'Working';
}

// Raiders walk to the nearest building, break it, and leave at dawn
// or when driven off by torchlight and walls. A wall buys time.
export function stepRaider(world, r, dt) {
  if (!r.alive) return;
  r.swing = Math.max(0, r.swing - dt * 3);
  if (!isNight(world) && world.hour > HOUR_DAWN + 1) {
    r.alive = false;
    world.stats.raidsBeaten++;
    logLine(world, 'The raiders melt away at dawn.');
    return;
  }
  if (!r.target || !r.target.done || r.target.hp <= 0) {
    let best = null;
    let bestDist = Infinity;
    for (const b of world.buildings) {
      if (!b.done) continue;
      const d = Math.hypot(b.x - r.tx, b.y - r.ty);
      const lit = world.buildings.some(
        (t) => t.kind === 'torch' && t.done && Math.hypot(t.x - b.x, t.y - b.y) <= 2,
      );
      const score = d + (lit ? 6 : 0) + (b.kind === 'wall' ? -2 : 0);
      if (score < bestDist) { bestDist = score; best = b; }
    }
    r.target = best;
    if (best) {
      const spot = nearestFreeTile(world, best.x, best.y);
      if (spot) setDestination(world, r, spot.x, spot.y);
    }
  }
  if (r.target) {
    const arrived = walkAlong(r, dt);
    if (arrived) {
      r.attackTimer += dt;
      r.swing = 1;
      if (r.attackTimer >= RAIDERS.attackSeconds) {
        r.attackTimer = 0;
        const b = r.target;
        if (b.kind === 'wall' && b.hp > 0) {
          b.hp -= RAIDERS.damage;
          if (b.hp <= 0) {
            b.done = false;
            const tile = tileAt(world, b.x, b.y);
            tile.building = null;
            world.buildings = world.buildings.filter((x) => x !== b);
            logLine(world, 'A wall is smashed down!');
            r.target = null;
          }
        } else {
          // Raiders smash stores: food and wood are carried off.
          const stolen = Math.min(4, world.resources.food);
          world.resources.food -= stolen;
          logLine(world, `Raiders steal ${stolen} food from the stores.`);
          r.alive = false;
        }
      }
    }
  }
}

// Morale drifts toward its target: wells lift it, hunger drags it.
export function stepMorale(world, dt) {
  const wells = wellCount(world);
  for (const c of world.colonists) {
    if (!c.alive) continue;
    let target = 55 + wells * NEEDS.moraleWellBonus;
    if (c.hunger < 30) target -= NEEDS.moraleHungryPenalty;
    if (world.resources.food <= 0) target -= 10;
    c.morale += (target - c.morale) * dt * 0.02;
  }
}

// One full simulation step. Returns event flags the UI and audio
// turn into toasts and sounds.
export function stepWorld(world, dt) {
  if (world.over) return {};
  const flags = {};
  const dayBefore = world.day;
  stepClock(world, dt);
  if (world.day !== dayBefore) flags.newDay = true;
  for (const c of world.colonists) stepColonist(world, c, dt);
  for (const r of world.raiders) stepRaider(world, r, dt);
  world.raiders = world.raiders.filter((r) => r.alive);
  stepMorale(world, dt);
  if (world.traderHere && world.day > 3 && world.day !== 21) {
    // The trader stays two days, then moves on.
    if (world.day >= 5 && world.day < 21) world.traderHere = false;
    if (world.day >= 23) world.traderHere = false;
  }
  checkEnd(world);
  return flags;
}

// Trade at the market: food for gold, or gold for wood.
export function trade(world, kind) {
  if (!hasBuilding(world, 'market')) return { ok: false, why: 'Build a Market first' };
  if (kind === 'sell') {
    if (world.resources.food < 5) return { ok: false, why: 'Need 5 food' };
    world.resources.food -= 5;
    world.resources.gold += 4;
    world.stats.trades++;
    logLine(world, 'Sold 5 food for 4 gold.');
    return { ok: true };
  }
  if (world.resources.gold < 3) return { ok: false, why: 'Need 3 gold' };
  world.resources.gold -= 3;
  addResource(world, 'wood', 5);
  world.stats.trades++;
  logLine(world, 'Bought 5 wood for 3 gold.');
  return { ok: true };
}
