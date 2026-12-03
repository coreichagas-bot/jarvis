/* ===== Painéis holográficos ===== */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function md(t) {
  let h = esc(t || '');
  h = h.replace(/```([\s\S]*?)```/g, (m, c) => `<pre><code>${c}</code></pre>`)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/^### (.*)$/gm, '<h4>$1</h4>').replace(/^## (.*)$/gm, '<h3>$1</h3>').replace(/^# (.*)$/gm, '<h3>$1</h3>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<i>$2</i>');
  h = h.replace(/(^|\n)((?:\s*[-•]\s.*(?:\n|$))+)/g, (m, p, b) => p + '<ul>' + b.trim().split('\n').map(l => `<li>${l.replace(/^\s*[-•]\s/, '')}</li>`).join('') + '</ul>');
  h = h.replace(/(^|\n)((?:\s*\d+[.)]\s.*(?:\n|$))+)/g, (m, p, b) => p + '<ol>' + b.trim().split('\n').map(l => `<li>${l.replace(/^\s*\d+[.)]\s/, '')}</li>`).join('') + '</ol>');
  return h.replace(/\n{2,}/g, '<br><br>').replace(/\n/g, '<br>');
}
const fmtDT = ts => new Date(ts).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const localISO = (d = new Date()) => { const z = new Date(d - d.getTimezoneOffset() * 6e4); return z.toISOString().slice(0, 16); };
const digits = s => String(s || '').replace(/\D/g, '');
function waLink(phone, text) {
  let p = digits(phone); if (p && p.length <= 11) p = '55' + p; // padrão Brasil
  return p ? `https://wa.me/${p}?text=${encodeURIComponent(text || '')}` : `https://wa.me/?text=${encodeURIComponent(text || '')}`;
}
function gcal(title, when, dur = 60) { const f = d => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${f(when)}/${f(when + dur * 6e4)}`; }
function ytId(u) { const m = String(u || '').match(/(?:youtu\.be\/|v=|shorts\/|embed\/|live\/)([\w-]{11})/); return m ? m[1] : null; }

const Panels = (() => {
  const sheet = () => document.getElementById('sheet'), body = () => document.getElementById('sheetBody');
  let current = null, camStream = null, camFacing = 'environment';
  const titles = { pc: 'Central do PC', organize: 'Organização', study: 'Modo estudante', vision: 'Visão', youtube: 'Vídeos', whatsapp: 'WhatsApp', instagram: 'Clientes · Instagram', memory: 'Memória', settings: 'Ajustes' };
  const state = { orgTab: 'tasks', ytUrl: null, waDraft: null, igPlan: null, quiz: null, visionImg: null, visionPrompt: '' };

  function open(name, opts = {}) {
    if (current === 'vision' && name !== 'vision') stopCam();
    current = name; Object.assign(state, opts);
    document.getElementById('sheetTitle').textContent = titles[name] || name;
    render(); sheet().classList.add('on'); document.getElementById('sheetBackdrop').classList.add('on');
    FX.sfx.open();
  }
  function close() {
    stopCam(); current = null; sheet().classList.remove('on'); document.getElementById('sheetBackdrop').classList.remove('on');
  }
  const isOpen = () => !!current;
  function render() { if (!current) return; const D = Store.d; body().innerHTML = ''; R[current](body(), D); }
  const refresh = name => { if (current === name || (!name && current)) render(); };

  const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content; };
  const subtabs = (tabs, cur, on) => { const n = el(`<div class="subtabs">${tabs.map(([k, l]) => `<button data-k="${k}" class="${k === cur ? 'on' : ''}">${l}</button>`).join('')}</div>`); n.querySelectorAll('button').forEach(b => b.onclick = () => on(b.dataset.k)); return n; };

  const R = {
    // ---------------- ORGANIZAÇÃO ----------------
    organize(B, D) {
      B.append(subtabs([['tasks', 'Tarefas'], ['rem', 'Lembretes'], ['agenda', 'Agenda'], ['notes', 'Notas'], ['timer', 'Cronômetro']], state.orgTab, k => { state.orgTab = k; render(); }));
      const t = state.orgTab;
      if (t === 'tasks') {
        B.append(el(`<form class="row" id="fT"><input name="x" placeholder="Nova tarefa..."><button class="btn primary sm" style="flex:0">+</button></form>
          <div class="row" style="margin-top:10px"><button class="btn sm" id="planDay">✦ Jarvis, organiza meu dia</button></div><div class="list" id="lT"></div>`));
        B.querySelector('#fT').onsubmit = e => { e.preventDefault(); const v = e.target.x.value.trim(); if (!v) return; D.tasks.unshift({ id: Store.uid(), text: v, done: false, at: Date.now() }); Store.save(); render(); App.refreshHud(); };
        B.querySelector('#planDay').onclick = () => { close(); App.ask('Jarvis, organiza meu dia: monte um plano por horário com minhas tarefas, agenda e lembretes de hoje.'); };
        const L = B.querySelector('#lT');
        if (!D.tasks.length) L.innerHTML = '<div class="empty">Nenhuma tarefa. Diga "Jarvis, adiciona uma tarefa..."</div>';
        D.tasks.sort((a, b) => a.done - b.done).forEach(x => {
          const n = el(`<div class="item ${x.done ? 'done' : ''}"><input type="checkbox" ${x.done ? 'checked' : ''}><div class="grow"><b>${esc(x.text)}</b><small>${fmtDT(x.at)}</small></div><button class="del">×</button></div>`);
          n.querySelector('input').onchange = e => { x.done = e.target.checked; if (x.done) FX.sfx.done(); Store.save(); render(); App.refreshHud(); };
          n.querySelector('.del').onclick = () => { D.tasks = D.tasks.filter(y => y !== x); Store.save(); render(); App.refreshHud(); };
          L.append(n);
        });
      }
      if (t === 'rem') {
        B.append(el(`<form id="fR"><label>Lembrete<input name="x" placeholder="Ex.: tomar água" required></label><label>Quando<input name="w" type="datetime-local" required value="${localISO(new Date(Date.now() + 36e5))}"></label><button class="btn primary">Agendar lembrete</button></form>
          ${('Notification' in window && Notification.permission !== 'granted') ? '<button class="btn sm" id="nPerm" style="margin-top:10px">Ativar notificações</button>' : ''}
          <p class="muted small">Com o app aberto (ou em segundo plano recente), o Jarvis avisa por voz e notificação.</p><div class="list" id="lR"></div>`));
        B.querySelector('#fR').onsubmit = e => { e.preventDefault(); D.reminders.push({ id: Store.uid(), text: e.target.x.value.trim(), when: new Date(e.target.w.value).getTime(), fired: false }); Store.save(); App.toast('Lembrete agendado'); render(); App.refreshHud(); };
        const np = B.querySelector('#nPerm'); if (np) np.onclick = async () => { await Notification.requestPermission(); render(); };
        const L = B.querySelector('#lR');
        const list = D.reminders.slice().sort((a, b) => a.when - b.when);
        if (!list.length) L.innerHTML = '<div class="empty">Sem lembretes.</div>';
        list.forEach(x => { const n = el(`<div class="item ${x.fired ? 'done' : ''}"><div class="grow"><b>⏰ ${esc(x.text)}</b><small>${fmtDT(x.when)}</small></div><button class="del">×</button></div>`); n.querySelector('.del').onclick = () => { D.reminders = D.reminders.filter(y => y !== x); Store.save(); render(); App.refreshHud(); }; L.append(n); });
      }
      if (t === 'agenda') {
        B.append(el(`<form id="fE"><label>Compromisso<input name="x" required placeholder="Ex.: prova de história"></label><div class="grid2"><label>Quando<input name="w" type="datetime-local" required value="${localISO(new Date(Date.now() + 864e5))}"></label><label>Duração (min)<input name="d" type="number" value="60" min="5"></label></div><button class="btn primary">Adicionar à agenda</button></form><div class="list" id="lE"></div>`));
        B.querySelector('#fE').onsubmit = e => { e.preventDefault(); D.events.push({ id: Store.uid(), title: e.target.x.value.trim(), when: new Date(e.target.w.value).getTime(), dur: +e.target.d.value || 60 }); Store.save(); render(); App.refreshHud(); };
        const L = B.querySelector('#lE'); const list = D.events.filter(x => x.when > Date.now() - 864e5).sort((a, b) => a.when - b.when);
        if (!list.length) L.innerHTML = '<div class="empty">Agenda livre.</div>';
        let day = '';
        list.forEach(x => {
          const dd = new Date(x.when).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });
          if (dd !== day) { day = dd; L.append(el(`<div class="section-title">${esc(dd)}</div>`)); }
          const n = el(`<div class="item"><div class="grow"><b>${esc(x.title)}</b><small>${new Date(x.when).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · ${x.dur} min · <a target="_blank" rel="noopener" href="${gcal(x.title, x.when, x.dur)}">+ Google Agenda</a></small></div><button class="del">×</button></div>`);
          n.querySelector('.del').onclick = () => { D.events = D.events.filter(y => y !== x); Store.save(); render(); App.refreshHud(); }; L.append(n);
        });
      }
      if (t === 'notes') {
        B.append(el(`<form id="fN"><label>Título<input name="t" placeholder="Opcional"></label><label>Anotação<textarea name="x" required></textarea></label><button class="btn primary">Salvar nota</button></form><div class="list" id="lN"></div>`));
        B.querySelector('#fN').onsubmit = e => { e.preventDefault(); D.notes.unshift({ id: Store.uid(), title: e.target.t.value.trim() || 'Nota', text: e.target.x.value.trim(), at: Date.now() }); Store.save(); render(); };
        const L = B.querySelector('#lN'); if (!D.notes.length) L.innerHTML = '<div class="empty">Sem anotações.</div>';
        D.notes.forEach(x => { const n = el(`<div class="item" style="align-items:flex-start"><div class="grow"><b>${esc(x.title)}</b><small>${fmtDT(x.at)}</small><div style="margin-top:6px;white-space:pre-wrap">${esc(x.text)}</div></div><button class="del">×</button></div>`); n.querySelector('.del').onclick = () => { D.notes = D.notes.filter(y => y !== x); Store.save(); render(); }; L.append(n); });
      }
      if (t === 'timer') {
        const T = App.timer;
        B.append(el(`<div class="big-timer" id="tDisp">00:00</div><p class="muted" style="text-align:center;margin-top:-8px" id="tLbl">${esc(T.label || '')}</p>
          <div class="grid2"><button class="btn" data-m="1">1 min</button><button class="btn" data-m="5">5 min</button><button class="btn" data-m="10">10 min</button><button class="btn" data-m="25">25 min · foco</button></div>
          <div class="row" style="margin-top:10px"><button class="btn primary" id="tGo">${T.running ? 'Pausar' : 'Iniciar'}</button><button class="btn" id="tSw">Cronômetro</button><button class="btn ghost" id="tRs">Zerar</button></div>`));
        B.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { App.startTimer(+b.dataset.m * 60, b.textContent); render(); });
        B.querySelector('#tGo').onclick = () => { App.toggleTimer(); render(); };
        B.querySelector('#tSw').onclick = () => { App.startStopwatch(); render(); };
        B.querySelector('#tRs').onclick = () => { App.resetTimer(); render(); };
        const upd = () => { const d = document.getElementById('tDisp'); if (!d) return; d.textContent = App.timerText(); requestAnimationFrame(() => setTimeout(upd, 250)); }; upd();
      }
    },

    // ---------------- ESTUDO ----------------
    study(B, D) {
      const q = state.quiz;
      if (q && q.questions) return renderQuiz(B, D, q);
      B.append(el(`<label>Matéria<input id="sMat" placeholder="Ex.: Biologia" value="${esc(state.mat || '')}"></label>
        <label>Assunto / o que cai na prova<textarea id="sAss" placeholder="Ex.: Mitose e meiose, fases e diferenças">${esc(state.ass || '')}</textarea></label>
        <div class="grid2">
          <button class="btn primary" id="sExp">🎙 Explicar por voz</button>
          <button class="btn gold" id="sQuiz">📝 Fazer simulado</button>
          <button class="btn" id="sFoto">📷 Corrigir exercício (foto)</button>
          <button class="btn" id="sFile">📄 Ler PDF / foto da matéria</button>
        </div>
        <div class="row" style="margin-top:10px"><label style="margin:0">Questões<select id="sQtd"><option>5</option><option selected>8</option><option>10</option><option>15</option></select></label><label style="margin:0">Nível<select id="sNiv"><option>fácil</option><option selected>médio</option><option>difícil</option></select></label></div>
        <div class="section-title">Histórico de simulados</div><div class="list" id="sHist"></div>`));
      const g = () => ({ mat: B.querySelector('#sMat').value.trim(), ass: B.querySelector('#sAss').value.trim() });
      B.querySelector('#sExp').onclick = () => { const { mat, ass } = g(); if (!ass && !mat) return App.toast('Diga a matéria ou o assunto'); Object.assign(state, { mat, ass }); close(); App.ask(`Me explica como um ótimo professor, por voz, passo a passo e com exemplos: ${ass} (${mat}). No fim, me faz uma pergunta rápida para checar se entendi.`); };
      B.querySelector('#sQuiz').onclick = () => { const { mat, ass } = g(); if (!ass && !mat) return App.toast('Diga a matéria ou o assunto'); Object.assign(state, { mat, ass }); makeQuiz(mat, ass, +B.querySelector('#sQtd').value, B.querySelector('#sNiv').value); };
      B.querySelector('#sFoto').onclick = () => open('vision', { visionPrompt: 'Corrija este exercício: verifique cada resposta, mostre onde errei, explique a resolução certa e me dê uma nota de 0 a 10.' });
      B.querySelector('#sFile').onclick = () => App.pickFile('image/*,application/pdf', att => { close(); App.ask(`Leia este material de ${g().mat || 'estudo'} e me explique por voz os pontos principais que podem cair na prova. Coloque um resumo na tela.`, [att]); });
      const H = B.querySelector('#sHist'); if (!D.quizzes.length) H.innerHTML = '<div class="empty">Nenhum simulado ainda.</div>';
      D.quizzes.slice(0, 15).forEach(x => H.append(el(`<div class="item"><div class="grow"><b>${esc(x.title)}</b><small>${fmtDT(x.at)}</small></div><b style="font-family:Orbitron;color:var(--c)">${x.score.toFixed(1)}</b></div>`)));
    },

    // ---------------- VISÃO (câmera/foto) ----------------
    vision(B, D) {
      B.append(el(`<div class="cam-view" id="camBox"><div class="reticle"></div><div class="scanbar"></div></div>
        <div class="row" style="margin-top:10px"><button class="btn" id="vFlip">↺ Virar</button><button class="btn primary" id="vShot">◉ Capturar</button><button class="btn" id="vGal">🖼 Galeria</button></div>
        <label style="margin-top:12px">Pergunta para o Jarvis<input id="vQ" value="${esc(state.visionPrompt || 'O que você está vendo? Me descreve e me ajuda com isso.')}"></label>
        <button class="btn gold" id="vAsk" style="width:100%">✦ Jarvis, analisa a imagem</button>
        <p class="muted small" id="vInfo">Aponte a câmera e capture, ou escolha uma foto da galeria.</p>`));
      const box = B.querySelector('#camBox');
      const showImg = () => { box.querySelectorAll('video,img').forEach(x => x.remove()); const i = document.createElement('img'); i.src = `data:${state.visionImg.mime};base64,${state.visionImg.data}`; box.prepend(i); B.querySelector('#vShot').textContent = '↻ Nova foto'; };
      if (state.visionImg) showImg(); else startCam(box);
      B.querySelector('#vFlip').onclick = () => { camFacing = camFacing === 'user' ? 'environment' : 'user'; state.visionImg = null; startCam(box); B.querySelector('#vShot').textContent = '◉ Capturar'; };
      B.querySelector('#vShot').onclick = () => {
        if (state.visionImg) { state.visionImg = null; startCam(box); B.querySelector('#vShot').textContent = '◉ Capturar'; return; }
        const v = box.querySelector('video'); if (!v || !v.videoWidth) return App.toast('Câmera não disponível — use a galeria');
        const c = document.createElement('canvas'); const sc = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)); c.width = v.videoWidth * sc; c.height = v.videoHeight * sc;
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); state.visionImg = { kind: 'image', mime: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.85).split(',')[1] };
        FX.beep(1500, 0.05); stopCam(); showImg();
      };
      B.querySelector('#vGal').onclick = () => App.pickFile('image/*', att => { state.visionImg = att; stopCam(); showImg(); });
      B.querySelector('#vAsk').onclick = () => {
        if (!state.visionImg) { B.querySelector('#vShot').click(); if (!state.visionImg) return; }
        const q = B.querySelector('#vQ').value.trim(); const img = state.visionImg; state.visionImg = null; state.visionPrompt = '';
        close(); App.ask(q || 'O que você está vendo?', [img]);
      };
    },

    // ---------------- YOUTUBE ----------------
    youtube(B, D) {
      const id = ytId(state.ytUrl);
      B.append(el(`<form class="row" id="yF"><input id="yQ" placeholder="Cole um link ou pesquise um vídeo..." value="${esc(state.ytQuery || '')}"><button class="btn primary sm" style="flex:0">Ir</button></form>
        ${id ? `<div class="yt-frame" style="margin-top:12px"><iframe src="https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&rel=0" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>
        <div class="row" style="margin-top:10px"><input id="yAsk" placeholder="Pergunte algo sobre o vídeo..."><button class="btn gold sm" id="yGo" style="flex:0">Perguntar</button></div>
        <div class="grid2" style="margin-top:8px"><button class="btn sm" data-q="Resume esse vídeo pra mim em tópicos e fala os pontos principais.">Resumir</button><button class="btn sm" data-q="Explica o conteúdo desse vídeo como um professor, com exemplos.">Explicar como professor</button><button class="btn sm" data-q="Faz 5 perguntas sobre esse vídeo pra eu testar se entendi.">Me testar</button><button class="btn sm" data-q="Qual a parte mais importante desse vídeo e em que minuto ela aparece?">Momento-chave</button></div>
        ${AI.activeProvider(D.settings) !== 'gemini' ? '<p class="muted small">Para o Jarvis "assistir" o vídeo junto, use o Gemini como cérebro (Ajustes).</p>' : '<p class="muted small">O Jarvis assiste o vídeo pelo Gemini (vídeos públicos).</p>'}` : ''}
        <div id="yRes"></div>
        <p class="muted small" style="margin-top:14px">Dica: no app do YouTube toque em <b>Compartilhar → Jarvis</b> (com o app instalado) para abrir o vídeo aqui.</p>`));
      B.querySelector('#yF').onsubmit = e => { e.preventDefault(); const v = B.querySelector('#yQ').value.trim(); if (!v) return; if (ytId(v)) { state.ytUrl = v; state.ytQuery = ''; render(); } else search(v); };
      const ask = q => { close(); App.ask(q, [{ kind: 'youtube', url: `https://www.youtube.com/watch?v=${id}` }]); };
      if (id) {
        B.querySelector('#yGo').onclick = () => { const q = B.querySelector('#yAsk').value.trim(); if (q) ask(q); };
        B.querySelectorAll('[data-q]').forEach(b => b.onclick = () => ask(b.dataset.q));
      }
      if (state.ytResults) showResults(B.querySelector('#yRes'), state.ytResults);
    },

    // ---------------- WHATSAPP ----------------
    whatsapp(B, D) {
      const dr = state.waDraft || { contact: '', phone: '', text: '' };
      B.append(el(`<div class="section-title" style="margin-top:0">Mensagem</div>
        <label>Para<select id="wTo"><option value="">— digitar número —</option>${D.contacts.map(c => `<option value="${esc(c.id)}" ${dr.contact && c.name.toLowerCase() === dr.contact.toLowerCase() ? 'selected' : ''}>${esc(c.name)} · ${esc(c.phone)}</option>`).join('')}</select></label>
        <label id="wPhL">Número (com DDD)<input id="wPh" inputmode="tel" placeholder="62 99999-9999" value="${esc(dr.phone || '')}"></label>
        <label>Texto<textarea id="wTx" placeholder="Escreva ou peça para o Jarvis escrever...">${esc(dr.text || '')}</textarea></label>
        <div class="grid2"><button class="btn" id="wAI">✦ Jarvis, melhora</button><a class="btn wa" id="wGo" target="_blank" rel="noopener" style="text-align:center;text-decoration:none">Abrir no WhatsApp ➤</a></div>
        <p class="muted small">O WhatsApp abre com a mensagem pronta e você confirma o envio.</p>
        <div class="section-title">Contatos do Jarvis</div>
        <form class="row" id="wAdd"><input name="n" placeholder="Nome" required><input name="p" placeholder="Número" inputmode="tel" required><button class="btn sm" style="flex:0">+</button></form>
        ${'contacts' in navigator && 'ContactsManager' in window ? '<button class="btn sm" id="wImp" style="margin-top:8px">Importar da agenda do celular</button>' : ''}
        <div class="list" id="wL"></div>`));
      const sel = B.querySelector('#wTo'), ph = B.querySelector('#wPh'), tx = B.querySelector('#wTx'), go = B.querySelector('#wGo');
      const upd = () => { const c = D.contacts.find(x => x.id === sel.value); B.querySelector('#wPhL').style.display = c ? 'none' : ''; go.href = waLink(c ? c.phone : ph.value, tx.value); state.waDraft = { contact: c ? c.name : '', phone: c ? c.phone : ph.value, text: tx.value }; };
      [sel, ph, tx].forEach(x => x.oninput = upd); sel.onchange = upd; upd();
      go.onclick = () => { if (!tx.value.trim()) { App.toast('Escreva a mensagem'); return false; } FX.sfx.done(); };
      B.querySelector('#wAI').onclick = async () => {
        if (!tx.value.trim()) return App.toast('Escreva a ideia da mensagem primeiro');
        const b = B.querySelector('#wAI'); b.disabled = true; b.textContent = 'Escrevendo...';
        try { const r = await AI.json(D, `Reescreva esta mensagem de WhatsApp de forma natural, clara e simpática, mantendo a intenção e o tom informal brasileiro. Retorne {"texto":"..."}. Mensagem: ${tx.value}`); if (r?.texto) { tx.value = r.texto; upd(); } }
        catch (e) { App.toast(e.message === 'NOKEY' ? 'Configure a IA em Ajustes' : e.message); }
        b.disabled = false; b.textContent = '✦ Jarvis, melhora';
      };
      B.querySelector('#wAdd').onsubmit = e => { e.preventDefault(); D.contacts.push({ id: Store.uid(), name: e.target.n.value.trim(), phone: e.target.p.value.trim() }); Store.save(); render(); };
      const imp = B.querySelector('#wImp'); if (imp) imp.onclick = async () => {
        try { const cs = await navigator.contacts.select(['name', 'tel'], { multiple: true }); cs.forEach(c => { if (c.tel?.[0]) D.contacts.push({ id: Store.uid(), name: c.name?.[0] || c.tel[0], phone: c.tel[0] }); }); Store.save(); render(); } catch { }
      };
      const L = B.querySelector('#wL'); if (!D.contacts.length) L.innerHTML = '<div class="empty">Salve contatos para dizer "Jarvis, manda mensagem pro João".</div>';
      D.contacts.forEach(c => { const n = el(`<div class="item"><div class="grow"><b>${esc(c.name)}</b><small>${esc(c.phone)}</small></div><button class="del">×</button></div>`); n.querySelector('.del').onclick = () => { D.contacts = D.contacts.filter(x => x !== c); Store.save(); render(); }; L.append(n); });
    },

    // ---------------- INSTAGRAM / CLIENTES ----------------
    instagram(B, D) {
      D.leads = D.leads || [];
      const pl = state.igPlan;
      B.append(el(`<p class="muted small" style="margin-top:0">O Jarvis monta a estratégia para achar perfis comerciais públicos e você abre as buscas no Instagram. Nada é enviado automaticamente.</p>
        <label>O que você oferece<input id="iSv" placeholder="Ex.: edição de vídeo, mapas de Roblox, social media" value="${esc(state.igServ || D.profile.service || '')}"></label>
        <div class="grid2"><label>Nicho dos clientes<input id="iNi" placeholder="Ex.: barbearias" value="${esc(state.igNiche || '')}"></label><label>Cidade/região<input id="iCi" placeholder="Ex.: Goiânia" value="${esc(state.igCity || '')}"></label></div>
        <button class="btn gold" id="iGo" style="width:100%">✦ Encontrar potenciais clientes</button>
        <div id="iPlan"></div>
        <div class="section-title">Meus leads</div>
        <form class="row" id="iAdd"><input name="h" placeholder="@perfil" required><button class="btn sm" style="flex:0">+</button></form>
        <div class="list" id="iL"></div>`));
      B.querySelector('#iGo').onclick = async () => {
        const sv = B.querySelector('#iSv').value.trim(), ni = B.querySelector('#iNi').value.trim(), ci = B.querySelector('#iCi').value.trim();
        if (!ni) return App.toast('Diga o nicho'); Object.assign(state, { igServ: sv, igNiche: ni, igCity: ci }); D.profile.service = sv; Store.save();
        const b = B.querySelector('#iGo'); b.disabled = true; b.textContent = 'Analisando o mercado...';
        try {
          state.igPlan = await AI.json(D, `Sou um prestador de serviço que oferece: "${sv || 'serviços'}". Quero encontrar potenciais clientes no Instagram: perfis comerciais públicos do nicho "${ni}" em "${ci || 'Brasil'}". Retorne JSON:
{"hashtags":["sem #, 10 hashtags específicas de ${ni} ${ci}"],"buscas":["8 termos para pesquisar no Instagram/Google"],"perfil_ideal":["5 características de um bom cliente"],"sinais":["5 sinais de que o perfil precisa do meu serviço"],"mensagem":"mensagem curta, educada e personalizada para primeiro contato por DM, com [nome] como variável","dicas":["4 dicas de abordagem sem spam"]}`);
          render();
          App.say(`Pronto. Montei a estratégia para encontrar ${ni}${ci ? ' em ' + ci : ''}. As hashtags e buscas estão no painel: toque para abrir no Instagram.`);
        } catch (e) { App.toast(e.message === 'NOKEY' ? 'Configure a IA em Ajustes' : e.message); b.disabled = false; b.textContent = '✦ Encontrar potenciais clientes'; }
      };
      if (pl) {
        const P = B.querySelector('#iPlan'); const ci = state.igCity || '';
        P.append(el(`<div class="card"><h4>Hashtags</h4>${(pl.hashtags || []).map(h => `<a class="tag" target="_blank" rel="noopener" href="https://www.instagram.com/explore/tags/${encodeURIComponent(String(h).replace(/^#/, '').replace(/\s+/g, ''))}/">#${esc(String(h).replace(/^#/, ''))}</a>`).join('')}</div>
          <div class="card"><h4>Buscas</h4>${(pl.buscas || []).map(q => `<a class="tag" target="_blank" rel="noopener" href="https://www.google.com/search?q=${encodeURIComponent('site:instagram.com ' + q)}">${esc(q)}</a>`).join('')}<p class="muted small">Abre no Google só perfis do Instagram.</p></div>
          <div class="card"><h4>Cliente ideal</h4><ul>${(pl.perfil_ideal || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul><h4>Sinais de oportunidade</h4><ul>${(pl.sinais || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
          <div class="card"><h4>Mensagem de primeiro contato</h4><p style="white-space:pre-wrap">${esc(pl.mensagem || '')}</p><button class="btn sm" id="iCp">Copiar</button></div>
          <div class="card"><h4>Dicas</h4><ul>${(pl.dicas || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`)); void ci;
        P.querySelector('#iCp').onclick = () => { navigator.clipboard?.writeText(pl.mensagem || ''); App.toast('Mensagem copiada'); };
      }
      B.querySelector('#iAdd').onsubmit = e => { e.preventDefault(); D.leads.unshift({ id: Store.uid(), h: e.target.h.value.trim().replace(/^@?/, '@'), st: 'novo', at: Date.now() }); Store.save(); render(); };
      const L = B.querySelector('#iL'); if (!D.leads.length) L.innerHTML = '<div class="empty">Salve aqui os perfis que achar.</div>';
      const sts = { novo: 'Novo', contatado: 'Contatado', respondeu: 'Respondeu', fechado: 'Fechado ✓' };
      D.leads.forEach(x => {
        const n = el(`<div class="item"><div class="grow"><a target="_blank" rel="noopener" href="https://www.instagram.com/${encodeURIComponent(x.h.replace('@', ''))}/"><b>${esc(x.h)}</b></a><small>${fmtDT(x.at)}</small></div><select style="width:auto">${Object.entries(sts).map(([k, v]) => `<option value="${k}" ${x.st === k ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="del">×</button></div>`);
        n.querySelector('select').onchange = e => { x.st = e.target.value; Store.save(); };
        n.querySelector('.del').onclick = () => { D.leads = D.leads.filter(y => y !== x); Store.save(); render(); }; L.append(n);
      });
    },

    // ---------------- PC ----------------
    pc(B, D) {
      const J = window.jarvisDesktop; if (!J) { B.innerHTML = '<div class="empty">Disponível no app de PC.</div>'; return; }
      B.append(el(`<div class="grid2"><button class="btn ${Desk.recording ? 'danger' : 'primary'}" id="pRec">${Desk.recording ? '■ Parar gravação' : '⏺ Gravar tela'}</button><button class="btn" id="pShot">📸 Print + análise</button></div>
        <div class="row" style="margin-top:10px"><input id="pApp" placeholder="Abrir programa ou site (ex.: spotify, roblox studio)"><button class="btn sm" id="pGo" style="flex:0">Abrir</button></div>
        <div class="section-title">Desempenho</div><div id="pSys" class="empty">Analisando o sistema...</div>`));
      B.querySelector('#pRec').onclick = () => { Desk.recording ? Desk.stopRec() : Desk.startRec(); setTimeout(render, 600); };
      B.querySelector('#pShot').onclick = () => { close(); Desk.action({ tipo: 'print_tela' }, []); };
      const go = async () => { const v = B.querySelector('#pApp').value.trim(); if (!v) return; const r = await J.openApp(v); App.toast(r.ok ? '🚀 Abrindo ' + (r.target || v) : '✗ ' + (r.err || 'não encontrado')); };
      B.querySelector('#pGo').onclick = go; B.querySelector('#pApp').onkeydown = e => e.key === 'Enter' && go();
      J.sysInfo().then(i => {
        const box = B.querySelector('#pSys'); if (!box) return; box.className = '';
        const ramUsed = i.ramTotal - i.ramFree, rp = Math.round(ramUsed / i.ramTotal * 100);
        box.innerHTML = `<div class="kv"><span>Processador</span><b>${esc(i.cpuName || '')} · ${i.cores} núcleos</b></div>
          <div class="kv"><span>CPU</span><b>${i.cpu}%</b></div><div class="meter ${i.cpu > 80 ? 'hot' : ''}"><i style="width:${i.cpu}%"></i></div>
          <div class="kv"><span>Memória RAM</span><b>${ramUsed.toFixed(1)} / ${i.ramTotal} GB (${rp}%)</b></div><div class="meter ${rp > 85 ? 'hot' : ''}"><i style="width:${rp}%"></i></div>
          ${i.disks.map(d => { const t = d.FreeGB + d.UsedGB, p = Math.round(d.UsedGB / t * 100); return `<div class="kv"><span>Disco ${esc(d.Name)}:</span><b>${d.FreeGB} GB livres</b></div><div class="meter ${p > 90 ? 'hot' : ''}"><i style="width:${p}%"></i></div>`; }).join('')}
          <div class="kv"><span>Ligado há</span><b>${i.uptimeH} h</b></div>
          <div class="grid2" style="margin-top:12px"><button class="btn gold" id="pClean">🧹 Limpar temporários (${i.tempMB} MB)</button><button class="btn" id="pPow">⚡ Modo alto desempenho</button></div>
          <div class="section-title">Programas usando mais memória</div><div class="list" id="pProcs"></div>
          <button class="btn sm" id="pAsk" style="margin-top:10px">✦ Jarvis, analisa e me diz o que otimizar</button>`;
        const L = box.querySelector('#pProcs');
        i.procs.forEach(p => { const n = el(`<div class="item"><div class="grow"><b>${esc(p.ProcessName)}</b><small>${esc(p.MainWindowTitle || '')}</small></div><b>${p.MB} MB</b><button class="del" title="Fechar">✕</button></div>`); n.querySelector('.del').onclick = async () => { const r = await J.killProcess(p.Id, p.ProcessName); if (r.ok) { App.toast('Fechado: ' + p.ProcessName); render(); } }; L.append(n); });
        box.querySelector('#pClean').onclick = async () => { const r = await J.cleanTemp(); if (!r.cancelled) { App.say(`Limpeza concluída. Liberei ${r.freedMB} megabytes.`); render(); } };
        box.querySelector('#pPow').onclick = async () => { await J.powerPlan(); App.toast('⚡ Plano de energia: alto desempenho'); };
        box.querySelector('#pAsk').onclick = () => { close(); App.ask(`Analise o desempenho do meu PC e me diga em tom de conselho o que otimizar: CPU ${i.cpu}%, RAM ${ramUsed.toFixed(1)}/${i.ramTotal} GB, discos ${i.disks.map(d => d.Name + ': ' + d.FreeGB + 'GB livres').join(', ')}, temporários ${i.tempMB} MB, ligado há ${i.uptimeH}h. Processos: ${i.procs.map(p => p.ProcessName + ' ' + p.MB + 'MB').join(', ')}.`); };
      });
    },

    // ---------------- MEMÓRIA ----------------
    memory(B, D) {
      B.append(el(`<div class="grid2"><label>Como te chamo<input id="mN" value="${esc(D.profile.callName)}"></label><label>Cidade (clima)<input id="mCity" value="${esc(D.profile.city || '')}"></label></div>
        <label>Sobre você<textarea id="mA">${esc(D.profile.about)}</textarea></label><button class="btn primary sm" id="mS">Salvar perfil</button>
        <div class="section-title">O que o Jarvis lembra (${D.memory.length})</div>
        <form class="row" id="mF"><input name="x" placeholder="Ensinar algo ao Jarvis..."><button class="btn sm" style="flex:0">+</button></form>
        <div class="list" id="mL"></div>
        <div class="section-title">Conversa</div><button class="btn danger sm" id="mC">Apagar histórico de conversa (${D.history.length} mensagens)</button>`));
      B.querySelector('#mS').onclick = () => { D.profile.callName = B.querySelector('#mN').value.trim(); const nc = B.querySelector('#mCity').value.trim(); if (nc !== D.profile.city) { D.profile.city = nc; D.profile.lat = D.profile.lon = null; } D.profile.about = B.querySelector('#mA').value.trim(); Store.save(); App.toast('Perfil salvo'); };
      B.querySelector('#mF').onsubmit = e => { e.preventDefault(); const v = e.target.x.value.trim(); if (v) { D.memory.push({ text: v, at: Date.now() }); Store.save(); render(); App.refreshHud(); } };
      B.querySelector('#mC').onclick = () => { if (confirm('Apagar todo o histórico de conversa?')) { D.history = []; Store.save(); render(); } };
      const L = B.querySelector('#mL'); if (!D.memory.length) L.innerHTML = '<div class="empty">Converse e o Jarvis vai aprendendo sobre você.</div>';
      D.memory.slice().reverse().forEach(m => { const n = el(`<div class="item"><div class="grow"><b style="font-weight:500">${esc(m.text)}</b><small>${fmtDT(m.at)}</small></div><button class="del">×</button></div>`); n.querySelector('.del').onclick = () => { D.memory = D.memory.filter(x => x !== m); Store.save(); render(); App.refreshHud(); }; L.append(n); });
    },

    // ---------------- AJUSTES ----------------
    settings(B, D) {
      const s = D.settings;
      B.append(el(`<div class="section-title" style="margin-top:0">Cérebro (IA)</div>
        <label>Provedor<select id="cP"><option value="gemini" ${s.provider === 'gemini' ? 'selected' : ''}>Google Gemini (tem plano grátis)</option><option value="openai" ${s.provider === 'openai' ? 'selected' : ''}>OpenAI GPT</option></select></label>
        <label>Chave do Gemini<input id="cGK" type="password" value="${esc(s.geminiKey)}" placeholder="AIza..."></label>
        <p class="muted small" style="margin-top:-6px">Pegue grátis em <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a></p>
        <label>Chave da OpenAI<input id="cOK" type="password" value="${esc(s.openaiKey)}" placeholder="sk-..."></label>
        <p class="muted small" style="margin-top:-6px">Em <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener">platform.openai.com/api-keys</a> (pago por uso)</p>
        <div class="grid2"><label>Modelo Gemini<input id="cGM" value="${esc(s.geminiModel)}"></label><label>Modelo GPT<input id="cOM" value="${esc(s.openaiModel)}"></label></div>
        <button class="btn sm" id="cTest">Testar cérebro</button>
        <div class="section-title">Voz do Jarvis</div>
        <label>Voz<select id="cV"><option value="auto" ${s.ttsProvider === 'auto' ? 'selected' : ''}>Automática (melhor disponível)</option><option value="openai" ${s.ttsProvider === 'openai' ? 'selected' : ''}>OpenAI — realista</option><option value="gemini" ${s.ttsProvider === 'gemini' ? 'selected' : ''}>Gemini — realista</option><option value="piper" ${s.ttsProvider === 'piper' ? 'selected' : ''}>Neural do app — grátis, sem chave</option><option value="device" ${s.ttsProvider === 'device' ? 'selected' : ''}>Voz do aparelho (grátis, offline)</option></select></label>
        <div class="grid2"><label>Voz OpenAI<select id="cOV">${['onyx', 'ash', 'echo', 'fable', 'sage', 'verse', 'ballad', 'alloy', 'coral', 'nova', 'shimmer'].map(v => `<option ${s.openaiVoice === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Voz Gemini<select id="cGV">${['Charon', 'Orus', 'Fenrir', 'Iapetus', 'Algenib', 'Rasalgethi', 'Schedar', 'Sadaltager', 'Puck', 'Kore', 'Aoede'].map(v => `<option ${s.geminiVoice === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
        <label>Voz do aparelho<select id="cDV"><option value="">Automática (pt-BR)</option>${Voice.voices().filter(v => /^pt/i.test(v.lang)).map(v => `<option ${s.deviceVoice === v.name ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label>
        <label>Velocidade: <span id="cRv">${s.rate}</span><input id="cR" type="range" min="0.7" max="1.4" step="0.05" value="${s.rate}"></label>
        <label>Reconhecimento de fala<select id="cSTT"><option value="native" ${s.sttMode !== 'ai' ? 'selected' : ''}>Do aparelho (rápido)</option><option value="ai" ${s.sttMode === 'ai' ? 'selected' : ''}>Pela IA (funciona em qualquer celular)</option></select></label>
        <button class="btn sm" id="cVT">▶ Testar voz</button>
        <div class="section-title">Conexões</div>
        <p class="muted small" style="margin-top:0">Ligue o Jarvis aos seus apps. Depois é só pedir: "manda no Discord...", "cria no Notion...", "dispara a automação...".</p>
        <label>YouTube Data API (opcional, melhora busca de vídeos/músicas)<input id="xYT" type="password" value="${esc(s.ytKey || '')}"></label>
        <label>Notion — token da integração (app de PC)<input id="xNT" type="password" value="${esc(s.notionToken || '')}" placeholder="ntn_..."></label>
        <label>Notion — link da página onde salvar<input id="xNP" value="${esc(s.notionPage || '')}" placeholder="https://www.notion.so/..."></label>
        <p class="muted small" style="margin-top:-6px">Crie em <a href="https://www.notion.so/profile/integrations" target="_blank" rel="noopener">notion.so/profile/integrations</a> e conecte a página à integração (⋯ → Conexões).</p>
        <label>Discord — webhook do canal<input id="xDC" type="password" value="${esc(s.discordHook || '')}" placeholder="https://discord.com/api/webhooks/..."></label>
        <div class="grid2"><label>Telegram — token do bot<input id="xTT" type="password" value="${esc(s.tgToken || '')}"></label><label>Telegram — seu chat id<input id="xTC" value="${esc(s.tgChat || '')}"></label></div>
        <label>Automações (Zapier / Make / n8n) — uma por linha: nome | url do webhook<textarea id="xHK" placeholder="planilha | https://hooks.zapier.com/...&#10;luzes | https://hook.make.com/...">${esc(s.hooks || '')}</textarea></label>
        <p class="muted small" style="margin-top:-6px">Com o Zapier/Make você conecta Gmail, Google Sheets, Trello, Slack, casa inteligente e milhares de apps.</p>
        ${window.jarvisDesktop ? `<div class="section-title">PC</div>
        <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="xAR" style="width:auto" ${s.autoRecord ? 'checked' : ''}> Gravar a tela automaticamente ao abrir o Jarvis</label>
        <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="xAS" style="width:auto" ${s.autoStart ? 'checked' : ''}> Abrir o Jarvis quando o Windows ligar</label>
        <p class="muted small">Atalho global: <b>Ctrl+Shift+J</b> chama o Jarvis de qualquer lugar.</p>` : ''}
        <div class="section-title">Aparência</div>
        <label>Rosto do Jarvis<select id="cF"><option value="holo3d" ${!s.faceMode || s.faceMode === 'holo3d' ? 'selected' : ''}>Holograma 3D realista (padrão)</option><option value="human" ${s.faceMode === 'human' ? 'selected' : ''}>Rosto low-poly</option><option value="mask" ${s.faceMode === 'mask' ? 'selected' : ''}>Máscara holográfica (wireframe)</option><option value="dots" ${s.faceMode === 'dots' ? 'selected' : ''}>Rosto de pontinhos</option></select></label><label>Desempenho<select id="cPerf"><option value="auto" ${PERF.mode === 'auto' ? 'selected' : ''}>Automático (${PERF.lite ? 'leve neste aparelho' : 'máximo neste aparelho'})</option><option value="leve" ${PERF.mode === 'leve' ? 'selected' : ''}>Leve — economiza bateria</option><option value="max" ${PERF.mode === 'max' ? 'selected' : ''}>Máximo — mais animação</option></select></label><p class="muted small">Rosto 3D: modelo “facecap” de Bannaflak (CC BY 4.0) · three.js</p>
        <div class="section-title">Abertura</div>
        <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="cIO" style="width:auto" ${s.introOn ? 'checked' : ''}> Tocar música ao abrir</label>
        <p class="muted small" id="cIS">Música atual: verificando...</p>
        <div class="row"><button class="btn sm" id="cIU">Escolher música</button><button class="btn sm" id="cIT">▶ Ouvir</button><button class="btn sm danger" id="cID">Remover</button></div>
        <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="cIYT" style="width:auto" ${s.introYT ? 'checked' : ''}> Sem arquivo: usar o clipe da Back in Black no YouTube (pode ter anúncio). Desmarcado = abertura de rock original do Jarvis.</label><div class="grid2" style="margin-top:10px"><label>Volume<input id="cIV" type="range" min="0.1" max="1" step="0.05" value="${s.introVolume}"></label><label>Duração (s)<input id="cISec" type="number" min="5" max="240" value="${s.introSeconds}"></label></div>
        <p class="muted small">Use um arquivo de áudio seu (ex.: a música que você comprou). Ele fica salvo só neste aparelho.</p>
        <div class="section-title">Compartilhar configuração</div>
        <p class="muted small">Gera um código com as chaves e modelos para colar no app de um amigo. Só passe para quem você confia: quem tiver o código usa sua cota.</p>
        <div class="row"><button class="btn sm" id="cEx">Copiar código</button><button class="btn sm" id="cIm">Colar código</button></div>
        <div class="section-title">Conta · ${esc(Store.user)}</div>
        <div class="row"><button class="btn sm" id="cOut">Sair</button><button class="btn sm danger" id="cDel">Excluir conta</button></div>
        <p class="muted small" style="margin-top:16px">J.A.R.V.I.S. v2.6 · suas chaves ficam guardadas só neste aparelho.</p>`));
      const $ = id => B.querySelector(id);
      const save = () => {
        Object.assign(s, { provider: $('#cP').value, geminiKey: $('#cGK').value.trim(), openaiKey: $('#cOK').value.trim(), geminiModel: $('#cGM').value.trim() || 'gemini-flash-latest', openaiModel: $('#cOM').value.trim() || 'gpt-5-mini',
          ttsProvider: $('#cV').value, openaiVoice: $('#cOV').value, geminiVoice: $('#cGV').value, deviceVoice: $('#cDV').value, rate: +$('#cR').value, sttMode: $('#cSTT').value, faceMode: $('#cF').value, _perf: (() => { const m = $('#cPerf')?.value; if (m && m !== PERF.mode) { PERF.set(m); setTimeout(() => App.toast('Desempenho alterado — vale a partir da próxima vez que abrir o app'), 400); } return undefined; })(),
          introOn: $('#cIO').checked, introYT: !!$('#cIYT')?.checked, introVolume: +$('#cIV').value, introSeconds: +$('#cISec').value || 30,
          ytKey: $('#xYT').value.trim(), notionToken: $('#xNT').value.trim(), notionPage: $('#xNP').value.trim(), discordHook: $('#xDC').value.trim(), tgToken: $('#xTT').value.trim(), tgChat: $('#xTC').value.trim(), hooks: $('#xHK').value });
        if ($('#xAR')) s.autoRecord = $('#xAR').checked;
        if ($('#xAS')) { const want = $('#xAS').checked; if (want !== !!s.autoStart) { s.autoStart = want; window.jarvisDesktop.autoStart(want); } }
        Store.save(); App.refreshHud(); App.applyFace();
      };
      B.querySelectorAll('input,select').forEach(x => x.addEventListener('change', save));
      $('#cR').oninput = e => $('#cRv').textContent = e.target.value;
      $('#cTest').onclick = async () => { save(); const b = $('#cTest'); b.textContent = 'Testando...'; try { const r = await AI.json(D, 'Responda {"ok":true,"frase":"uma frase curta e espirituosa de mordomo confirmando que está online"}'); App.toast('✓ ' + (r?.frase || 'Online')); } catch (e) { App.toast(e.message === 'NOKEY' ? 'Coloque uma chave' : e.message); } b.textContent = 'Testar cérebro'; };
      $('#cVT').onclick = () => { save(); App.say(`Olá, ${D.profile.callName}. Esta é a minha voz. Sistemas de áudio calibrados e prontos.`); };
      Store.loadIntro().then(b => { $('#cIS').textContent = b ? `Música atual: ${b.name || 'arquivo salvo'} (${(b.size / 1048576).toFixed(1)} MB)` : 'Nenhuma música escolhida — vou usar o efeito sonoro de ignição.'; });
      $('#cIU').onclick = () => App.pickRaw('audio/*', async f => { await Store.saveIntro(f); App.toast('Música de abertura salva'); render(); });
      $('#cIT').onclick = () => { save(); FX.playIntro(Object.assign({}, s, { introOn: true, introSeconds: 12 })).then(ok => !ok && App.toast('Nenhuma música salva')); };
      $('#cID').onclick = async () => { FX.stopIntro(true); await Store.delIntro(); render(); };
      $('#cEx').onclick = () => { const code = 'JRV1.' + btoa(unescape(encodeURIComponent(JSON.stringify({ p: s.provider, g: s.geminiKey, o: s.openaiKey, gm: s.geminiModel, om: s.openaiModel, v: s.ttsProvider })))); navigator.clipboard?.writeText(code).then(() => App.toast('Código copiado'), () => prompt('Copie o código:', code)); };
      $('#cIm').onclick = () => { const c = prompt('Cole o código de configuração:'); if (!c) return; try { const o = JSON.parse(decodeURIComponent(escape(atob(c.trim().replace(/^JRV1\./, ''))))); Object.assign(s, { provider: o.p || s.provider, geminiKey: o.g || s.geminiKey, openaiKey: o.o || s.openaiKey, geminiModel: o.gm || s.geminiModel, openaiModel: o.om || s.openaiModel, ttsProvider: o.v || s.ttsProvider }); Store.save(); render(); App.refreshHud(); App.toast('Configuração importada'); } catch { App.toast('Código inválido'); } };
      $('#cOut').onclick = () => { close(); App.logout(); };
      $('#cDel').onclick = () => { if (confirm('Excluir sua conta, memória e histórico deste aparelho? Não dá para desfazer.')) { close(); Store.deleteAccount(); App.logout(true); } };
    }
  };

  // ---------- simulado ----------
  async function makeQuiz(mat, ass, n = 8, nivel = 'médio') {
    if (current !== 'study') open('study');
    body().innerHTML = '<div class="empty">⚙ Gerando simulado de ' + esc(mat || ass) + '...</div>';
    App.setStatus('thinking');
    try {
      const r = await AI.json(Store.d, `Crie um simulado de ${n} questões de múltipla escolha, nível ${nivel}, de ${mat || 'conhecimentos gerais'} sobre: ${ass || mat}. Para estudante brasileiro. Retorne {"titulo":"...","questoes":[{"pergunta":"...","alternativas":["a","b","c","d"],"correta":0,"explicacao":"explicação curta da resposta certa"}]}. Varie a posição da correta.`);
      if (!r?.questoes?.length) throw new Error('Não consegui gerar o simulado.');
      state.quiz = { title: r.titulo || `${mat} — ${ass}`, questions: r.questoes, answers: {}, finished: false, mat, ass };
      render(); App.setStatus('idle');
      App.say(`Simulado pronto: ${r.questoes.length} questões. Boa sorte, e nada de colar.`);
    } catch (e) { App.setStatus('idle'); App.toast(e.message === 'NOKEY' ? 'Configure a IA em Ajustes' : e.message); state.quiz = null; render(); }
  }
  function renderQuiz(B, D, q) {
    B.append(el(`<h3 style="margin:0 0 4px">${esc(q.title)}</h3><p class="muted small" style="margin:0">${q.questions.length} questões</p>`));
    if (q.finished) B.append(el(`<div class="score">${q.score.toFixed(1)}</div><p style="text-align:center;margin-top:-6px" class="muted">${q.right} de ${q.questions.length} acertos</p>`));
    q.questions.forEach((x, i) => {
      const n = el(`<div class="quiz-q"><p>${i + 1}. ${esc(x.pergunta)}</p>${x.alternativas.map((a, k) => `<button data-k="${k}">${'ABCDE'[k]}) ${esc(a)}</button>`).join('')}${q.finished ? `<div class="exp">💡 ${esc(x.explicacao || '')}</div>` : ''}</div>`);
      n.querySelectorAll('button').forEach(b => {
        const k = +b.dataset.k;
        if (q.finished) { if (k === x.correta) b.classList.add('right'); else if (q.answers[i] === k) b.classList.add('wrong'); }
        else if (q.answers[i] === k) b.classList.add('sel');
        b.onclick = () => { if (q.finished) return; q.answers[i] = k; FX.sfx.tap(); render(); };
      });
      B.append(n);
    });
    const row = el(`<div class="row" style="margin-top:14px">${q.finished ? '<button class="btn primary" id="qNew">Novo simulado</button><button class="btn" id="qExp">Jarvis, me explica os erros</button>' : '<button class="btn gold" id="qEnd">Entregar e corrigir</button><button class="btn ghost" id="qCan">Cancelar</button>'}</div>`);
    B.append(row);
    const $ = s => B.querySelector(s);
    if (!q.finished) {
      $('#qEnd').onclick = () => {
        const miss = q.questions.length - Object.keys(q.answers).length; if (miss && !confirm(`Faltam ${miss} questões. Entregar mesmo assim?`)) return;
        q.right = q.questions.filter((x, i) => q.answers[i] === x.correta).length; q.score = q.right / q.questions.length * 10; q.finished = true;
        D.quizzes.unshift({ title: q.title, score: q.score, at: Date.now() }); Store.save(); render(); body().scrollTop = 0;
        const s = q.score; FX.sfx.done();
        App.say(s >= 9 ? `Nota ${s.toFixed(1).replace('.', ',')}. Impecável. Estou quase sem nada para te ensinar.` : s >= 7 ? `Nota ${s.toFixed(1).replace('.', ',')}. Muito bom! Alguns detalhes para revisar e você fecha a prova.` : s >= 5 ? `Nota ${s.toFixed(1).replace('.', ',')}. Dá para melhorar. Quer que eu explique os erros?` : `Nota ${s.toFixed(1).replace('.', ',')}. Sem drama: vamos revisar juntos os pontos que você errou.`);
      };
      $('#qCan').onclick = () => { state.quiz = null; render(); };
    } else {
      $('#qNew').onclick = () => { state.quiz = null; render(); };
      $('#qExp').onclick = () => {
        const errs = q.questions.map((x, i) => q.answers[i] === x.correta ? null : `Pergunta: ${x.pergunta} | Respondi: ${x.alternativas[q.answers[i]] ?? '(em branco)'} | Certa: ${x.alternativas[x.correta]}`).filter(Boolean);
        close(); App.ask(errs.length ? `Tirei ${q.score.toFixed(1)} no simulado de ${q.title}. Me explica por voz, de forma didática, cada erro:\n${errs.join('\n')}` : `Gabaritei o simulado de ${q.title}! Me dá um desafio mais difícil sobre esse assunto.`);
      };
    }
  }

  // ---------- busca YouTube ----------
  async function search(qry) {
    state.ytQuery = qry; const D = Store.d; const res = body().querySelector('#yRes');
    if (!D.settings.ytKey && !D.settings.geminiKey) { window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent(qry), '_blank'); return; }
    if (res) res.innerHTML = '<div class="empty">Buscando...</div>';
    try {
      let items = [];
      const key = D.settings.ytKey || D.settings.geminiKey; // a chave do Google funciona se a YouTube Data API estiver ativada no projeto
      const r = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=8&relevanceLanguage=pt&q=${encodeURIComponent(qry)}&key=${encodeURIComponent(key)}`);
      if (r.ok) items = (await r.json()).items.map(i => ({ id: i.id.videoId, title: i.snippet.title, ch: i.snippet.channelTitle, th: i.snippet.thumbnails?.medium?.url }));
      else throw new Error('yt');
      state.ytResults = items; if (res) showResults(res, items);
    } catch {
      state.ytResults = null;
      if (res) res.innerHTML = `<div class="card"><p style="margin:0 0 8px">A busca interna precisa da <b>YouTube Data API</b> ativada na sua chave do Google. Enquanto isso:</p><a class="btn sm" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=${encodeURIComponent(qry)}">Buscar no YouTube ↗</a><p class="muted small">Depois copie o link do vídeo e cole aqui.</p></div>`;
    }
  }
  function showResults(box, items) {
    box.innerHTML = ''; items.forEach(v => { const n = el(`<div class="yt-res"><img src="${esc(v.th)}" alt=""><div><b>${esc(v.title)}</b><small class="muted">${esc(v.ch)}</small></div></div>`); n.firstElementChild.onclick = () => { state.ytUrl = 'https://youtu.be/' + v.id; render(); body().scrollTop = 0; }; box.append(n); });
  }

  // ---------- câmera ----------
  async function startCam(box) {
    stopCam(); box.querySelectorAll('video,img').forEach(x => x.remove());
    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: camFacing, width: { ideal: 1280 } }, audio: false });
      const v = document.createElement('video'); v.playsInline = true; v.muted = true; v.autoplay = true; v.srcObject = camStream; if (camFacing === 'user') v.style.transform = 'scaleX(-1)'; box.prepend(v);
    } catch { const i = document.getElementById('vInfo'); if (i) i.textContent = 'Câmera indisponível aqui. Use "Galeria" para escolher uma foto.'; }
  }
  function stopCam() { if (camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; } }

  return { open, close, isOpen, refresh, state, makeQuiz, search, get current() { return current; } };
})();
