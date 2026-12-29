// Robot Cell: levels and simulation. No drawing here, so it also runs in Node for tests.
// Directions: 0 up, 1 right, 2 down, 3 left.
(function (root) {
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  const W = 10, H = 6;
  const PRICE = { belt: 10, arm: 200, cam: 120, split: 50, sens: 40 };
  const PART = { red: 'red puck', blue: 'blue block', blank: 'blank', gear: 'gear', bad: 'cracked blank', unit: 'valve', drive: 'drive unit', hot: 'hot billet' };
  const K = (x, y) => x + ',' + y;
  const XY = k => k.split(',').map(Number);

  const row = (x0, x1, y, d) => {
    const o = {};
    for (let x = x0; x <= x1; x++) o[K(x, y)] = { t: 'belt', d };
    return o;
  };

  const LEVELS = [
    {
      name: 'First shift',
      brief: 'Someone took two pieces out of this conveyor. Draw the missing belts so the red pucks reach the crate, then press Run.',
      hint: 'Pick the Belt tool and drag from left to right across the gap.',
      tools: ['belt'],
      feeders: [{ x: 0, y: 2, d: 1, seq: ['red'], every: 3 }],
      crates: [{ x: 9, y: 2, want: 'red', need: 4 }],
      start: { ...row(1, 3, 2, 1), ...row(6, 8, 2, 1) },
      par: { cost: 80, time: 22 }
    },
    {
      name: 'Over the fence',
      brief: 'Belts cannot cross the safety fence, but an arm can reach over it. The yellow base plate in the fence only takes an arm.',
      hint: 'End a belt right beside the base plate, put an arm on the plate, and start a second belt on the other side. A new arm already picks from its left and places to its right.',
      tools: ['belt', 'arm'],
      feeders: [{ x: 0, y: 4, d: 1, seq: ['blue'], every: 3 }],
      crates: [{ x: 9, y: 1, want: 'blue', need: 5 }],
      fence: [[5, 0], [5, 1], [5, 3], [5, 4], [5, 5]],
      pads: [[5, 2]],
      start: { ...row(1, 2, 4, 1) },
      par: { cost: 300, time: 48 }
    },
    {
      name: 'Colour sort',
      brief: 'Red and blue arrive mixed on one belt. Arms are blind on their own: to pick by colour, the arm needs a camera over the cell it picks from.',
      hint: 'Run one belt straight to the blue crate. Put an arm between that belt and the red crate, a camera on the belt cell under the arm, and set the arm to pick red only.',
      tools: ['belt', 'arm', 'cam'],
      feeders: [{ x: 0, y: 3, d: 1, seq: ['red', 'blue', 'blue', 'red', 'blue'], every: 4 }],
      crates: [{ x: 5, y: 1, want: 'red', need: 4 }, { x: 9, y: 3, want: 'blue', need: 6 }],
      start: {},
      par: { cost: 400, time: 52 }
    },
    {
      name: 'Press shop',
      brief: 'Blanks have to be stamped into gears. A belt or an arm can load a press, but only an arm can unload it. Each press takes 9 ticks, so think about whether one is enough.',
      hint: 'Cheap: run a belt into one press and unload it with one arm. Fast: feed both presses. When one press is busy, an arm can take blanks from the queue to the other.',
      tools: ['belt', 'arm', 'cam'],
      feeders: [{ x: 0, y: 2, d: 1, seq: ['blank'], every: 3 }],
      crates: [{ x: 9, y: 2, want: 'gear', need: 6 }],
      presses: [{ x: 5, y: 1, ticks: 9 }, { x: 5, y: 4, ticks: 9 }],
      start: { ...row(1, 2, 2, 1) },
      par: { cost: 300, time: 50 }
    },
    {
      name: 'Kitting',
      brief: 'The kit tray must be filled in strict order: red, blue, red, blue. The parts arrive two reds, then two blues. One wrong part and the line stops.',
      hint: 'Parts you do not need yet must not block the ones you do. Try a belt that runs in a closed loop past the arm, so every part comes round again. Two picks with cameras can alternate red and blue.',
      tools: ['belt', 'arm', 'cam'],
      feeders: [{ x: 0, y: 3, d: 1, seq: ['red', 'red', 'blue', 'blue'], every: 3 }],
      crates: [{ x: 9, y: 2, order: ['red', 'blue'], need: 8 }],
      start: {},
      par: { cost: 460, time: 60 }
    },
    {
      name: 'Reject station',
      brief: 'The foundry is sending cracked blanks. Cracked ones go in the red scrap bin, good ones in the crate. Two cracked parts can arrive back to back, faster than one arm can turn round.',
      hint: 'An arm that turns a quarter instead of a half is quicker, but still not quick enough alone. Bend the belt beside the scrap bin: two arms can then reach the same corner cell and share one camera.',
      tools: ['belt', 'arm', 'cam'],
      feeders: [{ x: 0, y: 2, d: 1, seq: ['blank', 'bad', 'bad', 'blank', 'blank'], every: 3 }],
      crates: [{ x: 6, y: 1, want: 'bad', need: 4 }, { x: 9, y: 3, want: 'blank', need: 6 }],
      start: { ...row(1, 2, 2, 1) },
      par: { cost: 620, time: 45 }
    },
    {
      name: 'Assembly',
      brief: 'The assembly jig bolts a red puck onto a blue block to make a valve. It holds one of each, works for 5 ticks, then waits for an arm to take the valve out.',
      hint: 'Belts can load the jig from any side. Bring the two parts in from different sides and keep one side free for the arm that unloads it.',
      tools: ['belt', 'arm', 'cam'],
      feeders: [{ x: 0, y: 1, d: 1, seq: ['red'], every: 4 }, { x: 0, y: 4, d: 1, seq: ['blue'], every: 4 }],
      crates: [{ x: 9, y: 2, want: 'unit', need: 5 }],
      jigs: [{ x: 5, y: 2, needs: ['red', 'blue'], makes: 'unit', ticks: 5 }],
      start: { ...row(1, 2, 1, 1), ...row(1, 2, 4, 1) },
      par: { cost: 330, time: 55 }
    },
    {
      name: 'Share it out',
      brief: 'One busy belt has to fill three crates. The splitter is new: it sends parts left, ahead and right in turn, and skips any way that is blocked or has no belt.',
      hint: 'A splitter is fed from behind. Run the belt into it, then start one belt on each of its other three sides.',
      tools: ['belt', 'arm', 'cam', 'split'],
      feeders: [{ x: 0, y: 2, d: 1, seq: ['blue'], every: 2 }],
      crates: [{ x: 8, y: 0, want: 'blue', need: 4 }, { x: 9, y: 2, want: 'blue', need: 4 }, { x: 8, y: 5, want: 'blue', need: 4 }],
      start: { ...row(1, 2, 2, 1) },
      par: { cost: 180, time: 36 }
    },
    {
      name: 'Breakdown',
      brief: 'The upper press is due to fail: it stops at tick 25 and maintenance needs until tick 70. Get eight gears out anyway. A press takes 9 ticks, and blanks arrive every 4.',
      hint: 'A splitter skips a blocked way by itself, so it keeps feeding the good press while the other one is down, and shares again after the repair.',
      tools: ['belt', 'arm', 'cam', 'split'],
      feeders: [{ x: 0, y: 2, d: 1, seq: ['blank'], every: 4 }],
      crates: [{ x: 9, y: 2, want: 'gear', need: 8 }],
      presses: [{ x: 5, y: 1, ticks: 9, down: [25, 70] }, { x: 5, y: 4, ticks: 9 }],
      start: { ...row(1, 2, 2, 1) },
      par: { cost: 320, time: 80 }
    },
    {
      name: 'The full line',
      brief: 'Everything at once. Scrap the cracked blanks, press the good ones into gears, and have the jig bolt each gear to a blue block. Six drive units, and three cracked blanks in the bin.',
      hint: 'Work backwards from the crate: an arm unloads the jig, the jig needs a gear and a block, and the gear needs an arm to take it out of the press. Do the sorting first, before the press.',
      tools: ['belt', 'arm', 'cam', 'split'],
      feeders: [{ x: 0, y: 1, d: 1, seq: ['blank', 'bad', 'blank', 'blank', 'bad'], every: 5 }, { x: 0, y: 5, d: 1, seq: ['blue'], every: 5 }],
      crates: [{ x: 2, y: 3, want: 'bad', need: 3 }, { x: 9, y: 3, want: 'drive', need: 6 }],
      presses: [{ x: 5, y: 1, ticks: 6 }],
      jigs: [{ x: 6, y: 3, needs: ['gear', 'blue'], makes: 'drive', ticks: 5 }],
      start: {},
      par: { cost: 850, time: 85 }
    },
    {
      name: 'Cart at the dock',
      brief: 'Instead of a crate, a cart collects the pucks. It leaves with every third puck and takes 10 ticks to come back. Anything placed while it is away lands on the floor. A sensor can tell the arm whether the cart is there.',
      hint: 'Mount a sensor on the cart. It gets a letter, A. Then teach the arm three steps: PICK, WAIT until A is on, PLACE.',
      tools: ['belt', 'arm', 'sens'],
      feeders: [{ x: 0, y: 2, d: 1, seq: ['red'], every: 3 }],
      crates: [{ x: 9, y: 2, want: 'red', need: 9, cart: { batch: 3, away: 10 } }],
      start: { ...row(1, 3, 2, 1) },
      par: { cost: 310, time: 84 }
    },
    {
      name: 'Hot forging',
      brief: 'Billets stay hot inside the furnace, but once one leaves it has 8 ticks to get into the press. The press needs 8 ticks for each gear, so do not take a billet out until the press is empty.',
      hint: 'Put the loading arm right at the furnace door, so billets cannot roll out on their own. With a sensor on the press, start its program with WAIT until A is off.',
      tools: ['belt', 'arm', 'sens'],
      feeders: [{ x: 1, y: 2, d: 1, seq: ['hot'], every: 3 }],
      crates: [{ x: 9, y: 4, want: 'gear', need: 5 }],
      presses: [{ x: 5, y: 2, ticks: 8, takes: 'hot' }],
      hot: 8,
      start: {},
      par: { cost: 500, time: 85 }
    },
    {
      name: 'Handover',
      brief: 'Two arms pass blocks across a table between two fences. They are too close together: if both reach over the same cell at once, they crash. An arm whose first step is WAIT parks facing its last step.',
      hint: 'One sensor on the table can guide both arms. The first arm places only when the table is clear. The second reaches in only when a block is lying there, so its program starts with WAIT.',
      tools: ['belt', 'arm', 'sens'],
      feeders: [{ x: 0, y: 3, d: 1, seq: ['blue'], every: 3 }],
      crates: [{ x: 9, y: 3, want: 'blue', need: 6 }],
      fence: [[4, 0], [4, 1], [4, 3], [4, 4], [4, 5], [6, 0], [6, 1], [6, 3], [6, 4], [6, 5]],
      pads: [[4, 2], [6, 2]],
      tables: [{ x: 5, y: 2 }],
      clash: true,
      start: { ...row(1, 2, 3, 1) },
      par: { cost: 510, time: 66 }
    },
    {
      name: 'Night shift',
      brief: 'Nobody is on site tonight. Forge hot billets within 8 ticks, bolt each gear to a blue block, and load six drive units on the cart. It leaves with every second unit and is away for 20 ticks.',
      hint: 'You need two sensors: one on the press for the furnace arm, one on the cart for the last arm. Build and test the furnace end first, then the jig, then the cart.',
      tools: ['belt', 'arm', 'sens', 'split'],
      feeders: [{ x: 0, y: 1, d: 1, seq: ['hot'], every: 3 }, { x: 0, y: 5, d: 1, seq: ['blue'], every: 5 }],
      crates: [{ x: 9, y: 3, want: 'drive', need: 6, cart: { batch: 2, away: 20 } }],
      presses: [{ x: 4, y: 1, ticks: 8, takes: 'hot' }],
      jigs: [{ x: 7, y: 3, needs: ['gear', 'blue'], makes: 'drive', ticks: 5 }],
      hot: 8,
      start: {},
      par: { cost: 810, time: 110 }
    }
  ];

  // Sandbox floors: the same level format, marked free, so there is no order to finish
  const emptyFloor = () => ({ free: true, name: '', tools: ['belt', 'arm', 'cam', 'split', 'sens'], feeders: [], crates: [], presses: [], jigs: [], tables: [], fence: [], pads: [], hot: 8 });
  const exampleFloor = () => ({
    lv: {
      ...emptyFloor(), name: 'Inspect and press',
      feeders: [{ x: 0, y: 2, d: 1, seq: ['blank', 'blank', 'bad', 'blank'], every: 4 }],
      crates: [{ x: 2, y: 4, want: 'bad' }, { x: 9, y: 2, want: 'gear' }], presses: [{ x: 5, y: 2, ticks: 4 }]
    },
    lay: {
      cells: { ...row(1, 4, 2, 1), ...row(7, 8, 2, 1), '2,3': { t: 'arm', prog: [{ a: 'pick', d: 0, f: 'bad' }, { a: 'place', d: 2, f: 'any' }] }, '6,2': { t: 'arm', prog: [{ a: 'pick', d: 3, f: 'any' }, { a: 'place', d: 1, f: 'any' }] } },
      cams: { '2,2': 1 }, sens: {}
    }
  });
  // Any job can be copied to a sandbox floor
  const asFloor = lv => { const c = JSON.parse(JSON.stringify(lv)); c.pads = []; (c.presses || []).forEach(p => delete p.down); ['brief', 'hint', 'par', 'start'].forEach(n => delete c[n]); return { ...emptyFloor(), ...c, tools: emptyFloor().tools, name: lv.name, hot: 8 }; };

  function fixedAt(lv) {
    const m = {};
    (lv.feeders || []).forEach((f, i) => m[K(f.x, f.y)] = { t: 'feeder', i, d: f.d });
    (lv.crates || []).forEach((c, i) => m[K(c.x, c.y)] = { t: 'crate', i });
    (lv.presses || []).forEach((p, i) => m[K(p.x, p.y)] = { t: 'press', i });
    (lv.jigs || []).forEach((p, i) => m[K(p.x, p.y)] = { t: 'jig', i });
    (lv.tables || []).forEach((p, i) => m[K(p.x, p.y)] = { t: 'table', i });
    (lv.fence || []).forEach(([x, y]) => m[K(x, y)] = { t: 'fence' });
    return m;
  }
  const isPad = (lv, k) => (lv.pads || []).some(([x, y]) => K(x, y) === k);
  function canBuild(lv, k, what) {
    const [x, y] = XY(k);
    if (x < 0 || y < 0 || x >= W || y >= H || fixedAt(lv)[k]) return false;
    return what === 'arm' || !isPad(lv, k);
  }
  // Sensors read belts, machines, tables and carts
  function canSense(lv, lay, k) {
    const c = lay.cells[k], f = fixedAt(lv)[k];
    return !!(c && c.t !== 'arm') || !!f && (f.t === 'press' || f.t === 'jig' || f.t === 'table' || f.t === 'feeder' || (f.t === 'crate' && !!lv.crates[f.i].cart));
  }
  function cost(lay) {
    let c = Object.keys(lay.cams).length * PRICE.cam;
    c += Object.keys(lay.sens || {}).length * PRICE.sens;
    for (const k in lay.cells) c += PRICE[lay.cells[k].t];
    return c;
  }

  // An arm starts over its first step. If that is a WAIT, it parks where its last move ends.
  const parkDir = prog => { const m = prog.filter(s => s.a !== 'wait'); return m.length ? (prog[0].a === 'wait' ? m[m.length - 1] : m[0]).d : 0; };

  class Sim {
    constructor(lv, lay) {
      this.lv = lv; this.cells = lay.cells; this.cams = lay.cams; this.sens = lay.sens || {};
      this.fixed = fixedAt(lv);
      this.tick = 0; this.uid = 0; this.items = {}; this.ghosts = []; this.events = [];
      this.feeders = lv.feeders.map(() => ({ n: 0, next: 1 }));
      this.crates = lv.crates.map(() => ({ n: 0, load: 0, here: true, gone: 0, back: 0, box: [] }));
      this.presses = (lv.presses || []).map(() => ({ type: null, left: 0 }));
      this.jigs = (lv.jigs || []).map(() => ({ have: [], left: 0, out: null }));
      this.turn = {}; // splitters: which way each one tries first, and the way it last sent a part
      this.arms = Object.keys(lay.cells).filter(k => lay.cells[k].t === 'arm').sort().map((k, i) => {
        const [x, y] = XY(k), prog = lay.cells[k].prog, a = parkDir(prog);
        return { k, x, y, no: i + 1, prog, pc: 0, a, pa: a, held: null, why: '' };
      });
      this.state = 'run'; this.msg = ''; this.at = null;
      this.idle = 0; this.last = 0;
    }
    fail(msg, k) { if (this.state === 'run') { this.state = 'fail'; this.msg = msg; this.at = k; } }

    isDown(i) { const d = this.lv.presses[i].down; return !!d && this.tick >= d[0] && this.tick < d[1]; }
    // Is there room in this crate or machine right now? A wrong part counts as room: it goes in and faults.
    room(k, type) {
      const f = this.fixed[k]; if (!f) return false;
      if (f.t === 'crate') return true;
      if (f.t === 'press') return !this.presses[f.i].type && !this.isDown(f.i);
      if (f.t === 'jig') { const j = this.jigs[f.i]; return !j.left && !j.out && !j.have.includes(type); }
      return false;
    }
    // Hand a part to a crate or machine. The caller has checked that there is room.
    give(k, type) {
      const f = this.fixed[k];
      if (f.t === 'crate') {
        const c = this.lv.crates[f.i], s = this.crates[f.i];
        const want = c.order ? c.order[s.n % c.order.length] : c.want;
        if (want !== 'any' && type !== want) {
          this.fail(c.order ? `The tray needed a ${PART[want]} next, but got a ${PART[type]}.`
            : `A ${PART[type]} went into the ${want === 'bad' ? 'scrap bin' : PART[want] + ' crate'}.`, k);
          return;
        }
        if (!s.here) { this.fail(`The cart was away, so a ${PART[type]} fell on the floor.`, k); return; }
        if (c.cart && ++s.load === c.cart.batch) { s.here = false; s.gone = this.tick; s.back = this.tick + c.cart.away; }
        if (s.box.length < 8) s.box.push(type);
        s.n++; if (s.n <= c.need) this.last = this.tick; this.events.push({ e: 'deliver', k, type });
      } else if (f.t === 'jig') {
        const p = this.lv.jigs[f.i], j = this.jigs[f.i];
        if (!p.needs.includes(type)) { this.fail(`A ${PART[type]} was loaded into the jig. It takes a ${p.needs.map(n => PART[n]).join(' and a ')}.`, k); return; }
        j.have.push(type); if (j.have.length === p.needs.length) j.left = p.ticks;
      } else {
        const takes = this.lv.presses[f.i].takes || 'blank';
        if (type !== takes) { this.fail(`A ${PART[type]} was loaded into the press. It only takes ${PART[takes]}s.`, k); return; }
        const p = this.presses[f.i]; p.type = 'blank'; p.raw = type; p.left = this.lv.presses[f.i].ticks;
      }
    }

    // What a sensor on this cell sees: a part, or for a cart, the cart itself
    occupied(k) {
      const f = this.fixed[k];
      if (this.items[k]) return true;
      if (!f) return false;
      if (f.t === 'press') return !!this.presses[f.i].type;
      if (f.t === 'jig') { const j = this.jigs[f.i]; return !!j.out || j.have.length > 0; }
      return f.t === 'crate' && this.crates[f.i].here;
    }

    step() {
      if (this.state !== 'run') return;
      this.tick++; this.events = []; this.ghosts = [];
      let busy = false;
      for (const c of this.crates) if (!c.here) { busy = true; if (this.tick >= c.back) { c.here = true; c.load = 0; c.box = []; } }
      for (const k in this.items) this.items[k].from = k;
      for (const a of this.arms) { a.pa = a.a; a.act = null; }

      // 1. Belts. Straight traffic beats a side merge; a full closed loop still turns.
      const enters = (n, d, type) => { // can a part heading in direction d go into cell n at all?
        const c = this.cells[n];
        if (c && c.t === 'belt') return (c.d + 2) % 4 !== d;
        if (c && c.t === 'split') return c.d === d;
        return this.room(n, type);
      };
      const go = {}; // the way each part wants to leave its cell
      for (const k in this.items) {
        const c = this.cells[k] || this.fixed[k], [x, y] = XY(k); go[k] = -1;
        if (!c) continue;
        if (c.t !== 'split') { go[k] = c.d; continue; }
        const st = this.turn[k] = this.turn[k] || { n: 0, d: c.d };
        const ways = [0, 1, 2].map(i => (st.n + i) % 3).filter(i => { const d = (c.d + 3 + i) % 4; return enters(K(x + DX[d], y + DY[d]), d, this.items[k].type); });
        const free = ways.filter(i => { const d = (c.d + 3 + i) % 4; return !this.items[K(x + DX[d], y + DY[d])]; });
        if (ways.length) go[k] = (c.d + 3 + (free.length ? free[0] : ways[0])) % 4;
      }
      const next = k => { const d = go[k]; if (!(d >= 0)) return null; const [x, y] = XY(k); return K(x + DX[d], y + DY[d]); };
      const win = {};
      for (const k of Object.keys(this.items).sort()) {
        const n = next(k), c = n && this.cells[n];
        if (n && enters(n, go[k], this.items[k].type) && (!win[n] || (c && c.d === go[k]))) win[n] = k;
      }
      const memo = {};
      const can = k => {
        if (k in memo) return memo[k];
        const n = next(k);
        if (!n || win[n] !== k) return memo[k] = false;
        if (!this.items[n]) return memo[k] = true;
        memo[k] = true; // reached again only through a closed loop
        return memo[k] = can(n);
      };
      const movers = Object.keys(this.items).filter(can);
      const lifted = movers.map(k => [k, next(k), this.items[k]]);
      for (const k of movers) delete this.items[k];
      for (const [k, n, it] of lifted) {
        busy = true;
        if (this.turn[k] && this.cells[k] && this.cells[k].t === 'split') { this.turn[k].d = go[k]; this.turn[k].n = (go[k] - this.cells[k].d + 1 + 4) % 4 + 1; }
        if (this.fixed[n]) { this.ghosts.push({ type: it.type, from: k, to: n }); this.give(n, it.type); }
        else this.items[n] = it;
      }

      // 2. Feeders
      this.lv.feeders.forEach((f, i) => {
        const s = this.feeders[i], k = K(f.x, f.y);
        if (this.items[k]) return;
        busy = true;
        if (this.tick >= s.next) {
          this.items[k] = { id: ++this.uid, type: f.seq[s.n % f.seq.length], from: k, born: this.tick };
          s.n++; s.next = this.tick + f.every;
        }
      });

      // 3. Arms: one quarter turn, one pick or one place per tick
      const lit = {}; // every arm sees the same sensor picture this tick
      for (const k in this.sens) lit[this.sens[k]] = this.occupied(k);
      for (const a of this.arms) {
        a.why = '';
        if (!a.prog.length) { a.why = 'has no program'; continue; }
        const st = a.prog[a.pc];
        if (st.a === 'wait') {
          if (!(st.s in lit)) a.why = `is told to wait for sensor ${st.s}, but there is no sensor ${st.s}`;
          else if (lit[st.s] === st.on) { a.pc = (a.pc + 1) % a.prog.length; busy = busy || a.prog.some(p => p.a !== 'wait'); }
          else a.why = `is waiting for sensor ${st.s} to switch ${st.on ? 'on' : 'off'}`;
          continue;
        }
        const turn = ((st.d - a.a) % 4 + 4) % 4;
        if (turn) { a.a += turn === 3 ? -1 : 1; busy = true; continue; }
        const k = K(a.x + DX[st.d], a.y + DY[st.d]), it = this.items[k], f = this.fixed[k], c = this.cells[k];
        let done = false;
        if (st.a === 'pick') {
          if (a.held) a.why = 'is told to pick, but is already holding a part';
          else if (st.f !== 'any' && !this.cams[k]) a.why = `cannot see colour: no camera over the cell it picks from`;
          else if (it && (st.f === 'any' || st.f === it.type)) { a.held = it.type; a.age = it.age || 0; a.from = it.from; delete this.items[k]; done = true; }
          else if (f && f.t === 'press' && this.presses[f.i].type === 'gear') { a.held = 'gear'; a.from = k; this.presses[f.i].type = null; done = true; }
          else if (f && f.t === 'jig' && this.jigs[f.i].out) { a.held = this.jigs[f.i].out; a.from = k; this.jigs[f.i].out = null; done = true; }
          else a.why = 'is waiting for a part to pick';
        } else {
          if (!a.held) a.why = 'is told to place, but is holding nothing';
          else if (c && (c.t === 'belt' || c.t === 'split') || f && f.t === 'table') {
            if (!it) { this.items[k] = { id: ++this.uid, type: a.held, from: k, age: a.age }; done = true; } else a.why = `is waiting for a free spot on the ${c ? 'belt' : 'table'}`;
          } else if (f && f.t === 'crate') { this.give(k, a.held); done = true; }
          else if (f && (f.t === 'press' || f.t === 'jig')) { if (this.room(k, a.held)) { this.give(k, a.held); done = true; } else a.why = f.t === 'jig' ? 'is waiting for room in the jig' : 'is waiting for the press to be ready'; }
          else a.why = 'has nowhere to put its part';
          if (done) { a.gave = a.held; a.held = null; }
        }
        if (done) { a.act = st.a; a.pc = (a.pc + 1) % a.prog.length; busy = true; this.events.push({ e: st.a, k }); }
      }

      // Hot parts cool from the moment they leave the furnace; crowded arms can crash
      if (this.lv.hot) {
        const cold = k => this.fail('A billet went cold before it reached the press.', k);
        for (const k in this.items) { const it = this.items[k]; if (it.type === 'hot' && !(this.fixed[k] && this.fixed[k].t === 'feeder')) { it.age = (it.age || 0) + 1; if (it.age > this.lv.hot) cold(k); } }
        for (const a of this.arms) if (a.held === 'hot' && ++a.age > this.lv.hot) cold(a.k);
      }
      if (this.lv.clash) {
        const over = {};
        for (const a of this.arms) if (a.prog.length) { const d = (a.a % 4 + 4) % 4, k = K(a.x + DX[d], a.y + DY[d]); if (over[k]) this.fail(`Arm ${over[k]} and arm ${a.no} reached over the same cell and crashed.`, k); over[k] = a.no; }
      }

      // 4. Presses
      this.presses.forEach((p, i) => {
        if (this.isDown(i)) { busy = true; return; } // under repair: whatever is inside waits
        if (p.type === 'blank') {
          busy = true;
          if (--p.left <= 0) { p.type = 'gear'; const q = this.lv.presses[i]; this.events.push({ e: 'press', k: K(q.x, q.y) }); }
        }
      });

      this.jigs.forEach((j, i) => {
        if (!j.left) return;
        busy = true;
        if (--j.left <= 0) { const q = this.lv.jigs[i]; j.have = []; j.out = q.makes; this.events.push({ e: 'press', k: K(q.x, q.y) }); }
      });

      if (this.state !== 'run') return;
      if (!this.lv.free && this.lv.crates.every((c, i) => this.crates[i].n >= c.need)) { this.state = 'win'; return; }
      this.idle = busy ? 0 : this.idle + 1;
      if (this.idle >= 2 || (!this.lv.free && this.tick - this.last > 150)) {
        const a = this.arms.find(a => a.why && !/waiting for a part/.test(a.why)) || this.arms.find(a => a.why);
        this.fail((this.idle ? 'The line has stalled. ' : 'No open order has received a part for a long time. ') +
          (a ? `Arm ${a.no} ${a.why}.` : this.idle ? 'Parts have nowhere to go: check where the belt ends.' : 'Some crates are still waiting for parts.'), a && a.k);
      }
    }
  }

  const api = { DX, DY, W, H, PRICE, PART, K, XY, LEVELS, Sim, fixedAt, isPad, canSense, canBuild, cost, row, parkDir, emptyFloor, exampleFloor, asFloor };
  if (typeof module !== 'undefined') module.exports = api; else root.RC = api;
})(this);
