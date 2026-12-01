/* Étape 1 : relève les données RÉELLES du site en ligne (catalogue tel que le voit un visiteur, prix du back-office compris).
   Sortie : ./donnees/live-products.json, site.json, registre.json, meta.json
   Usage : NODE_PATH=$(npm root -g) node dump_live.js */
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const OUT = path.join(__dirname, 'donnees'); fs.mkdirSync(OUT, { recursive: true });
const SITE = process.env.SITE || 'https://www.vespraevent.fr';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const API = 'https://www.vespraevent.fr';
  if (SITE !== API) await p.route('**/api/**', async (r) => { try { const u = new URL(r.request().url()); const resp = await fetch(API + u.pathname + u.search); r.fulfill({ status: resp.status, contentType: resp.headers.get('content-type') || 'application/json', body: Buffer.from(await resp.arrayBuffer()) }); } catch (e) { r.abort(); } });
  await p.goto(SITE + '/catalogue.html', { waitUntil: 'networkidle' }); await p.waitForTimeout(4500);
  const prod = await p.evaluate(() => JSON.parse(JSON.stringify(PRODUCTS)));
  fs.writeFileSync(path.join(OUT, 'live-products.json'), JSON.stringify(prod, null, 1));
  const site = await (await fetch(API + '/api/site')).json();
  fs.writeFileSync(path.join(OUT, 'site.json'), JSON.stringify(site));
  global.window = {}; eval(fs.readFileSync(path.join(__dirname, '../../site/prix-registre.js'), 'utf8'));
  fs.writeFileSync(path.join(OUT, 'registre.json'), JSON.stringify(window.VESPRA_PRIX_REGISTRE));
  const src = fs.readFileSync(path.join(__dirname, '../../site/catalogue.html'), 'utf8');
  const grab = (re) => { const m = re.exec(src); return m ? m[1] : null; };
  const meta = { DESC: eval('(' + grab(/const DESC=(\{.*?\});/s) + ')'), CAT_ANCIENNES: eval('(' + grab(/const CAT_ANCIENNES=(\{.*?\});/s) + ')'), LIB_CAT: eval('(' + grab(/const LIB_CAT=(\{.*?\});/s) + ')') };
  fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 1));
  console.log('produits relevés :', prod.length); await b.close();
})();
