// Emberfall Vale — every tunable number lives here, so balance changes
// happen in one place. The valley is a 26 by 18 tile grid; a day lasts
// 45 seconds at normal speed; a year is four seasons of seven days.
export const TILE = 30;
export const MAP_W = 26;
export const MAP_H = 18;
export const DAY_SECONDS = 45;
export const DAYS_PER_SEASON = 7;
export const YEAR_DAYS = 28;
export const BEST_KEY = 'emberfall-vale-best';

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const SEASON_TINT = ['#7fae62', '#e8c85a', '#c97e3a', '#9fb6cc'];

// Terrain kinds. Fertile soil is the only ground a farm accepts.
export const T_GRASS = 0;
export const T_FOREST = 1;
export const T_ROCK = 2;
export const T_WATER = 3;
export const T_SOIL = 4;
export const T_PATH = 5;

// A colonist eats one food at dusk, loses health when there is none,
// and rests at night. Hunger, energy and morale all run 0 to 100.
export const NEEDS = {
  hungerPerDay: 34,
  energyDrainWork: 26,
  energyDrainIdle: 8,
  energyRestNight: 55,
  moraleWellBonus: 12,
  moraleHungryPenalty: 15,
  starveHealthLoss: 22,
  workSpeedMoraleLow: 0.65,
  workSpeedMoraleHigh: 1.15,
};

// One work cycle is the time a colonist spends on one swing of the
// axe, one hoe strike, one hammer blow, before a yield lands.
export const TOOL_GATHER_BONUS = 0.25;
export const CARRY_CAPACITY = 6;

// Buildings: cost in resources, what it does, where it may stand.
// popCap is added to the colony's housing limit; yieldPerDay is the
// passive output of a worked building; workKind names the job that
// feeds it (a colonist with that role walks to it and works it).
export const BUILDINGS = {
  house: {
    name: 'House', hotkey: '1', cost: { wood: 12, stone: 6 },
    terrain: [T_GRASS, T_SOIL, T_PATH], popCap: 2,
    desc: 'Shelter for 2 colonists. Rest restores energy here.',
  },
  farm: {
    name: 'Farm Plot', hotkey: '2', cost: { wood: 6 },
    terrain: [T_SOIL], workKind: 'farmer', yieldPerDay: 0,
    desc: 'Grows food through 4 stages. Needs a farmer to tend it.',
  },
  lumber: {
    name: 'Lumber Camp', hotkey: '3', cost: { wood: 10 },
    terrain: [T_GRASS, T_SOIL, T_PATH], workKind: 'woodcutter', yieldPerDay: 4,
    desc: 'A worked camp fells nearby trees: +4 wood a day.',
  },
  quarry: {
    name: 'Quarry', hotkey: '4', cost: { wood: 10, stone: 8 },
    terrain: [T_GRASS, T_ROCK, T_SOIL, T_PATH], workKind: 'miner', yieldPerDay: 3,
    desc: 'A worked quarry cuts stone: +3 stone a day.',
  },
  workshop: {
    name: 'Workshop', hotkey: '5', cost: { wood: 14, stone: 10 },
    terrain: [T_GRASS, T_SOIL, T_PATH], workKind: 'builder', yieldPerDay: 0,
    desc: 'Turns 4 wood into 1 tool a day. Tools speed all gathering.',
  },
  granary: {
    name: 'Granary', hotkey: '6', cost: { wood: 10, stone: 6 },
    terrain: [T_GRASS, T_SOIL, T_PATH], foodCap: 60,
    desc: 'Stores 60 more food. Food above the cap spoils.',
  },
  well: {
    name: 'Well', hotkey: '7', cost: { stone: 4 },
    terrain: [T_GRASS, T_SOIL, T_PATH],
    desc: 'Fresh water lifts the whole colony morale.',
  },
  market: {
    name: 'Market', hotkey: '8', cost: { wood: 16, stone: 8 },
    terrain: [T_GRASS, T_SOIL, T_PATH],
    desc: 'Trade: sell 5 food for 4 gold, buy 5 wood for 3 gold.',
  },
  wall: {
    name: 'Wall', hotkey: '9', cost: { stone: 4 },
    terrain: [T_GRASS, T_SOIL, T_PATH, T_ROCK], hp: 30,
    desc: 'Raiders must break through it first.',
  },
  torch: {
    name: 'Torch', hotkey: '0', cost: { wood: 2 },
    terrain: [T_GRASS, T_SOIL, T_PATH, T_ROCK],
    desc: 'Light at night. Raiders avoid lit ground.',
  },
  townhall: {
    name: 'Town Hall', hotkey: 'T', cost: { wood: 40, stone: 30, gold: 10 },
    terrain: [T_GRASS, T_SOIL, T_PATH], needsPop: 8,
    desc: 'The heart of the vale. Build it and reach 10 colonists to win.',
  },
};

export const BUILD_ORDER = [
  'house', 'farm', 'lumber', 'quarry', 'workshop', 'granary',
  'well', 'market', 'wall', 'torch', 'townhall',
];

// Roles a colonist can hold. A role decides which building the
// colonist walks to and what a work cycle yields.
export const ROLES = ['farmer', 'woodcutter', 'miner', 'builder', 'forager'];
export const ROLE_LABEL = {
  farmer: 'Farmer', woodcutter: 'Woodcutter', miner: 'Miner',
  builder: 'Builder', forager: 'Forager', idle: 'Idle',
};
export const ROLE_YIELD = {
  farmer: { resource: 'food', amount: 3 },
  woodcutter: { resource: 'wood', amount: 2 },
  miner: { resource: 'stone', amount: 2 },
  forager: { resource: 'food', amount: 1 },
  builder: { resource: null, amount: 0 },
};

// A work cycle is not the same length for every job: tending a
// field is quick, searching the woods for berries takes a while.
// This is what keeps foraging from out-producing farming.
export const ROLE_CYCLE_SECONDS = {
  farmer: 3.6, woodcutter: 5, miner: 6, builder: 3.6, forager: 8,
};

export const FOUNDER_NAMES = [
  { name: 'Mira', role: 'farmer' },
  { name: 'Bram', role: 'woodcutter' },
  { name: 'Sella', role: 'miner' },
  { name: 'Tomas', role: 'builder' },
  { name: 'Wren', role: 'forager' },
];
export const MIGRANT_NAMES = ['Alden', 'Petra', 'Joren', 'Lia', 'Corin', 'Mabel', 'Dain'];

// Seeded story beats, by day. Raiders arrive after dark; the trader
// and the migrants arrive at dawn; the storm and the blizzard hit
// at noon and last the rest of the day.
export const EVENTS = [
  { day: 3, kind: 'trader', text: 'A travelling trader sets up by the market road.' },
  { day: 6, kind: 'raid', size: 2, text: 'Raiders spotted on the ridge! They come at nightfall.' },
  { day: 10, kind: 'storm', text: 'A storm tears across the vale. Crops are battered.' },
  { day: 14, kind: 'migrants', count: 2, text: 'Two travellers ask to join the colony.' },
  { day: 18, kind: 'raid', size: 4, text: 'A larger raiding band approaches from the north.' },
  { day: 21, kind: 'trader', text: 'The trader returns, pockets heavy with coin.' },
  { day: 21, kind: 'migrants', count: 2, text: 'Two more travellers arrive, drawn by the smoke of the vale.' },
  { day: 24, kind: 'migrants', count: 2, text: 'A family of travellers begs shelter from the cold.' },
  { day: 25, kind: 'blizzard', text: 'A blizzard buries the vale. Farms sleep; food burns fast.' },
];

export const RAIDERS = { speed: 26, hp: 20, damage: 6, attackSeconds: 2.2 };

// The win line: a finished Town Hall and ten colonists alive before
// the last day of the year ends.
export const WIN_POP = 10;
export const WIN_DAY = YEAR_DAYS;

// Start stock: enough for two houses and a farm, and no more.
export const START_RESOURCES = { wood: 40, stone: 25, food: 30, gold: 10, tools: 0 };
export const START_FOOD_CAP = 60;

// Market rates, in whole units.
export const TRADE = { sellFood: 5, sellGold: 4, buyWood: 5, buyGold: 3 };

// The palette is the vale itself: deep pine, parchment, leaf green,
// ember orange, harvest gold, night slate. No SaaS blue anywhere.
export const PALETTE = {
  pine: '#1e3a2f', pineDark: '#142a22', parchment: '#f2e8d5',
  parchmentDark: '#e3d5b8', leaf: '#5b8c4a', leafDark: '#3f6b34',
  ember: '#d96c2c', emberDark: '#a84e1d', gold: '#e8b84b',
  slate: '#2b3a55', stone: '#8d8578', wood: '#8a5a33',
  water: '#4d7ea8', ink: '#2a2118', danger: '#b3372e',
};
