/* ===== Música (celular e PC) + poderes do app de PC ===== */
const Music = (() => {
  let cur = null;
  async function find(q) {
    const D = Store.d, s = D.settings;
    if (window.jarvisDesktop) { const ids = await jarvisDesktop.ytSearch(q).catch(() => []); if (ids?.length) return ids[0]; }
    const key = s.ytKey || s.geminiKey;
    if (key) {
      const r = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&maxResults=1&q=${encodeURIComponent(q)}&key=${encodeURIComponent(key)}`).catch(() => null);
      if (r && r.ok) { const j = await r.json(); const id = j.items?.[0]?.id?.videoId; if (id) return { id, title: j.items[0].snippet.title }; }
    }
    if (s.geminiKey) { // pesquisa com o Google pelo Gemini
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(s.geminiModel || 'gemini-flash-latest')}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': s.geminiKey },
          body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: `Encontre o link do YouTube (youtube.com/watch?v=...) do clipe oficial ou áudio oficial de: ${q}. Responda só com o link.` }] }], tools: [{ google_search: {} }] }) });
        const j = await r.json(); const txt = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join(' ');
        const id = ytId(txt); if (id) return { id, title: q };
      } catch { }
    }
    return null;
  }
  async function play(q) {
    const v = await find(q);
    if (!v) return false;
    show(v.id, v.title || q); return true;
  }
  function show(id, title) {
    let p = $('musicPlayer');
    if (!p) { p = document.createElement('div'); p.id = 'musicPlayer'; p.className = 'music glass'; document.getElementById('hud').append(p); }
    p.innerHTML = `<div class="mp-head"><span class="mp-eq"><i></i><i></i><i></i><i></i></span><b>${esc(title)}</b><button class="x" id="mpX">×</button></div>
      <div class="yt-frame"><iframe id="mpF" src="https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&enablejsapi=1&rel=0" allow="autoplay; encrypted-media" allowfullscreen></iframe></div>
      <div class="mp-ctl"><button class="btn sm" id="mpP">⏯</button><button class="btn sm" id="mpM">▭ Minimizar</button><a class="btn sm" target="_blank" rel="noopener" href="https://music.youtube.com/watch?v=${id}">YouTube Music ↗</a></div>`;
    p.classList.remove('mini'); cur = { id, title, playing: true };
    $('mpX').onclick = stop;
    $('mpM').onclick = () => p.classList.toggle('mini');
    $('mpP').onclick = () => cmd(cur.playing ? 'pauseVideo' : 'playVideo');
  }
  function cmd(c) { const f = $('mpF'); if (!f) return; f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: c, args: [] }), '*'); if (cur) cur.playing = c === 'playVideo' ? true : c === 'pauseVideo' ? false : cur.playing; }
  function stop() { const p = $('musicPlayer'); if (p) p.remove(); cur = null; }
  function duck(on) { cmd(on ? 'mute' : 'unMute'); if (!on) cmd('setVolume'); }
  return { play, stop, cmd, duck, get playing() { return cur; } };
})();

const Desk = (() => {
  const D = () => Store.d, J = window.jarvisDesktop;
  let rec = null, recStart = 0, recTimer = null;
  async function startRec(silent) {
    if (!J) return App.toast('Gravar a tela só no app de PC');
    if (rec) return;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true });
      let mixed = stream;
      try { // mistura o microfone junto
        const mic = await navigator.mediaDevices.getUserMedia({ audio: true }); const a = FX.ac(), dst = a.createMediaStreamDestination();
        if (stream.getAudioTracks().length) a.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(dst);
        a.createMediaStreamSource(mic).connect(dst); mixed = new MediaStream([...stream.getVideoTracks(), ...dst.stream.getAudioTracks()]); mixed._mic = mic;
      } catch { }
      const chunks = []; const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ? 'video/webm;codecs=vp9,opus' : 'video/webm';
      rec = new MediaRecorder(mixed, { mimeType: mime, videoBitsPerSecond: 8e6 }); rec.ondataavailable = e => e.data.size && chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach(t => t.stop()); mixed._mic && mixed._mic.getTracks().forEach(t => t.stop());
        const f = await J.saveRecording(await new Blob(chunks, { type: 'video/webm' }).arrayBuffer(), 'webm');
        rec = null; badge(false); App.toast('🎬 Gravação salva em Vídeos\\Jarvis', 5000); App.showLinks([{ label: '📂 Abrir pasta da gravação', fn: () => J.showFile(f) }]);
      };
      rec.start(1000); recStart = Date.now(); badge(true); if (!silent) App.toast('⏺ Gravando a tela');
    } catch (e) { App.toast('Não consegui gravar: ' + e.message); rec = null; }
  }
  function stopRec() { if (rec && rec.state === 'recording') rec.stop(); }
  function badge(on) {
    let b = $('recBadge'); if (!on) { b && b.remove(); clearInterval(recTimer); return; }
    if (!b) { b = document.createElement('button'); b.id = 'recBadge'; b.className = 'rec-badge'; b.onclick = stopRec; document.getElementById('hud').append(b); }
    const u = () => { const s = Math.floor((Date.now() - recStart) / 1000); b.innerHTML = `<i></i> REC ${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')} · parar`; }; u(); recTimer = setInterval(u, 1000);
  }
  async function action(a, buttons) {
    if (!J && ['abrir_app', 'gravar_tela', 'otimizar_pc', 'print_tela', 'volume', 'midia'].includes(a.tipo)) { App.toast('Esse comando funciona no app de PC do Jarvis'); return; }
    switch (a.tipo) {
      case 'abrir_app': { const r = await J.openApp(a.app || ''); App.toast(r.ok ? `🚀 Abrindo ${r.target || a.app}` : `✗ ${r.err || 'Não encontrei ' + a.app}`); break; }
      case 'gravar_tela': (a.acao === 'parar' ? stopRec : startRec)(); break;
      case 'otimizar_pc': setTimeout(() => Panels.open('pc'), 300); break;
      case 'print_tela': { const r = await J.screenshot(true); App.ask('Analise este print da minha tela e me diga o que você vê e como pode me ajudar.', [{ kind: 'image', mime: 'image/jpeg', data: r.jpeg }]); break; }
      case 'volume': J.volume(a.acao || 'up'); break;
      case 'midia': J.media(a.acao || 'play'); break;
      case 'notion': {
        const s = D().settings;
        if (J && s.notionToken && s.notionPage) { const r = await J.notion({ token: s.notionToken, parent: s.notionPage, title: a.titulo, text: a.texto }); App.toast(r.ok ? '📓 Página criada no Notion' : '✗ Notion: ' + r.err, 5000); if (r.ok) buttons.push({ label: 'Abrir no Notion ↗', href: r.url }); }
        else { navigator.clipboard?.writeText(`${a.titulo}\n\n${a.texto}`); buttons.push({ label: 'Abrir Notion ↗ (texto copiado)', href: 'https://www.notion.so/new' }); }
        break;
      }
      case 'pesquisar': {
        const s = D().settings; if (!s.geminiKey) { App.toast('Pesquisa na internet usa o Gemini — adicione a chave'); break; }
        try {
          const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(s.geminiModel || 'gemini-flash-latest')}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': s.geminiKey },
            body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: `Pesquise na internet e responda em português do Brasil, de forma curta e falada (sem markdown, sem links), como o assistente Jarvis falando com ${D().profile.callName}: ${a.pergunta}` }] }], tools: [{ google_search: {} }] }) });
          const j = await r.json(); const txt = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join(' ').trim();
          const src = (j.candidates?.[0]?.groundingMetadata?.groundingChunks || []).slice(0, 4).map(c => c.web).filter(Boolean);
          if (txt) { App.waitThenSay(txt); if (src.length) App.showLinks(src.map(w => ({ label: '🔗 ' + (w.title || 'fonte'), href: w.uri }))); }
        } catch (e) { App.toast('Falha na pesquisa: ' + e.message); }
        break;
      }
      case 'rota': Nav.open(a.destino || ''); buttons.push({ label: '🗺 Abrir no Google Maps', href: 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(a.destino || '') }); break;
      case 'modo_carro': Nav.open(a.destino || ''); break;
      case 'telegram': {
        const s = D().settings; if (!s.tgToken || !s.tgChat) { App.toast('Configure o Telegram em Ajustes → Conexões'); break; }
        const r = await fetch(`https://api.telegram.org/bot${s.tgToken}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: s.tgChat, text: a.mensagem || '' }) }).catch(() => null);
        App.toast(r && r.ok ? '✓ Enviado no Telegram' : '✗ Falha no Telegram'); break;
      }
      case 'automacao': {
        const hooks = (D().settings.hooks || '').split('\n').map(l => l.split('|').map(x => x.trim())).filter(x => x[1]);
        const h = hooks.find(x => x[0].toLowerCase().includes(String(a.nome || '').toLowerCase())) || (hooks.length === 1 ? hooks[0] : null);
        if (!h) { App.toast('Automação não encontrada em Ajustes → Conexões'); break; }
        const r = await fetch(h[1], { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ origem: 'jarvis', nome: h[0], dados: a.dados || {}, quando: new Date().toISOString() }) }).catch(() => null);
        App.toast(r ? `⚡ Automação "${h[0]}" disparada` : '✗ Falha na automação'); break;
      }
      case 'discord': {
        const hook = D().settings.discordHook; if (!hook) { App.toast('Configure o webhook do Discord em Ajustes → Conexões'); break; }
        const r = await fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'J.A.R.V.I.S.', content: String(a.mensagem || '').slice(0, 1900) }) }).catch(() => null);
        App.toast(r && r.ok ? '✓ Enviado no Discord' : '✗ Falha no Discord'); break;
      }
    }
  }
  function init() {
    if (!J) return;
    document.body.classList.add('desktop');
    if (D().settings.sttMode !== 'ai') { D().settings.sttMode = 'ai'; Store.save(); } // no PC a fala é transcrita pela IA
    J.onSummon(() => { if ($('hud').classList.contains('active')) document.getElementById('btnMic').click(); });
    if (D().settings.autoRecord) setTimeout(() => startRec(true), 1500);
  }
  return { action, startRec, stopRec, init, get recording() { return !!rec; } };
})();
