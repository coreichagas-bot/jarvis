/* ===== Criador de slides do Jarvis =====
   A IA monta a apresentação (JSON) → visualizador em tela cheia → PDF (imprimir) ou arquivo .html (abre no Chrome). */
const Slides = (() => {
  let deck = null, i = 0;
  const THEMES = {
    holo: { bg: '#020a14', fg: '#e8fbff', ac: '#3ee0ff', ac2: '#ffb648', font: "'Segoe UI',system-ui,sans-serif" },
    claro: { bg: '#f6f8fb', fg: '#14202e', ac: '#0a7cff', ac2: '#ff7a1a', font: "'Segoe UI',system-ui,sans-serif" },
    escuro: { bg: '#111114', fg: '#f3f3f3', ac: '#b388ff', ac2: '#4dd0e1', font: "Georgia,'Times New Roman',serif" }
  };

  async function create(tema, qtd = 8, estilo = 'holo', publico = '') {
    App.toast('🧩 Montando os slides sobre ' + tema + '...', 6000);
    const D = Store.d;
    const r = await AI.json(D, `Crie uma apresentação de slides em português do Brasil sobre: "${tema}". ${publico ? 'Público: ' + publico + '.' : ''}
Use ${Math.max(3, Math.min(20, +qtd || 8))} slides. O primeiro é a capa; o último é um fechamento/conclusão.
Retorne JSON exatamente assim:
{"titulo":"...","subtitulo":"...","slides":[{"titulo":"...","topicos":["frase curta","..."],"destaque":"número ou frase de impacto opcional","nota":"o que falar neste slide (2-3 frases)"}]}
Regras: no máximo 5 tópicos por slide, cada um com até 12 palavras; conteúdo correto e útil; sem markdown.`);
    if (!r || !Array.isArray(r.slides) || !r.slides.length) throw new Error('A IA não devolveu os slides');
    deck = { titulo: r.titulo || tema, subtitulo: r.subtitulo || '', slides: r.slides, tema: THEMES[estilo] ? estilo : 'holo', criado: Date.now() };
    (D.decks = D.decks || []).unshift(deck); D.decks = D.decks.slice(0, 20); Store.save();
    open(deck); return deck;
  }

  function slideHTML(s, n, total, d, T) {
    const tops = (s.topicos || []).map(t => `<li>${esc(t)}</li>`).join('');
    const cover = n === 0;
    return `<section class="sl ${cover ? 'cover' : ''}">
      <div class="sl-corner tl"></div><div class="sl-corner br"></div>
      ${cover ? `<div class="sl-kicker">J.A.R.V.I.S. · apresentação</div><h1>${esc(s.titulo || d.titulo)}</h1><p class="sl-sub">${esc(d.subtitulo || (s.topicos || []).join(' · '))}</p>`
        : `<h2>${esc(s.titulo || '')}</h2><div class="sl-body"><ul>${tops}</ul>${s.destaque ? `<div class="sl-big">${esc(s.destaque)}</div>` : ''}</div>`}
      <div class="sl-foot"><span>${esc(d.titulo)}</span><span>${n + 1} / ${total}</span></div>
    </section>`;
  }
  function css(T) {
    return `.sl{position:relative;width:100%;aspect-ratio:16/9;background:${T.bg};color:${T.fg};font-family:${T.font};padding:5.5% 7%;box-sizing:border-box;overflow:hidden;display:flex;flex-direction:column;border:1px solid ${T.ac}33;
        background-image:radial-gradient(ellipse at 80% 0%,${T.ac}22,transparent 60%),linear-gradient(${T.ac}0d 1px,transparent 1px),linear-gradient(90deg,${T.ac}0d 1px,transparent 1px);background-size:auto,40px 40px,40px 40px}
      .sl h1{font-size:clamp(22px,5.2vw,64px);margin:auto 0 .2em;line-height:1.05;letter-spacing:-.01em}
      .sl h2{font-size:clamp(18px,3.4vw,42px);margin:0 0 .6em;color:${T.ac};letter-spacing:.01em}
      .sl-kicker{margin-top:auto;font-size:clamp(9px,1.1vw,14px);letter-spacing:.35em;text-transform:uppercase;color:${T.ac2}}
      .sl-sub{font-size:clamp(12px,1.7vw,22px);opacity:.8;margin:0 0 auto;max-width:80%}
      .sl.cover h1{background:linear-gradient(90deg,${T.fg},${T.ac});-webkit-background-clip:text;background-clip:text;color:transparent}
      .sl-body{display:flex;gap:5%;align-items:center;flex:1}
      .sl ul{margin:0;padding:0;list-style:none;flex:1}
      .sl li{font-size:clamp(12px,2vw,26px);margin:.45em 0;padding-left:1.3em;position:relative;line-height:1.3}
      .sl li:before{content:'';position:absolute;left:0;top:.5em;width:.55em;height:.55em;border:2px solid ${T.ac};transform:rotate(45deg)}
      .sl-big{flex:0 0 32%;font-size:clamp(18px,3.6vw,52px);font-weight:700;color:${T.ac2};text-align:center;border-left:2px solid ${T.ac}55;padding-left:4%}
      .sl-foot{display:flex;justify-content:space-between;font-size:clamp(8px,1vw,13px);opacity:.55;letter-spacing:.12em;text-transform:uppercase;margin-top:auto}
      .sl-corner{position:absolute;width:6%;aspect-ratio:1;border:2px solid ${T.ac}}
      .sl-corner.tl{top:3%;left:2.5%;border-right:0;border-bottom:0}.sl-corner.br{bottom:3%;right:2.5%;border-left:0;border-top:0}`;
  }
  function fileHTML(d) {
    const T = THEMES[d.tema] || THEMES.holo;
    const body = d.slides.map((s, n) => slideHTML(s, n, d.slides.length, d, T)).join('\n');
    return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(d.titulo)}</title>
<style>body{margin:0;background:#000;display:flex;flex-direction:column;gap:24px;padding:24px;box-sizing:border-box}${css(T)}
@media print{@page{size:16in 9in;margin:0}body{padding:0;gap:0;background:none}.sl{width:16in;height:9in;aspect-ratio:auto;page-break-after:always;border:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
body.show{padding:0;gap:0;height:100vh;overflow:hidden;justify-content:center;background:#000}body.show .sl{display:none;max-height:100vh;width:min(100vw,177.78vh);margin:auto}body.show .sl.on{display:flex}</style></head>
<body>${body}
<script>/* Clique ou setas para apresentar em tela cheia; F11 para tela cheia */
let i=0;const S=[...document.querySelectorAll('.sl')];function go(n){i=Math.max(0,Math.min(S.length-1,n));S.forEach((s,k)=>s.classList.toggle('on',k===i))}
document.addEventListener('keydown',e=>{if(['ArrowRight','PageDown',' '].includes(e.key)){document.body.classList.add('show');go(i+1)}if(['ArrowLeft','PageUp'].includes(e.key))go(i-1);if(e.key==='Escape')document.body.classList.remove('show');if(e.key==='Home'){document.body.classList.add('show');go(0)}});go(0);<\/script></body></html>`;
  }

  function open(d) {
    deck = d; i = 0;
    let el = $('slidesView');
    if (!el) { el = document.createElement('section'); el.id = 'slidesView'; el.className = 'slides-view'; document.body.append(el); }
    const T = THEMES[d.tema] || THEMES.holo;
    el.innerHTML = `<style>${css(T)}</style>
      <div class="sv-top"><b>${esc(d.titulo)}</b><span class="sv-n" id="svN"></span>
        <select id="svTema">${Object.keys(THEMES).map(k => `<option ${k === d.tema ? 'selected' : ''}>${k}</option>`).join('')}</select>
        <button class="btn sm" id="svPdf">⤓ PDF</button><button class="btn sm" id="svHtml">⤓ Arquivo</button><button class="btn sm" id="svChrome">🌐 Abrir no Chrome</button><button class="btn sm" id="svSay">🔊 Apresentar</button><button class="x" id="svX">×</button></div>
      <div class="sv-stage" id="svStage"></div>
      <div class="sv-nav"><button class="btn" id="svPrev">◀</button><div class="sv-note" id="svNote"></div><button class="btn" id="svNext">▶</button></div>`;
    el.classList.add('on');
    $('svX').onclick = close; $('svPrev').onclick = () => go(i - 1); $('svNext').onclick = () => go(i + 1);
    $('svTema').onchange = e => { d.tema = e.target.value; Store.save(); open(d); };
    $('svPdf').onclick = () => printPDF(d);
    $('svHtml').onclick = () => download(d);
    $('svChrome').onclick = () => openChrome(d);
    $('svSay').onclick = () => present();
    let sx = null; const st = $('svStage');
    st.ontouchstart = e => sx = e.touches[0].clientX; st.ontouchend = e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1)); sx = null; };
    document.addEventListener('keydown', key);
    go(0);
  }
  function key(e) { if (!$('slidesView')?.classList.contains('on') || /input|textarea|select/i.test(document.activeElement?.tagName)) return; if (e.key === 'ArrowRight') go(i + 1); if (e.key === 'ArrowLeft') go(i - 1); if (e.key === 'Escape') close(); }
  function go(n) {
    if (!deck) return; i = Math.max(0, Math.min(deck.slides.length - 1, n));
    const T = THEMES[deck.tema] || THEMES.holo;
    $('svStage').innerHTML = slideHTML(deck.slides[i], i, deck.slides.length, deck, T);
    $('svN').textContent = `${i + 1}/${deck.slides.length}`; $('svNote').textContent = deck.slides[i].nota || '';
  }
  let presenting = false;
  function present() {
    presenting = !presenting; if (!presenting) { Voice.stop(); return; }
    const step = () => { if (!presenting || !deck) return; const s = deck.slides[i]; Voice.speak(Store.d.settings, `${s.titulo}. ${s.nota || (s.topicos || []).join('. ')}`, { onEnd: () => { if (!presenting) return; if (i < deck.slides.length - 1) { go(i + 1); setTimeout(step, 500); } else presenting = false; } }); };
    step();
  }
  function close() { presenting = false; $('slidesView')?.classList.remove('on'); document.removeEventListener('keydown', key); }
  const fname = d => (d.titulo || 'slides').normalize('NFD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_').slice(0, 50) || 'slides';
  function download(d) {
    const b = new Blob([fileHTML(d)], { type: 'text/html' }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = fname(d) + '.html'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    App.toast('Arquivo salvo — abra no Chrome e use as setas para apresentar');
  }
  function printPDF(d) {
    const w = window.open('', '_blank'); if (!w) return App.toast('Permita pop-ups para gerar o PDF');
    w.document.write(fileHTML(d)); w.document.close(); setTimeout(() => { w.focus(); w.print(); }, 600);
  }
  async function openChrome(d) {
    const J = window.jarvisDesktop;
    if (J && J.openInChrome) { const f = await J.saveFile(fileHTML(d), fname(d) + '.html'); const r = await J.openInChrome(f); App.toast(r.ok ? '🌐 Abrindo os slides no Chrome' : '✗ ' + r.err); return; }
    const w = window.open('', '_blank'); if (!w) return App.toast('Permita pop-ups'); w.document.write(fileHTML(d)); w.document.close();
  }
  function list() { return Store.d.decks || []; }
  return { create, open, close, list, fileHTML };
})();
