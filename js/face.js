/* ===== Rosto holográfico do Jarvis feito de pontinhos =====
   Gera uma cabeça 3D procedural (nuvem de pontos) e renderiza com efeito de holograma:
   feixe de projeção, linhas de varredura, falhas (glitch), anéis orbitais, piscar e boca falando. */
class HoloFace {
  constructor(canvas, opts = {}) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.opts = Object.assign({ density: 1, beam: true, rings: true, scale: 1, mode: 'human', hud: false }, opts);
    this.level = 0; this.lvlS = 0; this.state = 'idle';
    this.blink = 0; this.nextBlink = 2; this.gaze = { x: 0, y: 0, tx: 0, ty: 0 }; this.nextGaze = 1;
    this.glitch = null; this.t = 0; this.running = false;
    this.hue = 200; this.hueT = 200;
    this.build();
    this.resize(); window.addEventListener('resize', () => this.resize());
  }
  resize() {
    const r = this.cv.getBoundingClientRect(), dpr = PERF.dpr();
    this.w = Math.max(10, r.width); this.h = Math.max(10, r.height); this.dpr = dpr;
    this.cv.width = this.w * dpr; this.cv.height = this.h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  // ---------- geometria ----------
  build() {
    const P = []; const d = this.opts.density;
    const g = (x, y, cx, cy, sx, sy) => Math.exp(-((x - cx) ** 2) / (2 * sx * sx) - ((y - cy) ** 2) / (2 * sy * sy));
    const width = v => {
      if (v > 0.2) return 0.86 * Math.sqrt(Math.max(0, 1 - ((v - 0.2) / 0.98) ** 2));
      if (v > -0.25) return 0.86;
      const k = Math.min(1, (-0.25 - v) / 1.1); return 0.86 - 0.44 * Math.pow(k, 1.5);
    };
    const depth = (x, y, u) => {
      let z = 0.95 * Math.sqrt(Math.max(0, 1 - u * u));
      if (y < -0.9) z *= 1 - 0.35 * ((-0.9 - y) / 0.45); // queixo arredonda
      // nariz
      const ramp = y > 0.2 ? 0 : y < -0.36 ? Math.max(0, 1 - (-0.36 - y) / 0.05) : (0.2 - y) / 0.56;
      z += 0.3 * Math.exp(-(x * x) / (2 * 0.065 ** 2)) * ramp;
      z += 0.08 * g(x, y, 0, -0.3, 0.07, 0.06);
      z += 0.05 * (g(x, y, 0.11, -0.36, 0.05, 0.035) + g(x, y, -0.11, -0.36, 0.05, 0.035));
      // órbitas e olhos
      for (const s of [-1, 1]) {
        z -= 0.17 * g(x, y, 0.31 * s, 0.07, 0.13, 0.09);
        z += 0.09 * g(x, y, 0.31 * s, 0.065, 0.07, 0.045);
        z += 0.07 * g(x, y, 0.32 * s, 0.24, 0.17, 0.035); // sobrancelha
        z += 0.06 * g(x, y, 0.5 * s, -0.16, 0.12, 0.1); // maçã do rosto
        z -= 0.05 * g(x, y, 0.42 * s, -0.5, 0.1, 0.12); // bochecha
        z -= 0.05 * g(x, y, 0.76 * s, 0.28, 0.1, 0.18); // têmpora
      }
      // boca e queixo
      z += 0.07 * g(x, y, 0, -0.585, 0.17, 0.035);
      z += 0.06 * g(x, y, 0, -0.7, 0.14, 0.04);
      z -= 0.035 * g(x, y, 0, -0.64, 0.17, 0.012);
      z -= 0.03 * g(x, y, 0, -0.82, 0.12, 0.04);
      z += 0.08 * g(x, y, 0, -1.03, 0.15, 0.09);
      z += 0.04 * g(x, y, 0, -0.47, 0.035, 0.05); // filtro labial
      return z;
    };
    this._depth = depth; this._width = width;
    // superfície frontal (malha com jitter)
    const nu = Math.round(58 * d), nv = Math.round(74 * d);
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const v = 1.15 - (j + Math.random() * 0.6) / nv * 2.5;
        const u = -1 + (i + Math.random() * 0.6) / nu * 2;
        const x = u * width(v); if (v < -1.35) continue;
        const z = depth(x, v, u);
        P.push({ x, y: v, z, t: 0, a: 0.45 + Math.random() * 0.25 });
      }
    }
    // parte de trás (esparsa) para dar volume ao girar
    for (let k = 0; k < 700 * d; k++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
      let x = Math.sin(ph) * Math.cos(th) * 0.86, y = Math.cos(ph) * 1.05 + 0.15, z = Math.sin(ph) * Math.sin(th) * 0.95;
      if (z > 0) z = -z * 0.9; if (y < -0.6) continue;
      P.push({ x, y, z, t: 4, a: 0.22 });
    }
    // pescoço
    for (let k = 0; k < 420 * d; k++) {
      const th = Math.random() * Math.PI * 2, y = -1.05 - Math.random() * 0.85;
      const r = 0.4 + 0.05 * Math.max(0, -1.6 - y);
      P.push({ x: Math.cos(th) * r, y, z: Math.sin(th) * r * 0.85, t: 5, a: 0.3 });
    }
    // contornos (linhas brilhantes)
    const line = (fn, n, t, a = 0.95) => { for (let k = 0; k <= n; k++) { const p = fn(k / n); P.push({ x: p[0], y: p[1], z: p[2] ?? depth(p[0], p[1], p[0] / Math.max(0.01, width(p[1]))) + 0.01, t, a }); } };
    for (const s of [-1, 1]) {
      const cx = 0.31 * s, cy = 0.065;
      // pálpebras (tipo 2) e íris (tipo 3)
      line(f => { const a = f * Math.PI; return [cx + Math.cos(a) * 0.125, cy + Math.sin(a) * 0.055]; }, 34, 2);
      line(f => { const a = Math.PI + f * Math.PI; return [cx + Math.cos(a) * 0.125, cy + Math.sin(a) * 0.04]; }, 30, 2);
      for (let r = 0.012; r <= 0.046; r += 0.011) line(f => { const a = f * Math.PI * 2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, depth(cx, cy, cx / 0.86) + 0.05]; }, Math.round(r * 520), 3, 1);
      // sobrancelha
      line(f => [cx + (f - 0.5) * 0.3 * s, 0.215 + Math.sin(f * Math.PI) * 0.04 - (s * (f - 0.5)) * 0.02], 30, 1, 0.8);
      // maçã
      line(f => [s * (0.36 + f * 0.26), -0.12 - f * 0.12], 14, 1, 0.4);
    }
    // nariz
    line(f => [0.045, 0.12 - f * 0.44], 26, 1, 0.55);
    line(f => [-0.045, 0.12 - f * 0.44], 26, 1, 0.55);
    line(f => { const a = Math.PI * (1 + f); return [Math.cos(a) * 0.13, -0.355 + Math.sin(a) * 0.035]; }, 26, 1, 0.75);
    // lábios: superior (tipo 1) e inferior (tipo 6, se move)
    line(f => { const x = (f - 0.5) * 0.36; return [x, -0.6 + 0.025 * Math.cos(f * Math.PI * 2) * (1 - Math.abs(x) * 2.5) - Math.abs(x) * 0.05]; }, 40, 1, 0.95);
    line(f => { const x = (f - 0.5) * 0.34; return [x, -0.64 - Math.abs(x) * 0.02]; }, 36, 1, 0.7);
    line(f => { const x = (f - 0.5) * 0.32; return [x, -0.645 - Math.sin(f * Math.PI) * 0.025]; }, 34, 6, 0.75);
    line(f => { const x = (f - 0.5) * 0.3; return [x, -0.7 - Math.sin(f * Math.PI) * 0.03]; }, 34, 6, 0.9);
    // mandíbula
    line(f => { const v = -0.3 - f * 1.05; const w = width(v); return [w * 0.98, v, 0.12]; }, 50, 1, 0.5);
    line(f => { const v = -0.3 - f * 1.05; const w = width(v); return [-w * 0.98, v, 0.12]; }, 50, 1, 0.5);
    this.pts = P;
    this.buildMask();
    this.buildHuman();
    // partículas orbitais (anéis)
    this.ring = [];
    for (let r = 0; r < 3; r++) for (let k = 0; k < 140; k++) this.ring.push({ r, a: k / 140 * Math.PI * 2, dash: (k % 10) < (r === 1 ? 2 : 7) });
  }
  // ---------- máscara blindada (wireframe holográfico, design próprio) ----------
  buildMask() {
    const W = v => {
      if (v > 0.25) return 0.8 * Math.sqrt(Math.max(0, 1 - ((v - 0.25) / 0.9) ** 2)) + 0.02;
      if (v > -0.35) return 0.82;
      const k = Math.min(1, (-0.35 - v) / 0.85); return 0.82 - 0.5 * k; // mandíbula reta e angular
    };
    const Z = (x, y) => {
      const u = Math.min(1, Math.abs(x) / W(y));
      let z = 0.9 * (1 - Math.pow(u, 2.2)) ** 0.5;
      if (y < -0.85) z *= 1 - 0.3 * ((-0.85 - y) / 0.35);
      z += 0.06 * Math.max(0, 1 - Math.abs(x) / 0.22) * (y < 0.3 && y > -0.95 ? 1 : 0); // aresta central
      if (Math.abs(x) > 0.42 && y < -0.1 && y > -0.75) z -= 0.05; // painéis laterais rebaixados
      return z;
    };
    const p3 = (x, y, dz = 0.012) => [x, y, Z(x, y) + dz];
    this.mZ = Z; this.mW = W;
    const NU = 22, NV = 30, grid = [];
    for (let j = 0; j <= NV; j++) { const row = []; const v = 1.12 - j / NV * 2.32; for (let i = 0; i <= NU; i++) { const x = (-1 + i / NU * 2) * W(v); row.push([x, v, Z(x, v)]); } grid.push(row); }
    this.mGrid = grid;
    const L = (pts, n = 10) => { const out = []; for (let s = 0; s < pts.length - 1; s++) for (let k = 0; k < n; k++) { const f = k / n; const a = pts[s], b = pts[s + 1]; out.push(p3(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)); } const e = pts[pts.length - 1]; out.push(p3(e[0], e[1])); return out; };
    const mir = pts => pts.map(p => [-p[0], p[1]]);
    const plate = [[0, 0.98], [0.42, 0.78], [0.6, 0.38], [0.62, -0.05], [0.56, -0.42], [0.4, -0.78], [0.22, -1.08], [0, -1.12]];
    const brow = [[0.1, 0.3], [0.55, 0.22], [0.66, 0.05]];
    const cheek = [[0.62, -0.05], [0.3, -0.36], [0.18, -0.6]];
    const chin = [[0.18, -0.6], [0.26, -0.9], [0.22, -1.08]];
    const fore = [[0, 0.62], [0.28, 0.5], [0.42, 0.3]];
    this.mSeams = [plate, mir(plate), brow, mir(brow), cheek, mir(cheek), chin, mir(chin), fore, mir(fore), [[-0.18, -0.6], [0.18, -0.6]], [[0, 0.3], [0, -0.6]]].map(s => L(s));
    const eye = s => [[0.13 * s, 0.07], [0.5 * s, 0.16], [0.56 * s, 0.08], [0.46 * s, 0.0], [0.17 * s, 0.0]].map(p => p3(p[0], p[1], 0.03));
    this.mEyes = [eye(1), eye(-1)];
    this.mMouth = [[-0.2, -0.8], [-0.07, -0.78], [0.07, -0.78], [0.2, -0.8]].map(p => p3(p[0], p[1], 0.02));
  }
  // regiões preenchidas (placas translúcidas)
  maskPlates() {
    if (this._plates) return this._plates;
    const Z = this.mZ, fill = (pts, a) => ({ a, p: pts.map(([x, y]) => [x, y, Z(x, y) + 0.008]) });
    const mir = pts => pts.map(p => [-p[0], p[1]]).reverse();
    const sub = (pts, n = 6) => { const o = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; for (let k = 0; k < n; k++) o.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } return o; };
    const half = [[0, 0.98], [0.42, 0.78], [0.6, 0.38], [0.62, -0.05], [0.56, -0.42], [0.4, -0.78], [0.22, -1.08], [0, -1.12]];
    const face = sub([...half, ...mir(half).slice(1, -1)]);
    const forehead = sub([[0, 0.62], [0.28, 0.5], [0.42, 0.3], [0.1, 0.3], [-0.1, 0.3], [-0.42, 0.3], [-0.28, 0.5]]);
    const cheekR = sub([[0.62, -0.05], [0.3, -0.36], [0.18, -0.6], [0.26, -0.9], [0.4, -0.78], [0.56, -0.42]]);
    const chin = sub([[-0.18, -0.6], [0.18, -0.6], [0.26, -0.9], [0.22, -1.08], [0, -1.12], [-0.22, -1.08], [-0.26, -0.9]]);
    this._plates = [fill(face, 0.07), fill(forehead, 0.1), fill(cheekR, 0.12), fill(cheekR.map(p => [-p[0], p[1]]), 0.12), fill(chin, 0.09)];
    return this._plates;
  }
  drawMask(ctx, cx, cy, S, rot, hue, lv, flick, scanY) {
    // desenha num buffer e aplica brilho (bloom)
    if (!this._buf) { this._buf = document.createElement('canvas'); this._bctx = this._buf.getContext('2d'); }
    const B = this._buf, bx = this._bctx;
    if (B.width !== this.cv.width || B.height !== this.cv.height) { B.width = this.cv.width; B.height = this.cv.height; }
    bx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); bx.clearRect(0, 0, this.w, this.h);
    bx.globalCompositeOperation = 'lighter';
    this.drawMaskInner(bx, cx, cy, S, rot, hue, lv, flick, scanY);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.filter = `blur(${Math.round(10 * this.dpr)}px)`; ctx.globalAlpha = 0.85 + lv * 0.3; ctx.drawImage(B, 0, 0);
    ctx.filter = `blur(${Math.round(3 * this.dpr)}px)`; ctx.globalAlpha = 0.7; ctx.drawImage(B, 0, 0);
    ctx.filter = 'none'; ctx.globalAlpha = 1; ctx.drawImage(B, 0, 0);
    ctx.restore();
  }
  drawMaskInner(ctx, cx, cy, S, rot, hue, lv, flick, scanY) {
    const { cyw, syw, cp, sp } = rot, cam = 4.2, t = this.t;
    const open = this.state === 'speaking' ? Math.min(1, lv * 1.35) : 0;
    this.jaw = (this.jaw || 0) + (open - (this.jaw || 0)) * 0.45;
    const jaw = this.jaw;
    const P = ([x, y, z]) => {
      if (y < -0.64) { const k = Math.min(1, (-0.64 - y) / 0.05); y -= jaw * 0.17 * k; z -= jaw * 0.04 * k; }
      if (this.glitch && y > this.glitch.y0 && y < this.glitch.y0 + this.glitch.hgt) x += this.glitch.off;
      let X = x * cyw + z * syw, Zz = -x * syw + z * cyw; const Y = y * cp - Zz * sp; Zz = y * sp + Zz * cp;
      const pf = cam / (cam - Zz); return [cx + X * S * pf, cy - Y * S * pf, Zz];
    };
    const path = (pts, close) => { ctx.beginPath(); pts.forEach((p, k) => k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); if (close) ctx.closePath(); };
    // placas translúcidas (corpo do holograma)
    for (const pl of this.maskPlates()) {
      const q = pl.p.map(P); path(q, true);
      const g = ctx.createLinearGradient(cx, cy - S * 1.1, cx + S * 0.4, cy + S * 1.2);
      g.addColorStop(0, `hsla(${hue},100%,60%,${pl.a * 1.6 * flick})`); g.addColorStop(0.5, `hsla(${hue + 10},100%,45%,${pl.a * 0.6})`); g.addColorStop(1, `hsla(${hue},100%,55%,${pl.a * 1.3})`);
      ctx.fillStyle = g; ctx.fill();
    }
    // malha
    const G = this.mGrid.map(r => r.map(P));
    for (let j = 0; j < G.length; j++) for (let i = 0; i < G[j].length; i++) {
      const a = G[j][i], y = this.mGrid[j][i][1]; if (a[2] < -0.35) continue;
      const rib = i % 4 === 0 || j % 5 === 0;
      const base = (rib ? 0.22 : 0.09) + 0.28 * Math.max(0, a[2] + 0.1) + Math.exp(-((y - scanY) ** 2) / 0.005) * 0.6;
      ctx.strokeStyle = `hsla(${hue},100%,${rib ? 70 : 62}%,${base * flick})`; ctx.lineWidth = rib ? 0.9 : 0.5;
      if (i < G[j].length - 1) { const b = G[j][i + 1]; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
      if (j < G.length - 1) { const b = G[j + 1][i]; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    }
    // pontinhos nos vértices
    for (const r of G) for (const a of r) if (a[2] > -0.05) { ctx.fillStyle = `hsla(${hue},100%,85%,${(0.35 + a[2] * 0.5) * flick})`; ctx.fillRect(a[0] - 1, a[1] - 1, 2, 2); }
    // costuras brilhantes
    ctx.lineWidth = 1.6; ctx.lineJoin = 'round';
    for (const s of this.mSeams) { path(s.map(P)); ctx.strokeStyle = `hsla(${hue},100%,75%,${0.9 * flick})`; ctx.stroke(); }
    // boca: abre de verdade, com equalizador dentro
    const ul = [[-0.22, -0.62], [-0.08, -0.64], [0.08, -0.64], [0.22, -0.62]].map(([x, y]) => [x, y, this.mZ(x, y) + 0.02]);
    const ll = [[0.22, -0.66], [0.08, -0.665], [-0.08, -0.665], [-0.22, -0.66]].map(([x, y]) => [x, y, this.mZ(x, y) + 0.02]);
    const U = ul.map(P), Lw = ll.map(P);
    path([...U, ...Lw], true); ctx.fillStyle = `hsla(${hue},100%,${8 + jaw * 10}%,${0.25 + jaw * 0.6})`;
    ctx.globalCompositeOperation = 'source-over'; ctx.fill(); ctx.globalCompositeOperation = 'lighter';
    if (jaw > 0.04) {
      const n = 13, x0 = U[0][0], x1 = U[3][0], yT = (U[1][1] + U[2][1]) / 2, yB = (Lw[1][1] + Lw[2][1]) / 2, mid = (yT + yB) / 2, hgt = yB - yT;
      for (let k = 0; k < n; k++) {
        const x = x0 + (x1 - x0) * (k + 0.5) / n, c = 1 - Math.abs(k - (n - 1) / 2) / ((n - 1) / 2);
        const hh = hgt * (0.25 + 0.7 * c) * (0.45 + 0.55 * Math.abs(Math.sin(t * 17 + k * 1.9)));
        ctx.fillStyle = `hsla(${hue},100%,80%,${0.5 + jaw * 0.5})`; ctx.fillRect(x - 1.2, mid - hh / 2, 2.4, hh);
      }
    }
    ctx.lineWidth = 1.8 + jaw * 1.5; ctx.strokeStyle = `hsla(${hue},100%,${70 + jaw * 20}%,${0.65 + jaw * 0.35})`;
    path(U); ctx.stroke(); path(Lw); ctx.stroke();
    // olhos com brilho de lente
    const eyeA = (1 - this.blink * 0.92) * (0.85 + lv * 0.35);
    for (const e of this.mEyes) {
      const q = e.map(P); path(q, true);
      const ex = q.reduce((s, p) => s + p[0], 0) / q.length, ey = q.reduce((s, p) => s + p[1], 0) / q.length;
      const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, S * 0.28);
      g.addColorStop(0, `hsla(${hue - 8},100%,95%,${eyeA})`); g.addColorStop(0.35, `hsla(${hue},100%,70%,${eyeA})`); g.addColorStop(1, `hsla(${hue},100%,50%,${eyeA * 0.6})`);
      ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = `hsla(${hue},100%,92%,${eyeA})`; ctx.lineWidth = 1.2; ctx.stroke();
      // halo + reflexo horizontal
      const h = ctx.createRadialGradient(ex, ey, 0, ex, ey, S * 0.45); h.addColorStop(0, `hsla(${hue},100%,70%,${0.35 * eyeA})`); h.addColorStop(1, 'transparent');
      ctx.fillStyle = h; ctx.fillRect(ex - S * 0.45, ey - S * 0.45, S * 0.9, S * 0.9);
      const st = ctx.createLinearGradient(ex - S * 0.9, ey, ex + S * 0.9, ey); st.addColorStop(0, 'transparent'); st.addColorStop(0.5, `hsla(${hue},100%,85%,${0.45 * eyeA})`); st.addColorStop(1, 'transparent');
      ctx.fillStyle = st; ctx.fillRect(ex - S * 0.9, ey - 1, S * 1.8, 2);
    }
    // brilho que passa pelo rosto
    const sw = ((t * 0.18) % 1.6) - 0.3; const gx = cx - S * 1.2 + sw * S * 2.4;
    const sh = ctx.createLinearGradient(gx - S * 0.25, 0, gx + S * 0.25, 0); sh.addColorStop(0, 'transparent'); sh.addColorStop(0.5, `hsla(${hue},100%,80%,0.07)`); sh.addColorStop(1, 'transparent');
    ctx.fillStyle = sh; ctx.fillRect(gx - S * 0.25, cy - S * 1.3, S * 0.5, S * 2.6);
    // partículas subindo
    if (!this.dust) this.dust = Array.from({ length: 70 }, () => ({ x: (Math.random() - 0.5) * 2.6, y: Math.random() * 3 - 1.5, v: 0.05 + Math.random() * 0.15, s: Math.random() * 1.6 + 0.4 }));
    for (const d of this.dust) { d.y += d.v * 0.016 * (1 + lv * 3); if (d.y > 1.5) { d.y = -1.5; d.x = (Math.random() - 0.5) * 2.6; } ctx.fillStyle = `hsla(${hue},100%,75%,${0.5 * (1 - Math.abs(d.y) / 1.5)})`; ctx.fillRect(cx + d.x * S, cy - d.y * S, d.s, d.s); }
    // gola/pescoço
    ctx.strokeStyle = `hsla(${hue},100%,65%,0.35)`; ctx.lineWidth = 1;
    for (let k = 0; k < 3; k++) { const yy = -1.2 - k * 0.09 - jaw * 0.1; const w = 0.42 + k * 0.08; path([[-w, yy, 0.1], [0, yy - 0.05, 0.3], [w, yy, 0.1]].map(P)); ctx.stroke(); }
  }
  // ---------- anéis segmentados do HUD ----------
  drawHud(ctx, cx, cy, S, t, hue, lv, flick) {
    const arcs = [
      { r: 1.55, w: 2, segs: [[0, 0.55], [0.7, 1.4], [1.6, 2.6], [2.8, 3.3], [3.5, 4.8], [5, 6]], spd: 0.05 },
      { r: 1.72, w: 7, segs: [[0.2, 0.9], [2.1, 2.5], [3.6, 4.3], [5.2, 5.6]], spd: -0.08, a: 0.75 },
      { r: 1.9, w: 1, dash: [2, 5], spd: 0.02 },
      { r: 2.02, w: 3, segs: [[1.0, 1.9], [4.1, 4.9]], spd: 0.12, a: 0.6 },
      { r: 2.2, w: 1, segs: [[0, 6.28]], spd: 0, a: 0.25 }
    ];
    ctx.save(); ctx.lineCap = 'butt';
    for (const A of arcs) {
      const R = S * A.r * (1 + lv * 0.03), rot = t * A.spd * (this.state === 'thinking' ? 4 : 1);
      ctx.strokeStyle = `hsla(${hue},100%,62%,${(A.a ?? 0.55) * flick})`; ctx.lineWidth = A.w;
      ctx.shadowColor = `hsl(${hue},100%,55%)`; ctx.shadowBlur = A.w > 2 ? 14 : 4;
      if (A.dash) { ctx.setLineDash(A.dash); ctx.beginPath(); ctx.arc(cx, cy, R, rot, rot + Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); continue; }
      for (const [a0, a1] of A.segs) { ctx.beginPath(); ctx.arc(cx, cy, R, a0 + rot, a1 + rot); ctx.stroke(); }
    }
    // marcações (ticks)
    ctx.shadowBlur = 0; ctx.strokeStyle = `hsla(${hue},100%,70%,0.35)`; ctx.lineWidth = 1;
    for (let k = 0; k < 120; k++) { const a = k / 120 * Math.PI * 2 - t * 0.03; const r1 = S * 1.44, r2 = r1 - (k % 10 === 0 ? 10 : 4); ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); ctx.stroke(); }
    // mira
    ctx.strokeStyle = `hsla(${hue},100%,70%,0.18)`;
    ctx.beginPath(); ctx.moveTo(cx - S * 2.3, cy); ctx.lineTo(cx - S * 1.6, cy); ctx.moveTo(cx + S * 1.6, cy); ctx.lineTo(cx + S * 2.3, cy);
    ctx.moveTo(cx, cy - S * 2.3); ctx.lineTo(cx, cy - S * 1.6); ctx.moveTo(cx, cy + S * 1.6); ctx.lineTo(cx, cy + S * 2.3); ctx.stroke();
    ctx.restore();
  }

  // ---------- rosto humano low-poly (facetado, estilo holograma azul) ----------
  buildHuman() {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const g = (x, y, cx, cy, sx, sy) => Math.exp(-((x - cx) ** 2) / (2 * sx * sx) - ((y - cy) ** 2) / (2 * sy * sy));
    const W = v => v > 0.2 ? 0.8 * Math.sqrt(Math.max(0.02, 1 - ((v - 0.2) / 1.02) ** 2)) : v > -0.25 ? 0.8 - 0.03 * ((0.2 - v) / 0.45) : 0.77 - 0.4 * Math.pow(Math.min(1, (-0.25 - v) / 1.08), 1.3);
    const feat = (x, y) => {
      let z = 0;
      const ramp = y > 0.18 ? 0 : y < -0.36 ? Math.max(0, 1 - (-0.36 - y) / 0.06) : (0.18 - y) / 0.54;
      z += 0.3 * Math.exp(-(x * x) / (2 * 0.075 ** 2)) * ramp + 0.07 * g(x, y, 0, -0.31, 0.08, 0.06);
      for (const s of [-1, 1]) {
        z -= 0.15 * g(x, y, 0.3 * s, 0.06, 0.13, 0.09); z += 0.05 * g(x, y, 0.3 * s, 0.055, 0.07, 0.04);
        z += 0.08 * g(x, y, 0.32 * s, 0.24, 0.18, 0.04); z += 0.07 * g(x, y, 0.47 * s, -0.17, 0.12, 0.1);
        z -= 0.06 * g(x, y, 0.4 * s, -0.52, 0.11, 0.13); z -= 0.05 * g(x, y, 0.74 * s, 0.25, 0.1, 0.2);
      }
      z += 0.05 * (g(x, y, 0.12, -0.36, 0.05, 0.035) + g(x, y, -0.12, -0.36, 0.05, 0.035)) + 0.03 * g(x, y, 0, -0.47, 0.03, 0.05);
      z += 0.09 * g(x, y, 0, -0.585, 0.15, 0.03) + 0.08 * g(x, y, 0, -0.69, 0.13, 0.035) - 0.03 * g(x, y, 0, -0.82, 0.12, 0.04) + 0.09 * g(x, y, 0, -1.03, 0.16, 0.09);
      return z;
    };
    this.hFeat = feat; this.hW = W;
    const NT = 26, NV = 34, V = [], T = [];
    for (let j = 0; j <= NV; j++) {
      const v = 1.2 - j / NV * 2.55;
      for (let i = 0; i <= NT; i++) {
        const th = (-0.66 + i / NT * 1.32) * Math.PI;
        const w = W(v), jit = (i > 0 && i < NT && j > 0 && j < NV) ? 0.012 : 0;
        const x = Math.sin(th) * w + (rnd() - 0.5) * jit, y = v + (rnd() - 0.5) * jit;
        let z = Math.cos(th) * w * 1.08 * (y < -0.95 ? 1 - 0.3 * (-0.95 - y) / 0.4 : 1);
        if (Math.cos(th) > 0) z += feat(x, y) * Math.cos(th) ** 0.5;
        // orelhas
        const side = Math.abs(th) / Math.PI; let xx = x;
        if (side > 0.42 && side < 0.62) xx += Math.sign(x) * 0.09 * g(0, y, 0, -0.08, 1, 0.13) * Math.sin((side - 0.42) / 0.2 * Math.PI);
        V.push([xx, y, z]);
      }
    }
    const idx = (i, j) => j * (NT + 1) + i;
    for (let j = 0; j < NV; j++) for (let i = 0; i < NT; i++) {
      const a = idx(i, j), b = idx(i + 1, j), c = idx(i, j + 1), d = idx(i + 1, j + 1);
      if ((i + j) % 2) { T.push([a, b, d], [a, d, c]); } else { T.push([a, b, c], [b, d, c]); }
    }
    // pescoço
    const base = V.length, NN = 14;
    for (let j = 0; j <= 3; j++) for (let i = 0; i <= NN; i++) { const th = (-0.66 + i / NN * 1.32) * Math.PI, y = -1.1 - j * 0.22, r = 0.38 + j * 0.03; V.push([Math.sin(th) * r, y, Math.cos(th) * r * 0.9]); }
    for (let j = 0; j < 3; j++) for (let i = 0; i < NN; i++) { const a = base + j * (NN + 1) + i; T.push([a, a + 1, a + NN + 1], [a + 1, a + NN + 2, a + NN + 1]); }
    this.hV = V; this.hT = T;
  }
  drawHuman(ctx, cx, cy, S, rot, hue, lv, flick) {
    const { cyw, syw, cp, sp } = rot, cam = 4.2, t = this.t;
    const open = this.state === 'speaking' ? Math.min(1, lv * 1.4) : 0;
    this.jaw = (this.jaw || 0) + (open - (this.jaw || 0)) * 0.45; const jaw = this.jaw;
    const tf = ([x, y, z]) => {
      if (y < -0.64 && y > -1.3) { const k = Math.min(1, (-0.64 - y) / 0.06) * Math.max(0, 1 - Math.max(0, -1.05 - y) / 0.25); y -= jaw * 0.13 * k * Math.exp(-(x * x) / 0.6); }
      if (this.glitch && y > this.glitch.y0 && y < this.glitch.y0 + this.glitch.hgt) x += this.glitch.off;
      const X = x * cyw + z * syw; let Z = -x * syw + z * cyw; const Y = y * cp - Z * sp; Z = y * sp + Z * cp; return [X, Y, Z];
    };
    const Pv = this.hV.map(tf);
    const pr = p => { const f = cam / (cam - p[2]); return [cx + p[0] * S * f, cy - p[1] * S * f]; };
    const P2 = Pv.map(pr);
    const L = [-0.45, 0.55, 0.7], ln = Math.hypot(...L); L[0] /= ln; L[1] /= ln; L[2] /= ln;
    const tris = [];
    for (const [a, b, c] of this.hT) {
      const A = P2[a], B = P2[b], C = P2[c];
      if ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < 0) continue; // face de trás
      const pa = Pv[a], pb = Pv[b], pc = Pv[c];
      const ux = pb[0] - pa[0], uy = pb[1] - pa[1], uz = pb[2] - pa[2], vx = pc[0] - pa[0], vy = pc[1] - pa[1], vz = pc[2] - pa[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const diff = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]), rim = Math.pow(1 - nz, 2.5);
      const Hx = L[0], Hy = L[1], Hz = L[2] + 1, Hl = Math.hypot(Hx, Hy, Hz); const spec = Math.pow(Math.max(0, (nx * Hx + ny * Hy + nz * Hz) / Hl), 28) * 0.55;
      tris.push({ A, B, C, z: (pa[2] + pb[2] + pc[2]) / 3, lit: 0.16 + diff * 0.72 + rim * 0.4, spec, y: (this.hV[a][1] + this.hV[b][1] + this.hV[c][1]) / 3 });
    }
    tris.sort((p, q) => p.z - q.z);
    // brilho de fundo
    const bg = ctx.createRadialGradient(cx, cy, S * 0.3, cx, cy, S * 1.9); bg.addColorStop(0, `hsla(${hue},100%,55%,${0.22 + lv * 0.15})`); bg.addColorStop(1, 'transparent');
    ctx.fillStyle = bg; ctx.fillRect(cx - S * 2, cy - S * 2, S * 4, S * 4);
    const scanY = ((t * 0.4) % 1) * 3 - 1.6;
    ctx.lineJoin = 'round';
    for (const tr of tris) {
      const scan = Math.exp(-((tr.y - scanY) ** 2) / 0.004) * 0.25;
      const l = Math.min(1, tr.lit + scan) * flick;
      ctx.beginPath(); ctx.moveTo(tr.A[0], tr.A[1]); ctx.lineTo(tr.B[0], tr.B[1]); ctx.lineTo(tr.C[0], tr.C[1]); ctx.closePath();
      ctx.fillStyle = `hsla(${hue + 6 - l * 10},${92 - l * 12}%,${12 + l * 50 + tr.spec * 30}%,0.97)`; ctx.fill();
      ctx.strokeStyle = `hsla(${hue},100%,${40 + l * 40}%,0.35)`; ctx.lineWidth = 0.6; ctx.stroke();
    }
    // boca (abre com a voz)
    const lip = (x, y) => pr(tf([x, y, this.hW(y) * 1.08 + this.hFeat(x, y) + 0.01]));
    const up = [-0.17, -0.09, 0, 0.09, 0.17].map(x => lip(x, -0.635 + Math.abs(x) * 0.06));
    const lo = [0.17, 0.09, 0, -0.09, -0.17].map(x => lip(x, -0.65 + Math.abs(x) * 0.05));
    ctx.beginPath(); [...up, ...lo].forEach((p, k) => k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath();
    ctx.fillStyle = `rgba(2,8,22,${0.6 + jaw * 0.4})`; ctx.fill();
    if (jaw > 0.08) { const m = [(up[2][0] + lo[2][0]) / 2, (up[2][1] + lo[2][1]) / 2]; const gg = ctx.createRadialGradient(m[0], m[1], 0, m[0], m[1], S * 0.12); gg.addColorStop(0, `rgba(255,150,60,${0.35 * jaw})`); gg.addColorStop(1, 'transparent'); ctx.fillStyle = gg; ctx.fill(); }
    ctx.strokeStyle = `hsla(${hue},100%,75%,0.5)`; ctx.lineWidth = 1; ctx.stroke();
    // olhos: pálpebra amendoada + íris laranja brilhando
    for (const sg of [-1, 1]) {
      const ex = 0.3 * sg, ey = 0.06;
      const z0 = (x, y) => this.hW(y) * 1.08 + this.hFeat(x, y) + 0.02;
      const op = 1 - this.blink * 0.95;
      const lid = [];
      for (let k = 0; k <= 12; k++) { const a = Math.PI - k / 12 * Math.PI; const x = ex + Math.cos(a) * 0.12, y = ey + Math.sin(a) * 0.05 * op; lid.push(pr(tf([x, y, z0(x, y)]))); }
      for (let k = 1; k < 12; k++) { const a = -k / 12 * Math.PI; const x = ex - Math.cos(a) * 0.12, y = ey + Math.sin(a) * 0.035 * op; lid.push(pr(tf([x, y, z0(x, y)]))); }
      ctx.beginPath(); lid.forEach((p, k) => k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath();
      ctx.fillStyle = 'rgba(2,10,28,0.92)'; ctx.fill(); ctx.strokeStyle = `hsla(${hue},100%,70%,0.55)`; ctx.lineWidth = 1; ctx.stroke();
      const ix = ex + this.gaze.x * 0.03, iy = ey + this.gaze.y * 0.012;
      const p = pr(tf([ix, iy, z0(ix, iy) + 0.01])); const r = S * 0.034;
      ctx.save(); ctx.clip(); ctx.globalCompositeOperation = 'lighter';
      const ig = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * 1.6); ig.addColorStop(0, `rgba(255,230,170,${op})`); ig.addColorStop(0.3, `rgba(255,150,40,${op})`); ig.addColorStop(1, 'rgba(255,80,10,0)');
      ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(p[0], p[1], r * 1.6, 0, 7); ctx.fill(); ctx.restore();
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const halo = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * 6); halo.addColorStop(0, `rgba(255,140,40,${0.4 * op * (0.8 + lv * 0.4)})`); halo.addColorStop(1, 'transparent');
      ctx.fillStyle = halo; ctx.fillRect(p[0] - r * 6, p[1] - r * 6, r * 12, r * 12); ctx.restore();
    }
    // base / pedestal de luz
    const by = cy + S * 2.0;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const pg = ctx.createLinearGradient(cx - S * 0.8, 0, cx + S * 0.8, 0); pg.addColorStop(0, 'transparent'); pg.addColorStop(0.5, `hsla(${hue},100%,65%,${0.7 + lv * 0.3})`); pg.addColorStop(1, 'transparent');
    ctx.fillStyle = pg; ctx.fillRect(cx - S * 0.8, by, S * 1.6, 2);
    ctx.fillStyle = `rgba(255,150,50,${0.6 + lv * 0.4})`; ctx.fillRect(cx - S * 0.12 - lv * S * 0.2, by - 1, S * 0.24 + lv * S * 0.4, 4);
    ctx.restore();
    // partículas
    if (!this.dust) this.dust = Array.from({ length: 60 }, () => ({ x: (Math.random() - 0.5) * 2.6, y: Math.random() * 3 - 1.5, v: 0.05 + Math.random() * 0.15, s: Math.random() * 1.6 + 0.4 }));
    for (const d of this.dust) { d.y += d.v * 0.016 * (1 + lv * 3); if (d.y > 1.5) { d.y = -1.5; d.x = (Math.random() - 0.5) * 2.6; } ctx.fillStyle = `hsla(${hue},100%,75%,${0.45 * (1 - Math.abs(d.y) / 1.5)})`; ctx.fillRect(cx + d.x * S, cy - d.y * S, d.s, d.s); }
  }
  setMode(m) { this.opts.mode = m; }
  setLevel(v) { this.level = Math.max(0, Math.min(1, v)); }
  setState(s) { this.state = s; const b = this.tint ?? 200; this.hueT = s === 'thinking' ? (this.tint != null ? b + 20 : 38) : s === 'listening' ? b - 8 : s === 'error' ? 355 : b; }
  setTint(h) { this.tint = h; this.setState(this.state); }
  start() { if (this.running) return; this.running = true; this.last = performance.now(); let lastF = 0; const loop = n => { if (!this.running) return; requestAnimationFrame(loop); if (document.hidden || n - lastF < 1000 / PERF.fps - 2) return; lastF = n; this.frame(n); }; requestAnimationFrame(loop); }
  stop() { this.running = false; }
  frame(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.t += dt;
    if (!this.w || this.cv.width === 0) this.resize();
    const { ctx, w, h } = this; const t = this.t;
    this.lvlS += (this.level - this.lvlS) * (this.level > this.lvlS ? 0.5 : 0.18);
    this.hue += (this.hueT - this.hue) * 0.06;
    // piscar
    this.nextBlink -= dt; if (this.nextBlink <= 0) { this.blinkT = 0; this.nextBlink = 2.5 + Math.random() * 4; }
    if (this.blinkT !== undefined) { this.blinkT += dt; this.blink = Math.sin(Math.min(1, this.blinkT / 0.16) * Math.PI); if (this.blinkT > 0.16) { this.blinkT = undefined; this.blink = 0; } }
    // olhar
    this.nextGaze -= dt; if (this.nextGaze <= 0) { this.gaze.tx = (Math.random() - 0.5) * 1.6; this.gaze.ty = (Math.random() - 0.5) * 0.8; this.nextGaze = 1.2 + Math.random() * 2.8; if (this.state === 'thinking') this.gaze.ty = 0.7; }
    this.gaze.x += (this.gaze.tx - this.gaze.x) * 0.08; this.gaze.y += (this.gaze.ty - this.gaze.y) * 0.08;
    // glitch ocasional
    if (!this.glitch && Math.random() < (this.state === 'thinking' ? 0.03 : 0.006)) this.glitch = { y0: -1.3 + Math.random() * 2.2, hgt: 0.05 + Math.random() * 0.2, off: (Math.random() - 0.5) * 0.18, life: 0.06 + Math.random() * 0.12 };
    if (this.glitch && (this.glitch.life -= dt) <= 0) this.glitch = null;

    ctx.clearRect(0, 0, w, h);
    const hudOn = this.opts.hud;
    const S = (hudOn ? Math.min(w, h) / 4.3 : Math.min(w * 0.36, h * 0.3)) * this.opts.scale, cx = w / 2, cy = hudOn ? h * 0.5 : h * 0.46;
    const lv = this.lvlS, speaking = this.state === 'speaking';
    const yaw = Math.sin(t * 0.33) * 0.28 + this.gaze.x * 0.12 + (speaking ? Math.sin(t * 2.3) * 0.04 * lv : 0);
    const pitch = Math.sin(t * 0.21) * 0.06 - this.gaze.y * 0.05 + (speaking ? Math.sin(t * 5.1) * 0.03 * lv : 0);
    const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const mouth = speaking ? lv : lv * 0.2;
    const flick = 0.88 + Math.random() * 0.12;
    const scanY = ((t * 0.45) % 1) * 3.2 - 1.9;
    const hue = this.hue;

    // feixe de projeção
    if (this.opts.beam && !hudOn) {
      const by = cy + S * 2.05;
      const gr = ctx.createLinearGradient(0, by, 0, cy - S * 0.6);
      gr.addColorStop(0, `hsla(${hue},100%,65%,0.32)`); gr.addColorStop(0.6, `hsla(${hue},100%,60%,0.07)`); gr.addColorStop(1, 'transparent');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(cx - S * 0.18, by); ctx.lineTo(cx - S * 1.15, cy - S * 0.7); ctx.lineTo(cx + S * 1.15, cy - S * 0.7); ctx.lineTo(cx + S * 0.18, by); ctx.closePath(); ctx.fill();
      // emissor
      ctx.save(); ctx.translate(cx, by); ctx.scale(1, 0.28);
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.strokeStyle = `hsla(${hue},100%,70%,${0.5 - i * 0.13})`; ctx.lineWidth = 1.2; ctx.setLineDash(i === 1 ? [4, 6] : []); ctx.lineDashOffset = -t * 30 * (i + 1); ctx.arc(0, 0, S * (0.3 + i * 0.16), 0, Math.PI * 2); ctx.stroke(); }
      ctx.setLineDash([]); const eg = ctx.createRadialGradient(0, 0, 0, 0, 0, S * 0.3); eg.addColorStop(0, `hsla(${hue},100%,85%,${0.8 + lv * 0.2})`); eg.addColorStop(1, 'transparent'); ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(0, 0, S * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // aura
    const ag = ctx.createRadialGradient(cx, cy, S * 0.2, cx, cy, S * 1.6);
    ag.addColorStop(0, `hsla(${hue},100%,60%,${0.1 + lv * 0.12})`); ag.addColorStop(1, 'transparent');
    ctx.fillStyle = ag; ctx.fillRect(0, 0, w, h);
    if (hudOn) this.drawHud(ctx, cx, cy, S, t, hue, lv, flick);
    if (this.opts.mode === 'holo3d' && window.Head3D && Head3D.ready) {
      const size = S * 2.75;
      const img = Head3D.render(size * this.dpr, { yaw, pitch, mouth: speaking ? lv : lv * 0.2, blink: this.blink, hue, t, gx: this.gaze.x, gy: this.gaze.y, flick, dt, state: this.state });
      if (img) {
        ctx.globalCompositeOperation = 'lighter';
        if (this.glitch) { // falha holográfica: fatia deslocada
          ctx.drawImage(img, cx - size / 2, cy - size * 0.52, size, size);
          const gy0 = cy - size * 0.52 + (this.glitch.y0 + 1.3) / 2.2 * size, gh = this.glitch.hgt * size * 0.5;
          ctx.drawImage(img, 0, (gy0 - (cy - size * 0.52)) / size * img.height, img.width, gh / size * img.height, cx - size / 2 + this.glitch.off * size, gy0, size, gh);
        } else ctx.drawImage(img, cx - size / 2, cy - size * 0.52, size, size);
        // base do pescoço / pedestal de luz
        const py = cy + size * 0.47, pg = ctx.createRadialGradient(cx, py, 0, cx, py, S * 0.9);
        pg.addColorStop(0, `hsla(${hue},100%,70%,${0.35 + lv * 0.3})`); pg.addColorStop(1, 'transparent');
        ctx.save(); ctx.translate(cx, py); ctx.scale(1, 0.18); ctx.translate(-cx, -py); ctx.fillStyle = pg; ctx.fillRect(cx - S, py - S, S * 2, S * 2); ctx.restore();
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = 'rgba(2,6,13,0.10)'; for (let y = (t * 20) % 4; y < h; y += 4) ctx.fillRect(0, y, w, 1);
        return;
      }
    }
    if (this.opts.mode === 'human' || this.opts.mode === 'holo3d') {
      this.drawHuman(ctx, cx, cy - S * 0.05, S * 1.05, { cyw, syw, cp, sp }, hue, lv, flick);
      ctx.fillStyle = 'rgba(2,6,13,0.12)'; for (let y = (t * 20) % 4; y < h; y += 4) ctx.fillRect(0, y, w, 1);
      return;
    }
    if (this.opts.mode === 'mask') {
      ctx.globalCompositeOperation = 'lighter';
      this.drawMask(ctx, cx, cy, S * 1.0, { cyw, syw, cp, sp }, hue, lv, flick, scanY);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(2,6,13,0.16)';
      for (let y = (t * 20) % 4; y < h; y += 4) ctx.fillRect(0, y, w, 1);
      return;
    }

    ctx.globalCompositeOperation = 'lighter';
    const cam = 4.2;
    const proj = [];
    const P = this.pts;
    for (let i = 0; i < P.length; i++) {
      const p = P[i]; let x = p.x, y = p.y, z = p.z, a = p.a;
      // boca/mandíbula
      if (mouth > 0.01 && y < -0.62 && y > -1.5) {
        const k = Math.min(1, (-0.62 - y) / 0.06) * Math.exp(-(x * x) / 0.35);
        y -= mouth * 0.11 * k; if (p.t === 6) y -= mouth * 0.02;
      }
      if (p.t === 2 || p.t === 3) { // olhos
        const ecx = x > 0 ? 0.31 : -0.31;
        if (p.t === 3) { x += this.gaze.x * 0.035; y += this.gaze.y * 0.02; a = 1 - this.blink; }
        y = 0.065 + (y - 0.065) * (1 - this.blink * 0.92);
        if (p.t === 2 && y > 0.065) y -= this.blink * 0.01; void ecx;
      }
      if (this.glitch && y > this.glitch.y0 && y < this.glitch.y0 + this.glitch.hgt) x += this.glitch.off;
      // rotação
      let X = x * cyw + z * syw, Z = -x * syw + z * cyw;
      let Y = y * cp - Z * sp; Z = y * sp + Z * cp;
      const pf = cam / (cam - Z);
      const sx = cx + X * S * pf, sy = cy - Y * S * pf;
      // brilho por profundidade e tipo
      let b = a * (0.35 + 0.65 * Math.max(0, (Z + 1) / 2)) * flick;
      const scan = Math.exp(-((y - scanY) ** 2) / 0.004);
      b += scan * 0.55;
      if (p.t === 3) b = (0.9 + lv * 0.4) * (1 - this.blink);
      proj.push(sx, sy, b, pf, p.t);
    }
    const sz = Math.max(1, S / 170);
    for (let i = 0; i < proj.length; i += 5) {
      const b = proj[i + 2]; if (b <= 0.02) continue;
      const tp = proj[i + 4];
      const light = tp === 3 ? 88 : tp === 1 || tp === 2 || tp === 6 ? 74 : 62;
      ctx.fillStyle = `hsla(${hue + (tp === 3 ? 8 : 0)},100%,${light}%,${Math.min(1, b)})`;
      const s = sz * proj[i + 3] * (tp === 3 ? 1.5 : tp === 4 || tp === 5 ? 0.8 : 1);
      ctx.fillRect(proj[i] - s / 2, proj[i + 1] - s / 2, s, s);
    }
    // aberração cromática durante glitch
    if (this.glitch) {
      ctx.fillStyle = 'rgba(255,60,90,0.35)';
      for (let i = 0; i < proj.length; i += 15) ctx.fillRect(proj[i] + 3, proj[i + 1], sz, sz);
    }
    // anéis orbitais
    if (this.opts.rings && !hudOn) {
      const spd = this.state === 'thinking' ? 2.2 : this.state === 'listening' ? 1.2 : 0.35;
      for (const q of this.ring) {
        const R = [1.32, 1.5, 1.72][q.r] * (1 + lv * 0.06 * (q.r + 1));
        const tilt = [0.22, -0.32, 0.12][q.r];
        const ang = q.a + t * spd * (q.r === 1 ? -1 : 1) * (0.6 + q.r * 0.25);
        let X = Math.cos(ang) * R, Z = Math.sin(ang) * R, Y = Z * tilt - 0.05;
        Z = Z * Math.cos(tilt);
        const pf = cam / (cam - Z * 0.6);
        if (!q.dash) continue;
        const b = (0.18 + 0.4 * ((Z / R + 1) / 2)) * (q.r === 1 ? 1.2 : 0.8) * flick;
        ctx.fillStyle = `hsla(${hue},100%,70%,${b})`;
        const s = sz * pf * (q.r === 1 ? 1.8 : 1.1);
        ctx.fillRect(cx + X * S * pf - s / 2, cy - Y * S * pf - s / 2, s, s);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    // linhas de varredura no rosto
    ctx.fillStyle = 'rgba(2,6,13,0.18)';
    for (let y = (t * 20) % 4; y < h; y += 4) ctx.fillRect(0, y, w, 1);
  }
}
window.HoloFace = HoloFace;
