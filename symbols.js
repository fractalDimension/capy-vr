'use strict';
/* global THREE */
// Every picture in the game, painted once onto one image: the thought bubbles, and the small button
// pictures. Each is drawn on a 100 by 100 square.

const SYMBOLS = ['food', 'fur', 'swim', 'love', 'poop', 'sad', 'heart', 'note', 'excited', 'full',
  'trigger-right', 'trigger-left', 'mouse', 'pause', 'arrow', 'blank'];
const HINTS_FROM = 10;       // these have no bubble around them

const PAINT_SYMBOL = (() => {
  const fill = (ctx, color, path) => { ctx.fillStyle = color; ctx.fill(new Path2D(path)); };
  const line = (ctx, color, width, path) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.stroke(new Path2D(path));
  };
  const scaled = (ctx, x, y, size, paint) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    paint(ctx);
    ctx.restore();
  };
  const heart = 'M50 84C20 62 12 48 12 34C12 20 23 13 33 13C41 13 47 18 50 25C53 18 59 13 67 13C77 13 88 20 88 34C88 48 80 62 50 84Z';
  const carrot = (ctx) => {
    fill(ctx, '#4c9a3a', 'M60 38C54 22 60 10 66 6C70 14 70 20 69 25C75 15 84 11 92 12C90 20 84 26 78 30C84 29 91 31 95 35C87 42 74 44 64 42Z');
    fill(ctx, '#f07f22', 'M57 33C66 34 71 41 69 48C62 66 38 86 9 93C15 64 36 38 57 33Z');
    line(ctx, '#c75d10', 3.5, 'M44 47L52 53M31 62L41 69M24 77L30 80');
  };
  const pile = (ctx) => {
    fill(ctx, '#7a4a26', 'M50 12C58 18 64 24 62 34C74 35 80 44 76 54C88 56 93 66 90 75C87 85 78 88 50 88C22 88 13 85 10 75C7 66 12 56 24 54C20 44 27 35 38 35C46 32 51 24 50 12Z');
    line(ctx, '#5b3417', 4, 'M34 54C46 58 60 56 68 50M22 74C42 79 64 77 80 70');
  };
  const pad = (ctx, right) => {     // a controller from above, with the trigger lit
    ctx.save();
    if (!right) { ctx.translate(100, 0); ctx.scale(-1, 1); }
    fill(ctx, '#3a3a3a', 'M17 57A33 33 0 1 1 74 80L76 99H50L49 90A33 33 0 0 1 17 57Z');
    fill(ctx, '#ffffff', 'M17 25Q17 0 38 0H62Q83 0 83 25Q50 13 17 25Z');
    ctx.fillStyle = '#6e6e6e';
    for (const [x, y, r] of [[39, 42, 6], [55, 64, 6], [68, 42, 9]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    ctx.restore();
  };
  return {
    food: carrot,
    fur(ctx) {
      line(ctx, '#5a3a20', 3.5, 'M20 52V82M29 54V86M38 54V88M47 54V88M56 54V88M65 54V86M74 52V82');
      fill(ctx, '#d08a3e', 'M12 34C12 26 18 22 26 22H70C82 22 90 28 90 38C90 50 82 56 70 56H26C17 56 12 50 12 42Z');
      line(ctx, '#f3c385', 4, 'M24 32H68');
      line(ctx, '#ffc928', 3, 'M86 62V76M79 69H93');
    },
    swim(ctx) {
      for (const [y, color] of [[34, '#7ccdf2'], [54, '#3ba5df'], [74, '#1f7fbd']]) {
        line(ctx, color, 9, `M10 ${y}C18 ${y - 14} 28 ${y - 14} 36 ${y}S54 ${y + 14} 63 ${y}S82 ${y - 14} 90 ${y}`);
      }
    },
    love(ctx) {                    // a hand reaching for a heart
      scaled(ctx, 29, 0, 0.44, (c) => fill(c, '#ef4b6c', heart));
      fill(ctx, '#e8b088', 'M22 62C20 56 27 53 31 58L37 66V50C37 43 46 43 46 50V47C46 40 55 40 55 47V50C55 43 64 43 64 50V54C64 48 73 48 73 55V76C73 88 65 95 54 95H49C41 95 36 91 32 83Z');
      line(ctx, '#b77d56', 2.5, 'M46 50V64M55 50V64M64 54V66');
    },
    poop(ctx) {                    // from the ground into the trash can
      scaled(ctx, 2, 46, 0.46, pile);
      line(ctx, '#3a9b46', 6, 'M26 38C34 14 54 10 68 26');
      fill(ctx, '#3a9b46', 'M76 38L58 32L73 17Z');
      fill(ctx, '#7c8b99', 'M54 50H94L90 92H58Z');
      fill(ctx, '#5c6a77', 'M50 44H98V52H50Z');
      line(ctx, '#5c6a77', 3.5, 'M66 58L68 86M74 58V86M82 58L80 86');
    },
    sad(ctx) {
      fill(ctx, '#b98552', 'M18 50C18 28 32 16 50 16S82 28 82 50S70 86 50 86S18 72 18 50Z');
      fill(ctx, '#2d1c10', 'M34 42a5 6 0 1 0 .1 0ZM66 42a5 6 0 1 0 .1 0Z');
      line(ctx, '#2d1c10', 5, 'M36 72C42 62 58 62 64 72M26 34L38 30M74 34L62 30');
      fill(ctx, '#4fb4e8', 'M70 54C76 62 77 66 74 70C71 73 66 72 65 68C64 64 67 60 70 54Z');
    },
    heart(ctx) { fill(ctx, '#ef4b6c', heart); fill(ctx, '#ff9fb3', 'M24 32a8 9 0 1 0 14 -8Z'); },
    note(ctx) {
      fill(ctx, '#7b52c7', 'M36 18L82 8V66H74V28L44 34V78H36Z');
      fill(ctx, '#7b52c7', 'M31 66a14 11 0 1 0 .1 0ZM69 55a14 11 0 1 0 .1 0Z');
    },
    excited(ctx) {
      fill(ctx, '#f59a1b', 'M40 10H60L56 62H44ZM50 70a10 10 0 1 0 .1 0Z');
      line(ctx, '#ffcf4a', 6, 'M22 22L30 34M78 22L70 34M14 52H27M86 52H73');
    },
    full(ctx) {
      carrot(ctx);
      line(ctx, '#ffffff', 15, 'M14 14L86 86');
      line(ctx, '#e0333c', 9, 'M14 14L86 86');
    },
    'trigger-right': (ctx) => pad(ctx, true),
    'trigger-left': (ctx) => pad(ctx, false),
    mouse(ctx) {
      fill(ctx, '#3a3a3a', 'M22 40C22 20 34 8 50 8S78 20 78 40V62C78 82 66 94 50 94S22 82 22 62Z');
      fill(ctx, '#ffffff', 'M20 44C20 20 32 6 48 6V44Z');
    },
    pause(ctx) {
      fill(ctx, '#1f3a2a', 'M4 50a46 46 0 1 0 92 0a46 46 0 1 0 -92 0Z');
      fill(ctx, '#ffffff', 'M32 28H44V72H32ZM56 28H68V72H56Z');
    },
    arrow(ctx) {
      line(ctx, '#24402c', 20, 'M50 14V78M26 56L50 82L74 56');
      line(ctx, '#ffe25a', 12, 'M50 14V78M26 56L50 82L74 56');
    },
    blank() {},
  };
})();

function paintAtlas() {
  const CELL = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CELL * 4;
  const ctx = canvas.getContext('2d');
  SYMBOLS.forEach((name, i) => {
    ctx.save();
    ctx.translate((i % 4) * CELL, Math.floor(i / 4) * CELL);
    if (i < HINTS_FROM) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#5d4630';
      ctx.lineWidth = 7;
      const bubble = new Path2D('M128 10C196 10 246 48 246 106S196 202 128 202S10 164 10 106S60 10 128 10Z');
      ctx.fill(bubble); ctx.stroke(bubble);
      for (const [x, y, r] of [[92, 216, 13], [74, 240, 7]]) {
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.lineWidth = 5; ctx.stroke();
      }
      ctx.translate(60, 38);
      ctx.scale(1.36, 1.36);
    } else {
      ctx.translate(12, 12);
      ctx.scale(2.32, 2.32);
    }
    PAINT_SYMBOL[name](ctx);
    ctx.restore();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// A flat picture that turns to face the player. show(name) picks what is on it.
function createPicture(atlas, size, { onTop = false } = {}) {
  const geometry = new THREE.PlaneGeometry(size, size);
  const material = new THREE.MeshBasicMaterial({ map: atlas, transparent: true, depthWrite: false, depthTest: !onTop });
  const mesh = new THREE.Mesh(geometry, material);
  if (onTop) mesh.renderOrder = 10;
  let shown = null;
  mesh.show = (name) => {
    mesh.visible = Boolean(name);
    if (!name || name === shown) return;
    shown = name;
    const i = SYMBOLS.indexOf(name);
    const u = (i % 4) / 4;
    const v = 1 - Math.floor(i / 4) / 4;
    const e = 0.002;
    geometry.attributes.uv.array.set([u + e, v - e, u + 0.25 - e, v - e, u + e, v - 0.25 + e, u + 0.25 - e, v - 0.25 + e]);
    geometry.attributes.uv.needsUpdate = true;
  };
  mesh.show('blank');
  mesh.visible = false;
  return mesh;
}
