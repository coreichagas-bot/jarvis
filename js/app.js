/* ===== J.A.R.V.I.S. — orquestração ===== */
const $ = id => document.getElementById(id);
const App = (() => {
  let face = null, obFace = null, busy = false, listening = false, speaking = false, endConv = false, emptyStreak = 0;
  let pendingAtt = null, hudStarted = false;
  const timer = { mode: 'timer', end: 0, remain: 0, running: false, label: '', start: 0, acc: 0 };

  // ---------- telas ----------
  function show(id) {
    document.querySelectorAll('.screen').forEach(s => { if (s.id !== id) { s.classList.remove('active', 'fadein'); } });
    const s = $(id); s.classList.add('active', 'fadein');
  }
  function toast(msg, ms = 2600) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), ms); }

  // ---------- ignição → boot ----------
  async function ignite() {
    FX.ac(); FX.sfx.listen();
    const D = Store.resume();
    show('boot');
    const name = D?.profile.callName;
    const lines = ['Inicializando núcleo de IA...', 'Carregando matriz neural', 'Calibrando sintetizador de voz pt-BR', 'Sincronizando protocolos de memória',
      'Verificando integridade dos sistemas: OK', 'Conectando módulos: WhatsApp · Instagram · YouTube', 'Montando interface holográfica', 'Modo estudante: pronto',
      'Criptografia local: AES ativa', D ? `Perfil identificado: ${name || Store.user}` : 'Nenhum perfil ativo', 'Todos os sistemas operacionais'];
    let musicOn = false;
    musicOn = await FX.playIntro(D ? D.settings : { introOn: true, introVolume: 0.8, introSeconds: 30 });
    if (!musicOn) FX.whoosh(1.4);
    // rosto se materializa + título letra a letra
    const dur = musicOn ? 11000 : 9000;
    const bf = new HoloFace($('bootFace'), { mode: (D && D.settings.faceMode) || 'holo3d', hud: false, beam: true, scale: 0.62 });
    $('bootFace').classList.remove('reveal'); $('bootTitle').innerHTML = ''; $('bootSub').classList.remove('on');
    bf.resize(); bf.start();
    const T = [];
    T.push(setTimeout(() => { $('bootFace').classList.add('reveal'); FX.whoosh(1.6); }, dur * 0.58));
    T.push(setTimeout(() => { $('bootTitle').innerHTML = 'J.A.R.V.I.S.'.split('').map((c, i) => `<span style="animation-delay:${i * 70}ms">${c}</span>`).join(''); 'JARVIS'.split('').forEach((c, i) => setTimeout(() => FX.beep(700 + i * 120, 0.06, 'square', 0.03), i * 140)); }, dur * 0.74));
    T.push(setTimeout(() => { $('bootSub').textContent = name ? `BEM-VINDO, ${name.toUpperCase()}` : 'ASSISTENTE PESSOAL'; $('bootSub').classList.add('on'); bf.setState('speaking'); let k = 0; const iv = setInterval(() => { bf.setLevel(Math.random() * 0.8); if (++k > 14) { clearInterval(iv); bf.setLevel(0); bf.setState('idle'); } }, 90); }, dur * 0.84));
    await FX.boot($('bootCanvas'), $('bootLog'), $('bootFill'), $('bootPct'), lines, dur);
    T.forEach(clearTimeout);
    $('bootFlash').classList.remove('on'); void $('bootFlash').offsetWidth; $('bootFlash').classList.add('on'); FX.beep(1568, 0.25, 'sine', 0.05);
    await new Promise(r => setTimeout(r, 350)); bf.stop();
    if (D) { if (!D.onboarded) startOnboarding(); else enterHud(true); }
    else { FX.stopIntro(); show('auth'); renderUserList(); }
  }

  // ---------- autenticação ----------
  function renderUserList() {
    const all = Store.users(), u = Object.keys(all).filter(x => !all[x].google), g = Object.keys(all).filter(x => all[x].google); const el = $('loginList');
    el.innerHTML = (u.length || g.length) ? 'Contas neste aparelho: ' + u.map(x => `<span class="user-pill">${esc(x)}</span>`).join('') + g.map(x => `<span class="user-pill g">G · ${esc(all[x].email || 'Google')}</span>`).join('') : 'Primeira vez? Toque em "Criar conta".';
    el.querySelectorAll('.user-pill.g').forEach(p => p.onclick = () => window.google?.accounts?.id?.prompt());
    el.querySelectorAll('.user-pill:not(.g)').forEach(p => p.onclick = () => { $('formLogin').user.value = p.textContent; $('formLogin').pass.focus(); });
    if (!u.length && !g.length) switchAuth('signup');
  }
  function switchAuth(t) {
    document.querySelectorAll('#authTabs .tab').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    $('formLogin').classList.toggle('hidden', t !== 'login'); $('formSignup').classList.toggle('hidden', t !== 'signup'); $('authErr').textContent = '';
  }
  async function doLogin(e) {
    e.preventDefault(); const f = e.target;
    try { const D = await Store.login(f.user.value, f.pass.value); FX.sfx.done(); f.reset(); D.onboarded ? enterHud(true, true) : startOnboarding(); }
    catch (err) { $('authErr').textContent = err.message; FX.sfx.error(); }
  }
  async function doSignup(e) {
    e.preventDefault(); const f = e.target;
    if (f.pass.value !== f.pass2.value) { $('authErr').textContent = 'As senhas não conferem.'; return; }
    try { await Store.signup(f.user.value, f.pass.value); FX.sfx.done(); f.reset(); startOnboarding(); }
    catch (err) { $('authErr').textContent = err.message; FX.sfx.error(); }
  }
  // ===== Entrar com Google (Google Identity Services) =====
  function initGoogle() {
    const id = window.JARVIS_CONFIG?.googleClientId;
    if (!id || !/^https:$/.test(location.protocol) && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => {
      google.accounts.id.initialize({ client_id: id, callback: onGoogle, ux_mode: 'popup' });
      google.accounts.id.renderButton($('gBtn'), { theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', locale: 'pt-BR', width: 300 });
      $('gWrap').classList.remove('hidden');
    };
    document.head.append(s);
  }
  function onGoogle(resp) {
    try {
      const b64 = resp.credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const p = JSON.parse(decodeURIComponent(escape(atob(b64))));
      if (p.aud !== window.JARVIS_CONFIG.googleClientId || p.exp * 1000 < Date.now()) throw new Error('Login do Google inválido');
      const D = Store.google(p); FX.sfx.done(); D.onboarded ? enterHud(true, true) : startOnboarding();
    } catch (e) { $('authErr').textContent = e.message; FX.sfx.error(); }
  }
  function logout(deleted) { Voice.stop(); FX.stopIntro(true); if (!deleted) Store.logout(); show('auth'); renderUserList(); switchAuth('login'); }

  // ---------- onboarding (o Jarvis pergunta) ----------
  let ob = 0;
  const OB = [
    { k: 'name', say: D => 'Olá. Eu sou o Jarvis, seu assistente pessoal. Antes de começarmos: como posso te chamar?',
      html: D => `<h2>Como posso te chamar?</h2><p>É assim que vou me dirigir a você.</p><div class="row"><input id="obName" placeholder="Seu nome ou apelido" value="${esc(D.profile.callName)}"><button class="btn sm" id="obMic" style="flex:0">🎙</button></div>`,
      ok: D => { const v = $('obName').value.trim(); if (!v) { toast('Me diga seu nome'); return false; } D.profile.callName = v[0].toUpperCase() + v.slice(1); return true; },
      init: () => { const m = $('obMic'); m.onclick = async () => { try { m.textContent = '…'; const t = await Voice.listen(Store.d, { onInterim: x => $('obName').value = x }); $('obName').value = t.replace(/^(me chama de|pode me chamar de|meu nome é|eu sou o|eu sou a|sou o|sou a)\s*/i, '').replace(/[.!]$/, ''); } catch (e) { toast(e.message); } m.textContent = '🎙'; }; } },
    { k: 'about', say: D => `Prazer, ${D.profile.callName}. Me conte um pouco sobre você: o que estuda, trabalha ou curte fazer. Assim eu personalizo tudo.`,
      html: D => `<h2>Sobre você</h2><p>Escola/série, trabalho, o que vende, hobbies, metas...</p> <label>Sua cidade (para o clima)<input id="obCity" placeholder="Ex.: Goiânia" value="${esc(D.profile.city || '')}"></label><textarea id="obAbout" placeholder="Ex.: Estou no 2º ano, curto Roblox e edição de vídeo, quero achar clientes...">${esc(D.profile.about)}</textarea>
        <div style="margin-top:8px">${['Estudos e provas', 'Achar clientes', 'Organizar a rotina', 'Games', 'Treino', 'Música', 'Programação', 'Edição de vídeo'].map(x => `<span class="tag">${x}</span>`).join('')}</div>`,
      init: () => document.querySelectorAll('#obBody .tag').forEach(t => t.onclick = () => { const a = $('obAbout'); a.value = (a.value ? a.value.trim() + ', ' : 'Interesses: ') + t.textContent.toLowerCase(); FX.sfx.tap(); }),
      ok: D => { D.profile.city = ($('obCity').value || '').trim(); D.profile.about = $('obAbout').value.trim(); if (D.profile.about) D.memory.push({ text: D.profile.about, at: Date.now() }); return true; } },
    { k: 'brain', say: D => 'Agora, meu cérebro. Posso usar o Gemini, do Google, que tem plano grátis, ou o GPT. Cole sua chave aqui.',
      html: D => `<h2>Cérebro do Jarvis</h2><p>Escolha a inteligência. O <b>Gemini</b> tem plano gratuito — crie sua chave em 1 minuto em <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>.</p>
        <div class="choice"><button data-p="gemini" class="${D.settings.provider === 'gemini' ? 'on' : ''}"><b>Gemini</b><small>grátis · vê vídeos</small></button><button data-p="openai" class="${D.settings.provider === 'openai' ? 'on' : ''}"><b>GPT</b><small>OpenAI · pago</small></button></div>
        <label>Chave da API<input id="obKey" type="password" placeholder="Cole aqui" value="${esc(D.settings.provider === 'openai' ? D.settings.openaiKey : D.settings.geminiKey)}"></label>
        <div class="row"><button class="btn sm" id="obTest">Testar conexão</button><button class="btn sm ghost" id="obCode">Tenho um código de amigo</button></div><p class="muted small" id="obRes"></p>`,
      init: () => {
        const D = Store.d;
        document.querySelectorAll('.choice button').forEach(b => b.onclick = () => { D.settings.provider = b.dataset.p; obGo(0); });
        const setKey = () => { const k = $('obKey').value.trim(); if (D.settings.provider === 'openai') D.settings.openaiKey = k; else D.settings.geminiKey = k; };
        $('obTest').onclick = async () => { setKey(); $('obRes').textContent = 'Conectando...'; try { const r = await AI.json(D, 'Responda {"frase":"frase curta e elegante de mordomo dizendo que o cérebro está online"}'); $('obRes').textContent = '✓ ' + (r?.frase || 'Online'); FX.sfx.done(); } catch (e) { $('obRes').textContent = '✗ ' + (e.message === 'NOKEY' ? 'Cole a chave' : e.message); FX.sfx.error(); } };
        $('obCode').onclick = () => { const c = prompt('Cole o código de configuração:'); if (!c) return; try { const o = JSON.parse(decodeURIComponent(escape(atob(c.trim().replace(/^JRV1\./, ''))))); Object.assign(D.settings, { provider: o.p || 'gemini', geminiKey: o.g || '', openaiKey: o.o || '', geminiModel: o.gm || D.settings.geminiModel, openaiModel: o.om || D.settings.openaiModel, ttsProvider: o.v || 'auto' }); obGo(0); toast('Configuração importada'); } catch { toast('Código inválido'); } };
        $('obKey').onchange = setKey;
      },
      ok: D => { const k = $('obKey').value.trim(); if (D.settings.provider === 'openai') D.settings.openaiKey = k; else D.settings.geminiKey = k; if (!k && !confirm('Sem chave o Jarvis não consegue pensar. Continuar mesmo assim?')) return false; return true; } },
    { k: 'voice', say: D => 'Escolha minha voz. Toque em testar para ouvir.',
      html: D => `<h2>Voz do Jarvis</h2><p>As vozes de IA são mais realistas. A do aparelho é grátis e funciona offline.</p>
        <div class="choice">${[['auto', 'Automática', 'melhor disponível'], ['gemini', 'Gemini', 'realista'], ['openai', 'OpenAI', 'realista'], ['device', 'Aparelho', 'grátis']].map(([k, l, s]) => `<button data-v="${k}" class="${D.settings.ttsProvider === k ? 'on' : ''}"><b>${l}</b><small>${s}</small></button>`).join('')}</div>
        <button class="btn sm" id="obVT">▶ Testar voz</button>`,
      init: () => { document.querySelectorAll('.choice button').forEach(b => b.onclick = () => { Store.d.settings.ttsProvider = b.dataset.v; document.querySelectorAll('.choice button').forEach(x => x.classList.toggle('on', x === b)); }); $('obVT').onclick = () => obSay(`${greetName()}, é uma honra estar a seu serviço. Esta é a minha voz.`); }, ok: () => true },
    { k: 'intro', say: D => 'Toda vez que você me abrir, posso tocar uma música de entrada. Escolha o arquivo de áudio que quiser.',
      html: D => `<h2>Música de abertura</h2><p>Escolha um MP3 seu (por exemplo, a sua <b>Back in Black</b>). Ela toca na animação de inicialização sempre que você abrir o Jarvis.</p>
        <div class="row"><button class="btn primary" id="obMus">🎵 Escolher música</button></div><p class="muted small" id="obMusInfo"></p>
        <label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="obIO" style="width:auto" ${D.settings.introOn ? 'checked' : ''}> Tocar ao abrir</label>`,
      init: () => {
        const info = () => Store.loadIntro().then(b => $('obMusInfo') && ($('obMusInfo').textContent = b ? '✓ ' + (b.name || 'Música salva') : 'Sem música: vou usar o efeito de ignição.')); info();
        $('obMus').onclick = () => pickRaw('audio/*', async f => { await Store.saveIntro(f); info(); FX.playIntro(Object.assign({}, Store.d.settings, { introOn: true, introSeconds: 8 })); });
        $('obIO').onchange = e => Store.d.settings.introOn = e.target.checked;
      }, ok: () => { FX.stopIntro(true); return true; } },
    { k: 'perm', say: D => 'Último passo: preciso de acesso ao microfone para conversarmos, e às notificações para seus lembretes.',
      html: D => `<h2>Permissões</h2><p>O Jarvis funciona melhor por voz.</p><div class="grid2"><button class="btn" id="obPM">🎙 Microfone</button><button class="btn" id="obPN">🔔 Notificações</button></div>${window.jarvisDesktop ? `<label class="ob-check"><input type="checkbox" id="obAS" ${D.settings.autoStart ? 'checked' : ''}> Iniciar o Jarvis junto com o Windows (opcional)</label>` : '<p class="muted small">Dica: instale o app pelo menu do navegador → <b>Adicionar à tela inicial</b>.</p>'}`,
      init: () => {
        $('obPM').onclick = async () => { try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach(t => t.stop()); $('obPM').textContent = '✓ Microfone'; } catch { toast('Microfone negado'); } };
        if ($('obAS')) $('obAS').onchange = e => { Store.d.settings.autoStart = e.target.checked; Store.save(); window.jarvisDesktop.autoStart(e.target.checked); };
        $('obPN').onclick = async () => { if (!('Notification' in window)) return toast('Sem suporte a notificações aqui'); const r = await Notification.requestPermission(); $('obPN').textContent = r === 'granted' ? '✓ Notificações' : 'Notificações negadas'; };
      }, ok: () => true }
  ];
  function startOnboarding() {
    ob = 0; show('onboard');
    if (!obFace) { obFace = new HoloFace($('obFace'), { density: 0.8, mode: 'dots', beam: true }); }
    obFace.resize(); obFace.start();
    obGo(0);
  }
  function obGo(delta) {
    const D = Store.d;
    if (delta > 0 && OB[ob].ok && OB[ob].ok(D) === false) return;
    Store.save(); ob = Math.max(0, ob + delta);
    if (ob >= OB.length) { D.onboarded = true; Store.save(); obFace.stop(); Voice.stop(); enterHud(true, true); return; }
    const st = OB[ob]; $('obStep').textContent = `PROTOCOLO ${String(ob + 1).padStart(2, '0')} / ${String(OB.length).padStart(2, '0')}`;
    $('obBody').innerHTML = st.html(D); st.init && st.init();
    $('obBack').style.visibility = ob ? 'visible' : 'hidden'; $('obNext').textContent = ob === OB.length - 1 ? 'Ativar Jarvis' : 'Continuar';
    $('obCard') && 0; document.querySelector('.ob-card').style.animation = 'none'; void document.querySelector('.ob-card').offsetWidth; document.querySelector('.ob-card').style.animation = '';
    if (delta >= 0) obSay(st.say(D));
  }
  function obSay(t) {
    Voice.speak(Store.d.settings, t, { onStart: () => obFace.setState('speaking'), onEnd: () => { obFace.setState('idle'); obFace.setLevel(0); } });
    const lv = () => { if (!obFace.running) return; obFace.setLevel(Voice.readLevel()); requestAnimationFrame(lv); }; lv();
  }

  // ---------- HUD ----------
  function greetName() { return Store.d.profile.callName || Store.user; }
  function enterHud(greet, fromLogin) {
    show('hud');
    if (!face) { face = new HoloFace($('face'), { hud: true, density: 1 }); }
    applyFace(); setTimeout(() => face.resize(), 50); face.start();
    $('convMode').checked = Store.d.settings.convMode !== false;
    refreshHud();
    if (!hudStarted) { hudStarted = true; hudLoop(); setInterval(tick, 1000); tick(); }
    handleShare(); Desk.init();
    if (greet) setTimeout(() => greeting(fromLogin), 400);
  }
  function applyFace() { const st = Store.d.settings; if (!st.faceV4) { st.faceV4 = true; st.faceMode = 'holo3d'; Store.save(); } if (face) face.setMode(['dots', 'mask', 'human', 'holo3d'].includes(Store.d.settings.faceMode) ? Store.d.settings.faceMode : 'holo3d'); }
  async function greeting(fromLogin) {
    const D = Store.d, h = new Date().getHours();
    setJ('Consultando satélites meteorológicos...'); setStatus('thinking');
    let w = null; try { w = await Promise.race([Weather.get(D, true), new Promise(r => setTimeout(() => r(null), 7000))]); } catch { }
    setStatus('idle'); refreshHud();
    const per = h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    const open = D.tasks.filter(t => !t.done).length;
    const today = D.events.filter(e => new Date(e.when).toDateString() === new Date().toDateString()).length;
    const extras = [];
    if (open) extras.push(`Você tem ${open} ${open > 1 ? 'tarefas pendentes' : 'tarefa pendente'}`);
    if (today) extras.push(`${today} ${today > 1 ? 'compromissos' : 'compromisso'} hoje`);
    const opts = [`${per}, ${greetName()}. Bem-vindo de volta. Todos os sistemas operacionais.`, `${per}, ${greetName()}. Sistemas online e à sua disposição.`, `${per}, ${greetName()}. Que bom te ver de novo. Tudo pronto por aqui.`];
    let t = opts[Math.floor(Math.random() * opts.length)];
    if (!D.history.length && fromLogin) t = `${per}, ${greetName()}. Sou o Jarvis. Pode falar comigo naturalmente: explico matérias, organizo seu dia, preparo mensagens no WhatsApp, procuro clientes, assisto vídeos com você e vejo fotos pela câmera.`;
    if (w) t += ' ' + Weather.speech(w);
    if (extras.length) t += ' ' + extras.join(' e ') + '.';
    t += ' Em que posso ajudar?';
    if (w) showDetail(`## Clima${w.city ? ' · ' + w.city : ''}\n**${w.temp}°C** · ${w.desc} · sensação ${w.feels}°C · umidade ${w.hum}% · vento ${w.wind} km/h\n\n` + w.days.map((d, i) => `- **${i ? new Date(d.date + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long' }) : 'Hoje'}:** ${d.desc}, ${d.min}°–${d.max}°, chuva ${d.rain}%`).join('\n'));
    setJ(t); speakOut(t, true);
  }

  function setStatus(s) {
    const dot = $('statusDot'), txt = $('statusTxt');
    dot.className = 'chk' + (s === 'thinking' ? ' busy' : s === 'listening' ? ' listen' : '');
    txt.textContent = s === 'thinking' ? 'PROCESSANDO...' : s === 'listening' ? 'OUVINDO...' : s === 'speaking' ? 'TRANSMITINDO VOZ' : 'TODOS OS SISTEMAS OPERACIONAIS';
    face && face.setState(s === 'speaking' ? 'speaking' : s);
    const m = $('btnMic'); m.classList.toggle('on', s === 'listening'); m.classList.toggle('busy', s === 'thinking');
  }
  function refreshHud() {
    const D = Store.d; if (!D) return; const s = D.settings, p = AI.activeProvider(s);
    $('stCore').textContent = p ? `NÚCLEO IA ${p === 'gemini' ? 'GEMINI' : 'GPT'} ATIVO` : 'NÚCLEO IA SEM CHAVE ⚠';
    const vp = Voice.provider(s); if (!(vp === 'piper' && window.PiperTTS && PiperTTS.loading && !PiperTTS.ready)) $('stVoice').textContent = vp === 'device' ? 'Aparelho' : vp === 'piper' ? 'Neural do app' : vp === 'openai' ? 'OpenAI ' + s.openaiVoice : 'Gemini ' + s.geminiVoice;
    if (vp === 'piper') Voice.warmPiper(s);
    const open = D.tasks.filter(t => !t.done).length; $('stTasks').textContent = open + ' abertas';
    const tb = $('taskBars'); if (tb) { tb.innerHTML = ''; for (let i = 0; i < 7; i++) { const d = new Date(); d.setDate(d.getDate() - 6 + i); const n = D.tasks.filter(t => t.done && new Date(t.at).toDateString() === d.toDateString()).length; const b = document.createElement('i'); b.style.height = (15 + Math.min(85, n * 20)) + '%'; tb.append(b); } }
    const nx = [...D.reminders.filter(r => !r.fired).map(r => ({ t: r.when, n: r.text })), ...D.events.filter(e => e.when > Date.now()).map(e => ({ t: e.when, n: e.title }))].sort((a, b) => a.t - b.t)[0];
    $('stNext').textContent = nx ? `${new Date(nx.t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} ${nx.n}` : 'Agenda livre';
    $('stMem').textContent = D.memory.length + ' fatos';
    const w = Weather.last; $('stWx').textContent = w ? `${w.temp}° ${w.desc}` : '—';
  }
  function setJ(t) { $('jvTxt').textContent = Voice.clean(t); }
  function setYou(t) { $('youTxt').textContent = t ? '“' + t + '”' : ''; }

  // anima nível de voz, onda e mini gráficos
  function hudLoop() {
    const wave = $('wave'), wc = wave.getContext('2d'); const sparks = [...document.querySelectorAll('.spark')]; const hist = [[], []];
    let micLvl = 0; App._micLvl = v => micLvl = v;
    const loop = () => {
      const lv = speaking ? Voice.readLevel() : listening ? Math.max(micLvl, 0.12 + Math.random() * 0.2) : 0;
      face && face.setLevel(lv);
      // onda (estilo referência: linha pontilhada com picos no centro)
      const d = Math.min(devicePixelRatio || 1, 2), W = wave.clientWidth, H = wave.clientHeight;
      if (wave.width !== W * d) { wave.width = W * d; wave.height = H * d; }
      wc.setTransform(d, 0, 0, d, 0, 0); wc.clearRect(0, 0, W, H);
      const n = 90, now = performance.now() / 1000;
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5) / n * W, c = 1 - Math.abs(i - n / 2) / (n / 2);
        const amp = (lv * 0.9 + 0.04) * Math.pow(c, 1.6) * (0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + now * 9) * Math.cos(i * 0.6 - now * 5)));
        const hh = Math.max(1, amp * H);
        wc.fillStyle = `rgba(62,224,255,${0.35 + c * 0.6})`; wc.shadowColor = '#3ee0ff'; wc.shadowBlur = 6;
        wc.fillRect(x - 0.9, H / 2 - hh / 2, 1.8, hh);
      }
      // sparklines
      sparks.forEach((cv, k) => {
        if (!cv.clientWidth) return; if (cv.width !== cv.clientWidth * d) { cv.width = cv.clientWidth * d; cv.height = cv.clientHeight * d; }
        const c = cv.getContext('2d'), w = cv.width, h = cv.height; hist[k].push(k === 0 ? lv : 0.3 + 0.2 * Math.sin(now * 2 + Math.random())); if (hist[k].length > 60) hist[k].shift();
        c.clearRect(0, 0, w, h); c.strokeStyle = '#3ee0ff'; c.lineWidth = d; c.beginPath(); hist[k].forEach((v, i) => { const x = i / 59 * w, y = h - v * h * 0.9 - 1; i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
      });
    };
    PERF.loop(loop, PERF.lite ? 24 : 40);
  }
  function tick() {
    const n = new Date();
    $('clock').textContent = n.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    $('date').textContent = n.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }).toUpperCase();
    $('stNet').textContent = navigator.onLine ? 'Online' : 'Offline';
    if (navigator.getBattery && !tick._b) { tick._b = 1; navigator.getBattery().then(b => { const u = () => $('stBatt').textContent = Math.round(b.level * 100) + '%' + (b.charging ? ' ⚡' : ''); u(); b.onlevelchange = u; b.onchargingchange = u; }); }
    checkReminders(); checkTimer();
  }

  // ---------- conversa ----------
  async function micPress() {
    FX.ac();
    if (listening) { Voice.stopListening(); return; }
    if (speaking) { Voice.stop(); }
    if (busy) return;
    endConv = false; emptyStreak = 0; listen();
  }
  async function listen() {
    if (listening || busy) return;
    FX.fadeIntro(800);
    listening = true; setStatus('listening'); FX.sfx.listen(); setYou('');
    let text = '';
    let voiceAtt = null;
    try { text = await Voice.listen(Store.d, { direct: true, onInterim: t => setYou(t), onLevel: v => App._micLvl && App._micLvl(v) }); if (text && text.audio) { voiceAtt = text.audio; text = ''; } }
    catch (e) { listening = false; setStatus('idle'); toast(e.message === 'NOKEY' ? 'Configure a IA em Ajustes' : e.message); return; }
    listening = false; setStatus('idle');
    if (voiceAtt) { emptyStreak = 0; setYou('🎙 ...'); return ask('', [voiceAtt]); }
    text = (text || '').trim();
    if (!text) { emptyStreak++; if ($('convMode').checked && emptyStreak < 2 && !Panels.isOpen()) setTimeout(listen, 300); else FX.sfx.stop(); return; }
    emptyStreak = 0; setYou(text);
    ask(text);
  }
  async function ask(text, att = []) {
    const D = Store.d; if (!D) return;
    if (busy) { toast('Um momento, ainda estou pensando...'); return; }
    text = text.replace(/^\s*(ok\s+|ei\s+|hey\s+)?jarvis[,!.:]?\s*/i, '').trim() || text;
    const pm = !att.length && text.match(/^(?:ativar?|ative|liga[r]?|modo|protocolo)\s*(?:o\s+)?(?:protocolo\s+|modo\s+)?(festa|foco|noite|estudo|normal|padr[aã]o)\b/i);
    if (pm) { setYou(text); const f = protocol(pm[1].replace(/padr[aã]o/i, 'normal')); setJ(f); speakOut(f); return; }
    if (pendingAtt) { att = [...att, pendingAtt]; clearAttach(); }
    if (!AI.activeProvider(D.settings)) { const t = 'Preciso de uma chave do Gemini ou da OpenAI para pensar. Abra os ajustes e cole a sua chave.'; setJ(t); speakOut(t); Panels.open('settings'); return; }
    busy = true; setStatus('thinking'); setYou(text); setJ('');
    Voice.stop(); FX.fadeIntro(600);
    let out;
    const spoken = !text && att.length === 1 && att[0].kind === 'audio';
    if (spoken) text = '(mensagem de voz do usuário no áudio anexo: entenda o que ele disse e responda a isso; preencha "ouvi")';
    try { out = await AI.chat(D, text, att); }
    catch (e) { busy = false; setStatus('error'); setTimeout(() => setStatus('idle'), 1200); const t = 'Tive um problema ao acessar meu núcleo: ' + e.message; setJ(t); FX.sfx.error(); toast(e.message, 5000); return; }
    busy = false;
    if (spoken) { text = out.ouvi || '(áudio)'; setYou(text); att = []; if (!out.ouvi && !out.fala) { setStatus('idle'); return; } }
    const attDesc = att.length ? ` [anexo: ${att.map(a => a.kind).join(', ')}]` : '';
    D.history.push({ role: 'user', text: text + attDesc, at: Date.now() });
    D.history.push({ role: 'model', text: JSON.stringify({ fala: out.fala, tela: (out.tela || '').slice(0, 1500), acoes: out.acoes }), at: Date.now() });
    if (D.history.length > 80) D.history = D.history.slice(-80);
    Store.save();
    const extra = runActions(out.acoes || []);
    if (out.tela || extra.length) showDetail(out.tela, extra); else hideDetail();
    setJ(out.fala);
    speakOut(out.fala);
  }
  function speakOut(text, isGreeting) {
    if (!text) { setStatus('idle'); afterSpeak(); return; }
    speaking = true; setStatus('speaking');
    Voice.speak(Store.d.settings, text, {
      onStart: () => { FX.duck(true); if (Music.playing) Music.cmd('setVolume'); },
      onFallback: e => console.warn(e),
      onEnd: () => { speaking = false; setStatus('idle'); FX.duck(false); afterSpeak(isGreeting); }
    });
  }
  function afterSpeak() {
    if (endConv) { endConv = false; return; }
    if ($('convMode').checked && !Panels.isOpen() && document.visibilityState === 'visible' && document.activeElement !== $('typeInput')) setTimeout(() => { if (!speaking && !busy && !listening && !Panels.isOpen()) listen(); }, 350);
  }
  // ===== Protocolos (modos de ambiente do HUD) =====
  const PROTO = {
    festa: { tint: 0, cls: 'proto-festa', face: 'mask', fala: n => `Protocolo Festa ativado, ${n}. Aumentando o volume.`, run: () => { Music.play('AC/DC Back in Black official').then(ok => { if (!ok) FX.playIntro(Object.assign({}, Store.d.settings, { introOn: true, introSeconds: 60 })); }).catch(() => { }); FX.whoosh(2); burst(); } },
    foco: { tint: 205, cls: 'proto-foco', fala: n => `Protocolo Foco ativado, ${n}. Vinte e cinco minutos de concentração começando agora. Eu seguro as distrações.`, run: () => { Music.stop(); startTimer(25 * 60, 'Foco'); } },
    noite: { tint: 32, cls: 'proto-noite', fala: n => `Protocolo Noite, ${n}. Luzes reduzidas. Descanse bem.`, run: () => { } },
    estudo: { tint: 150, cls: 'proto-estudo', fala: n => `Protocolo Estudo ativado, ${n}. Vamos aprender. O que estudamos hoje?`, run: () => setTimeout(() => Panels.open('study'), 1800) },
    normal: { tint: null, cls: '', fala: n => `Sistemas de volta ao padrão, ${n}.`, run: () => { } }
  };
  function protocol(nome) {
    const k = Object.keys(PROTO).find(x => String(nome || '').toLowerCase().includes(x)) || 'normal', p = PROTO[k], D = Store.d;
    document.body.classList.remove(...Object.values(PROTO).map(x => x.cls).filter(Boolean)); if (p.cls) document.body.classList.add(p.cls);
    D.settings.protocol = k; Store.save();
    if (face) { face.setTint(p.tint); face.setMode(p.face || (['dots', 'mask', 'human', 'holo3d'].includes(D.settings.faceMode) ? D.settings.faceMode : 'holo3d')); }
    FX.beep && FX.beep(880, 0.08); flash(); p.run();
    return p.fala(D.profile.callName);
  }
  function flash() { const f = document.createElement('div'); f.className = 'proto-flash'; document.body.append(f); setTimeout(() => f.remove(), 900); }
  function burst() {
    const c = document.createElement('canvas'); c.className = 'proto-burst'; c.width = innerWidth; c.height = innerHeight; document.body.append(c);
    const x = c.getContext('2d'), P = Array.from({ length: 160 }, () => { const a = Math.random() * 6.283, v = 2 + Math.random() * 9; return { x: c.width / 2, y: c.height * 0.42, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, h: Math.random() < 0.5 ? 0 : 42 }; });
    const loop = () => { x.clearRect(0, 0, c.width, c.height); let alive = 0; P.forEach(p => { p.x += p.vx; p.y += p.vy; p.vx *= 0.97; p.vy = p.vy * 0.97 + 0.06; p.l -= 0.012; if (p.l > 0) { alive++; x.fillStyle = `hsla(${p.h},100%,60%,${p.l})`; x.fillRect(p.x, p.y, 3, 3); } }); alive ? requestAnimationFrame(loop) : c.remove(); }; loop();
  }
  function say(text) { setJ(text); speakOut(text); }

  // ---------- ações vindas da IA ----------
  function runActions(list) {
    const D = Store.d, buttons = [];
    for (const a of list) {
      try {
        switch (a.tipo) {
          case 'lembrar': if (a.fato && !D.memory.some(m => m.text === a.fato)) { D.memory.push({ text: a.fato, at: Date.now() }); toast('🧠 Memorizado'); } break;
          case 'esquecer': D.memory = D.memory.filter(m => !m.text.toLowerCase().includes(String(a.fato || '').toLowerCase())); break;
          case 'tarefa': D.tasks.unshift({ id: Store.uid(), text: a.texto, done: false, at: Date.now() }); toast('✓ Tarefa adicionada'); break;
          case 'concluir_tarefa': { const t = D.tasks.find(t => !t.done && t.text.toLowerCase().includes(String(a.texto || '').toLowerCase())); if (t) { t.done = true; FX.sfx.done(); } break; }
          case 'lembrete': { const w = new Date(a.quando).getTime(); if (!isNaN(w)) { D.reminders.push({ id: Store.uid(), text: a.texto, when: w, fired: false }); toast('⏰ Lembrete: ' + fmtDT(w)); askNotif(); } break; }
          case 'evento': { const w = new Date(a.quando).getTime(); if (!isNaN(w)) { D.events.push({ id: Store.uid(), title: a.titulo, when: w, dur: a.duracao_min || 60 }); toast('📅 Na agenda: ' + fmtDT(w)); buttons.push({ label: '+ Google Agenda', href: gcal(a.titulo, w, a.duracao_min || 60) }); } break; }
          case 'nota': D.notes.unshift({ id: Store.uid(), title: a.titulo || 'Nota', text: a.texto || '', at: Date.now() }); toast('📝 Nota salva'); break;
          case 'timer': startTimer(+a.segundos || 60, a.rotulo || ''); toast('⏱ Timer iniciado'); break;
          case 'whatsapp': {
            const c = a.contato ? D.contacts.find(c => c.name.toLowerCase().includes(a.contato.toLowerCase()) || a.contato.toLowerCase().includes(c.name.toLowerCase())) : null;
            const phone = c ? c.phone : a.telefone || '';
            Panels.state.waDraft = { contact: c ? c.name : '', phone, text: a.mensagem || '' };
            if (phone || !a.contato) buttons.push({ label: `Enviar no WhatsApp${c ? ' para ' + c.name : ''} ➤`, href: waLink(phone, a.mensagem), cls: 'wa' });
            buttons.push({ label: 'Editar mensagem', fn: () => Panels.open('whatsapp') });
            break;
          }
          case 'instagram': Object.assign(Panels.state, { igNiche: a.nicho || '', igCity: a.cidade || '', igPlan: null }); buttons.push({ label: 'Abrir prospecção ➤', fn: () => { Panels.open('instagram'); setTimeout(() => document.getElementById('iGo')?.click(), 200); }, cls: 'gold' }); break;
          case 'youtube_buscar': Panels.state.ytQuery = a.busca; Panels.state.ytResults = null; buttons.push({ label: '▶ Ver vídeos: ' + a.busca, fn: () => { Panels.open('youtube'); setTimeout(() => Panels.search(a.busca), 100); } }); break;
          case 'youtube_abrir': if (ytId(a.url)) { Panels.state.ytUrl = a.url; buttons.push({ label: '▶ Assistir juntos', fn: () => Panels.open('youtube') }); } break;
          case 'simulado': buttons.push({ label: '📝 Começar simulado', cls: 'gold', fn: () => Panels.makeQuiz(a.materia || '', a.assunto || '', a.quantidade || 8, a.nivel || 'médio') }); break;
          case 'camera': setTimeout(() => Panels.open('vision'), 400); break;
          case 'abrir': if (a.painel) setTimeout(() => Panels.open(a.painel), 500); break;
          case 'protocolo': toast('⚡ ' + protocol(a.nome), 4000); break;
          case 'slides': Slides.create(a.tema || a.titulo || 'apresentação', a.quantidade || 8, a.estilo || 'holo', a.publico || '').catch(e => toast('✗ Slides: ' + e.message, 5000)); break;
          case 'chrome': {
            const u = /^https?:\/\//.test(a.url || '') ? a.url : a.busca ? 'https://www.google.com/search?q=' + encodeURIComponent(a.busca) : 'https://www.google.com';
            if (window.jarvisDesktop?.openInChrome) window.jarvisDesktop.openInChrome(u).then(r => toast(r.ok ? '🌐 Abrindo no Chrome' : '✗ ' + r.err));
            else buttons.push({ label: '🌐 Abrir ↗', href: u });
            break;
          }
          case 'link': if (/^https?:\/\//.test(a.url)) buttons.push({ label: 'Abrir link ↗', href: a.url }); break;
          case 'nome': if (a.como_chamar) D.profile.callName = a.como_chamar; if (a.tratamento) D.profile.honorific = a.tratamento; break;
          case 'encerrar_conversa': endConv = true; break;
          case 'clima': Weather.get(D, true).then(w => { if (w) { refreshHud(); const t = Weather.speech(w); setTimeout(() => { if (!speaking) say(t); }, 200); } }); break;
          case 'email': buttons.push({ label: '✉ Abrir e-mail pronto', href: `mailto:${encodeURIComponent(a.para || '')}?subject=${encodeURIComponent(a.assunto || '')}&body=${encodeURIComponent(a.corpo || '')}` }, { label: 'Abrir no Gmail ↗', href: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(a.para || '')}&su=${encodeURIComponent(a.assunto || '')}&body=${encodeURIComponent(a.corpo || '')}` }); break;
          case 'tocar_musica': { const q = a.busca || ''; App.toast('🎵 Procurando ' + q); Music.play(q).then(ok => { if (!ok) showDetail('', [{ label: '▶ YouTube Music', href: 'https://music.youtube.com/search?q=' + encodeURIComponent(q) }, { label: 'Spotify ↗', href: (window.jarvisDesktop ? 'spotify:search:' : 'https://open.spotify.com/search/') + encodeURIComponent(q) }]); }); break; }
          case 'musica': if (a.acao === 'parar') Music.stop(); else Music.cmd(a.acao === 'pausar' ? 'pauseVideo' : 'playVideo'); break;
          default: Desk.action(a, buttons); break;
        }
      } catch (e) { console.warn('ação falhou', a, e); }
    }
    Store.save(); refreshHud(); Panels.refresh();
    return buttons;
  }
  function showDetail(text, buttons = []) {
    $('detailBody').innerHTML = text ? md(text) : '';
    const A = $('detailActions'); A.innerHTML = '';
    buttons.forEach(b => {
      const n = document.createElement(b.href ? 'a' : 'button'); n.className = 'btn sm ' + (b.cls || ''); n.textContent = b.label;
      if (b.href) { n.href = b.href; n.target = '_blank'; n.rel = 'noopener'; n.style.textDecoration = 'none'; n.onclick = () => FX.sfx.done(); }
      else n.onclick = () => { b.fn(); };
      A.append(n);
    });
    $('detailCard').classList.remove('hidden');
  }
  function hideDetail() { $('detailCard').classList.add('hidden'); }

  // ---------- lembretes e timer ----------
  function askNotif() { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); }
  async function notify(title, body) {
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        const reg = await navigator.serviceWorker?.getRegistration?.();
        if (reg) reg.showNotification(title, { body, icon: 'icons/icon.svg', badge: 'icons/icon.svg', vibrate: [200, 100, 200] }); else new Notification(title, { body });
      }
    } catch { }
  }
  function checkReminders() {
    const D = Store.d; if (!D) return; let ch = false; const now = Date.now();
    for (const r of D.reminders) if (!r.fired && r.when <= now) {
      r.fired = true; ch = true; notify('J.A.R.V.I.S. — Lembrete', r.text); FX.sfx.done(); toast('⏰ ' + r.text, 6000);
      if ($('hud').classList.contains('active')) { const t = `${greetName()}, lembrete: ${r.text}.`; setJ(t); if (!speaking && !busy) speakOut(t); }
    }
    for (const e of D.events) if (!e.notified && e.when - now <= 10 * 60e3 && e.when > now) { e.notified = true; ch = true; notify('Em 10 minutos', e.title); toast('📅 Em 10 min: ' + e.title, 6000); }
    if (ch) { Store.save(); refreshHud(); Panels.refresh('organize'); }
  }
  function startTimer(sec, label) { Object.assign(timer, { mode: 'timer', end: Date.now() + sec * 1000, remain: sec * 1000, running: true, label }); }
  function startStopwatch() { Object.assign(timer, { mode: 'sw', start: Date.now(), acc: 0, running: true, label: 'Cronômetro' }); }
  function toggleTimer() {
    if (timer.mode === 'sw') { if (timer.running) { timer.acc += Date.now() - timer.start; timer.running = false; } else { timer.start = Date.now(); timer.running = true; } return; }
    if (timer.running) { timer.remain = timer.end - Date.now(); timer.running = false; } else if (timer.remain > 0) { timer.end = Date.now() + timer.remain; timer.running = true; }
  }
  function resetTimer() { Object.assign(timer, { mode: 'timer', end: 0, remain: 0, running: false, label: '', acc: 0 }); }
  function timerText() {
    let ms = timer.mode === 'sw' ? timer.acc + (timer.running ? Date.now() - timer.start : 0) : timer.running ? timer.end - Date.now() : timer.remain;
    ms = Math.max(0, ms); const s = Math.floor(ms / 1000); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = s % 60;
    return (h ? h + ':' : '') + String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
  }
  function checkTimer() {
    if (timer.mode === 'timer' && timer.running && Date.now() >= timer.end) {
      timer.running = false; timer.remain = 0;
      for (let i = 0; i < 4; i++) setTimeout(() => FX.beep(1046, 0.18, 'square', 0.06), i * 300);
      notify('Timer finalizado', timer.label || 'Tempo esgotado');
      const t = `${greetName()}, o tempo acabou${timer.label ? ': ' + timer.label : ''}.`; setJ(t); if (!speaking) speakOut(t);
    }
  }

  // ---------- anexos ----------
  function pickRaw(accept, cb) { const f = $('filePick'); f.accept = accept; f.value = ''; f.onchange = () => f.files[0] && cb(f.files[0]); f.click(); }
  function pickFile(accept, cb) {
    pickRaw(accept, async file => {
      if (file.size > 18 * 1048576) return toast('Arquivo muito grande (máx. 18 MB)');
      let mime = file.type || 'application/octet-stream', data;
      if (mime.startsWith('image/')) { data = await shrinkImage(file); mime = 'image/jpeg'; } else data = await blobToB64(file);
      cb({ kind: mime === 'application/pdf' ? 'pdf' : mime.startsWith('image/') ? 'image' : 'file', mime, data, name: file.name });
    });
  }
  function shrinkImage(file) {
    return new Promise(res => { const img = new Image(); img.onload = () => { const sc = Math.min(1, 1600 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = img.width * sc; c.height = img.height * sc; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.86).split(',')[1]); URL.revokeObjectURL(img.src); }; img.src = URL.createObjectURL(file); });
  }
  function setAttach(att) {
    pendingAtt = att; const c = $('attachChip');
    c.innerHTML = (att.kind === 'image' ? `<img src="data:${att.mime};base64,${att.data}">` : '📄') + ` <span>${esc(att.name || att.kind)}</span> <button class="del">×</button>`;
    c.classList.remove('hidden'); c.querySelector('.del').onclick = clearAttach;
  }
  function clearAttach() { pendingAtt = null; $('attachChip').classList.add('hidden'); }

  // ---------- compartilhar para o app (share target) ----------
  function handleShare() {
    const raw = sessionStorage.getItem('jarvis.share'); if (!raw) return; sessionStorage.removeItem('jarvis.share');
    const s = JSON.parse(raw); const all = [s.url, s.text, s.title].filter(Boolean).join(' ');
    const yt = all.match(/https?:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\/\S+/);
    if (yt) { Panels.state.ytUrl = yt[0]; setTimeout(() => Panels.open('youtube'), 900); }
    else if (all.trim()) setTimeout(() => ask('Recebi isto compartilhado, me ajude com isso: ' + all), 1500);
  }

  // ---------- eventos ----------
  function bind() {
    $('btnIgnite').onclick = ignite;
    $('btnSkipBoot').onclick = () => FX._skipBoot && FX._skipBoot();
    document.querySelectorAll('#authTabs .tab').forEach(b => b.onclick = () => switchAuth(b.dataset.t));
    $('formLogin').onsubmit = doLogin; $('formSignup').onsubmit = doSignup;
    $('obNext').onclick = () => { FX.sfx.tap(); obGo(1); }; $('obBack').onclick = () => obGo(-1);
    $('btnMic').onclick = micPress;
    $('btnCam').onclick = () => Panels.open('vision');
    $('btnSettings').onclick = () => Panels.open('settings');
    $('btnKeyboard').onclick = () => { Voice.stopListening(); $('typeInput').focus(); };
    $('typeInput').addEventListener('focus', () => { Voice.stopListening(); });
    $('btnAttach').onclick = () => pickFile('image/*,application/pdf', setAttach);
    $('typeBar').onsubmit = e => { e.preventDefault(); const v = $('typeInput').value.trim(); if (!v && !pendingAtt) return; $('typeInput').value = ''; endConv = true; ask(v || 'Analise o anexo.'); };
    $('convMode').onchange = e => { Store.d.settings.convMode = e.target.checked; Store.save(); };
    document.querySelectorAll('#dock button').forEach(b => b.onclick = () => { Voice.stopListening(); if (b.dataset.panel === 'drive') Nav.open(); else Panels.open(b.dataset.panel); });
    $('sheetClose').onclick = Panels.close; $('sheetBackdrop').onclick = Panels.close;
    $('detailClose').onclick = hideDetail;
    // arrastar o painel para baixo fecha
    let sy = null; const sh = $('sheet');
    sh.querySelector('.sheet-head').addEventListener('touchstart', e => sy = e.touches[0].clientY, { passive: true });
    sh.querySelector('.sheet-head').addEventListener('touchend', e => { if (sy !== null && e.changedTouches[0].clientY - sy > 70) Panels.close(); sy = null; });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { Voice.stopListening(); } });
    window.addEventListener('keydown', e => { if (e.code === 'Space' && $('hud').classList.contains('active') && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') { e.preventDefault(); micPress(); } });
  }

  function init() {
    initGoogle();
    // guarda dados compartilhados (share target) para depois do login
    const q = new URLSearchParams(location.search);
    if (q.get('share')) { sessionStorage.setItem('jarvis.share', JSON.stringify({ title: q.get('title'), text: q.get('text'), url: q.get('url') })); history.replaceState(null, '', location.pathname); }
    FX.background($('bg'));
    bind();
    if ('speechSynthesis' in window) speechSynthesis.getVoices();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
    if (window.jarvisDesktop) setTimeout(ignite, 600); // no PC abre direto com a música
  }

  function showLinks(b) { showDetail('', b); }
  function waitThenSay(t) { const go = () => { if (speaking || busy) return setTimeout(go, 400); say(t); }; go(); }
  return { protocol, waitThenSay, showLinks, init, ask, say, toast, setStatus, refreshHud, applyFace, logout, pickFile, pickRaw, timer, startTimer, startStopwatch, toggleTimer, resetTimer, timerText };
})();
App.init();
