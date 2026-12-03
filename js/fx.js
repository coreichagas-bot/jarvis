/* ===== Efeitos: fundo animado, sons sintetizados, boot cinematográfico, música de abertura ===== */
const FX = (() => {
  let AC = null;
  const ac = () => { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); return AC; };

  // ---------- fundo: partículas + grade ----------
  function background(cv) {
    const ctx = cv.getContext('2d'); let w, h; const dots = [];
    const rs = () => { const d = PERF.dpr(); w = innerWidth; h = innerHeight; cv.width = w * d; cv.height = h * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
    rs(); addEventListener('resize', rs);
    for (let i = 0; i < (PERF.lite ? 30 : 70); i++) dots.push({ x: Math.random(), y: Math.random(), v: 0.002 + Math.random() * 0.01, s: Math.random() * 1.6 + 0.3 });
    let t = 0;
    PERF.loop(function () {
      if (document.body.classList.contains('bg-off')) return;
      t += PERF.lite ? 0.04 : 0.016; ctx.clearRect(0, 0, w, h);
      const g = ctx.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, Math.max(w, h) * 0.7);
      g.addColorStop(0, '#06233d'); g.addColorStop(0.5, '#03101f'); g.addColorStop(1, '#010409');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // grade em perspectiva no chão
      ctx.strokeStyle = 'rgba(62,224,255,0.06)'; ctx.lineWidth = 1;
      const hor = h * 0.72;
      for (let i = -12; i <= 12; i++) { ctx.beginPath(); ctx.moveTo(w / 2 + i * 30, hor); ctx.lineTo(w / 2 + i * 160, h); ctx.stroke(); }
      for (let k = 0; k < 9; k++) { const y = hor + Math.pow(((k + (t * 0.4) % 1) / 9), 2) * (h - hor); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      for (const d of dots) { d.y -= d.v * 0.1; if (d.y < 0) d.y = 1; ctx.fillStyle = `rgba(120,230,255,${0.15 + 0.3 * Math.sin(t + d.x * 9) ** 2})`; ctx.fillRect(d.x * w, d.y * h, d.s, d.s); }
    }, PERF.lite ? 20 : 30);
  }

  // ---------- sons sintetizados ----------
  function beep(f = 880, d = 0.08, type = 'sine', vol = 0.08) {
    try { const a = ac(), o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(vol, a.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + d);
      o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + d + 0.02); } catch { }
  }
  const sfx = {
    tap: () => beep(1320, 0.05, 'sine', 0.05),
    open: () => { beep(660, 0.07, 'triangle', 0.06); setTimeout(() => beep(990, 0.09, 'triangle', 0.06), 70); },
    listen: () => { beep(880, 0.06); setTimeout(() => beep(1320, 0.08), 60); },
    stop: () => { beep(1100, 0.06); setTimeout(() => beep(700, 0.08), 60); },
    error: () => { beep(220, 0.2, 'sawtooth', 0.05); },
    done: () => { beep(988, 0.08, 'sine', 0.06); setTimeout(() => beep(1480, 0.14, 'sine', 0.06), 90); }
  };
  function whoosh(dur = 2.2) {
    try {
      const a = ac(), len = a.sampleRate * dur, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1);
      const src = a.createBufferSource(); src.buffer = buf;
      const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2;
      bp.frequency.setValueAtTime(200, a.currentTime); bp.frequency.exponentialRampToValueAtTime(4000, a.currentTime + dur * 0.8);
      const g = a.createGain(); g.gain.setValueAtTime(0.0001, a.currentTime); g.gain.exponentialRampToValueAtTime(0.25, a.currentTime + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
      src.connect(bp).connect(g).connect(a.destination); src.start();
      // sub grave de "ignição"
      const o = a.createOscillator(), og = a.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(40, a.currentTime); o.frequency.exponentialRampToValueAtTime(120, a.currentTime + dur);
      og.gain.setValueAtTime(0.0001, a.currentTime); og.gain.exponentialRampToValueAtTime(0.3, a.currentTime + dur * 0.7); og.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur + 0.3);
      o.connect(og).connect(a.destination); o.start(); o.stop(a.currentTime + dur + 0.4);
    } catch { }
  }

  // ---------- música de abertura (arquivo do próprio usuário) ----------
  let music = null, musicTimer = null;
  async function playIntro(settings) {
    stopIntro(true);
    if (!settings.introOn) return false;
    const blob = await Store.loadIntro(); if (!blob) return settings.introYT ? playIntroYT(settings) : playRockIntro(settings);
    music = new Audio(URL.createObjectURL(blob)); music.volume = 0;
    try { await music.play(); } catch { return false; }
    const target = settings.introVolume ?? 0.8; let v = 0;
    const fi = setInterval(() => { v = Math.min(target, v + 0.05); if (music) music.volume = v; if (v >= target) clearInterval(fi); }, 80);
    musicTimer = setTimeout(() => fadeIntro(), (settings.introSeconds || 30) * 1000);
    return true;
  }
  // sem arquivo próprio: abertura de rock ORIGINAL sintetizada no aparelho (sem anúncio, sem direitos de terceiros)
  function playRockIntro(settings) {
    const a = ac(); if (a.state === 'suspended') a.resume();
    const out = a.createGain(); out.gain.value = 0; out.connect(a.destination);
    const vol = (settings.introVolume ?? 0.8) * 0.55; out.gain.linearRampToValueAtTime(vol, a.currentTime + 0.6);
    const dist = a.createWaveShaper(), curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 6) * 0.8; } dist.curve = curve; dist.oversample = '2x';
    const cab = a.createBiquadFilter(); cab.type = 'lowpass'; cab.frequency.value = 3200; dist.connect(cab); cab.connect(out);
    const noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate); const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const bpm = 108, beat = 60 / bpm, t0 = a.currentTime + 0.15, bars = Math.ceil(((settings.introSeconds || 30) + 3) / (beat * 4));
    const chord = (t, root, dur) => { [1, 1.5, 2].forEach((m, k) => { [0, 0.06].forEach(det => { const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = root * m * (1 + det / 100); const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16 / (k + 1), t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(dist); o.start(t); o.stop(t + dur + 0.05); }); }); };
    const kick = t => { const o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.25); };
    const hit = (t, f, len, v) => { const s = a.createBufferSource(); s.buffer = noiseBuf; const bp = a.createBiquadFilter(); bp.type = f > 5000 ? 'highpass' : 'bandpass'; bp.frequency.value = f; const g = a.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(bp); bp.connect(g); g.connect(out); s.start(t); s.stop(t + len + 0.02); };
    // riff original em Mi: E5 · E5 · G5 · A5 | E5 · D5 · B4 (power chords com abafado)
    const E = 82.41, G = 98, A = 110, D = 73.42, B = 61.74;
    const riff = [[0, E, 0.18], [0.5, E, 0.18], [1, G, 0.4], [1.5, A, 0.55], [2.5, E, 0.18], [3, D, 0.4], [3.5, B, 0.45]];
    for (let b = 0; b < bars; b++) {
      const bt = t0 + b * beat * 4, intro = b < 2;
      riff.forEach(([p, f, d]) => chord(bt + p * beat, f, d * beat * 2));
      if (!intro) for (let k = 0; k < 4; k++) { kick(bt + k * beat); if (k % 2) hit(bt + k * beat, 1800, 0.18, 0.5); }
      for (let k = 0; k < 8; k++) hit(bt + k * beat / 2, 8000, 0.04, intro ? 0.05 : 0.12);
      if (b === 1) for (let k = 0; k < 4; k++) hit(bt + 3 * beat + k * beat / 4, 1500, 0.1, 0.35); // virada da bateria
    }
    music = { synth: true, volume: vol, pause() { try { out.gain.cancelScheduledValues(a.currentTime); out.gain.setValueAtTime(0, a.currentTime); setTimeout(() => out.disconnect(), 100); } catch { } }, out };
    musicTimer = setTimeout(() => fadeIntro(), (settings.introSeconds || 30) * 1000);
    return true;
  }
  // opcional: clipe oficial no YouTube (pode ter anúncio) num mini player visível
  const BIB = 'pAgnJDJN4VA'; let yt = null;
  function ytCmd(func, args = []) { try { yt && yt.querySelector('iframe').contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), '*'); } catch { } }
  function playIntroYT(settings) {
    if (!navigator.onLine) return false;
    yt = document.createElement('div'); yt.className = 'intro-yt';
    yt.innerHTML = `<iframe src="https://www.youtube.com/embed/${BIB}?autoplay=1&playsinline=1&enablejsapi=1&controls=0&rel=0&modestbranding=1" allow="autoplay; encrypted-media" title="AC/DC - Back In Black"></iframe><div class="iy-t"><i></i><i></i><i></i> AC/DC — Back in Black</div><button class="iy-x" title="Parar música">×</button>`;
    document.body.append(yt); yt.querySelector('.iy-x').onclick = () => stopIntro(true);
    const vol = Math.round((settings.introVolume ?? 0.8) * 100);
    yt.querySelector('iframe').onload = () => { setTimeout(() => { ytCmd('setVolume', [vol]); ytCmd('playVideo'); }, 400); };
    music = { yt: true, volume: vol / 100, pause() { } };
    musicTimer = setTimeout(() => fadeIntro(), (settings.introSeconds || 30) * 1000);
    return true;
  }
  function duck(on) { if (music && music.synth) { const a = ac(); music.out.gain.setTargetAtTime(on ? music.volume * 0.15 : music.volume * 0.7, a.currentTime, 0.2); return; } if (music && music.yt) { ytCmd('setVolume', [on ? 12 : 60]); return; } if (music) music.volume = on ? 0.12 : 0.6; }
  function fadeIntro(ms = 2500) {
    if (!music) return; const m = music; music = null; clearTimeout(musicTimer);
    if (m.synth) { const a = ac(); m.out.gain.cancelScheduledValues(a.currentTime); m.out.gain.setValueAtTime(m.out.gain.value, a.currentTime); m.out.gain.linearRampToValueAtTime(0, a.currentTime + ms / 1000); setTimeout(() => m.out.disconnect(), ms + 200); return; }
    if (m.yt) { const el = yt; let v = Math.round(m.volume * 100); const iv = setInterval(() => { v -= 4; if (v <= 0) { clearInterval(iv); el && el.remove(); if (yt === el) yt = null; } else { const f = el && el.querySelector('iframe'); try { f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'setVolume', args: [v] }), '*'); } catch { } } }, 100); return; }
    const step = m.volume / (ms / 80); const iv = setInterval(() => { m.volume = Math.max(0, m.volume - step); if (m.volume <= 0.01) { clearInterval(iv); m.pause(); } }, 80);
  }
  function stopIntro(hard) { if (!music) return; if (hard) { music.pause(); if (music.yt && yt) { yt.remove(); yt = null; } music = null; clearTimeout(musicTimer); } else fadeIntro(); }

  // ---------- boot cinematográfico (fases) ----------
  function boot(cv, logEl, fillEl, pctEl, lines, durMs = 9000) {
    return new Promise(resolve => {
      const ctx = cv.getContext('2d'); const d = Math.min(devicePixelRatio || 1, 2);
      const W = cv.width = innerWidth * d, H = cv.height = innerHeight * d; ctx.setTransform(1, 0, 0, 1, 0, 0);
      const t0 = performance.now(); let done = false, li = 0; logEl.innerHTML = '';
      const hexes = []; for (let i = 0; i < 48; i++) hexes.push({ a: Math.random() * 6.28, r: 0.15 + Math.random() * 0.5, s: (Math.random() - 0.5) * 0.6, n: (Math.random() * 0xFFFF | 0).toString(16).toUpperCase().padStart(4, '0') });
      const finish = () => { if (done) return; done = true; resolve(); };
      FX._skipBoot = finish; let segBeep = 0;
      const C = (a) => `rgba(62,224,255,${a})`, O = (a) => `rgba(255,138,42,${a})`;
      const sm = (a, b, x) => Math.max(0, Math.min(1, (x - a) / (b - a)));
      (function loop(now) {
        if (done) return;
        const e = Math.min(1, (now - t0) / durMs), ts = now / 1000;
        const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.36;
        ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = 'rgba(1,4,9,0.38)'; ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'lighter';
        // ===== A: faixa de luz (flare) =====
        if (e < 0.16) {
          const k = sm(0, 0.12, e), x = -W * 0.2 + k * W * 1.4, a = Math.sin(Math.min(1, e / 0.16) * Math.PI);
          const g = ctx.createLinearGradient(0, 0, W, 0); g.addColorStop(0, 'transparent'); g.addColorStop(Math.max(0.01, Math.min(0.99, x / W)), `rgba(255,210,120,${a})`); g.addColorStop(1, 'transparent');
          ctx.fillStyle = g; ctx.fillRect(0, cy - 2 * d, W, 4 * d);
          const r = ctx.createRadialGradient(x, cy, 0, x, cy, 90 * d); r.addColorStop(0, `rgba(255,240,200,${a})`); r.addColorStop(0.2, `rgba(255,170,60,${a * 0.6})`); r.addColorStop(1, 'transparent');
          ctx.fillStyle = r; ctx.fillRect(x - 90 * d, cy - 90 * d, 180 * d, 180 * d);
          ctx.fillStyle = C(a * 0.5); ctx.fillRect(0, cy - 0.5 * d, W, 1 * d);
        }
        // ===== B: moldura "INICIANDO SISTEMA" + grade 3D =====
        const bIn = sm(0.1, 0.16, e), bOut = 1 - sm(0.32, 0.38, e), bA = bIn * bOut;
        if (bA > 0) {
          const fw = Math.min(W * 0.8, 560 * d), fh = 46 * d, fx = cx - fw / 2, fy = cy - fh / 2, cut = 14 * d;
          ctx.strokeStyle = C(0.9 * bA); ctx.lineWidth = 1.5 * d; ctx.shadowColor = '#3ee0ff'; ctx.shadowBlur = 10 * d;
          ctx.beginPath(); ctx.moveTo(fx - 60 * d, fy - 22 * d); ctx.lineTo(fx + fw * 0.35, fy - 22 * d); ctx.lineTo(fx + fw * 0.35 + 16 * d, fy - 6 * d); ctx.lineTo(fx + fw + cut, fy - 6 * d); ctx.lineTo(fx + fw + 60 * d, fy - 30 * d); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(fx + cut, fy); ctx.lineTo(fx + fw, fy); ctx.lineTo(fx + fw, fy + fh - cut); ctx.lineTo(fx + fw - cut, fy + fh); ctx.lineTo(fx, fy + fh); ctx.lineTo(fx, fy + cut); ctx.closePath(); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(fx - 80 * d, fy + fh + 14 * d); ctx.lineTo(fx + fw * 0.6, fy + fh + 14 * d); ctx.lineTo(fx + fw * 0.6 + 12 * d, fy + fh + 26 * d); ctx.lineTo(fx + fw + 80 * d, fy + fh + 26 * d); ctx.stroke();
          ctx.shadowBlur = 0; ctx.font = `600 ${12 * d}px Orbitron, sans-serif`; ctx.fillStyle = C(bA); ctx.fillText('INICIANDO SISTEMA', fx + 8 * d, fy - 30 * d);
          const n = 20, prog = sm(0.14, 0.34, e), gap = 4 * d, sw = (fw - 16 * d - gap * (n - 1)) / n;
          for (let i = 0; i < n; i++) { const on = i / n < prog; ctx.fillStyle = on ? C(0.85 * bA) : C(0.12 * bA); ctx.fillRect(fx + 8 * d + i * (sw + gap), fy + 9 * d, sw, fh - 18 * d); }
          if (Math.floor(prog * n) > segBeep) { segBeep = Math.floor(prog * n); beep(900 + segBeep * 40, 0.025, 'square', 0.012); }
          // painéis de grade em perspectiva passando
          for (let p = 0; p < 3; p++) {
            const px = W * (1.1 - ((e - 0.12) * 3.2 + p * 0.38) % 1.5), py = cy + (p - 1) * fh * 3.2, pw = W * 0.28, ph = fh * 2.2;
            ctx.strokeStyle = C(0.25 * bA); ctx.lineWidth = d;
            ctx.beginPath(); ctx.moveTo(px, py - ph / 2); ctx.lineTo(px + pw, py - ph / 2 - 18 * d); ctx.lineTo(px + pw, py + ph / 2 + 18 * d); ctx.lineTo(px, py + ph / 2); ctx.closePath(); ctx.stroke();
            for (let k = 1; k < 6; k++) { const xx = px + pw * k / 6, sk = 18 * d * k / 6; ctx.beginPath(); ctx.moveTo(xx, py - ph / 2 - sk); ctx.lineTo(xx, py + ph / 2 + sk); ctx.stroke(); }
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + pw, py); ctx.moveTo(px, py - ph / 2); ctx.lineTo(px + pw, py + ph / 2 + 18 * d); ctx.moveTo(px, py + ph / 2); ctx.lineTo(px + pw, py - ph / 2 - 18 * d); ctx.stroke();
          }
        }
        // ===== C: HUD circular (ciano + laranja) =====
        const cA = sm(0.32, 0.42, e);
        if (cA > 0) {
          ctx.save(); ctx.translate(cx, cy);
          const rings = [[0.42, 3, 0.4, 1], [0.55, 1.2, -0.25, 0], [0.7, 6, 0.15, 2], [0.86, 1.2, -0.1, 0], [1.0, 2.5, 0.07, 3]];
          rings.forEach(([rr, lw, sp, kind], i) => {
            const k = sm(0.32 + i * 0.03, 0.46 + i * 0.03, e); if (!k) return;
            const r = R * rr, rot = ts * sp;
            ctx.lineWidth = lw * d; ctx.shadowColor = '#3ee0ff'; ctx.shadowBlur = 10 * d;
            if (kind === 0) { ctx.setLineDash([3 * d, 7 * d]); ctx.strokeStyle = C(0.5 * k); ctx.beginPath(); ctx.arc(0, 0, r, rot, rot + Math.PI * 2 * k); ctx.stroke(); ctx.setLineDash([]); }
            else { const segs = kind === 2 ? [[0, 0.9], [1.2, 2.3], [2.6, 3.0], [3.4, 4.6], [5.0, 5.9]] : [[0, 1.5], [2.1, 3.9], [4.4, 5.8]];
              segs.forEach(([a0, a1], j) => { ctx.strokeStyle = (kind === 2 && j % 2) || (kind === 3 && j === 1) ? O(0.85 * k) : C(0.8 * k); ctx.shadowColor = ctx.strokeStyle; ctx.beginPath(); ctx.arc(0, 0, r, a0 + rot, a0 + rot + (a1 - a0) * k); ctx.stroke(); }); }
          });
          ctx.shadowBlur = 0; ctx.strokeStyle = C(0.4 * cA); ctx.lineWidth = d;
          for (let k = 0; k < 90; k++) { const a = k / 90 * Math.PI * 2 + ts * 0.05; const r1 = R * 0.92, r2 = r1 - (k % 5 ? 5 : 12) * d; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); ctx.stroke(); }
          ctx.font = `${9 * d}px Orbitron, monospace`; ctx.fillStyle = C(0.45 * cA);
          for (const hx of hexes) { const a = hx.a + ts * hx.s; ctx.fillText(hx.n, Math.cos(a) * R * (hx.r + 0.75) - 12 * d, Math.sin(a) * R * (hx.r + 0.75)); }
          // núcleo que pisca 3x antes de firmar (0.84–0.95)
          let core = sm(0.36, 0.5, e) * (1 - sm(0.5, 0.6, e) * 0.85);
          if (e > 0.84 && e < 0.95) core = (Math.floor((e - 0.84) / 0.11 * 6) % 2 === 0) ? 1 : 0.1;
          if (e >= 0.95) core = 0.35;
          const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.3); cg.addColorStop(0, `rgba(255,255,255,${core})`); cg.addColorStop(0.35, C(0.7 * core)); cg.addColorStop(1, 'transparent');
          ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 0, R * 0.3, 0, 7); ctx.fill();
          // varredura radial
          ctx.rotate(ts * 1.6); const sw = ctx.createLinearGradient(0, 0, R, 0); sw.addColorStop(0, C(0.3 * cA)); sw.addColorStop(1, 'transparent');
          ctx.fillStyle = sw; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, -0.22, 0.03); ctx.closePath(); ctx.fill();
          ctx.restore();
          // painéis laterais deslizando
          const pA = sm(0.55, 0.7, e);
          if (pA > 0) for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) {
            const pw = Math.min(W * 0.16, 170 * d), ph = 52 * d, x = sd < 0 ? -pw + pA * (pw + 16 * d) : W - pA * (pw + 16 * d), y = H * 0.22 + k * (ph + 14 * d);
            ctx.strokeStyle = C(0.6 * pA); ctx.lineWidth = d; ctx.strokeRect(x, y, pw, ph);
            for (let b = 0; b < 8; b++) { const bh = (0.2 + 0.8 * Math.abs(Math.sin(ts * 3 + b + k))) * (ph - 16 * d); ctx.fillStyle = b % 3 === 0 && k === 1 ? O(0.7 * pA) : C(0.6 * pA); ctx.fillRect(x + 8 * d + b * (pw - 16 * d) / 8, y + ph - 8 * d - bh, (pw - 16 * d) / 8 - 3 * d, bh); }
          }
        }
        ctx.globalCompositeOperation = 'source-over';
        while (li < lines.length && li / lines.length < e) { const p = document.createElement('div'); p.textContent = '> ' + lines[li++]; logEl.appendChild(p); if (logEl.children.length > 14) logEl.firstChild.remove(); }
        fillEl.style.width = (e * 100) + '%'; pctEl.textContent = Math.floor(e * 100) + '%';
        if (e >= 1) finish(); else requestAnimationFrame(loop);
      })(t0);
    });
  }

  return { background, sfx, beep, whoosh, playIntro, duck, fadeIntro, stopIntro, boot, ac };
})();
