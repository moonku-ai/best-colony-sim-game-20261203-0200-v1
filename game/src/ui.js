// The DOM interface layered over the canvas: the top bar with the
// day and season readout and the resource counts, the build menu
// that stays open over the map, the colonist roster, the event log,
// and the title, pause and ending screens. The canvas never draws
// text the DOM can draw crisper, and the HUD only rewrites a value
// when it actually changes.
import { BUILDINGS, BUILD_ORDER, ROLE_LABEL, WIN_DAY, WIN_POP } from './config.js';
import { foodCapOf, hasBuilding, popCap, seasonOf } from './world.js';

function el(id) {
  return document.getElementById(id);
}

function costText(cost) {
  const icons = { wood: 'Wood', stone: 'Stone', food: 'Food', gold: 'Gold', tools: 'Tools' };
  return Object.keys(cost).map((k) => `${cost[k]} ${icons[k]}`).join(' + ');
}

export function createUI(hooks) {
  const cache = { res: '', day: '', roster: '', log: '', objective: '' };

  // Build menu cards, one per building, with cost and hotkey.
  const menu = el('build-menu');
  for (const kind of BUILD_ORDER) {
    const def = BUILDINGS[kind];
    const card = document.createElement('button');
    card.className = 'build-card';
    card.id = `build-${kind}`;
    card.innerHTML = `<span class="build-name">${def.name}</span>`
      + `<span class="build-cost">${costText(def.cost)}</span>`
      + `<span class="build-desc">${def.desc}</span>`
      + `<span class="build-key">${def.hotkey}</span>`;
    card.addEventListener('click', () => hooks.onSelectBuilding(kind));
    menu.appendChild(card);
  }

  // Speed and sound controls on the top bar.
  for (const [id, speed] of [['speed-pause', 0], ['speed-1', 1], ['speed-2', 2], ['speed-3', 3]]) {
    el(id).addEventListener('click', () => hooks.onSpeed(speed));
  }
  el('sound-toggle').addEventListener('click', () => hooks.onMute());

  // Market trade buttons on the bottom bar.
  el('trade-sell').addEventListener('click', () => hooks.onTrade('sell'));
  el('trade-buy').addEventListener('click', () => hooks.onTrade('buy'));

  // Screens.
  el('play-button').addEventListener('click', () => hooks.onPlay());
  el('how-button').addEventListener('click', () => {
    el('how-panel').classList.toggle('open');
  });
  el('resume-button').addEventListener('click', () => hooks.onResume());
  el('restart-button').addEventListener('click', () => hooks.onRestart());
  el('quit-button').addEventListener('click', () => hooks.onQuit());
  el('over-restart').addEventListener('click', () => hooks.onRestart());
  el('over-menu').addEventListener('click', () => hooks.onQuit());

  function markSelected(kind) {
    for (const k of BUILD_ORDER) {
      el(`build-${k}`).classList.toggle('selected', k === kind);
    }
  }

  function update(world, speed, muted) {
    // Top bar: resources, day and season, clock, weather.
    const r = world.resources;
    const resText = `${r.wood}|${r.stone}|${r.food}/${foodCapOf(world)}|${r.gold}|${r.tools}`;
    if (resText !== cache.res) {
      cache.res = resText;
      el('res-wood').textContent = r.wood;
      el('res-stone').textContent = r.stone;
      el('res-food').textContent = `${r.food}/${foodCapOf(world)}`;
      el('res-gold').textContent = r.gold;
      el('res-tools').textContent = r.tools;
      const pop = world.colonists.filter((c) => c.alive).length;
      el('res-pop').textContent = `${pop}/${popCap(world)}`;
    }
    const hour = Math.floor(world.hour);
    const clock = `${String(hour).padStart(2, '0')}:00`;
    const dayText = `Day ${world.day} of ${WIN_DAY} · ${seasonOf(world)} · ${clock} · ${world.weather}`;
    if (dayText !== cache.day) {
      cache.day = dayText;
      el('day-text').textContent = dayText;
      el('season-dot').style.background = ['#7fae62', '#e8c85a', '#c97e3a', '#9fb6cc'][world.seasonIndex];
    }
    // Speed buttons and sound state.
    for (const [id, s] of [['speed-pause', 0], ['speed-1', 1], ['speed-2', 2], ['speed-3', 3]]) {
      el(id).classList.toggle('active', speed === s);
    }
    el('sound-toggle').textContent = muted ? 'Sound: Off' : 'Sound: On';
    // Objective: the win line, always visible.
    const hall = hasBuilding(world, 'townhall');
    const pop = world.colonists.filter((c) => c.alive).length;
    const objText = hall
      ? `Town Hall stands. Reach ${WIN_POP} colonists (now ${pop}) before Day ${WIN_DAY} ends.`
      : `Build the Town Hall and reach ${WIN_POP} colonists before Day ${WIN_DAY} ends.`;
    if (objText !== cache.objective) {
      cache.objective = objText;
      el('objective').textContent = objText;
    }
    // Build cards: dim what the colony cannot afford right now.
    for (const kind of BUILD_ORDER) {
      const def = BUILDINGS[kind];
      const afford = Object.keys(def.cost).every((k) => (world.resources[k] || 0) >= def.cost[k]);
      el(`build-${kind}`).classList.toggle('poor', !afford);
    }
    // Trade buttons need a market.
    const market = hasBuilding(world, 'market');
    el('trade-sell').disabled = !market;
    el('trade-buy').disabled = !market;
    // Roster: one row per living colonist, name, role, needs, status.
    const rows = world.colonists.filter((c) => c.alive).map((c) => {
      const bars = `H${Math.round(c.hunger)} E${Math.round(c.energy)} M${Math.round(c.morale)}`;
      return `${c.name}|${c.role}|${bars}|${c.stateText}`;
    }).join(';');
    if (rows !== cache.roster) {
      cache.roster = rows;
      const roster = el('roster-list');
      roster.innerHTML = '';
      for (const c of world.colonists.filter((x) => x.alive)) {
        const row = document.createElement('button');
        row.className = 'roster-row';
        row.innerHTML = `<span class="roster-name">${c.name}</span>`
          + `<span class="roster-role">${ROLE_LABEL[c.role]}</span>`
          + `<span class="roster-bars"><i style="width:${c.hunger}%"></i><b style="width:${c.energy}%"></b><u style="width:${c.morale}%"></u></span>`
          + `<span class="roster-status">${c.stateText}</span>`;
        row.title = 'Click to change role';
        row.addEventListener('click', () => hooks.onCycleRole(c));
        roster.appendChild(row);
      }
    }
    // Event log: the three latest lines.
    const logText = world.log.slice(0, 3).join('\n');
    if (logText !== cache.log) {
      cache.log = logText;
      el('event-log').textContent = logText;
    }
  }

  function showScreen(name, world) {
    for (const s of ['title-screen', 'pause-screen', 'over-screen']) {
      el(s).classList.toggle('hidden', s !== `${name}-screen`);
    }
    if (name === 'over' && world) {
      el('over-title').textContent = world.won ? 'The Vale Thrives' : 'The Vale Falls Silent';
      el('over-reason').textContent = world.overReason;
      const pop = world.colonists.filter((c) => c.alive).length;
      el('over-stats').textContent = `Days survived: ${Math.min(world.day, WIN_DAY)} · Colonists: ${pop} · Buildings raised: ${world.stats.built} · Harvests: ${world.stats.harvested} · Trades: ${world.stats.trades}`;
      try {
        const best = Number.parseInt(window.localStorage.getItem('emberfall-vale-best') || '0', 10) || 0;
        const score = pop * 100 + world.stats.built * 25 + world.stats.harvested * 10;
        if (score > best) {
          window.localStorage.setItem('emberfall-vale-best', String(score));
          el('over-best').textContent = `New best score: ${score}`;
        } else {
          el('over-best').textContent = `Score: ${score} · Best: ${best}`;
        }
      } catch {
        el('over-best').textContent = '';
      }
    }
    if (name === 'title') {
      try {
        const best = Number.parseInt(window.localStorage.getItem('emberfall-vale-best') || '0', 10) || 0;
        el('title-best').textContent = best > 0 ? `Best score: ${best}` : '';
      } catch {
        el('title-best').textContent = '';
      }
    }
  }

  function toast(text) {
    const t = el('toast');
    t.textContent = text;
    t.classList.add('show');
    window.clearTimeout(t._timer);
    t._timer = window.setTimeout(() => t.classList.remove('show'), 2200);
  }

  return { update, showScreen, markSelected, toast };
}
