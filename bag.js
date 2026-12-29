// Draws the money bag and every coin on one canvas.
const INK = '#1b1209', SACK = '#dba354', SHADE = '#b87d35', GOLD = '#ffc928', GOLD_DARK = '#d8930c', ROPE = '#f6e3b4';
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const TAU = Math.PI * 2;

export class Bag {
  constructor(canvas, stage) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.stage = stage;
    this.fill = 0; this.want = 0; this.vFill = 0;   // how full it looks (springs toward `want`)
    this.sq = 0; this.vSq = 0;                       // squash
    this.shake = 0; this.shakeTo = 0; this.tilt = 0;
    this.coins = []; this.dust = []; this.moth = null; this.mothAt = 1.6; this.idle = true; this.t = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.size(); addEventListener('resize', () => this.size());
    let last = performance.now();
    const loop = now => { const dt = Math.min(0.033, (now - last) / 1000); last = now; this.step(dt); this.draw(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  size() {
    this.w = this.cv.clientWidth; this.h = this.cv.clientHeight; this.dpr = Math.min(3, devicePixelRatio || 1);
    this.cv.width = this.w * this.dpr; this.cv.height = this.h * this.dpr;
  }
  place() { // bag foot position and scale, from the stage's current size
    const h = this.stage.clientHeight, w = this.stage.clientWidth, compact = this.stage.dataset.compact === '1';
    const target = compact ? { y: h - 20, s: (h - 92) / 330 } : { y: h * 0.7, s: Math.min(w / 330, h * 0.52 / 330) };
    this.s = clamp(target.s, 0.3, 1.5); this.x = w / 2; this.y = target.y;
  }
  shape() {
    const f = this.fill;
    return {
      W: lerp(116, 130, f), H: lerp(92, 205, f), belly: lerp(0.32, 0.4, f), neck: lerp(33, 37, f),
      lip: lerp(56, 62, f), flare: lerp(36, 44, f), nx: lerp(10, 0, f), bend: lerp(0.3, 0, f),
    };
  }
  world(x, y) {
    const sy = this.s * (1 + this.sq), sx = this.s * (1 - this.sq * 0.6), c = Math.cos(this.tilt), n = Math.sin(this.tilt);
    return [this.x + (this.jx || 0) + (x * sx) * c - (y * sy) * n, this.y + (x * sx) * n + (y * sy) * c];
  }
  mouth() { const p = this.shape(); return this.world(p.nx + Math.sin(p.bend) * p.flare, -p.H - Math.cos(p.bend) * p.flare); }
  bump(v) { this.vSq += v; }

  drop(coin) { // a coin falls from above the screen into the mouth
    this.coins.push({ ...coin, kind: 'in', r: 17, x0: this.w * (0.08 + Math.random() * 0.84), t: 0, dur: 0.62 + Math.random() * 0.2, spin: 5 + Math.random() * 7, rot: Math.random() * 6 });
  }
  spit(coin, to, done) { // a coin leaps out of the mouth and lands on [x, y]
    const [x, y] = this.mouth();
    this.vFill += 0.5; this.bump(2.6); this.puff(x, y, 7);
    this.coins.push({ ...coin, kind: 'out', r: 27, x0: x, y0: y + 24, to, t: 0, dur: 0.95, spin: 15, rot: 0, done });
  }
  puff(x, y, n) { for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4; this.dust.push({ x, y, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130, r: 4 + Math.random() * 7, t: 0 }); } }

  step(dt) {
    this.t += dt; this.place();
    this.vFill += ((this.want - this.fill) * 130 - this.vFill * 13) * dt; this.fill = clamp(this.fill + this.vFill * dt, -0.05, 1.15);
    this.vSq += (-this.sq * 320 - this.vSq * 11) * dt; this.sq = clamp(this.sq + this.vSq * dt, -0.24, 0.24);
    this.shake += (this.shakeTo - this.shake) * Math.min(1, dt * 4);
    const k = this.calm ? 0 : this.shake;
    this.tilt = Math.sin(this.t * 34) * 0.13 * k + (this.calm ? 0 : Math.sin(this.t * 1.7) * 0.012);
    this.jx = Math.sin(this.t * 47) * 9 * k * this.s;
    if (k > 0.3 && Math.random() < dt * 9) this.bump((Math.random() - 0.5) * 3.4);

    const [mx, my] = this.mouth();
    for (const c of this.coins) {
      c.t += dt / c.dur; const t = c.t;
      if (c.kind === 'in') {
        c.x = lerp(c.x0, mx, Math.min(1, t * 1.15)); c.y = lerp(-40, my + 44 * this.s, t * t);
        if (t >= 1) { c.dead = true; this.bump(-1.1); this.landed?.(); }
      } else {
        const peak = Math.min(c.y0, c.to[1]) - 70;                         // parabola through start, peak, landing
        const a = c.y0 - peak, b = c.to[1] - peak, tp = Math.sqrt(a) / (Math.sqrt(a) + Math.sqrt(b));
        c.x = lerp(c.x0, c.to[0], t); c.y = peak + a * ((t - tp) / tp) ** 2;
        if (t >= 1) { c.dead = true; c.done?.(); }
      }
    }
    this.coins = this.coins.filter(c => !c.dead);
    for (const d of this.dust) { d.t += dt * 2; d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= 0.95; d.vy *= 0.95; }
    this.dust = this.dust.filter(d => d.t < 1);

    // the empty-wallet moth
    if (this.idle && !this.calm && !this.moth && (this.mothAt -= dt) < 0) this.moth = { t: 0, x: mx, y: my, side: Math.random() < 0.5 ? -1 : 1 };
    if (this.moth) {
      const m = this.moth; m.t += dt;
      m.px = mx + m.side * (m.t * 38 + Math.sin(m.t * 3) * 22); m.py = my + 14 - m.t * 46 + Math.sin(m.t * 7) * 9;
      if (m.t > 5 || !this.idle) { this.moth = null; this.mothAt = 5; }
    }
  }

  draw() {
    const g = this.g, p = this.shape(); g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, this.w, this.h);
    g.lineJoin = g.lineCap = 'round';
    const s = this.s, flat = (this.jx || 0);
    g.fillStyle = 'rgba(10,30,18,.35)'; g.beginPath(); g.ellipse(this.x + flat * 0.4, this.y + 3 * s, (p.W + 16) * s, 13 * s, 0, 0, TAU); g.fill();
    const pose = () => { g.save(); g.translate(this.x + flat, this.y); g.rotate(this.tilt); g.scale(s * (1 - this.sq * 0.6), s * (1 + this.sq)); g.lineWidth = 6; g.strokeStyle = INK; };
    pose(); this.lipBack(p); g.restore();
    if (this.moth) this.drawMoth();
    for (const c of this.coins) if (c.kind === 'in' || c.t < 0.16) this.coin(c);
    pose(); this.body(p); g.restore();
    for (const d of this.dust) { g.globalAlpha = 1 - d.t; g.fillStyle = ROPE; g.beginPath(); g.arc(d.x, d.y, d.r * (1 + d.t), 0, TAU); g.fill(); } g.globalAlpha = 1;
    for (const c of this.coins) if (c.kind === 'out' && c.t >= 0.16) this.coin(c);
  }
  top(p) { this.g.save(); this.g.translate(p.nx, -p.H); this.g.rotate(p.bend); }
  lipBack(p) {
    const g = this.g; this.top(p); g.fillStyle = '#4a2c10';
    g.beginPath(); g.ellipse(0, -p.flare, p.lip, 13, 0, 0, TAU); g.fill(); g.stroke(); g.restore();
  }
  body(p) {
    const g = this.g, f = clamp(this.fill, 0, 1), { W, H, neck, nx, bend } = p, B = H * p.belly;
    const c = Math.cos(bend), n = Math.sin(bend), L = [nx - neck * c, -H - neck * n], R = [nx + neck * c, -H + neck * n];
    const out = lerp(26, 62, f), dn = lerp(30, 6, f), up = lerp(24, H * 0.36, f);
    const sack = () => {
      g.beginPath(); g.moveTo(...L);
      g.bezierCurveTo(L[0] - out, L[1] + dn, -W, -B - up, -W, -B);
      g.bezierCurveTo(-W, -B * 0.25, -W * 0.86, 0, -W * 0.55, 0);
      g.quadraticCurveTo(0, lerp(3, 7, f), W * 0.55, 0);
      g.bezierCurveTo(W * 0.86, 0, W, -B * 0.25, W, -B);
      g.bezierCurveTo(W, -B - up, R[0] + out, R[1] + dn, ...R); g.closePath();
    };
    sack(); g.fillStyle = SACK; g.fill();
    g.save(); g.clip(); g.fillStyle = SHADE; g.beginPath(); // shade: everything outside a shifted oval
    g.rect(-300, -400, 600, 500); g.ellipse(-24, -H * 0.5, W * 1.02, H * 0.6 + 8, 0, 0, TAU); g.fill('evenodd'); g.restore();
    sack(); g.stroke();
    // folds: loose sags when empty, short pleats under the rope when full
    g.lineWidth = 4; g.beginPath();
    g.moveTo(nx - 14, -H + 16); g.quadraticCurveTo(nx - 20, -H + 28, nx - lerp(40, 30, f), -H + lerp(46, 40, f));
    g.moveTo(nx + 12, -H + 18); g.quadraticCurveTo(nx + 17, -H + 28, nx + lerp(36, 27, f), -H + lerp(42, 42, f));
    g.stroke();
    if (f < 0.6) {
      g.globalAlpha = 1 - f / 0.6; g.beginPath(); g.moveTo(-W + 14, -B - 2); g.quadraticCurveTo(-W * 0.6, -B + 12, -W * 0.42, -B - 1);
      g.moveTo(W - 12, -B - 6); g.quadraticCurveTo(W * 0.7, -B + 9, W * 0.5, -B - 2); g.stroke(); g.globalAlpha = 1;
    }
    // dollar sign crumples with the sack
    g.save(); g.translate(lerp(-4, 0, f), -H * lerp(0.33, 0.43, f)); g.scale(lerp(0.78, 1.15, f), lerp(0.46, 1.15, f)); g.rotate(lerp(-0.1, 0, f));
    g.font = '96px Chango, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK; g.fillText('$', 0, 6); g.restore();
    // ruffled top
    g.lineWidth = 6; this.top(p); const l = p.lip, h = p.flare;
    g.beginPath(); g.moveTo(-neck, 0); g.quadraticCurveTo(-neck + 2, -h * 0.55, -l, -h);
    g.quadraticCurveTo(-l * 0.72, -h + 16, -l * 0.42, -h + 9); g.quadraticCurveTo(-l * 0.1, -h + 21, l * 0.2, -h + 11);
    g.quadraticCurveTo(l * 0.55, -h + 19, l, -h); g.quadraticCurveTo(neck - 2, -h * 0.55, neck, 0); g.closePath();
    g.fillStyle = SACK; g.fill(); g.stroke();
    g.lineWidth = 4; g.beginPath(); g.moveTo(-13, -5); g.lineTo(-20, -h * 0.5); g.moveTo(11, -5); g.lineTo(17, -h * 0.48); g.stroke();
    // rope
    g.lineWidth = 6; g.fillStyle = ROPE;
    const sway = Math.sin(this.t * 2) * 2 + this.tilt * 60;
    for (const [x, y] of [[neck + 16 + sway, 40], [neck - 4 + sway, 46]]) { g.strokeStyle = INK; g.lineWidth = 13; g.beginPath(); g.moveTo(neck - 9, 2); g.quadraticCurveTo(neck + 12, 12, x, y); g.stroke(); g.strokeStyle = ROPE; g.lineWidth = 5; g.stroke(); }
    g.strokeStyle = INK; g.lineWidth = 6;
    g.beginPath(); g.roundRect(-neck - 6, -8, neck * 2 + 12, 16, 8); g.fill(); g.stroke();
    g.beginPath(); g.arc(neck - 8, 1, 11, 0, TAU); g.fill(); g.stroke();
    g.restore();
  }
  coin(c) {
    const g = this.g, turn = c.t * c.spin + c.rot, landing = c.kind === 'out' ? clamp((c.t - 0.75) / 0.25, 0, 1) : 0;
    let sx = lerp(Math.cos(turn), 1, landing); const back = sx < 0; sx = Math.max(0.12, Math.abs(sx));
    g.save(); g.translate(c.x, c.y); g.scale(sx, 1); drawCoin(g, c.r * (c.kind === 'in' ? Math.max(0.6, this.s) : 1), c, back); g.restore();
  }
  drawMoth() {
    const g = this.g, m = this.moth, flap = Math.abs(Math.sin(m.t * 22)); if (m.px == null) return;
    g.save(); g.globalAlpha = clamp((5 - m.t) * 1.5, 0, 1); g.translate(m.px, m.py); g.rotate(Math.sin(m.t * 4) * 0.3); g.strokeStyle = INK; g.lineWidth = 2.5; g.fillStyle = ROPE;
    for (const d of [-1, 1]) { g.beginPath(); g.ellipse(d * (3 + 7 * flap), -3, 2 + 8 * flap, 9, d * 0.5, 0, TAU); g.fill(); g.stroke(); }
    g.beginPath(); g.moveTo(0, -7); g.lineTo(0, 7); g.lineWidth = 4; g.stroke(); g.restore();
  }
}

export function drawCoin(g, r, c, back) {
  g.fillStyle = GOLD; g.strokeStyle = INK; g.lineWidth = r * 0.15; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.stroke();
  const img = c.img;
  if (!back && img?.complete && img.naturalWidth) {
    g.save(); g.beginPath(); g.arc(0, 0, r * 0.76, 0, TAU); g.clip(); g.drawImage(img, -r * 0.76, -r * 0.76, r * 1.52, r * 1.52); g.restore();
  } else {
    g.strokeStyle = GOLD_DARK; g.beginPath(); g.arc(0, 0, r * 0.74, 0, TAU); g.stroke();
    g.fillStyle = INK; g.font = `${r}px Chango, Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(back ? '$' : [...(c.symbol || '$').replace(/^\$/, '')][0]?.toUpperCase() || '$', 0, r * 0.06);
  }
}
