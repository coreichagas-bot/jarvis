/* ===== Modo Carro: mapa holográfico + navegação curva a curva por voz =====
   Mapa: OpenStreetMap (tiles CARTO dark) · Rotas: OSRM · Endereços: Nominatim. Sem chave. */
const Nav = (() => {
  let map = null, routeLine = null, glowLine = null, me = null, destMk = null, watch = null, wake = null;
  let route = null, stepIdx = 0, spoken = {}, offCount = 0, dest = null, lastPos = null, active = false;
  const R = 6371e3, rad = x => x * Math.PI / 180;
  const dist = (a, b) => { const dl = rad(b[0] - a[0]), dn = rad(b[1] - a[1]); const h = Math.sin(dl / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  const fmtD = m => m >= 1000 ? (m / 1000).toFixed(m >= 10000 ? 0 : 1).replace('.', ',') + ' km' : (Math.round(m / 10) * 10) + ' m';
  const fmtT = s => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };

  function loadLeaflet() {
    if (window.L) return Promise.resolve();
    return new Promise((res, rej) => {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.append(css);
      const js = document.createElement('script'); js.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; js.onload = res; js.onerror = () => rej(new Error('Sem internet para carregar o mapa')); document.head.append(js);
    });
  }
  const here = () => new Promise((res, rej) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(p => res([p.coords.latitude, p.coords.longitude]), e => rej(new Error('Preciso da sua localização (GPS) para navegar.')), { enableHighAccuracy: true, timeout: 12000 }) : rej(new Error('GPS indisponível')));

  async function geocode(q, near) {
    const vb = near ? `&viewbox=${near[1] - 0.6},${near[0] + 0.6},${near[1] + 0.6},${near[0] - 0.6}` : '';
    const j = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&accept-language=pt-BR${vb}&q=${encodeURIComponent(q)}`).then(r => r.json());
    if (!j[0]) throw new Error('Não encontrei esse destino.');
    return { pos: [+j[0].lat, +j[0].lon], name: j[0].display_name.split(',').slice(0, 2).join(',') };
  }
  async function getRoute(from, to) {
    const u = `https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson&steps=true`;
    const j = await fetch(u).then(r => r.json());
    if (j.code !== 'Ok') throw new Error('Não consegui calcular a rota.');
    const r = j.routes[0];
    return { coords: r.geometry.coordinates.map(c => [c[1], c[0]]), dist: r.distance, dur: r.duration, steps: r.legs[0].steps.map(s => ({ loc: [s.maneuver.location[1], s.maneuver.location[0]], text: instr(s), short: arrow(s), dist: s.distance, name: s.name })) };
  }
  const MOD = { left: 'vire à esquerda', right: 'vire à direita', 'slight left': 'mantenha-se à esquerda', 'slight right': 'mantenha-se à direita', 'sharp left': 'vire acentuadamente à esquerda', 'sharp right': 'vire acentuadamente à direita', straight: 'siga em frente', uturn: 'faça o retorno' };
  function instr(s) {
    const m = s.maneuver, on = s.name ? ` na ${s.name}` : '', mod = MOD[m.modifier] || 'siga';
    switch (m.type) {
      case 'depart': return `Siga${s.name ? ' pela ' + s.name : ''}`;
      case 'arrive': return 'Você chegou ao destino';
      case 'roundabout': case 'rotary': return `Na rotatória, pegue a ${m.exit || 1}ª saída${on}`;
      case 'exit roundabout': case 'exit rotary': return `Saia da rotatória${on}`;
      case 'merge': return `Entre${on}`;
      case 'on ramp': return `Pegue o acesso${on}`;
      case 'off ramp': return `Pegue a saída${on}`;
      case 'fork': return `Na bifurcação, ${mod}${on}`;
      case 'end of road': return `No fim da via, ${mod}${on}`;
      case 'new name': case 'continue': return m.modifier && m.modifier !== 'straight' ? `${mod[0].toUpperCase() + mod.slice(1)}${on}` : `Continue${s.name ? ' pela ' + s.name : ''}`;
      default: return `${mod[0].toUpperCase() + mod.slice(1)}${on}`;
    }
  }
  function arrow(s) { const m = s.maneuver; if (m.type === 'arrive') return '🏁'; if (/roundabout|rotary/.test(m.type)) return '⟳'; return { left: '⬅', right: '➡', 'slight left': '↖', 'slight right': '↗', 'sharp left': '↰', 'sharp right': '↱', uturn: '↶' }[m.modifier] || '⬆'; }

  function ui() {
    let el = $('drive');
    if (el) return el;
    el = document.createElement('section'); el.id = 'drive'; el.className = 'drive';
    el.innerHTML = `<div id="dMap"></div>
      <div class="d-top glass"><div class="d-arrow" id="dArrow">⬆</div><div class="d-ins"><b id="dDist">—</b><span id="dText">Calculando rota...</span></div></div>
      <div class="d-bottom glass"><div><b id="dEta">—</b><small>chegada</small></div><div><b id="dLeft">—</b><small>restante</small></div><div><b id="dSpd">0</b><small>km/h</small></div>
        <button class="btn sm" id="dMic">🎙</button><button class="btn sm" id="dCenter">◎</button><button class="btn sm danger" id="dExit">Sair</button></div>
      <form class="d-search glass hidden" id="dSearch"><input id="dQ" placeholder="Para onde vamos?"><button class="btn primary sm">Ir</button></form>`;
    document.body.append(el);
    $('dExit').onclick = stop; $('dCenter').onclick = () => lastPos && map.setView(lastPos, 17);
    $('dMic').onclick = () => { stopUi(false); document.getElementById('btnMic').click(); };
    $('dSearch').onsubmit = e => { e.preventDefault(); const q = $('dQ').value.trim(); if (q) start(q); };
    return el;
  }
  function stopUi(full) { if (full) $('drive')?.classList.remove('on'); }

  async function open(q) {
    const el = ui(); el.classList.add('on'); active = true;
    try {
      await loadLeaflet();
      if (!map) {
        map = L.map('dMap', { zoomControl: false, attributionControl: true }).setView([-16.68, -49.25], 14);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
      }
      setTimeout(() => map.invalidateSize(), 200);
      const p = await here(); setMe(p); map.setView(p, 16);
      try { wake = await navigator.wakeLock?.request('screen'); } catch { }
      if (q) start(q); else { $('dSearch').classList.remove('hidden'); $('dText').textContent = 'Diga ou digite o destino'; $('dQ').focus(); }
    } catch (e) { $('dText').textContent = e.message; App.toast(e.message, 5000); }
  }
  function setMe(p) {
    lastPos = p;
    if (!me) me = L.marker(p, { icon: L.divIcon({ className: 'd-me', html: '<i></i>', iconSize: [26, 26] }) }).addTo(map); else me.setLatLng(p);
  }
  async function start(q) {
    $('dSearch').classList.add('hidden');
    try {
      const from = lastPos || await here();
      dest = typeof q === 'string' ? await geocode(q, from) : q;
      $('dText').textContent = 'Calculando rota para ' + dest.name;
      await reroute(from, true);
      if (!watch) watch = navigator.geolocation.watchPosition(onPos, () => { }, { enableHighAccuracy: true, maximumAge: 1000 });
    } catch (e) { $('dText').textContent = e.message; App.say(e.message); $('dSearch').classList.remove('hidden'); }
  }
  async function reroute(from, first) {
    route = await getRoute(from, dest.pos); stepIdx = 1; spoken = {}; offCount = 0;
    routeLine && routeLine.remove(); glowLine && glowLine.remove(); destMk && destMk.remove();
    glowLine = L.polyline(route.coords, { color: '#3ee0ff', weight: 14, opacity: 0.18 }).addTo(map);
    routeLine = L.polyline(route.coords, { color: '#7ff0ff', weight: 5, opacity: 0.95 }).addTo(map);
    destMk = L.marker(dest.pos, { icon: L.divIcon({ className: 'd-dest', html: '🏁', iconSize: [30, 30] }) }).addTo(map);
    if (first) map.fitBounds(routeLine.getBounds(), { padding: [60, 60] });
    const name = Store.d.profile.callName;
    if (first) App.say(`Rota traçada, ${name}. ${fmtD(route.dist).replace('km', 'quilômetros').replace(' m', ' metros')} até ${dest.name.split(',')[0]}, cerca de ${fmtT(route.dur)}. ${route.steps[0].text}.`);
    else App.say('Recalculando a rota.');
    show();
  }
  function show(dNext) {
    if (!route) return; const s = route.steps[Math.min(stepIdx, route.steps.length - 1)];
    $('dArrow').textContent = s.short; $('dText').textContent = s.text; $('dDist').textContent = dNext != null ? fmtD(dNext) : fmtD(s.dist);
    const left = lastPos ? remaining() : route.dist; const sec = route.dur * (left / route.dist);
    $('dLeft').textContent = fmtD(left); $('dEta').textContent = new Date(Date.now() + sec * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }
  function remaining() { let best = 0, bd = 1e9; route.coords.forEach((c, i) => { const d = dist(lastPos, c); if (d < bd) { bd = d; best = i; } }); let s = 0; for (let i = best; i < route.coords.length - 1; i++) s += dist(route.coords[i], route.coords[i + 1]); return s; }
  function offRoute(p) { let bd = 1e9; for (let i = 0; i < route.coords.length; i += 2) bd = Math.min(bd, dist(p, route.coords[i])); return bd; }
  function onPos(e) {
    if (!active || !route) return;
    const p = [e.coords.latitude, e.coords.longitude]; setMe(p); map.panTo(p, { animate: true });
    $('dSpd').textContent = Math.max(0, Math.round((e.coords.speed || 0) * 3.6));
    const s = route.steps[stepIdx]; if (!s) return;
    const d = dist(p, s.loc); show(d);
    const say = (k, t) => { if (!spoken[stepIdx + k]) { spoken[stepIdx + k] = 1; App.say(t); } };
    if (s.text.startsWith('Você chegou')) { if (d < 30) { say('a', `Você chegou ao destino, ${Store.d.profile.callName}. Bom trabalho na direção.`); setTimeout(stop, 6000); } return; }
    if (d < 900 && d > 600 && (e.coords.speed || 0) > 18) say('f', `Em ${fmtD(d).replace('km', 'quilômetro')}, ${s.text.toLowerCase()}.`);
    if (d < 320 && d > 120) say('m', `Em ${Math.round(d / 50) * 50} metros, ${s.text.toLowerCase()}.`);
    if (d < 45) { say('n', s.text + '.'); stepIdx++; show(); }
    if (offRoute(p) > 70) { if (++offCount >= 3) reroute(p, false).catch(() => { }); } else offCount = 0;
  }
  function stop() {
    active = false; if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; route = null;
    try { wake && wake.release(); } catch { } wake = null; stopUi(true);
  }
  return { open, stop, get active() { return active; } };
})();
