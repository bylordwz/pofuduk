// Windows: the pets (unmanaged, never take focus), chat, settings and the drop-down banner.
// Also moves each pet: drag, gravity drop, walking, and window-edge seating/climbing.
const { BrowserWindow, screen, nativeTheme } = require('electron');
const path = require('path');
const { IS_LINUX, IS_WIN, IS_MAC } = require('./platform');
const { PopupMenu } = require('./menu');
const { Desk } = require('./desk');
const { X11Input, xidOf, SK_BOUNDING, SK_INPUT } = require('./x11input');
const { seatsFrom, seatAt, seatCrossed, displayAt } = require('./desk/seats');

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SEAT_CHECK_MS = 1500;
// Climbing onto a high window: the jump falls short, the paws catch the edge and the pet hangs
// there, scrambling, then pulls itself up (now and then it slips and drops). HANG_DROP: how far
// below its sitting place the body hangs, at scale 1: the raised paws (short arms: they reach the
// chin) are then on the edge, the head peeking over it.
const CLIMB_CHANCE = 0.7, SLIP_CHANCE = 0.18, HANG_DROP = 100, PULL_MS = 750;
const CLIMB_TEST = process.env.POFUDUK_CLIMB || '';   // tests only: 'climb' always climbs, 'slip' always slips

const PRELOAD = path.join(__dirname, '..', 'preload', 'preload.js');
const URL = (p) => `app://pofuduk/ui/${p}`;
// The pet window is a transparent stage: the character is drawn in a fixed "body" rect
// (BODY_W x BODY_H) and the margins around it hold the speech bubble and particles, so
// nothing gets clipped while the drawing cost stays that of the body. The body's lower
// GROUND px hang below the ground line, so paws, props and dangling legs are not cut off.
// Keep these in sync with src/renderer/pet/main.js.
const BODY_W = 310, BODY_H = 380, PAD_X = 100, PAD_T = 70, GROUND = 46;
const CHARACTER_IDS = ['panda', 'gorilla', 'eagle', 'cow', 'seal'];

function secureWebPrefs(extra = {}) {
  return { preload: PRELOAD, contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, spellcheck: false, ...extra };
}

// Frameless windows with a drawn shadow need transparency. Windows does not resize transparent
// windows reliably, so there they are opaque (the page drops its shadow margin, see theme.css).
function frameOpts() {
  if (!IS_WIN) return { transparent: true, backgroundColor: '#00000000' };
  return { transparent: false, backgroundColor: nativeTheme.shouldUseDarkColors ? '#1c1b21' : '#fffaf3', roundedCorners: true };
}

function lockDown(win) {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://pofuduk/')) e.preventDefault(); });
}

class PetWindow {
  constructor({ id, windows, settings, desk, onReady }) {
    this.id = id;
    this.windows = windows;
    this.settings = settings;
    this.desk = desk;
    this.onReady = onReady;
    this.win = null;
    this.drag = null; this.walk = null; this.fall = null; this.leap = null; this.flight = null;
    this.seat = null; this.seatTimer = null; this.seatChecking = false;
    this.petInteractive = false;
    this.inputRects = null; this.inputTimer = null; this.inputCheck = null;
    this._viewKey = '';
  }

  charCfg() { return this.settings.get().characters?.[this.id] || {}; }

  layout(k) {
    const raw = k ?? this.charCfg().scale ?? this.settings.get().general.scale ?? 1;
    const sc = Math.max(0.6, Math.min(2, raw));
    const bw = Math.round(BODY_W * sc), bh = Math.round(BODY_H * sc), px = Math.round(PAD_X * sc), pt = Math.round(PAD_T * sc);
    return { k: sc, bw, bh, px, pt, gp: Math.round(GROUND * sc), ww: bw + 2 * px, wh: bh + pt };
  }

  petSize() { const L = this.layout(); return { w: L.bw, h: L.bh }; }

  bodyPos() {
    if (!this.win || this.win.isDestroyed()) return [0, 0];
    const [x, y] = this.win.getPosition(); const L = this.layout();
    return [x + L.px, y + L.pt];
  }

  displayOfPet() {
    const [x, y] = this.bodyPos(); const { w, h } = this.petSize();
    return screen.getDisplayNearestPoint({ x: x + Math.round(w / 2), y: y + Math.round(h / 2) });
  }

  homePos() {
    const wa = screen.getPrimaryDisplay().workArea; const L = this.layout();
    const slot = { panda: 0, gorilla: 1, eagle: 2, cow: 3, seal: 4 }[this.id] ?? 0;
    const offset = slot * Math.round(L.bw * 0.72);
    return [Math.max(wa.x + 12, wa.x + wa.width - L.bw - 32 - offset), wa.y + wa.height - L.bh + L.gp];
  }

  create() {
    if (this.win && !this.win.isDestroyed()) return this.win;
    const L = this.layout(); const w = L.bw, h = L.bh;
    const s = this.settings.get();
    const cfg = this.charCfg();
    const saved = cfg.pet || (this.id === 'panda' ? s.pet : null) || {};
    let { x, y } = saved;
    const valid = Number.isFinite(x) && Number.isFinite(y) && screen.getAllDisplays().some(d => x + w / 2 >= d.bounds.x && x + w / 2 <= d.bounds.x + d.bounds.width && y + h / 2 >= d.bounds.y && y + h / 2 <= d.bounds.y + d.bounds.height);
    if (!valid) [x, y] = this.homePos();
    const title = cfg.name || { gorilla: 'Goril', eagle: 'Kara Kartal', cow: 'İnek', seal: 'Fok Balığı' }[this.id] || s.general.name;
    this.win = new BrowserWindow({
      width: L.ww, height: L.wh, x: x - L.px, y: y - L.pt,
      transparent: true, frame: false, resizable: false, movable: true, hasShadow: false,
      alwaysOnTop: s.general.alwaysOnTop, skipTaskbar: true, focusable: false, show: false,
      backgroundColor: '#00000000', title,
      ...(IS_WIN ? { type: 'toolbar' } : {}),
      ...(IS_MAC ? { acceptFirstMouse: true } : {}),
      webPreferences: secureWebPrefs({ backgroundThrottling: false }),
    });
    lockDown(this.win);
    this.setPetOnTop(s.general.alwaysOnTop);
    if (!IS_LINUX) { this.petInteractive = false; this.win.setIgnoreMouseEvents(true, { forward: true }); }
    if (IS_MAC) { try { this.win.setVisibleOnAllWorkspaces(true, { skipTransformProcessType: true }); } catch {} }
    this.win.loadURL(URL(`pet/index.html?char=${this.id}`));
    const winRef = this.win;
    this.win.once('ready-to-show', () => {
      if (this.win !== winRef || winRef.isDestroyed()) return;
      winRef.showInactive(); this.sendViewport(true); this.onReady?.(this);
      setTimeout(() => this.reseat(), 1500);
    });
    this.win.on('closed', () => {
      this.stopWalk(); this.stopFall(); this.stopLeap(); this.stopFlight(); this.leaveSeat();
      clearTimeout(this.inputTimer); clearTimeout(this.inputCheck);
      if (this.win === winRef) this.win = null;
    });
    this.win.webContents.on('did-finish-load', () => this.sendViewport(true));
    if (IS_LINUX) for (const ev of ['move', 'resize']) this.win.on(ev, () => this.restoreInput());
    this.win.on('hide', () => this.sendCommand({ type: 'pause', on: true }));
    this.win.on('show', () => this.sendCommand({ type: 'pause', on: false }));
    return this.win;
  }

  destroy() {
    this.stopWalk(); this.stopFall(); this.stopLeap(); this.stopFlight(); this.leaveSeat();
    clearTimeout(this.inputTimer); clearTimeout(this.inputCheck);
    const w = this.win; this.win = null;
    if (w && !w.isDestroyed()) w.close();
  }

  sendCommand(msg) {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send('pet:command', msg);
  }

  async setPetInput({ rects, dpr } = {}) {
    if (!IS_LINUX || !this.win || this.win.isDestroyed()) return this.windows.x11 !== false;
    const out = await this.windows.setInputShape(this.win, rects, dpr);
    if (out) this.inputRects = out;
    return this.windows.x11 !== false;
  }

  restoreInput() {
    if (!this.windows.x11 || !this.inputRects) return;
    if (!this.inputTimer) this.inputTimer = setTimeout(() => { this.inputTimer = null; this.sendInput(); }, 0);
    clearTimeout(this.inputCheck);
    this.inputCheck = setTimeout(async () => {
      const win = this.win;
      if (!win || win.isDestroyed() || !this.windows.x11 || !this.inputRects) return;
      const got = await this.windows.x11.getShape(xidOf(win), SK_INPUT).catch(() => null), mine = this.inputRects[0];
      if (got?.length === 1 && got[0][0] === 0 && got[0][1] === 0 && !(mine && mine[0] === 0 && mine[1] === 0)) this.sendInput();
    }, 300);
  }

  sendInput() {
    const win = this.win;
    if (win && !win.isDestroyed() && this.windows.x11 && this.inputRects) this.windows.x11.setInputShape(xidOf(win), this.inputRects).catch(() => {});
  }

  async petShapes() {
    if (!this.windows.x11 || !this.win || this.win.isDestroyed()) return null;
    const xid = xidOf(this.win);
    return { input: await this.windows.x11.getShape(xid, SK_INPUT), bounding: await this.windows.x11.getShape(xid, SK_BOUNDING), sent: this.inputRects || [] };
  }

  setPetInteractive(on) {
    if (IS_LINUX || !this.win || this.win.isDestroyed() || this.petInteractive === on) return;
    this.petInteractive = on;
    this.win.setIgnoreMouseEvents(!on, { forward: true });
  }

  resizePet() {
    if (!this.win || this.win.isDestroyed()) return;
    const [wx, wy] = this.win.getPosition(); const [ow] = this.win.getSize();
    const O = this.layout(ow / (BODY_W + 2 * PAD_X)), L = this.layout();
    const cx = wx + O.px + O.bw / 2, ground = wy + O.pt + O.bh - O.gp;
    this.win.setBounds({ x: Math.round(cx - L.bw / 2 - L.px), y: Math.round(ground + L.gp - L.bh - L.pt), width: L.ww, height: L.wh });
    this.sendViewport(true);
  }

  setPetOnTop(on) {
    if (!this.win || this.win.isDestroyed()) return;
    if (IS_WIN && on) this.win.setAlwaysOnTop(true, 'pop-up-menu');
    else this.win.setAlwaysOnTop(!!on);
  }

  setPetPos(x, y) {
    if (!this.win || this.win.isDestroyed()) return;
    const L = this.layout(); const w = L.bw, h = L.bh; const b = this.windows.allBounds();
    const nx = Math.round(Math.min(Math.max(x, b.x - w * 0.4), b.r - w * 0.6));
    const ny = Math.round(Math.min(Math.max(y, b.y - h * 0.3), b.b - h + L.gp));
    if (process.env.POFUDUK_TRACE) console.log(`[pos:${this.id}]`, Math.round(x), Math.round(y), '->', nx, ny);
    this.win.setPosition(nx - L.px, ny - L.pt);
    this.sendViewport();
  }

  sendViewport(force = false) {
    if (!this.win || this.win.isDestroyed()) return;
    const [wx, wy] = this.win.getPosition(); const [ww, wh] = this.win.getSize();
    const disp = this.displayOfPet(), d = disp.bounds, wa = disp.workArea;
    const v = { l: Math.max(0, d.x - wx), t: Math.max(0, d.y - wy), r: Math.min(ww, d.x + d.width - wx), b: Math.min(wh, d.y + d.height - wy) };
    const onGround = Math.abs(this.bodyPos()[1] - this.groundY()) <= 3;
    v.seat = this.seat && onGround ? 'window' : !this.seat && onGround && d.y + d.height - (wa.y + wa.height) >= 20 ? 'panel' : null;
    v.ledge = !!v.seat;
    const key = `${v.l},${v.t},${v.r},${v.b},${v.seat}`;
    if (!force && key === this._viewKey) return;
    this._viewKey = key;
    this.win.webContents.send('pet:event', { type: 'viewport', ...v });
  }

  savePetPos() {
    if (!this.win || this.win.isDestroyed()) return;
    const [x, y] = this.bodyPos();
    const patch = { characters: { [this.id]: { pet: { x, y } } } };
    if (this.id === 'panda') patch.pet = { x, y };
    this.settings.set(patch);
  }

  // ---- drag / gravity ------------------------------------------------------------
  dragStart(offX, offY) {
    this.stopWalk(); this.stopFall(); this.stopLeap(); this.stopFlight(); this.leaveSeat();
    if (this.windows.kidnap?.victim === this || this.windows.kidnap?.eagle === this) this.windows.cancelKidnap();
    if (this.windows.fight?.a === this || this.windows.fight?.b === this) this.windows.cancelFight();
    const L = this.layout(); this.drag = { offX: offX - L.px, offY: offY - L.pt };
    this.seatsAhead = this.seatsEnabled() ? this.seats(0) : null;
  }

  dragMove(sx, sy) { if (this.drag) this.setPetPos(sx - this.drag.offX, sy - this.drag.offY); }

  async dragEnd(vx = 0) {
    this.drag = null;
    const ahead = this.seatsAhead; this.seatsAhead = null;
    if (this.settings.get().behavior.gravity) { this.dropToGround(vx, ahead); return; }
    const seats = await this.seatsQuick(ahead);
    if (this.drag || this.fall || this.leap) return;
    const L = this.layout(); const [x, y] = this.bodyPos();
    const hit = seatAt(seats, x + L.bw / 2, y + L.bh - L.gp, { dy: Math.round(28 * L.k) });
    if (hit) this.sitOn(hit.seat, clamp(x + L.bw / 2, hit.range[0], hit.range[1]), true);
    else { this.windows.avoidOverlap(this); this.savePetPos(); }
  }

  stopFall() { if (this.fall) { clearInterval(this.fall); this.fall = null; } this.fallToken = null; }

  groundY() {
    const L = this.layout();
    if (this.seat) return this.seat.y - L.bh + L.gp;
    const d = this.displayOfPet().workArea;
    return d.y + d.height - L.bh + L.gp;
  }

  async dropToGround(vx = 0, ahead = null) {
    this.stopFall(); this.stopLeap(); this.leaveSeat();
    const token = this.fallToken = {};
    const seats = await this.seatsQuick(ahead);
    if (this.fallToken !== token || this.drag || !this.win || this.win.isDestroyed()) return;
    const L = this.layout();
    let [x, y] = this.bodyPos(); let vy = 0; let bounced = false;
    vx = clamp(vx, -40, 40);
    const ground = this.groundY(), feet = (by) => by + L.bh - L.gp;
    const on = seatAt(seats, x + L.bw / 2, feet(y));
    if (on) { this.sitOn(on.seat, x + L.bw / 2, false); this.savePetPos(); this.win.webContents.send('pet:event', { type: 'land', hard: false }); return; }
    if (y >= ground - 2) { this.savePetPos(); this.win.webContents.send('pet:event', { type: 'land', hard: false }); return; }
    this.fall = setInterval(() => {
      if (!this.win || this.win.isDestroyed()) { this.stopFall(); return; }
      const before = feet(y);
      vy += 2.2; y += vy; x += vx; vx *= 0.92;
      const s = vy > 0 && seatCrossed(seats, x + L.bw / 2, before + 0.5, feet(y));
      if (s) { this.stopFall(); this.sitOn(s, x + L.bw / 2, false); this.savePetPos(); this.win?.webContents.send('pet:event', { type: 'land', hard: vy > 12, seat: true }); return; }
      if (y >= ground) {
        y = ground;
        if (!bounced && vy > 12) { vy = -vy * 0.28; bounced = true; this.win?.webContents.send('pet:event', { type: 'land', hard: true }); }
        else { this.stopFall(); this.setPetPos(x, y); this.windows.avoidOverlap(this); this.savePetPos(); this.win?.webContents.send('pet:event', { type: 'land', hard: false }); return; }
      }
      this.setPetPos(x, y);
    }, 16);
  }

  // ---- other windows' top edges --------------------------------------------------
  seatsEnabled() { return this.settings.get().behavior.windowSeats !== false; }

  async seats(maxAge = 250) {
    if (!this.win || this.win.isDestroyed() || !this.seatsEnabled()) return [];
    const list = await this.desk.windows({ maxAge, ownBounds: this.win.getBounds() }).catch(() => null);
    if (!list || !this.win || this.win.isDestroyed()) return null;
    const L = this.layout();
    return seatsFrom(list, screen.getAllDisplays(), { pw: Math.round(150 * L.k), ph: L.bh - L.gp });
  }

  async seatsQuick(pending = null, ms = 250) {
    const p = pending || this.seats(150);
    return (await Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))])) || [];
  }

  sitOn(s, cx, announce = true) {
    const L = this.layout(); const r = s.ranges.find(q => cx >= q[0] - 1 && cx <= q[1] + 1) || s.ranges[0];
    this.seat = { id: s.id, y: s.y, winX: s.win.x, range: r };
    this.setPetPos(clamp(cx, r[0], r[1]) - L.bw / 2, s.y - L.bh + L.gp);
    this.sendViewport(true);
    if (announce) this.win?.webContents.send('pet:event', { type: 'land', hard: false, seat: true });
    this.savePetPos();
    clearInterval(this.seatTimer);
    this.seatTimer = setInterval(() => this.checkSeat(), SEAT_CHECK_MS);
  }

  leaveSeat() {
    if (!this.seat && !this.seatTimer) return;
    this.seat = null; clearInterval(this.seatTimer); this.seatTimer = null;
    this.sendViewport(true);
  }

  async reseat() {
    if (!this.win || this.win.isDestroyed() || this.seat || this.drag || this.walk || this.fall || this.leap) return;
    const L = this.layout(); const [x, y] = this.bodyPos();
    if (Math.abs(y - this.groundY()) <= 3) return;
    const seats = await this.seats(0);
    if (this.seat || this.drag || this.walk || this.fall || this.leap) return;
    const hit = seatAt(seats || [], x + L.bw / 2, y + L.bh - L.gp, { dy: 4 });
    if (hit) { this.sitOn(hit.seat, x + L.bw / 2, false); return; }
    if (seats && this.settings.get().behavior.gravity) this.dropToGround(0, seats);
  }

  async checkSeat() {
    if (!this.seat || this.drag || this.leap || this.seatChecking || !this.win?.isVisible()) return;
    this.seatChecking = true;
    try {
      const seats = await this.seats(0);
      if (!seats) return;
      const cur = this.seat; if (!cur || this.drag || this.leap) return;
      const L = this.layout(); const [x] = this.bodyPos(); const cx = x + L.bw / 2;
      const s = seats.find(q => q.id === cur.id);
      const nx = s ? cx + (s.win.x - cur.winX) : cx;
      const r = s && s.ranges.find(q => nx >= q[0] - 2 && nx <= q[1] + 2);
      if (r) {
        const moved = s.y !== cur.y || s.win.x !== cur.winX;
        this.seat = { id: s.id, y: s.y, winX: s.win.x, range: r };
        if (moved) { this.stopWalk(); this.setPetPos(clamp(nx, r[0], r[1]) - L.bw / 2, s.y - L.bh + L.gp); this.savePetPos(); }
        return;
      }
      this.stopWalk();
      this.dropToGround(0);
    } finally { this.seatChecking = false; }
  }

  async visitWindow(explicit = false) {
    if (!this.win || this.win.isDestroyed() || this.drag || this.leap || this.fall || this.seat) return false;
    if (!explicit && this.windows.chat?.isVisible()) return false;
    const seats = await Promise.race([this.seats(0), new Promise(r => setTimeout(() => r(null), 4000))]);
    if (!seats || !this.win || this.win.isDestroyed() || this.drag || this.leap || this.fall || this.seat) return false;
    const L = this.layout(); const [x, y] = this.bodyPos(); const cx = x + L.bw / 2;
    const disp = this.displayOfPet();
    const near = seats.filter(s => displayAt([disp], s.win.x + s.win.w / 2, s.y + 1))
      .flatMap(s => s.ranges.map(r => ({ s, r, d: Math.abs(clamp(cx, r[0], r[1]) - cx) + Math.abs(s.y - (y + L.bh)) * 0.3 })))
      .filter(c => c.r[1] - c.r[0] >= 30);
    if (!near.length) return false;
    near.sort((a, b) => a.d - b.d);
    const c = near[Math.min(near.length - 1, Math.floor(Math.random() ** 2 * near.length))];
    const tcx = clamp(cx + (Math.random() - 0.5) * 160, c.r[0] + 10, c.r[1] - 10);
    this.leapTo(tcx, c.s.y, c.s, { sure: explicit });
    return true;
  }

  hopDown(dir = 0) {
    if (!this.seat || this.drag || this.leap) return false;
    const L = this.layout(); const [x] = this.bodyPos(); const cx = x + L.bw / 2;
    const wa = this.displayOfPet().workArea, r = this.seat.range;
    dir ||= cx - r[0] < r[1] - cx ? -1 : 1;
    this.stopWalk(); this.leaveSeat();
    const tcx = clamp(cx + dir * (80 + Math.random() * 120), wa.x + L.bw * 0.25, wa.x + wa.width - L.bw * 0.25);
    this.leapTo(tcx, wa.y + wa.height, null);
    return true;
  }

  leapTo(tcx, feetY, seat, { climb, sure = false } = {}) {
    this.stopWalk(); this.stopFall(); this.stopLeap();
    const L = this.layout(); const [sx, sy] = this.bodyPos();
    const tx = tcx - L.bw / 2, ty = feetY - L.bh + L.gp;
    climb ??= !!seat && sy - ty > L.bh * 0.45 && (CLIMB_TEST !== '' || Math.random() < CLIMB_CHANCE);
    const hy = climb ? ty + Math.round(HANG_DROP * L.k) : ty;
    const dist = Math.hypot(tx - sx, hy - sy);
    const dur = clamp(420 + dist * 0.45, 520, 1250), lift = (climb ? 30 : 60) + Math.min(140, Math.abs(hy - sy) * 0.15) * L.k;
    const dir = tx >= sx ? 1 : -1;
    this.win?.webContents.send('pet:event', { type: 'leap', on: true, dir });
    const leap = this.leap = { timer: null };
    const send = (m) => this.win && !this.win.isDestroyed() && this.win.webContents.send('pet:event', m);
    const arrive = () => {
      if (seat) this.sitOn(seat, tcx, true);
      else { this.setPetPos(tx, ty); this.savePetPos(); this.sendViewport(true); send({ type: 'land', hard: false }); }
    };
    const tween = (ms, step, done) => {
      const t0 = Date.now();
      leap.timer = setInterval(() => {
        const t = Math.min(1, (Date.now() - t0) / ms);
        step(t);
        if (t < 1) return;
        clearInterval(leap.timer); leap.timer = null;
        done();
      }, 16);
    };
    const hang = () => {
      send({ type: 'hang', on: true });
      leap.wait = setTimeout(() => {
        if (this.leap !== leap) return;
        if (!sure && (CLIMB_TEST === 'slip' || (CLIMB_TEST !== 'climb' && Math.random() < SLIP_CHANCE))) {
          leap.timer = null; this.leap = null;
          send({ type: 'hang', on: false, slip: true });
          this.dropToGround(0);
          return;
        }
        send({ type: 'hang', on: true, pull: PULL_MS });
        tween(PULL_MS, (t) => {
          const e = t < 0.35 ? 0.25 * (t / 0.35) ** 2 : 0.25 + 0.75 * (1 - (1 - (t - 0.35) / 0.65) ** 2);
          this.setPetPos(tx, hy + (ty - hy) * e);
        }, () => { this.stopLeap(); arrive(); });
      }, 1100 + Math.random() * 1200);
    };
    leap.crouch = setTimeout(() => {
      if (this.leap !== leap) return;
      tween(dur, (t) => {
        const e = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
        this.setPetPos(sx + (tx - sx) * e, sy + (hy - sy) * t - 4 * t * (1 - t) * (lift + Math.max(0, sy - hy) * 0.35));
      }, () => {
        if (climb) { this.setPetPos(tx, hy); hang(); return; }
        this.stopLeap(); arrive();
      });
    }, 260);
  }

  stopLeap() {
    if (!this.leap) return;
    clearTimeout(this.leap.crouch); clearTimeout(this.leap.wait); clearInterval(this.leap.timer); this.leap = null;
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send('pet:event', { type: 'leap', on: false });
  }

  // ---- walking -------------------------------------------------------------------
  walkTo(dir, distance, explicit = false) {
    if (!this.win || this.win.isDestroyed() || this.drag || this.leap || this.fall) return;
    if (!explicit && this.windows.chat?.isVisible()) { this.win.webContents.send('pet:event', { type: 'walk', walking: false }); return; }
    this.stopWalk();
    const s = this.settings.get().behavior;
    const wa = this.displayOfPet().workArea; const { w } = this.petSize();
    let [x, y] = this.bodyPos(); const ground = this.groundY();
    let tx = x + dir * distance, ty = y, offEdge = false;
    if (this.seat) {
      const r = this.seat.range; let tcx = tx + w / 2;
      if (tcx < r[0] || tcx > r[1]) { offEdge = explicit; tcx = clamp(tcx, r[0], r[1]); }
      tx = tcx - w / 2; ty = ground;
    } else {
      if (s.wanderArea === 'anywhere' && Math.random() < 0.5) ty = wa.y + Math.random() * (ground - wa.y);
      tx = Math.max(wa.x - w * 0.25, Math.min(wa.x + wa.width - w * 0.75, tx));
      ty = Math.max(wa.y, Math.min(ground, ty));
    }
    const dist = Math.hypot(tx - x, ty - y);
    if (dist < 20) { this.win.webContents.send('pet:event', { type: 'walk', walking: false }); if (offEdge) this.hopDown(dir); return; }
    const speed = 75 / 30; const steps = Math.ceil(dist / speed); let i = 0;
    const sx = x, sy = y;
    this.win.webContents.send('pet:event', { type: 'walk', walking: true, dir: tx >= x ? 1 : -1 });
    this.walk = setInterval(() => {
      if (!this.win || this.win.isDestroyed()) { this.stopWalk(); return; }
      i++;
      const t = i / steps;
      const nx = sx + (tx - sx) * t, ny = this.seat ? this.groundY() : sy + (ty - sy) * t;
      this.setPetPos(nx, ny);
      if (!this.windows.fight && !this.windows.kidnap && this.windows.hitsOtherPet(this, nx, ny)) {
        this.stopWalk(true);
        return;
      }
      if (i >= steps) { this.stopWalk(true); if (offEdge && this.seat) this.hopDown(dir); }
    }, 33);
  }

  stopWalk(arrived = false) {
    if (!this.walk) return;
    clearInterval(this.walk); this.walk = null;
    this.savePetPos();
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send('pet:event', { type: 'walk', walking: false, arrived });
  }

  // ---- eagle flight (takeoff -> glide -> landing) --------------------------------
  flyTo(dir, distance) {
    if (!this.win || this.win.isDestroyed() || this.drag || this.leap || this.fall || this.flight || this.windows.kidnap) return false;
    this.stopWalk(); this.leaveSeat();
    const wa = this.displayOfPet().workArea; const { w } = this.petSize();
    const L = this.layout();
    const [sx, sy] = this.bodyPos(); const ground = this.groundY();
    const tx = clamp(sx + dir * distance, wa.x - w * 0.15, wa.x + wa.width - w * 0.85);
    const cruiseY = Math.max(wa.y + 18, Math.min(sy, ground) - Math.round((110 + Math.random() * 110) * L.k));
    const fdir = tx >= sx ? 1 : -1;
    const send = (m) => this.win && !this.win.isDestroyed() && this.win.webContents.send('pet:event', m);
    const fl = this.flight = { timer: null, phaseTimer: null };
    const tween = (ms, step, done) => {
      const t0 = Date.now();
      fl.timer = setInterval(() => {
        if (this.flight !== fl || !this.win || this.win.isDestroyed()) { clearInterval(fl.timer); return; }
        const t = Math.min(1, (Date.now() - t0) / ms);
        step(t);
        if (t >= 1) { clearInterval(fl.timer); fl.timer = null; done(); }
      }, 16);
    };
    send({ type: 'flight', phase: 'takeoff', dir: fdir });
    tween(360, (t) => {
      const e = 1 - (1 - t) * (1 - t);
      this.setPetPos(sx + (tx - sx) * 0.08 * e, sy + (cruiseY - sy) * 0.55 * e);
    }, () => {
      if (this.flight !== fl) return;
      send({ type: 'flight', phase: 'fly', dir: fdir });
      const [cx, cy] = this.bodyPos();
      const dur = clamp(750 + Math.abs(tx - cx) * 2.2, 850, 1700);
      tween(dur, (t) => {
        const e = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t);
        const arc = Math.sin(Math.PI * t) * 35 * L.k;
        this.setPetPos(cx + (tx - cx) * e, cy + (cruiseY - cy) * t - arc);
      }, () => {
        if (this.flight !== fl) return;
        send({ type: 'flight', phase: 'land', dir: fdir });
        const [lx, ly] = this.bodyPos();
        tween(460, (t) => {
          const e = t * t * (3 - 2 * t);
          this.setPetPos(lx + (tx - lx) * e, ly + (ground - ly) * e);
        }, () => {
          if (this.flight !== fl) return;
          this.flight = null;
          this.windows.avoidOverlap(this);
          this.savePetPos();
          send({ type: 'flight', phase: null });
        });
      });
    });
    return true;
  }

  stopFlight() {
    if (!this.flight) return;
    clearInterval(this.flight.timer); clearTimeout(this.flight.phaseTimer);
    this.flight = null;
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send('pet:event', { type: 'flight', phase: null });
  }
}

class Windows {
  constructor({ settings, onPetReady }) {
    this.settings = settings;
    this.pets = new Map();
    this.kidnap = null;
    this.fight = null;
    this.chat = null; this.settingsWin = null; this.banner = null;
    this.menu = new PopupMenu({ url: URL('menu/index.html'), webPrefs: () => secureWebPrefs(), lockDown });
    this.desk = new Desk({ log: (...a) => { if (process.env.POFUDUK_TRACE) console.log(...a); } });
    this.onPetReady = onPetReady;
    for (const id of CHARACTER_IDS) {
      this.pets.set(id, new PetWindow({ id, windows: this, settings, desk: this.desk, onReady: (ctrl) => this.onPetReady?.(ctrl) }));
    }
  }

  get pet() {
    for (const id of CHARACTER_IDS) {
      const w = this.pets.get(id)?.win;
      if (w && !w.isDestroyed()) return w;
    }
    return null;
  }

  primaryPetCtrl() {
    for (const id of CHARACTER_IDS) {
      const p = this.pets.get(id);
      if (p?.win && !p.win.isDestroyed()) return p;
    }
    return null;
  }

  petCtrl(id) { return this.pets.get(id) || null; }

  petOf(webContents) {
    for (const p of this.pets.values()) if (p.win && !p.win.isDestroyed() && p.win.webContents === webContents) return p;
    return null;
  }

  anyPetVisible() {
    for (const p of this.pets.values()) if (p.win && !p.win.isDestroyed() && p.win.isVisible()) return true;
    return false;
  }

  createPet(id = 'panda') { return this.pets.get(id)?.create() || null; }

  syncPets() {
    const chars = this.settings.get().characters || {};
    for (const id of CHARACTER_IDS) {
      const want = chars[id]?.enabled !== false;
      const ctrl = this.pets.get(id);
      if (!ctrl) continue;
      if (want && (!ctrl.win || ctrl.win.isDestroyed())) ctrl.create();
      else if (!want && ctrl.win && !ctrl.win.isDestroyed()) ctrl.destroy();
    }
  }

  broadcastPets(msg) {
    for (const p of this.pets.values()) p.sendCommand(msg);
  }

  sendPet(target, msg) {
    if (!target || target === 'both' || target === 'all') { this.broadcastPets(msg); return; }
    this.pets.get(target)?.sendCommand(msg);
  }

  resizePet(id) {
    if (id) this.pets.get(id)?.resizePet();
    else for (const p of this.pets.values()) p.resizePet();
  }

  // ---- eagle swoop & carry mechanic (kidnaps Panda or Gorilla playfully!) --------
  kidnapPet(targetId) {
    if (this.kidnap) return false;
    const eagle = this.pets.get('eagle');
    if (!eagle?.win || eagle.win.isDestroyed() || !eagle.win.isVisible() || eagle.drag || eagle.flight) return false;
    const candidates = (targetId ? [targetId] : ['panda', 'gorilla', 'cow', 'seal'])
      .map(id => this.pets.get(id))
      .filter(p => p?.win && !p.win.isDestroyed() && p.win.isVisible() && !p.drag && !p.leap && !p.fall);
    if (!candidates.length) return false;
    const victim = candidates[Math.floor(Math.random() * candidates.length)];

    eagle.stopWalk(); eagle.stopFall(); eagle.stopLeap(); eagle.leaveSeat();
    const L = eagle.layout();
    const wa = victim.displayOfPet().workArea;
    const grabOffset = Math.round(112 * L.k);
    const [ex0, ey0] = eagle.bodyPos();
    const [vx0, vy0] = victim.bodyPos();
    const dir = vx0 >= ex0 ? 1 : -1;

    const sendE = (m) => eagle.win && !eagle.win.isDestroyed() && eagle.win.webContents.send('pet:event', m);
    const sendV = (m) => victim.win && !victim.win.isDestroyed() && victim.win.webContents.send('pet:event', m);
    const kn = this.kidnap = { eagle, victim, timer: null, grabbed: false };
    const tween = (ms, step, done) => {
      const t0 = Date.now();
      kn.timer = setInterval(() => {
        if (this.kidnap !== kn || !eagle.win || eagle.win.isDestroyed() || !victim.win || victim.win.isDestroyed()) {
          clearInterval(kn.timer); this.cancelKidnap(); return;
        }
        const t = Math.min(1, (Date.now() - t0) / ms);
        step(t);
        if (t >= 1) { clearInterval(kn.timer); kn.timer = null; done(); }
      }, 16);
    };

    // 1. Takeoff straight up into swoop altitude
    const swoopTopY = Math.max(wa.y + 10, Math.min(ey0, vy0 - grabOffset) - Math.round(90 * L.k));
    sendE({ type: 'flight', phase: 'takeoff', dir });
    tween(380, (t) => {
      const e = 1 - (1 - t) * (1 - t);
      eagle.setPetPos(ex0, ey0 + (swoopTopY - ey0) * e);
    }, () => {
      // 2. Swoop toward victim's head!
      const [sx, sy] = eagle.bodyPos();
      const [vxNow, vyNow] = victim.bodyPos();
      const grabY = Math.max(wa.y + 8, vyNow - grabOffset);
      const swoopDur = clamp(650 + Math.hypot(vxNow - sx, grabY - sy) * 1.1, 700, 1300);
      sendE({ type: 'flight', phase: 'swoop', dir: vxNow >= sx ? 1 : -1 });
      tween(swoopDur, (t) => {
        const e = t * t * (3 - 2 * t);
        const [vxc, vyc] = victim.bodyPos();
        const gy = Math.max(wa.y + 8, vyc - grabOffset);
        eagle.setPetPos(sx + (vxc - sx) * e, sy + (gy - sy) * e - Math.sin(Math.PI * t) * 45 * L.k);
      }, () => {
        // 3. Grab victim and carry them across the screen!
        kn.grabbed = true;
        victim.stopWalk(); victim.stopFall(); victim.stopLeap(); victim.leaveSeat();
        const [gx, gy] = eagle.bodyPos();
        const carryDir = gx < wa.x + wa.width * 0.5 ? 1 : -1;
        const destX = clamp(gx + carryDir * Math.max(260, wa.width * 0.42), wa.x + 20, wa.x + wa.width - L.bw - 20);
        const skyY = Math.max(wa.y + 12, Math.min(gy, wa.y + Math.round(wa.height * 0.32)));
        sendE({ type: 'flight', phase: 'carry', dir: carryDir });
        sendV({ type: 'carried', on: true });
        tween(2300, (t) => {
          const e = t * t * (3 - 2 * t);
          const x = gx + (destX - gx) * e;
          const y = gy + (skyY - gy) * Math.sin(Math.PI * Math.min(1, t * 1.15)) - 20 * Math.sin(Math.PI * 3 * t);
          eagle.setPetPos(x, y);
          victim.setPetPos(x, y + grabOffset);
        }, () => {
          // 4. Release victim safely down & Eagle lands nearby!
          kn.grabbed = false;
          sendV({ type: 'carried', on: false });
          const [vxEnd, vyEnd] = victim.bodyPos();
          const vGround = victim.groundY();
          const eGround = eagle.groundY();
          const [exEnd, eyEnd] = eagle.bodyPos();
          const perchX = clamp(exEnd + carryDir * Math.round(L.bw * 0.9), wa.x + 20, wa.x + wa.width - L.bw - 20);
          sendE({ type: 'flight', phase: 'land', dir: carryDir });
          tween(580, (t) => {
            const e = t * t;
            victim.setPetPos(vxEnd, vyEnd + (vGround - vyEnd) * e);
            eagle.setPetPos(exEnd + (perchX - exEnd) * t, eyEnd + (eGround - eyEnd) * (t * t * (3 - 2 * t)));
          }, () => {
            this.kidnap = null;
            victim.savePetPos();
            eagle.savePetPos();
            sendE({ type: 'flight', phase: null });
          });
        });
      });
    });
    return true;
  }

  cancelKidnap() {
    const kn = this.kidnap; if (!kn) return;
    clearInterval(kn.timer);
    this.kidnap = null;
    if (kn.eagle?.win && !kn.eagle.win.isDestroyed()) kn.eagle.win.webContents.send('pet:event', { type: 'flight', phase: null });
    if (kn.grabbed && kn.victim?.win && !kn.victim.win.isDestroyed()) {
      kn.victim.win.webContents.send('pet:event', { type: 'carried', on: false });
      kn.victim.dropToGround(0);
    }
  }

  // ---- playful two-pet screen brawl (Fight!) -------------------------------------
  fightPets(fighterAId, fighterBId) {
    if (this.fight || this.kidnap) return false;
    const ready = CHARACTER_IDS
      .map(id => this.pets.get(id))
      .filter(p => p?.win && !p.win.isDestroyed() && p.win.isVisible() && !p.drag && !p.leap && !p.fall && !p.flight);
    if (ready.length < 2) return false;
    const a = (fighterAId && ready.find(p => p.id === fighterAId)) || ready[Math.floor(Math.random() * ready.length)];
    const pool = ready.filter(p => p !== a);
    if (!pool.length) return false;
    const b = (fighterBId && pool.find(p => p.id === fighterBId)) || pool[Math.floor(Math.random() * pool.length)];

    a.stopWalk(); a.stopFall(); a.stopLeap(); a.stopFlight(); a.leaveSeat();
    b.stopWalk(); b.stopFall(); b.stopLeap(); b.stopFlight(); b.leaveSeat();

    const La = a.layout(), Lb = b.layout();
    const wa = a.displayOfPet().workArea;
    const [ax0, ay0] = a.bodyPos();
    const [bx0, by0] = b.bodyPos();
    const sep = Math.round(Math.max(La.bw, Lb.bw) * 0.42);
    const minMid = wa.x + sep + 20;
    const maxMid = wa.x + wa.width - Math.max(La.bw, Lb.bw) - sep - 20;
    const midX = clamp(Math.round((ax0 + bx0) / 2), minMid, Math.max(minMid, maxMid));
    const leftSide = ax0 <= bx0;
    const dirA = leftSide ? 1 : -1;
    const dirB = -dirA;
    const posAx = midX - dirA * sep, posBx = midX - dirB * sep;
    const yA = a.groundY(), yB = b.groundY();
    const sendA = (m) => a.win && !a.win.isDestroyed() && a.win.webContents.send('pet:event', m);
    const sendB = (m) => b.win && !b.win.isDestroyed() && b.win.webContents.send('pet:event', m);

    const ft = this.fight = { a, b, timer: null };
    const tween = (dur, step, done) => {
      const t0 = Date.now();
      clearInterval(ft.timer);
      ft.timer = setInterval(() => {
        if (this.fight !== ft || !a.win || a.win.isDestroyed() || !b.win || b.win.isDestroyed()) {
          clearInterval(ft.timer);
          if (this.fight === ft) this.cancelFight();
          return;
        }
        const k = Math.min(1, (Date.now() - t0) / dur);
        step(k);
        if (k >= 1) { clearInterval(ft.timer); done?.(); }
      }, 16);
    };

    // 1. Dash together into battle stance
    sendA({ type: 'fight', phase: 'approach', dir: dirA, opponent: b.id });
    sendB({ type: 'fight', phase: 'approach', dir: dirB, opponent: a.id });
    tween(620, (t) => {
      const e = t * t * (3 - 2 * t);
      const jump = Math.sin(Math.PI * t) * 28;
      a.setPetPos(ax0 + (posAx - ax0) * e, ay0 + (yA - ay0) * e - jump);
      b.setPetPos(bx0 + (posBx - bx0) * e, by0 + (yB - by0) * e - jump);
    }, () => {
      // 2. Rapid cartoon brawl clash in the arena (alternating signature Attack vs Defense moves!)
      let lastTurn = -1;
      const sendTurn = (turnIdx) => {
        if (turnIdx === lastTurn) return;
        lastTurn = turnIdx;
        const aAtk = turnIdx % 2 === 0;
        sendA({ type: 'fight', phase: 'brawl', dir: dirA, move: aAtk ? 'atk' : 'def', opponent: b.id });
        sendB({ type: 'fight', phase: 'brawl', dir: dirB, move: aAtk ? 'def' : 'atk', opponent: a.id });
      };
      sendTurn(0);
      tween(2700, (t) => {
        const turnIdx = Math.floor(t * 5);
        sendTurn(turnIdx);
        const clash = Math.pow(Math.sin(t * Math.PI * 6), 2);
        const shift = clash * Math.round(sep * 0.62);
        const bounceA = Math.abs(Math.sin(t * Math.PI * 8)) * 18;
        const bounceB = Math.abs(Math.cos(t * Math.PI * 8)) * 18;
        a.setPetPos(posAx + dirA * shift, yA - bounceA);
        b.setPetPos(posBx + dirB * shift, yB - bounceB);
      }, () => {
        // 3. Knockout blow! One winner celebrates, loser bounces back dizzy!
        const aWins = Math.random() < 0.5;
        const winner = aWins ? a : b, loser = aWins ? b : a;
        const wDir = aWins ? dirA : dirB, lDir = aWins ? dirB : dirA;
        const sendW = aWins ? sendA : sendB, sendL = aWins ? sendB : sendA;
        const [lx0, ly0] = loser.bodyPos();
        const lGround = loser.groundY();
        const koDest = clamp(lx0 - lDir * Math.round(Math.max(La.bw, Lb.bw) * 0.55), wa.x + 12, wa.x + wa.width - Math.max(La.bw, Lb.bw) - 12);
        sendW({ type: 'fight', phase: 'win', dir: wDir });
        sendL({ type: 'fight', phase: 'ko', dir: lDir });
        tween(1250, (t) => {
          const e = 1 - Math.pow(1 - Math.min(1, t * 1.45), 2);
          const arc = t < 0.72 ? Math.sin(Math.PI * (t / 0.72)) * 68 : 0;
          loser.setPetPos(lx0 + (koDest - lx0) * e, ly0 + (lGround - ly0) * e - arc);
        }, () => {
          this.fight = null;
          sendA({ type: 'fight', phase: null });
          sendB({ type: 'fight', phase: null });
          a.savePetPos();
          b.savePetPos();
        });
      });
    });
    return true;
  }

  cancelFight() {
    const ft = this.fight; if (!ft) return;
    clearInterval(ft.timer);
    this.fight = null;
    if (ft.a?.win && !ft.a.win.isDestroyed()) ft.a.win.webContents.send('pet:event', { type: 'fight', phase: null });
    if (ft.b?.win && !ft.b.win.isDestroyed()) ft.b.win.webContents.send('pet:event', { type: 'fight', phase: null });
  }

  // ---- prevent overlapping / pets hiding behind each other ----------------------
  hitsOtherPet(ctrl, nx, ny) {
    if (!ctrl?.win || ctrl.win.isDestroyed()) return false;
    const L = ctrl.layout();
    for (const o of this.pets.values()) {
      if (o === ctrl || !o?.win || o.win.isDestroyed() || !o.win.isVisible()) continue;
      const Lo = o.layout();
      const [ox, oy] = o.bodyPos();
      const minGap = Math.round((L.bw + Lo.bw) * 0.42);
      if (Math.abs(ny - oy) < Math.round(L.bh * 0.48) && Math.abs(nx - ox) < minGap) return true;
    }
    return false;
  }

  avoidOverlap(ctrl) {
    if (!ctrl?.win || ctrl.win.isDestroyed() || this.fight || this.kidnap || ctrl.flight || ctrl.drag) return;
    const L = ctrl.layout();
    const wa = ctrl.displayOfPet().workArea;
    const [x0, y0] = ctrl.bodyPos();
    let bestX = x0, ok = !this.hitsOtherPet(ctrl, x0, y0);
    if (ok) return;
    const minX = wa.x + 10, maxX = Math.max(minX, wa.x + wa.width - L.bw - 10);
    for (let step = 40; step <= wa.width; step += 40) {
      for (const cand of [x0 + step, x0 - step]) {
        const cx = clamp(cand, minX, maxX);
        if (!this.hitsOtherPet(ctrl, cx, y0)) { bestX = cx; ok = true; break; }
      }
      if (ok) break;
    }
    if (bestX !== x0) ctrl.setPetPos(bestX, y0);
  }

  setPetOnTop(on) { for (const p of this.pets.values()) p.setPetOnTop(on); }

  allBounds() {
    const ds = screen.getAllDisplays();
    const xs = ds.flatMap(d => [d.bounds.x, d.bounds.x + d.bounds.width]);
    const ys = ds.flatMap(d => [d.bounds.y, d.bounds.y + d.bounds.height]);
    return { x: Math.min(...xs), y: Math.min(...ys), r: Math.max(...xs), b: Math.max(...ys) };
  }

  // Linux/X11: an input shape for win from rects in its page's CSS px
  async setInputShape(win, rects, dpr) {
    if (!IS_LINUX || !win || win.isDestroyed() || this.x11 === false || !Array.isArray(rects) || rects.length > 2000) return null;
    if (!this.x11) {
      const x = new X11Input({ log: (...a) => { if (process.env.POFUDUK_DEBUG) console.log(...a); } });
      try { await x.connect(); this.x11 = x; } catch { this.x11 = false; return null; }
    }
    const k = clamp(Number(dpr) || 1, 0.5, 4), [ww, wh] = win.getSize(), W = Math.round(ww * k), H = Math.round(wh * k);
    const out = [];
    for (const r of rects) {
      if (!Array.isArray(r) || r.length !== 4 || !r.every(Number.isFinite)) continue;
      const x = clamp(Math.floor(r[0] * k), 0, W), y = clamp(Math.floor(r[1] * k), 0, H);
      const w = clamp(Math.ceil((r[0] + r[2]) * k), 0, W) - x, h = clamp(Math.ceil((r[1] + r[3]) * k), 0, H) - y;
      if (w > 0 && h > 0) out.push([x, y, w, h]);
    }
    try { await this.x11.setInputShape(xidOf(win), out); return out; }
    catch (e) { if (process.env.POFUDUK_DEBUG) console.log('[x11]', e.message); return out; }
  }

  // ---- chat ----------------------------------------------------------------------
  chatBounds() {
    const W = 430, H = 640;
    const p = this.primaryPetCtrl();
    if (!p?.win) return { width: W, height: H };
    const [px, py] = p.bodyPos(); const { w, h } = p.petSize();
    const wa = p.displayOfPet().workArea;
    let x = px + w - 50 + W <= wa.x + wa.width ? px + w - 50 : px - W + 50;
    x = Math.max(wa.x + 8, Math.min(wa.x + wa.width - W - 8, x));
    const y = Math.max(wa.y + 8, Math.min(wa.y + wa.height - H - 8, py + h - H));
    return { x: Math.round(x), y: Math.round(y), width: W, height: H };
  }

  openChat({ focus = true } = {}) {
    if (this.chat) {
      if (!this.chat.isVisible()) this.chat.setBounds(this.chatBounds());
      this.chat.show(); if (focus) this.chat.focus();
      return this.chat;
    }
    const b = this.chatBounds();
    this.chat = new BrowserWindow({
      ...b, minWidth: 360, minHeight: 420, frame: false, ...frameOpts(), resizable: true, show: false,
      title: `${this.settings.get().general.name} — Sohbet`, skipTaskbar: false,
      alwaysOnTop: !!this.settings.get().pet.chatPinned, icon: this.iconPath,
      webPreferences: secureWebPrefs(),
    });
    lockDown(this.chat);
    this.chat.loadURL(URL('chat/index.html'));
    this.chat.once('ready-to-show', () => { this.chat.show(); if (focus) this.chat.focus(); });
    this.chat.on('closed', () => { this.chat = null; });
    return this.chat;
  }
  toggleChat() { if (this.chat?.isVisible() && this.chat.isFocused()) this.chat.close(); else this.openChat(); }
  chatIsActive() { return !!(this.chat && this.chat.isVisible() && this.chat.isFocused()); }

  // ---- settings --------------------------------------------------------------------
  openSettings(tab) {
    if (this.settingsWin) { this.settingsWin.show(); this.settingsWin.focus(); if (tab) this.settingsWin.webContents.send('settings:tab', tab); return; }
    const wa = screen.getPrimaryDisplay().workArea;
    this.settingsWin = new BrowserWindow({
      width: 900, height: 660, x: wa.x + Math.round((wa.width - 900) / 2), y: wa.y + Math.round((wa.height - 660) / 2),
      minWidth: 760, minHeight: 520, frame: false, ...frameOpts(), show: false,
      title: `${this.settings.get().general.name} — Ayarlar`, icon: this.iconPath, webPreferences: secureWebPrefs(),
    });
    lockDown(this.settingsWin);
    this.settingsWin.loadURL(URL('settings/index.html') + (tab ? `#${tab}` : ''));
    this.settingsWin.once('ready-to-show', () => { this.settingsWin.show(); this.settingsWin.focus(); });
    this.settingsWin.on('closed', () => { this.settingsWin = null; });
  }

  // ---- banner ----------------------------------------------------------------------
  showBanner(payload) {
    const p = this.primaryPetCtrl();
    const d = p?.win ? p.displayOfPet() : screen.getPrimaryDisplay();
    const W = 580, H = 190;
    const bounds = { x: d.workArea.x + Math.round((d.workArea.width - W) / 2), y: d.workArea.y, width: W, height: H };
    const send = () => this.banner.webContents.send('banner:show', payload);
    if (this.banner) { this.setBannerInteractive(false); this.banner.setBounds(bounds); this.banner.showInactive(); send(); return; }
    this.banner = new BrowserWindow({
      ...bounds, transparent: true, frame: false, resizable: false, hasShadow: false, alwaysOnTop: true,
      skipTaskbar: true, focusable: false, show: false, backgroundColor: '#00000000', webPreferences: secureWebPrefs(),
    });
    lockDown(this.banner);
    this.bannerInteractive = null; this.setBannerInteractive(false);
    this.banner.loadURL(URL('banner/index.html'));
    this.banner.once('ready-to-show', () => { this.banner.showInactive(); send(); });
    this.banner.on('closed', () => { this.banner = null; });
  }
  hideBanner() { this.banner?.hide(); }
  setBannerInteractive(on) {
    if (IS_LINUX || !this.banner || this.bannerInteractive === on) return;
    this.bannerInteractive = on;
    this.banner.setIgnoreMouseEvents(!on, { forward: true });
  }
  setBannerInput({ rects, dpr } = {}) { return this.setInputShape(this.banner, rects, dpr).then(Boolean); }

  broadcast(channel, payload) {
    for (const p of this.pets.values()) if (p.win && !p.win.isDestroyed()) p.win.webContents.send(channel, payload);
    for (const w of [this.chat, this.settingsWin, this.banner]) if (w && !w.isDestroyed()) w.webContents.send(channel, payload);
  }

  kindOf(webContents) {
    if (this.petOf(webContents)) return 'pet';
    if (this.chat?.webContents === webContents) return 'chat';
    if (this.settingsWin?.webContents === webContents) return 'settings';
    if (this.banner?.webContents === webContents) return 'banner';
    if (this.menu.owns(webContents)) return 'menu';
    return null;
  }
}

module.exports = { Windows };
