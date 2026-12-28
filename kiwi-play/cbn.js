/* Color by number: a picture maker, so there is always a new picture.
   Pictures are built from simple parts (trucks, rockets, houses, fish, robots…) placed in a small scene,
   with crayon colors picked at random (at most 5). Every part is its own tap area.
   window.CBN.make(opts) -> { key, sig, pic } where pic uses the same format as the hand-drawn pictures in games.js. */
(function () {
  // Crayons: [hex, spoken name]. Spoken names are recorded in the voice pack (see kiwi-play-tools/voice/build_lines.py).
  const C = {
    red: '#C9473A', blue: '#4A6FA5', yellow: '#EBC34F', green: '#7E9A4F', orange: '#E08A3C', purple: '#8A6FB0',
    pink: '#E89AC7', brown: '#8A5A33', black: '#2B3B39', gray: '#9AABA7', 'light blue': '#9CC6E4'
  };
  const BRIGHT = ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'];
  const r = (n) => Math.floor(Math.random() * n);
  const pick = (a) => a[r(a.length)];
  const chance = (p) => Math.random() < p;

  // part helpers (local 200 x 200 box; things stand on y = 190)
  const rect = (x, y, w, h, g, o) => Object.assign({ el: 'rect', a: { x, y, width: w, height: h, rx: (o && o.rx) || 6 }, g, lx: x + w / 2, ly: y + h / 2 + 7 }, o || {});
  const circ = (cx, cy, rr, g, o) => Object.assign({ el: 'circle', a: { cx, cy, r: rr }, g, lx: cx, ly: cy + 7 }, o || {});
  const ell = (cx, cy, rx, ry, g, o) => Object.assign({ el: 'ellipse', a: { cx, cy, rx, ry }, g, lx: cx, ly: cy + 7 }, o || {});
  const path = (d, g, lx, ly, o) => Object.assign({ el: 'path', a: { d }, g, lx, ly }, o || {});
  const wheels = (xs, y, rr) => ({ parts: xs.map((x) => circ(x, y, rr, 'wheel', { fs: 18 })), decor: xs.map((x) => '<circle cx="' + x + '" cy="' + y + '" r="' + Math.round(rr * 0.36) + '" fill="#DCE3E1" stroke="#5E6E6B" stroke-width="2"/>').join('') });
  const cab = (x) => [path('M' + x + ' 150 V95 C' + x + ' 88 ' + (x + 5) + ' 84 ' + (x + 12) + ' 84 H' + (x + 32) + ' L' + (x + 55) + ' 115 V150 Z', 'cab', x + 30, 142, { fs: 18 }),
    path('M' + (x + 9) + ' 92 H' + (x + 30) + ' L' + (x + 45) + ' 114 H' + (x + 9) + ' Z', 'glass', x + 22, 110, { fs: 15 })];
  const vehicle = { wheel: ['black'], glass: ['light blue', 'blue'], cab: BRIGHT, trim: ['gray', 'black', 'yellow'] };

  // Each maker returns { name, parts, groups: {group: [color names]}, decor, ground: true if it stands on the ground }
  const MAKERS = {
    firetruck: () => { const w = wheels([40, 92, 160], 155, 20); return { name: 'fire truck', ground: true, flip: true,
      parts: [rect(10, 80, 122, 70, 'cab', { lx: 116, ly: 140, fs: 20 }), rect(20, 62, 100, 14, 'ladder', { rx: 5, lx: 70, ly: 74, fs: 13 }), rect(52, 92, 44, 30, 'glass', { fs: 16 })].concat(cab(130), w.parts),
      groups: Object.assign({}, vehicle, { cab: ['red', 'red', 'orange', 'yellow'], ladder: ['yellow', 'gray'] }),
      decor: '<path d="M30 62 V76 M45 62 V76 M60 62 V76 M75 62 V76 M90 62 V76 M105 62 V76" stroke="#5E6E6B" stroke-width="2"/>' + w.decor }; },
    dumptruck: () => { const w = wheels([40, 100, 162], 156, 20); return { name: 'dump truck', ground: true, flip: true,
      parts: [circ(42, 64, 16, 'rock', { fs: 15, ly: 66 }), circ(70, 56, 20, 'rock', { fs: 16, ly: 56 }), circ(98, 64, 16, 'rock', { fs: 15, ly: 66 }),
        path('M6 66 L22 122 H124 L132 66 Z', 'bed', 70, 102, { fs: 26 }), rect(8, 122, 175, 16, 'trim', { rx: 4, lx: 140, ly: 136, fs: 13 })].concat(cab(130), w.parts),
      groups: Object.assign({}, vehicle, { bed: ['yellow', 'orange', 'red', 'green'], rock: ['gray', 'brown'] }), decor: w.decor }; },
    bus: () => { const w = wheels([45, 150], 154, 20); return { name: 'school bus', ground: true, flip: true,
      parts: [rect(6, 64, 186, 86, 'cab', { rx: 12, lx: 62, ly: 140, fs: 18 }), rect(18, 76, 34, 30, 'glass', { fs: 15 }), rect(60, 76, 34, 30, 'glass', { fs: 15 }), rect(102, 76, 34, 30, 'glass', { fs: 15 }),
        rect(148, 76, 32, 62, 'door', { rx: 4, fs: 16 }), rect(6, 112, 140, 12, 'trim', { rx: 3, lx: 110, ly: 122, fs: 11 })].concat(w.parts),
      groups: Object.assign({}, vehicle, { cab: ['yellow', 'yellow', 'orange'], door: ['gray', 'blue', 'red'], trim: ['black', 'red'] }), decor: w.decor }; },
    garbage: () => { const w = wheels([42, 98, 160], 155, 20); return { name: 'garbage truck', ground: true, flip: true,
      parts: [rect(8, 60, 122, 90, 'box', { rx: 4, lx: 70, ly: 98, fs: 24 }), rect(20, 118, 98, 22, 'trim', { rx: 4, fs: 15 })].concat(cab(130), w.parts),
      groups: Object.assign({}, vehicle, { box: ['green', 'blue', 'gray', 'orange'], trim: ['yellow', 'gray'] }), decor: w.decor }; },
    mixer: () => { const w = wheels([40, 92, 160], 156, 20); return { name: 'cement mixer', ground: true, flip: true,
      parts: [rect(8, 124, 175, 16, 'trim', { rx: 4, lx: 64, ly: 138, fs: 12 }), ell(70, 90, 62, 36, 'drum', { lx: 56, ly: 98, fs: 24 }), path('M106 70 L132 84 L132 100 L106 112 Z', 'chute', 120, 98, { fs: 13 })].concat(cab(132), w.parts),
      groups: Object.assign({}, vehicle, { drum: ['orange', 'gray', 'yellow', 'blue'], chute: ['gray', 'black'] }),
      decor: '<path d="M34 64 L58 118 M66 56 L92 122" stroke="#5E6E6B" stroke-width="3" fill="none"/>' + w.decor }; },
    icecream: () => { const w = wheels([45, 150], 154, 20); return { name: 'ice cream truck', ground: true, flip: true,
      parts: [circ(64, 26, 18, 'scoop', { fs: 16 }), path('M48 38 H80 L64 64 Z', 'cone', 64, 52, { fs: 13 }),
        rect(8, 64, 132, 86, 'box', { rx: 10, lx: 72, ly: 138, fs: 18 }), rect(24, 78, 84, 36, 'glass', { fs: 18 })].concat(cab(138), w.parts),
      groups: Object.assign({}, vehicle, { box: ['pink', 'blue', 'light blue', 'yellow'], scoop: ['pink', 'purple', 'brown'], cone: ['orange', 'brown'] }), decor: w.decor }; },
    car: () => { const w = wheels([50, 150], 146, 21); return { name: 'car', ground: true, flip: true,
      parts: [path('M10 142 V112 C10 102 18 98 28 96 L56 92 L80 62 H140 L168 92 C182 94 190 100 190 114 V142 Z', 'cab', 100, 128, { fs: 24 }),
        path('M86 70 H112 V92 H66 Z', 'glass', 96, 88, { fs: 15 }), path('M120 70 H136 L156 92 H120 Z', 'glass', 134, 88, { fs: 15 })].concat(w.parts),
      groups: vehicle, decor: w.decor }; },
    train: () => { const w = wheels([50, 95, 152], 150, 19); return { name: 'train', ground: true, flip: true,
      parts: [path('M40 92 L34 54 H66 L60 92 Z', 'chim', 50, 80, { fs: 14 }), rect(18, 88, 100, 52, 'cab', { rx: 10, lx: 70, ly: 122, fs: 22 }),
        rect(110, 50, 74, 90, 'body2', { rx: 6, lx: 147, ly: 130, fs: 18 }), rect(124, 62, 44, 32, 'glass', { fs: 16 }), path('M18 138 L2 166 H40 Z', 'trim', 22, 160, { fs: 12 })].concat(w.parts),
      groups: Object.assign({}, vehicle, { chim: ['black', 'gray'], body2: BRIGHT, trim: ['red', 'yellow', 'gray'] }), decor: w.decor }; },
    rocket: () => ({ name: 'rocket', flame: true,
      parts: [path('M78 152 L100 196 L122 152 Z', 'flame', 100, 172, { fs: 14 }), path('M70 108 L38 168 H74 Z', 'fin', 60, 158, { fs: 15 }), path('M130 108 L162 168 H126 Z', 'fin', 140, 158, { fs: 15 }),
        path('M73 60 C70 90 68 120 72 156 H128 C132 120 130 90 127 60 Z', 'body', 100, 146, { fs: 18 }), path('M100 8 C116 24 124 42 127 62 H73 C76 42 84 24 100 8 Z', 'nose', 100, 48, { fs: 18 }), circ(100, 98, 17, 'glass', { fs: 16 })],
      groups: { flame: ['orange', 'yellow'], fin: ['red', 'blue', 'purple', 'green'], body: ['gray', 'light blue', 'yellow', 'pink'], nose: ['red', 'blue', 'orange', 'purple'], glass: ['light blue', 'blue'] } }),
    house: () => ({ name: 'house', ground: true,
      parts: [rect(132, 32, 22, 50, 'chim', { rx: 2, lx: 143, ly: 52, fs: 13 }), rect(32, 90, 136, 100, 'wall', { rx: 2, lx: 58, ly: 180, fs: 18 }), path('M14 96 L100 24 L186 96 Z', 'roof', 100, 80, { fs: 24 }),
        rect(86, 130, 34, 60, 'door', { rx: 4, fs: 18 }), rect(44, 110, 32, 30, 'glass', { rx: 3, fs: 15 }), rect(132, 110, 28, 30, 'glass', { rx: 3, fs: 15 })],
      groups: { chim: ['brown', 'gray', 'red'], wall: ['yellow', 'pink', 'light blue', 'orange', 'green'], roof: ['red', 'brown', 'blue', 'purple'], door: ['brown', 'red', 'blue', 'green'], glass: ['light blue', 'blue'] } }),
    tree: () => ({ name: 'tree', ground: true,
      parts: [rect(88, 116, 26, 76, 'trunk', { rx: 4, lx: 101, ly: 172, fs: 16 }), circ(68, 100, 36, 'leaf', { lx: 60, ly: 112, fs: 18 }), circ(132, 100, 36, 'leaf', { lx: 142, ly: 112, fs: 18 }), circ(100, 64, 46, 'leaf', { ly: 62, fs: 22 })]
        .concat(chance(0.5) ? [circ(84, 86, 11, 'fruit', { fs: 13, ly: 91 }), circ(118, 96, 11, 'fruit', { fs: 13, ly: 101 })] : []),
      groups: { trunk: ['brown'], leaf: ['green', 'green', 'orange', 'yellow'], fruit: ['red', 'orange', 'purple'] } }),
    flower: () => { const pts = [0, 60, 120, 180, 240, 300].map((a) => [100 + 34 * Math.cos(a * Math.PI / 180), 70 + 34 * Math.sin(a * Math.PI / 180)]);
      return { name: 'flower', ground: true,
        parts: [rect(94, 96, 12, 96, 'stem', { rx: 4, lx: 100, ly: 186, fs: 11 }), path('M100 168 C72 160 58 138 60 128 C80 126 98 144 100 168 Z', 'stem', 78, 148, { fs: 13 })]
          .concat(pts.map(([x, y]) => circ(Math.round(x), Math.round(y), 22, 'petal', { lx: Math.round(100 + 46 * (x - 100) / 34), ly: Math.round(70 + 46 * (y - 70) / 34) + 6, fs: 15 })), [circ(100, 70, 21, 'mid', { fs: 18 })]),
        groups: { stem: ['green'], petal: ['pink', 'purple', 'red', 'blue', 'orange', 'yellow'], mid: ['yellow', 'orange', 'brown'] } }; },
    fish: () => ({ name: 'fish', water: true, flip: true,
      parts: [path('M78 64 C88 40 114 40 126 66 Z', 'fin', 102, 62, { fs: 14 }), path('M148 100 L194 66 V134 Z', 'fin', 176, 107, { fs: 16 }), ell(95, 100, 66, 42, 'body', { lx: 92, ly: 116, fs: 24 }),
        path('M96 60 C108 80 108 120 96 140 C120 136 124 64 96 60 Z', 'stripe', 108, 106, { fs: 12 })],
      groups: { fin: ['orange', 'yellow', 'purple', 'blue', 'red'], body: ['orange', 'yellow', 'pink', 'blue', 'green'], stripe: ['black', 'purple', 'red', 'blue'] },
      decor: '<circle cx="54" cy="92" r="8" fill="#fff" stroke="#5E6E6B" stroke-width="2"/><circle cx="54" cy="92" r="3.5" fill="#1F3B39"/>' }),
    boat: () => ({ name: 'sailboat', sea: true, flip: true,
      parts: [path('M96 28 V128 H38 Z', 'sail', 76, 112, { fs: 18 }), path('M106 44 V128 H160 Z', 'sail2', 122, 116, { fs: 16 }), path('M96 28 L96 12 L120 20 Z', 'flag', 104, 23, { fs: 9 }),
        path('M18 134 H182 L160 172 H40 Z', 'hull', 100, 160, { fs: 22 })],
      groups: { sail: ['yellow', 'pink', 'light blue', 'orange'], sail2: ['red', 'blue', 'purple', 'green'], flag: ['red', 'yellow'], hull: ['brown', 'red', 'blue', 'black'] },
      decor: '<path d="M101 26 V132" stroke="#5E6E6B" stroke-width="4"/>' }),
    balloon: () => ({ name: 'hot air balloon', sky: true,
      parts: [circ(100, 74, 68, 'env', { lx: 52, ly: 82, fs: 20 }), ell(100, 74, 26, 68, 'env2', { fs: 20 }), rect(80, 164, 40, 28, 'basket', { rx: 4, fs: 15 })],
      groups: { env: ['red', 'blue', 'purple', 'orange'], env2: ['yellow', 'pink', 'light blue', 'green'], basket: ['brown'] },
      decor: '<path d="M52 124 L82 164 M148 124 L118 164 M88 140 L92 164 M112 140 L108 164" stroke="#5E6E6B" stroke-width="2.5"/>' }),
    kite: () => ({ name: 'kite', sky: true,
      parts: [path('M100 16 L100 92 L44 92 Z', 'k1', 84, 74, { fs: 16 }), path('M100 16 L156 92 L100 92 Z', 'k2', 116, 74, { fs: 16 }), path('M44 92 L100 92 L100 176 Z', 'k2', 84, 114, { fs: 16 }), path('M100 92 L156 92 L100 176 Z', 'k1', 116, 114, { fs: 16 })],
      groups: { k1: BRIGHT, k2: BRIGHT },
      decor: '<path d="M100 176 C110 186 90 192 104 200" stroke="#5E6E6B" stroke-width="2.5" fill="none"/><path d="M100 16 V176 M44 92 H156" stroke="#5E6E6B" stroke-width="2"/>' }),
    butterfly: () => ({ name: 'butterfly', sky: true,
      parts: [ell(64, 72, 42, 38, 'wing', { lx: 56, ly: 64, fs: 18 }), ell(136, 72, 42, 38, 'wing', { lx: 144, ly: 64, fs: 18 }), ell(72, 132, 32, 28, 'wing2', { lx: 66, ly: 140, fs: 16 }), ell(128, 132, 32, 28, 'wing2', { lx: 134, ly: 140, fs: 16 }),
        circ(70, 84, 13, 'spot', { fs: 12, ly: 89 }), circ(130, 84, 13, 'spot', { fs: 12, ly: 89 }), ell(100, 104, 12, 58, 'body', { fs: 13 })],
      groups: { wing: ['orange', 'blue', 'purple', 'pink', 'yellow'], wing2: ['yellow', 'light blue', 'pink', 'green', 'red'], spot: ['black', 'purple', 'red'], body: ['black', 'brown'] },
      decor: '<path d="M96 48 C90 34 84 30 78 28 M104 48 C110 34 116 30 122 28" stroke="#5E6E6B" stroke-width="2.5" fill="none"/>' }),
    robot: () => ({ name: 'robot', ground: true,
      parts: [circ(100, 22, 11, 'light', { fs: 12, ly: 26 }), rect(70, 156, 24, 36, 'leg', { rx: 6, fs: 14 }), rect(106, 156, 24, 36, 'leg', { rx: 6, fs: 14 }),
        rect(28, 96, 22, 54, 'arm', { rx: 10, fs: 14 }), rect(150, 96, 22, 54, 'arm', { rx: 10, fs: 14 }), rect(52, 88, 96, 74, 'body', { rx: 10, lx: 100, ly: 156, fs: 14 }),
        rect(72, 100, 56, 34, 'glass', { rx: 4, fs: 18 }), rect(68, 34, 64, 50, 'head', { rx: 10, lx: 100, ly: 78, fs: 12 })],
      groups: { light: ['red', 'yellow', 'green'], leg: ['gray', 'black', 'blue'], arm: ['gray', 'blue', 'orange'], body: ['blue', 'gray', 'orange', 'green', 'purple'], glass: ['light blue', 'green', 'yellow'], head: ['gray', 'yellow', 'light blue', 'orange'] },
      decor: '<path d="M100 34 V24" stroke="#5E6E6B" stroke-width="3"/><circle cx="86" cy="54" r="7" fill="#1F3B39"/><circle cx="114" cy="54" r="7" fill="#1F3B39"/>' }),
    hero: () => ({ name: 'superhero', ground: true,
      parts: [path('M78 66 L46 192 H154 L122 66 Z', 'cape', 62, 182, { fs: 16 }), rect(56, 70, 20, 62, 'arm', { rx: 9, fs: 13 }), rect(124, 70, 20, 62, 'arm', { rx: 9, fs: 13 }),
        rect(80, 136, 18, 54, 'leg', { rx: 7, lx: 89, ly: 172, fs: 12 }), rect(102, 136, 18, 54, 'leg', { rx: 7, lx: 111, ly: 172, fs: 12 }),
        rect(76, 64, 48, 76, 'suit', { rx: 12, lx: 100, ly: 122, fs: 13 }), path('M100 72 L106 86 L121 86 L109 95 L114 110 L100 101 L86 110 L91 95 L79 86 L94 86 Z', 'emblem', 100, 98, { fs: 11 }), rect(76, 124, 48, 14, 'belt', { rx: 4, lx: 100, ly: 135, fs: 11 })],
      groups: { cape: ['red', 'purple', 'orange', 'green'], arm: ['blue', 'green', 'purple', 'gray'], leg: ['blue', 'black', 'gray'], suit: ['blue', 'green', 'purple', 'gray'], emblem: ['yellow'], belt: ['yellow', 'black', 'red'] },
      decor: '<circle cx="100" cy="40" r="24" fill="#F3D7BE" stroke="#5E6E6B" stroke-width="3"/><path d="M78 36 H122 V46 H78 Z" fill="#1F3B39" opacity=".85"/><circle cx="91" cy="41" r="3" fill="#fff"/><circle cx="109" cy="41" r="3" fill="#fff"/><path d="M92 52 Q100 58 108 52" stroke="#5E6E6B" stroke-width="2.5" fill="none"/>' }),
    shield: () => ({ name: 'hero shield',
      parts: [path('M100 10 L176 36 C176 110 150 160 100 190 C50 160 24 110 24 36 Z', 'out', 100, 172, { fs: 18 }), path('M100 34 L154 52 C154 106 136 140 100 164 C64 140 46 106 46 52 Z', 'in', 100, 150, { fs: 18 }),
        path('M100 58 L111 86 L140 86 L117 104 L126 132 L100 115 L74 132 L83 104 L60 86 L89 86 Z', 'star', 100, 104, { fs: 18 })],
      groups: { out: ['red', 'blue', 'purple', 'gray'], in: ['blue', 'red', 'green', 'light blue'], star: ['yellow', 'orange'] } }),
    cupcake: () => ({ name: 'cupcake',
      parts: [path('M54 120 H146 L132 192 H68 Z', 'wrap', 100, 166, { fs: 20 }), path('M44 126 C38 96 68 82 80 84 C86 56 114 56 120 84 C132 82 162 96 156 126 Z', 'frost', 100, 112, { fs: 22 }), circ(100, 52, 15, 'cherry', { fs: 14, ly: 57 })],
      groups: { wrap: ['blue', 'yellow', 'green', 'purple', 'orange'], frost: ['pink', 'light blue', 'brown', 'purple'], cherry: ['red'] },
      decor: '<path d="M76 122 L80 190 M100 122 V190 M124 122 L120 190" stroke="#5E6E6B" stroke-width="2"/>' }),
    turtle: () => ({ name: 'turtle', ground: true, flip: true,
      parts: [circ(164, 128, 22, 'skin', { fs: 15 }), ell(56, 168, 16, 14, 'skin', { fs: 12 }), ell(132, 168, 16, 14, 'skin', { fs: 12 }), path('M28 160 C28 90 64 62 96 62 C128 62 164 90 164 160 Z', 'shell', 96, 140, { fs: 22 }),
        circ(96, 104, 22, 'spot', { fs: 15 })],
      groups: { skin: ['green', 'yellow'], shell: ['brown', 'orange', 'green', 'blue'], spot: ['yellow', 'orange', 'brown'] },
      decor: '<circle cx="172" cy="122" r="3.5" fill="#1F3B39"/>' }),
    snail: () => ({ name: 'snail', ground: true, flip: true,
      parts: [path('M20 190 C20 170 40 168 60 168 H178 C186 168 190 176 190 190 Z', 'body', 160, 186, { fs: 13 }), circ(100, 118, 52, 'shell', { lx: 72, ly: 104, fs: 18 }), circ(104, 122, 24, 'mid', { fs: 15 })],
      groups: { body: ['green', 'yellow', 'gray'], shell: ['orange', 'brown', 'purple', 'pink'], mid: ['yellow', 'red', 'blue'] },
      decor: '<path d="M176 170 L180 140 M186 172 L194 144" stroke="#5E6E6B" stroke-width="3"/><circle cx="180" cy="138" r="4" fill="#1F3B39"/><circle cx="194" cy="142" r="4" fill="#1F3B39"/>' })
  };
  const SMALL = {
    sun: () => ({ parts: [circ(100, 100, 56, 'sun', { fs: 22 })], groups: { sun: ['yellow', 'orange'] },
      decor: '<g stroke="#D9A21E" stroke-width="7" stroke-linecap="round"><path d="M100 18 V30 M100 170 V182 M18 100 H30 M170 100 H182 M42 42 L50 50 M150 150 L158 158 M158 42 L150 50 M42 158 L50 150"/></g>' }),
    cloud: () => ({ parts: [path('M40 130 C14 130 14 92 42 92 C46 62 82 56 96 78 C112 56 156 64 152 96 C182 96 182 130 156 130 Z', 'cloud', 98, 116, { fs: 20 })], groups: { cloud: ['gray', 'light blue'] } }),
    star: () => ({ parts: [path('M100 20 L122 76 L182 76 L134 112 L152 172 L100 136 L48 172 L66 112 L18 76 L78 76 Z', 'star', 100, 112, { fs: 24 })], groups: { star: ['yellow', 'orange'] } }),
    moon: () => ({ parts: [path('M120 20 C70 30 46 70 52 112 C58 156 100 186 146 176 C96 170 70 128 80 86 C88 52 104 34 120 20 Z', 'moon', 76, 110, { fs: 20 })], groups: { moon: ['yellow', 'gray'] } }),
    planet: () => ({ parts: [circ(100, 100, 48, 'planet', { fs: 20, ly: 96 }), path('M30 120 C40 96 160 70 176 84 C186 96 150 118 104 130 C60 142 24 136 30 120 Z M60 120 C80 120 130 108 150 96 C120 104 82 114 60 120 Z', 'ring', 46, 132, { fs: 12 })],
      groups: { planet: ['orange', 'purple', 'pink', 'green'], ring: ['yellow', 'light blue', 'gray'] } }),
    balloons: () => ({ parts: [ell(66, 70, 30, 36, 'b1', { fs: 18 }), ell(134, 70, 30, 36, 'b2', { fs: 18 }), ell(100, 52, 30, 36, 'b3', { fs: 18 })],
      groups: { b1: BRIGHT, b2: BRIGHT, b3: BRIGHT }, decor: '<path d="M66 106 L98 190 M134 106 L102 190 M100 88 V190" stroke="#5E6E6B" stroke-width="2"/>' }),
    tree: MAKERS.tree, flower: MAKERS.flower, butterfly: MAKERS.butterfly
  };

  // Scenes: which main pictures go there, the background, and the small companions.
  const SCENES = [
    { id: 'road', mains: ['firetruck', 'dumptruck', 'bus', 'garbage', 'mixer', 'icecream', 'car', 'train'], bg: 'land', sky: ['sun', 'cloud'], side: ['tree', null], w: 6 },
    { id: 'town', mains: ['house', 'robot', 'hero', 'turtle', 'snail'], bg: 'land', sky: ['sun', 'cloud'], side: ['tree', 'flower', null], w: 4 },
    { id: 'garden', mains: ['flower', 'tree', 'snail', 'turtle'], bg: 'land', sky: ['sun', 'butterfly', 'cloud'], side: ['flower', null], w: 3 },
    { id: 'sea', mains: ['boat'], bg: 'sea', sky: ['sun', 'cloud'], side: [null], w: 2 },
    { id: 'water', mains: ['fish'], bg: 'under', sky: [null], side: [null], w: 2 },
    { id: 'space', mains: ['rocket'], bg: 'space', sky: ['star', 'moon', 'planet'], side: [null], w: 3 },
    { id: 'sky', mains: ['balloon', 'kite', 'butterfly'], bg: 'air', sky: ['sun', 'cloud'], side: [null], w: 3 },
    { id: 'party', mains: ['cupcake'], bg: null, sky: ['balloons', 'star'], side: [null], w: 2 },
    { id: 'hero', mains: ['shield', 'hero'], bg: 'city', sky: ['star', 'sun'], side: [null], w: 3 },
    { id: 'big', mains: Object.keys(MAKERS), bg: null, sky: [null], side: [null], w: 4 }
  ];

  // Backgrounds (whole-picture coordinates: x 40..360, y 30..370)
  function background(kind) {
    if (kind === 'land') return { parts: [{ el: 'rect', a: { x: 40, y: 30, width: 320, height: 270, rx: 0 }, g: 'sky' }, { el: 'path', a: { d: 'M40 300 C120 284 260 284 360 300 V370 H40 Z' }, g: 'land', lx: 70, ly: 350, fs: 22 }],
      groups: { sky: ['light blue', 'light blue', 'blue'], land: ['green', 'green', 'brown', 'yellow'] }, base: 318 };
    if (kind === 'sea') return { parts: [{ el: 'rect', a: { x: 40, y: 30, width: 320, height: 260, rx: 0 }, g: 'sky' }, { el: 'path', a: { d: 'M40 290 C80 278 120 302 160 290 C200 278 240 302 280 290 C320 278 340 296 360 290 V370 H40 Z' }, g: 'sea', lx: 70, ly: 350, fs: 22 }],
      groups: { sky: ['light blue', 'yellow', 'pink'], sea: ['blue'] }, base: 318 };
    if (kind === 'under') return { parts: [{ el: 'rect', a: { x: 40, y: 30, width: 320, height: 340, rx: 0 }, g: 'sea' }, { el: 'path', a: { d: 'M40 340 C100 326 160 350 220 336 C280 324 330 344 360 334 V370 H40 Z' }, g: 'sand', lx: 300, ly: 362, fs: 16 },
      { el: 'path', a: { d: 'M70 340 C56 300 84 280 70 240 C96 270 84 310 92 338 Z' }, g: 'weed', lx: 76, ly: 316, fs: 14 }, { el: 'path', a: { d: 'M318 338 C306 306 330 290 322 258 C344 284 336 316 340 336 Z' }, g: 'weed', lx: 326, ly: 320, fs: 14 }],
      groups: { sea: ['light blue', 'blue'], sand: ['yellow', 'orange'], weed: ['green'] }, base: 300 };
    if (kind === 'space') return { parts: [{ el: 'rect', a: { x: 40, y: 30, width: 320, height: 340, rx: 0 }, g: 'space' }],
      groups: { space: ['black', 'purple', 'blue'] }, base: 350 };
    if (kind === 'air') return { parts: [{ el: 'rect', a: { x: 40, y: 30, width: 320, height: 300, rx: 0 }, g: 'sky' }, { el: 'path', a: { d: 'M40 330 C110 300 170 316 210 330 C260 306 320 304 360 322 V370 H40 Z' }, g: 'land', lx: 90, ly: 356, fs: 20 }],
      groups: { sky: ['light blue', 'pink', 'yellow'], land: ['green'] }, base: 310 };
    if (kind === 'city') {
      const parts = [{ el: 'rect', a: { x: 40, y: 30, width: 320, height: 340, rx: 0 }, g: 'sky' },
        { el: 'rect', a: { x: 48, y: 150, width: 70, height: 220, rx: 2 }, g: 'bld1', lx: 72, ly: 360, fs: 18 }, { el: 'rect', a: { x: 282, y: 120, width: 70, height: 250, rx: 2 }, g: 'bld2', lx: 330, ly: 360, fs: 18 },
        { el: 'rect', a: { x: 40, y: 340, width: 320, height: 30, rx: 0 }, g: 'land', lx: 200, ly: 362, fs: 14 }];
      return { parts, groups: { sky: ['light blue', 'pink', 'yellow'], bld1: ['gray', 'blue', 'purple'], bld2: ['gray', 'brown', 'orange'], land: ['gray', 'black'] }, base: 344,
        decor: '<g fill="#F4EFD8" stroke="#5E6E6B" stroke-width="1.5"><rect x="58" y="166" width="16" height="16"/><rect x="92" y="166" width="16" height="16"/><rect x="58" y="200" width="16" height="16"/><rect x="92" y="200" width="16" height="16"/><rect x="292" y="140" width="16" height="16"/><rect x="326" y="140" width="16" height="16"/><rect x="292" y="176" width="16" height="16"/><rect x="326" y="176" width="16" height="16"/></g>' };
    }
    return null;
  }

  // place a 200x200 maker at (x, y) with scale s (optionally mirrored)
  function place(m, x, y, s, flip) {
    const tf = flip ? 'translate(' + (x + 200 * s) + ' ' + y + ') scale(' + (-s) + ' ' + s + ')' : 'translate(' + x + ' ' + y + ') scale(' + s + ')';
    const parts = m.parts.map((p) => {
      const a = Object.assign({}, p.a, { transform: tf, 'vector-effect': 'non-scaling-stroke' });
      const lx0 = p.lx != null ? p.lx : 100, ly0 = p.ly != null ? p.ly : 100;
      return { el: p.el, a, g: p.g, lx: Math.round(flip ? x + (200 - lx0) * s : x + lx0 * s), ly: Math.round(y + ly0 * s), fs: Math.max(11, Math.round((p.fs || 18) * Math.max(0.75, Math.min(1.3, s)))) };
    });
    return { parts, decor: m.decor ? '<g transform="' + tf + '">' + m.decor + '</g>' : '', box: [x, y, x + 200 * s, y + 200 * s] };
  }

  // tiny areas are hard for little fingers: drop any part whose size is under ~26 units after scaling
  function bigEnough(p, s) {
    const a = p.a, k = s;
    if (p.el === 'circle') return a.r * 2 * k >= 24;
    if (p.el === 'ellipse') return Math.min(a.rx, a.ry) * 2 * k >= 22;
    if (p.el === 'rect') return Math.min(a.width, a.height) * k >= 11 && Math.max(a.width, a.height) * k >= 26;
    return true;
  }

  function layoutScene(sc) {
    const mainKey = pick(sc.mains);
    const m = MAKERS[mainKey]();
    const bg = sc.bg ? background(sc.bg) : null;
    const placed = [];
    const skyKey = pick(sc.sky), sideKey = pick(sc.side);
    let s, x, y;
    const base = bg ? bg.base : 360;
    const flip = m.flip && chance(0.5);
    if (sc.id === 'big' || (!skyKey && !sideKey)) { s = sc.id === 'big' ? 1.5 : 1.4; x = 200 - 100 * s; y = m.ground || m.flame ? base - 192 * s : 200 - 100 * s; if (sc.bg === 'under') y = 190 - 100 * s; }
    else if (sideKey) { s = 0.96; x = chance(0.5) ? 42 : 358 - 200 * s; y = base - 192 * s; }
    else { s = 1.2; x = 200 - 100 * s + (chance(0.5) ? -26 : 26); y = m.ground || m.flame ? base - 192 * s : 330 - 200 * s; }
    if (m.sea) y = base - 172 * s;
    y = Math.max(30, y);
    const main = place(m, x, y, s, flip);
    const groups = Object.assign({}, bg ? bg.groups : {}, m.groups);
    // the small pieces get their own group names so they can be a different color
    const addSmall = (key, sx, sy, ss) => { if (!key) return; const k = SMALL[key](); const ren = {}; Object.keys(k.groups).forEach((g) => { ren[g] = key + '_' + g; groups[key + '_' + g] = k.groups[g]; });
      k.parts = k.parts.map((p) => Object.assign({}, p, { g: ren[p.g] })).filter((p) => bigEnough(p, ss)); placed.push(place(k, sx, sy, ss, false)); };
    const mainLeft = x < 150;
    if (skyKey) { const ss = skyKey === 'balloons' ? 0.72 : 0.52; addSmall(skyKey, mainLeft ? 360 - 200 * ss - 8 : 48, 40, ss); }
    if (sideKey) { const ss = 0.6; addSmall(sideKey, mainLeft ? 360 - 200 * ss - 4 : 44, base - 192 * ss, ss); }
    let parts = (bg ? bg.parts.map((p) => Object.assign({}, p)) : []);
    placed.forEach((p) => { parts = parts.concat(p.parts); });
    parts = parts.concat(main.parts.filter((p, i) => bigEnough(m.parts[i], s)));
    const decor = (bg && bg.decor ? bg.decor : '') + placed.map((p) => p.decor).join('') + main.decor;
    // label for big background areas: the spot farthest from every picture
    const boxes = [main.box].concat(placed.map((p) => p.box));
    parts.forEach((p) => { if (p.lx == null) { let best = null; for (let gx = 60; gx <= 340; gx += 20) for (let gy = 50; gy <= 280; gy += 20) {
      const d = Math.min.apply(null, boxes.map((b) => Math.max(b[0] - gx, gx - b[2], b[1] - gy, gy - b[3])));
      if (!best || d > best[0]) best = [d, gx, gy]; } p.lx = best[1]; p.ly = best[2] + 8; p.fs = 24; } });
    return { name: m.name, mainKey, parts, groups, decor, sig: [sc.id, mainKey, skyKey || '-', sideKey || '-', flip ? 'L' : 'R'].join('.') };
  }

  // pick a crayon for each group, at most `max` crayons in the picture, no two touching groups needed to differ
  function colorize(groups, max) {
    const used = [], choice = {};
    const BACK = ['sky', 'space', 'sea'];
    // background first, then parts that only make sense in one or two colors (sun, wheels, trunk…), then the rest
    const order = Object.keys(groups).sort((a, b) => (BACK.indexOf(b) >= 0) - (BACK.indexOf(a) >= 0) || (groups[a].length <= 2 ? 0 : 1) - (groups[b].length <= 2 ? 0 : 1));
    order.forEach((g) => {
      let cand = groups[g];
      // keep the main picture from melting into the background color
      if (BACK.indexOf(g) < 0) { const bgc = BACK.map((b) => choice[b]).filter(Boolean); const ok = cand.filter((x) => bgc.indexOf(x) < 0); if (ok.length) cand = ok; }
      let c;
      const reuse = cand.filter((x) => used.indexOf(x) >= 0);
      if (used.length >= max) { const safe = used.filter((x) => BACK.indexOf(g) >= 0 || BACK.map((b) => choice[b]).indexOf(x) < 0); c = reuse.length ? pick(reuse) : pick(safe.length ? safe : used); }
      else c = (reuse.length && chance(0.35)) ? pick(reuse) : pick(cand);
      if (used.indexOf(c) < 0) used.push(c);
      choice[g] = c;
    });
    return { choice, used };
  }

  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  function make(opts) {
    opts = opts || {};
    const seen = opts.seen || [];
    let sc, best;
    for (let t = 0; t < 30; t++) {
      const total = SCENES.reduce((a, s) => a + s.w, 0); let k = Math.random() * total; sc = SCENES.find((s) => (k -= s.w) < 0) || SCENES[0];
      const lay = layoutScene(sc);
      const col = colorize(lay.groups, opts.max || 5);
      const sig = lay.sig + ':' + Object.keys(lay.groups).filter((g) => lay.parts.some((p) => p.g === g)).map((g) => col.choice[g]).join(',');
      best = { lay, col, sig };
      if (seen.indexOf(sig) < 0 && seen.indexOf(lay.sig) < 0) break;
    }
    const { lay, col, sig } = best;
    const usedColors = col.used.filter((c) => lay.parts.some((p) => col.choice[p.g] === c));
    let labels;
    if (opts.letters) { const pool = opts.letters.map((l) => String(l).toUpperCase()).filter((l, i, a) => LETTERS.indexOf(l) >= 0 && a.indexOf(l) === i);
      const fill = LETTERS.split('').filter((l) => pool.indexOf(l) < 0).sort(() => Math.random() - 0.5); labels = pool.slice(0, usedColors.length).concat(fill).slice(0, usedColors.length).sort(() => Math.random() - 0.5); }
    else labels = usedColors.map((c, i) => String(i + 1));
    const keyOfColor = {}; usedColors.forEach((c, i) => { keyOfColor[c] = labels[i]; });
    const keys = usedColors.map((c) => [keyOfColor[c], C[c], c]);
    if (opts.letters) keys.sort((a, b) => a[0] < b[0] ? -1 : 1);
    const regions = lay.parts.map((p) => ({ el: p.el, a: p.a, want: keyOfColor[col.choice[p.g]], lx: p.lx, ly: p.ly, fs: p.fs }));
    return { key: 'new-' + lay.mainKey, sig: lay.sig, full: sig, pic: { name: lay.name, letters: !!opts.letters, keys, regions, decor: lay.decor } };
  }

  window.CBN = { make, COLORS: C, NAMES: Object.keys(MAKERS).map((k) => MAKERS[k]().name) };
})();
