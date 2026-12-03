// Boot and the one loop: input is read every frame, the world
// advances in small fixed steps, and the renderer paints what is
// there. The game moves between four screens: title, play, paused
// and game over. ?seed=N fixes the valley. ?shot=colony|harvest|
// night|winter (with &seed=N) stages that scene instead of running
// the loop, paints it twice and sets window.__shotReady for a
// screenshot. ?autoplay=1 hands the colony to a simple bot, so a
// headless run can prove the whole game plays through.
import { BUILDINGS, ROLES } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createWorld, placeBuilding, tileAt } from './world.js';
import { stepWorld, trade } from './sim.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createUI } from './ui.js';
import { SHOT_NAMES, stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const autoplay = params.get('autoplay') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const stage = document.getElementById('stage');
const random = createRandom(seed);
const world = createWorld(random, seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas, {});
const ui = createUI({
  onSelectBuilding(kind) {
    input.selectBuilding(kind);
    ui.markSelected(kind);
    audio.sfx.click();
  },
  onSpeed(speed) { setSpeed(speed); },
  onMute() {
    audio.setMuted(!audio.isMuted());
  },
  onTrade(kind) {
    const res = trade(world, kind);
    if (res.ok) audio.sfx.coin();
    else { audio.sfx.error(); ui.toast(res.why); }
  },
  onCycleRole(c) {
    const next = ROLES[(ROLES.indexOf(c.role) + 1) % ROLES.length];
    c.role = next;
    c.workTarget = null;
    c.state = 'idle';
    audio.sfx.click();
  },
  onPlay() { startGame(); },
  onResume() { setScreen('play'); setSpeed(1); },
  onRestart() { window.location.reload(); },
  onQuit() { window.location.reload(); },
});

let screen = 'title';
let speed = 1;
let lastTime = 0;
let time = 0;
let prev = { done: 0, alive: 5, raiders: 0, food: 0 };
let workSoundTimer = 0;
let autoTimer = 0;

ui.markSelected('house');
ui.showScreen('title', world);

function fitStage() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  stage.style.transform = `scale(${scale})`;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.resize(dpr);
}
window.addEventListener('resize', fitStage);
fitStage();

function setScreen(next) {
  screen = next;
  ui.showScreen(next === 'over' ? 'over' : next, world);
  if (next === 'play') audio.startMusic();
}

function setSpeed(next) {
  speed = next;
  if (next === 0 && screen === 'play') setScreen('pause');
  else if (next > 0 && screen === 'pause') setScreen('play');
}

function startGame() {
  audio.unlock();
  audio.startMusic();
  setScreen('play');
  setSpeed(1);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'play') setSpeed(0);
});
document.addEventListener('pointerdown', () => audio.unlock(), { once: true });

// The autopilot: a forgetful but busy mayor. It raises houses and
// farms first, then production, then the Town Hall, and it keeps the
// roster balanced. It exists so a headless run can prove the game
// plays from the title screen to an ending without a human hand.
const AUTO_BUILD = [
  ['house', 10, 8], ['house', 14, 8], ['farm', 6, 9], ['farm', 7, 9],
  ['farm', 8, 9], ['farm', 6, 10], ['lumber', 16, 7], ['quarry', 18, 6],
  ['granary', 11, 6], ['workshop', 15, 10], ['well', 12, 10],
  ['market', 13, 11], ['house', 9, 7], ['house', 15, 7],
  ['farm', 8, 10], ['farm', 9, 9], ['torch', 11, 7], ['torch', 14, 11],
  ['wall', 10, 6], ['wall', 11, 6], ['townhall', 12, 5],
];
let autoIndex = 0;
function autoStep(dt) {
  autoTimer += dt;
  if (autoTimer < 2) return;
  autoTimer = 0;
  if (autoIndex < AUTO_BUILD.length) {
    const [kind, x, y] = AUTO_BUILD[autoIndex];
    const placed = placeBuilding(world, kind, x, y, false);
    if (placed.ok) autoIndex++;
    else if (placed.why === 'Not enough resources') return;
    else if (placed.why && placed.why.startsWith('Needs')) return;
    else autoIndex++;
    return;
  }
  // With the town raised, spend spare food at the market.
  if (world.resources.food > 40) trade(world, 'sell');
}

function handleInput() {
  for (const press of input.drain()) {
    if (press.kind === 'pause') {
      if (screen === 'play') setSpeed(0);
      else if (screen === 'pause') { setScreen('play'); setSpeed(1); }
    } else if (press.kind === 'cancel') {
      if (screen === 'pause') { setScreen('play'); setSpeed(1); }
    } else if (press.kind === 'mute') {
      audio.setMuted(!audio.isMuted());
    } else if (press.kind === 'faster') {
      setSpeed(Math.min(3, speed + 1));
    } else if (press.kind === 'slower') {
      setSpeed(Math.max(0, speed - 1));
    } else if (press.kind === 'select') {
      input.selectBuilding(press.building);
      ui.markSelected(press.building);
      audio.sfx.click();
    } else if (press.kind === 'tile' && screen === 'play') {
      const tile = press.tile;
      const kind = input.state.selectedBuilding;
      const placed = placeBuilding(world, kind, tile.x, tile.y, false);
      if (placed.ok) {
        audio.sfx.build();
        ui.toast(`${BUILDINGS[kind].name} rising. A builder is on the way.`);
      } else {
        const t = tileAt(world, tile.x, tile.y);
        if (t && t.building) {
          const b = t.building;
          ui.toast(`${BUILDINGS[b.kind].name}${b.done ? '' : `: ${Math.round(b.progress * 100)}% built`}.`);
        } else {
          audio.sfx.error();
          ui.toast(placed.why);
        }
      }
    }
  }
}

function playWorkSounds(dt) {
  workSoundTimer -= dt;
  if (workSoundTimer > 0) return;
  const workers = world.colonists.filter((c) => c.alive && c.state === 'working');
  if (!workers.length) return;
  workSoundTimer = 0.9;
  const role = workers[Math.floor(Math.random() * workers.length)].role;
  if (role === 'woodcutter') audio.sfx.chop();
  else if (role === 'miner') audio.sfx.mine();
  else if (role === 'farmer') audio.sfx.plant();
  else if (role === 'builder') audio.sfx.build();
}

function playChangeSounds() {
  const done = world.buildings.filter((b) => b.done).length;
  if (done > prev.done) audio.sfx.built();
  prev.done = done;
  const alive = world.colonists.filter((c) => c.alive).length;
  if (alive < prev.alive) audio.sfx.die();
  prev.alive = alive;
  if (world.raiders.length > prev.raiders) audio.sfx.alert();
  prev.raiders = world.raiders.length;
}

function frame(now) {
  // Schedule the next frame first, so a single bad frame can never
  // kill the loop and softlock the game.
  window.requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - lastTime) / 1000 || 0.016);
  lastTime = now;
  time += dt;
  handleInput();
  if (screen === 'play' && speed > 0) {
    let simDt = dt * speed;
    while (simDt > 0) {
      const step = Math.min(simDt, 1 / 30);
      stepWorld(world, step);
      simDt -= step;
    }
    if (autoplay) autoStep(dt);
    playWorkSounds(dt);
    playChangeSounds();
    audio.setIntensity(world.raiders.length > 0 ? 1 : 0);
    if (world.over) {
      setSpeed(0);
      setScreen('over');
      if (world.won) audio.sfx.win();
      else audio.sfx.lose();
    }
  }
  ui.update(world, speed, audio.isMuted());
  renderer.render(world, screen === 'play' ? input.ghostFor(world) : null, dt, time);
}

if (shot && SHOT_NAMES.includes(shot)) {
  // A staged scene: no loop, no audio, two paints, then ready.
  // The screens stay hidden: the shot must show the game itself,
  // never a title or pause panel over the map.
  const staged = stageShot(world, shot);
  ui.markSelected(staged.selectedBuilding);
  input.selectBuilding(staged.selectedBuilding);
  ui.showScreen('play', world);
  ui.update(world, 1, false);
  renderer.render(world, null, 0, 12);
  renderer.render(world, null, 0, 12);
  window.__shotReady = true;
  window.__game = { world, screen: 'shot', seed };
} else {
  window.__game = { world, screen, seed };
  window.requestAnimationFrame((now) => { lastTime = now; frame(now); });
  if (autoplay) {
    startGame();
    setSpeed(3);
  }
}
