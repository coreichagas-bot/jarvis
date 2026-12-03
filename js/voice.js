/* ===== Voz: fala do Jarvis (OpenAI / Gemini / voz do aparelho) e escuta (reconhecimento de fala) ===== */
const Voice = (() => {
  let analyser = null, curSrc = null, curAudio = null, level = 0, fakeLvl = 0, speakingDevice = false, stopFlag = false;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

  function getAnalyser() {
    const a = FX.ac();
    if (!analyser) { analyser = a.createAnalyser(); analyser.fftSize = 512; analyser.smoothingTimeConstant = 0.6; analyser.connect(a.destination); }
    return analyser;
  }
  const buf = new Uint8Array(256);
  function readLevel() {
    if (speakingDevice) { fakeLvl = 0.35 + 0.45 * Math.abs(Math.sin(performance.now() / 90)) * Math.random(); return fakeLvl; }
    if (!analyser || (!curSrc && !curAudio)) return Math.max(0, level *= 0.9);
    analyser.getByteTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; s += v * v; }
    level = Math.min(1, Math.sqrt(s / buf.length) * 4.2); return level;
  }
  function waveData() { if (!analyser) return null; const d = new Uint8Array(analyser.fftSize); analyser.getByteTimeDomainData(d); return d; }

  function clean(t) {
    return String(t || '').replace(/https?:\/\/\S+/g, '').replace(/[*_#`>|~]/g, '').replace(/\[(.*?)\]\(.*?\)/g, '$1')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').replace(/\s+/g, ' ').trim();
  }

  // ---------- provedores de TTS ----------
  async function ttsOpenAI(s, text) {
    const r = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.openaiKey },
      body: JSON.stringify({ model: s.openaiTtsModel || 'gpt-4o-mini-tts', voice: s.openaiVoice || 'onyx', input: text, response_format: 'mp3', speed: s.rate || 1,
        instructions: 'Fale em português do Brasil, sotaque brasileiro natural. Personagem: mordomo digital sofisticado, voz grave, calma, confiante, levemente irônica e acolhedora. Ritmo fluido, nada robótico.' })
    });
    if (!r.ok) throw new Error('TTS OpenAI ' + r.status);
    const ab = await r.arrayBuffer(); return FX.ac().decodeAudioData(ab);
  }
  async function ttsGemini(s, text) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(s.geminiTtsModel || 'gemini-2.5-flash-preview-tts')}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': s.geminiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `Leia em português do Brasil, com voz de mordomo digital elegante, calmo, confiante e levemente irônico, ritmo natural: ${text}` }] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: s.geminiVoice || 'Charon' } } } }
      })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error('TTS Gemini ' + r.status + ' ' + (j.error?.message || ''));
    const part = j.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
    if (!part) throw new Error('TTS Gemini sem áudio');
    const bin = atob(part.inlineData.data), n = bin.length >> 1, a = FX.ac();
    const rate = Number((part.inlineData.mimeType.match(/rate=(\d+)/) || [])[1]) || 24000;
    const ab = a.createBuffer(1, n, rate), ch = ab.getChannelData(0);
    for (let i = 0; i < n; i++) { let v = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8); if (v > 32767) v -= 65536; ch[i] = v / 32768; }
    return ab;
  }
  async function ttsPiper(s, text) {
    if (!window.PiperTTS) throw new Error('Voz do app indisponível');
    const blob = await PiperTTS.speak(text);
    return FX.ac().decodeAudioData(await blob.arrayBuffer());
  }
  function playBuffer(ab) {
    return new Promise(res => {
      const a = FX.ac(), src = a.createBufferSource(); src.buffer = ab; src.playbackRate.value = ab._piper ? Math.max(0.8, Math.min(1.25, Store.d?.settings.rate || 1)) : 1; src.connect(getAnalyser());
      curSrc = src; src.onended = () => { if (curSrc === src) curSrc = null; res(); }; src.start();
    });
  }
  function pickDeviceVoice(s) {
    const vs = speechSynthesis.getVoices();
    if (s.deviceVoice) { const v = vs.find(v => v.name === s.deviceVoice); if (v) return v; }
    const pt = vs.filter(v => /pt[-_]BR/i.test(v.lang));
    return pt.find(v => /natural|neural|online|premium|enhanced|aprimorad/i.test(v.name) && /antonio|thiago|daniel|felipe|male|masculin/i.test(v.name)) || pt.find(v => /natural|neural|online|premium|enhanced|aprimorad/i.test(v.name)) || pt.find(v => /google/i.test(v.name)) || pt.find(v => /antonio|daniel|felipe|male|masculin/i.test(v.name)) || pt[0] || vs.find(v => /^pt/i.test(v.lang)) || null;
  }
  function speakDevice(s, text) {
    return new Promise(res => {
      if (!('speechSynthesis' in window)) return res();
      speechSynthesis.cancel();
      // divide em frases para não travar no Android
      const parts = text.match(/[^.!?]+[.!?]*/g) || [text]; let i = 0; speakingDevice = true;
      const next = () => {
        if (i >= parts.length || stopFlag) { speakingDevice = false; return res(); }
        const u = new SpeechSynthesisUtterance(parts[i++].trim()); const v = pickDeviceVoice(s);
        if (v) u.voice = v; u.lang = 'pt-BR'; u.rate = s.rate || 1; u.pitch = 0.9;
        u.onend = next; u.onerror = next; speechSynthesis.speak(u);
      };
      next();
    });
  }

  const bad = {}; // provedores que falharam nesta sessão (chave errada, sem créditos...)
  const piperOk = () => !!window.PiperTTS && !PiperTTS.failed;
  function provider(s) {
    const p = s.ttsProvider || 'auto';
    if (p === 'openai' && s.openaiKey && !bad.openai) return 'openai';
    if (p === 'gemini' && s.geminiKey && !bad.gemini) return 'gemini';
    if (p === 'piper' && piperOk()) return 'piper';
    if (p === 'device') return 'device';
    if (s.openaiKey && !bad.openai) return 'openai';
    if (s.geminiKey && !bad.gemini) return 'gemini';
    return piperOk() ? 'piper' : 'device';
  }
  // baixa a voz neural do app em segundo plano (uma vez) e avisa o progresso
  let warned = false;
  function warmPiper(s) {
    if (!piperOk() || PiperTTS.ready || PiperTTS.loading) return;
    PiperTTS.isCached().then(cached => {
      if (!cached && !warned) { warned = true; window.App && App.toast('🎙 Baixando a voz neural do Jarvis (63 MB, só uma vez)...', 6000); }
      PiperTTS.load(p => { const el = document.getElementById('stVoice'); if (el && p < 1) el.textContent = 'Voz ' + Math.round(p * 100) + '%'; })
        .then(() => { const el = document.getElementById('stVoice'); if (el) el.textContent = 'Neural do app'; if (!cached) window.App && App.toast('✓ Voz neural pronta'); })
        .catch(e => console.warn('Voz do app falhou', e));
    });
  }

  async function speak(s, text, hooks = {}) {
    text = clean(text); if (!text) return;
    stop(); stopFlag = false;
    let prov = provider(s);
    // voz do app ainda baixando: fala com a do aparelho enquanto isso
    if (prov === 'piper' && !PiperTTS.ready) { warmPiper(s); prov = 'device'; }
    hooks.onStart && hooks.onStart(prov);
    try {
      if (prov === 'device') await speakDevice(s, text);
      else {
        // divide textos longos em blocos para começar a falar mais rápido
        const chunks = splitChunks(text, prov === 'gemini' ? 380 : prov === 'piper' ? 160 : 900);
        let pending = synth(prov, s, chunks[0]);
        for (let i = 0; i < chunks.length; i++) {
          const ab = await pending; if (stopFlag) break;
          if (i + 1 < chunks.length) pending = synth(prov, s, chunks[i + 1]);
          await playBuffer(ab); if (stopFlag) break;
        }
      }
    } catch (e) {
      console.warn('TTS falhou', prov, e);
      if (/ 40[0-3]| 429|quota|key/i.test(e.message)) bad[prov] = true;
      hooks.onFallback && hooks.onFallback(e);
      if (!stopFlag) {
        let next = provider(s);
        if (next === prov && prov !== 'piper' && piperOk() && PiperTTS.ready) next = 'piper'; // erro temporário (ex.: 503): usa a voz do app só desta vez
        if (next !== prov && next !== 'device' && (next !== 'piper' || PiperTTS.ready)) { if (next === 'piper' && !bad[prov]) { s = Object.assign({}, s, { ttsProvider: 'piper' }); } return speak(s, text, hooks); }
        if (next === 'piper') warmPiper(s);
        await speakDevice(s, text);
      }
    }
    hooks.onEnd && hooks.onEnd();
  }
  const synth = (prov, s, t) => prov === 'openai' ? ttsOpenAI(s, t) : prov === 'piper' ? ttsPiper(s, t).then(b => (b._piper = 1, b)) : ttsGemini(s, t);
  function splitChunks(t, max) {
    const sents = t.match(/[^.!?]+[.!?]*\s*/g) || [t]; const out = []; let cur = '';
    for (const x of sents) { if ((cur + x).length > max && cur) { out.push(cur.trim()); cur = ''; } cur += x; }
    if (cur.trim()) out.push(cur.trim());
    // primeiro bloco curto para resposta rápida
    if (out.length && out[0].length > 220) { const f = out[0].match(/^[^.!?]+[.!?]*/); if (f && f[0].length < out[0].length) { out.splice(0, 1, f[0].trim(), out[0].slice(f[0].length).trim()); } }
    return out.filter(Boolean);
  }
  function stop() {
    stopFlag = true;
    try { curSrc && curSrc.stop(); } catch { } curSrc = null;
    if ('speechSynthesis' in window) speechSynthesis.cancel(); speakingDevice = false;
  }

  // ---------- escuta ----------
  let rec = null, mediaRec = null;
  const hasNativeSTT = !!SR;
  function listen(D, { onInterim, onLevel, direct } = {}) {
    return new Promise((resolve, reject) => {
      if (SR && D.settings.sttMode !== 'ai' && !window.jarvisDesktop) {
        rec = new SR(); rec.lang = 'pt-BR'; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
        let final = '', interim = '', got = false;
        rec.onresult = e => {
          interim = ''; got = true;
          for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) final += r[0].transcript; else interim += r[0].transcript; }
          onInterim && onInterim((final + ' ' + interim).trim());
        };
        rec.onerror = e => { if (e.error === 'no-speech' || e.error === 'aborted') return; if (e.error === 'not-allowed') reject(new Error('Permita o microfone para conversar comigo.')); else if (!got) reject(new Error('Falha no reconhecimento: ' + e.error)); };
        rec.onend = () => { rec = null; resolve((final || interim).trim()); };
        try { rec.start(); } catch (e) { reject(e); }
      } else {
        recordAndTranscribe(D, onInterim, onLevel, direct).then(resolve, reject);
      }
    });
  }
  async function recordAndTranscribe(D, onInterim, onLevel, direct) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const a = FX.ac(), src = a.createMediaStreamSource(stream), an = a.createAnalyser(); an.fftSize = 1024; src.connect(an);
    const chunks = []; mediaRec = new MediaRecorder(stream); mediaRec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const d = new Uint8Array(an.fftSize); let spoke = false, silentSince = 0; const t0 = performance.now();
    onInterim && onInterim('ouvindo...');
    await new Promise(res => {
      mediaRec.onstop = res; mediaRec.start(200);
      const iv = setInterval(() => {
        an.getByteTimeDomainData(d); let s = 0; for (const v of d) { const x = (v - 128) / 128; s += x * x; } const rms = Math.sqrt(s / d.length);
        onLevel && onLevel(Math.min(1, rms * 5));
        const now = performance.now();
        if (rms > 0.035) { spoke = true; silentSince = 0; } else if (spoke && !silentSince) silentSince = now;
        if ((spoke && silentSince && now - silentSince > 950) || now - t0 > 15000 || (!spoke && now - t0 > 7000) || !mediaRec || mediaRec.state !== 'recording') { clearInterval(iv); try { mediaRec.stop(); } catch { res(); } }
      }, 60);
    });
    stream.getTracks().forEach(t => t.stop()); mediaRec = null;
    if (!spoke) return '';
    const blob = new Blob(chunks, { type: chunks[0]?.type || 'audio/webm' });
    // Gemini entende o áudio direto: transcreve e responde numa chamada só (bem mais rápido)
    if (direct && AI.activeProvider(D.settings) === 'gemini') return { audio: { kind: 'audio', mime: (blob.type || 'audio/webm').split(';')[0], data: await blobToB64(blob) } };
    onInterim && onInterim('transcrevendo...');
    return AI.transcribe(D, new Blob(chunks, { type: chunks[0]?.type || 'audio/webm' }));
  }
  function stopListening() { try { rec && rec.stop(); } catch { } try { mediaRec && mediaRec.state === 'recording' && mediaRec.stop(); } catch { } }

  return { warmPiper, speak, stop, listen, stopListening, readLevel, waveData, clean, provider, hasNativeSTT, voices: () => ('speechSynthesis' in window ? speechSynthesis.getVoices() : []) };
})();
