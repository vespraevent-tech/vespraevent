/* Contrôle avant chaque publication : aucune page ni aucun script ne doit citer une image absente.
   Usage : node verifier-images.js   (depuis la racine du dépôt) — code de sortie 1 s'il manque des fichiers. */
const fs = require('fs'), path = require('path');
const site = path.join(__dirname, 'site');
const manquants = new Map();
const EXT = /\.(?:webp|jpe?g|png|gif|svg|avif)/i;
function parcourir(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    if (f.name === 'node_modules' || f.name === '.git' || f.name === 'netlify') continue;
    const p = path.join(d, f.name);
    if (f.isDirectory()) { parcourir(p); continue; }
    if (!/\.(html|js|css|json)$/.test(f.name)) continue;
    if (/^(donnees|prix)\.js$/.test(f.name) || /photobooth/.test(p)) continue; /* tables de renommage et appli des bornes */
    const t = fs.readFileSync(p, 'utf8');
    const re = /(?:["'(=\s])((?:\/)?[A-Za-z0-9_\-\/]+\.(?:webp|jpe?g|png|gif|svg|avif))(?=["')\s?#,;])/g;
    let m;
    while ((m = re.exec(t))) {
      let ref = m[1].replace(/^\//, '');
      if (/^(api|videos|uploads|\.netlify|http)/.test(ref) || ref.includes('${') ) continue;
      const cible = path.join(site, ref);
      if (!fs.existsSync(cible)) {
        const cle = ref + '  ←  ' + path.relative(site, p);
        manquants.set(cle, 1);
      }
    }
  }
}
parcourir(site);
if (manquants.size) { console.log('IMAGES CITÉES MAIS ABSENTES :'); [...manquants.keys()].sort().forEach(k => console.log(' - ' + k)); process.exit(1); }
console.log('OK : toutes les images citées existent.');
