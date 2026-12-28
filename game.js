'use strict';
/* global THREE, POND, YARD, OBSTACLES, CAN, WATER_LEVEL, LEVELS, createCapy, restAway, createRandom, pondDistance,
   groundHeight, paintAtlas, createPicture, createWorld, createCapybara, createSounds */

const EYE_HEIGHT = 1.6;    // metres, laptop only; the headset knows the real height
const VR_LIFT = 0.15;      // metres added to the real height in a headset
const WALK_SPEED = 2.2;    // metres per second
const TURN_SPEED = 2;      // radians per second with the stick pushed all the way
const DEAD_ZONE = 0.15;
const PLAYER = 0.25;       // half as wide as the player
const REACH = { near: 0.17, bucket: 1.7, item: 3.2, capy: 2.6, pond: 9 };
const MOST_FOOD = 8;       // pieces lying about at once
const SAVE_KEY = 'capy-vr-save';

const $ = (id) => document.getElementById(id);
const options = new URLSearchParams(location.search);

// ---- renderer. The scale is for the Quest 2; ?scale=1 goes back to the browser's own size.
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.xr.enabled = true;
const scale = Number(options.get('scale'));
renderer.xr.setFramebufferScaleFactor(scale >= 0.5 && scale <= 2 ? scale : 1.2);
renderer.xr.setFoveation(0.5);
document.body.prepend(renderer.domElement);
const canvas = renderer.domElement;

// ---- scene. The rig is the player's body; the camera and controllers are its children.
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfe3f5);
scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x8a9a60, 2.1));
const sun = new THREE.DirectionalLight(0xfff1d6, 1.9);
sun.position.set(4, 9, 5);
scene.add(sun);
const rig = new THREE.Group();
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 200);
rig.add(camera);
scene.add(rig);

const atlas = paintAtlas();
const world = createWorld(scene, atlas);
const pet = createCapybara();
scene.add(pet.group);
const bubble = createPicture(atlas, 0.36);
const hint = createPicture(atlas, 0.13, { onTop: true });
const arrow = createPicture(atlas, 0.2, { onTop: true });
scene.add(bubble, hint, arrow);

// ---- the saved game. Private windows and file:// may refuse storage; the game then just starts fresh.
function readSave() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { return null; }
}
let startedOver = false;
function writeSave() {
  if (startedOver || !begun) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      version: 1, at: Date.now(), level, capy: capy.save(),
      poops: items.filter((item) => item.kind === 'poop').map((item) => {
        const p = item.holder ? { x: 1.5, z: 1 } : item.mesh.position;
        return [p.x, p.z];
      }),
    }));
  } catch { /* nothing to do about it */ }
}

const random = options.has('seed') ? createRandom(Number(options.get('seed'))) : Math.random;
let level = 'medium';
let begun = false;         // false while the capybara only wanders behind the menu
let capy = createCapy({ random });
let clock = 0;

// ---- things to hold: food, poops and the brush
const items = [];
let nextId = 1;
const FOODS = ['carrot', 'melon', 'corn'];
let nextFood = 0;
function addItem(kind, shape, position) {
  const mesh = world.shapes[shape]();
  mesh.position.copy(position);
  mesh.rotation.order = 'YXZ';
  scene.add(mesh);
  const item = { id: nextId, kind, mesh, holder: null, still: true, velocity: new THREE.Vector3(), spin: 0, idle: 0, home: false };
  nextId += 1;
  items.push(item);
  return item;
}
function removeItem(item) {
  if (item.holder) { item.holder.item = null; item.holder = null; }
  scene.remove(item.mesh);
  items.splice(items.indexOf(item), 1);
}
const brush = addItem('brush', 'brush', world.brushHome);
function putBrushBack() {
  brush.mesh.position.copy(world.brushHome);
  brush.mesh.rotation.set(0, world.brushTurn, 0);
  brush.still = true;
  brush.home = true;
}
putBrushBack();
function addPoop(x, z) {
  const item = addItem('poop', 'poop', new THREE.Vector3(x, groundHeight(x, z), z));
  item.mesh.rotation.y = random() * 6;
  return item;
}

const isFood = (item) => item.kind === 'food';
const HALF = { food: 0.03, brush: 0.034, poop: 0 };   // how high the middle lies above the ground

function flyTo(item, dt) {         // one short slice of falling
  const p = item.mesh.position;
  const before = p.y;
  item.velocity.y -= 9.8 * dt;
  p.addScaledVector(item.velocity, dt);
  item.mesh.rotation.x += item.spin * dt;

  const gap = Math.hypot(p.x - CAN.x, p.z - CAN.z);
  if (before >= CAN.top && p.y < CAN.top && gap < CAN.opening + 0.05 && item.kind !== 'brush') return throwAway(item);
  for (const o of OBSTACLES) {
    const top = { can: CAN.top, table: 0.72, sign: 1.5, tree: 2 }[o.name];
    const away = Math.hypot(p.x - o.x, p.z - o.z) || 1e-3;
    if (p.y > top || away > o.r) continue;
    p.x = o.x + (p.x - o.x) / away * o.r;
    p.z = o.z + (p.z - o.z) / away * o.r;
    item.velocity.x *= -0.3;
    item.velocity.z *= -0.3;
  }
  for (const [axis, low, high] of [['x', YARD.minX, YARD.maxX], ['z', YARD.minZ, YARD.maxZ]]) {
    if (p[axis] > low + 0.12 && p[axis] < high - 0.12) continue;
    p[axis] = THREE.MathUtils.clamp(p[axis], low + 0.12, high - 0.12);
    item.velocity[axis] *= -0.3;
  }
  if (isFood(item) && pet.mouth(v1).distanceTo(p) < 0.26 && item.age > 0.12 && capy.feed()) return eaten(item);
  if (!item.hit && item.velocity.length() > 2 && item.age > 0.1 && pet.distance(p) < 0.03) {
    item.hit = true;
    if (!isFood(item)) capy.startle();
    item.velocity.multiplyScalar(-0.2);
  }
  if (p.y < WATER_LEVEL && pondDistance(p.x, p.z) < POND.r - 0.05) return intoPond(item);
  const ground = groundHeight(p.x, p.z) + HALF[item.kind];
  if (p.y <= ground) {
    p.y = ground;
    if (item.velocity.y < -1.2) {
      item.velocity.multiplyScalar(0.35);
      item.velocity.y = Math.abs(item.velocity.y);
      item.spin *= 0.4;
    } else {
      item.still = true;
      item.velocity.set(0, 0, 0);
      item.mesh.rotation.x = item.mesh.rotation.z = 0;
    }
  }
  return null;
}
function intoPond(item) {
  const p = item.mesh.position;
  world.ripple(p.x, p.z);
  world.burst(p.clone().setY(0), 0xcdeefb, 8, { up: 2 });
  play('splash', p, 0.6);
  if (item.kind === 'food') removeItem(item);
  else if (item.kind === 'brush') putBrushBack();
  else {                             // it washes up on the bank nearest the player
    const a = Math.atan2(head().x - POND.x, head().z - POND.z);
    p.set(POND.x + Math.sin(a) * (POND.r + 0.45), 0, POND.z + Math.cos(a) * (POND.r + 0.45));
    item.still = true;
    item.mesh.rotation.set(0, 0, 0);
  }
}
function throwAway(item) {
  play('clunk', item.mesh.position);
  const wasPoop = item.kind === 'poop';
  removeItem(item);
  if (wasPoop) capy.cleaned();
}
function eaten(item) {
  pet.chew(item.mesh);
  crumbs = item.mesh.geometry === world.shapes.melon().geometry ? 0xee4556 : 0xf0a040;
  removeItem(item);
}
let crumbs = 0xf0a040;

// ---- holding. A holder is a hand, or the camera on a laptop.
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
function createHolder(space, rest) {
  return { space, rest, item: null, button: null, trail: [], stroking: false, touched: 0, speed: 0, last: new THREE.Vector3(), target: null, pull: 1 };
}
function aim(holder) {
  holder.space.updateWorldMatrix(true, false);
  raycaster.set(v1.setFromMatrixPosition(holder.space.matrixWorld).clone(), new THREE.Vector3(0, 0, -1).transformDirection(holder.space.matrixWorld));
  return raycaster.ray;
}
// What the holder points at or touches: { kind, item, at }.
function findTarget(holder, inVr) {
  const ray = aim(holder);
  const spots = [];
  if (!holder.item) {
    spots.push({ kind: 'bucket', at: world.bucket, r: 0.2, reach: inVr ? REACH.bucket : REACH.item });
    for (const item of items) {
      if (item.holder) continue;
      spots.push({ kind: item.kind, item, at: item.mesh.position, r: 0.09, reach: item.home && inVr ? REACH.bucket : REACH.item });
    }
  } else if (kindHeld(holder) === 'poop' || kindHeld(holder) === 'food') {
    spots.push({ kind: 'can', at: v3.set(CAN.x, 0.5, CAN.z).clone(), r: 0.36, reach: 4.2 });
  }
  let found = null;
  let best = Infinity;
  for (const spot of spots) {
    const gap = ray.origin.distanceTo(spot.at);
    let score;
    if (inVr && gap < spot.r + REACH.near) score = gap - 1;    // touching beats pointing
    else {
      const along = v1.copy(spot.at).sub(ray.origin).dot(ray.direction);
      if (along < 0.1 || along > spot.reach) continue;
      const off = ray.distanceToPoint(spot.at) - spot.r;
      if (off > 0.05 + along * 0.02) continue;
      score = along + Math.max(0, off) * 4;
      if (spot.kind === 'poop' && off < 0) score -= 1;           // it often lies right beside the capybara
    }
    if (score < best) { best = score; found = spot; }
  }
  const body = raycaster.intersectObjects(pet.solids, false)[0];
  if (body && body.distance < REACH.capy + (inVr ? 0 : 0.5) && body.distance < best) {
    best = body.distance;
    found = { kind: 'capy', at: body.point };
  }
  if (!found && !holder.item && ray.direction.y < -0.02) {
    const along = (WATER_LEVEL - ray.origin.y) / ray.direction.y;
    ray.at(along, v2);
    if (along < REACH.pond && pondDistance(v2.x, v2.z) < POND.r) found = { kind: 'pond', at: v2.clone() };
  }
  return found;
}
const kindHeld = (holder) => holder.item && holder.item.kind;

function grab(holder, item, button) {
  item.holder = holder;
  item.still = false;
  item.home = false;
  item.hit = false;
  holder.item = item;
  holder.button = button;
  holder.pull = 0;           // flies to the hand over a moment
  holder.from = item.mesh.position.clone();
  holder.trail.length = 0;
  play('pop', item.mesh.position);
}
function letGo(holder, velocity) {
  const item = holder.item;
  holder.item = null;
  holder.stroking = false;
  item.holder = null;
  item.still = false;
  item.age = 0;
  item.idle = 0;
  item.velocity.copy(velocity).clampLength(0, 9);
  item.spin = Math.min(8, velocity.length() * 2);
  if (item.kind === 'poop') helpIntoCan(item);
}
// Throwing in VR is hard to judge, so a throw that would land close to the can goes in.
function helpIntoCan(item) {
  const p = item.mesh.position;
  const u = item.velocity;
  const height = p.y - CAN.top;
  const under = u.y * u.y + 2 * 9.8 * height;
  if (under < 0) return;
  const t = (u.y + Math.sqrt(under)) / 9.8;
  if (t < 0.02) return;
  if (Math.hypot(p.x + u.x * t - CAN.x, p.z + u.z * t - CAN.z) > 0.75) return;
  u.x = (CAN.x - p.x) / t;
  u.z = (CAN.z - p.z) / t;
}
function toss(holder, to, height = 0.5) {     // a neat arc to a place
  const p = holder.item.mesh.position;
  const peak = Math.max(p.y, to.y) + height;
  const up = Math.sqrt(2 * 9.8 * (peak - p.y));
  const t = up / 9.8 + Math.sqrt(2 * (peak - to.y) / 9.8);
  letGo(holder, v3.set((to.x - p.x) / t, up, (to.z - p.z) / t));
}

// A button on something with an empty hand. True if anything happened.
function reachFor(holder, target, button) {
  if (!target) return false;
  switch (target.kind) {
    case 'bucket': {
      const lying = items.filter((item) => isFood(item) && !item.holder);
      if (lying.length >= MOST_FOOD) removeItem(lying[0]);
      const item = addItem('food', FOODS[nextFood], world.bucket);
      nextFood = (nextFood + 1) % FOODS.length;
      grab(holder, item, button);
      return true;
    }
    case 'capy':
      return petCapybara(target.at);
    case 'pond':
      world.ripple(target.at.x, target.at.z);
      world.burst(target.at, 0xcdeefb, 10, { up: 2.2 });
      play('splash', target.at, 0.5);
      capy.invite();
      return true;
    default:
      grab(holder, target.item, button);
      return true;
  }
}
function petCapybara(at) {
  if (!capy.pet()) return false;
  world.burst(at, 0xff8fae, 5, { speed: 0.35, up: 0.8, fall: 1.5 });
  return true;
}

// ---- pressing, on a laptop: the first click picks up, the next one uses it.
const laptop = createHolder(camera, new THREE.Vector3(0.26, -0.24, -0.62));
function pressLaptop(button) {
  const target = findTarget(laptop, false);
  if (!laptop.item) { if (button === 'trigger') reachFor(laptop, target, button); return; }
  const kind = laptop.item.kind;
  if (button === 'grip') { letGo(laptop, camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(0.8)); return; }
  if (target && target.kind === 'capy' && kind === 'food') {
    if (capy.feed()) eaten(laptop.item);
    return;
  }
  if (kind === 'brush') {
    if (target && target.kind === 'capy') { laptop.stroking = true; return; }
    aim(laptop);
    if (raycaster.ray.distanceToPoint(world.brushHome) < 0.5) { laptop.item.holder = null; laptop.item = null; putBrushBack(); play('pop', world.brushHome); return; }
  }
  if (target && target.kind === 'can') { toss(laptop, v2.set(CAN.x, CAN.top, CAN.z)); return; }
  letGo(laptop, camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(3.2).add(v2.set(0, 1.4, 0)));
}

// ---- pressing, in the headset: hold to hold, let go to drop or throw.
function pressHand(hand, button) {
  if (paused || button === 'stick') return;
  if (hand.holder.item || (button !== 'trigger' && button !== 'grip')) return;
  if (reachFor(hand.holder, findTarget(hand.holder, true), button)) vibrate(hand);
}
function releaseHand(hand, button) {
  const { holder } = hand;
  if (!holder.item || holder.button !== button) return;
  letGo(holder, paused ? new THREE.Vector3() : trailVelocity(holder));
}
function trailVelocity(holder) {     // the average over the last tenth of a second
  const { trail } = holder;
  if (trail.length < 2) return new THREE.Vector3();
  const [first, last] = [trail[0], trail[trail.length - 1]];
  return last.at.clone().sub(first.at).divideScalar(Math.max(0.02, last.time - first.time));
}

// How fast a hand moves, smoothed, so that turning round at the end of a stroke is not a stop.
function trackSpeed(holder, at, dt) {
  const now = Math.min(4, at.distanceTo(holder.last) / Math.max(dt, 1e-3));
  holder.speed += (now - holder.speed) * Math.min(1, dt * 6);
  holder.last.copy(at);
}
function updateHolder(holder, dt, inVr) {
  holder.space.updateWorldMatrix(true, false);
  const { item } = holder;
  const hand = v3.copy(holder.rest).applyMatrix4(holder.space.matrixWorld).clone();
  holder.target = findTarget(holder, inVr);
  if (!item) {
    // An empty hand that strokes the fur pets it.
    trackSpeed(holder, hand, dt);
    if (inVr && holder.speed > 0.12 && pet.distance(hand) < 0.07) holder.touched += dt;
    else holder.touched = Math.max(0, holder.touched - dt * 0.5);
    if (holder.touched > 0.15 && petCapybara(hand)) { holder.touched = 0; if (holder.hand) vibrate(holder.hand); }
    return;
  }
  holder.pull = Math.min(1, holder.pull + dt * 6);
  const { mesh } = item;
  let onFur = null;
  if (item.kind === 'brush' && !inVr && holder.stroking && holder.target && holder.target.kind === 'capy') onFur = holder.target.at;
  if (onFur) {
    mesh.position.copy(onFur).add(v1.set(0, 0.03, 0)).addScaledVector(v2.set(Math.sin(capy.heading), 0, Math.cos(capy.heading)), Math.sin(clock * 9) * 0.09);
  } else {
    mesh.position.copy(hand);
    if (holder.pull < 1) mesh.position.lerpVectors(holder.from, hand, THREE.MathUtils.smoothstep(holder.pull, 0, 1));
  }
  mesh.quaternion.setFromRotationMatrix(holder.space.matrixWorld);
  if (item.kind === 'poop') mesh.rotation.set(0, rig.rotation.y, 0);   // it stays upright
  if (!inVr && item.kind === 'food') mesh.rotateY(0.6);
  holder.trail.push({ at: mesh.position.clone(), time: clock });
  while (holder.trail.length > 2 && clock - holder.trail[0].time > 0.1) holder.trail.shift();

  if (item.kind === 'brush') {
    trackSpeed(holder, mesh.position, dt);
    const touching = onFur || (inVr && holder.speed > 0.08 && pet.distance(v1.set(0, 0, -0.045).applyMatrix4(mesh.matrixWorld)) < 0.09);
    if (touching) stroke(holder, dt);
  } else if (item.kind === 'food' && inVr && holder.pull === 1) {
    if (pet.mouth(v1).distanceTo(mesh.position) < 0.19) {
      if (capy.feed()) { eaten(item); if (holder.hand) vibrate(holder.hand); }
    }
  }
}
let nextStroke = 0;
function stroke(holder, dt) {
  if (!capy.brush(dt)) return;
  if (clock < nextStroke) return;
  nextStroke = clock + 0.33;
  play('stroke', holder.item.mesh.position);
  world.burst(holder.item.mesh.position, capy.needs.fur < 0.95 && random() < 0.5 ? 0x7c8a34 : 0xc79a66, 4, { speed: 0.3, up: 0.6, fall: 2 });
  if (holder.hand) vibrate(holder.hand, 0.15, 25);
}

// ---- the world going round
let nextRipple = 0;
let nextSave = 5;
let nextCrumb = 0;
function update(dt) {
  clock += dt;
  const inVr = renderer.xr.isPresenting;
  const at = head(v2).clone();
  if (begun) {
    if (inVr) for (const hand of hands) { if (hand.source) updateHolder(hand.holder, dt, true); }
    else updateHolder(laptop, dt, false);
  }

  for (const item of [...items]) {
    if (item.holder) continue;
    item.age = (item.age || 0) + dt;
    if (!item.still) {
      const slices = Math.ceil(dt / 0.005);
      for (let i = 0; i < slices && !item.still && !item.holder && items.includes(item); i += 1) flyTo(item, dt / slices);
    } else if (item.kind === 'brush' && !item.home) {
      item.idle += dt;
      if (item.idle > 8) putBrushBack();       // it finds its own way back to the table
    }
  }

  const held = [laptop, ...hands.map((h) => h.holder)].map(kindHeld).filter(Boolean);
  const poops = items.filter((item) => item.kind === 'poop');
  const events = capy.tick(dt, {
    player: { x: at.x, z: at.z },
    holding: held.includes('food') ? 'food' : held.includes('brush') ? 'brush' : null,
    foods: items.filter((item) => isFood(item) && item.still && !item.holder).map((item) => ({ id: item.id, x: item.mesh.position.x, z: item.mesh.position.z })),
    poops: poops.map((item) => ({ x: item.mesh.position.x, z: item.mesh.position.z })),
  });
  for (const event of events) {
    const item = event.id && items.find((i) => i.id === event.id);
    if (event.type === 'say' && begun) play(event.sound, pet.mouth(v1), event.own ? 0.6 : 1);
    else if (event.type === 'ate' && item) eaten(item);
    else if (event.type === 'unreachable' && item) removeItem(item);
    else if (event.type === 'poop' && begun) { addPoop(event.x, event.z); play('plop', { x: event.x, y: 0, z: event.z }, 0.7); }
    else if (event.type === 'splash') {
      const p = v1.set(capy.x + (POND.x - capy.x) * 0.35, 0, capy.z + (POND.z - capy.z) * 0.35);
      world.burst(p, 0xcdeefb, 16, { up: 2.4 });
      world.ripple(p.x, p.z);
      if (begun) play('splash', p, 0.6);
    }
  }

  pet.update(dt, capy, groundHeight, WATER_LEVEL, at);
  pet.group.updateMatrixWorld(true);
  if (pondDistance(capy.x, capy.z) < POND.r - 0.4 && clock > nextRipple) {
    nextRipple = clock + 0.5;
    world.ripple(capy.x, capy.z);
  }
  if (capy.act === 'shake' && clock > nextRipple) {
    nextRipple = clock + 0.1;
    world.burst(v1.set(capy.x, 0.5, capy.z), 0xcdeefb, 5, { speed: 1.8, up: 1.2 });
  }
  if (capy.act === 'eat' && clock > nextCrumb) {
    nextCrumb = clock + 0.32;
    world.burst(pet.mouth(v1), crumbs, 3, { speed: 0.4, up: 0.5 });
  }

  // pictures
  bubble.show(begun ? capy.bubble() : null);
  pet.top(v1);
  bubble.position.set(v1.x, Math.max(v1.y, 0.35) + 0.25 + Math.sin(clock * 2) * 0.012, v1.z);
  bubble.quaternion.copy(facing(bubble.position, at));
  showHint(at, inVr);

  const shadows = [];
  if (pondDistance(capy.x, capy.z) > POND.r) shadows.push([capy.x, capy.z, capy.heading, 0.36, 0.72]);
  for (const item of items) {
    const p = item.mesh.position;
    if (!item.home && !item.holder && pondDistance(p.x, p.z) > POND.r) shadows.push([p.x, p.z, 0, 0.11, 0.11]);
  }
  world.showShadows(shadows);
  world.showNeeds(capy.needs);
  world.update(dt, clock, held.includes('poop') || items.some((item) => item.kind === 'poop' && !item.still && !item.holder));

  if (audio) sounds.listen(at, camera.getWorldDirection(v1));
  if (begun && clock > nextSave) { nextSave = clock + 5; writeSave(); }
}
const look = new THREE.Matrix4();
const facingTurn = new THREE.Quaternion();
function facing(from, to) {          // upright, turned towards the player
  look.lookAt(v3.set(to.x, from.y + (to.y - from.y) * 0.35, to.z), from, THREE.Object3D.DEFAULT_UP);
  return facingTurn.setFromRotationMatrix(look);
}
// A small picture of the button to press, over whatever is pointed at. With something in the hand,
// an arrow over the place it goes.
function showHint(at, inVr) {
  let shown = null;
  let goal = null;
  const holders = inVr ? hands.filter((h) => h.source).map((h) => h.holder) : [laptop];
  for (const holder of holders) {
    const { target } = holder;
    const kind = kindHeld(holder);
    if (kind === 'poop') goal = v2.set(CAN.x, 1.5, CAN.z).clone();
    if (!target || (inVr && kind)) continue;
    if (kind === 'food' && target.kind === 'can') continue;
    if (kind === 'brush' && target.kind !== 'capy') continue;
    if (kind === 'poop' && target.kind !== 'can') continue;
    if (target.kind === 'pond' && capy.needs.swim > 0.9) continue;
    if (target.kind === 'capy' && holder.stroking) continue;
    shown = { at: target.at, high: { bucket: 0.2, can: 0.45, pond: 0.25, capy: 0.12 }[target.kind] || 0.17, picture: inVr ? `trigger-${holder.hand.source.handedness === 'left' ? 'left' : 'right'}` : 'mouse' };
  }
  hint.show(begun && shown ? shown.picture : null);
  if (shown) {
    hint.position.set(shown.at.x, shown.at.y + shown.high, shown.at.z);
    hint.quaternion.copy(facing(hint.position, at));
  }
  arrow.show(goal ? 'arrow' : null);
  if (goal) {
    arrow.position.copy(goal).y += Math.abs(Math.sin(clock * 3)) * 0.1 - 0.15;
    arrow.quaternion.copy(facing(arrow.position, at));
  }
}

// ---- moving
const head = (target = new THREE.Vector3()) => target.copy(camera.position).applyQuaternion(rig.quaternion).add(rig.position);
const isBlocked = (x, z) => x < YARD.minX + PLAYER || x > YARD.maxX - PLAYER || z < YARD.minZ + PLAYER || z > YARD.maxZ - PLAYER
  || pondDistance(x, z) < POND.r + 0.1
  || OBSTACLES.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + PLAYER)
  || Math.hypot(x - capy.x, z - capy.z) < 0.5;

function movePlayer(right, forward, distance) {
  const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).applyQuaternion(rig.quaternion).setY(0);
  if (ahead.lengthSq() < 1e-6) return;
  ahead.normalize();
  const dx = (ahead.x * forward - ahead.z * right) * distance;
  const dz = (ahead.z * forward + ahead.x * right) * distance;
  const at = head();       // each axis alone, so that you slide along things
  // Whoever is somewhere they shouldn't be, by really walking there, can always walk out.
  const inside = isBlocked(at.x, at.z);
  const middle = nearestBlock(at);
  const better = (x, z) => inside && Math.hypot(x - middle.x, z - middle.z) >= Math.hypot(at.x - middle.x, at.z - middle.z);
  if (!isBlocked(at.x + dx, at.z) || better(at.x + dx, at.z)) { rig.position.x += dx; at.x += dx; }
  if (!isBlocked(at.x, at.z + dz) || better(at.x, at.z + dz)) rig.position.z += dz;
}
function nearestBlock(at) {
  const outside = at.x < YARD.minX + PLAYER || at.x > YARD.maxX - PLAYER || at.z < YARD.minZ + PLAYER || at.z > YARD.maxZ - PLAYER;
  if (outside) return { x: at.x * 100, z: at.z * 100 };    // "away from" means inwards
  let nearest = POND;
  let least = pondDistance(at.x, at.z) - POND.r;
  for (const o of [...OBSTACLES, { x: capy.x, z: capy.z, r: 0.25 }]) {
    const gap = Math.hypot(at.x - o.x, at.z - o.z) - o.r;
    if (gap < least) { least = gap; nearest = o; }
  }
  return nearest;
}

// Turns around the head, not the middle of the real room, so the view does not swing sideways.
function turnPlayer(angle) {
  const before = head();
  rig.rotation.y += angle;
  const after = head();
  rig.position.x += before.x - after.x;
  rig.position.z += before.z - after.z;
}

// ---- pause. The headset view must go on following the head, so rendering never stops.
let paused = false;
const pauseSign = createPicture(atlas, 0.4, { onTop: true });
scene.add(pauseSign);
function togglePause() {
  paused = !paused;
  pauseSign.show(paused ? 'pause' : null);
  if (audio) (paused ? audio.suspend() : audio.resume()).catch(() => {});
  if (!paused) return;
  const at = head();
  pauseSign.position.copy(at).addScaledVector(camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize(), 1.2);
  pauseSign.position.y -= 0.15;
  pauseSign.quaternion.copy(facing(pauseSign.position, at));
}

// ---- starting
function begin() {
  startAudio();
  const chosen = document.querySelector('input[name=level]:checked').value;
  if (begun) {
    if (chosen !== level) { level = chosen; capy = createCapy({ level, random, saved: capy.save() }); }
    return;
  }
  begun = true;
  level = chosen;
  const save = readSave();
  let saved = null;
  if (save && save.version === 1 && save.capy && save.capy.needs) {
    saved = { ...save.capy, needs: restAway(save.capy.needs, (Date.now() - save.at) / 1000, level) };
    for (const [x, z] of (save.poops || []).slice(0, LEVELS.hard.maxPoops)) {
      if (Number.isFinite(x) && Number.isFinite(z) && !isBlocked(x, z)) addPoop(x, z);
    }
  }
  capy = createCapy({ level, random, saved });
}
window.addEventListener('pagehide', writeSave);
document.addEventListener('visibilitychange', () => { if (document.hidden) writeSave(); });
{
  const save = readSave();
  const input = save && document.querySelector(`input[name=level][value="${LEVELS[save.level] ? save.level : 'medium'}"]`);
  if (input) input.checked = true;
  if (LEVELS[options.get('difficulty')]) document.querySelector(`input[value=${options.get('difficulty')}]`).checked = true;
}
// Starting over needs a one second hold.
let resetTimer = null;
const cancelReset = () => { clearTimeout(resetTimer); resetTimer = null; };
const holdReset = () => {
  if (resetTimer) return;
  resetTimer = setTimeout(() => {
    startedOver = true;
    try { localStorage.removeItem(SAVE_KEY); } catch { /* nothing saved then */ }
    location.reload();
  }, 1000);
};
$('reset').addEventListener('pointerdown', holdReset);
$('reset').addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') holdReset(); });
for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur']) $('reset').addEventListener(type, cancelReset);

// ---- laptop
const keys = new Set();
let playing = false;
let dragToLook = false;    // when the browser refuses to capture the mouse
let dragging = false;
function setPlaying(on) {
  playing = on;
  keys.clear();
  laptop.stroking = false;
  $('menu').hidden = on;
  $('crosshair').hidden = !on;
  if (!on) { hint.show(null); writeSave(); }
}
$('play').addEventListener('click', () => {
  $('play').blur();
  begin();
  const request = canvas.requestPointerLock && canvas.requestPointerLock();
  if (request && request.catch) request.catch(() => {}); // pointerlockerror deals with it
});
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement === canvas) setPlaying(true);
  else if (!renderer.xr.isPresenting) setPlaying(false);
});
document.addEventListener('pointerlockerror', () => { dragToLook = true; setPlaying(true); });
document.addEventListener('mousemove', (event) => {
  if (!playing || paused || (dragToLook && !dragging)) return;
  rig.rotation.y -= event.movementX * 0.0022;
  camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x - event.movementY * 0.0022, -1.5, 1.5);
});
canvas.addEventListener('mousedown', (event) => {
  dragging = true;
  if (playing && !paused) pressLaptop(event.button === 2 ? 'grip' : 'trigger');
});
document.addEventListener('mouseup', () => { dragging = false; laptop.stroking = false; });
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
document.addEventListener('keydown', (event) => {
  if (!playing || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.code === 'KeyP') togglePause();
  if (event.code === 'Escape' && dragToLook) setPlaying(false);
  keys.add(event.code);
});
document.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());

function updateLaptop(dt) {
  const down = (...codes) => (codes.some((code) => keys.has(code)) ? 1 : 0);
  const right = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft');
  const forward = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown');
  const length = Math.hypot(right, forward);
  if (length) movePlayer(right / length, forward / length, WALK_SPEED * dt);
  const turn = down('KeyQ') - down('KeyE');
  if (turn) turnPlayer(turn * TURN_SPEED * dt);
}

// ---- headset. buttons: 0 trigger, 1 grip, 3 stick pushed in. axes 2 and 3: the stick.
function createGlove(left) {
  const kit = new Kit();
  const ball = new THREE.SphereGeometry(1, 12, 8);
  const s = left ? 1 : -1;       // the thumb points inwards
  kit.add(ball, 0xf4efe4, place(0, -0.01, 0.015, { sx: 0.042, sy: 0.024, sz: 0.05 }));
  for (let i = 0; i < 4; i += 1) {
    kit.add(new THREE.CapsuleGeometry(0.0105, 0.045, 3, 8), 0xf4efe4, place((i - 1.5) * 0.02, -0.012, -0.045 + Math.abs(i - 1.5) * 0.006, { rx: Math.PI / 2 - 0.25 }));
  }
  kit.add(new THREE.CapsuleGeometry(0.012, 0.035, 3, 8), 0xf4efe4, place(s * 0.045, -0.008, 0, { rx: Math.PI / 2, ry: s * -0.7 }));
  kit.add(new THREE.CylinderGeometry(0.031, 0.034, 0.04, 14), 0x4f9a5b, place(0, -0.01, 0.075, { rx: Math.PI / 2 }));
  return kit.build(world.solid);
}
const hands = [0, 1].map((index) => {
  const space = renderer.xr.getController(index);
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -0.08), new THREE.Vector3(0, 0, -1)]),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }));
  space.add(line);
  rig.add(space);
  const holder = createHolder(space, new THREE.Vector3(0, -0.01, -0.07));
  const hand = { space, line, holder, source: null, glove: null, stickDown: false };
  holder.hand = hand;
  const on = (type, run) => space.addEventListener(type, run);
  on('connected', (event) => {
    hand.source = event.data;
    if (hand.glove) space.remove(hand.glove);
    hand.glove = createGlove(event.data.handedness === 'left');
    space.add(hand.glove);
  });
  on('disconnected', () => {
    hand.source = null;
    hand.stickDown = false;
    holder.target = null;
    if (holder.item) letGo(holder, new THREE.Vector3());
  });
  on('selectstart', () => pressHand(hand, 'trigger'));
  on('selectend', () => releaseHand(hand, 'trigger'));
  on('squeezestart', () => pressHand(hand, 'grip'));
  on('squeezeend', () => releaseHand(hand, 'grip'));
  return hand;
});
function vibrate(hand, strength = 0.4, time = 40) {
  const pad = hand.source && hand.source.gamepad;
  const motor = pad && pad.hapticActuators && pad.hapticActuators[0];
  if (motor && motor.pulse) motor.pulse(strength, time);
}
function updateHeadset(dt) {
  for (const hand of hands) {
    const pad = hand.source && hand.source.gamepad;
    if (!pad) continue;
    const down = Boolean(pad.buttons[3] && pad.buttons[3].pressed);
    if (down && !hand.stickDown) { togglePause(); vibrate(hand); }
    hand.stickDown = down;
    hand.line.visible = !hand.holder.item && Boolean(hand.holder.target) && !paused;
    if (hand.line.visible) hand.line.scale.z = Math.max(0.15, hand.holder.target.at.distanceTo(hand.space.getWorldPosition(v1)));
    if (paused) continue;
    const [x, y] = [pad.axes[2] || 0, pad.axes[3] || 0].map((v) => (Math.abs(v) < DEAD_ZONE ? 0 : v));
    if (hand.source.handedness === 'left') {
      if (x || y) movePlayer(x, -y, WALK_SPEED * dt);
    } else if (x) {        // from zero at the edge of the dead zone, so a light push turns slowly
      turnPlayer(-Math.sign(x) * (Math.abs(x) - DEAD_ZONE) / (1 - DEAD_ZONE) * TURN_SPEED * dt);
    }
  }
}

if (!navigator.xr) {
  $('status').textContent = isSecureContext ? 'No VR in this browser. Mouse and keyboard work.' : 'VR needs an https address. Mouse and keyboard work here.';
} else {
  navigator.xr.isSessionSupported('immersive-vr').then((yes) => {
    $('enter-vr').disabled = !yes;
    $('status').textContent = yes ? 'Headset ready.' : 'No headset found. Mouse and keyboard work.';
  }).catch((error) => { $('status').textContent = `The headset check failed (${error.name}).`; });
}
$('enter-vr').addEventListener('click', async () => {
  try {
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
    begin();
    await renderer.xr.setSession(session);
  } catch (error) { $('status').textContent = `VR could not start: ${error.message}`; }
});
renderer.xr.addEventListener('sessionstart', () => {
  if (laptop.item) letGo(laptop, new THREE.Vector3());
  laptop.target = null;
  rig.position.y = VR_LIFT;
  $('menu').hidden = true;
});
renderer.xr.addEventListener('sessionend', () => {
  if (paused) togglePause();
  for (const { holder } of hands) { if (holder.item) letGo(holder, new THREE.Vector3()); }
  rig.position.y = 0;
  const at = head();
  resetCamera();           // the headset leaves its own position, turn and scale behind
  rig.position.set(at.x, 0, at.z);
  resize();
  setPlaying(false);
});

// ---- sound. Browsers allow it only after a click.
let audio = null;
let sounds = null;
function startAudio() {
  if (!audio) { audio = new AudioContext(); sounds = createSounds(audio); }
  if (!paused) audio.resume().catch(() => {});
}
function play(name, at, volume) { if (sounds && begun) sounds.play(name, at, volume); }

// ---- main loop
function resetCamera() {
  camera.position.set(0, EYE_HEIGHT, 0);
  camera.rotation.set(0, 0, 0);
  camera.scale.set(1, 1, 1);
}
function resize() {
  if (renderer.xr.isPresenting) return;
  camera.fov = 70;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
window.addEventListener('resize', resize);
resetCamera();
camera.rotation.x = -0.25;
resize();

let last = null;
function frame(milliseconds) {
  const dt = last === null ? 0 : Math.min(0.05, Math.max(0, (milliseconds - last) / 1000));
  last = milliseconds;
  const inVr = renderer.xr.isPresenting;
  if (inVr) {
    renderer.xr.updateCamera(camera); // this frame's head position, not the last one's
    updateHeadset(dt);
  } else if (playing && !paused) updateLaptop(dt);
  // Behind the menu it wanders before the first game, and waits during one.
  if (!paused && (inVr || playing || !begun)) update(dt);
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);
