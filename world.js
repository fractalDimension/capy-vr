'use strict';
/* global THREE, POND, YARD, OBSTACLES, createRandom, pondDistance */
// The yard: ground, pond, fence, table, bucket, trash can and what grows. Still things are joined
// into a few meshes, so that the headset has little to draw.

const WATER_LEVEL = -0.06;
const TABLE_TOP = 0.74;
const CAN = { ...OBSTACLES.find((o) => o.name === 'can'), top: 0.72, opening: 0.27 };
const TABLE = OBSTACLES.find((o) => o.name === 'table');
const TABLE_TURN = Math.atan2(-TABLE.x, -TABLE.z);   // its long side faces the start

// Joins shapes with their own colours into one mesh.
class Kit {
  constructor() { this.position = []; this.normal = []; this.color = []; this.index = []; }

  add(geometry, color, matrix = new THREE.Matrix4(), shade = null) {
    const base = this.position.length / 3;
    const { position, normal } = geometry.attributes;
    const turn = new THREE.Matrix3().getNormalMatrix(matrix);
    const v = new THREE.Vector3();
    const paint = new THREE.Color(color);
    for (let i = 0; i < position.count; i += 1) {
      v.fromBufferAttribute(position, i).applyMatrix4(matrix);
      this.position.push(v.x, v.y, v.z);
      const light = shade ? shade(v) : 1;
      this.color.push(paint.r * light, paint.g * light, paint.b * light);
      v.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize();
      this.normal.push(v.x, v.y, v.z);
    }
    const flip = matrix.determinant() < 0;
    const index = geometry.index ? geometry.index.array : Array.from({ length: position.count }, (_, i) => i);
    for (let i = 0; i < index.length; i += 3) {
      this.index.push(base + index[i], base + index[i + (flip ? 2 : 1)], base + index[i + (flip ? 1 : 2)]);
    }
    return this;
  }

  geometry() {
    const geometry = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'color']) {
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(this[name], 3));
    }
    geometry.setIndex(this.index);
    return geometry;
  }

  build(material) { return new THREE.Mesh(this.geometry(), material); }
}

const place = (x, y, z, { rx = 0, ry = 0, rz = 0, s = 1, sx = s, sy = s, sz = s } = {}) => new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

function groundHeight(x, z) {
  const dip = THREE.MathUtils.smoothstep(POND.r + 0.15 - pondDistance(x, z), 0, 1.05);
  const far = Math.hypot(x, z + 2);
  const hills = far > 11 ? (far - 11) ** 1.25 * 0.075 * (1.1 + Math.sin(x * 0.13 + 1) * 0.6 + Math.sin(z * 0.17 + x * 0.05) * 0.6) : 0;
  return hills - dip * 0.75;
}

// The shapes the player can hold. Each lies along z with its middle at 0.
function createItemShapes(material) {
  const lathe = (points, n = 12) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), n);
  const shapes = {};
  const carrot = new Kit().add(lathe([[0.001, -0.1], [0.012, -0.08], [0.024, 0], [0.031, 0.06], [0.026, 0.078], [0.001, 0.082]]), 0xf07f22, place(0, 0, 0, { rx: Math.PI / 2 }));
  for (let i = 0; i < 5; i += 1) {
    carrot.add(new THREE.ConeGeometry(0.009, 0.09, 5), 0x4c9a3a, place(Math.sin(i * 1.26) * 0.017, Math.cos(i * 1.26) * 0.017, 0.115, { rx: Math.PI / 2 - Math.cos(i * 1.26) * 0.4, ry: 0, rz: -Math.sin(i * 1.26) * 0.4 }));
  }
  shapes.carrot = carrot.geometry();
  const melon = new Kit();
  const slice = (r, depth) => new THREE.CylinderGeometry(r, r, depth, 18, 1, false, 0, Math.PI);
  melon.add(slice(0.1, 0.034), 0x2f7d3a, place(0, 0.03, 0, { rz: Math.PI / 2, rx: -Math.PI / 2 }));
  melon.add(slice(0.092, 0.036), 0xe6f2c4, place(0, 0.03, 0, { rz: Math.PI / 2, rx: -Math.PI / 2 }));
  melon.add(slice(0.084, 0.038), 0xee4556, place(0, 0.03, 0, { rz: Math.PI / 2, rx: -Math.PI / 2 }));
  shapes.melon = melon.geometry();
  const corn = new Kit().add(lathe([[0.001, -0.095], [0.016, -0.08], [0.026, -0.02], [0.027, 0.05], [0.001, 0.07]]), 0xf5cf45, place(0, 0, 0, { rx: Math.PI / 2 }));
  for (let i = 0; i < 3; i += 1) {
    corn.add(new THREE.SphereGeometry(1, 8, 6), 0x7fae45, place(Math.sin(i * 2.1) * 0.017, Math.cos(i * 2.1) * 0.017, 0.045, { sx: 0.022, sy: 0.022, sz: 0.062 }));
  }
  shapes.corn = corn.geometry();
  const poop = new Kit();
  for (const [r, y, tube] of [[0.045, 0.024, 0.027], [0.029, 0.06, 0.023], [0.013, 0.09, 0.018]]) {
    poop.add(new THREE.TorusGeometry(r, tube, 8, 14), 0x6f4322, place(0, y, 0, { rx: Math.PI / 2 }), (v) => 0.75 + v.y * 4);
  }
  poop.add(new THREE.ConeGeometry(0.016, 0.04, 8), 0x7f4e2a, place(0.004, 0.118, 0, { rz: -0.35 }));
  poop.add(new THREE.CylinderGeometry(0.04, 0.05, 0.03, 12), 0x5b3417, place(0, 0.016, 0));
  shapes.poop = poop.geometry();
  const brush = new Kit();
  brush.add(new THREE.SphereGeometry(1, 14, 8), 0xd08a3e, place(0, 0.012, -0.045, { sx: 0.042, sy: 0.016, sz: 0.078 }));
  brush.add(new THREE.CylinderGeometry(0.013, 0.017, 0.15, 10), 0xb87430, place(0, 0.012, 0.09, { rx: Math.PI / 2 }));
  for (let i = 0; i < 24; i += 1) {
    brush.add(new THREE.ConeGeometry(0.005, 0.034, 4), 0x4a3020, place(((i % 4) - 1.5) * 0.016, -0.014, -0.1 + Math.floor(i / 4) * 0.022, { rx: Math.PI }));
  }
  shapes.brush = brush.geometry();
  const meshes = {};
  for (const [name, geometry] of Object.entries(shapes)) meshes[name] = () => new THREE.Mesh(geometry, material);
  return meshes;
}

function createWorld(scene, atlas) {
  const random = createRandom(11);
  const between = (low, high) => low + random() * (high - low);
  const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
  const leafy = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

  // ---- sky: a dome in two colours, and a few clouds that stay where they are.
  const dome = new THREE.SphereGeometry(90, 24, 12);
  const skyColors = [];
  const [low, high] = [new THREE.Color(0xdff2fb), new THREE.Color(0x5fb2e8)];
  for (let i = 0; i < dome.attributes.position.count; i += 1) {
    const c = low.clone().lerp(high, THREE.MathUtils.smoothstep(dome.attributes.position.getY(i) / 90, 0.02, 0.75));
    skyColors.push(c.r, c.g, c.b);
  }
  dome.setAttribute('color', new THREE.Float32BufferAttribute(skyColors, 3));
  const sky = new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false }));
  sky.renderOrder = -1;
  scene.add(sky);
  const clouds = new Kit();
  for (let i = 0; i < 7; i += 1) {
    const a = i * 0.9 + 0.3;
    for (let j = 0; j < 4; j += 1) {
      clouds.add(new THREE.IcosahedronGeometry(1, 2), 0xffffff, place(Math.sin(a) * 60 + (j - 1.5) * 4 * Math.cos(a), between(24, 27) + i % 3 * 5, Math.cos(a) * 60 - (j - 1.5) * 4 * Math.sin(a), { sx: between(3, 5), sy: between(1.5, 2.6), sz: between(3, 5) }));
    }
  }
  scene.add(clouds.build(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x8fa3b0 })));

  // ---- ground, fine inside the fence and coarse outside
  const lines = [];
  for (let v = -8.5; v <= 8.5; v += 0.25) lines.push(v);
  for (let v = 8.5, step = 0.8; v < 62;) { v += step; step *= 1.32; lines.push(v); lines.unshift(-v); }
  const position = [];
  const colors = [];
  const index = [];
  const [grass, grassDark, sand, mud] = [0x7fb24a, 0x5f9638, 0xd9bf85, 0x8a7a50].map((c) => new THREE.Color(c));
  const c = new THREE.Color();
  lines.forEach((z0, r) => lines.forEach((x, q) => {
    const z = z0 - 2;
    const d = pondDistance(x, z);
    position.push(x, groundHeight(x, z), z);
    const patch = Math.sin(x * 1.3 + Math.sin(z * 0.9)) * Math.sin(z * 1.1 + 2) * 0.35 + 0.4 + between(-0.12, 0.12);
    c.lerpColors(grass, grassDark, THREE.MathUtils.clamp(patch, 0, 1));
    c.lerp(sand, 1 - THREE.MathUtils.smoothstep(d + Math.sin(x * 5 + z * 4) * 0.06, POND.r + 0.12, POND.r + 0.5));
    c.lerp(mud, 1 - THREE.MathUtils.smoothstep(d, POND.r - 0.5, POND.r + 0.05));
    colors.push(c.r, c.g, c.b);
    if (r && q) {
      const i = r * lines.length + q;
      const up = i - lines.length;
      index.push(up - 1, i - 1, i, up - 1, i, up);
    }
  }));
  const land = new THREE.BufferGeometry();
  land.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  land.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  land.setIndex(index);
  land.computeVertexNormals();
  scene.add(new THREE.Mesh(land, solid));

  // ---- water. Not see-through, which is cheap and hides the paddling feet.
  const ripples = document.createElement('canvas');
  ripples.width = ripples.height = 256;
  const ctx = ripples.getContext('2d');
  ctx.fillStyle = '#4fa9cf';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 60; i += 1) {
    ctx.strokeStyle = i % 3 ? 'rgba(160,220,240,.35)' : 'rgba(30,110,160,.3)';
    ctx.lineWidth = 2 + random() * 3;
    const [x, y, w] = [random() * 256, random() * 256, 14 + random() * 34];
    for (const dx of [-256, 0, 256]) for (const dy of [-256, 0, 256]) {
      ctx.beginPath();
      ctx.moveTo(x + dx - w, y + dy);
      ctx.quadraticCurveTo(x + dx, y + dy - 9, x + dx + w, y + dy);
      ctx.stroke();
    }
  }
  const waterMap = new THREE.CanvasTexture(ripples);
  waterMap.colorSpace = THREE.SRGBColorSpace;
  waterMap.wrapS = waterMap.wrapT = THREE.RepeatWrapping;
  waterMap.repeat.set(2.4, 2.4);
  waterMap.anisotropy = 4;
  const water = new THREE.Mesh(new THREE.CircleGeometry(POND.r + 0.12, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: waterMap }));
  water.position.set(POND.x, WATER_LEVEL, POND.z);
  scene.add(water);
  const rings = [0, 1, 2, 3].map(() => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe9fbff, transparent: true, depthWrite: false }));
    ring.visible = false;
    ring.age = 9;
    scene.add(ring);
    return ring;
  });

  // ---- everything that never moves
  const still = new Kit();
  const wood = [0xb98a55, 0xa97a48, 0xc49763];
  const plank = new THREE.BoxGeometry(1, 1, 1);
  const fence = (x1, z1, x2, z2) => {
    const length = Math.hypot(x2 - x1, z2 - z1);
    const ry = Math.atan2(x2 - x1, z2 - z1);
    const count = Math.round(length / 1.5);
    for (let i = 0; i < count; i += 1) {
      const t = i / count;
      still.add(new THREE.CylinderGeometry(0.055, 0.065, 1, 7), wood[i % 3], place(x1 + (x2 - x1) * t, 0.48, z1 + (z2 - z1) * t));
    }
    for (const y of [0.38, 0.74]) still.add(plank, wood[y > 0.5 ? 0 : 1], place((x1 + x2) / 2, y, (z1 + z2) / 2, { ry, sx: 0.045, sy: 0.1, sz: length }));
  };
  const e = 0.15;
  const [x0, x1, z0, z1] = [YARD.minX - e, YARD.maxX + e, YARD.minZ - e, YARD.maxZ + e];
  fence(x0, z0, x1, z0); fence(x1, z0, x1, z1); fence(x1, z1, x0, z1); fence(x0, z1, x0, z0);

  const table = new THREE.Matrix4().makeRotationY(TABLE_TURN).setPosition(TABLE.x, 0, TABLE.z);
  const onTable = (x, y, z, more) => table.clone().multiply(place(x, y, z, more));
  for (const s of [-1, 0, 1]) still.add(plank, wood[s + 1], onTable(0, TABLE_TOP - 0.02, s * 0.165, { sx: 0.95, sy: 0.04, sz: 0.155 }));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) still.add(plank, 0x96693c, onTable(sx * 0.4, 0.35, sz * 0.18, { sx: 0.06, sy: 0.72, sz: 0.06 }));
  still.add(plank, 0x96693c, onTable(0, 0.62, 0, { sx: 0.84, sy: 0.07, sz: 0.4 }));

  // the bucket, heaped with food
  const bucketAt = new THREE.Vector3(-0.2, TABLE_TOP, 0).applyMatrix4(table);
  const lathe = (points, n = 24) => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), n);
  still.add(lathe([[0.001, 0.005], [0.115, 0.005], [0.12, 0.01], [0.16, 0.25], [0.17, 0.258], [0.17, 0.27], [0.155, 0.262], [0.14, 0.18], [0.001, 0.17]]), 0xa9bccb, place(bucketAt.x, bucketAt.y, bucketAt.z));
  still.add(new THREE.CylinderGeometry(0.148, 0.139, 0.03, 24, 1, true), 0x5f8fd0, place(bucketAt.x, bucketAt.y + 0.09, bucketAt.z));
  const shapes = createItemShapes(solid);
  const heap = ['carrot', 'corn', 'melon', 'carrot', 'corn', 'carrot', 'melon', 'carrot', 'corn'];
  heap.forEach((name, i) => {
    const a = i * 2.4;
    const r = i < 7 ? 0.085 : 0.02;
    const g = shapes[name]().geometry;
    // its own colours, joined in
    const m = place(bucketAt.x + Math.sin(a) * r, bucketAt.y + 0.255 + (i % 3) * 0.012, bucketAt.z + Math.cos(a) * r, { rx: -1.05 + random() * 0.4, ry: a, rz: random() });
    const from = still.color.length;
    still.add(g, 0xffffff, m);
    const paint = g.attributes.color.array;
    for (let k = 0; k < paint.length; k += 1) still.color[from + k] = paint[k];
  });

  // the trash can; its lid is separate
  still.add(lathe([[0.001, 0.02], [0.24, 0.02], [0.25, 0.03], [0.3, CAN.top - 0.02], [0.315, CAN.top - 0.015], [0.315, CAN.top], [0.29, CAN.top], [0.24, 0.06], [0.001, 0.06]]), 0x6d8b74, place(CAN.x, 0, CAN.z), (v) => (Math.hypot(v.x - CAN.x, v.z - CAN.z) < 0.295 && v.y > 0.05 && v.y < CAN.top - 0.03 ? 0.85 : 1));
  for (let i = 0; i < 14; i += 1) {
    const a = i / 14 * Math.PI * 2;
    still.add(plank, 0x5c7763, place(CAN.x + Math.sin(a) * 0.277, 0.37, CAN.z + Math.cos(a) * 0.277, { ry: a, rx: 0.07, sx: 0.025, sy: 0.58, sz: 0.012 }));
  }
  const canTurn = Math.atan2(-CAN.x, -CAN.z);
  const lidKit = new Kit().add(lathe([[0.001, 0.09], [0.05, 0.088], [0.2, 0.06], [0.32, 0.012], [0.33, 0], [0.001, 0.005]]), 0x86a68e, place(0, 0, 0.32));
  lidKit.add(new THREE.TorusGeometry(0.045, 0.012, 6, 12, Math.PI), 0x4d6454, place(0, 0.08, 0.32));
  const lid = lidKit.build(leafy);
  lid.position.set(CAN.x - Math.sin(canTurn) * 0.32, CAN.top + 0.004, CAN.z - Math.cos(canTurn) * 0.32);
  lid.rotation.order = 'YXZ';
  lid.rotation.y = canTurn;
  scene.add(lid);

  // the tree in the yard, and the ones outside
  const leaf = new THREE.IcosahedronGeometry(1, 2);
  const tree = (x, z, size, green) => {
    const y = groundHeight(x, z);
    still.add(new THREE.CylinderGeometry(0.13 * size, 0.2 * size, 1.9 * size, 8), 0x7d5a3a, place(x, y + 0.9 * size, z));
    for (const [dx, dy, dz, r] of [[0, 2.5, 0, 1], [0.65, 2.1, 0.2, 0.7], [-0.6, 2.15, -0.25, 0.72], [0.05, 2.1, 0.65, 0.66], [0.1, 3.15, -0.1, 0.62]]) {
      still.add(leaf, green, place(x + dx * size, y + dy * size, z + dz * size, { s: r * size * 0.95 }), (v) => 0.72 + 0.3 * THREE.MathUtils.clamp((v.y - y - 1.6 * size) / (2 * size), 0, 1));
    }
  };
  const yardTree = OBSTACLES.find((o) => o.name === 'tree');
  tree(yardTree.x, yardTree.z, 1.05, 0x5c9c3e);
  for (let i = 0; i < 15; i += 1) {
    const a = i / 15 * Math.PI * 2 + between(-0.12, 0.12);
    const r = between(12, 20);
    tree(Math.sin(a) * r, Math.cos(a) * r - 2, between(1.2, 1.9), [0x4f8f3b, 0x67a544, 0x3f7f42][i % 3]);
  }

  // round the pond: stones and reeds
  for (let i = 0; i < 15; i += 1) {
    const a = i * 0.42 + between(-0.1, 0.1) + 1.9;   // leaves the side facing the player open
    const r = POND.r + between(0.08, 0.22);
    still.add(new THREE.IcosahedronGeometry(1, 1), [0x9a9a94, 0x84857f, 0xaeaca3][i % 3], place(POND.x + Math.sin(a * 0.72 + 0.4) * r, 0, POND.z + Math.cos(a * 0.72 + 0.4) * r, { ry: i, sx: between(0.08, 0.17), sy: between(0.05, 0.1), sz: between(0.08, 0.14) }));
  }
  const plants = new Kit();
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.12, 1, 0.25], 3));
  blade.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  for (let i = 0; i < 46; i += 1) {
    const a = 2.3 + (i % 3) * 0.42 + between(-0.16, 0.16);
    const r = POND.r + between(-0.12, 0.1);
    const [x, z, h] = [POND.x + Math.sin(a) * r, POND.z + Math.cos(a) * r, between(0.5, 0.95)];
    plants.add(blade, 0x5f9a45, place(x, -0.08, z, { ry: random() * 6.3, sx: 0.035, sy: h, sz: 0.4 }));
    if (i % 4 === 0) {
      still.add(new THREE.CylinderGeometry(0.006, 0.008, 0.9, 4), 0x7d9a4a, place(x, 0.36, z));
      still.add(new THREE.CapsuleGeometry(0.022, 0.1, 3, 7), 0x6b4226, place(x, 0.84, z));
    }
  }
  const spot = () => {
    for (;;) {
      const [x, z] = [between(YARD.minX - 1.6, YARD.maxX + 1.6), between(YARD.minZ - 1.6, YARD.maxZ + 1.6)];
      if (pondDistance(x, z) > POND.r + 0.35 && Math.hypot(x, z) > 0.4) return [x, z];
    }
  };
  for (let i = 0; i < 380; i += 1) {
    const [x, z] = spot();
    for (let j = 0; j < 4; j += 1) {
      plants.add(blade, [0x6da544, 0x86bb50, 0x5a9339][i % 3], place(x + between(-0.04, 0.04), 0, z + between(-0.04, 0.04), { ry: j * 1.6 + random(), sx: 0.026, sy: between(0.07, 0.17), sz: 0.16 }));
    }
  }
  const petal = new THREE.CircleGeometry(1, 6).rotateX(-Math.PI / 2);
  for (let i = 0; i < 60; i += 1) {
    const [x, z] = spot();
    const h = between(0.08, 0.18);
    plants.add(blade, 0x5a9339, place(x, 0, z, { ry: i, sx: 0.012, sy: h, sz: 0.01 }));
    plants.add(petal, [0xffffff, 0xf6d6ea, 0xd9d4ff][i % 3], place(x, h, z, { rx: 0.3, ry: i, s: 0.032 }));
    plants.add(petal, 0xf7d154, place(x, h + 0.004, z, { rx: 0.3, ry: i, s: 0.012 }));
  }
  scene.add(plants.build(leafy));

  // ---- the board that shows how it is doing: a symbol and a bar for each need
  const signAt = OBSTACLES.find((o) => o.name === 'sign');
  const signTurn = Math.atan2(-signAt.x, -signAt.z);
  const sign = new THREE.Matrix4().makeRotationY(signTurn).setPosition(signAt.x, 0, signAt.z);
  const onSign = (x, y, z, more) => sign.clone().multiply(place(x, y, z, more));
  for (const s of [-1, 1]) still.add(plank, 0x96693c, onSign(s * 0.36, 0.72, -0.03, { sx: 0.06, sy: 1.5, sz: 0.05 }));
  still.add(plank, 0xb98a55, onSign(0, 1.12, 0, { sx: 0.92, sy: 0.78, sz: 0.04 }));
  scene.add(still.build(solid));
  const board = document.createElement('canvas');
  board.width = 512; board.height = 432;
  const boardMap = new THREE.CanvasTexture(board);
  boardMap.colorSpace = THREE.SRGBColorSpace;
  boardMap.anisotropy = 4;
  const boardMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.7256), new THREE.MeshBasicMaterial({ map: boardMap }));
  boardMesh.applyMatrix4(onSign(0, 1.12, 0.022));
  scene.add(boardMesh);
  let painted = '';
  function showNeeds(needs) {
    const names = ['food', 'fur', 'swim', 'love'];
    const key = names.map((n) => Math.round(needs[n] * 20)).join();
    if (key === painted) return;
    painted = key;
    const g = board.getContext('2d');
    g.fillStyle = '#f4e6c8';
    g.fillRect(0, 0, 512, 432);
    names.forEach((name, i) => {
      const y = 12 + i * 104;
      g.save();
      g.translate(20, y);
      g.scale(0.92, 0.92);
      PAINT_SYMBOL[name](g);
      g.restore();
      g.fillStyle = '#d3bf97';
      g.beginPath(); g.roundRect(140, y + 24, 344, 46, 23); g.fill();
      const value = Math.round(needs[name] * 20) / 20;
      g.fillStyle = value < 0.25 ? '#dc4a3d' : value < 0.5 ? '#f0a02e' : '#58ab45';
      if (value > 0) { g.beginPath(); g.roundRect(140, y + 24, Math.max(46, 344 * value), 46, 23); g.fill(); }
    });
    boardMap.needsUpdate = true;
  }

  // ---- soft dark spots under things pass for shadows
  const dot = document.createElement('canvas');
  dot.width = dot.height = 64;
  const d = dot.getContext('2d');
  const gradient = d.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(20,35,15,.55)');
  gradient.addColorStop(0.55, 'rgba(20,35,15,.32)');
  gradient.addColorStop(1, 'rgba(20,35,15,0)');
  d.fillStyle = gradient;
  d.fillRect(0, 0, 64, 64);
  const shadowMaterial = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const shadows = new THREE.InstancedMesh(flat, shadowMaterial, 32);
  shadows.frustumCulled = false;
  shadows.count = 0;
  scene.add(shadows);
  const matrix = new THREE.Matrix4();
  const stillShadows = [[TABLE.x, TABLE.z, TABLE_TURN, 0.62, 0.45], [CAN.x, CAN.z, 0, 0.46, 0.46], [yardTree.x, yardTree.z, 0, 1.5, 1.5], [signAt.x, signAt.z, signTurn, 0.6, 0.25]];
  function showShadows(moving) {         // [x, z, turn, half width, half length, height]
    shadows.count = Math.min(32, stillShadows.length + moving.length);
    [...stillShadows, ...moving].slice(0, 32).forEach(([x, z, ry, sx, sz, y = 0.012], i) => {
      shadows.setMatrixAt(i, matrix.copy(place(x, y, z, { ry, sx, sy: 1, sz })));
    });
    shadows.instanceMatrix.needsUpdate = true;
  }

  // ---- flying bits: water drops, crumbs, fluff
  const BITS = 60;
  const bits = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.014), new THREE.MeshLambertMaterial({ emissive: 0x222222 }), BITS);
  bits.frustumCulled = false;
  const flying = Array.from({ length: BITS }, () => ({ life: 0, at: new THREE.Vector3(), speed: new THREE.Vector3(), fall: 9 }));
  const nowhere = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < BITS; i += 1) { bits.setMatrixAt(i, nowhere); bits.setColorAt(i, new THREE.Color(1, 1, 1)); }
  scene.add(bits);
  let nextBit = 0;
  const bitColor = new THREE.Color();
  function burst(at, color, count, { speed = 1, up = 1.5, fall = 9, life = 0.8 } = {}) {
    for (let i = 0; i < count; i += 1) {
      const bit = flying[nextBit];
      bit.life = life * (0.6 + Math.random() * 0.4);
      bit.at.copy(at);
      bit.speed.set((Math.random() - 0.5) * 2 * speed, up * (0.5 + Math.random()), (Math.random() - 0.5) * 2 * speed);
      bit.fall = fall;
      bits.setColorAt(nextBit, bitColor.set(color));
      nextBit = (nextBit + 1) % BITS;
    }
    bits.instanceColor.needsUpdate = true;
  }
  let nextRing = 0;
  function ripple(x, z) {
    const ring = rings[nextRing];
    nextRing = (nextRing + 1) % rings.length;
    ring.age = 0;
    ring.position.set(x, WATER_LEVEL + 0.006, z);
  }

  let lidOpen = 0;
  function update(dt, clock, openLid) {
    waterMap.offset.set(Math.sin(clock * 0.21) * 0.06 + clock * 0.008, Math.cos(clock * 0.17) * 0.06);
    lidOpen += ((openLid ? 1 : 0) - lidOpen) * Math.min(1, dt * 9);
    lid.rotation.x = -lidOpen * 1.75;
    for (const ring of rings) {
      ring.age += dt;
      ring.visible = ring.age < 1.8;
      // Stops growing at the bank.
      const room = POND.r - pondDistance(ring.position.x, ring.position.z);
      ring.scale.setScalar(Math.min(0.25 + ring.age * 0.55, Math.max(0.2, room)));
      ring.material.opacity = 0.55 * Math.max(0, 1 - ring.age / 1.8);
    }
    let any = false;
    flying.forEach((bit, i) => {
      if (bit.life <= 0) return;
      any = true;
      bit.life -= dt;
      bit.speed.y -= bit.fall * dt;
      bit.at.addScaledVector(bit.speed, dt);
      bits.setMatrixAt(i, bit.life <= 0 ? nowhere : matrix.makeScale(1, 1, 1).setPosition(bit.at));
    });
    if (any) bits.instanceMatrix.needsUpdate = true;
  }
  showNeeds({ food: 1, fur: 1, swim: 1, love: 1 });

  return {
    update, showNeeds, showShadows, burst, ripple, shapes, solid,
    bucket: bucketAt.clone().setY(bucketAt.y + 0.25),
    brushHome: new THREE.Vector3(0.24, TABLE_TOP + 0.034, 0).applyMatrix4(table),
    brushTurn: TABLE_TURN + 0.35,
  };
}
