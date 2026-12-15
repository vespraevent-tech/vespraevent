/* Étape 3 : imprime chaque page HTML de ./sortie en PDF (A4) puis les assemble avec pdfunite.
   Usage : NODE_PATH=$(npm root -g) node render.js [fichier-final.pdf] */
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const IN = path.join(__dirname, 'sortie'); const FINAL = process.argv[2] || path.join(__dirname, 'Vespra_Event_Catalogue.pdf');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage(); const pdfs = [];
  for (const f of fs.readdirSync(IN).filter(x => x.endsWith('.html')).sort()) {
    await p.goto('file://' + path.join(IN, f)); await p.waitForTimeout(150);
    const out = path.join(IN, f.replace('.html', '.pdf'));
    if (f.startsWith('00-')) { await p.pdf({ path: out, format: 'A4', printBackground: true, preferCSSPageSize: true }); }
    else {
      const titre = await p.evaluate(() => (document.querySelector('meta[name=pied]') || {}).content || '');
      const st = 'font-family:Arial,Helvetica,sans-serif;font-size:7.3px;color:#9ca3af;width:100%;padding:0 14mm;display:flex;justify-content:space-between;border-top:1px solid #d1d5db;margin:0 14mm;padding-top:6px;';
      const footer = '<div style="' + st.replace('margin:0 14mm;', '').replace('padding:0 14mm;', 'padding:6px 0 0;') + 'box-sizing:border-box;-webkit-print-color-adjust:exact"><span>Vespra Event — Catalogue</span><span style="color:#244B73;font-weight:700;text-decoration:underline">Faire mon devis en ligne &gt; vespraevent.fr/catalogue</span><span>' + titre.replace(/&/g, '&amp;') + '</span></div>';
      await p.pdf({ path: out, format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: '<div></div>',
        footerTemplate: '<div style="width:100%;padding:0 14mm;box-sizing:border-box">' + footer + '</div>', margin: { top: '12mm', bottom: '17mm', left: '14mm', right: '14mm' } });
    }
    pdfs.push(out);
  }
  await b.close(); execFileSync('pdfunite', [...pdfs, FINAL]); console.log('PDF :', FINAL);
})();
