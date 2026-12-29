// Robot Cell: input, panels and sound. Rules live in sim.js, drawing in view.js.
function startGame(T, extras) {
const { DX, DY, W, H, PRICE, K, XY, LEVELS, Sim, fixedAt, isPad, canBuild, canSense, cost, emptyFloor, exampleFloor, asFloor, PART } = RC;
const $ = id => document.getElementById(id);
const cv = $('cv'), stage = $('stage'), view = makeView(T, extras, cv), pics = view.thumbs();
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ARROW = ['↑', '→', '↓', '←'], WAY = ['up', 'right', 'down', 'left'];
const ICON = {
  select: '<svg viewBox="0 0 34 48" fill="none" stroke="#24241f" stroke-width="2.6" stroke-linejoin="round"><path d="M8 9l19 16-9 1.5 5.5 11-4.6 2.3-5.4-11.2L8 35z"/></svg>',
  erase: '<svg viewBox="0 0 34 48" fill="none" stroke="#24241f" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><path d="M6 16h22M8 16l2.5 23h13L26 16M13 16l1-5h6l1 5M14 22l.8 12M20 22l-.8 12"/></svg>'
};
const TOOLS = [['select', 'Select'], ['belt', 'Belt'], ['arm', 'Arm'], ['cam', 'Camera'], ['split', 'Splitter'], ['sens', 'Sensor'], ['erase', 'Erase']];
const KEY = 'robot-cell-v1', copy = o => JSON.parse(JSON.stringify(o));

// ---------- saved state ----------
const fresh = i => ({ cells: copy(LEVELS[i].start), cams: {}, sens: {} });
let S = { level: 0, lays: LEVELS.map((_, i) => fresh(i)), best: LEVELS.map(() => null), mute: false, speed: 1 };
// Sandbox: four floors, each with its own machines (lv) and line (lay)
const bare = () => ({ lv: emptyFloor(), lay: { cells: {}, cams: {}, sens: {} } });
S.box = { on: false, cur: 0, floors: [exampleFloor(), bare(), bare(), bare()] };
function adopt(o) {
  if (o && Array.isArray(o.lays) && Array.isArray(o.best)) {
    S = { ...S, ...o, lays: LEVELS.map((_, i) => o.lays[i] ? { sens: {}, ...o.lays[i] } : fresh(i)), best: LEVELS.map((_, i) => o.best[i] || null) };
    S.level = Math.min(Math.max(S.level | 0, 0), LEVELS.length - 1);
    const x = o.box;
    if (x && Array.isArray(x.floors)) S.box = { on: !!x.on, cur: Math.min(Math.max(x.cur | 0, 0), 3), floors: [0, 1, 2, 3].map(i => { const f = x.floors[i], b = bare(); return f && f.lv && f.lay ? { lv: { ...b.lv, ...f.lv }, lay: { ...b.lay, ...f.lay } } : b; }) };
    else S.box = { on: false, cur: 0, floors: [exampleFloor(), bare(), bare(), bare()] };
  }
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

let lv, lay, fixed, sim = null, playing = false, phase = 1, tool = 'belt', sel = null, lastDir = 1;
let undo = [], redo = [], cursor = { x: 1, y: 1, show: false }, hover = null, hint = false;
let trauma = 0, clock = 0, pops = {}, built = '', dirty = 3;

// ---------- sound ----------
let ac = null;
function beep(freq, dur = .08, type = 'square', vol = .05, to = freq, delay = 0) {
  if (S.mute) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const t = ac.currentTime + delay, o = ac.createOscillator(), v = ac.createGain(), j = .95 + Math.random() * .1;
    o.type = type; o.frequency.setValueAtTime(freq * j, t); o.frequency.exponentialRampToValueAtTime(to * j, t + dur);
    v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(v).connect(ac.destination); o.start(t); o.stop(t + dur);
  } catch (e) {}
}
const snd = {
  put: () => beep(240, .06, 'triangle', .12, 160), del: () => beep(180, .08, 'triangle', .1, 90),
  pick: () => beep(620, .05, 'sine', .06, 760), place: () => beep(420, .05, 'sine', .06, 300),
  press: () => beep(90, .16, 'sawtooth', .09, 50),
  deliver: n => beep(440 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][n % 8] / 12), .16, 'triangle', .14),
  fail: () => { beep(200, .25, 'sawtooth', .08, 110); beep(150, .35, 'sawtooth', .08, 70, .2); },
  win: () => [0, 4, 7, 12].forEach((s, i) => beep(440 * 2 ** (s / 12), .3, 'triangle', .14, 440 * 2 ** (s / 12), i * .11))
};

// ---------- editing ----------
const snap = () => JSON.stringify(lv.free ? { lv, lay } : lay);
function restore(o) {
  if (lv.free) { S.box.floors[S.box.cur] = o; lv = o.lv; lay = o.lay; } else lay = S.lays[S.level] = o;
}
let shown = ''; // the machines last sent to the drawing code
function refit() {
  if (!lv.free) return;
  fixed = fixedAt(lv);
  for (const k in lay.sens) if (!canSense(lv, lay, k)) delete lay.sens[k];
  const s = JSON.stringify(lv); if (s !== shown) { shown = s; view.level(lv); built = ''; }
}
const LIST = { feeder: 'feeders', crate: 'crates', press: 'presses', jig: 'jigs', table: 'tables' };
const MAC = [['feeder', 'Infeed'], ['crate', 'Crate'], ['press', 'Press'], ['jig', 'Jig'], ['table', 'Table'], ['fence', 'Fence']];
const isMac = t => MAC.some(m => m[0] === t);
const machine = k => { const f = fixed[k]; return lv.free && f && LIST[f.t] ? lv[LIST[f.t]][f.i] : null; };
const FRESH = { feeder: () => ({ d: 1, seq: ['red'], every: 3 }), crate: () => ({ want: 'any' }), press: () => ({ ticks: 4 }), jig: () => ({ needs: ['red', 'blue'], makes: 'unit', ticks: 4 }), table: () => ({}) };
function unplace(k) {
  for (const t in LIST) lv[LIST[t]] = lv[LIST[t]].filter(m => K(m.x, m.y) !== k);
  lv.fence = lv.fence.filter(([x, y]) => K(x, y) !== k);
  delete lay.cells[k]; delete lay.cams[k]; delete lay.sens[k];
}
function install(k, t) {
  const [x, y] = XY(k); unplace(k);
  if (t === 'fence') lv.fence.push([x, y]); else lv[LIST[t]].push({ x, y, ...FRESH[t]() });
}
// Slide whatever stands on cell a to the empty cell b
function shift(a, b) {
  const [x, y] = XY(b), f = fixed[a];
  if (fixed[b] || lay.cells[b] || !(f || lay.cells[a])) return false;
  if (f && f.t === 'fence') lv.fence = lv.fence.map(p => K(p[0], p[1]) === a ? [x, y] : p);
  else if (f) Object.assign(lv[LIST[f.t]][f.i], { x, y });
  for (const m of [lay.cells, lay.cams, lay.sens]) if (m[a]) { m[b] = m[a]; delete m[a]; }
  if (sel === a) sel = b;
  refit(); return true;
}
function edit(fn) {
  const was = snap();
  fn();
  if (snap() === was) return false;
  undo.push(was); if (undo.length > 200) undo.shift();
  redo = []; changed(); return true;
}
function changed() {
  stop(); refit();
  if (sel && !(lay.cells[sel] && lay.cells[sel].t === 'arm') && !machine(sel)) sel = null;
  save(); panels();
}
const poke = () => dirty = 3;
function travel(from, to) {
  if (!from.length) return;
  to.push(snap());
  restore(JSON.parse(from.pop())); changed();
}
const newArm = () => ({ t: 'arm', prog: [{ a: 'pick', d: 3, f: 'any' }, { a: 'place', d: 1, f: 'any' }] });

// One tap or click with the current tool
function tap(k) {
  const c = lay.cells[k];
  if (lv.free && tool !== 'erase' && tool !== 'sens') {
    if (machine(k)) { sel = k; return panels(); } // any tool opens a machine's settings
    if (isMac(tool) && !(c && c.t === 'arm')) {
      if (tool === 'fence' && fixed[k]) return wipe(k);
      edit(() => install(k, tool)); sel = tool === 'fence' ? null : k; snd.put(); return panels();
    }
  }
  if (tool === 'select' || (c && c.t === 'arm' && tool !== 'erase')) { // any tool opens an arm
    if (c && c.t !== 'arm' && tool === 'select') return edit(() => { c.d = (c.d + 1) % 4; lastDir = c.d; }) && snd.put();
    sel = c && c.t === 'arm' ? k : null; return panels();
  }
  if (tool === 'erase') return wipe(k);
  if (tool === 'cam') {
    if (!c || c.t !== 'belt') return say('A camera mounts over a belt. Click a belt cell.');
    return edit(() => { if (lay.cams[k]) delete lay.cams[k]; else lay.cams[k] = 1; }) && (snd.put(), pops[k] = 1);
  }
  if (tool === 'sens') {
    if (!canSense(lv, lay, k)) return say('A sensor watches a belt, a machine, a table or a cart.');
    const free = 'ABCDEF'.split('').find(l => !Object.values(lay.sens).includes(l));
    if (!lay.sens[k] && !free) return say('Six sensors is the limit.');
    return edit(() => { if (lay.sens[k]) delete lay.sens[k]; else lay.sens[k] = free; }) && snd.put();
  }
  if (!canBuild(lv, k, tool)) return say(isPad(lv, k) ? 'That base plate only takes an arm.' : 'That cell is taken by fixed equipment.');
  if (tool === 'belt' || tool === 'split') edit(() => { // same kind again turns it; the other kind swaps in place
    lastDir = c ? (c.t === tool ? (c.d + 1) % 4 : c.d) : lastDir; lay.cells[k] = { t: tool, d: lastDir }; if (tool === 'split') delete lay.cams[k];
  });
  else { edit(() => { lay.cells[k] = newArm(); delete lay.cams[k]; delete lay.sens[k]; }); sel = k; panels(); }
  snd.put(); pops[k] = 1;
}
function wipe(k) {
  if (edit(() => { if (lay.cams[k]) delete lay.cams[k]; else if (lay.sens[k]) delete lay.sens[k]; else if (lv.free) unplace(k); else delete lay.cells[k]; })) snd.del();
}
// Drawing a belt from cell a to its neighbour b
function draw(a, b) {
  const [ax, ay] = XY(a), [bx, by] = XY(b);
  const d = [0, 1, 2, 3].find(d => ax + DX[d] === bx && ay + DY[d] === by);
  if (d === undefined) return;
  lastDir = d;
  if (lv.free && fixed[a] && fixed[a].t === 'feeder' && machine(a).d !== d) { machine(a).d = d; refit(); } // the infeed turns to face its belt
  const ca = lay.cells[a], cb = lay.cells[b];
  if (canBuild(lv, a, 'belt') && (!ca || ca.t === 'belt')) lay.cells[a] = { t: 'belt', d };
  if (canBuild(lv, b, 'belt') && !cb) { lay.cells[b] = { t: 'belt', d }; pops[b] = 1; snd.put(); }
}

const scrub = k => { if (lv.free) { unplace(k); refit(); } else { delete lay.cells[k]; delete lay.cams[k]; if (!fixed[k]) delete lay.sens[k]; } };
const post = k => { if (!fixed[k] && !lay.cells[k]) { install(k, 'fence'); refit(); } };
let drag = null;
const cellAt = (e, arms) => view.cellAt(e.clientX, e.clientY, arms);
cv.addEventListener('pointerdown', e => {
  const k = cellAt(e, tool === 'select' || tool === 'erase');
  if (!k) return;
  const [cx, cy] = XY(k); cursor = { x: cx, y: cy, show: false }; poke();
  if (e.button === 2) { wipe(k); return; }
  if (e.button) return;
  try { cv.setPointerCapture(e.pointerId); } catch (x) {}
  drag = { k, moved: false, was: snap() };
});
cv.addEventListener('pointermove', e => {
  hover = cellAt(e, !drag && tool === 'select'); poke();
  if (!hover) return;
  const [px, py] = XY(hover), p = { x: px, y: py };
  if (!drag || hover === drag.k) return;
  if (lv.free && (tool === 'select' || (isMac(tool) && tool !== 'fence'))) {
    if (shift(drag.k, hover)) drag.k = hover; else return;
    if (!drag.moved) { drag.moved = true; stop(); }
    return;
  }
  if (tool !== 'belt' && tool !== 'erase' && tool !== 'fence') return;
  if (!drag.moved) { drag.moved = true; stop(); if (tool === 'erase') scrub(drag.k); if (tool === 'fence') post(drag.k); }
  let [x, y] = XY(drag.k);
  while (x !== p.x || y !== p.y) { // fill in cells skipped by a fast drag
    const a = K(x, y);
    if (Math.abs(p.x - x) >= Math.abs(p.y - y)) x += Math.sign(p.x - x); else y += Math.sign(p.y - y);
    const b = K(x, y);
    if (tool === 'belt') draw(a, b); else if (tool === 'fence') post(b); else scrub(b);
  }
  drag.k = hover; live();
});
function lift(e) {
  if (!drag) return;
  const d = drag; drag = null;
  if (!d.moved) { if (e.type === 'pointerup') tap(d.k); return; }
  if (d.was !== snap()) { undo.push(d.was); redo = []; changed(); }
}
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
cv.addEventListener('pointerleave', () => { hover = null; poke(); });
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('keydown', e => {
  const d = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(e.key);
  if (d >= 0) {
    cursor = { x: Math.min(W - 1, Math.max(0, cursor.x + DX[d])), y: Math.min(H - 1, Math.max(0, cursor.y + DY[d])), show: true };
    e.preventDefault();
  } else if (e.key === 'Enter') { cursor.show = true; tap(K(cursor.x, cursor.y)); e.preventDefault(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { wipe(K(cursor.x, cursor.y)); e.preventDefault(); }
  poke();
});
addEventListener('keydown', e => {
  const z = e.key.toLowerCase();
  if (/^(INPUT|SELECT)$/.test(e.target.tagName)) return; // typing a name is not a shortcut
  if (e.ctrlKey || e.metaKey) {
    if (z === 'z') { e.shiftKey ? travel(redo, undo) : travel(undo, redo); e.preventDefault(); }
    if (z === 'y') { travel(redo, undo); e.preventDefault(); }
    return;
  }
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') { toggle(); e.preventDefault(); }
  const t = TOOLS[+e.key - 1];
  if (t && allowed(t[0])) { tool = t[0]; panels(); }
});

// ---------- running ----------
function stop() { sim = null; playing = false; phase = 1; $('win').hidden = true; status(); }
function begin() { sim = new Sim(lv, copy(lay)); phase = 1; $('win').hidden = true; }
const ready = () => !lv.free || lv.feeders.length > 0 || (say('Place an infeed first, so there are parts to move.'), false);
function toggle() {
  if (!sim && !ready()) return;
  if (playing) playing = false;
  else { if (!sim || sim.state !== 'run') begin(); playing = true; }
  status(); panels();
}
function advance() {
  sim.step(); phase = 0;
  for (const ev of sim.events) {
    if (ev.e === 'deliver') { snd.deliver(sim.crates.reduce((a, c) => a + c.n, 0) - 1); pops[ev.k] = 1; }
    else if (snd[ev.e]) snd[ev.e]();
  }
  if (sim.state !== 'run') playing = false;
  if (sim.state === 'fail') { snd.fail(); trauma = calm ? 0 : 1; }
  if (sim.state === 'win') finish();
  live();
}
const stars = (b, p) => b ? 1 + (b.cost <= p.cost) + (b.time <= p.time) : 0;
const marks = (b, p) => [!!b, !!b && b.cost <= p.cost, !!b && b.time <= p.time];
function finish() {
  const now = { cost: cost(lay), time: sim.tick }, old = S.best[S.level], i = S.level;
  S.best[i] = old ? { cost: Math.min(old.cost, now.cost), time: Math.min(old.time, now.time) } : now;
  save(); snd.win(); panels();
  const n = stars(S.best[i], lv.par), over = [];
  if (S.best[i].cost > lv.par.cost) over.push(`build it for ${lv.par.cost} or less`);
  if (S.best[i].time > lv.par.time) over.push(`finish within ${lv.par.time} ticks`);
  const line = (n, v, t) => `<tr><th scope="row">${n}</th><td>${v}</td><td>${t}</td><td>${v <= t ? 'Pass' : 'Over'}</td></tr>`;
  $('win').innerHTML = `<div class="slip"><h2>Inspection</h2><div class="stamp">${n === 3 ? 'All passed' : 'Accepted'}</div>
    <table><thead><tr><th>This run</th><th>Actual</th><th>Target</th><th>Result</th></tr></thead><tbody>${line('Cost', now.cost, lv.par.cost)}${line('Ticks', now.time, lv.par.time)}</tbody></table>
    <p>${over.length ? 'Still open: ' + over.join(', or ') + '.' : 'Every target on this job is met.'}</p>
    <div class="row"><button id="again">Improve it</button>${i < LEVELS.length - 1 ? '<button id="next" class="go">Next job</button>' : ''}</div></div>`;
  $('again').onclick = stop;
  if ($('next')) $('next').onclick = () => load(i + 1);
  setTimeout(() => { poke(); if (sim && sim.state === 'win') { $('win').hidden = false; ($('next') || $('again')).focus({ preventScroll: true }); } }, 1000);
}

// ---------- panels ----------
const allowed = t => t === 'select' || t === 'erase' || lv.tools.includes(t);
let sayTimer = 0;
function say(t) { clearTimeout(sayTimer); $('status').className = 'lcd'; $('status').textContent = t; sayTimer = setTimeout(status, 4000); }
function status() {
  clearTimeout(sayTimer);
  const st = sim ? sim.state : 'build', el = $('status');
  el.className = 'lcd ' + st;
  const tip = { belt: 'Drag to draw a belt. Click a belt to turn it.', arm: 'Click an empty cell to place an arm, then set its program.', split: 'Click a belt or empty cell to fit a splitter. Click it again to turn it.', sens: 'Click a belt, machine, table or cart to mount a sensor on it.', cam: 'Click a belt cell to mount a camera over it.', erase: 'Click or drag to remove things.', select: lv.free ? 'Drag anything to move it. Click a machine or arm to set it up.' : 'Click an arm to edit its program, or a belt to turn it.', feeder: 'Click a cell for the infeed. Draw a belt out of it to turn it.', crate: 'Click a cell for the crate. It can also be a kit tray or a cart.', press: 'Click a cell for the press.', jig: 'Click a cell for the jig. It joins two parts into one.', table: 'Click a cell for a table, where one arm can hand a part to another.', fence: 'Drag to put up a fence. Click a fence to remove it.' }[tool];
  const t = st === 'build' ? tip : st === 'fail' ? sim.msg : st === 'win' ? 'Order complete.' : playing ? 'Line running.' : 'Paused.';
  if (el.textContent !== t) el.textContent = t;
  $('run').textContent = playing ? 'Pause' : sim && st === 'run' ? 'Resume' : 'Run';
  $('run').classList.toggle('on', playing); $('reset').disabled = !sim; poke();
}
function live() { // the parts of the panel that change while running
  $('cost').textContent = cost(lay); $('time').textContent = sim ? sim.tick : 0;
  if (lv.free) { const n = sim ? sim.crates.reduce((a, c, i) => a + (lv.crates[i].want === 'bad' ? 0 : c.n), 0) : 0; $('made').textContent = n; $('rate').textContent = sim && sim.tick ? (n / sim.tick * 100).toFixed(1) : '0'; }
  status();
  const a = sim && sim.arms.find(a => a.k === sel);
  document.querySelectorAll('.steps li').forEach((li, i) => li.classList.toggle('now', !!a && a.pc === i));
}
function panels() {
  const b = S.best[S.level], keep = document.activeElement && document.activeElement.id;
  $('mode').textContent = lv.free ? 'Back to jobs' : 'Sandbox'; $('levels').className = lv.free ? 'box' : ''; $('app').classList.toggle('free', !!lv.free);
  if (!lv.free) $('levels').innerHTML = LEVELS.map((l, i) => { const m = marks(S.best[i], l.par), c = m.filter(Boolean).length; return `<button id="lv${i}" aria-current="${i === S.level}" aria-label="Level ${i + 1}, ${l.name}, ${c} of 3 checks passed" title="${l.name}">${i + 1}<i>${m.map(v => `<b class="${v ? 'on' : ''}"></b>`).join('')}</i></button>`; }).join('');
  if (!lv.free) LEVELS.forEach((_, i) => $('lv' + i).onclick = () => load(i));
  $('tools').innerHTML = TOOLS.filter(t => allowed(t[0])).map(([t, n]) => `<button id="t-${t}" aria-pressed="${t === tool}">${pics[t] ? `<img src="${pics[t]}" alt="">` : ICON[t]}<span>${n}</span>${PRICE[t] ? `<small>${PRICE[t]}</small>` : ''}</button>`).join('');
  TOOLS.forEach(([t]) => { if ($('t-' + t)) $('t-' + t).onclick = () => { tool = t; panels(); }; });
  $('undo').disabled = !undo.length; $('redo').disabled = !redo.length;
  document.querySelectorAll('[data-s]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.s === S.speed));
  $('snd').textContent = S.mute ? 'Sound off' : 'Sound on';
  const row = (n, id, t, v) => `<tr><th scope="row">${n}</th><td id="${id}"></td><td>${t}</td><td>${v || ''}</td></tr>`;
  if (lv.free) floorPlan(); else {
  $('job').innerHTML = `<div class="top"><span>Work order</span><span>Job ${S.level + 1} of ${LEVELS.length}</span></div><h2>${lv.name}</h2><p>${lv.brief}</p>
    <table><thead><tr><th></th><th>Now</th><th>Target</th><th>Best</th></tr></thead><tbody>${row('Cost', 'cost', lv.par.cost, b && b.cost)}${row('Ticks', 'time', lv.par.time, b && b.time)}</tbody></table>
    ${hint ? `<p class="tip">${lv.hint}</p>` : ''}<button id="hint" aria-expanded="${hint}">${hint ? 'Hide hint' : 'Show hint'}</button>`;
  $('hint').onclick = () => { hint = !hint; panels(); }; }
  armPanel(); live();
  if (keep && $(keep)) $(keep).focus({ preventScroll: true });
}
const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
const floorName = i => S.box.floors[i].lv.name || `Floor ${i + 1}`;
function floorPlan() { // the sandbox version of the work order
  const B = S.box;
  $('levels').innerHTML = B.floors.map((_, i) => `<button id="fl${i}" aria-current="${i === B.cur}" title="${esc(floorName(i))}"><span>${esc(floorName(i))}</span></button>`).join('');
  B.floors.forEach((_, i) => $('fl' + i).onclick = () => openFloor(i));
  $('job').innerHTML = `<div class="top"><span>Sandbox</span><span>Floor ${B.cur + 1} of 4</span></div>
    <input id="name" maxlength="28" aria-label="Floor name" placeholder="Name this floor" value="${esc(lv.name)}">
    <div class="cat" role="group" aria-label="Machines">${MAC.map(([t, n]) => `<button id="m-${t}" aria-pressed="${t === tool}"><img src="${pics[t]}" alt=""><span>${n}</span></button>`).join('')}</div>
    <table class="run"><thead><tr><th>Line cost</th><th>Ticks</th><th>Delivered</th><th title="Parts delivered per 100 ticks, not counting scrap">Per 100 ticks</th></tr></thead><tbody><tr><td id="cost"></td><td id="time"></td><td id="made"></td><td id="rate"></td></tr></tbody></table>
    <select id="from" aria-label="Fill this floor from"><option value="">Fill this floor from…</option><option value="x">Example: Inspect and press</option>${LEVELS.map((l, i) => `<option value="${i}">Job ${i + 1}: ${l.name}, as you built it</option>`).join('')}</select>
    <label class="tick"><input type="checkbox" id="crash" ${lv.clash ? 'checked' : ''}>Arms crash if they reach over the same cell</label>`;
  $('name').onchange = e => edit(() => lv.name = e.target.value.trim());
  $('name').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
  MAC.forEach(([t]) => $('m-' + t).onclick = () => { tool = t; sel = null; panels(); if (getComputedStyle($('app')).display !== 'grid') stage.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }); });
  $('from').onchange = e => { const v = e.target.value; if (v) edit(() => { sel = null; restore(v === 'x' ? exampleFloor() : { lv: asFloor(LEVELS[+v]), lay: copy(S.lays[+v]) }); }); };
  $('crash').onchange = e => edit(() => { lv.clash = e.target.checked; });
}
// Settings for the selected sandbox machine, on the same screen as the arm programs
const NAME = { ...PART, any: 'anything' };
function setup(el, k) {
  const f = fixed[k], m = machine(k), kind = m.cart ? 'cart' : m.order ? 'tray' : 'crate';
  const pick = (id, label, v, opts) => `<li><label for="${id}">${label}</label><select id="${id}">${opts.map(o => `<option value="${o[0]}" ${o[0] === String(v) ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></li>`;
  const parts = l => l.map(t => [t, NAME[t]]), ALL = Object.keys(PART);
  const num = (id, label, v, unit) => `<li><span>${label}</span><div class="num"><button id="${id}-" aria-label="${label}: less">−</button><b>${v} ${unit}</b><button id="${id}+" aria-label="${label}: more">+</button></div></li>`;
  const list = (l, max) => l.map((t, i) => pick('p' + i, i ? 'then' : f.t === 'feeder' ? 'Sends' : 'Takes', t, parts(ALL))).join('') + `<li class="more"><button id="p-" ${l.length < 2 ? 'disabled' : ''}>Remove last</button><button id="p+" ${l.length >= max ? 'disabled' : ''}>Add part</button></li>`;
  const title = { feeder: 'Infeed', press: 'Press', jig: 'Jig', table: 'Table', crate: { crate: 'Crate', tray: 'Kit tray', cart: 'Cart' }[kind] }[f.t];
  const body = {
    feeder: () => pick('dir', 'Faces', m.d, WAY.map((w, i) => [String(i), w])) + num('every', 'One every', m.every, 'ticks') + list(m.seq, 8),
    press: () => pick('takes', 'Takes', m.takes || 'blank', parts(['blank', 'hot'])) + num('ticks', 'Takes', m.ticks, 'ticks') + '<li><p>Makes a gear.</p></li>',
    jig: () => pick('n0', 'Joins', m.needs[0], parts(ALL.filter(t => t !== m.needs[1]))) + pick('n1', 'with', m.needs[1], parts(ALL.filter(t => t !== m.needs[0]))) + pick('makes', 'Makes', m.makes, parts(['unit', 'drive'])) + num('ticks', 'In', m.ticks, 'ticks'),
    table: () => '<li><p>Holds one part. Arms can place on it and pick from it.</p></li>',
    crate: () => pick('kind', 'Type', kind, [['crate', 'crate'], ['tray', 'kit tray'], ['cart', 'cart']]) + (m.order ? list(m.order, 3) : pick('want', 'Takes', m.want, parts(['any', ...ALL]))) + (m.cart ? num('batch', 'Leaves after', m.cart.batch, 'parts') + num('away', 'Away for', m.cart.away, 'ticks') : '')
  }[f.t]();
  el.innerHTML = `<h3><span>${title} settings</span></h3><div class="lcd"><ul class="set">${body}</ul></div><div class="row"><button id="rm">Remove ${title.toLowerCase()}</button></div>`;
  const on = (id, fn) => { if ($(id)) $(id).onchange = e => edit(() => fn(e.target.value)); };
  const step = (id, o, key, lo, hi) => { if ($(id + '-')) for (const s of [-1, 1]) { const b = $(id + (s < 0 ? '-' : '+')); b.disabled = s < 0 ? o[key] <= lo : o[key] >= hi; b.onclick = () => edit(() => o[key] = Math.min(hi, Math.max(lo, o[key] + s))); } };
  on('dir', v => m.d = +v); on('takes', v => m.takes = v); on('makes', v => m.makes = v); on('want', v => m.want = v);
  on('n0', v => m.needs[0] = v); on('n1', v => m.needs[1] = v);
  on('kind', v => { const w = m.want || m.order[0]; delete m.want; delete m.order; delete m.cart; if (v === 'tray') { m.order = w === 'any' ? ['red', 'blue'] : [w]; m.need = 8; } else { m.want = w; if (v === 'cart') m.cart = { batch: 3, away: 10 }; } });
  step('every', m, 'every', 1, 60); step('ticks', m, 'ticks', 1, 60);
  if (m.cart) { step('batch', m.cart, 'batch', 1, 8); step('away', m.cart, 'away', 1, 60); }
  const l = m.seq || m.order, size = () => { if (m.order) m.need = Math.floor(8 / l.length) * l.length; };
  if (l) {
    l.forEach((_, i) => on('p' + i, v => l[i] = v));
    $('p-').onclick = () => edit(() => { l.pop(); size(); }); $('p+').onclick = () => edit(() => { l.push(l[l.length - 1]); size(); });
  }
  $('rm').onclick = () => { const k = sel; if (edit(() => unplace(k))) snd.del(); };
}
function warnings(k, all) {
  const [x, y] = XY(k), out = [], prog = all.filter(s => s.a !== 'wait'), have = Object.values(lay.sens);
  for (const s of all) if (s.a === 'wait' && !have.includes(s.s)) out.push(`There is no sensor ${s.s} on the floor yet.`);
  const picks = prog.filter(s => s.a === 'pick').length;
  if (prog.some((s, i) => prog.length > 1 && s.a === prog[(i + 1) % prog.length].a) || prog.length === 1 || picks * 2 !== prog.length)
    if (prog.length) out.push('The arm holds one part, so picks and places must take turns.');
  for (const s of prog) {
    const n = K(x + DX[s.d], y + DY[s.d]), c = lay.cells[n], f = fixed[n];
    if (s.a === 'pick' && s.f !== 'any' && !lay.cams[n]) out.push(`Picking by type needs a camera over the cell ${ARROW[s.d]}.`);
    if (!(c && c.t !== 'arm') && !(f && f.t !== 'fence' && !(s.a === 'pick' && f.t === 'crate') && !(s.a === 'place' && f.t === 'feeder')))
      out.push(`Nothing to ${s.a === 'pick' ? 'pick from' : 'place onto'} at ${ARROW[s.d]} yet.`);
  }
  return [...new Set(out)];
}
const letters = () => { const l = Object.values(lay.sens).sort(); return l.length ? l : ['A']; };
function armPanel() {
  const el = $('arm'), c = sel && lay.cells[sel];
  el.hidden = !lv.tools.includes('arm'); $('side').classList.toggle('teach', !!c || !!(sel && machine(sel)));
  if (sel && machine(sel)) return setup(el, sel);
  if (!c) { el.innerHTML = `<h3>Teach pendant</h3><div class="lcd"><p>${lv.free ? 'Nothing selected. Click an arm or a machine to set it up.' : 'No arm selected. Click an arm to teach it.'}</p></div>`; return; }
  const no = Object.keys(lay.cells).filter(k => lay.cells[k].t === 'arm').sort().indexOf(sel) + 1;
  const types = ['any', ...new Set(lv.feeders.flatMap(f => f.seq))];
  if (lv.presses && lv.presses.length) types.push('gear');
  const waits = lv.tools.includes('sens');
  for (const j of lv.jigs || []) if (!types.includes(j.makes)) types.push(j.makes);
  el.innerHTML = `<h3><span>Teach pendant</span><span>Arm ${no}</span></h3><div class="lcd"><ol class="steps">${c.prog.map((s, i) => `<li><button id="u${i}" ${i ? '' : 'disabled'} title="Move this step up" aria-label="Step ${i + 1}. Move up">${i + 1}</button>
    <button id="a${i}" aria-label="Step ${i + 1}: ${s.a}. Change action">${s.a.toUpperCase()}</button>
    ${s.a === 'wait' ? `<button id="s${i}" class="dir" aria-label="Sensor ${s.s}. Change">${s.s}</button><button id="o${i}" aria-label="Until ${s.on ? 'on' : 'off'}. Change">is ${s.on ? 'on' : 'off'}</button>` : `<button id="d${i}" class="dir" aria-label="Direction ${WAY[s.d]}. Change">${ARROW[s.d]}</button>`}
    ${s.a === 'pick' ? `<button id="f${i}" aria-label="Part: ${s.f}. Change">${{ bad: 'cracked', unit: 'valve', drive: 'drive' }[s.f] || s.f}</button>` : s.a === 'wait' ? '' : '<span></span>'}
    <button id="x${i}" aria-label="Delete step ${i + 1}">✕</button></li>`).join('')}</ol>
    ${waits && c.prog.length > 1 ? '<p class="note">Tap a number to move it up.</p>' : ''}${warnings(sel, c.prog).map(w => `<p class="warn">${w}</p>`).join('')}</div>
    <div class="row"><button id="add">Add step</button>${waits ? '<button id="addw">Add wait</button>' : ''}<button id="rm">Remove arm</button></div>`;
  c.prog.forEach((s, i) => {
    $('u' + i).onclick = () => edit(() => c.prog.splice(i - 1, 0, c.prog.splice(i, 1)[0]));
    $('a' + i).onclick = () => edit(() => { s.a = s.a === 'pick' ? 'place' : s.a === 'place' && waits ? 'wait' : 'pick'; s.f = 'any'; if (s.a === 'wait') { s.s = s.s || letters()[0]; s.on = s.on !== false; } });
    if ($('s' + i)) $('s' + i).onclick = () => edit(() => { const l = letters(); s.s = l[(l.indexOf(s.s) + 1) % l.length]; });
    if ($('o' + i)) $('o' + i).onclick = () => edit(() => s.on = !s.on);
    if ($('d' + i)) $('d' + i).onclick = () => edit(() => s.d = (s.d + 1) % 4);
    if ($('f' + i)) $('f' + i).onclick = () => edit(() => s.f = types[(types.indexOf(s.f) + 1) % types.length]);
    $('x' + i).onclick = () => edit(() => c.prog.splice(i, 1));
  });
  $('add').disabled = c.prog.length >= 8;
  if ($('addw')) { $('addw').disabled = c.prog.length >= 8; $('addw').onclick = () => edit(() => c.prog.push({ a: 'wait', d: 1, f: 'any', s: letters()[0], on: true })); }
  $('add').onclick = () => edit(() => { const l = c.prog.filter(s => s.a !== 'wait').pop(), p = !l || l.a === 'place'; c.prog.push({ a: p ? 'pick' : 'place', d: p ? 3 : 1, f: 'any' }); });
  $('rm').onclick = () => wipe(sel);
}
function load(i) {
  S.box.on = false; shown = ''; S.level = i; lv = LEVELS[i]; lay = S.lays[i]; fixed = fixedAt(lv);
  undo = []; redo = []; sel = null; hint = false; tool = 'belt'; lastDir = 1;
  view.level(lv); built = ''; stop(); save(); panels();
}
function openFloor(i) {
  const f = S.box.floors[i]; S.box.on = true; S.box.cur = i; lv = f.lv; lay = f.lay;
  undo = []; redo = []; sel = null; tool = 'select'; lastDir = 1; shown = ''; refit(); stop(); save(); panels();
}
$('mode').onclick = () => lv.free ? load(S.level) : openFloor(S.box.cur);
$('run').onclick = toggle;
$('step').onclick = () => { if (!sim && !ready()) return; playing = false; if (!sim || sim.state !== 'run') begin(); advance(); };
$('reset').onclick = () => { stop(); live(); };
$('undo').onclick = () => travel(undo, redo);
$('redo').onclick = () => travel(redo, undo);
$('clear').onclick = () => edit(() => { if (lv.free) restore({ lv: { ...emptyFloor(), name: lv.name }, lay: bare().lay }); else restore(fresh(S.level)); });
$('snd').onclick = () => { S.mute = !S.mute; save(); panels(); };
document.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { S.speed = +b.dataset.s; save(); panels(); });

// ---------- each frame ----------
function render() {
  const key = (lv.free ? 'f' + S.box.cur : S.level) + JSON.stringify(lay);
  if (key !== built) { built = key; view.layout(lay); }
  const st = sim ? sim.state : 'build', tg = {};
  if (sel && lay.cells[sel]) { const [x, y] = XY(sel); lay.cells[sel].prog.forEach((p, i) => { if (p.a === 'wait') return; const n = K(x + DX[p.d], y + DY[p.d]); (tg[n] = tg[n] || []).push(`${i + 1} ${p.a}`); }); }
  view.show({
    sim, phase, pops, clock, sel, targets: Object.keys(tg), hover: playing ? null : hover,
    cursor: cursor.show && document.activeElement === cv ? K(cursor.x, cursor.y) : null,
    bad: st === 'fail' ? sim.at : null, lamp: st === 'fail' ? 'red' : playing || st === 'win' ? 'green' : 'yellow', shake: trauma ** 2 * .09
  });
  let html = Object.keys(tg).map(n => { const [x, y] = view.screen(n, .36, .4); return `<span style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px">${tg[n].join(', ')}</span>`; }).join('');
  if (sim) (lv.presses || []).forEach((p, i) => { if (sim.isDown(i)) { const [x, y] = view.screen(K(p.x, p.y), 1.5, -.3); html += `<span class="down" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px">Out of order, ${p.down[1] - sim.tick} ticks</span>`; } });
  for (const k in lay.sens) { const [x, y] = view.screen(k, .62, .3), on = sim ? sim.occupied(k) : fixed[k] && fixed[k].t === 'crate'; html += `<span class="eye${on ? ' on' : ''}" style="left:${(x - .47 * (view.screen(k, .62, .3)[0] - view.screen(K(XY(k)[0] - 1, XY(k)[1]), .62, .3)[0])).toFixed(1)}px;top:${(y - 14).toFixed(1)}px">${lay.sens[k]}</span>`; }
  if (html !== render.html) $('tags').innerHTML = render.html = html;
}
function fit() {
  const over = getComputedStyle($("app")).display === "grid"; // wide layout: papers lie over the floor
  view.resize(stage.clientWidth, stage.clientHeight, over ? 350 : 0); poke();
}
const watch = new ResizeObserver(fit); watch.observe(stage);
let prev = 0;
function frame(now) {
  const dt = Math.min(.5, (now - prev) / 1000 || 0); prev = now; clock += dt;
  let go = sim ? dt * 3 * S.speed : 0; // in ticks, so the line keeps its pace when frames are slow
  while (go > 0) {
    const n = Math.min(go, 1 - phase); phase += n; go -= n;
    if (phase < 1 - 1e-6) break;
    phase = 1; if (!playing) break;
    advance();
  }
  trauma = Math.max(0, trauma - dt * 2);
  for (const k in pops) if ((pops[k] -= dt * 6) <= 0) delete pops[k];
  // Draw only when something moves, so an idle floor costs no battery
  if (playing || (sim && phase < 1) || trauma > 0 || Object.keys(pops).length) dirty = 3;
  if (dirty > 0) { dirty--; render(); }
  requestAnimationFrame(frame);
}
function start(data) {
  let kept = null; try { kept = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
  adopt(data && data.lays ? data : kept);
  if (S.box.on) openFloor(S.box.cur); else load(S.level); fit(); requestAnimationFrame(frame);
}
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => S);
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
}
