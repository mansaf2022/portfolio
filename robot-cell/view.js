// Robot Cell: everything you see on the shop floor, in three.js. Reads game state, never changes it.
// North is -z, one cell is one unit, belts run at height BH.
function makeView(T, { RoundedBoxGeometry, mergeGeometries, RoomEnvironment }, cv) {
  const { DX, DY, W, H, K, XY, fixedAt, parkDir } = RC;
  const BH = .34, PI = Math.PI;
  const C = { green: '#5f7350', dark: '#3c443a', cast: '#4a4d49', orange: '#e8641b', steel: '#b9bcb8', black: '#23241f', yellow: '#e3b01f', white: '#e4e1d6', wood: '#a98556', klt: '#59707f', tray: '#33363a', red: '#c22e22', blue: '#2b5fb4', rust: '#8a5a3a' };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const ease = t => (t = clamp(t), t * t * (3 - 2 * t));

  const R = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'low-power' });
  R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.02;
  R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(); scene.background = new T.Color('#4b4a44');
  const pm = new T.PMREMGenerator(R); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .36;
  const cam = new T.PerspectiveCamera(24, 1, 1, 80);
  const sun = new T.DirectionalLight('#ffe9cc', 2.7); sun.position.set(-3.5, 11, -2.5); sun.target.position.set(5, 0, 3);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 8, bottom: -8, near: 1, far: 30 });
  scene.add(sun, sun.target, new T.HemisphereLight('#cfdbe6', '#5b5142', .6));

  // ---------- materials and a small modelling kit ----------
  const M = {
    paint: new T.MeshStandardMaterial({ vertexColors: true, roughness: .52, metalness: .05, side: T.DoubleSide }),
    metal: new T.MeshStandardMaterial({ vertexColors: true, roughness: .34, metalness: .85, side: T.DoubleSide })
  };
  const col = new T.Color();
  function kit() {
    const bag = { paint: [], metal: [] };
    const put = (mat, geo, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.deleteAttribute('uv');
      g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(1, 1, 1)));
      const n = g.attributes.position.count, a = new Float32Array(n * 3); col.set(c);
      for (let i = 0; i < n; i++) { const s = .66 + .34 * clamp(g.attributes.position.getY(i) / .3); a[i * 3] = col.r * s; a[i * 3 + 1] = col.g * s; a[i * 3 + 2] = col.b * s; } // grime near the floor
      g.setAttribute('color', new T.BufferAttribute(a, 3)); bag[mat].push(g); return api;
    };
    const api = {
      put,
      box: (c, w, h, d, x, y, z, r = .015, mat = 'paint') => put(mat, new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), c, x, y, z),
      cyl: (c, r0, r1, h, x, y, z, mat = 'paint', rx = 0, rz = 0, n = 28) => put(mat, new T.CylinderGeometry(r1, r0, h, n), c, x, y, z, rx, 0, rz),
      done() {
        const g = new T.Group();
        for (const m in bag) if (bag[m].length) { const o = new T.Mesh(mergeGeometries(bag[m]), M[m]); o.castShadow = o.receiveShadow = true; g.add(o); }
        return g;
      }
    };
    return api;
  }
  const shelf = {}, model = (name, make) => (shelf[name] = shelf[name] || make()).clone();

  function sheet(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); draw(g, w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; // same floor every time
  const speck = (n, lo, hi) => {
    const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), d = g.createImageData(n, n);
    for (let i = 0; i < d.data.length; i += 4) { const v = rnd() * 255 | 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = mix(lo, hi, rnd()); }
    g.putImageData(d, 0, 0); return c;
  };

  // ---------- floor: 32 x 18 units of concrete with worn paint ----------
  const FW = 32, FH = 18, FX = -9, FZ = -7;
  const floorTex = sheet(4096, 2304, (g, w, h) => {
    const u = w / FW, X = x => (x - FX) * u, Y = z => (z - FZ) * u;
    g.fillStyle = '#77766f'; g.fillRect(0, 0, w, h);
    const noise = (n, scale, alpha, mode) => {
      const t = speck(n, 255, 255); g.save(); g.globalAlpha = alpha; g.globalCompositeOperation = mode; g.imageSmoothingQuality = 'high'; g.scale(scale, scale);
      g.fillStyle = g.createPattern(t, 'repeat'); g.fillRect(0, 0, w / scale, h / scale); g.restore();
    };
    noise(256, 90, .1, 'overlay'); noise(256, 24, .07, 'overlay'); noise(256, 6, .06, 'overlay'); noise(512, 1.3, .11, 'overlay');
    for (let i = 0; i < 60; i++) { // oil and water stains
      const x = rnd() * w, y = rnd() * h, r = 20 + rnd() ** 2 * 230, a = .04 + rnd() * .1, s = g.createRadialGradient(x, y, r * .2, x, y, r);
      const c = rnd() < .7 ? '45,38,28' : '205,200,185'; s.addColorStop(0, `rgba(${c},${a})`); s.addColorStop(.75, `rgba(${c},${a * .8})`); s.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = s; g.beginPath(); g.ellipse(x, y, r, r * (.5 + rnd() * .5), rnd() * 3, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(35,30,24,.55)'; g.lineWidth = 5; // slab joints
    for (const x of [-4.5, 5, 14.5]) { g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), h); g.stroke(); }
    for (const z of [-2.2, 8.4]) { g.beginPath(); g.moveTo(0, Y(z)); g.lineTo(w, Y(z)); g.stroke(); }
    g.lineCap = 'round'; // forklift tyre marks and hairline cracks
    for (let i = 0; i < 9; i++) for (const o of [0, 62]) { g.strokeStyle = 'rgba(28,26,22,.05)'; g.lineWidth = 17; const a = i * 311 % w, b = i * 727 % h; g.beginPath(); g.moveTo(a + o, -50); g.bezierCurveTo(a + o, b, w - a + o, h - b, (a * 3 + 900) % w + o, h + 50); g.stroke(); }
    g.strokeStyle = 'rgba(30,26,20,.4)'; g.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) { let x = rnd() * w, y = rnd() * h, a = rnd() * 6; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 22; j++) { a += (rnd() - .5) * 1.1; x += Math.cos(a) * 17; y += Math.sin(a) * 17; g.lineTo(x, y); } g.stroke(); }
    // paint goes on its own layer so it can wear away
    const p = document.createElement('canvas'); p.width = w; p.height = h; const q = p.getContext('2d');
    q.strokeStyle = '#d9a61d'; q.lineWidth = .11 * u; q.strokeRect(X(-.2), Y(-.2), 10.4 * u, 6.4 * u);
    q.fillStyle = 'rgba(232,228,214,.75)'; // cell corners
    for (let x = 0; x <= W; x++) for (let y = 0; y <= H; y++) { q.fillRect(X(x) - 9, Y(y) - 1.5, 18, 3); q.fillRect(X(x) - 1.5, Y(y) - 9, 3, 18); }
    q.fillStyle = '#e8e4d6'; q.font = `${.62 * u}px "Saira Stencil One",Impact,sans-serif`; q.textBaseline = 'top'; q.fillText('KEEP CLEAR', X(0), Y(6.5));
    q.fillStyle = '#d9a61d'; for (let i = 0; i < 20; i++) { q.beginPath(); const x = X(5.1 + i * .25); q.moveTo(x, Y(7.05)); q.lineTo(x + .12 * u, Y(7.05)); q.lineTo(x + .3 * u, Y(6.6)); q.lineTo(x + .18 * u, Y(6.6)); q.fill(); }
    q.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 5200; i++) { q.globalAlpha = rnd() * .85; q.beginPath(); q.ellipse(rnd() * w, rnd() * h, 1 + rnd() ** 3 * 22, 1 + rnd() ** 2 * 5, rnd() * 3, 0, 7); q.fill(); }
    q.globalAlpha = .5; q.fillStyle = q.createPattern(speck(512, 0, 190), 'repeat'); q.fillRect(0, 0, w, h);
    g.drawImage(p, 0, 0);
    // pools of daylight from the roof, darker toward the walls
    g.globalCompositeOperation = 'soft-light';
    for (const x of [-3.5, 2.5, 8.5]) { g.save(); g.transform(1, 0, -.35, 1, 0, 0); g.filter = 'blur(22px)'; g.fillStyle = 'rgba(255,238,205,.3)'; g.fillRect(X(x + 2.6), 0, 2.6 * u, h); g.restore(); }
    g.globalCompositeOperation = 'multiply'; const v = g.createRadialGradient(X(5), Y(3), 5 * u, X(5), Y(3), 12 * u); v.addColorStop(0, '#fff'); v.addColorStop(1, '#6d6860'); g.fillStyle = v; g.fillRect(0, 0, w, h);
  });
  const floor = new T.Mesh(new T.PlaneGeometry(FW, FH), new T.MeshStandardMaterial({ map: floorTex, roughness: .86 }));
  floor.rotation.x = -PI / 2; floor.position.set(FX + FW / 2, 0, FZ + FH / 2); floor.receiveShadow = true; scene.add(floor);

  // ---------- conveyors ----------
  const beltTex = sheet(256, 256, (g, w) => {
    g.fillStyle = '#2f2e2a'; g.fillRect(0, 0, w, w); g.globalAlpha = .1; g.fillStyle = g.createPattern(speck(256, 255, 255), 'repeat'); g.fillRect(0, 0, w, w); g.globalAlpha = 1;
    g.strokeStyle = '#8d897b'; g.lineWidth = 13;
    for (const y of [64, 192]) { g.beginPath(); g.moveTo(w / 2 - 38, y + 19); g.lineTo(w / 2, y - 19); g.lineTo(w / 2 + 38, y + 19); g.stroke(); }
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#2f2e2a'; for (let i = 0; i < 260; i++) { g.globalAlpha = rnd() * .7; g.fillRect(rnd() * w, rnd() * w, 1 + rnd() * 9, 1 + rnd() * 2); }
  });
  beltTex.wrapS = beltTex.wrapT = T.RepeatWrapping;
  const rubber = new T.MeshStandardMaterial({ map: beltTex, roughness: .82, side: T.DoubleSide });
  // Sweep a rectangle (r0..r1, y0..y1) round a pivot, for rails on curved belts
  function sweep(px, pz, a0, a1, r0, r1, y0, y1, n = 14) {
    const v = [], P = (a, r, y) => [px + Math.cos(a) * r, y, pz + Math.sin(a) * r], q = (a, b, c, d) => v.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < n; i++) {
      const a = mix(a0, a1, i / n), b = mix(a0, a1, (i + 1) / n);
      q(P(a, r0, y1), P(b, r0, y1), P(b, r1, y1), P(a, r1, y1)); q(P(a, r1, y1), P(b, r1, y1), P(b, r1, y0), P(a, r1, y0)); q(P(a, r0, y0), P(b, r0, y0), P(b, r0, y1), P(a, r0, y1));
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); g.computeVertexNormals(); return g;
  }
  const turnOf = kind => kind === 'W' ? { px: -.5, a: t => PI / 2 * (1 - t) } : { px: .5, a: t => PI / 2 * (1 + t) };
  function beltModel(kind) {
    return model('belt' + kind, () => {
      const k = kit(); let top;
      if (kind === 'S') {
        for (const s of [-1, 1]) { k.box(C.green, .07, .17, 1, s * .4, .275, 0, .012); k.box(C.steel, .03, .02, 1, s * .4, .368, 0, .005, 'metal'); }
        for (const z of [-.47, .47]) k.cyl(C.steel, .045, .045, .74, 0, .285, z, 'metal', 0, PI / 2, 14);
        for (const z of [-.28, .28]) for (const s of [-1, 1]) { k.box(C.dark, .05, .22, .05, s * .4, .11, z, .006); k.box(C.dark, .11, .02, .1, s * .4, .01, z, .005); }
        const g = new T.PlaneGeometry(.74, 1); g.rotateX(-PI / 2); g.translate(0, BH, 0); top = g;
      } else {
        const t = turnOf(kind), a0 = t.a(0), a1 = t.a(1);
        for (const [r, c] of [[.1, 0], [.9, 0]]) { k.put('paint', sweep(t.px, -.5, a0, a1, r - .035, r + .035, .19, .36), C.green); k.put('metal', sweep(t.px, -.5, a0, a1, r - .015, r + .015, .36, .378), C.steel); }
        for (const [r, u] of [[.9, .2], [.9, .8], [.1, .5]]) { const a = t.a(u); k.box(C.dark, .05, .22, .05, t.px + Math.cos(a) * r, .11, -.5 + Math.sin(a) * r, .006); }
        const v = [], uv = [], n = 18;
        for (let i = 0; i < n; i++) {
          const P = (u, s) => { const a = t.a(u), r = .5 + s * .37 * (kind === 'W' ? 1 : -1); v.push(t.px + Math.cos(a) * r, BH, -.5 + Math.sin(a) * r); uv.push(.5 + s / 2, u); };
          const a = i / n, b = (i + 1) / n; P(a, -1); P(a, 1); P(b, 1); P(a, -1); P(b, 1); P(b, -1);
        }
        top = new T.BufferGeometry(); top.setAttribute('position', new T.Float32BufferAttribute(v, 3)); top.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        top.setAttribute('normal', new T.Float32BufferAttribute(v.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
      }
      const g = k.done(), m = new T.Mesh(top, rubber); m.receiveShadow = true; g.add(m); return g;
    });
  }

  // ---------- parts ----------
  // Billets: the same slug in five shades, from glowing to nearly cold
  const heat = [['#ff9a3c', 2.6], ['#ff7a24', 2], ['#f2541a', 1.4], ['#c8380f', .8], ['#7d2c14', .35]].map(([c, e]) => new T.MeshStandardMaterial({ color: '#3a1a10', emissive: c, emissiveIntensity: e, roughness: .8 }));
  const slug = new T.CylinderGeometry(.17, .18, .16, 28);
  function hotModel(age) { const g = new T.Group(), m = new T.Mesh(slug, heat[clamp(Math.floor((age || 0) / (lv.hot || 8) * 5), 0, 4)]); m.position.y = .085; m.castShadow = true; g.add(m); return g; }
  function partModel(type, age) {
    if (type === 'hot') return hotModel(age);
    return model('part-' + type, () => {
      const k = kit(), lift = .3, y = v => v + lift; // built above the grime line, then lowered
      if (type === 'red') { k.cyl(C.red, .2, .2, .13, 0, y(.075), 0); k.cyl(C.red, .2, .175, .03, 0, y(.155), 0); k.cyl(C.red, .175, .2, .02, 0, y(.005), 0); k.cyl(C.steel, .085, .085, .03, 0, y(.165), 0, 'metal'); k.cyl(C.black, .05, .05, .004, 0, y(.181), 0); }
      if (type === 'blue') { k.box(C.blue, .36, .17, .36, 0, y(.09), 0, .035); for (const s of [-1, 1]) { k.cyl(C.steel, .055, .055, .012, s * .08, y(.176), s * .08, 'metal'); k.cyl(C.black, .034, .034, .014, s * .08, y(.177), s * .08); } }
      if (type === 'blank') { k.cyl('#a5a8a4', .2, .2, .1, 0, y(.06), 0, 'metal', 0, 0, 40); k.cyl('#a5a8a4', .2, .185, .015, 0, y(.117), 0, 'metal', 0, 0, 40); }
      if (type === 'bad') { // rusty casting with a crack right across it
        k.cyl(C.rust, .2, .2, .1, 0, y(.06), 0, 'paint', 0, 0, 40); k.cyl(C.rust, .2, .185, .015, 0, y(.117), 0, 'paint', 0, 0, 40);
        const p = [[-.18, .05], [-.09, -.02], [-.02, .05], [.06, -.05], [.18, -.02]];
        p.slice(1).forEach(([x, z], i) => { const [a, b] = p[i], dx = x - a, dz = z - b; k.put('paint', new T.BoxGeometry(Math.hypot(dx, dz) + .015, .012, .032), '#0d0b09', (x + a) / 2, y(.124), (z + b) / 2, 0, -Math.atan2(dz, dx)); });
      }
      if (type === 'gear') {
        const s = new T.Shape(), n = 14;
        for (let i = 0; i < n; i++) for (const [o, r] of [[-.3, .165], [-.17, .215], [.17, .215], [.3, .165]]) { const a = (i + o) / n * PI * 2; s[i || o > -.3 ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
        const e = (sh, d) => new T.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelSize: .006, bevelThickness: .006, bevelSegments: 1, curveSegments: 20 });
        s.holes.push(new T.Path().absarc(0, 0, .05, 0, PI * 2, true)); k.put('metal', e(s, .08), '#c9ccc6', 0, y(.09), 0, PI / 2);
        const hub = new T.Shape().absarc(0, 0, .095, 0, PI * 2); hub.holes.push(new T.Path().absarc(0, 0, .05, 0, PI * 2, true)); k.put('metal', e(hub, .13), '#a9ada8', 0, y(.14), 0, PI / 2);
      }
      const g = k.done(), o = new T.Group(); g.position.y = -lift; o.add(g);
      if (type === 'unit' || type === 'drive') { const base = partModel('blue'), top = partModel(type === 'unit' ? 'red' : 'gear'); top.position.y = .17; top.scale.setScalar(.82); o.add(base, top); }
      return o;
    });
  }
  // Flat symbols of the same parts, for printed cards
  function icon(g, type, x, y, r) {
    g.save(); g.translate(x, y);
    if (type === 'red') { g.fillStyle = C.red; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.fillStyle = '#f2ead2'; g.beginPath(); g.arc(0, 0, r * .3, 0, 7); g.fill(); }
    if (type === 'blue') { g.fillStyle = C.blue; g.fillRect(-r * .88, -r * .88, r * 1.76, r * 1.76); }
    if (type === 'any') { g.strokeStyle = '#2a2a26'; g.lineWidth = r * .22; g.setLineDash([r * .45, r * .28]); g.strokeRect(-r * .8, -r * .8, r * 1.6, r * 1.6); }
    if (type === 'unit' || type === 'drive') { icon(g, 'blue', 0, 0, r * 1.05); g.fillStyle = '#f2ead2'; g.beginPath(); g.arc(0, 0, r * .78, 0, 7); g.fill(); icon(g, type === 'unit' ? 'red' : 'gear', 0, 0, r * .62); }
    if (type === 'hot') { g.fillStyle = '#e8641b'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.fillStyle = '#ffd08a'; g.beginPath(); g.arc(0, 0, r * .55, 0, 7); g.fill(); }
    if (type === 'bad') { g.fillStyle = C.rust; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.strokeStyle = '#f2ead2'; g.lineWidth = r * .24; g.beginPath(); g.moveTo(-r, r * .3); g.lineTo(-r * .3, -r * .25); g.lineTo(r * .25, r * .3); g.lineTo(r, -r * .3); g.stroke(); }
    if (type === 'blank') { g.fillStyle = '#7d807b'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }
    if (type === 'gear') { g.fillStyle = '#3b3d39'; g.beginPath(); for (let i = 0; i < 40; i++) { const a = i / 40 * PI * 2, q = i % 4 < 2 ? r * 1.08 : r * .78; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); g.fillStyle = '#f2ead2'; g.beginPath(); g.arc(0, 0, r * .3, 0, 7); g.fill(); }
    g.restore();
  }
  function plate(w, h, px, draw) { // printed card, redrawn only when its key changes
    const c = document.createElement('canvas'); c.width = px; c.height = Math.round(px * h / w);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: t, roughness: .7, side: T.DoubleSide })); m.castShadow = true;
    let last; m.userData.set = v => { const key = JSON.stringify(v); if (key === last) return; last = key; const g = c.getContext('2d'); g.fillStyle = '#efe9d6'; g.fillRect(0, 0, c.width, c.height); draw(g, c.width, c.height, v); t.needsUpdate = true; };
    m.userData.free = () => { t.dispose(); m.geometry.dispose(); m.material.dispose(); };
    return m;
  }

  // ---------- fixed equipment ----------
  function feeder(f) {
    const hot = f.seq.includes('hot');
    const g = hot ? model('furnace', () => { // brick furnace with a glowing mouth and a flue
      const k = kit(), br = '#7c4433'; k.box(br, .16, .8, .9, -.4, .4, .03); k.box(br, .16, .8, .9, .4, .4, .03); k.box(br, .94, .8, .14, 0, .4, .42); k.box(br, .96, .2, .92, 0, .88, .02, .02);
      for (const y of [.2, .5, .78]) k.box(C.dark, .99, .035, .95, 0, y, .03, .004); k.box(C.cast, .74, .1, .08, 0, .73, -.44, .01); k.cyl(C.cast, .1, .1, .5, .28, 1.2, .28); k.box(C.dark, .7, .28, .8, 0, .15, .02);
      const o = k.done(), m = new T.Mesh(new T.PlaneGeometry(.64, .36), new T.MeshBasicMaterial({ color: '#ff7a22', toneMapped: false })); m.position.set(0, .52, .34); m.rotation.y = PI; o.add(m); return o;
    }) : model('feeder', () => {
      const k = kit();
      k.box(C.green, .1, .95, .86, -.42, .475, .04); k.box(C.green, .1, .95, .86, .42, .475, .04); k.box(C.green, .94, .95, .1, 0, .475, .43);
      k.box(C.green, .98, .1, .92, 0, .96, .03, .03); k.box(C.dark, .74, .3, .8, 0, .15, .02);
      for (let i = 0; i < 6; i++) k.box(C.black, .1, .3, .012, -.29 + i * .116, .77, -.37 + (i % 2) * .012, .003); // strip curtain
      return k.done();
    });
    g.rotation.y = -f.d * PI / 2;
    const top = beltTop(); g.add(top);
    const p = plate(.8, .36, 512, (c, w, h, seq) => {
      const n = seq.length, r = Math.min(h * .27, w / n * .36); seq.forEach((t, i) => icon(c, t, w * (i + .5) / n, h * .56, r));
      c.fillStyle = '#2a2a26'; c.fillRect(0, 0, w, h * .12);
    });
    const o = new T.Group(); o.add(g); p.userData.set(f.seq); p.rotation.x = -PI / 2; p.position.set(0, 1.013, .06); o.add(p); return o;
  }
  const beltTop = () => { const g = new T.PlaneGeometry(.74, 1); g.rotateX(-PI / 2); g.translate(0, BH, 0); const m = new T.Mesh(g, rubber); m.receiveShadow = true; return m; };
  const wantText = (c, w, h, txt, x) => { c.fillStyle = '#2a2a26'; c.font = `600 ${h * .72}px "Archivo Narrow",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, x, h * .55); };
  function crate(c) {
    const g = model(c.cart ? 'cart' : c.order ? 'tray' : c.want === 'bad' ? 'scrap' : 'crate', () => {
      const k = kit(), shell = c.cart ? '#b8892a' : c.want === 'bad' ? '#8e2f25' : C.klt;
      if (c.cart) { for (const x of [-.34, .34]) for (const z of [-.47, .47]) k.cyl(C.black, .11, .11, .07, x, .11, z, 'paint', PI / 2, 0, 20); for (const z of [-.3, .3]) k.box(C.dark, .04, .5, .04, .5, .62, z, .01); k.box(C.dark, .045, .045, .66, .5, .88, 0, .01); }
      if (c.order) {
        k.box(C.green, .9, .06, .9, 0, .27, 0); for (const x of [-.36, .36]) for (const z of [-.36, .36]) k.box(C.dark, .06, .26, .06, x, .13, z);
        k.box(C.tray, .92, .07, .8, 0, .33, -.04, .02);
      } else {
        k.box(shell, .84, .05, .84, 0, .045, 0);
        for (const s of [-1, 1]) {
          k.box(shell, .05, .42, .88, s * .42, .23, 0); k.box(shell, .88, .42, .05, 0, .23, s * .42);
          k.box(shell, .08, .04, .94, s * .44, .44, 0); k.box(shell, .94, .04, .08, 0, .44, s * .44);
          for (const v of [-.28, 0, .28]) { k.box(shell, .03, .36, .04, s * .45, .22, v, .005); k.box(shell, .04, .36, .03, v, .22, s * .45, .005); }
        }
      }
      return k.done();
    });
    if (c.order) for (let i = 0; i < c.need; i++) { // pockets shaped like the part that goes there
      const [x, , z] = slot(c, i), t = c.order[i % c.order.length], m = new T.Mesh(t === 'red' ? new T.CircleGeometry(.108, 24) : new T.PlaneGeometry(.2, .2), pocket);
      m.rotation.x = -PI / 2; m.position.set(x, .368, z); g.add(m);
    }
    const p = plate(.92, .34, 384, (d, w, h, n) => {
      if (c.order) { c.order.forEach((t, i) => { const x = w * (.13 + i * .2); if ((lv.free || n < c.need) && n % c.order.length === i) { d.fillStyle = C.yellow; d.fillRect(x - w * .095, 0, w * .19, h); } icon(d, t, x, h * .5, h * .26); }); wantText(d, w, h, goal(n, c), w * .72); }
      else { icon(d, c.want, w * .22, h * .5, h * .33); wantText(d, w, h, goal(n, c), w * .67); }
    });
    p.rotation.x = -.95; p.position.set(0, c.order ? .42 : .5, .47); g.add(p); g.userData.card = p; g.userData.fill = new T.Group(); g.add(g.userData.fill); return g;
  }
  const goal = (n, c) => lv.free ? String(n) : n + '/' + c.need;
  const pocket = new T.MeshStandardMaterial({ color: '#0f1012', roughness: 1 });
  const slot = (c, i) => c.order ? [-.33 + i % 4 * .22, .365, -.2 + (i / 4 | 0) * .26] : [i % 2 ? .19 : -.19, .07 + (i / 4 | 0) * .17, i % 4 < 2 ? .19 : -.19];
  const fit = c => c.order ? .55 : .88;
  function press() {
    const g = model('press', () => {
      const k = kit();
      k.box(C.green, .94, .26, .94, 0, .13, 0, .03); k.box(C.steel, .66, .07, .66, 0, .3, 0, .01, 'metal');
      for (const x of [-.4, .4]) { k.cyl(C.steel, .045, .045, .95, x, .7, -.36, 'metal'); k.cyl(C.steel, .045, .045, .95, x, .7, .1, 'metal'); }
      k.box(C.green, .96, .2, .3, 0, 1.2, -.36, .03); k.box(C.green, .22, .18, .6, -.4, 1.2, -.13, .03); k.box(C.green, .22, .18, .6, .4, 1.2, -.13, .03); k.box(C.green, .7, .16, .34, 0, 1.21, -.12, .03);
      k.cyl(C.dark, .13, .13, .16, 0, 1.33, -.12); for (let i = 0; i < 9; i++) k.box(i % 2 ? C.black : C.yellow, .104, .1, .012, -.416 + i * .104, .16, .472, .002);
      return k.done();
    });
    const lamp = new T.Mesh(new T.CylinderGeometry(.055, .06, .1, 16), new T.MeshStandardMaterial({ color: '#4a120c', emissive: '#ff3a1c', emissiveIntensity: 0, roughness: .3 })); lamp.position.set(.36, 1.35, -.36); g.add(lamp); g.userData.lamp = lamp.material;
    const ram = model('ram', () => kit().cyl(C.steel, .07, .07, .5, 0, .37, -.02, 'metal').box(C.dark, .5, .13, .5, 0, .065, 0, .02).done());
    ram.position.y = .92; g.add(ram); g.userData.ram = ram; return g;
  }
  // Assembly jig: a round nest with two pockets, and a screwdriver head on a post behind it
  function jig(j) {
    const g = model('jig', () => {
      const k = kit(); k.box(C.green, .92, .24, .92, 0, .12, 0, .03); k.cyl(C.dark, .4, .4, .06, 0, .27, 0); k.cyl(C.steel, .38, .38, .04, 0, .32, 0, 'metal', 0, 0, 48);
      k.box(C.green, .2, 1.1, .16, 0, .6, -.38, .03); k.box(C.green, .22, .16, .46, 0, 1.2, -.22, .03); k.cyl(C.black, .02, .02, .5, .16, .9, -.42);
      for (const x of [-.39, .39]) k.cyl(C.steel, .025, .025, .05, x, .26, .39, 'metal'); return k.done();
    });
    const head = model('head', () => kit().cyl(C.orange, .085, .085, .24, 0, .34, 0).cyl(C.steel, .03, .03, .3, 0, .1, 0, 'metal').cyl(C.dark, .06, .045, .06, 0, .03, 0).done()); head.position.set(0, .82, 0); g.add(head);
    const p = plate(.62, .24, 320, (d, w, h, have) => j.needs.forEach((t, i) => { const x = w * (.27 + i * .46); if (have.includes(t)) { d.fillStyle = '#9ac07f'; d.fillRect(x - w * .2, 0, w * .4, h); } icon(d, t, x, h * .5, h * .33); }));
    p.rotation.x = -.95; p.position.set(0, .2, .55); g.add(p); g.userData.card = p; g.userData.head = head; return g;
  }
  // Splitter: a transfer table whose small wheels all swivel to steer the next part
  function splitter() {
    const g = model('split', () => {
      const k = kit(); k.box(C.dark, .84, .08, .84, 0, .27, 0, .01); k.box(C.yellow, .1, .1, .1, -.44, .3, -.44, .01).box(C.yellow, .1, .1, .1, .44, .3, -.44, .01).box(C.yellow, .1, .1, .1, -.44, .3, .44, .01).box(C.yellow, .1, .1, .1, .44, .3, .44, .01);
      for (const [x, z, w, d] of [[0, -.45, .78, .06], [0, .45, .78, .06], [-.45, 0, .06, .78], [.45, 0, .06, .78]]) k.box(C.green, w, .09, d, x, .285, z, .01);
      for (const x of [-.36, .36]) for (const z of [-.36, .36]) { k.box(C.dark, .06, .24, .06, x, .12, z, .006); k.box(C.dark, .12, .02, .12, x, .01, z, .005); } k.box(C.cast, .34, .16, .28, 0, .15, 0, .02); return k.done();
    });
    const wheels = []; for (let i = 0; i < 16; i++) { const w = model('wheel', () => kit().cyl(C.white, .05, .05, .06, 0, .3, 0, 'paint', 0, PI / 2, 14).box(C.steel, .11, .03, .06, 0, .3, 0, .005, 'metal').done()); w.position.set(-.27 + i % 4 * .18, 0, -.27 + (i >> 2) * .18); g.add(w); wheels.push(w); }
    g.userData.wheels = wheels; return g;
  }
  const table = () => model('table', () => { const k = kit(); k.box(C.steel, .66, .04, .66, 0, BH - .021, 0, .01, 'metal'); k.box(C.dark, .6, .05, .6, 0, .28, 0); k.cyl(C.green, .09, .09, .24, 0, .14, 0); k.cyl(C.green, .26, .22, .04, 0, .02, 0); return k.done(); });
  // Part sensor: a light barrier, transmitter and reflector on two short posts, with a lamp that shows its state
  function sensor() {
    const g = model('sensor', () => { const k = kit(); for (const s of [-1, 1]) { k.box(C.steel, .04, .5, .04, s * .47, .25, .3, .005, 'metal'); k.box(s < 0 ? C.black : C.white, .09, .12, .1, s * .47, .5, .3, .012); } return k.done(); });
    const off = new T.MeshStandardMaterial({ color: '#3b1512', emissive: '#ff2a18', emissiveIntensity: 0, roughness: .4 }), lamp = new T.Mesh(new T.SphereGeometry(.04, 12, 8), off); lamp.position.set(-.47, .59, .3); g.add(lamp);
    const beam = new T.Mesh(new T.BoxGeometry(.86, .012, .012), new T.MeshBasicMaterial({ color: '#ff3a22', transparent: true, opacity: .75 })); beam.position.set(0, .47, .3); g.add(beam);
    g.userData.lamp = off; g.userData.beam = beam; return g;
  }
  function fenceRun(fence) {
    const g = new T.Group(), k = kit(), has = (x, y) => fence.some(f => f[0] === x && f[1] === y), pts = [];
    for (const [x, y] of fence) {
      const X = x + .5, side = has(x - 1, y) || has(x + 1, y);
      if (side) { // panel running left to right
        const Z = y + .5; if (!has(x - 1, y)) post(x + .04, Z); post(x + .96, Z);
        for (const v of [.12, .92]) k.box(C.yellow, .92, .035, .035, X, v, Z, .006);
        for (let i = 1; i < 12; i++) pts.push(x + i / 12, .12, Z, x + i / 12, .92, Z);
        for (let i = 1; i < 9; i++) pts.push(x + .04, .12 + i * .089, Z, x + .96, .12 + i * .089, Z);
        if (!has(x, y - 1) && !has(x, y + 1)) continue;
      }
      if (!has(x, y - 1)) post(X, y + .04); post(X, y + .96);
      for (const v of [.12, .92]) k.box(C.yellow, .035, .035, .92, X, v, y + .5, .006);
      for (let i = 1; i < 12; i++) pts.push(X, .12, y + i / 12, X, .92, y + i / 12);
      for (let i = 1; i < 9; i++) pts.push(X, .12 + i * .089, y + .04, X, .12 + i * .089, y + .96);
    }
    function post(x, z) { k.box(C.yellow, .07, 1, .07, x, .5, z, .01); k.box(C.dark, .18, .025, .18, x, .012, z, .005); }
    g.add(k.done()); const l = new T.BufferGeometry(); l.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    g.add(new T.LineSegments(l, new T.LineBasicMaterial({ color: '#2c2d28' }))); return g;
  }
  const pad = () => model('pad', () => { const k = kit(); k.box(C.yellow, .9, .03, .9, 0, .3, 0, .01).box(C.cast, .74, .034, .74, 0, .3, 0, .01); for (const x of [-.39, .39]) for (const z of [-.39, .39]) k.cyl(C.steel, .03, .03, .03, x, .32, z, 'metal', 0, 0, 6); const g = k.done(); g.children.forEach(m => m.position.y = -.285); const o = new T.Group(); o.add(g); return o; });

  // ---------- camera on a stand ----------
  const glow = new T.MeshBasicMaterial({ color: '#dff0ff', transparent: true, opacity: .1, side: T.DoubleSide, depthWrite: false });
  const spot = new T.MeshBasicMaterial({ color: '#eef6ff', transparent: true, opacity: .2, depthWrite: false });
  function eye() {
    return model('eye', () => {
      const k = kit(); k.box(C.steel, .05, 1.12, .05, .455, .56, -.455, .006, 'metal'); k.box(C.dark, .14, .02, .14, .44, .01, -.44, .004);
      k.box(C.steel, .3, .04, .04, .33, 1.1, -.455, .006, 'metal'); k.box(C.black, .16, .2, .16, .2, 1.05, -.42, .02); k.cyl(C.steel, .055, .055, .08, .2, .92, -.42, 'metal'); k.cyl(C.white, .1, .1, .02, .2, .89, -.42);
      const g = k.done(), v = [], a = [.2, .88, -.42], q = [[-.36, -.4], [.36, -.4], [.36, .4], [-.36, .4]];
      q.forEach((p, i) => { const n = q[(i + 1) % 4]; v.push(...a, p[0], BH + .006, p[1], n[0], BH + .006, n[1]); });
      const b = new T.BufferGeometry(); b.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.add(new T.Mesh(b, glow));
      const s = new T.Mesh(new T.PlaneGeometry(.72, .8), spot); s.rotation.x = -PI / 2; s.position.y = BH + .005; g.add(s); return g;
    });
  }

  // ---------- robot: base, turning column, two links, wrist and gripper ----------
  const L1 = .6, L2 = .58, SH = .64, SF = .1, TOOL = .3, GRASP = BH + .1;
  function robot() {
    const g = new T.Group();
    g.add(model('r-base', () => { const k = kit(); k.box(C.cast, .74, .05, .74, 0, .025, 0, .01); for (const x of [-.31, .31]) for (const z of [-.31, .31]) k.cyl(C.steel, .032, .032, .03, x, .06, z, 'metal', 0, 0, 6); k.cyl(C.cast, .27, .22, .2, 0, .15, 0); k.cyl(C.black, .225, .225, .04, 0, .27, 0); return k.done(); }));
    const turret = new T.Group(), up = new T.Group(), fore = new T.Group(), tool = new T.Group(), fa = new T.Group(), fb = new T.Group();
    turret.add(model('r-col', () => { const k = kit(); k.cyl(C.orange, .22, .19, .16, 0, .37, 0); k.box(C.orange, .3, .3, .34, 0, .52, -.03, .06); k.cyl(C.orange, .14, .14, .36, 0, SH, -SF, 'paint', 0, PI / 2); k.cyl(C.black, .1, .1, .4, 0, SH, -SF, 'paint', 0, PI / 2); k.cyl(C.black, .085, .085, .22, 0, .62, .17); k.box(C.black, .2, .16, .1, 0, .43, .2, .02); return k.done(); }));
    const link = (name, build, lift) => { const o = model(name, () => { const g = build(kit()).done(), w = new T.Group(); g.position.y = -lift; w.add(g); return w; }); return o; };
    up.add(link('r-up', k => { const y = v => v + .5; k.box(C.orange, .17, L1, .19, 0, y(L1 / 2), 0, .06); k.box(C.orange, .2, .2, .23, 0, y(.08), 0, .07); k.cyl(C.orange, .115, .115, .24, 0, y(L1), 0, 'paint', 0, PI / 2); k.cyl(C.black, .08, .08, .29, 0, y(L1), 0, 'paint', 0, PI / 2); k.box(C.black, .03, .36, .05, .1, y(.3), .02, .01); return k; }, .5));
    fore.add(link('r-fore', k => { const y = v => v + .5; k.box(C.orange, .17, .22, .2, 0, y(0), .02, .06); k.cyl(C.black, .07, .07, .14, 0, y(-.15), .02); k.cyl(C.orange, .085, .062, L2 - .1, 0, y(L2 / 2), 0); k.cyl(C.cast, .068, .068, .17, 0, y(L2), 0, 'paint', 0, PI / 2); return k; }, .5));
    tool.add(link('r-tool', k => { const y = v => v + .5; k.cyl(C.cast, .055, .055, .1, 0, y(.06), 0); k.cyl(C.steel, .075, .075, .025, 0, y(.115), 0, 'metal'); k.box(C.black, .3, .06, .12, 0, y(.155), 0, .012); return k; }, .5));
    for (const [f, s] of [[fa, 1], [fb, -1]]) { f.add(link('r-fin' + s, k => { k.box(C.steel, .035, .17, .1, 0, .77, 0, .006, 'metal'); k.box(C.black, .018, .08, .1, -s * .024, .81, 0, .004); return k; }, .5)); tool.add(f); }
    turret.add(up); up.position.set(0, SH, -SF); up.add(fore); fore.position.y = L1; fore.add(tool); tool.position.y = L2; g.add(turret);
    const hold = new T.Group(); hold.rotation.x = PI; hold.position.y = TOOL + .1; tool.add(hold);
    g.userData.pose = (ang, r, y, grip) => {
      turret.rotation.y = -ang * PI / 2;
      const F = r - SF, Y = y + TOOL - SH, D = Math.min(L1 + L2 - .001, Math.hypot(F, Y)), p1 = Math.atan2(F, Y) - Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
      const p2 = Math.atan2(F - L1 * Math.sin(p1), Y - L1 * Math.cos(p1));
      up.rotation.x = -p1; fore.rotation.x = p1 - p2; tool.rotation.x = p2 - PI; fa.position.x = grip; fb.position.x = -grip;
    };
    g.userData.hold = hold; return g;
  }

  // ---------- things around the cell ----------
  const lamps = {};
  {
    const k = kit(), pallet = (x, z, y) => { for (let i = 0; i < 5; i++) k.box(C.wood, .17, .03, 1.1, x - .44 + i * .22, y + .14, z, .004); for (const v of [-.48, 0, .48]) k.box(C.wood, 1.06, .1, .1, x, y + .075, z + v, .004); };
    for (let i = 0; i < 5; i++) pallet(-1.35 + (i % 2) * .05, 1, i * .16); pallet(-1.4, 4.4, 0);
    const carton = (x, y, z, s) => { k.box('#a58560', s, s * .8, s, x, y + s * .4, z, .008); k.box('#c9b48c', .07, s * .8 + .006, s + .006, x, y + s * .4, z, .002); };
    carton(-1.62, .16, 4.16, .46); carton(-1.14, .16, 4.2, .42); carton(-1.6, .16, 4.66, .44); carton(-1.4, .53, 4.3, .4);
    for (const [x, z, c] of [[-1.5, -.9, '#35506b'], [-.95, -1.25, '#7a3128']]) { k.cyl(c, .29, .29, .86, x, .43, z); for (const y of [.02, .3, .58, .85]) k.cyl(c, .305, .305, .03, x, y, z); k.cyl(C.dark, .04, .04, .03, x + .15, .875, z); }
    k.box(C.green, 1.5, 1.05, .5, 7.5, .525, -1.25, .02); k.box(C.dark, 1.54, .05, .54, 7.5, .02, -1.25); for (const x of [6.99, 7.5, 8.01]) { k.box('#7d8d69', .46, .9, .02, x, .53, -.995, .01); k.box(C.black, .03, .12, .03, x + .17, .55, -.98, .005); }
    k.cyl(C.steel, .025, .025, 1, 9.6, .5, -.62, 'metal'); k.cyl(C.dark, .11, .09, .05, 9.6, .025, -.62);
    k.box(C.steel, 2.6, .06, .5, 2.4, .5, -1.35, .01, 'metal'); for (const x of [1.2, 3.6]) k.box(C.green, .08, .5, .46, x, .25, -1.35); // bench with tools
    k.box('#7a3128', .5, .22, .26, 1.7, .64, -1.35, .02); k.cyl(C.black, .02, .02, .4, 1.7, .78, -1.35, 'paint', 0, PI / 2); k.box(C.dark, .34, .2, .22, 3.1, .63, -1.3, .02); k.box(C.steel, .1, .09, .3, 3.1, .76, -1.3, .01, 'metal'); k.cyl(C.white, .06, .06, .13, 2.4, .6, -1.25);
    scene.add(k.done());
    ['green', 'yellow', 'red'].forEach((n, i) => { const c = { green: '#2f9e55', yellow: '#e8a917', red: '#d5321f' }[n], m = new T.Mesh(new T.CylinderGeometry(.075, .075, .13, 20), new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0, roughness: .3, transparent: true, opacity: .92 })); m.position.set(9.6, 1.07 + i * .14, -.62); m.castShadow = true; scene.add(m); lamps[n] = m.material; });
  }

  // ---------- markers ----------
  const ring = (c, y) => { const p = [], s = .47; for (const [a, b] of [[-s, -s], [s, -s], [s, s], [-s, s]]) p.push(new T.Vector2(a, b)); const o = new T.Shape(p); o.holes.push(new T.Path(p.map(v => v.clone().multiplyScalar(.915)))); const m = new T.Mesh(new T.ShapeGeometry(o), new T.MeshBasicMaterial({ color: c, transparent: true, depthTest: false, side: T.DoubleSide, toneMapped: false })); m.rotation.x = -PI / 2; m.position.y = y; m.renderOrder = 5; m.visible = false; scene.add(m); return m; };
  const mark = { hover: ring('#ffffff', .02), sel: ring('#ffffff', .02), bad: ring('#ff3b22', .36), cursor: ring('#ffdc4a', .36), t: [0, 1, 2, 3].map(() => ring('#f2c230', .37)) }; mark.hover.material.opacity = .55;
  const aim = (m, k) => { m.visible = !!k; if (k) { const [x, y] = XY(k); m.position.x = x + .5; m.position.z = y + .5; } };

  // ---------- where parts travel ----------
  let lv, lay, fixed, kinds = {}, objs = {}, fixedObjs = {}, still = new T.Group(), moving = new T.Group(), loose = new T.Group();
  scene.add(still, moving, loose);
  const dirOf = k => { const c = lay.cells[k], f = fixed[k]; return c && c.t === 'belt' ? c.d : f && f.t === 'feeder' ? f.d : -1; };
  const isSplit = k => !!lay.cells[k] && lay.cells[k].t === 'split';
  const feeds = (n, d) => isSplit(n) ? (lay.cells[n].d + 2) % 4 !== d : dirOf(n) === d; // does cell n send parts in direction d?
  const kindOf = k => { // straight, or a curve fed from its left (W) or right (E)
    const d = dirOf(k), [x, y] = XY(k), fed = r => { const s = (d + r) % 4; return feeds(K(x + DX[s], y + DY[s]), (s + 2) % 4); };
    return fed(2) || fed(3) === fed(1) ? 'S' : fed(3) ? 'W' : 'E';
  };
  const along = (k, t) => { // point on a belt, t 0 at its entry and 1 at its exit
    const d = Math.max(0, dirOf(k)), kind = kinds[k] || 'S', [cx, cy] = XY(k); let x = 0, z = .5 - t;
    if (kind !== 'S') { const q = turnOf(kind), a = q.a(t); x = q.px + Math.cos(a) * .5; z = -.5 + Math.sin(a) * .5; }
    for (let i = 0; i < d; i++) [x, z] = [-z, x];
    return [cx + .5 + x, cy + .5 + z];
  };
  function between(a, b, t) {
    if (a === b) return along(b, .5);
    const [ax, ay] = XY(a), [qx, qy] = XY(b), d = [0, 1, 2, 3].find(i => ax + DX[i] === qx && ay + DY[i] === qy);
    const e = isSplit(a) ? [ax + .5 + DX[d] / 2, ay + .5 + DY[d] / 2] : along(a, 1);
    if (t < .5) return isSplit(a) ? [mix(ax + .5, e[0], t * 2), mix(ay + .5, e[1], t * 2)] : along(a, .5 + t);
    const db = dirOf(b), rel = ((d + 2 - db) % 4 + 4) % 4, kind = kinds[b] || 'S';
    if (db >= 0 && (rel === 2 && kind === 'S' || rel === 3 && kind === 'W' || rel === 1 && kind === 'E')) return along(b, t - .5);
    const [bx, by] = XY(b), r = db >= 0 ? along(b, .5) : [bx + .5, by + .5]; return [mix(e[0], r[0], t * 2 - 1), mix(e[1], r[1], t * 2 - 1)];
  }

  function level(l) { // also rebuilds a sandbox floor after its machines change
    lv = l; fixed = fixedAt(l); still.traverse(o => o.userData.free && o.userData.free()); still.clear(); fixedObjs = {};
    const at = (o, x, y) => { o.position.set(x + .5, 0, y + .5); still.add(o); fixedObjs[K(x, y)] = o; return o; };
    l.feeders.forEach(f => at(feeder(f), f.x, f.y)); l.crates.forEach(c => at(crate(c), c.x, c.y)); (l.presses || []).forEach(p => at(press(), p.x, p.y)); (l.jigs || []).forEach(p => at(jig(p), p.x, p.y)); (l.tables || []).forEach(p => at(table(), p.x, p.y));
    if (l.fence && l.fence.length) still.add(fenceRun(l.fence)); (l.pads || []).forEach(([x, y]) => at(pad(), x, y));
  }
  function layout(l) {
    lay = l; moving.clear(); objs = {}; kinds = {};
    for (const k in lay.cells) if (lay.cells[k].t === 'belt') kinds[k] = kindOf(k);
    for (const k in lay.cells) {
      const c = lay.cells[k], [x, y] = XY(k), o = c.t === 'belt' ? beltModel(kinds[k]) : c.t === 'split' ? splitter() : robot();
      if (c.t === 'belt') o.rotation.y = -c.d * PI / 2; o.position.set(x + .5, 0, y + .5); o.userData.k = k; moving.add(o); objs[k] = o;
    }
    for (const k in lay.cams) { const [x, y] = XY(k), o = eye(); o.position.set(x + .5, 0, y + .5); moving.add(o); objs['cam' + k] = o; }
    for (const k in lay.sens) { const [x, y] = XY(k), o = sensor(); o.position.set(x + .5, 0, y + .5); moving.add(o); objs['sens' + k] = o; }
  }

  function show(s) { // s: { sim, phase, pops, sel, hover, cursor, lamp, shake, clock }
    const { sim, phase } = s; loose.clear();
    const drop = (type, x, y, z, sc = 1, ry = 0, age = 0) => { const p = partModel(type, age); p.position.set(x, y, z); p.scale.setScalar(sc); p.rotation.y = ry; loose.add(p); return p; };
    beltTex.offset.y = sim && !calm ? -((sim.tick + phase) % 1) : 0;
    for (const k in objs) { const q = s.pops[k] || 0; objs[k].scale.setScalar(1 + (calm ? 0 : q * .1)); objs[k].position.y = calm ? 0 : q * q * .25; }

    const hide = {}, inbound = {}; // parts that an arm is still putting down, and parts on their way into a crate
    if (sim) for (const a of sim.arms) if (a.act === 'place') { const st = a.prog[(a.pc + a.prog.length - 1) % a.prog.length], k = K(a.x + DX[st.d], a.y + DY[st.d]), f = fixed[k]; if (phase < .5) hide[k] = 1; if (f && f.t === 'crate') (inbound[k] = inbound[k] || []).push({ type: a.gave, t: (phase - .5) / .3, h: GRASP - .1 }); }
    if (sim) for (const g of sim.ghosts) if (fixed[g.to].t === 'crate') (inbound[g.to] = inbound[g.to] || []).push({ type: g.type, t: (phase - .72) / .28, h: BH, g });
    if (sim) for (const k in sim.items) if (!hide[k]) { const it = sim.items[k], [x, z] = between(it.from, k, phase); drop(it.type, x, BH, z, 1, 0, it.age); }

    lv.crates.forEach((c, i) => {
      const k = K(c.x, c.y), o = fixedObjs[k], n = sim ? sim.crates[i].n : 0, come = inbound[k] || [], st = sim && sim.crates[i], now = sim ? sim.tick + phase : 0; let got = Math.max(0, n - come.length), away = 0;
      if (c.cart) { if (st && !st.here) { const out = ease((now - st.gone - 1) / 3), back = ease((st.back - now) / 3); away = Math.min(out, back) * 3.4; got = back < 1 ? 0 : Math.max(0, st.load - come.length); } else got = st ? Math.max(0, st.load - come.length) : 0; }
      o.position.x = c.x + .5 + away;
      const type = j => c.order ? c.order[j % c.order.length] : c.want === 'any' ? (st.box[j] || 'red') : c.want, cap = c.order ? c.need : 8, lim = lv.free ? 1e9 : c.need;
      const off = lv.free && c.order && got ? got - ((got - 1) % cap + 1) : 0; // a full sandbox tray is swapped for an empty one
      for (let j = 0; j < Math.min(got - off, cap); j++) { const [x, y, z] = slot(c, j); drop(type(j), c.x + .5 + away + x, y, c.y + .5 + z, fit(c), c.order ? 0 : j * 1.3); }
      come.forEach((v, j) => {
        const e = slot(c, Math.max(0, Math.min(got + j - off, cap - 1))), t = clamp(v.t); if (t >= 1) got++;
        if (v.t < 0) { if (v.g) { const [x, z] = between(v.g.from, v.g.to, phase); drop(v.type, x, BH + .12 * ease((phase - .3) * 3), z); } return; }
        const b = v.g ? between(v.g.from, v.g.to, .72) : [c.x + .5, c.y + .5]; drop(v.type, mix(b[0], c.x + .5 + e[0], t), mix(v.h + (v.g ? .12 : 0), e[1], t * t), mix(b[1], c.y + .5 + e[2], t), mix(1, fit(c), t));
      });
      o.userData.card.userData.set(Math.min(c.cart ? n - come.filter(v => v.t < 1).length : got, lim)); o.scale.y = 1 - (calm ? 0 : (s.pops[k] || 0) * .06);
    });
    (lv.presses || []).forEach((p, i) => {
      const k = K(p.x, p.y), q = sim && sim.presses[i], ram = fixedObjs[k].userData.ram; let y = .92;
      if (q && q.type === 'blank') { const u = clamp((p.ticks - q.left - 1 + phase) / p.ticks); y = u < .2 ? mix(.92, .47, ease(u / .2) ** 2) : .47 - .01 * Math.sin(s.clock * 40) * (calm ? 0 : 1); }
      else if (q && q.type === 'gear' && sim.events.some(e => e.e === 'press' && e.k === k)) y = mix(.47, .92, ease(phase));
      ram.position.y = y;
      fixedObjs[k].userData.lamp.emissiveIntensity = sim && sim.isDown(i) && (calm || s.clock * 2 % 1 < .6) ? 2.2 : 0;
      const g = sim && sim.ghosts.find(g => g.to === k);
      if (g) { const [x, z] = between(g.from, k, phase); drop(g.type, x, BH, z); } else if (q && q.type && !hide[k]) drop(q.type === 'blank' ? q.raw : q.type, p.x + .5, BH, p.y + .5);
    });
    (lv.jigs || []).forEach((p, i) => {
      const k = K(p.x, p.y), j = sim && sim.jigs[i], u = fixedObjs[k].userData; let y = .82;
      u.card.userData.set(j ? j.have : []); if (!j) { u.head.position.y = y; return; }
      const g = sim.ghosts.find(g => g.to === k), put = hide[k] && sim.arms.find(a => a.act === 'place' && K(a.x + DX[a.a % 4 < 0 ? a.a % 4 + 4 : a.a % 4], a.y + DY[a.a % 4 < 0 ? a.a % 4 + 4 : a.a % 4]) === k);
      if (j.left) { const q = clamp((p.ticks - j.left - 1 + phase) / p.ticks); y = mix(.82, .56, ease(Math.min(q * 4, 1))); u.head.rotation.y = calm ? 0 : s.clock * 14; }
      u.head.position.y = y;
      const fresh = j.out && sim.events.some(e => e.e === 'press' && e.k === k), show = fresh && phase < .5 ? p.needs : j.have;
      for (const t of show) { if (put && put.gave === t) continue; if (g && g.type === t && !fresh) { const [x, z] = between(g.from, k, phase); drop(t, x, BH, z, mix(1, .8, phase)); continue; } drop(t, p.x + .5 + (p.needs.indexOf(t) ? .19 : -.19), BH, p.y + .5, .8); }
      if (j.out && !(fresh && phase < .5)) drop(j.out, p.x + .5, BH, p.y + .5);
    });
    for (const k in lay.cells) if (lay.cells[k].t === 'split') { const c = lay.cells[k], t = sim && sim.turn[k], a = -(t ? t.d : c.d) * PI / 2; for (const w of objs[k].userData.wheels) w.rotation.y = a; }

    for (const k in lay.cells) if (lay.cells[k].t === 'arm') {
      const o = objs[k], u = o.userData, a = sim && sim.arms.find(a => a.k === k), prog = lay.cells[k].prog; u.hold.clear();
      let ang = parkDir(prog), r = 1, y = GRASP + .26, grip = .235, held = null;
      if (a) {
        const turn = a.pa !== a.a, sw = turn ? Math.sin(phase * PI) : 0; ang = mix(a.pa, a.a, ease(phase)); r = 1 - sw * .24; y += sw * .16; held = a.held;
        if (a.act === 'pick') { const g = .62; y = GRASP + .26 * (phase < g ? 1 - ease(phase / g) : ease((phase - g) / (1 - g))); if (phase < g) { held = null; const st = a.prog[(a.pc + a.prog.length - 1) % a.prog.length], t = K(a.x + DX[st.d], a.y + DY[st.d]), [x, z] = between(a.from, t, Math.min(1, phase / .55)); drop(a.held, x, BH, z, 1, 0, a.age); } }
        if (a.act === 'place') { y = GRASP + .26 * (phase < .5 ? 1 - ease(phase * 2) : ease(phase * 2 - 1)); held = phase < .5 ? a.gave : null; }
        if (held) grip = .2 + (held === 'blue' ? 0 : .02);
      }
      u.pose(ang, r, y, grip); if (held) u.hold.add(partModel(held, a.age));
    }

    for (const k in lay.sens) { const on = sim ? sim.occupied(k) : fixed[k] && fixed[k].t === 'crate', u = objs['sens' + k].userData; u.lamp.emissiveIntensity = on ? 2.4 : 0; u.beam.visible = !on; }
    for (const n in lamps) { lamps[n].emissiveIntensity = n === s.lamp ? 1.9 : 0; lamps[n].color.copy(lamps[n].emissive).multiplyScalar(n === s.lamp ? 1 : .3); }
    aim(mark.hover, s.hover); aim(mark.sel, s.sel); aim(mark.bad, s.bad); aim(mark.cursor, s.cursor);
    mark.t.forEach((m, i) => aim(m, s.targets[i]));
    place(s.shake || 0); R.render(scene, cam);
  }

  // ---------- framing: keep the whole cell inside the free part of the canvas ----------
  let size = { w: 1, h: 1, right: 0 }, dist = 20, aimZ = 3;
  const EL = 60 * PI / 180, v3 = new T.Vector3();
  function place(sh) { cam.position.set(5 + (Math.random() - .5) * sh, Math.sin(EL) * dist, aimZ + Math.cos(EL) * dist + (Math.random() - .5) * sh); cam.lookAt(5 + (Math.random() - .5) * sh * .3, 0, aimZ); cam.updateMatrixWorld(); }
  function resize(w, h, right) {
    if (!w || !h) return; size = { w, h, right };
    R.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5)); R.setSize(w, h, false);
    const free = w - right; cam.aspect = free / h; cam.setViewOffset(free, h, 0, 0, w, h);
    const pts = [[-.35, 0, 6.35], [10.35, 0, 6.35], [-.35, 0, -.35], [10.35, 0, -.35], [5, 1.35, .4], [9.6, 1.45, -.62]];
    const span = () => { place(0); cam.updateProjectionMatrix(); let lo = 9, hi = -9, x = 0; for (const p of pts) { v3.set(...p).project(cam); const nx = ((v3.x + 1) / 2 * w / free) * 2 - 1, ny = 1 - (1 - v3.y) / 2 * 2; x = Math.max(x, Math.abs(nx)); lo = Math.min(lo, ny); hi = Math.max(hi, ny); } return { x, lo, hi }; };
    let a = 6, b = 60; for (let i = 0; i < 18; i++) { dist = (a + b) / 2; aimZ = 3; const s = span(); if (s.x < .985 && (s.hi - s.lo) / 2 < .97) b = dist; else a = dist; } dist = b;
    let p = 0, q = 6; for (let i = 0; i < 16; i++) { aimZ = (p + q) / 2; const s = span(); if (s.hi + s.lo > 0) q = aimZ; else p = aimZ; }
    span();
  }
  const ray = new T.Raycaster(), ground = new T.Plane(new T.Vector3(0, 1, 0), -.16);
  function cellAt(cx, cy, arms) {
    const r = cv.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((cx - r.left) / r.width * 2 - 1, 1 - (cy - r.top) / r.height * 2), cam);
    if (arms) { // arms, and sandbox machines, can be clicked anywhere on their body; the nearest one wins
      let best = null, far = 1e9; const hit = (k, o) => { const h = ray.intersectObject(o, true)[0]; if (h && h.distance < far) { far = h.distance; best = k; } };
      for (const k in objs) if (lay.cells[k] && lay.cells[k].t === 'arm') hit(k, objs[k]);
      if (lv.free) for (const k in fixedObjs) if (fixed[k]) hit(k, fixedObjs[k]);
      if (best) return best;
    }
    if (!ray.ray.intersectPlane(ground, v3)) return null;
    const x = Math.floor(v3.x), y = Math.floor(v3.z); return x < 0 || y < 0 || x >= W || y >= H ? null : K(x, y);
  }
  function screen(k, h = BH, dz = 0) { const [x, y] = XY(k); v3.set(x + .5, h, y + .5 + dz).project(cam); return [(v3.x + 1) / 2 * size.w, (1 - v3.y) / 2 * size.h]; }

  // Pictures of the real models for the tool buttons
  function thumbs() {
    const s = new T.Scene(), c = new T.PerspectiveCamera(24, 1, .1, 20), l = new T.DirectionalLight('#fff0d8', 3.2), out = {}; l.position.set(-2, 4, 1.5); s.add(l, new T.HemisphereLight('#dfe8f0', '#6b6354', 1.2)); s.environment = scene.environment; s.environmentIntensity = .5;
    const old = R.getPixelRatio(); R.setPixelRatio(1); R.setSize(144, 144, false); R.shadowMap.enabled = false; const bg = R.getClearAlpha(); 
    const shoot = (n, o, y, d, back) => { s.background = new T.Color(back); s.add(o); c.position.set(d * .55, y + d * .62, d * .62); c.lookAt(0, y, 0); R.render(s, c); out[n] = cv.toDataURL('image/png'); s.remove(o); };
    const arm = robot(); arm.userData.pose(1, .8, .5, .235); arm.position.x = -.2; const e = eye(), b = new T.Group(); b.add(beltModel('S'), e);
    const bl = beltModel('S'); bl.rotation.y = -PI / 2; const back = '#d8d3c3'; const sp = splitter(); sp.userData.wheels.forEach(w => w.rotation.y = -PI / 4); shoot('split', sp, .2, 3.5, back); const sb = new T.Group(); sb.add(beltModel('S'), sensor()); shoot('sens', sb, .25, 3.6, back);
    lv = { free: true }; const ro = (o, r) => { o.rotation.y = r; return o; };
    shoot('feeder', ro(feeder({ d: 1, seq: ['red', 'blue'] }), PI / 2.6), .45, 4.4, back); const cr = crate({ want: 'any' }), jg = jig({ needs: ['red', 'blue'] }); cr.userData.card.userData.set(0); jg.userData.card.userData.set([]); shoot('crate', cr, .2, 3.6, back); shoot('press', ro(press(), -.4), .6, 5, back); shoot('table', table(), .2, 3, back); shoot('jig', ro(jg, -.4), .55, 4.8, back); shoot('fence', ro(fenceRun([[-1, -1], [0, -1]]), .5), .45, 5, back); shoot('belt', bl, .2, 3.5, back); shoot('arm', arm, .5, 4.7, back); shoot('cam', b, .5, 4.3, back);
    R.shadowMap.enabled = true; R.setPixelRatio(old); return out;
  }
  return { level, layout, show, resize, cellAt, screen, thumbs };
}
