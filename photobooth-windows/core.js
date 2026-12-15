/* Vespra Event Photobooth — application Windows des bornes.
   Ouvre l'appli des bornes du site en plein écran, se lance au démarrage de Windows,
   pilote le reflex Canon via digiCamControl (webserver, port 5513), enregistre les photos
   dans un dossier par événement et imprime sans fenêtre sur la DNP. */
const { app, BrowserWindow, ipcMain, shell, powerSaveBlocker, globalShortcut } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const URL_BORNE = 'https://www.vespraevent.fr/photobooth/app/';
const VERSION = (() => { try { return require('./version.json').version; } catch { return '0.0.0'; } })();   /* version du code actuellement chargé (peut être plus récente que celle de l'installation) */
const cmpVersion = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
const DCC = 'http://localhost:5513';

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }
/* icône Vespra dans la barre des tâches (sinon Windows affiche l'atome d'Electron) : l'image est dans l'installation, même quand le code vient d'une mise à jour */
const ICONE = (() => { try { const { nativeImage } = require('electron'); const im = nativeImage.createFromDataURL('data:image/png;base64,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'); return im.isEmpty() ? undefined : im; } catch { return undefined; } })();   /* logo Vespra sur carré blanc, intégré au code pour arriver par la mise à jour */
if (process.platform === 'win32') app.setAppUserModelId('com.vespraevent.photobooth');

const fichierReglages = () => path.join(app.getPath('userData'), 'reglages.json');
let R = { url: URL_BORNE, dossier: 'C:\\VespraEvent\\Photobooth', demarrageAuto: true, imprimante: '', pleinEcran: true };
try { R = { ...R, ...JSON.parse(fs.readFileSync(fichierReglages(), 'utf8')) }; } catch {}
const sauver = () => { try { fs.mkdirSync(path.dirname(fichierReglages()), { recursive: true }); fs.writeFileSync(fichierReglages(), JSON.stringify(R, null, 2)); } catch {} };

let fen = null, appareil = '', imprimantes = [];
/* pilote Canon intégré (USB direct) ; digiCamControl reste un repli si le pilote USB Windows n'est pas prêt */
let canon = null; try { canon = require('./canon.js').creer(); } catch (e) { console.error('canon.js', e.message); }
let canonMsg = '';
const propre = (s) => String(s || 'Evenement').replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Evenement';
const etat = () => ({ version: app.getVersion(), versionCode: VERSION, appareil, imprimante: R.imprimante, canonPresent: canon ? canon.presente() : false, erreurCanon: canonMsg || (canon ? require('./canon.js').derniereErreur() : ''), dossier: R.dossier, demarrageAuto: R.demarrageAuto });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function dcc(q, type = 'text', ms = 4000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(DCC + q, { signal: c.signal, cache: 'no-store' }); if (!r.ok) return null; return type === 'bin' ? Buffer.from(await r.arrayBuffer()) : (await r.text()).trim(); }
  catch { return null; } finally { clearTimeout(t); }
}

/* ── démarrage automatique de Windows ── */
function appliquerDemarrage() {
  if (process.platform !== 'win32') return;
  app.setLoginItemSettings({ openAtLogin: !!R.demarrageAuto, path: process.execPath });
}

/* ── fenêtre plein écran, sans barre, qui revient seule si le réseau manque ── */
function creerFenetre() {
  fen = new BrowserWindow({
    icon: ICONE, width: 1920, height: 1080, kiosk: R.pleinEcran !== false, fullscreen: R.pleinEcran !== false, autoHideMenuBar: true, backgroundColor: '#F6F5F2', title: 'Vespra Event Photobooth',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false, backgroundThrottling: false },
  });
  fen.removeMenu();
  const charger = () => fen.loadURL(R.url).catch(() => {});
  fen.webContents.on('did-fail-load', (_e, code, _d, url, principal) => {
    if (!principal || code === -3) return;
    fen.loadFile(path.join(__dirname, 'hors-ligne.html')).catch(() => {});
    setTimeout(charger, 5000);
  });
  fen.webContents.on('render-process-gone', () => setTimeout(charger, 1000));       /* plantage de la page : rechargée seule */
  fen.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  fen.webContents.session.setPermissionRequestHandler((_wc, perm, ok) => ok(['media', 'fullscreen', 'clipboard-sanitized-write'].includes(perm)));
  charger();
}

/* ── appareil photo (digiCamControl) ── */
async function detecter() {
  if (canon) {
    try { if (await canon.connecter()) { canonMsg = ''; if (appareil !== canon.nom()) { appareil = canon.nom(); if (fen) fen.webContents.send('etat', etat()); } return; } }
    catch (e) { canonMsg = e.message; }
    if (canon.nom() === '' && appareil && !appareil.includes('digiCam') && !/\(digiCamControl\)/.test(appareil)) { appareil = ''; if (fen) fen.webContents.send('etat', etat()); }
  }
  const r = await dcc('/?slc=get&param1=camera&param2=', 'text', 2500);
  const avant = appareil;
  appareil = r == null ? '' : (r && r !== '-' && !/^</.test(r) ? r : 'Reflex Canon (digiCamControl)');
  if (avant !== appareil && fen) fen.webContents.send('etat', etat());
}
setInterval(detecter, 5000);
/* digiCamControl lancé tout seul, réduit, si l'appli le trouve sur le PC et qu'il ne tourne pas */
async function lancerDcc() {
  if (process.platform !== 'win32' || (await dcc('/?slc=get&param1=camera&param2=', 'text', 1500)) != null) return;
  const l = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles].filter(Boolean).map((d) => path.join(d, 'digiCamControl', 'CameraControl.exe'));
  const exe = l.find((f) => fs.existsSync(f)); if (!exe) return;
  try { require('node:child_process').spawn(exe, [], { detached: true, stdio: 'ignore', windowsHide: true }).unref(); } catch {}
}

ipcMain.on('etat', (e) => { e.returnValue = etat(); });

/* ── mise à jour de l'appli depuis ses paramètres ──
   Le site publie /photobooth/app/maj/manifest.json ({version, fichiers:[{nom, sha256}]}) et les fichiers dans /photobooth/app/maj/<version>/.
   Les fichiers sont vérifiés (empreinte SHA-256) puis rangés dans le dossier de données de l'appli (jamais dans le dossier des photos) ;
   les événements, les réglages et les photos ne sont pas touchés. L'appli redémarre et rouvre le dernier événement. */
const FICHIERS_MAJ = ['core.js', 'preload.js', 'canon.js', 'hors-ligne.html', 'version.json'];
const urlMaj = () => new URL('maj/', R.url).href;
async function lireManifest() {
  const r = await fetch(urlMaj() + 'manifest.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error('Serveur injoignable (' + r.status + ')');
  const m = await r.json(); if (!m || !/^\d+\.\d+\.\d+$/.test(String(m.version)) || !Array.isArray(m.fichiers)) throw new Error('Manifeste invalide'); return m;
}
ipcMain.handle('maj-verifier', async () => {
  try { const m = await lireManifest(); return { ok: true, actuelle: VERSION, derniere: m.version, disponible: cmpVersion(m.version, VERSION) > 0, notes: String(m.notes || '') }; }
  catch (e) { return { ok: false, erreur: e.message || String(e) }; }
});
ipcMain.handle('maj-installer', async () => {
  try {
    const m = await lireManifest(); if (cmpVersion(m.version, VERSION) <= 0) return { ok: true, deja: true };
    const crypto = require('node:crypto'), base = path.join(app.getPath('userData'), 'code'), dest = path.join(base, m.version), tmp = dest + '.tmp';
    fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
    const manquants = FICHIERS_MAJ.filter((n) => !m.fichiers.some((f) => f.nom === n)); if (manquants.length) throw new Error('Mise à jour incomplète : ' + manquants.join(', '));
    for (const f of m.fichiers) {
      if (!FICHIERS_MAJ.includes(f.nom) || !/^[0-9a-f]{64}$/.test(String(f.sha256))) throw new Error('Fichier refusé : ' + f.nom);
      const r = await fetch(urlMaj() + m.version + '/' + f.nom + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error('Téléchargement impossible : ' + f.nom);
      const b = Buffer.from(await r.arrayBuffer());
      if (crypto.createHash('sha256').update(b).digest('hex') !== f.sha256) throw new Error('Fichier altéré : ' + f.nom);
      fs.writeFileSync(path.join(tmp, f.nom), b);
    }
    fs.writeFileSync(path.join(tmp, 'OK'), m.version);
    fs.rmSync(dest, { recursive: true, force: true }); fs.renameSync(tmp, dest);
    try { fs.readdirSync(base).filter((d) => /^\d+\.\d+\.\d+$/.test(d)).sort(cmpVersion).slice(0, -2).forEach((d) => fs.rmSync(path.join(base, d), { recursive: true, force: true })); } catch {}   /* on garde les 2 dernières */
    setTimeout(() => { app.relaunch(); app.exit(0); }, 800);
    return { ok: true, version: m.version };
  } catch (e) { return { ok: false, erreur: e.message || String(e) }; }
});
ipcMain.handle('recharger', () => { if (fen) { fen.webContents.session.clearCache().then(() => fen.webContents.reloadIgnoringCache()); } return true; });
ipcMain.handle('visee', async (_e, on) => { if (canon && canon.nom()) { if (!on) await canon.arreterVisee().catch(() => {}); return true; } await dcc(on ? '/?CMD=LiveViewWnd_Show' : '/?CMD=LiveViewWnd_Hide'); return true; });
ipcMain.handle('image-visee', async () => {
  if (canon && canon.nom()) { try { const j = await canon.viseeImage(); return j ? 'data:image/jpeg;base64,' + j.toString('base64') : null; } catch { return null; } }
  const b = await dcc('/liveview.jpg?t=' + Date.now(), 'bin', 1500);
  return b && b.length > 500 ? 'data:image/jpeg;base64,' + b.toString('base64') : null;
});
ipcMain.handle('declencher', async () => {
  if (canon && canon.nom()) { try { return { ok: true, octets: await canon.declencher() }; } catch (e) { return { ok: false, erreur: e.message }; } }
  const dossierCapture = path.join(R.dossier, '_capture');
  fs.mkdirSync(dossierCapture, { recursive: true });
  await dcc('/?slc=set&param1=session.folder&param2=' + encodeURIComponent(dossierCapture));
  const avant = await dcc('/?slc=get&param1=lastcaptured&param2=');
  const t0 = Date.now();
  const r = await dcc('/?slc=capture&param1=&param2=', 'text', 15000);
  if (r == null) return { ok: false, erreur: 'digiCamControl ne répond pas (ouvert ? webserver activé ?)' };
  for (let i = 0; i < 100; i++) {                                    /* jusqu'à 15 s */
    await pause(150);
    const der = await dcc('/?slc=get&param1=lastcaptured&param2=');
    const candidats = [];
    if (der && der !== '-' && der !== avant) candidats.push(path.isAbsolute(der) ? der : path.join(dossierCapture, der));
    try { /* secours : la photo la plus récente du dossier de capture */
      const l = fs.readdirSync(dossierCapture).filter((n) => /\.jpe?g$/i.test(n)).map((n) => ({ f: path.join(dossierCapture, n), t: fs.statSync(path.join(dossierCapture, n)).mtimeMs })).filter((x) => x.t >= t0 - 500).sort((a, b) => b.t - a.t);
      if (l[0]) candidats.push(l[0].f);
    } catch {}
    for (const f of candidats) {
      try {
        const a = fs.statSync(f).size; await pause(250); const b = fs.statSync(f).size;     /* fichier fini d'écrire */
        if (a > 0 && a === b) { const octets = fs.readFileSync(f); try { fs.unlinkSync(f); } catch {} return { ok: true, octets }; }
      } catch {}
    }
  }
  return { ok: false, erreur: 'La photo n’est pas arrivée (carte, mise au point ?)' };
});

/* ── dossier de l'événement ── */
ipcMain.handle('enregistrer', async (_e, evt, nom, octets) => {
  const d = path.join(R.dossier, propre(evt)); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, propre(nom).replace(/[^\w.-]/g, '_')), Buffer.from(octets)); return true;
});
ipcMain.handle('preparer-appareil', async () => { await shell.openExternal('https://zadig.akeo.ie/'); return 'ok'; });   /* outil libre Zadig : accès USB direct au Canon, une fois par PC */
ipcMain.handle('ouvrir-dossier', async (_e, evt) => { const d = path.join(R.dossier, propre(evt)); fs.mkdirSync(d, { recursive: true }); return shell.openPath(d); });
ipcMain.handle('reglage', async (_e, k, v) => {
  if (!['dossier', 'demarrageAuto', 'imprimante', 'pleinEcran'].includes(k)) return false;
  R[k] = v; sauver(); if (k === 'demarrageAuto') appliquerDemarrage(); return true;
});
ipcMain.handle('plein-ecran', async (_e, v) => { if (fen) { fen.setKiosk(!!v); fen.setFullScreen(!!v); } return true; });

/* ── impression silencieuse (DNP) : la feuille 10×15 entière, les bandelettes sont déjà doublées ── */
ipcMain.handle('imprimantes', async () => {
  try { imprimantes = (await fen.webContents.getPrintersAsync()).map((p) => p.name); } catch { imprimantes = []; }
  if (!R.imprimante) { R.imprimante = imprimantes.find((n) => /dnp|ds620|rx1|ds-rx1/i.test(n)) || ''; sauver(); }
  return imprimantes;
});
ipcMain.handle('imprimer', async (_e, octets, o) => {
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
  const url = 'data:image/jpeg;base64,' + Buffer.from(octets).toString('base64');
  const html = `<!doctype html><style>@page{margin:0}html,body{margin:0;height:100%}img{width:100%;height:100%;object-fit:cover;display:block}</style><img src="${url}">`;
  await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  const paysage = o && o.format === '4x6l';
  return new Promise((ok) => {
    w.webContents.print({ silent: true, printBackground: true, deviceName: R.imprimante || undefined, copies: Math.max(1, Math.min(10, Number(o && o.copies) || 1)),
      landscape: paysage, margins: { marginType: 'none' }, pageSize: { width: 101600, height: 152400 } },
    (reussi, raison) => { w.destroy(); ok({ ok: reussi, erreur: reussi ? '' : raison }); });
  });
});

app.whenReady().then(() => {
  appliquerDemarrage();
  powerSaveBlocker.start('prevent-display-sleep');                     /* l'écran ne se met jamais en veille */
  /* sortie de secours pour le personnel : Ctrl+Maj+Q quitte, Ctrl+Maj+K bascule le plein écran */
  globalShortcut.register('CommandOrControl+Shift+Q', () => app.quit());
  globalShortcut.register('CommandOrControl+Shift+K', () => { if (fen) { const v = !fen.isKiosk(); fen.setKiosk(v); fen.setFullScreen(v); } });
  lancerDcc(); creerFenetre(); detecter();
  fen.webContents.once('did-finish-load', async () => {          /* imprimante DNP choisie d'office */
    try { const l = (await fen.webContents.getPrintersAsync()).map((p) => p.name); if (!R.imprimante) { R.imprimante = l.find((n) => /dnp|ds620|rx1/i.test(n)) || ''; sauver(); fen.webContents.send('etat', etat()); } } catch {}
  });
});
app.on('second-instance', () => { if (fen) { fen.show(); fen.focus(); } });
app.on('window-all-closed', () => app.quit());
