'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createCapy, createRandom, restAway, LEVELS, POND, YARD, OBSTACLES, pondDistance } = require('../capy.js');

const STEP = 1 / 30;
const IN_WATER = new Set(['swim', 'leave', 'toPond', 'shake']);

function start(seed, level = 'medium', saved = null) {
  const random = createRandom(seed);
  const capy = createCapy({ level, random, saved });
  const env = { player: { x: 0, z: 0 }, holding: null, foods: [], poops: [] };
  const log = [];
  const run = (seconds, each = () => {}) => {
    for (let t = 0; t < seconds; t += STEP) {
      each(t);
      for (const event of capy.tick(STEP, env)) {
        log.push({ ...event, at: capy.clock });
        if (event.type === 'ate') env.foods = env.foods.filter((f) => f.id !== event.id);
        if (event.type === 'poop') env.poops.push({ x: event.x, z: event.z });
      }
    }
  };
  return { capy, env, log, run, random };
}
const until = (game, done, limit = 60) => {
  for (let t = 0; t < limit && !done(); t += STEP) game.run(STEP / 2);
  assert.ok(done(), `still ${game.capy.act} after ${limit} s`);
};

for (const level of Object.keys(LEVELS)) {
  test(`left alone for ten minutes on ${level}, it stays in the yard and keeps moving`, () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const game = start(seed, level);
      const acts = new Set();
      let distance = 0;
      let last = { x: game.capy.x, z: game.capy.z };
      game.run(600, () => {
        const { capy } = game;
        acts.add(capy.act);
        const step = Math.hypot(capy.x - last.x, capy.z - last.z);
        assert.ok(step < 0.2, `jumped ${step} m during ${capy.act}`);
        distance += step;
        last = { x: capy.x, z: capy.z };
        assert.ok(capy.x > YARD.minX && capy.x < YARD.maxX && capy.z > YARD.minZ && capy.z < YARD.maxZ);
        for (const o of OBSTACLES) assert.ok(Math.hypot(capy.x - o.x, capy.z - o.z) > o.r + 0.25, `inside the ${o.name}`);
        if (!IN_WATER.has(capy.act)) assert.ok(pondDistance(capy.x, capy.z) > POND.r, `in the pond during ${capy.act}`);
      });
      assert.ok(distance > 40, `only walked ${distance} m`);
      assert.ok(acts.has('swim'), 'it takes itself swimming in the end');
      const own = game.log.filter((e) => e.type === 'say');
      assert.ok(own.every((e) => e.own), 'every sound was its own idea');
      assert.ok(own.length >= 5 && own.length <= 24, `${own.length} sounds in ten minutes`);
    }
  });
}

test('it finds food anywhere it can reach, eats it, then poops once', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const game = start(seed);
    const { env, random } = game;
    let spot;
    do {
      spot = { id: 1, x: -5.6 + random() * 11.2, z: -7.2 + random() * 10.4 };
    } while (pondDistance(spot.x, spot.z) < POND.r || OBSTACLES.some((o) => Math.hypot(spot.x - o.x, spot.z - o.z) < o.r + 0.1));
    env.foods.push(spot);
    const before = game.capy.needs.food;
    until(game, () => env.foods.length === 0, 90);
    until(game, () => game.capy.act !== 'eat');
    assert.ok(game.capy.needs.food > before);
    until(game, () => env.poops.length === 1);
    assert.ok(pondDistance(env.poops[0].x, env.poops[0].z) > POND.r);
    game.run(60);
    assert.strictEqual(env.poops.length, 1);
  }
});

test('it asks for food, jumps when food appears, comes over, and dances once fed', () => {
  const game = start(3);
  assert.strictEqual(game.capy.wants()[0], 'food');
  assert.strictEqual(game.capy.bubble(), 'food');
  game.env.player = { x: -2, z: 0.5 };
  game.env.holding = 'food';
  until(game, () => game.capy.act === 'jump', 10);
  until(game, () => Math.hypot(game.capy.x + 2, game.capy.z - 0.5) < 1.3, 20);
  assert.ok(game.capy.feed());
  game.env.holding = null;
  until(game, () => game.capy.act === 'dance', 5);
  assert.strictEqual(game.capy.bubble(), 'note');
});

test('it refuses food when full', () => {
  const game = start(4, 'medium', { needs: { food: 1, fur: 1, swim: 1, love: 1 } });
  game.run(1);
  assert.strictEqual(game.capy.feed(), false);
  assert.strictEqual(game.capy.bubble(), 'full');
});

test('brushing fills the fur in about as long as it is short of', () => {
  const game = start(5);
  let done = false;
  game.run(8, () => { if (game.capy.brush(STEP) === 'done') done = true; });
  assert.ok(done);
  assert.ok(game.log.some((e) => e.type === 'say'));
  assert.ok(!game.capy.wants().includes('fur'));
});

test('invited to the pond it swims, gets out and no longer wants to', () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    const game = start(seed, 'medium', { needs: { food: 0.9, fur: 0.9, swim: 0.2, love: 0.9 } });
    game.run(seed);
    if (!['toPond', 'swim'].includes(game.capy.act)) assert.ok(game.capy.invite());
    until(game, () => game.capy.act === 'swim', 40);
    until(game, () => game.capy.act === 'dance', 60);
    assert.ok(pondDistance(game.capy.x, game.capy.z) > POND.r);
    assert.ok(game.capy.needs.swim > 0.8);
  }
});

test('poop makes it less happy until it is cleaned up', () => {
  const game = start(6);
  game.run(1);
  const clean = game.capy.happiness();
  game.env.poops.push({ x: 0, z: 1 });
  game.run(0.1);
  assert.ok(game.capy.happiness() < clean);
  assert.ok(game.capy.wants().includes('poop'));
  game.env.poops.length = 0;
  game.capy.cleaned();
  game.run(0.1);
  assert.strictEqual(game.capy.act, 'jump');
});

test('petting too fast counts once', () => {
  const game = start(7);
  game.run(1);
  assert.ok(game.capy.pet());
  assert.strictEqual(game.capy.pet(), false);
});

test('time away runs needs down gently', () => {
  const week = restAway({ food: 1, fur: 0.1, swim: 1, love: 1 }, 7 * 86400, 'hard');
  assert.strictEqual(week.food, 0.25);
  assert.strictEqual(week.fur, 0.1);
  assert.deepStrictEqual(restAway({ food: 1, fur: 1, swim: 1, love: 1 }, 0, 'easy').food, 1);
});
