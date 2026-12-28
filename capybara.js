'use strict';
/* global THREE, Kit */
// What the capybara looks like, and how it moves its body. Where it goes is decided in capy.js.

const FUR = { back: 0xa06a3c, side: 0xb98049, belly: 0xd0a570, muzzle: 0x6e482c, leg: 0x946238, foot: 0x3b281b };

// A smooth tube through rings: [z, y, half width, half height]. square > 2 makes it boxier.
function loft(rings, square, colorAt, segments = 22) {
  const positions = [];
  const colors = [];
  const uvs = [];
  const index = [];
  const color = new THREE.Color();
  rings.forEach(([z, y, rx, ry], r) => {
    for (let s = 0; s <= segments; s += 1) {
      const a = (s / segments) * Math.PI * 2;
      const round = (v) => Math.sign(v) * Math.abs(v) ** (2 / square);
      const up = -round(Math.cos(a));    // the seam is under the belly
      positions.push(rx * round(Math.sin(a)), y + ry * up, z);
      colorAt(color, r / (rings.length - 1), up, z);
      colors.push(color.r, color.g, color.b);
      uvs.push(s / segments * 3, z * 2.4);
      if (r && s) {
        const at = r * (segments + 1) + s;
        const under = at - segments - 1;
        index.push(under - 1, at, at - 1, under - 1, under, at);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // The first and last point of a ring are the same place, so they need the same normal.
  const n = geometry.attributes.normal;
  for (let r = 0; r < rings.length; r += 1) {
    const a = r * (segments + 1);
    const b = a + segments;
    const v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(b, v.x, v.y, v.z);
  }
  return geometry;
}

// The y, half width and half height of a loft at any z.
function ringAt(rings, z) {
  let i = 1;
  while (i < rings.length - 1 && rings[i][0] < z) i += 1;
  const [a, b] = [rings[i - 1], rings[i]];
  const t = THREE.MathUtils.clamp((z - a[0]) / (b[0] - a[0]), 0, 1);
  return [1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * t);
}

// ---- the princess dress: a bodice, a collar, puffed sleeves, and a full skirt in two layers that
// opens towards the back. It moves with the body; the skirt and sleeves also swing by themselves.
const DRESS = { cloth: 0x7a35b8, deep: 0x5c2394, light: 0xc79bea, lace: 0xf0e2fb, gold: 0xf2c14e, gem: 0xff6fb5 };
const WAIST = -0.03;
// A point on the skirt. t runs from the waist (0) to the hem (1), a round the body from the top.
function skirtPoint(target, t, a, wide = 1) {
  const folds = 1 + Math.sin(a * 13) * 0.05 * t;
  const flare = t ** 0.75;
  const rx = (0.219 + 0.15 * flare * wide) * folds;
  const ry = (0.227 + (0.055 - Math.cos(a) * 0.035) * flare * wide) * folds;   // it hangs, so less at the top
  // The back of the skirt slopes: longer above than below, where the hind legs come out.
  return target.set(Math.sin(a) * rx, 0.012 * t + Math.cos(a) * ry, WAIST - t * (0.52 + Math.cos(a) * 0.045));
}
function createDress(trunkRings, material, at) {
  const ball = new THREE.SphereGeometry(1, 12, 8);
  const p = new THREE.Vector3();
  const top = new Kit();
  const rings = [];
  for (let z = WAIST - 0.03; z <= 0.401; z += 0.043) {
    const [y, rx, ry] = ringAt(trunkRings, z);
    rings.push([z, y, rx + 0.013, ry + 0.013]);
  }
  const bodice = loft(rings, 2.25, (color) => color.set(DRESS.cloth), 28);
  top.add(bodice, DRESS.cloth);
  const [, , waistY] = ringAt(trunkRings, WAIST);
  const band = (z, color, tube) => {
    const [y, rx, ry] = ringAt(trunkRings, z);
    top.add(new THREE.TorusGeometry(1, tube, 6, 30), color, at(0, y, z, 0, 0, 0, rx + 0.014, ry + 0.014, 0.22));
  };
  band(WAIST, DRESS.gold, 0.07);
  // the collar: a ring of lace scallops round the neck, and gold at its root
  const [neckY, neckX, neckHigh] = ringAt(trunkRings, 0.4);
  for (let i = 0; i < 16; i += 1) {
    const a = i / 16 * Math.PI * 2;
    top.add(ball, i % 2 ? DRESS.lace : DRESS.light, at(Math.sin(a) * (neckX + 0.024), neckY + Math.cos(a) * (neckHigh + 0.024), 0.385, 0, 0, -a, 0.034, 0.03, 0.017));
  }
  band(0.36, DRESS.gold, 0.06);
  // a jewel on the chest, and lacing down to it
  const [chestY, , chestHigh] = ringAt(trunkRings, 0.37);
  top.add(ball, DRESS.gold, at(0, chestY - chestHigh - 0.02, 0.37, 0.6, 0, 0, 0.034, 0.018, 0.034));
  top.add(ball, DRESS.gem, at(0, chestY - chestHigh - 0.034, 0.376, 0.6, 0, 0, 0.022, 0.016, 0.022));
  // the bow on its back
  const bowY = waistY + 0.03;
  for (const s of [-1, 1]) {
    top.add(ball, DRESS.light, at(s * 0.07, bowY + 0.02, WAIST - 0.02, 0, s * 0.25, s * 0.35, 0.068, 0.036, 0.05));
    top.add(ball, DRESS.deep, at(s * 0.095, bowY + 0.027, WAIST - 0.03, 0, s * 0.25, s * 0.35, 0.034, 0.021, 0.051));
    top.add(new THREE.ConeGeometry(0.035, 0.17, 4), DRESS.light, at(s * 0.04, bowY + 0.012, WAIST - 0.12, Math.PI / 2, 0, s * 0.35, 1, 1, 0.22));
  }
  top.add(ball, DRESS.gold, at(0, bowY + 0.018, WAIST - 0.02, 0, 0, 0, 0.026, 0.024, 0.03));

  const layer = (from, to, wide, steps, colorAt) => {
    const AROUND = 78;                  // six points for each fold
    const position = [];
    const colors = [];
    const index = [];
    const color = new THREE.Color();
    for (let r = 0; r <= steps; r += 1) {
      const t = from + (to - from) * r / steps;
      for (let i = 0; i <= AROUND; i += 1) {
        const a = i / AROUND * Math.PI * 2;
        skirtPoint(p, t, a, wide);
        position.push(p.x, p.y, p.z);
        colorAt(color, r / steps).multiplyScalar(0.86 + Math.sin(a * 13) * 0.14 * t);
        colors.push(color.r, color.g, color.b);
        if (r && i) {
          const here = r * (AROUND + 1) + i;
          const up = here - AROUND - 1;
          index.push(up - 1, up, here, up - 1, here, here - 1);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  };
  const skirtKit = new Kit();
  // The kit gives one colour a shape, so painted shapes put their own back afterwards.
  const painted = (geometry) => {
    const start = skirtKit.color.length;
    skirtKit.add(geometry, 0xffffff);
    const own = geometry.attributes.color.array;
    for (let i = 0; i < own.length; i += 1) skirtKit.color[start + i] = own[i];
  };
  const [cloth, deep, light, lace, gold] = [DRESS.cloth, DRESS.deep, DRESS.light, DRESS.lace, DRESS.gold].map((c) => new THREE.Color(c));
  painted(layer(0, 0.86, 1.08, 7, (color, t) => (t > 0.99 ? color.copy(gold) : color.lerpColors(deep, cloth, Math.min(1, t * 2)))));
  painted(layer(0.6, 1.08, 0.98, 4, (color, t) => color.lerpColors(light, lace, t)));
  for (let i = 0; i < 26; i += 1) {     // gold spots
    skirtPoint(p, 0.22 + ((i * 0.618) % 1) * 0.52, i / 26 * Math.PI * 2, 1.1);
    skirtKit.add(ball, DRESS.gold, at(p.x * 1.004, p.y * 1.004, p.z, 0, 0, 0, 0.0085));
  }
  const skirt = skirtKit.build(material);

  const sleeve = new Kit();
  sleeve.add(ball, DRESS.cloth, at(0, -0.035, 0, 0, 0, 0, 0.083, 0.085, 0.1));
  for (let i = 0; i < 8; i += 1) {      // the puff has ribs
    const a = i / 8 * Math.PI * 2;
    sleeve.add(ball, i % 2 ? DRESS.cloth : DRESS.light, at(Math.sin(a) * 0.052, -0.04, Math.cos(a) * 0.066, 0, 0, 0, 0.037, 0.075, 0.04));
  }
  sleeve.add(new THREE.TorusGeometry(0.052, 0.012, 6, 16), DRESS.gold, at(0, -0.112, 0, Math.PI / 2, 0, 0));
  return { top: top.build(material), skirt, sleeve: () => sleeve.build(material) };
}

function paintFur() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e2dcd6';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i += 1) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const light = Math.random() < 0.5;
    ctx.strokeStyle = light ? 'rgba(255,255,255,.35)' : 'rgba(70,40,20,.22)';
    ctx.lineWidth = 1 + Math.random() * 1.3;
    const length = 10 + Math.random() * 20;
    for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) {  // so that it repeats without a seam
      ctx.beginPath();
      ctx.moveTo(x + dx, y + dy);
      ctx.lineTo(x + dx + (i % 7 - 3), y + dy + length);
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function createCapybara() {
  const group = new THREE.Group();
  const fur = new THREE.MeshLambertMaterial({ vertexColors: true, map: paintFur() });
  const plain = new THREE.MeshLambertMaterial({ vertexColors: true });
  const [back, side, belly, muzzle] = [FUR.back, FUR.side, FUR.belly, FUR.muzzle].map((c) => new THREE.Color(c));
  const coat = (color, up) => (up > 0 ? color.lerpColors(side, back, up) : color.lerpColors(side, belly, -up));

  // The body turns around its middle, 0.36 m above the feet.
  const HIGH = 0.36;
  const body = new THREE.Group();
  body.position.y = HIGH;
  body.rotation.order = 'YXZ';
  group.add(body);
  const trunkRings = [
    [-0.5, 0.02, 0.005, 0.005], [-0.49, 0.02, 0.07, 0.08], [-0.45, 0.01, 0.13, 0.14], [-0.37, 0, 0.178, 0.19],
    [-0.24, 0, 0.202, 0.214], [-0.08, -0.005, 0.208, 0.216], [0.08, -0.005, 0.2, 0.21], [0.22, 0.005, 0.184, 0.198],
    [0.33, 0.03, 0.16, 0.178], [0.42, 0.065, 0.132, 0.15], [0.5, 0.09, 0.1, 0.115], [0.55, 0.1, 0.005, 0.005],
  ];
  const trunk = new THREE.Mesh(loft(trunkRings, 2.25, (color, t, up) => coat(color, up)), fur);
  body.add(trunk);

  const head = new THREE.Group();
  head.position.set(0, 0.12, 0.4);
  head.rotation.order = 'YXZ';
  body.add(head);
  const skull = new THREE.Mesh(loft([
    [-0.1, 0.01, 0.005, 0.005], [-0.08, 0.015, 0.075, 0.09], [-0.02, 0.035, 0.108, 0.122], [0.06, 0.05, 0.119, 0.13],
    [0.14, 0.046, 0.115, 0.122], [0.22, 0.036, 0.106, 0.112], [0.3, 0.028, 0.1, 0.106], [0.355, 0.022, 0.092, 0.098],
    [0.385, 0.018, 0.072, 0.078], [0.398, 0.016, 0.04, 0.045], [0.4, 0.016, 0.004, 0.004],
  ], 2.7, (color, t, up, z) => coat(color, up).lerp(muzzle, THREE.MathUtils.smoothstep(z, 0.2, 0.4) * 0.8)), fur);
  head.add(skull);

  const at = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  const ball = new THREE.SphereGeometry(1, 12, 8);
  const face = new Kit();
  const openEyes = new Kit();
  const shutEyes = new Kit();
  for (const s of [-1, 1]) {
    face.add(ball, 0x1a100a, at(s * 0.036, 0.055, 0.389, 0, 0, s * 0.5, 0.017, 0.011, 0.012));
    openEyes.add(ball, 0x4a2f1c, at(s * 0.104, 0.112, 0.115, 0, 0, 0, 0.017, 0.031, 0.034));
    openEyes.add(ball, 0x0d0806, at(s * 0.11, 0.112, 0.118, 0, 0, 0, 0.017, 0.025, 0.027));
    openEyes.add(ball, 0xffffff, at(s * 0.1235, 0.122, 0.127, 0, 0, 0, 0.0055, 0.008, 0.008));
    shutEyes.add(new THREE.TorusGeometry(0.026, 0.0065, 6, 12, Math.PI), 0x20120a, at(s * 0.114, 0.102, 0.116, 0, Math.PI / 2, 0));
  }
  // The mouth: a dark line that curls up at both ends.
  face.add(new THREE.TorusGeometry(0.05, 0.005, 5, 14, Math.PI), 0x20120a, at(0, -0.012, 0.37, 0.25, 0, Math.PI, 1, 0.5, 1));
  const eyesOpen = openEyes.build(plain);
  const eyesShut = shutEyes.build(plain);
  head.add(face.build(plain), eyesOpen, eyesShut);

  const jaw = new THREE.Group();
  jaw.position.set(0, -0.045, 0.12);
  jaw.add(new THREE.Mesh(loft([[0, 0, 0.005, 0.005], [0.03, 0, 0.06, 0.03], [0.14, 0, 0.066, 0.035], [0.21, 0.002, 0.05, 0.026], [0.225, 0.002, 0.004, 0.004]],
    2.4, (color) => color.copy(muzzle).lerp(belly, 0.35), 12), fur));
  head.add(jaw);

  const ears = [-1, 1].map((s) => {
    const kit = new Kit();
    kit.add(ball, 0x855733, at(0, 0.024, 0, 0, 0, 0, 0.032, 0.034, 0.016));
    kit.add(ball, 0x3f2718, at(0, 0.022, 0.009, 0, 0, 0, 0.021, 0.024, 0.011));
    const ear = kit.build(plain);
    ear.position.set(s * 0.078, 0.158, -0.005);
    ear.rotation.order = 'YZX';
    head.add(ear);
    return ear;
  });

  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, front]) => {
    const kit = new Kit();
    const wide = front > 0 ? 0.062 : 0.08;
    kit.add(ball, FUR.leg, at(0, -0.02, front > 0 ? 0 : 0.02, 0, 0, 0, wide, 0.12, wide * 1.35));
    kit.add(new THREE.CylinderGeometry(0.042, 0.032, 0.17, 10), 0x7f5230, at(0, -0.14, 0));
    kit.add(ball, FUR.foot, at(0, -0.222, 0.022, 0, 0, 0, 0.04, 0.024, 0.06));
    const leg = kit.build(plain);
    leg.position.set(s * 0.115, HIGH > 0 ? -0.114 : 0, front > 0 ? 0.27 : -0.31);
    body.add(leg);
    return leg;
  });

  const v = new THREE.Vector3();
  const cloth = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const dress = createDress(trunkRings, cloth, at);
  const skirt = new THREE.Group();          // swings from the waist
  skirt.position.z = WAIST;
  dress.skirt.position.z = -WAIST;
  skirt.add(dress.skirt);
  body.add(dress.top, skirt);
  legs[0].add(dress.sleeve());
  legs[1].add(dress.sleeve());

  // Leaves and burrs caught in the dress and the fur. Brushing takes them out one by one.
  const TANGLES = 16;
  const tangles = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.022).scale(1, 0.35, 1.7), new THREE.MeshLambertMaterial(), TANGLES);
  for (let i = 0; i < TANGLES; i += 1) {
    const a = ((i * 0.618) % 1) * 2.6 - 1.3;
    const z = -0.36 + ((i * 0.377) % 1) * 0.62;
    if (z < WAIST) skirtPoint(v, (WAIST - z) / 0.55, a, 1.1);
    else {
      const [y, rx, ry] = ringAt(trunkRings, z);
      v.set(Math.sin(a) * (rx + 0.018), y + Math.cos(a) * (ry + 0.018), z);
    }
    tangles.setMatrixAt(i, at(v.x, v.y, v.z, i, i * 2, -a, 1));
    tangles.setColorAt(i, new THREE.Color([0x5d7a2c, 0x7c6a34, 0x8f9a3a][i % 3]));
  }
  body.add(tangles);

  // What is being chewed sticks out of the mouth.
  const bite = new THREE.Group();
  bite.position.set(0, -0.03, 0.39);
  head.add(bite);

  const pose = { lift: 0, pitch: 0, roll: 0, yaw: 0, low: 0, headPitch: 0, headYaw: 0, headRoll: 0, chew: 0, ears: 0, squash: 0 };
  let stride = 0;
  let blinkIn = 2;
  let wet = 0;
  const swish = { side: 0, sideSpeed: 0, up: 0, upSpeed: 0, turn: 0, lift: 0 };
  const clean = new THREE.Color(0xffffff);
  const dirty = new THREE.Color(0xb3a184);
  const wetColor = new THREE.Color(0x8f8378);

  function update(dt, capy, ground, waterLevel, lookAt) {
    const t = capy.time;
    const inPond = pondDistance(capy.x, capy.z) < POND.r - 0.1;
    const floor = Math.max(ground(capy.x, capy.z), waterLevel - 0.41);
    const floating = inPond && floor > ground(capy.x, capy.z) + 0.02;
    group.position.set(capy.x, floor, capy.z);
    group.rotation.y = capy.heading;
    stride += capy.speed * dt * 9.5 + (floating ? dt * 5 : 0);

    const want = { lift: 0, pitch: 0, roll: 0, yaw: 0, low: 0, headPitch: 0, headYaw: 0, headRoll: 0, chew: 0, ears: 0, squash: 0 };
    const swing = Math.min(1, capy.speed * 1.9);
    want.lift = Math.abs(Math.sin(stride)) * 0.012 * swing;
    want.headPitch = Math.sin(stride * 2) * 0.03 * swing;
    let quick = 10;                 // how fast the body follows
    let shut = false;
    const paws = [0, 0, 0, 0];

    // The head follows the player when they are near and roughly in front.
    v.copy(lookAt);
    group.worldToLocal(v);
    const distance = Math.hypot(v.x, v.z);
    const seen = Math.atan2(v.x, v.z);
    if (distance < 4 && Math.abs(seen) < 1.9 && !['eat', 'dance', 'shake', 'walk', 'toFood'].includes(capy.act)) {
      want.headYaw = THREE.MathUtils.clamp(seen, -0.8, 0.8);
      want.headPitch -= THREE.MathUtils.clamp((v.y - 0.6) / Math.max(0.6, distance), -0.2, 0.55);
    }

    if (floating) {
      want.headPitch = -0.28;
      want.pitch = -0.1;
      want.lift += Math.sin(capy.clock * 2.4) * 0.014;
      stride += 0;
    }
    if (capy.act === 'rest') {
      want.low = 1;
      want.headPitch = 0.1 + Math.sin(capy.clock * 1.3) * 0.02;
      shut = t > 2.5;
    } else if (capy.act === 'eat') {
      want.chew = Math.max(0, Math.sin(t * 19.6));
      want.headPitch = capy.eatingLow && t < 1 ? 0.95 : 0.05 + Math.sin(t * 9.8) * 0.04;
      want.pitch = capy.eatingLow && t < 1 ? 0.1 : 0;
      shut = t > 1.2;
      quick = 14;
    } else if (capy.act === 'toFood') {
      want.headPitch = 0.45;
    } else if (capy.act === 'poop') {
      want.pitch = -0.3;
      want.lift = -0.05 + Math.sin(t * 24) * 0.003;
      want.headPitch = 0.15;
      shut = t > 0.7 && t < 2.2;
      want.ears = 0.5;
    } else if (capy.act === 'jump') {
      const hop = (t / 0.6) % 1;
      want.lift = Math.sin(hop * Math.PI) * 0.3;
      want.pitch = -Math.cos(hop * Math.PI) * 0.22;
      want.squash = hop < 0.12 || hop > 0.9 ? 0.12 : -0.05;
      want.ears = Math.sin(hop * Math.PI);
      want.headPitch = -0.2;
      for (let i = 0; i < 4; i += 1) paws[i] = Math.sin(hop * Math.PI) * (i < 2 ? -0.7 : 0.7);
      quick = 40;
    } else if (capy.act === 'dance') {
      danceAt(t, want, paws);
      shut = (t > 0.4 && t < 2) || t > 4.6;
      quick = 26;
    } else if (capy.act === 'shake') {
      want.roll = Math.sin(t * 42) * 0.2 * (1 - t / 1.3);
      want.headRoll = Math.sin(t * 42 + 1) * 0.35 * (1 - t / 1.3);
      want.ears = Math.sin(t * 42) * 0.8;
      quick = 60;
    } else if (capy.act === 'brushed' || capy.act === 'petted') {
      shut = true;
      want.headPitch = -0.12 + Math.sin(capy.clock * 5) * 0.03;
      want.headRoll = Math.sin(capy.clock * 2.5) * 0.12;
      want.roll = Math.sin(capy.clock * 2.5) * 0.03;
      want.ears = Math.sin(capy.clock * 9) * 0.25;
    } else if (capy.act === 'refuse') {
      want.headYaw = Math.sin(t * 13) * 0.5;
      want.headPitch = 0;
      shut = true;
      quick = 20;
    } else if (capy.happiness() < 0.25) {
      want.headPitch += 0.4;                  // a drooping head
      want.ears = -0.5;
    }

    const ease = 1 - Math.exp(-dt * quick);
    for (const name of Object.keys(pose)) pose[name] += (want[name] - pose[name]) * ease;
    body.position.y = HIGH + pose.lift - pose.low * 0.19 - pose.squash * 0.2;
    body.rotation.set(pose.pitch, pose.yaw, pose.roll);
    body.scale.set(1 + pose.squash * 0.5, 1 - pose.squash, 1);
    head.rotation.set(pose.headPitch, pose.headYaw, pose.headRoll);
    // Breathing.
    trunk.scale.setScalar(1 + Math.sin(capy.clock * 2) * 0.004);
    jaw.rotation.x = pose.chew * 0.22 + 0.02;
    ears.forEach((ear, i) => ear.rotation.set(-0.15, (i ? 1 : -1) * 0.55, (i ? -1 : 1) * (0.32 - pose.ears * 0.35)));
    const amount = floating ? 0.75 : swing * 0.62;
    legs.forEach((leg, i) => {
      const phase = i === 0 || i === 3 ? 0 : Math.PI;
      const fold = i < 2 ? -1.25 : 1.25;      // lying down: front legs forward, back legs back
      leg.rotation.x = Math.sin(stride + phase) * amount * (1 - pose.low) + paws[i] + fold * pose.low;
    });

    blinkIn -= dt;
    if (blinkIn < -0.12) blinkIn = 1.5 + Math.random() * 4;
    eyesShut.visible = shut;
    eyesOpen.visible = !shut;
    eyesOpen.scale.y = blinkIn < 0 ? 0.15 : 1;
    eyesOpen.position.y = blinkIn < 0 ? 0.095 : 0;

    // The skirt lags behind the body like cloth on a spring, and spreads in a spin and on the water.
    const turn = group.rotation.y + body.rotation.y + body.rotation.z;
    const turned = THREE.MathUtils.clamp(Math.atan2(Math.sin(turn - swish.turn), Math.cos(turn - swish.turn)), -0.2, 0.2);
    const rose = THREE.MathUtils.clamp(body.position.y - swish.lift, -0.05, 0.05);
    swish.turn = turn;
    swish.lift = body.position.y;
    const step = Math.min(dt, 1 / 30);
    swish.sideSpeed += (-swish.side * 90 - swish.sideSpeed * 7) * step + turned * 2.2;
    swish.upSpeed += ((capy.act === 'poop' ? 0.35 : 0) - swish.up) * 90 * step - swish.upSpeed * 7 * step + rose * 14;
    swish.side += swish.sideSpeed * step;
    swish.up += swish.upSpeed * step;
    const side = THREE.MathUtils.clamp(swish.side, -0.35, 0.35);
    skirt.rotation.set(THREE.MathUtils.clamp(swish.up, -0.12, 0.4), side, Math.sin(stride) * 0.05 * swing);
    const spread = 1 + Math.min(0.14, Math.abs(swish.sideSpeed) * 0.035) + (floating ? 0.12 : 0);
    skirt.scale.set(spread, (spread + 1) / 2 - pose.low * 0.08, 1);
    cloth.color.copy(clean).lerp(dirty, Math.max(0, 0.6 - capy.needs.fur) * 0.8).lerp(wetColor, wet * 0.6);

    wet = floating ? 1 : Math.max(0, wet - dt / 14);
    fur.color.copy(clean).lerp(dirty, Math.max(0, 0.75 - capy.needs.fur) * 1.1).lerp(wetColor, wet * 0.8);
    tangles.count = Math.round(THREE.MathUtils.clamp((0.95 - capy.needs.fur) * 1.5, 0, 1) * TANGLES);

    const eating = capy.act === 'eat';
    bite.visible = eating;
    if (eating) bite.scale.setScalar(Math.max(0.01, 1 - t / 2.9));
    else if (bite.children.length) bite.clear();
  }

  // Side steps, a full spin, side steps, then up on its back legs with the paws in the air.
  function danceAt(t, want, paws) {
    const beat = t * Math.PI * 2 * 1.1;
    want.lift = Math.abs(Math.sin(beat)) * 0.05;
    want.roll = Math.sin(beat) * 0.16;
    want.yaw = Math.sin(beat) * 0.22;
    want.headRoll = -Math.sin(beat) * 0.3;
    want.ears = Math.sin(beat * 2) * 0.6;
    paws[0] = -Math.max(0, Math.sin(beat)) * 0.8;
    paws[1] = -Math.max(0, -Math.sin(beat)) * 0.8;
    group.rotation.y += THREE.MathUtils.smootherstep(t, 1.9, 3.1) * Math.PI * 2;
    if (t > 3.9 && t < 5.2) {
      const up = Math.sin(THREE.MathUtils.clamp((t - 3.9) / 1.3, 0, 1) * Math.PI) ** 0.5;
      want.pitch = -0.85 * up;
      want.lift = 0.19 * up;
      paws[0] = (-0.9 + Math.sin(t * 16) * 0.5) * up;
      paws[1] = (-0.9 - Math.sin(t * 16) * 0.5) * up;
      paws[2] = paws[3] = 0.8 * up;
      want.headPitch = 0.45 * up;
    }
  }

  return {
    group, update,
    solids: [trunk, skull, dress.top, dress.skirt],
    // Puts a shrinking copy of the food in the mouth.
    chew(mesh) {
      bite.clear();
      const copy = new THREE.Mesh(mesh.geometry, mesh.material);
      copy.rotation.set(0.2, Math.PI / 2, 0);
      bite.add(copy);
    },
    mouth: (target) => head.localToWorld(target.set(0, -0.01, 0.4)),
    top: (target) => head.localToWorld(target.set(0, 0.2, 0.08)),
    // How far a point is from the skin; negative inside.
    distance(point) {
      body.worldToLocal(v.copy(point));
      const trunkGap = Math.hypot(v.x, v.y, v.z - THREE.MathUtils.clamp(v.z, -0.32, 0.3)) - 0.205
        - THREE.MathUtils.clamp(-0.05 - v.z, 0, 0.3) * 0.22 - 0.013;      // the skirt stands out at the back
      head.worldToLocal(v.copy(point));
      const headGap = Math.hypot(v.x, v.y - 0.04, v.z - THREE.MathUtils.clamp(v.z, 0, 0.29)) - 0.115;
      return Math.min(trunkGap, headGap);
    },
  };
}
