/* ===== Desempenho: modo leve automático em aparelhos mais fracos ===== */
window.PERF = (() => {
  const saved = (() => { try { return localStorage.getItem('jarvis.perf') || 'auto'; } catch { return 'auto'; } })();
  const weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  const P = { mode: saved, lite: saved === 'leve' || (saved === 'auto' && weak) };
  P.fps = P.lite ? 30 : 60;
  P.dpr = () => Math.min(window.devicePixelRatio || 1, P.lite ? 1.25 : 1.75);
  P.set = m => { try { localStorage.setItem('jarvis.perf', m); } catch { } };
  /** loop de animação que respeita o fps e pausa com o app escondido */
  P.loop = (fn, fps) => { let last = 0; const step = n => { requestAnimationFrame(step); if (document.hidden) return; const f = fps || P.fps; if (n - last < 1000 / f - 2) return; last = n; fn(n); }; requestAnimationFrame(step); };
  return P;
})();
/* ===== Armazenamento local: contas, dados por usuário, áudio da intro ===== */
const Store = (() => {
  const LS = window.localStorage;
  const K_USERS = 'jarvis.users', K_SESSION = 'jarvis.session';
  const get = (k, d) => { try { const v = LS.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
  const set = (k, v) => LS.setItem(k, JSON.stringify(v));

  const enc = new TextEncoder();
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  async function hashPass(pass, saltHex) {
    if (!crypto.subtle) { // fallback para contexto sem https (raro)
      let h = 0; const s = saltHex + pass; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return 'x' + h;
    }
    const key = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
    const salt = new Uint8Array(saltHex.match(/../g).map(h => parseInt(h, 16)));
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' }, key, 256);
    return hex(bits);
  }

  const DEFAULT_DATA = () => ({
    profile: { callName: '', honorific: 'nome', city: '', about: '' },
    settings: {
      provider: 'gemini', geminiKey: '', openaiKey: '', ytKey: '',
      geminiModel: 'gemini-flash-latest', openaiModel: 'gpt-5-mini',
      ttsProvider: 'auto', geminiVoice: 'Charon', openaiVoice: 'onyx',
      geminiTtsModel: 'gemini-2.5-flash-preview-tts', openaiTtsModel: 'gpt-4o-mini-tts',
      deviceVoice: '', rate: 1.0, faceMode: 'holo3d', introOn: true, introVolume: 0.8, introSeconds: 30, convMode: true
    },
    memory: [], history: [], tasks: [], reminders: [], events: [], notes: [], contacts: [], quizzes: [],
    onboarded: false, created: Date.now()
  });

  function deepMerge(base, extra) {
    for (const k in extra) {
      if (extra[k] && typeof extra[k] === 'object' && !Array.isArray(extra[k]) && base[k] && typeof base[k] === 'object') deepMerge(base[k], extra[k]);
      else base[k] = extra[k];
    }
    return base;
  }

  let current = null, data = null;

  const api = {
    users: () => get(K_USERS, {}),
    async signup(user, pass) {
      user = user.trim().toLowerCase();
      const users = get(K_USERS, {});
      if (users[user]) throw new Error('Esse usuário já existe neste aparelho.');
      const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
      users[user] = { salt, hash: await hashPass(pass, salt), created: Date.now() };
      set(K_USERS, users);
      set('jarvis.u.' + user, DEFAULT_DATA());
      return api.open(user);
    },
    async login(user, pass) {
      user = user.trim().toLowerCase();
      const u = get(K_USERS, {})[user];
      if (!u) throw new Error('Usuário não encontrado neste aparelho.');
      if (await hashPass(pass, u.salt) !== u.hash) throw new Error('Senha incorreta.');
      return api.open(user);
    },
    // Conta Google: o Google confirma quem é você; os dados continuam só neste aparelho
    google(p) {
      const user = 'g.' + String(p.sub).replace(/[^0-9a-z]/gi, '');
      const users = get(K_USERS, {});
      if (!users[user]) { users[user] = { google: true, email: p.email || '', created: Date.now() }; set(K_USERS, users); set('jarvis.u.' + user, DEFAULT_DATA()); }
      const D = api.open(user);
      if (!D.profile.callName && p.given_name) D.profile.callName = p.given_name;
      D.profile.email = p.email || D.profile.email || ''; D.profile.photo = p.picture || '';
      api.save(); return D;
    },
    open(user) {
      current = user;
      data = deepMerge(DEFAULT_DATA(), get('jarvis.u.' + user, {}));
      set(K_SESSION, user);
      return data;
    },
    resume() { const s = get(K_SESSION, null); if (s && get(K_USERS, {})[s]) return api.open(s); return null; },
    logout() { LS.removeItem(K_SESSION); current = null; data = null; },
    deleteAccount() {
      const users = get(K_USERS, {}); delete users[current]; set(K_USERS, users);
      LS.removeItem('jarvis.u.' + current); idbDel('intro.' + current); api.logout();
    },
    get user() { return current; },
    get d() { return data; },
    save() { if (current) set('jarvis.u.' + current, data); },
    uid: () => Math.random().toString(36).slice(2, 10),
    // áudio da intro por usuário (IndexedDB)
    saveIntro: blob => idbPut('intro.' + current, blob),
    loadIntro: () => idbGet('intro.' + current),
    delIntro: () => idbDel('intro.' + current)
  };

  // ---- IndexedDB mínimo ----
  function idb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('jarvis', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('blobs');
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  async function idbPut(k, v) { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction('blobs', 'readwrite'); t.objectStore('blobs').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); }
  async function idbGet(k) { try { const db = await idb(); return await new Promise(res => { const r = db.transaction('blobs').objectStore('blobs').get(k); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); } catch { return null; } }
  async function idbDel(k) { try { const db = await idb(); db.transaction('blobs', 'readwrite').objectStore('blobs').delete(k); } catch { } }

  return api;
})();
