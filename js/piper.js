/* ===== Voz neural dentro do app (Piper TTS, roda no aparelho, grátis, sem chave) =====
   Biblioteca: @mintplex-labs/piper-tts-web (MIT) + onnxruntime-web (MIT).
   Voz: pt_BR-faber-medium (~63 MB, baixa uma vez e fica guardada no aparelho). */
const LIB = 'https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.4/+esm';
const P = { ready: false, loading: null, failed: null, voice: 'pt_BR-faber-medium', progress: 0 };
window.PiperTTS = P;
let lib = null;

P.load = function (onProgress) {
  if (P.ready) return Promise.resolve();
  if (P.loading) return P.loading;
  P.loading = (async () => {
    lib = await import(LIB);
    // primeira frase força o download e a inicialização do modelo
    await lib.predict({ text: 'Olá.', voiceId: P.voice }, p => {
      if (p && p.total) { P.progress = p.loaded / p.total; onProgress && onProgress(P.progress); }
    });
    P.ready = true;
  })().catch(e => { P.failed = e; P.loading = null; throw e; });
  return P.loading;
};
P.isCached = async function () {
  try { if (!lib) lib = await import(LIB); return (await lib.stored()).includes(P.voice); } catch { return false; }
};
/** Gera a fala e devolve um Blob WAV */
P.speak = async function (text) {
  if (!P.ready) await P.load();
  return lib.predict({ text, voiceId: P.voice });
};
