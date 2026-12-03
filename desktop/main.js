/* ===== J.A.R.V.I.S. — app de PC (Electron). Dá ao Jarvis poderes no Windows. ===== */
const { app, BrowserWindow, ipcMain, shell, desktopCapturer, session, globalShortcut, Tray, Menu, nativeImage, dialog, screen } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
const { exec, execFile } = require('child_process');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
let win = null, tray = null;
const ROOT = path.join(__dirname, '..');

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });

function createWindow() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({
    width: Math.min(1280, width), height: Math.min(860, height), minWidth: 380, minHeight: 600,
    backgroundColor: '#02060d', title: 'J.A.R.V.I.S.', icon: path.join(ROOT, 'icons', 'icon-512.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: true, autoplayPolicy: 'no-user-gesture-required' }
  });
  win.loadFile(path.join(ROOT, 'index.html'));
  if (process.env.JARVIS_SMOKE) win.webContents.on('console-message', (e, lvl, msg) => { if (lvl >= 2) console.log('PAGE', msg); });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); shell.openExternal(url); } });
  win.on('close', e => { if (!app.isQuitting) { e.preventDefault(); win.hide(); } });
}

app.whenReady().then(() => {
  // microfone, câmera e captura de tela liberados para o próprio app
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(['media', 'notifications', 'clipboard-read', 'clipboard-sanitized-write', 'geolocation', 'display-capture'].includes(perm)));
  session.defaultSession.setDisplayMediaRequestHandler((req, cb) => {
    desktopCapturer.getSources({ types: ['screen'] }).then(s => cb({ video: s[0], audio: 'loopback' })).catch(() => cb({}));
  }, { useSystemPicker: false });
  // players do YouTube exigem um site de origem: usa a página oficial do Jarvis
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ['https://www.youtube.com/embed/*', 'https://www.youtube-nocookie.com/embed/*'] }, (d, cb) => {
    d.requestHeaders['Referer'] = 'https://coreichagas-bot.github.io/jarvis/'; cb({ requestHeaders: d.requestHeaders });
  });
  createWindow();
  // atualização automática pelo GitHub Releases (só no app instalado)
  if (app.isPackaged && !process.env.PORTABLE_EXECUTABLE_DIR) {
    try {
      const { autoUpdater } = require('electron-updater');
      autoUpdater.on('update-downloaded', () => { try { win.webContents.executeJavaScript("window.App && App.toast('⬆ Atualização do Jarvis baixada — vai ser instalada quando você fechar o app', 8000)"); } catch { } });
      autoUpdater.checkForUpdatesAndNotify().catch(() => { });
      setInterval(() => autoUpdater.checkForUpdates().catch(() => { }), 6 * 3600 * 1000);
    } catch (e) { console.warn('updater', e.message); }
  }
  // ícone na bandeja + atalho global
  try {
    tray = new Tray(nativeImage.createFromPath(path.join(ROOT, 'icons', 'icon-192.png')).resize({ width: 16, height: 16 }));
    tray.setToolTip('J.A.R.V.I.S.');
    tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Abrir Jarvis', click: () => { win.show(); win.focus(); } }, { label: 'Falar com o Jarvis (Ctrl+Shift+J)', click: summon }, { type: 'separator' }, { label: 'Sair', click: () => { app.isQuitting = true; app.quit(); } }]));
    tray.on('click', () => { win.show(); win.focus(); });
  } catch { }
  globalShortcut.register('CommandOrControl+Shift+J', summon);
});
function summon() { win.show(); win.focus(); win.webContents.send('summon'); }
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => { });

// ---------- abrir programas ----------
const KNOWN = {
  spotify: 'spotify:', discord: 'discord:', steam: 'steam:', roblox: 'roblox:', whatsapp: 'whatsapp:', 'microsoft store': 'ms-windows-store:', configurações: 'ms-settings:', configuracoes: 'ms-settings:',
  calculadora: 'calc', calc: 'calc', 'bloco de notas': 'notepad', notepad: 'notepad', paint: 'mspaint', explorador: 'explorer', arquivos: 'explorer', 'meus arquivos': 'explorer',
  'gerenciador de tarefas': 'taskmgr', cmd: 'cmd', terminal: 'wt', powershell: 'powershell', vscode: 'code', 'vs code': 'code', 'visual studio code': 'code',
  chrome: 'chrome', 'google chrome': 'chrome', edge: 'msedge', firefox: 'firefox', word: 'winword', excel: 'excel', powerpoint: 'powerpnt', obs: 'obs64',
  'roblox studio': 'roblox-studio:', câmera: 'microsoft.windows.camera:', camera: 'microsoft.windows.camera:', relógio: 'ms-clock:', email: 'mailto:', 'e-mail': 'mailto:'
};
const SITES = { youtube: 'https://youtube.com', instagram: 'https://instagram.com', gmail: 'https://mail.google.com', netflix: 'https://netflix.com', twitch: 'https://twitch.tv', tiktok: 'https://tiktok.com', notion: 'https://notion.so', 'chat gpt': 'https://chatgpt.com', chatgpt: 'https://chatgpt.com', github: 'https://github.com', 'youtube music': 'https://music.youtube.com', 'google agenda': 'https://calendar.google.com', drive: 'https://drive.google.com' };
function startMenuLinks() {
  const dirs = [path.join(process.env.ProgramData || 'C:/ProgramData', 'Microsoft/Windows/Start Menu/Programs'), path.join(process.env.APPDATA || '', 'Microsoft/Windows/Start Menu/Programs'), path.join(os.homedir(), 'Desktop'), 'C:/Users/Public/Desktop'];
  const out = [];
  const walk = (d, depth = 0) => { if (depth > 3) return; let e = []; try { e = fs.readdirSync(d, { withFileTypes: true }); } catch { return; } for (const x of e) { const p = path.join(d, x.name); if (x.isDirectory()) walk(p, depth + 1); else if (/\.(lnk|url|exe)$/i.test(x.name)) out.push({ name: x.name.replace(/\.(lnk|url|exe)$/i, ''), p }); } };
  dirs.forEach(d => walk(d)); return out;
}
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
ipcMain.handle('openApp', async (e, name) => {
  const n = norm(name);
  if (/^https?:\/\//.test(name)) { await shell.openExternal(name); return { ok: true, how: 'site' }; }
  for (const [k, v] of Object.entries(SITES)) if (n === norm(k)) { await shell.openExternal(v); return { ok: true, how: 'site', target: k }; }
  // atalhos do menu iniciar / área de trabalho (programas instalados de verdade)
  const links = startMenuLinks(); const words = n.split(/\s+/);
  let best = null, score = 0;
  for (const l of links) { const ln = norm(l.name); if (/uninstall|desinstal/.test(ln)) continue; let sc = ln === n ? 100 : ln.startsWith(n) ? 60 : words.every(w => ln.includes(w)) ? 40 - ln.length * 0.1 : 0; if (sc > score) { score = sc; best = l; } }
  if (best && score >= 40) { const r = await shell.openPath(best.p); return { ok: !r, how: 'atalho', target: best.name, err: r }; }
  for (const [k, v] of Object.entries(KNOWN)) if (n === norm(k) || n.includes(norm(k))) {
    if (v.endsWith(':')) { await shell.openExternal(v); return { ok: true, how: 'uri', target: k }; }
    return new Promise(res => exec(`start "" ${v}`, { shell: 'cmd.exe' }, err => res({ ok: !err, how: 'cmd', target: k })));
  }
  if (best) { const r = await shell.openPath(best.p); return { ok: !r, how: 'atalho', target: best.name }; }
  // último recurso: tenta como site
  if (/^[\w-]+\.[a-z]{2,}/i.test(name)) { await shell.openExternal('https://' + name); return { ok: true, how: 'site' }; }
  return { ok: false, err: 'Não encontrei esse programa instalado.' };
});
ipcMain.handle('listApps', () => startMenuLinks().map(l => l.name).filter(n => !/uninstall|desinstal/i.test(n)).slice(0, 400));
ipcMain.handle('openExternal', (e, url) => shell.openExternal(url));
// Chrome: abre um link ou arquivo direto no Google Chrome (se não tiver, usa o navegador padrão)
function chromePath() {
  const fs = require('fs'), path = require('path');
  const c = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).map(b => path.join(b, 'Google', 'Chrome', 'Application', 'chrome.exe'));
  return c.find(p => { try { return fs.existsSync(p); } catch { return false; } });
}
ipcMain.handle('openInChrome', async (e, target) => {
  const t = String(target || ''); if (!/^(https?:\/\/|[a-zA-Z]:[\\/])/.test(t)) return { ok: false, err: 'Endereço inválido' };
  const exe = chromePath();
  if (!exe) { if (/^https?:/.test(t)) await shell.openExternal(t); else await shell.openPath(t); return { ok: true, how: 'padrao' }; }
  require('child_process').spawn(exe, [t], { detached: true, stdio: 'ignore' }).unref(); return { ok: true, how: 'chrome' };
});
ipcMain.handle('saveFile', async (e, text, name) => {
  const fs = require('fs'), path = require('path');
  const dir = path.join(app.getPath('documents'), 'Jarvis'); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, String(name || 'arquivo.html').replace(/[\\/:*?"<>|]/g, '_')); fs.writeFileSync(f, String(text)); return f;
});

// ---------- gravação e print da tela ----------
const videosDir = () => { const d = path.join(app.getPath('videos'), 'Jarvis'); fs.mkdirSync(d, { recursive: true }); return d; };
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
ipcMain.handle('saveRecording', async (e, buf, ext = 'webm') => { const f = path.join(videosDir(), `gravacao-${stamp()}.${ext}`); fs.writeFileSync(f, Buffer.from(buf)); return f; });
ipcMain.handle('showFile', (e, f) => shell.showItemInFolder(f));
ipcMain.handle('screenshot', async (e, save) => {
  const d = screen.getPrimaryDisplay(); const sz = { width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) };
  const [s] = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: sz });
  const png = s.thumbnail.toPNG(); let file = null;
  if (save) { const dir = path.join(app.getPath('pictures'), 'Jarvis'); fs.mkdirSync(dir, { recursive: true }); file = path.join(dir, `print-${stamp()}.png`); fs.writeFileSync(file, png); }
  const small = s.thumbnail.resize({ width: Math.min(1600, sz.width) }).toJPEG(80);
  return { file, jpeg: small.toString('base64') };
});

// ---------- otimização do PC ----------
const run = (cmd) => new Promise(res => exec(cmd, { shell: 'powershell.exe', maxBuffer: 8 << 20, windowsHide: true }, (err, out) => res(String(out || ''))));
function cpuLoad() { return new Promise(res => { const a = os.cpus(); setTimeout(() => { const b = os.cpus(); let idle = 0, tot = 0; b.forEach((c, i) => { for (const k in c.times) tot += c.times[k] - a[i].times[k]; idle += c.times.idle - a[i].times.idle; }); res(Math.round(100 - idle / tot * 100)); }, 700); }); }
ipcMain.handle('sysInfo', async () => {
  const [cpu, procs, disks, tempSize] = await Promise.all([
    cpuLoad(),
    run(`Get-Process | Where-Object {$_.MainWindowTitle -ne '' -or $_.WorkingSet64 -gt 150MB} | Sort-Object WorkingSet64 -Descending | Select-Object -First 12 Id,ProcessName,@{n='MB';e={[math]::Round($_.WorkingSet64/1MB)}},MainWindowTitle | ConvertTo-Json`),
    run(`Get-PSDrive -PSProvider FileSystem | Where-Object {$_.Used -ne $null} | Select-Object Name,@{n='FreeGB';e={[math]::Round($_.Free/1GB,1)}},@{n='UsedGB';e={[math]::Round($_.Used/1GB,1)}} | ConvertTo-Json`),
    run(`$t=0; foreach($d in @($env:TEMP,"$env:WINDIR\\Temp")){ if(Test-Path $d){ $t += (Get-ChildItem $d -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum } }; [math]::Round($t/1MB)`)
  ]);
  const J = s => { try { const j = JSON.parse(s); return Array.isArray(j) ? j : j ? [j] : []; } catch { return []; } };
  return { cpu, cpuName: os.cpus()[0]?.model, cores: os.cpus().length, ramTotal: Math.round(os.totalmem() / 1073741824 * 10) / 10, ramFree: Math.round(os.freemem() / 1073741824 * 10) / 10, uptimeH: Math.round(os.uptime() / 360) / 10, procs: J(procs), disks: J(disks), tempMB: +tempSize.trim() || 0 };
});
ipcMain.handle('cleanTemp', async () => {
  const r = await dialog.showMessageBox(win, { type: 'question', buttons: ['Limpar', 'Cancelar'], defaultId: 0, cancelId: 1, title: 'Jarvis — limpeza', message: 'Apagar arquivos temporários antigos (mais de 1 dia) das pastas TEMP do Windows?', detail: 'Arquivos em uso são ignorados. Isso não mexe nos seus documentos.' });
  if (r.response !== 0) return { cancelled: true };
  const out = await run(`$f=0; foreach($d in @($env:TEMP,"$env:WINDIR\\Temp")){ if(Test-Path $d){ Get-ChildItem $d -Recurse -Force -File -ErrorAction SilentlyContinue | Where-Object {$_.LastWriteTime -lt (Get-Date).AddDays(-1)} | ForEach-Object { try { $s=$_.Length; Remove-Item $_.FullName -Force -ErrorAction Stop; $f+=$s } catch {} } } }; [math]::Round($f/1MB)`);
  return { freedMB: +out.trim() || 0 };
});
ipcMain.handle('killProcess', async (e, pid, name) => {
  const r = await dialog.showMessageBox(win, { type: 'warning', buttons: ['Fechar programa', 'Cancelar'], defaultId: 1, cancelId: 1, title: 'Jarvis', message: `Fechar "${name}"?`, detail: 'Trabalho não salvo nesse programa pode ser perdido.' });
  if (r.response !== 0) return { cancelled: true };
  try { process.kill(pid); return { ok: true }; } catch (err) { return { ok: false, err: err.message }; }
});
ipcMain.handle('powerPlan', async () => { await run('powercfg /setactive SCHEME_MIN'); return { ok: true }; });
ipcMain.handle('autoStart', (e, on) => { app.setLoginItemSettings({ openAtLogin: !!on }); return app.getLoginItemSettings().openAtLogin; });

// ---------- Notion (a API não aceita chamadas do navegador, então passa por aqui) ----------
ipcMain.handle('notion', async (e, { token, parent, title, text }) => {
  const id = String(parent || '').replace(/^.*?([0-9a-f]{32}).*$/i, '$1');
  const blocks = String(text || '').split(/\n+/).filter(Boolean).slice(0, 90).map(t => ({ object: 'block', type: 'paragraph', paragraph: { rich_text: [{ type: 'text', text: { content: t.slice(0, 1900) } }] } }));
  const r = await fetch('https://api.notion.com/v1/pages', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' }, body: JSON.stringify({ parent: { page_id: id }, properties: { title: { title: [{ text: { content: title || 'Nota do Jarvis' } }] } }, children: blocks }) });
  const j = await r.json(); if (!r.ok) return { ok: false, err: j.message || r.status }; return { ok: true, url: j.url };
});
ipcMain.handle('volume', async (e, dir) => { const k = dir === 'up' ? 175 : dir === 'down' ? 174 : 173; await run(`$w=New-Object -ComObject WScript.Shell; 1..${dir === 'mute' ? 1 : 5} | % { $w.SendKeys([char]${k}) }`); return true; });
ipcMain.handle('media', async (e, k) => { const code = { play: 179, next: 176, prev: 177 }[k] || 179; await run(`(New-Object -ComObject WScript.Shell).SendKeys([char]${code})`); return true; });

// ---------- busca de música/vídeo no YouTube (sem chave) ----------
ipcMain.handle('ytSearch', async (e, q) => {
  const r = await fetch('https://www.youtube.com/results?hl=pt&search_query=' + encodeURIComponent(q), { headers: { 'Accept-Language': 'pt-BR' } });
  const html = await r.text(); const out = []; const re = /"videoRenderer":\{"videoId":"([\w-]{11})".*?"title":\{"runs":\[\{"text":"(.*?)"\}/g; let m;
  while ((m = re.exec(html)) && out.length < 5) if (!out.some(x => x.id === m[1])) out.push({ id: m[1], title: m[2].replace(/\u0026/g, '&') });
  return out;
});

// ---------- autoteste (JARVIS_SMOKE=1) ----------
if (process.env.JARVIS_SMOKE) app.whenReady().then(() => setTimeout(async () => {
  const wc = win.webContents; const out = [];
  try {
    out.push(await wc.executeJavaScript(`JSON.stringify({app: typeof App, desk: !!window.jarvisDesktop, screen: document.querySelector('.screen.active')?.id})`));
    const apps = await wc.executeJavaScript('window.jarvisDesktop.listApps().then(a=>a.length)'); out.push('apps=' + apps);
    const sys = await wc.executeJavaScript('window.jarvisDesktop.sysInfo().then(s=>JSON.stringify({cpu:s.cpu,ram:s.ramTotal,procs:s.procs.length,disks:s.disks.length,temp:s.tempMB}))'); out.push(sys);
    const yt = await wc.executeJavaScript('window.jarvisDesktop.ytSearch("back in black acdc").then(r=>JSON.stringify(r[0]||null))'); out.push('yt=' + yt);
    out.push('head3d=' + await wc.executeJavaScript('JSON.stringify({ready: !!(window.Head3D&&Head3D.ready), failed: !!(window.Head3D&&Head3D.failed)})'));
    out.push('piper=' + await wc.executeJavaScript('PiperTTS.load().then(()=>PiperTTS.speak("Olá, teste de voz.")).then(b=>"ok "+b.size).catch(e=>"ERR "+e.message)'));
    out.push('face=' + await wc.executeJavaScript('Store.d ? Store.d.settings.faceMode : "sem conta"'));
    out.push('chrome=' + await wc.executeJavaScript('typeof window.jarvisDesktop.openInChrome + "/" + typeof Slides'));
    const img = await wc.capturePage(); fs.writeFileSync(process.env.JARVIS_SMOKE, img.toPNG());
  } catch (e) { out.push('ERR ' + e.message); }
  console.log('SMOKE', out.join(' | ')); app.isQuitting = true; app.quit();
}, 9000));
