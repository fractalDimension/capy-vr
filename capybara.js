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
  const trunk = new THREE.Mesh(loft([
    [-0.5, 0.02, 0.005, 0.005], [-0.49, 0.02, 0.07, 0.08], [-0.45, 0.01, 0.13, 0.14], [-0.37, 0, 0.178, 0.19],
    [-0.24, 0, 0.202, 0.214], [-0.08, -0.005, 0.208, 0.216], [0.08, -0.005, 0.2, 0.21], [0.22, 0.005, 0.184, 0.198],
    [0.33, 0.03, 0.16, 0.178], [0.42, 0.065, 0.132, 0.15], [0.5, 0.09, 0.1, 0.115], [0.55, 0.1, 0.005, 0.005],
  ], 2.25, (color, t, up) => coat(color, up)), fur);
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

  // Leaves and burrs caught in the fur. Brushing takes them out one by one.
  const TANGLES = 16;
  const tangles = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.022).scale(1, 0.35, 1.7), new THREE.MeshLambertMaterial(), TANGLES);
  for (let i = 0; i < TANGLES; i += 1) {
    const a = ((i * 0.618) % 1) * 2.6 - 1.3;
    const z = -0.36 + ((i * 0.377) % 1) * 0.62;
    const r = 0.212 - Math.max(0, z - 0.1) * 0.12 - Math.max(0, -z - 0.24) * 0.2;
    tangles.setMatrixAt(i, at(Math.sin(a) * r, Math.cos(a) * r, z, i, i * 2, -a, 1));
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
  const v = new THREE.Vector3();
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
    trunk.scale.setScalar(1 + Math.sin(capy.clock * 2) * 0.006);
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
    solids: [trunk, skull],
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
      const trunkGap = Math.hypot(v.x, v.y, v.z - THREE.MathUtils.clamp(v.z, -0.28, 0.3)) - 0.205;
      head.worldToLocal(v.copy(point));
      const headGap = Math.hypot(v.x, v.y - 0.04, v.z - THREE.MathUtils.clamp(v.z, 0, 0.29)) - 0.115;
      return Math.min(trunkGap, headGap);
    },
  };
}
