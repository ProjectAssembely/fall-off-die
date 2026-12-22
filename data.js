// Everything you would tweak to change the game's content: items, platforms, numbers.

// ---------- rules ----------
const RULES = {
  bag: 15, trades: 5,              // full bag + this many trades = next platform
  winnerItems: 3, otherItems: 2,   // items after a round while the bag has room
  winnerFull: 2, otherFull: 1,     // items after a round once the bag is full
  size: {long: [13, 30], wide: [5, 8], holes: [1, 3]},   // blocks each way from the middle, for 2 and for 10 fighters: 27 x 11 up to 61 x 17, with 1 to 3 holes in the floor
  spawnGap: 5,                            // starting spots are at least this many blocks apart
  health: 12, healthUp: 2, healPotion: 6, push: .95, crumbleStart: 8, crumbleLength: 50, warn: 1.6,
  notice: [3.4, 1.7]                      // NPCs take up to this many seconds to notice a falling square, on the first and on the last platform
};
const STATS = [
  {id: 'power', name: 'Knockback', text: 'Your hits send people 12% further'},
  {id: 'resist', name: 'Knockback resistance', text: 'Hits push you 12% less far'},
  {id: 'health', name: 'Health', text: 'Start every round with 2 more health'}
];
const powerOf = s => 1 + .12 * s.power, resistOf = s => .88 ** s.resist, healthOf = s => RULES.health + RULES.healthUp * s.health;

// ---------- sprites: 16x16, drawn with lines, rectangles and discs, then outlined ----------
function paint(ops) {
  const g = Array.from({length: 16}, () => Array(16).fill(null));
  const dot = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < 16 && y < 16) g[y][x] = c; };
  for (const [k, a, b, c, d, e, f = 1] of ops) {
    if (k === 'r') for (let y = b; y < b + d; y++) for (let x = a; x < a + c; x++) dot(x, y, e);
    if (k === 'l') { const n = Math.max(Math.abs(c - a), Math.abs(d - b)) || 1; for (let i = 0; i <= n; i++) for (let w = 0; w < f; w++) dot(a + (c - a) * i / n + w, b + (d - b) * i / n, e); }
    if (k === 'c') for (let y = -c; y <= c; y++) for (let x = -c; x <= c; x++) if (x * x + y * y <= c * c + .5) dot(a + x, b + y, d);
  }
  const out = g.map(r => r.slice());
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (!g[y][x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => g[y + j]?.[x + i])) out[y][x] = '#231b38';
  return out;
}
const W1 = '#a9744a', W2 = '#7a4a28', M1 = '#eef3fa', M2 = '#a9b4c9', M3 = '#6f7a92', G1 = '#e0a53a';
const flask = (a, b) => paint([['r', 6, 2, 4, 1, W1], ['r', 7, 3, 2, 3, '#cfe4ee'], ['c', 7.5, 10, 4, '#cfe4ee'], ['c', 7.5, 10.5, 3, a], ['r', 5, 11, 6, 2, b], ['r', 6, 8, 1, 2, '#ffffff']]);
const grip = [['l', 2, 13, 5, 10, W2, 2]];

// type: melee, bow, throw, drink, tool.  uses: how many times per round (none = no limit)
// tier 1 common, 2 good, 3 rare.  bot: when NPCs reach for it
const ITEMS = {
  sword:   {ch: 'a', name: 'Sword', type: 'melee', tier: 2, dmg: 4, kb: 7.2, reach: 2.9, cool: .55, text: 'A solid all-rounder', art: paint([...grip, ['l', 6, 9, 13, 2, '#7fe6ee', 2], ['l', 6, 8, 12, 2, '#d8fbff'], ['l', 3, 8, 7, 12, G1, 1]])},
  bow:     {ch: 'b', name: 'Bow', type: 'bow', tier: 2, dmg: 4, kb: 7.5, uses: 12, text: 'Hold to draw, let go to shoot. 12 arrows', art: paint([['l', 10, 2, 5, 5, W1, 2], ['l', 5, 5, 4, 8, W1, 2], ['l', 4, 8, 5, 11, W1, 2], ['l', 5, 11, 10, 14, W1, 2], ['l', 11, 2, 11, 14, '#e8e4f2']])},
  stick:   {ch: 'c', name: 'Stick', type: 'melee', tier: 1, dmg: 1, kb: 7.4, reach: 3, cool: .42, text: 'It is a stick. Quick, at least', art: paint([['l', 2, 13, 12, 3, W1, 2], ['l', 8, 7, 11, 8, W2]])},
  fish:    {ch: 'd', name: 'Fish', type: 'melee', tier: 2, dmg: 1, kb: 11, reach: 2.8, cool: .65, text: 'A slap that sends people flying', art: paint([['l', 2, 11, 5, 11, '#3f8fb5', 1], ['l', 4, 13, 4, 10, '#3f8fb5', 1], ['l', 5, 10, 11, 4, '#69c3dd', 3], ['l', 5, 11, 12, 5, '#d6f2f5', 2], ['l', 7, 6, 9, 4, '#3f8fb5', 1], ['r', 12, 4, 1, 1, '#1a1528']])},
  saber:   {ch: 'e', name: 'Saber', type: 'melee', tier: 3, dmg: 6, kb: 7, reach: 3.2, cool: .42, text: 'Fast, long and very sharp', art: paint([['l', 2, 13, 4, 11, '#3b2a55', 2], ['l', 3, 9, 7, 12, G1, 1], ['l', 6, 10, 11, 6, M2, 2], ['l', 11, 6, 13, 1, M2, 2], ['l', 6, 9, 10, 6, M1], ['l', 11, 5, 12, 1, M1]])},
  axe:     {ch: 'f', name: 'Axe', type: 'melee', tier: 2, dmg: 7, kb: 8.6, reach: 2.8, cool: .95, text: 'Slow swing, big damage', art: paint([['l', 2, 14, 11, 4, W1, 2], ['r', 6, 2, 5, 4, M2], ['r', 5, 3, 2, 5, M1], ['r', 10, 2, 3, 3, M3]])},
  mace:    {ch: 'g', name: 'Mace', type: 'melee', tier: 3, dmg: 3, kb: 13.5, reach: 2.8, cool: 1.15, text: 'Heavy. One good hit clears a square', art: paint([['l', 2, 14, 9, 7, W2, 2], ['c', 11, 4, 3, M3], ['r', 10, 2, 2, 2, M1], ['r', 14, 4, 1, 1, M1], ['r', 11, 0, 1, 1, M1], ['r', 7, 4, 1, 1, M1]])},
  spear:   {ch: 'h', name: 'Spear', type: 'melee', tier: 2, dmg: 3, kb: 6.6, reach: 4.4, cool: .75, text: 'Reaches further than anything else', art: paint([['l', 1, 14, 11, 4, W1, 1], ['l', 2, 14, 11, 5, W2, 1], ['l', 11, 4, 14, 1, M1, 1], ['l', 11, 3, 13, 1, M2, 1], ['l', 12, 4, 14, 2, M2, 1], ['r', 10, 4, 2, 2, '#e2334a']])},
  pan:     {ch: 'i', name: 'Frying pan', type: 'melee', tier: 1, dmg: 2, kb: 9.4, reach: 2.7, cool: .75, text: 'Goes bonk', art: paint([['l', 1, 14, 6, 9, W2, 2], ['c', 10, 5, 4, '#454a5e'], ['c', 10, 5, 2, '#6a7089']])},
  dagger:  {ch: 'j', name: 'Dagger', type: 'melee', tier: 1, dmg: 3, kb: 3.8, reach: 2.4, cool: .22, text: 'Tiny pushes, very quick cuts', art: paint([['l', 3, 12, 5, 10, W2, 2], ['l', 4, 8, 8, 11, G1], ['l', 7, 9, 11, 5, M1, 2], ['l', 8, 9, 12, 5, M2]])},
  snow:    {ch: 'k', name: 'Snowballs', type: 'throw', tier: 1, uses: 8, speed: 22, dmg: 0, kb: 5.5, cool: .32, text: '8 throws. No damage, all push', art: paint([['c', 6, 10, 3, '#e8f4ff'], ['c', 11, 6, 2, '#ffffff'], ['r', 5, 11, 3, 1, '#b9d3ec']])},
  poison:  {ch: 'l', name: 'Poison potion', type: 'throw', tier: 2, uses: 2, speed: 15, splash: 2.7, fx: 'poison', bot: 'foe', text: 'Throw it. Everyone it splashes loses health for 6 seconds', art: flask('#6fcf3a', '#3f9a20')},
  slow:    {ch: 'm', name: 'Slowness potion', type: 'throw', tier: 1, uses: 2, speed: 15, splash: 2.7, fx: 'slow', bot: 'foe', text: 'Throw it. Halves speed for 5 seconds', art: flask('#7d8fb8', '#54648f')},
  blast:   {ch: 'n', name: 'Blast potion', type: 'throw', tier: 3, uses: 1, speed: 15, splash: 3.4, kb: 12, dmg: 2, bot: 'foe', text: 'Throw it. Blows everyone nearby away', art: flask('#ff8a3a', '#d8451f')},
  heal:    {ch: 'o', name: 'Healing potion', type: 'drink', tier: 1, uses: 1, bot: 'hurt', text: 'Drink it to get 6 health back', art: flask('#ff4f7a', '#c9224c')},
  swift:   {ch: 'p', name: 'Speed potion', type: 'drink', tier: 1, uses: 1, fx: 'swift', bot: 'any', text: 'Drink it to run 40% faster for 8 seconds', art: flask('#5fd8ff', '#2b9bd0')},
  leap:    {ch: 'q', name: 'Leaping potion', type: 'drink', tier: 1, uses: 1, fx: 'leap', bot: 'any', text: 'Drink it to jump far higher for 10 seconds', art: flask('#c8ff5a', '#8fc426')},
  skin:    {ch: 'r', name: 'Stoneskin potion', type: 'drink', tier: 2, uses: 1, fx: 'skin', bot: 'any', text: 'Drink it to barely move when hit, for 7 seconds', art: flask('#b7a58c', '#857560')},
  mender:  {ch: 's', name: 'Mending kit', type: 'tool', tier: 2, uses: 2, bot: 'ground', text: 'Brings back fallen squares around you', art: paint([['r', 3, 6, 10, 7, '#c9443f'], ['r', 6, 3, 4, 1, W2], ['r', 5, 4, 1, 2, W2], ['r', 10, 4, 1, 2, W2], ['r', 7, 7, 2, 5, '#fff'], ['r', 5, 9, 6, 1, '#fff']])},
  anchor:  {ch: 't', name: 'Anchor', type: 'tool', tier: 2, uses: 1, bot: 'ground', text: 'Locks the 9 squares around you for 20 seconds. They cannot fall', art: paint([['c', 7.5, 3, 1, M2], ['r', 7, 5, 2, 9, M2], ['r', 4, 6, 8, 1, M1], ['l', 2, 9, 5, 13, M2, 2], ['l', 12, 9, 9, 13, M2, 2], ['r', 6, 13, 4, 1, M1]])},
  pick:    {ch: 'u', name: 'Pickaxe', type: 'tool', tier: 2, uses: 4, cool: .35, bot: 'dig', text: 'Breaks the square in front of you. 4 uses', art: paint([['l', 2, 14, 11, 5, W1, 2], ['l', 4, 2, 9, 2, M2, 1], ['l', 5, 3, 11, 3, M1, 1], ['l', 11, 3, 13, 5, M1, 2], ['l', 13, 6, 13, 11, M2, 1], ['l', 14, 7, 14, 10, M2, 1]])},
  bomb:    {ch: 'v', name: 'Square bomb', type: 'throw', tier: 3, uses: 1, speed: 14, dig: 1.6, splash: 2, kb: 6, dmg: 2, bot: 'foe', text: 'Throw it. Knocks out the squares where it lands', art: paint([['c', 7, 9, 5, '#3a3550'], ['r', 4, 6, 2, 2, '#8d86b0'], ['r', 9, 3, 2, 2, '#6a6388'], ['l', 11, 2, 13, 1, W1], ['r', 13, 0, 2, 2, '#ffb545']])}
};
const BY_CH = {}; for (const id in ITEMS) { ITEMS[id].id = id; BY_CH[ITEMS[id].ch] = id; }
const FX = {   // bit, seconds
  poison: [1, 6], slow: [2, 5], swift: [4, 8], leap: [8, 10], skin: [16, 7]
};
function newItem(owned, platform) {
  const pool = Object.values(ITEMS).filter(i => !owned.includes(i.id)), w = i => i.tier === 1 ? Math.max(1.2, 5 - platform) : i.tier === 2 ? 3.4 : 1 + platform * .7;
  let r = Math.random() * pool.reduce((s, i) => s + w(i), 0);
  for (const i of pool) if ((r -= w(i)) <= 0) return i.id;
  return pool[0].id;
}

// ---------- platforms ----------
// react: seconds between NPC decisions; hit: how eagerly they swing; miss: aim error; stats: free upgrades; items: extra starting items
const THEMES = [
  {name: 'Lantern Meadow', npc: 'Wanderers', sky: '#120e24', cloud: '#6a5f9c', hemi: ['#9d97e8', '#4a2f5e', .62], lampLight: '#ffb45a', grip: 1,
   top: ['#5fae48', '#6cbc50', '#549e42', '#64b54c'], under: ['#8a5f41', '#7b5338', '#966a4a', '#70492f'], rock: ['#8d8b99', '#82808f', '#9795a3', '#767483'], deck: ['#b58a55', '#ab814d', '#bd935d'], lamp: ['#ffd98a', '#ffc65a', '#fff0c0', '#ffb545'],
   pillars: [[-2, -11], [2, -4], [-2, 4], [2, 11]], holes: [[2, -8], [-2, -7], [0, -5], [0, 5], [2, 7], [-2, 8], [2, 0], [-2, 0]], crates: [[1, -9], [-1, -2], [1, 2], [-1, 9]],
   ai: {react: .5, hit: 2.4, miss: .1, draw: 1.35, speed: .85, shoot: .35, stats: 0, items: 0}, likes: ['stick', 'pan'],
   names: ['Biff', 'Moss', 'Juno', 'Chalk', 'Taffy', 'Bram', 'Olive', 'Rook', 'Pepper'], skins: ['#f0c09a', '#a86f4e', '#e0a47c', '#d9b08c'], shirts: ['#3b7bf0', '#49b04a', '#a35bf5', '#eef1f5', '#ff7fc4', '#d98a2b', '#2bb0a8', '#565b78', '#e8d24a'], hairs: ['#e8c25a', '#5a3420', '#2a1b3d', '#a8481f'], legs: ['#30303c', '#5b4030', '#2c3a6b'], eye: '#2a2140', hat: ''},
  {name: 'Frost Span', npc: 'Frostlings', sky: '#0b1c33', cloud: '#7fa6cf', hemi: ['#b5dcff', '#28466e', .44], glow: .55, lampLight: '#7fd8ff', grip: .32,
   top: ['#eef7ff', '#e2f0fb', '#f7fcff', '#d6e9f8'], under: ['#8fc4e8', '#7fb6de', '#a3d2f0', '#74aad4'], rock: ['#5d7fa8', '#53739b', '#6a8db5', '#4a698f'], deck: ['#a9dcf5', '#b9e6fa', '#9ad0ee'], lamp: ['#c9f4ff', '#8fe4ff', '#ffffff', '#6fd2f7'],
   pillars: [[2, -12], [-2, -5], [2, 5], [-2, 12]], holes: [[0, -9], [2, -2], [-2, 2], [0, 9], [-2, -8], [2, 8]], crates: [[-1, -11], [1, -6], [0, 0], [-1, 6], [1, 11]],
   ai: {react: .38, hit: 3.6, miss: .075, draw: 1.15, speed: .9, shoot: .45, stats: 1, items: 3}, likes: ['fish', 'snow', 'slow', 'spear'],
   names: ['Icicle', 'Sleet', 'Floe', 'Rime', 'Brr', 'Drift', 'Hail', 'Tundra', 'Nip'], skins: ['#a9d8f2', '#c4e8fa', '#8cc3e6'], shirts: ['#3f78b8', '#5fa0d8', '#2f5a94', '#d6ecfa'], hairs: ['#ffffff', '#dff3ff'], legs: ['#27456f', '#365d8d'], eye: '#0c2f5c', hat: 'ice'},
  {name: 'Tomb of Sand', npc: 'Mummies', sky: '#23120f', cloud: '#a3703f', hemi: ['#f0c48a', '#5a3220', .46], glow: .6, lampLight: '#ffcf5a', grip: .9,
   top: ['#e6c987', '#dcbe7a', '#efd596', '#d5b46e'], under: ['#cba765', '#c09b58', '#d6b374', '#b58f4e'], rock: ['#a8824a', '#9c7741', '#b48e55', '#8f6b39'], deck: ['#c9683a', '#d47645', '#bb5c31'], lamp: ['#fff0a0', '#ffe066', '#ffffff', '#ffc93a'],
   pillars: [[0, -10], [-2, -3], [2, 3], [0, 10]], holes: [[-2, -12], [2, -9], [1, -4], [-1, 4], [-2, 9], [2, 12], [0, 0], [-2, 0]], crates: [[2, -6], [-1, -7], [1, 7], [-2, 6]],
   ai: {react: .29, hit: 5, miss: .055, draw: 1.05, speed: .95, shoot: .5, stats: 3, items: 5}, likes: ['poison', 'spear', 'mender', 'skin'],
   names: ['Ankh', 'Dusty', 'Osro', 'Wrapp', 'Sekha', 'Khepri', 'Dune', 'Tut-tut', 'Linen'], skins: ['#d9cda6', '#cfc095', '#e6dcb9'], shirts: ['#d2c496', '#c7b784', '#e0d5ae'], hairs: ['#d9cda6', '#bfae7c'], legs: ['#c7b784', '#b8a771'], eye: '#d42a1e', hat: 'wrap'},
  {name: 'Cinder Ridge', npc: 'Cinders', sky: '#240a0c', cloud: '#8f2f22', hemi: ['#ff9d7a', '#4f1418', .6], lampLight: '#ff6a2a', grip: 1,
   top: ['#5a3038', '#643640', '#502a32', '#6e3c44'], under: ['#7d2a22', '#8c3227', '#6d231d', '#9a3a2b'], rock: ['#3d3540', '#352e38', '#463d49', '#2d2730'], deck: ['#4b4450', '#554d5b', '#413b46'], lamp: ['#ffb03a', '#ff7a1f', '#ffe08a', '#ff5a14'],
   pillars: [[2, -10], [-2, -10], [2, 10], [-2, 10]], holes: [[0, -12], [-1, -7], [2, -5], [1, -1], [-1, 1], [-2, 5], [1, 7], [0, 12]], crates: [[0, -8], [-2, -3], [2, 3], [0, 8]],
   ai: {react: .21, hit: 7.5, miss: .038, draw: .95, speed: .98, shoot: .6, stats: 5, items: 7}, likes: ['axe', 'mace', 'blast', 'bomb'],
   names: ['Ember', 'Scorch', 'Slag', 'Char', 'Blaze', 'Smelt', 'Singe', 'Clinker', 'Ash'], skins: ['#5a2a26', '#702f22', '#43232a'], shirts: ['#c9401f', '#e8641f', '#8c2018'], hairs: ['#ff8a2a', '#ffb545'], legs: ['#2d2730', '#3a2226'], eye: '#ffe04a', hat: 'horns'},
  {name: 'Crystal Reach', npc: 'Shades', sky: '#08060f', cloud: '#3d2a6b', hemi: ['#b48aff', '#241245', .66], lampLight: '#c07aff', grip: .95,
   top: ['#4a3a7a', '#544388', '#41326c', '#5d4b95'], under: ['#2c2350', '#251d45', '#342a5c', '#1f183b'], rock: ['#1c1730', '#231d3b', '#171228', '#2a2346'], deck: ['#a97be8', '#b98df2', '#9a6bdb'], lamp: ['#e6c4ff', '#c78aff', '#ffffff', '#b06af5'],
   pillars: [[-2, -13], [2, -7], [0, 0], [-2, 7], [2, 13]], holes: [[2, -11], [-1, -9], [1, -5], [-2, -3], [2, 3], [-1, 5], [1, 9], [-2, 11]], crates: [[0, -11], [-1, -4], [1, 4], [0, 11]],
   ai: {react: .14, hit: 11, miss: .022, draw: .85, speed: 1, shoot: .65, stats: 8, items: 9}, likes: ['saber', 'mace', 'blast', 'anchor'],
   names: ['Umbra', 'Nil', 'Hush', 'Vesper', 'Murk', 'Echo', 'Gloam', 'Null', 'Wisp'], skins: ['#1d1830', '#251d3d'], shirts: ['#2b2148', '#3a2a63', '#1a142c'], hairs: ['#120e1f', '#4a2f8a'], legs: ['#120e1f', '#1a142c'], eye: '#e08aff', hat: 'crystal'},
  {name: 'Spore Hollow', npc: 'Sporelings', sky: '#0d1a1c', cloud: '#3f6b5f', hemi: ['#9be0c8', '#3b2347', .6], lampLight: '#7dffb8', grip: 1,
   top: ['#7a4f8c', '#85589a', '#6e467f', '#9063a6'], under: ['#4a3550', '#402d46', '#553d5c', '#36263b'], rock: ['#6b6470', '#5f5964', '#77707d', '#534d58'], deck: ['#d9c7a8', '#cfbb99', '#e4d4b8'], lamp: ['#b8ffd9', '#7dffb8', '#ffffff', '#4fe89a'],
   pillars: [[-2, -12], [2, -6], [-2, 0], [2, 6], [-2, 12]], holes: [[1, -9], [-1, -4], [2, 2], [-2, 8]], crates: [[0, -11], [1, -3], [-1, 5], [0, 11]],
   ai: {react: .13, hit: 12, miss: .02, draw: .85, speed: 1, shoot: .65, stats: 10, items: 10}, likes: ['poison', 'slow', 'pan', 'blast'],
   names: ['Morel', 'Puff', 'Truffle', 'Enoki', 'Cap', 'Mildew', 'Button', 'Fungo', 'Gill'], skins: ['#e8dcc4', '#d9cbb0'], shirts: ['#5d8f6b', '#7a4f8c', '#a8583f', '#4d7a8a'], hairs: ['#d8433a', '#b8322a'], legs: ['#c9b99c', '#a8987c'], eye: '#1c3a2a', hat: 'cap'},
  {name: 'Sunken Reef', npc: 'Drowned', sky: '#04202b', cloud: '#1f6b7a', hemi: ['#7fe6e0', '#0f3a5a', .46], glow: .7, lampLight: '#5affe0', grip: .75,
   top: ['#2f9c94', '#39aba0', '#278a84', '#45b8aa'], under: ['#e08a7a', '#d67a6c', '#ea9a8a', '#c4685c'], rock: ['#3a6b7d', '#325f70', '#43778a', '#2a5262'], deck: ['#f0b0a0', '#e8a090', '#f7c2b4'], lamp: ['#d0fff5', '#8affea', '#ffffff', '#4fe8d0'],
   pillars: [[2, -13], [-2, -7], [2, 0], [-2, 7], [2, 13]], holes: [[-1, -11], [1, -4], [-1, 3], [1, 10]], crates: [[1, -9], [-1, -2], [2, 5], [0, 11]],
   ai: {react: .12, hit: 13, miss: .018, draw: .85, speed: 1, shoot: .7, stats: 12, items: 11}, likes: ['fish', 'spear', 'anchor', 'slow'],
   names: ['Brine', 'Kelp', 'Barnacle', 'Squall', 'Eddy', 'Coral', 'Bilge', 'Pearl', 'Urchin'], skins: ['#5fa89a', '#4f9488', '#76bba8'], shirts: ['#2a5262', '#3d4f7a', '#7a5a3a'], hairs: ['#1f5a4a', '#2f7a5a'], legs: ['#2a3f52', '#40352a'], eye: '#d8ff5a', hat: 'fin'},
  {name: 'Clockwork Deck', npc: 'Automatons', sky: '#1a140f', cloud: '#6b5540', hemi: ['#ffd9a0', '#3a2a22', .56], glow: .85, lampLight: '#ffc46a', grip: 1,
   top: ['#b88a4a', '#c29552', '#ab7e41', '#cda05c'], under: ['#6b4a35', '#5f412e', '#77543d', '#523726'], rock: ['#5a5f68', '#50555d', '#656a74', '#454a52'], deck: ['#8a939f', '#7d8692', '#98a1ad'], lamp: ['#fff0c0', '#ffd98a', '#ffffff', '#ffb84a'],
   pillars: [[-2, -12], [2, -12], [0, 0], [-2, 12], [2, 12]], holes: [[0, -7], [-2, -4], [2, 4], [0, 7]], crates: [[-1, -9], [1, -3], [-1, 3], [1, 9]],
   ai: {react: .11, hit: 14, miss: .015, draw: .82, speed: 1, shoot: .75, stats: 14, items: 11}, likes: ['mace', 'pick', 'bomb', 'mender'],
   names: ['Cog', 'Ratchet', 'Piston', 'Sprocket', 'Rivet', 'Gasket', 'Tick', 'Flywheel', 'Bolt'], skins: ['#c9a05a', '#a8adb8', '#b8784a'], shirts: ['#8a5a35', '#6b7280', '#a8803f'], hairs: ['#5a5f68', '#7a4a28'], legs: ['#454a52', '#523726'], eye: '#4fe8ff', hat: 'gear'},
  {name: 'Candy Causeway', npc: 'Sugarlings', sky: '#240d26', cloud: '#a3508c', hemi: ['#ffc2ea', '#4a2358', .56], glow: .8, lampLight: '#ff9ad8', grip: .85,
   top: ['#ff9ccf', '#ffadd8', '#f78cc4', '#ffbde0'], under: ['#7a4632', '#6e3d2b', '#87503a', '#5f3324'], rock: ['#f5e6d8', '#ead8c8', '#fff2e6', '#dfcab8'], deck: ['#a8ecd8', '#98e2cc', '#bcf5e4'], lamp: ['#fff0fa', '#ffc2ea', '#ffffff', '#ff9ad8'],
   pillars: [[0, -13], [2, -7], [-2, -1], [2, 6], [0, 13]], holes: [[-2, -10], [0, -5], [1, 2], [-1, 9]], crates: [[-1, -8], [1, -2], [-1, 4], [1, 10]],
   ai: {react: .1, hit: 15, miss: .012, draw: .8, speed: 1, shoot: .75, stats: 16, items: 12}, likes: ['swift', 'fish', 'blast', 'saber'],
   names: ['Fizz', 'Gumdrop', 'Nougat', 'Sprinkle', 'Toffee', 'Jelly', 'Bonbon', 'Praline', 'Fudge'], skins: ['#ffd0e4', '#c8f5e6', '#fff0b8'], shirts: ['#e8407a', '#4fc4a0', '#f5b02a', '#8a5af0'], hairs: ['#ff5a9a', '#7a4632'], legs: ['#7a4632', '#ffffff'], eye: '#5a1f4a', hat: 'lolly'},
  {name: 'Storm Citadel', npc: 'Wardens', sky: '#0a1020', cloud: '#5a6a8f', hemi: ['#c8d8ff', '#26304f', .5], glow: .75, lampLight: '#a8c8ff', grip: 1,
   top: ['#d5dbe8', '#c8cfde', '#e0e6f0', '#bcc4d4'], under: ['#8a7a4a', '#7d6e42', '#988653', '#6e6038'], rock: ['#7f8aa3', '#737e96', '#8c97b0', '#667189'], deck: ['#e0b54a', '#d4a83f', '#ecc45c'], lamp: ['#e6f0ff', '#b8d4ff', '#ffffff', '#8ab4ff'],
   pillars: [[-2, -13], [2, -13], [0, 0], [-2, 13], [2, 13]], holes: [[-1, -9], [1, -5], [-1, 5], [1, 9]], crates: [[2, -9], [-2, -4], [2, 4], [-2, 9]],
   ai: {react: .085, hit: 17, miss: .01, draw: .78, speed: 1.03, shoot: .8, stats: 19, items: 13}, likes: ['saber', 'mace', 'bomb', 'skin'],
   names: ['Aegis', 'Tempest', 'Valor', 'Gale', 'Bastion', 'Oath', 'Thunder', 'Halberd', 'Vigil'], skins: ['#b8c4dc', '#a5b2cc'], shirts: ['#3a4a7a', '#e0b54a', '#5a6a8f'], hairs: ['#e0b54a', '#f0f4ff'], legs: ['#2f3a5c', '#454f70'], eye: '#2a6bff', hat: 'crown'}
];
const HUMAN_LOOKS = ['#e2334a', '#2f8df5', '#ffb627', '#3fbf5a', '#b35cff', '#ff7ac0', '#1fc4c0', '#f07a2a', '#f1f1f6', '#6a6f8c'].map((shirt, i) => ({
  shirt, legs: ['#2c3a6b', '#30303c', '#5b4030'][i % 3], hair: ['#5a3420', '#e8c25a', '#2a1b3d', '#a8481f'][i % 4], skin: ['#e0a47c', '#f0c09a', '#a86f4e'][i % 3], eye: '#2a2140', hat: ''
}));
const NPC_LOOKS = THEMES.map(t => t.names.map((name, i) => ({
  name, shirt: t.shirts[i % t.shirts.length], legs: t.legs[i % t.legs.length], hair: t.hairs[i % t.hairs.length], skin: t.skins[i % t.skins.length], eye: t.eye, hat: t.hat
})));
