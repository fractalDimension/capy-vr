'use strict';
// The capybara's mind: what it needs, what it does next and where it walks. Nothing here draws or
// makes a sound, so node can test it. Distances are in metres, times in seconds. A heading of 0
// faces +z.

// One table for everything the difficulty changes. drain is how long a full need takes to run out.
const LEVELS = {
  easy: { drain: 1.7, digest: [14, 22], maxPoops: 3 },
  medium: { drain: 1, digest: [10, 18], maxPoops: 5 },
  hard: { drain: 0.55, digest: [7, 12], maxPoops: 7 },
};
const NEEDS = {
  food: { drain: 200, start: 0.38 },
  fur: { drain: 260, start: 0.56 },
  swim: { drain: 300, start: 0.74 },
  love: { drain: 340, start: 0.68 },
};
const WANTS_BELOW = 0.5;     // it asks for something once the need drops under this
const FULL = 0.93;           // it refuses more food above this

const POND = { x: 2.3, z: -4.3, r: 2.1 };
const YARD = { minX: -6, maxX: 6, minZ: -7.6, maxZ: 3.6 };
// Round things to walk around, for the capybara and the player.
const OBSTACLES = [
  { name: 'table', x: -2.5, z: -1.5, r: 0.5 },
  { name: 'can', x: 4.3, z: -0.5, r: 0.32 },
  { name: 'tree', x: -4.6, z: -5.4, r: 0.4 },
  { name: 'sign', x: -4.3, z: -2.4, r: 0.35 },
];
const BODY = 0.5;            // half as long as the capybara, with a little room
const MOUTH = 0.72;          // from the middle of the body to the mouth
const EAT_TIME = 3.2;
const DANCE_TIME = 5.5;
const JUMP_TIME = 1.8;       // three hops
const CALM = new Set(['idle', 'rest', 'walk', 'follow', 'toFood']);

function createRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const angleTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const pondDistance = (x, z) => Math.hypot(x - POND.x, z - POND.z);

function createCapy({ level = 'medium', random = Math.random, saved = null } = {}) {
  const settings = LEVELS[level] || LEVELS.medium;
  const between = (low, high) => low + random() * (high - low);
  const capy = {
    x: 0.3, z: -2.4, heading: 0, speed: 0,
    act: 'idle', time: 0, length: 2, target: null, foodId: null,
    needs: {}, digest: null,    // digest: seconds until it has to go, or null
    emote: null, emoteTime: 0, eatingLow: false, clock: 0,
  };
  for (const name of Object.keys(NEEDS)) {
    const value = saved && saved.needs && saved.needs[name];
    capy.needs[name] = Number.isFinite(value) ? clamp(value, 0, 1) : NEEDS[name].start;
  }
  if (saved && Number.isFinite(saved.digest)) capy.digest = Math.max(4, saved.digest);

  let events = [];
  let env = { player: { x: 0, z: 0 }, holding: null, foods: [], poops: [] };
  let brushedFor = 0;           // time left of the last brush stroke
  let swimWait = 0;             // how long it has been asking to swim
  let ownNoise = between(12, 25);
  let lastSaid = -10;
  let greeted = null;           // what the player held when it last got excited
  let best = Infinity;          // the closest it has come to its target, and since when
  let bestAt = 0;
  let petAt = -10;
  let invited = false;          // whether the player sent it swimming

  // own is true when it speaks by itself. Those moments are rare; everything else answers the player.
  function say(sound, own = false) {
    if (!own && capy.clock - lastSaid < 1) return;
    lastSaid = capy.clock;
    if (!own) ownNoise = Math.max(ownNoise, between(18, 40));
    events.push({ type: 'say', sound, own });
  }
  function emote(symbol, seconds) { capy.emote = symbol; capy.emoteTime = seconds; }
  function begin(act, length = Infinity) {
    capy.act = act;
    capy.time = 0;
    capy.length = length;
    best = Infinity;
    bestAt = capy.clock;
    if (!['walk', 'follow', 'toFood', 'toPond', 'swim', 'leave', 'toPoop'].includes(act)) capy.target = null;
  }

  function happiness() {
    const values = Object.values(capy.needs);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    return clamp(0.6 * mean + 0.4 * Math.min(...values) + 0.12 - 0.1 * env.poops.length, 0, 1);
  }
  function wants() {
    const list = Object.keys(NEEDS).filter((name) => capy.needs[name] < WANTS_BELOW)
      .sort((a, b) => capy.needs[a] - capy.needs[b]);
    if (env.poops.length) list.splice(1, 0, 'poop');
    if (happiness() < 0.22) list.push('sad');
    return list;
  }
  // The symbol over its head, or null.
  function bubble() {
    if (capy.emoteTime > 0) return capy.emote;
    if (['eat', 'swim', 'poop', 'shake', 'leave'].includes(capy.act)) return null;
    const list = wants().slice(0, 3);
    return list.length ? list[Math.floor(capy.clock / 4) % list.length] : null;
  }

  // Something it asked for has been done: it dances if life is good, or else hops.
  // It does so silently when the player had no part in it.
  function celebrate(answering = true) {
    if (happiness() > 0.5) dance(answering);
    else jump(answering ? 'excited' : null);
  }
  function dance(answering) {
    begin('dance', DANCE_TIME);
    emote('note', DANCE_TIME);
    if (answering) say('happy');
  }
  function jump(sound = 'excited') {
    begin('jump', JUMP_TIME);
    emote('excited', JUMP_TIME + 0.4);
    if (sound) say(sound);
  }

  const isFree = (x, z, margin = BODY) => x > YARD.minX + margin && x < YARD.maxX - margin
    && z > YARD.minZ + margin && z < YARD.maxZ - margin
    && pondDistance(x, z) > POND.r + margin
    && OBSTACLES.every((o) => Math.hypot(x - o.x, z - o.z) > o.r + margin);
  function freeSpot(near, low, high) {
    for (let i = 0; i < 40; i += 1) {
      const angle = between(0, Math.PI * 2);
      const distance = between(low, high);
      const spot = { x: near.x + Math.sin(angle) * distance, z: near.z + Math.cos(angle) * distance };
      if (isFree(spot.x, spot.z, BODY + 0.1) && Math.hypot(spot.x - env.player.x, spot.z - env.player.z) > 1.1) return spot;
    }
    return { x: 0.3, z: -2 };
  }
  // The point of the bank next to an angle round the pond where there is room to stand.
  function bank(angle) {
    for (let i = 0; i < 24; i += 1) {
      const a = angle + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.27;
      const spot = { x: POND.x + Math.sin(a) * (POND.r + 0.75), z: POND.z + Math.cos(a) * (POND.r + 0.75), angle: a };
      if (isFree(spot.x, spot.z, BODY + 0.05) && Math.hypot(spot.x - env.player.x, spot.z - env.player.z) > 0.9) return spot;
    }
    return { x: POND.x - POND.r - 0.75, z: POND.z, angle: -Math.PI / 2 };
  }
  function goSwimming(asked = false) {
    invited = asked;
    const spot = bank(Math.atan2(capy.x - POND.x, capy.z - POND.z));
    begin('toPond');
    capy.target = spot;
  }

  // ---- walking. Goes round obstacles by aiming beside the first one in the way.
  function walkTo(target, speed, dt, { stopAt = 0.12, water = false, avoidPlayer = true } = {}) {
    const dx = target.x - capy.x;
    const dz = target.z - capy.z;
    const distance = Math.hypot(dx, dz);
    if (distance < stopAt) { capy.speed = 0; return true; }
    let aim = target;
    if (!water) {
      const round = [...OBSTACLES.map((o) => ({ ...o, r: o.r + BODY })), { ...POND, r: POND.r + BODY }];
      if (avoidPlayer) round.push({ ...env.player, r: 0.75 });
      let nearest = distance;
      for (const o of round) {
        const ox = o.x - capy.x;
        const oz = o.z - capy.z;
        const along = (ox * dx + oz * dz) / distance;
        const side = (ox * dz - oz * dx) / distance;   // positive: the obstacle is on one side
        if (along <= 0 || along - o.r > distance || Math.abs(side) >= o.r || along > nearest + o.r) continue;
        if (Math.hypot(target.x - o.x, target.z - o.z) < o.r && along >= distance) continue;
        if (along > nearest) continue;
        nearest = along;
        const gap = Math.hypot(ox, oz);
        const sign = side >= 0 ? 1 : -1;
        // Turn away from its middle just enough to pass, more when already touching.
        const turn = gap <= o.r + 0.02 ? Math.PI / 2 : Math.asin(clamp((o.r + 0.05) / gap, 0, 1));
        const angle = Math.atan2(ox, oz) - sign * turn;
        const step = Math.max(0.4, Math.sqrt(Math.max(0, gap * gap - o.r * o.r)));
        aim = { x: capy.x + Math.sin(angle) * step, z: capy.z + Math.cos(angle) * step };
      }
    }
    const wanted = Math.atan2(aim.x - capy.x, aim.z - capy.z);
    const off = angleTo(capy.heading, wanted);
    capy.heading += clamp(off, -2.6 * dt, 2.6 * dt);
    const going = speed * clamp(1.2 - Math.abs(off), 0, 1);
    capy.speed += (going - capy.speed) * Math.min(1, dt * 6);
    capy.x += Math.sin(capy.heading) * capy.speed * dt;
    capy.z += Math.cos(capy.heading) * capy.speed * dt;
    if (!water) {
      for (const o of [...OBSTACLES, POND]) {
        const gap = Math.hypot(capy.x - o.x, capy.z - o.z) || 1e-3;
        const least = o.r + BODY - 0.06;
        if (gap >= least) continue;
        capy.x = o.x + (capy.x - o.x) / gap * least;
        capy.z = o.z + (capy.z - o.z) / gap * least;
      }
      capy.x = clamp(capy.x, YARD.minX + BODY, YARD.maxX - BODY);
      capy.z = clamp(capy.z, YARD.minZ + BODY, YARD.maxZ - BODY);
    }
    if (distance < best - 0.05) { best = distance; bestAt = capy.clock; }
    return false;
  }
  const isStuck = () => capy.clock - bestAt > 6;
  function face(point, dt) {
    const off = angleTo(capy.heading, Math.atan2(point.x - capy.x, point.z - capy.z));
    if (Math.abs(off) > 0.12) capy.heading += clamp(off, -2.2 * dt, 2.2 * dt);
  }
  function findFood() {
    if (capy.needs.food >= FULL) return null;
    let found = null;
    for (const food of env.foods) {
      const distance = Math.hypot(food.x - capy.x, food.z - capy.z);
      if (!found || distance < found.distance) found = { ...food, distance };
    }
    return found;
  }

  function decide() {
    const food = findFood();
    if (capy.digest !== null && capy.digest <= 0 && env.poops.length < settings.maxPoops) {
      begin('toPoop');
      capy.target = freeSpot(capy, 0.8, 2.4);
    } else if (food) {
      begin('toFood');
      capy.foodId = food.id;
      capy.target = food;
    } else if (capy.needs.swim < WANTS_BELOW && swimWait > 30) {
      goSwimming();
    } else if (isOffered()) {
      begin('follow');
    } else {
      const roll = random();
      const asking = wants().length > 0;
      if (!asking && happiness() > 0.72 && roll < 0.14) dance(false);
      else if (roll < (asking ? 0.4 : 0.2)) begin('follow', between(5, 9));
      else if (roll < 0.72) { begin('walk'); capy.target = freeSpot(capy, 1.2, 5); }
      else if (roll < 0.88 || asking) begin('idle', between(2, 5));
      else begin('rest', between(8, 15));
    }
  }
  const isOffered = () => (env.holding === 'food' && capy.needs.food < FULL)
    || (env.holding === 'brush' && capy.needs.fur < 0.9);

  function tick(dt, now) {
    env = now;
    events = [];
    capy.clock += dt;
    capy.time += dt;
    capy.emoteTime = Math.max(0, capy.emoteTime - dt);
    brushedFor = Math.max(0, brushedFor - dt);
    for (const name of Object.keys(NEEDS)) {
      if (name === 'swim' && capy.act === 'swim') continue;
      capy.needs[name] = Math.max(0, capy.needs[name] - dt / (NEEDS[name].drain * settings.drain));
    }
    if (capy.digest !== null) capy.digest -= dt;
    swimWait = capy.needs.swim < WANTS_BELOW ? swimWait + dt : 0;
    ownNoise -= dt;
    if (ownNoise <= 0) {
      ownNoise = between(28, 65);
      if (CALM.has(capy.act)) say(wants().length ? 'whine' : random() < 0.6 ? 'click' : 'purr', true);
    }

    if (CALM.has(capy.act)) {
      if (!isOffered()) greeted = env.holding ? greeted : null;
      else if (greeted !== env.holding) { greeted = env.holding; jump(); return events; }
      else if (capy.act === 'idle' || capy.act === 'rest' || capy.act === 'walk') begin('follow');
      if ((capy.act === 'walk' || capy.act === 'rest') && findFood()) decide();
    }

    const over = capy.time >= capy.length;
    switch (capy.act) {
      case 'walk':
        if (walkTo(capy.target, 0.55, dt, { stopAt: 0.2 }) || isStuck()) begin('idle', between(1, 4));
        break;
      case 'follow': {
        const near = Math.hypot(env.player.x - capy.x, env.player.z - capy.z);
        if (near < 1.25) { capy.speed = 0; face(env.player, dt); }
        else if (walkTo(env.player, isOffered() ? 1 : 0.6, dt, { stopAt: 1.2, avoidPlayer: false }) || isStuck()) {
          if (isStuck()) { begin('walk'); capy.target = freeSpot(capy, 1, 3); }
        }
        if (over || (capy.length === Infinity && !isOffered())) begin('idle', 1);
        break;
      }
      case 'toFood': {
        const food = env.foods.find((f) => f.id === capy.foodId);
        if (!food || capy.needs.food >= FULL) { begin('idle', 0.5); break; }
        const distance = Math.hypot(food.x - capy.x, food.z - capy.z);
        if (distance < MOUTH + 0.1) {
          capy.speed = 0;
          face(food, dt);
          const off = angleTo(capy.heading, Math.atan2(food.x - capy.x, food.z - capy.z));
          if (Math.abs(off) < 0.2) { events.push({ type: 'ate', id: food.id }); eat(true); }
        } else {
          walkTo(food, 0.95, dt, { stopAt: MOUTH + 0.06, avoidPlayer: false });
          if (isStuck()) { events.push({ type: 'unreachable', id: food.id }); begin('idle', 1); }
        }
        break;
      }
      case 'eat':
        capy.speed = 0;
        if (over) {
          capy.needs.food = Math.min(1, capy.needs.food + 0.3);
          if (capy.digest === null) capy.digest = between(...settings.digest);
          if (capy.needs.food >= WANTS_BELOW) celebrate();
          else { emote('heart', 1.5); begin('idle', 0.6); }
        }
        break;
      case 'toPoop':
        if (walkTo(capy.target, 0.8, dt, { stopAt: 0.2 }) || isStuck() || capy.time > 9) begin('poop', 2.6);
        break;
      case 'poop':
        capy.speed = 0;
        if (over) {
          capy.digest = null;
          events.push({ type: 'poop', ...poopSpot() });
          begin('walk');
          capy.target = freeSpot(capy, 1.2, 3);
        }
        break;
      case 'toPond':
        if (walkTo(capy.target, 0.9, dt, { stopAt: 0.2, avoidPlayer: false }) || isStuck()) {
          begin('swim');
          swimPoint(true);
          capy.length = between(13, 18);
          events.push({ type: 'splash' });
        }
        break;
      case 'swim':
        capy.needs.swim = Math.min(1, capy.needs.swim + dt * 0.09);
        if (walkTo(capy.target, 0.55, dt, { stopAt: 0.25, water: true })) swimPoint();
        if (over && capy.needs.swim > 0.95) {
          begin('leave');
          const out = bank(Math.atan2(env.player.x - POND.x, env.player.z - POND.z));
          capy.target = out;
        }
        break;
      case 'leave':
        // From inside the pond any straight line to the bank is clear.
        if (walkTo(capy.target, 0.6, dt, { stopAt: 0.2, water: true })) begin('shake', 1.3);
        break;
      case 'shake':
        capy.speed = 0;
        if (over) celebrate(invited);
        break;
      case 'brushed':
        capy.speed = 0;
        if (brushedFor <= 0 && capy.time > 0.5) begin('idle', 1.5);
        break;
      default:                  // idle, rest, jump, dance, petted, refuse
        capy.speed = 0;
        if (capy.act === 'idle' && Math.hypot(env.player.x - capy.x, env.player.z - capy.z) < 2.5 && wants().length) face(env.player, dt);
        if (over) decide();
    }
    return events;
  }
  function swimPoint(first = false) {
    const angle = first ? Math.atan2(capy.x - POND.x, capy.z - POND.z) : between(0, Math.PI * 2);
    const r = first ? 0.9 : between(0.3, POND.r - 0.85);
    capy.target = { x: POND.x + Math.sin(angle) * r, z: POND.z + Math.cos(angle) * r };
  }
  function poopSpot() {
    // Behind it, but never where nobody can reach.
    const spot = { x: capy.x - Math.sin(capy.heading) * 0.62, z: capy.z - Math.cos(capy.heading) * 0.62 };
    for (const o of [...OBSTACLES, POND]) {
      const gap = Math.hypot(spot.x - o.x, spot.z - o.z) || 1e-3;
      if (gap < o.r + 0.2) {
        spot.x = o.x + (spot.x - o.x) / gap * (o.r + 0.2);
        spot.z = o.z + (spot.z - o.z) / gap * (o.r + 0.2);
      }
    }
    spot.x = clamp(spot.x, YARD.minX + 0.35, YARD.maxX - 0.35);
    spot.z = clamp(spot.z, YARD.minZ + 0.35, YARD.maxZ - 0.35);
    return spot;
  }
  function eat(low) {
    begin('eat', EAT_TIME);
    capy.eatingLow = low;
    say('munch');
  }

  // ---- what the player does. Each returns whether the capybara took part, except brush.
  const isBusy = () => ['eat', 'poop', 'toPoop', 'swim', 'leave', 'shake', 'toPond'].includes(capy.act);
  const act = {
    feed() {
      if (isBusy()) return false;
      if (capy.needs.food >= FULL) {
        if (capy.act !== 'refuse') { begin('refuse', 1.3); emote('full', 1.8); say('grunt'); }
        return false;
      }
      eat(false);
      return true;
    },
    // Call every frame while the brush strokes the fur. Returns 'done' when the last tangle goes.
    brush(dt) {
      if (isBusy() || capy.act === 'jump') return null;
      if (capy.act !== 'brushed' && !(capy.act === 'dance')) begin('brushed');
      brushedFor = 0.7;
      const before = capy.needs.fur;
      capy.needs.fur = Math.min(1, before + dt / 9);
      capy.needs.love = Math.min(1, capy.needs.love + dt / 40);
      if (capy.clock - lastSaid > 3.2) say(random() < 0.5 ? 'purr' : 'click');
      if (before < 1 && capy.needs.fur >= 1) { celebrate(); return 'done'; }
      return 'brushing';
    },
    pet() {
      if (capy.clock - petAt < 0.9) return false;
      petAt = capy.clock;
      const before = capy.needs.love;
      capy.needs.love = Math.min(1, before + 0.17);
      say(random() < 0.5 ? 'click' : 'purr');
      if (isBusy()) { emote('heart', 1.4); return true; }
      if (before < 0.97 && capy.needs.love >= 0.97) celebrate();
      else if (capy.act !== 'dance' && capy.act !== 'jump') { begin('petted', 1.8); emote('heart', 1.8); }
      return true;
    },
    // Showing it the pond.
    invite() {
      if (isBusy() || capy.needs.swim > 0.9) return false;
      goSwimming(true);
      emote('excited', 1.6);
      say('excited');
      return true;
    },
    cleaned() {                 // a poop went in the trash can
      capy.needs.love = Math.min(1, capy.needs.love + 0.06);
      if (!isBusy()) jump('happy');
      else emote('heart', 1.5);
    },
    startle() {                 // something hit it
      if (isBusy()) return;
      begin('idle', 1.2);
      emote('excited', 1);
      say('bark');
    },
  };
  // Player actions happen between ticks, so what they say waits for the next one.
  const queued = [];
  for (const name of Object.keys(act)) {
    const run = act[name];
    act[name] = (...values) => {
      events = [];
      const result = run(...values);
      queued.push(...events);
      return result;
    };
  }

  return Object.assign(capy, act, {
    tick: (dt, now) => { const before = queued.splice(0); return [...before, ...tick(dt, now)]; },
    happiness, wants, bubble, jump: () => jump(), dance: () => dance(true),
    save: () => ({ needs: { ...capy.needs }, digest: capy.digest }),
  });
}

// What an absence does: needs run down at a tenth of the speed and never below a quarter, so that
// coming back is a welcome and not a punishment.
function restAway(needs, seconds, level) {
  const settings = LEVELS[level] || LEVELS.medium;
  const result = {};
  for (const name of Object.keys(NEEDS)) {
    const now = Number.isFinite(needs[name]) ? clamp(needs[name], 0, 1) : NEEDS[name].start;
    result[name] = Math.min(now, Math.max(0.25, now - Math.max(0, seconds) / (NEEDS[name].drain * settings.drain * 10)));
  }
  return result;
}

if (typeof module !== 'undefined') {
  module.exports = { createCapy, createRandom, restAway, LEVELS, NEEDS, POND, YARD, OBSTACLES, WANTS_BELOW, pondDistance };
}
