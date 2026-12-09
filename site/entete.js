/* ─────────────────────────────────────────────────────────────
   En-tête : effet verre dépoli suspendu pendant l'ouverture du menu.

   L'en-tête du site est semi-transparent et floute ce qui passe
   derrière lui. C'est joli au défilement, mais quand le menu burger
   s'ouvre juste en dessous, les deux surfaces translucides se
   superposent et le menu devient difficile à lire.

   Ce script surveille l'ouverture du menu et pose la classe
   « menu-ouvert » sur l'en-tête : le temps que le menu reste ouvert,
   l'en-tête devient opaque. Dès la fermeture, l'effet revient.

   Il n'y a rien à appeler : le script se branche tout seul sur le
   menu existant, quelle que soit la page.
   ───────────────────────────────────────────────────────────── */
(function () {
  function demarrer() {
    var nav = document.querySelector('.nav');
    var liens = document.getElementById('navLinks');
    if (!nav || !liens) return;

    var style = document.createElement('style');
    style.textContent = [
      /* menu ouvert : en-tête et panneau entièrement opaques */
      '.nav.menu-ouvert{',
      '  background:#fff!important;',
      '  -webkit-backdrop-filter:none!important;backdrop-filter:none!important;',
      '  border-bottom:1px solid var(--g4,#E6E9F0)!important;',
      '  box-shadow:none!important;',
      '}',
      /* Le panneau couvre tout l'écran : une fois ouvert, le site ne doit
         plus réapparaître en bas. Les coordonnées, elles, restent juste
         sous le bouton « Réserver » — poussées tout en bas (margin-top:auto),
         elles laissaient un grand vide blanc au milieu du menu. L'espace
         libre est donc rejeté après elles, au bas du panneau. */
      '@media(max-width:960px){',
      '  .nav-links{height:calc(100dvh - var(--vp-entete,60px))!important;',
            '    max-height:none!important;padding-bottom:96px!important;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}',
      '  .nav-menu-foot{margin-top:18px!important}',
      '}',
      '.nav-links.open{',
      '  background:#fff!important;',
      '  -webkit-backdrop-filter:none!important;backdrop-filter:none!important;',
      '  border-bottom:1px solid var(--g4,#E6E9F0)!important;',
      '  box-shadow:0 10px 24px rgba(12,15,20,.10)!important;',
      '}',
    ].join('');
    document.head.appendChild(style);

    /* La hauteur réelle de l'en-tête varie d'une page et d'une largeur à
       l'autre : on la mesure plutôt que de la supposer, sans quoi le
       panneau dépasse du bas de l'écran ou s'arrête trop tôt. */
    function mesurer() {
      /* on mesure l'endroit où le panneau commence réellement, et non la
         hauteur de l'en-tête : un bandeau d'annonce, ajouté parfois après
         l'affichage, décale le tout vers le bas. Le panneau ouvert dit
         lui-même où il commence ; sinon on se rabat sur le bas de
         l'en-tête. */
      var haut = liens.classList.contains('open')
        ? liens.getBoundingClientRect().top
        : nav.getBoundingClientRect().bottom;
      document.documentElement.style.setProperty('--vp-entete', Math.max(0, Math.round(haut)) + 'px');
      /* hauteur réellement visible (barre d'adresse du navigateur comprise) : le panneau s'arrête
         exactement en bas de l'écran, et défile jusqu'au dernier élément */
      if (liens.classList.contains('open') && window.matchMedia && matchMedia('(max-width:960px)').matches) {
        var vv = window.visualViewport ? window.visualViewport.height : window.innerHeight;
        var h = Math.max(200, Math.round(vv - liens.getBoundingClientRect().top));
        liens.style.setProperty('height', h + 'px', 'important');
        liens.style.setProperty('max-height', h + 'px', 'important');
        liens.style.setProperty('overflow-y', 'auto', 'important');
      } else {
        liens.style.removeProperty('height'); liens.style.removeProperty('max-height'); liens.style.removeProperty('overflow-y');
      }
    }
    mesurer();
    window.addEventListener('resize', mesurer);
    if (window.visualViewport) { window.visualViewport.addEventListener('resize', mesurer); window.visualViewport.addEventListener('scroll', mesurer); }
    window.addEventListener('scroll', function () {
      if (liens.classList.contains('open')) mesurer();
    }, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(mesurer).observe(nav);
    /* un bandeau d'annonce peut arriver après l'affichage et tout décaler :
       on remesure quand la page change au-dessus de l'en-tête */
    if (window.MutationObserver) {
      new MutationObserver(mesurer).observe(document.body, { childList: true });
    }

    function majuscule() {
      var ouvert = liens.classList.contains('open');
      if (ouvert) { mesurer(); requestAnimationFrame(mesurer); }
      nav.classList.toggle('menu-ouvert', ouvert);
      /* le menu peut aussi être refermé en cliquant à côté : on remet
         alors le défilement de la page, que la fermeture n'annulait pas */
      if (!ouvert) {
        document.body.style.overflow = '';
        var bt = document.querySelector('.nav-toggle');
        if (bt) { bt.classList.remove('open'); bt.setAttribute('aria-expanded', 'false'); }
      }
    }

    new MutationObserver(majuscule).observe(liens, { attributes: true, attributeFilter: ['class'] });
    majuscule();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
  else demarrer();
})();

/* ─────────────────────────────────────────────────────────────
   Icônes « Rechercher » et « Mon compte » dans l'en-tête, à côté du
   panier, au même endroit sur toutes les pages. La loupe déroule un
   champ de recherche sous l'en-tête : les exemples y défilent, et
   s'arrêtent dès qu'on clique. La recherche mène directement au
   produit (suggestions en tapant). Le bonhomme mène à l'espace client.
   ───────────────────────────────────────────────────────────── */
(function () {
  var EXEMPLES = ['photobooth', 'sono', 'barnum', 'mange-debout', 'cabine téléphonique', 'néon lumineux', 'baby-foot', 'machine à fumée'];

  function monter() {
    var nav = document.querySelector('.nav');
    if (!nav || nav.querySelector('.hs-ico')) return;
    var droite = nav.querySelector('.nav-right');
    if (!droite) return;

    var css = document.createElement('style');
    css.textContent = [
      '.nav .hs-ico{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;padding:0;border:0;background:transparent;color:inherit;cursor:pointer;border-radius:50%;text-decoration:none;flex:none}',
      '.nav .hs-ico svg{width:20px;height:20px}',
      '.nav .hs-ico:hover{background:rgba(100,109,124,.12)}',
      '.nav .hs-compte{position:relative}',
      '.nav .hs-compte.hs-on::after{content:"";position:absolute;right:3px;bottom:3px;width:9px;height:9px;border-radius:50%;background:#3fae4a;border:2px solid #fff;box-sizing:content-box;margin:-2px}',
      '.nav .hs-compte.hs-on{background:#eaf0f6;color:#2b4a6b}',
      '.hs-m{display:none}',
      /* pastille du devis : le chiffre est centré par flex, sans marge ni remplissage parasite */
      '.nav .cart-n{display:inline-flex!important;align-items:center;justify-content:center;padding:0!important;line-height:1!important;text-align:center;font-variant-numeric:tabular-nums;box-sizing:border-box}',
      /* téléphone : pas de loupe dans l'en-tête (la recherche est en haut du menu) ; l'icône de compte n'apparaît que connecté */
      '@media(max-width:960px){.nav .hs-loupe{display:none}.nav .hs-compte{display:none!important}.hs-m.hs-on .hs-mi::after{content:"";position:absolute;right:-4px;bottom:-3px;width:8px;height:8px;border-radius:50%;background:#3fae4a;border:2px solid #fff;box-sizing:content-box}.hs-m{display:block}.hs-pan{display:none!important}',
      '  #navLinks .hs-rech{flex:none;display:flex;width:auto;max-width:none;margin:14px 20px 8px;height:46px}',
      '  #navLinks .hs-rech-in{height:46px;border:0;border-radius:12px;background:#f1f3f6;font-size:15px;padding:0 14px 0 40px}',
      '  #navLinks .hs-rech-in:focus{background:#f1f3f6;box-shadow:0 0 0 2px rgba(43,74,107,.35)}',
      '  #navLinks .hs-rech-ico{left:14px;width:17px;height:17px;margin-top:-8.5px}',
      '  #navLinks .hs-rech-ex{left:40px;font-size:15px}',
      '  #navLinks .hs-sug{top:50px}}',
      '.hs-pan{position:absolute;left:0;right:0;top:100%;display:none;background:#fff;border-bottom:1px solid #e3e5ea;box-shadow:0 8px 20px rgba(20,24,35,.08);padding:10px 16px;z-index:5}',
      '.hs-pan.on{display:block}',
      '.hs-rech{position:relative;display:flex;align-items:center;max-width:520px;margin:0 auto}',
      '.hs-rech-ico{position:absolute;left:13px;top:50%;width:15px;height:15px;margin-top:-7.5px;color:#646D7C;pointer-events:none}',
      '.hs-rech-in{width:100%;height:40px;box-sizing:border-box;padding:0 14px 0 36px;border:1px solid transparent;border-radius:999px;',
      '  background:#F0F2F5;color:#0C0F14;font:400 14px/1 Inter,system-ui,-apple-system,Roboto,Arial,sans-serif;outline:none;',
      '  -webkit-appearance:none;appearance:none;transition:border-color .18s,background .18s,box-shadow .18s}',
      '.hs-rech-in::-webkit-search-cancel-button{-webkit-appearance:none;display:none}',
      '.hs-rech-in:focus{background:#fff;border-color:#2B4A6B;box-shadow:0 0 0 3px rgba(43,74,107,.12)}',
      '.hs-rech-ex{position:absolute;left:36px;right:14px;top:0;height:100%;display:flex;align-items:center;overflow:hidden;',
      '  pointer-events:none;color:#646D7C;font:400 14px/1 Inter,system-ui,-apple-system,Roboto,Arial,sans-serif;white-space:nowrap}',
      '.hs-rech-mot{display:inline-block;margin-left:.3em;transition:opacity .38s ease,transform .38s ease}',
      '.hs-rech-mot.sort{opacity:0;transform:translateY(-70%)}',
      '.hs-rech-mot.entre{opacity:0;transform:translateY(70%);transition:none}',
      '.hs-rech.actif .hs-rech-ex,.hs-rech.plein .hs-rech-ex{display:none}',
      '@media(prefers-reduced-motion:reduce){.hs-rech-mot{transition:none}}'
    ].join('\n');
    document.head.appendChild(css);

    var loupe = document.createElement('button');
    loupe.type = 'button'; loupe.className = 'hs-ico hs-loupe'; loupe.setAttribute('aria-label', 'Rechercher'); loupe.setAttribute('aria-expanded', 'false');
    loupe.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>';
    var compte = document.createElement('a');
    compte.className = 'hs-ico hs-compte'; compte.href = '/espace-client'; compte.setAttribute('aria-label', 'Mon espace client');
    compte.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8.5" r="3.7"/><path d="M4.8 20c.8-3.6 3.6-5.6 7.2-5.6s6.4 2 7.2 5.6"/></svg>';
    droite.insertBefore(compte, droite.firstChild);
    /* état de connexion du client : même icône partout, avec un point vert quand il est connecté */
    try {
      fetch('/api/espace/session', { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
        window.vespraClient = d && d.connecte ? d : null;
        if (window.vespraClient) { compte.classList.add('hs-on'); var mm = document.querySelector('.hs-m'); if (mm) mm.classList.add('hs-on'); compte.setAttribute('aria-label', 'Mon espace client (connecté)'); }
        document.dispatchEvent(new CustomEvent('vespra-client', { detail: window.vespraClient }));
      }).catch(function () {});
    } catch (e) {}
    droite.insertBefore(loupe, droite.firstChild);

    /* téléphone : les deux icônes quittent l'en-tête et passent dans le menu burger */
    var liens = document.getElementById('navLinks');
    if (liens) {
      var ic = function (d) { return '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" style="flex:none">' + d + '</svg>'; };
      var gr = function (svg, t) { return '<span style="display:inline-flex;align-items:center;gap:12px">' + svg + t + '</span>'; };
      var mc = document.createElement('a'); mc.href = '/espace-client'; mc.className = 'hs-m'; mc.innerHTML = gr('<span class="hs-mi" style="position:relative;display:inline-flex">' + ic('<circle cx="12" cy="8.5" r="3.7"/><path d="M4.8 20c.8-3.6 3.6-5.6 7.2-5.6s6.4 2 7.2 5.6"/>') + '</span>', 'Mon espace client');
      var pied = liens.querySelector('.nav-reserver-mobile') || liens.querySelector('.nav-menu-foot');
      liens.insertBefore(mc, pied);
    }
    var pan = document.createElement('div'); pan.className = 'hs-pan';
    var f = document.createElement('form');
    f.className = 'hs-rech'; f.setAttribute('role', 'search'); f.action = '/catalogue.html'; f.method = 'get';
    f.innerHTML =
      '<svg class="hs-rech-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>' +
      '<input class="hs-rech-in" type="search" name="q" autocomplete="off" enterkeyhint="search" aria-label="Rechercher un produit" maxlength="60">' +
      '<span class="hs-rech-ex" aria-hidden="true">Ex.<span class="hs-rech-mot"></span></span>';
    pan.appendChild(f); nav.appendChild(pan);
    /* téléphone : la barre de recherche est le premier élément du menu burger ; sur PC elle reste sous l'en-tête */
    var mq = window.matchMedia ? matchMedia('(max-width:960px)') : null;
    function placer() {
      var liens2 = document.getElementById('navLinks');
      if (mq && mq.matches && liens2) { if (f.parentNode !== liens2) liens2.insertBefore(f, liens2.firstChild); }
      else if (f.parentNode !== pan) pan.appendChild(f);
    }
    placer();
    if (mq) { if (mq.addEventListener) mq.addEventListener('change', placer); else if (mq.addListener) mq.addListener(placer); }

    var champ = f.querySelector('input'), mot = f.querySelector('.hs-rech-mot');
    var i = 0, minuteur = null;
    mot.textContent = EXEMPLES[0];

    function suivant() {
      if (f.classList.contains('actif') || champ.value) return;
      mot.classList.add('sort');
      setTimeout(function () {
        i = (i + 1) % EXEMPLES.length;
        mot.textContent = EXEMPLES[i];
        mot.classList.remove('sort'); mot.classList.add('entre');
        void mot.offsetWidth;
        mot.classList.remove('entre');
      }, 380);
    }
    function demarrer() {
      if (minuteur || (window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches)) return;
      minuteur = setInterval(suivant, 2600);
    }
    function arreter() { clearInterval(minuteur); minuteur = null; }
    if (mq && mq.matches) setTimeout(function () { demarrer(); }, 0);
    function ouvrir() { pan.classList.add('on'); loupe.setAttribute('aria-expanded', 'true'); demarrer(); }
    function fermer() { pan.classList.remove('on'); loupe.setAttribute('aria-expanded', 'false'); arreter(); }

    loupe.addEventListener('click', function (e) { e.stopPropagation(); pan.classList.contains('on') ? fermer() : ouvrir(); });
    pan.addEventListener('click', function (e) { e.stopPropagation(); });
    document.addEventListener('click', fermer);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') fermer(); });

    champ.addEventListener('focus', function () { f.classList.add('actif'); arreter(); champ.placeholder = 'Rechercher un produit'; });
    champ.addEventListener('blur', function () {
      f.classList.remove('actif'); champ.placeholder = '';
      if (!champ.value && pan.classList.contains('on')) demarrer();
    });
    /* La recherche mène au produit, et uniquement au produit : des suggestions
       s'affichent en tapant, Entrée ouvre la première. */
    var sug = document.createElement('div'); sug.className = 'hs-sug'; f.appendChild(sug);
    var css2 = document.createElement('style');
    css2.textContent = '.hs-sug{position:absolute;left:0;right:0;top:44px;background:#fff;border:1px solid #e3e5ea;border-radius:14px;box-shadow:0 8px 20px rgba(20,24,35,.08);overflow:hidden;display:none;z-index:6}' +
      '.hs-sug.on{display:block}.hs-sug a,.hs-sug div{display:block;padding:10px 16px;font:14px Inter,system-ui,sans-serif;color:#2b303b;text-decoration:none}' +
      '.hs-sug a+a{border-top:1px solid #f0f1f4}.hs-sug a:hover,.hs-sug a.sel{background:#f4f5f7}.hs-sug small{color:#8a8f9b;margin-left:8px;font-size:12px}.hs-sug div{color:#8a8f9b}';
    document.head.appendChild(css2);
    var liste = null, chargement = null;
  function litJS(src){
    var i=0,n=src.length;
    function blanc(){for(;;){while(i<n&&/\s/.test(src[i]))i++;if(src[i]==='/'&&src[i+1]==='/'){while(i<n&&src[i]!=='\n')i++;continue}if(src[i]==='/'&&src[i+1]==='*'){i=src.indexOf('*/',i+2);i=i<0?n:i+2;continue}break}}
    function chaine(){var q=src[i++],o='';while(i<n&&src[i]!==q){if(src[i]==='\\'){var c=src[i+1];if(c==='u'){o+=String.fromCharCode(parseInt(src.substr(i+2,4),16));i+=6;continue}o+=({n:'\n',t:'\t',r:'\r'}[c]||c);i+=2;continue}o+=src[i++]}i++;return o}
    function valeur(){blanc();var c=src[i];
      if(c==='{'){i++;var o={};blanc();while(src[i]!=='}'){blanc();var k;if(src[i]==='"'||src[i]==="'")k=chaine();else{var m=/^[A-Za-z_$][\w$]*/.exec(src.slice(i,i+80));k=m[0];i+=k.length}blanc();i++;o[k]=valeur();blanc();if(src[i]===',')i++;blanc()}i++;return o}
      if(c==='['){i++;var a=[];blanc();while(src[i]!==']'){a.push(valeur());blanc();if(src[i]===',')i++;blanc()}i++;return a}
      if(c==='"'||c==="'")return chaine();
      var m=/^(-?\d+(\.\d+)?([eE][+-]?\d+)?|true|false|null|undefined)/.exec(src.slice(i,i+40));
      if(!m)throw new Error('litJS '+i);i+=m[0].length;return m[0]==='true'?true:m[0]==='false'?false:(m[0]==='null'||m[0]==='undefined')?null:Number(m[0]);}
    return valeur();
  }

    function norm(t) { return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
    function produits() {
      if (liste) return Promise.resolve(liste);
      try { if (/catalogue/.test(location.pathname) && typeof PRODUCTS !== 'undefined' && PRODUCTS.length) { liste = PRODUCTS; return Promise.resolve(liste); } } catch (e) {}
      if (!chargement) chargement = fetch('/catalogue.html', { credentials: 'omit' }).then(function (r) { return r.text(); }).then(function (t) {
        var d = t.indexOf('const PRODUCTS=['); if (d < 0) return [];
        var fin = t.indexOf('\n];', d); if (fin < 0) return [];
        /* lecture sans eval : la politique de sécurité du site (CSP) interdit new Function */
        try { return litJS(t.slice(d + 'const PRODUCTS='.length, fin + 2)); } catch (e) { return []; }
      }).then(function (l) { liste = l; return l; }).catch(function () { liste = []; return liste; });
      return chargement;
    }
    function trouver(q, l) {
      var termes = norm(q).split(/\s+/).filter(Boolean); if (!termes.length) return [];
      return l.map(function (p) {
        var nom = norm(p.name), autres = norm([].concat(p.cats || [p.cat], (p.variants || []).map(function (v) { return v.label; }), (p.options || []).map(function (o) { return o.label; })).join(' '));
        var ok = termes.every(function (t) { return nom.indexOf(t) >= 0 || autres.indexOf(t) >= 0; });
        return ok && p.page ? { p: p, r: termes.every(function (t) { return nom.indexOf(t) >= 0; }) ? 0 : 1 } : null;
      }).filter(Boolean).sort(function (a, b) { return a.r - b.r; }).slice(0, 6).map(function (x) { return x.p; });
    }
    var cur = [], sel = -1;
    function afficher() {
      var q = champ.value.trim();
      if (!q) { sug.classList.remove('on'); cur = []; return; }
      produits().then(function (l) {
        if (champ.value.trim() !== q) return;
        cur = trouver(q, l); sel = -1;
        sug.innerHTML = cur.length ? cur.map(function (p) { return '<a href="/' + String(p.page).replace(/^\//, '') + '">' + String(p.name).replace(/</g, '&lt;') + '<small>' + String(p.cat || '').replace(/</g, '&lt;') + '</small></a>'; }).join('') : '<div>Aucun produit ne correspond</div>';
        sug.classList.add('on');
      });
    }
    champ.addEventListener('input', function () { f.classList.toggle('plein', !!champ.value); afficher(); });
    champ.addEventListener('focus', function () { produits(); });
    champ.addEventListener('pointerdown', function () { produits(); });
    champ.addEventListener('keydown', function (e) {
      var as = sug.querySelectorAll('a'); if (!as.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + as.length) % as.length;
        as.forEach(function (a, i) { a.classList.toggle('sel', i === sel); });
      }
    });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var as = sug.querySelectorAll('a'); var cible = as[sel >= 0 ? sel : 0];
      if (cible) { location.href = cible.getAttribute('href'); return; }
      /* Entrée tapée avant que la liste ne soit chargée : on attend la liste puis on ouvre le premier produit */
      var q = champ.value.trim(); if (!q) return;
      produits().then(function (l) { var r = trouver(q, l); if (r.length) location.href = '/' + String(r[0].page).replace(/^\//, ''); else afficher(); });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', monter);
  else monter();
})();

/* ─────────────────────────────────────────────────────────────
   Client connecté : les formulaires de demande de devis se remplissent
   avec ses coordonnées (seulement les champs encore vides), et une
   ligne discrète indique qu'il est connecté.
   ───────────────────────────────────────────────────────────── */
(function () {
  function noms(n) {
    var m = String(n || '').trim().split(/\s+/).filter(Boolean);
    var maj = m.filter(function (x) { return x === x.toUpperCase() && /[A-ZÀ-Ý]/.test(x); });
    var pre = m.filter(function (x) { return maj.indexOf(x) < 0; });
    if (pre.length && maj.length) return { prenom: pre.join(' '), nom: maj.join(' ') };
    if (m.length > 1) return { prenom: m[m.length - 1], nom: m.slice(0, -1).join(' ') };
    return { prenom: m[0] || '', nom: '' };
  }
  function remplir(c) {
    if (!c) return;
    var x = noms(c.nom);
    var forms = document.querySelectorAll('form');
    [].forEach.call(forms, function (f) {
      var mail = f.querySelector('input[name="email"]');
      if (!mail || f.getAttribute('data-vc')) return;
      f.setAttribute('data-vc', '1');
      var poser = function (sel, v) {
        var e = f.querySelector(sel);
        if (e && v && !e.value) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }
      };
      poser('input[name="email"]', c.email);
      if (f.querySelector('input[name="prenom"]')) { poser('input[name="prenom"]', x.prenom); poser('input[name="nom"]', x.nom); }
      else poser('input[name="nom"]', (x.prenom + ' ' + x.nom).trim());
      poser('input[name="tel"]', c.telephone);
      poser('input[name="telephone"]', c.telephone);
      var ligne = document.createElement('p');
      ligne.className = 'hs-conn';
      ligne.style.cssText = 'margin:0 0 12px;font:500 11.5px/1.4 Inter,system-ui,sans-serif!important;text-transform:none!important;letter-spacing:0!important;white-space:nowrap;overflow:hidden;color:#3d6e36;display:flex;align-items:center;gap:7px';
      ligne.innerHTML = '<span style="width:8px;height:8px;border-radius:50%;background:#3fae4a;flex:none"></span><span></span>';
      ligne.lastChild.textContent = 'Connecté en tant que ' + (x.prenom || c.email);
      ligne.lastChild.style.cssText = 'overflow:hidden;text-overflow:ellipsis;text-transform:none';
      var premier = mail.closest('.form-row') || mail;
      var nom0 = f.querySelector('input[name="prenom"]') || f.querySelector('input[name="nom"]');
      var ligneRef = (nom0 && nom0.closest('.form-row')) || premier;
      ligneRef.parentNode.insertBefore(ligne, ligneRef);
    });
  }
  document.addEventListener('vespra-client', function (e) { remplir(e.detail); });
  /* les fenêtres de devis se créent parfois après coup */
  document.addEventListener('click', function () { setTimeout(function () { remplir(window.vespraClient); }, 60); });
})();

/* ─────────────────────────────────────────────────────────────
   Demande de devis d'un client connecté : une copie est enregistrée
   tout de suite sur le serveur, pour qu'elle apparaisse aussitôt dans
   son espace (sans attendre la liste de Netlify Forms). L'identifiant
   « ref_espace » relie les deux : la copie s'efface dès que la vraie
   demande est listée.
   ───────────────────────────────────────────────────────────── */
(function () {
  window.vespraAvant = function (data) {
    try {
      var rid = (Date.now().toString(36) + Math.random().toString(36).slice(2, 10)).slice(0, 24);
      data.set('ref_espace', rid);
      return rid;
    } catch (e) { return ''; }
  };
  window.vespraApres = function (rid, data) {
    if (!rid) return;
    try {
      var g = function (k) { var v = data.get(k); return v == null ? '' : String(v); };
      var nom = (g('prenom') + ' ' + g('nom')).trim();
      fetch('/api/espace/demande-recue', { method: 'POST', credentials: 'same-origin', keepalive: true,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ rid: rid, email: g('email'), nom: nom, date: g('date'), convives: g('convives'), type: g('type') || g('type-evenement'),
          livraison: g('livraison'), adresse: g('adresse_livraison'), panier: g('cartData'), message: g('message') }) }).catch(function () {});
    } catch (e) {}
  };
})();

/* ─────────────────────────────────────────────────────────────
   Bouton « Catalogue — Feuilleter » : ouvre le catalogue en fenêtre
   (pages en images, on glisse ou on utilise les flèches).
   ───────────────────────────────────────────────────────────── */
(function () {
  var N = 18, i = 0, ouvert = false, btn, ov, img, cpt;
  function css() {
    var s = document.createElement('style');
    s.textContent = [
      '.cat-fab-w{position:fixed;right:10px;bottom:10px;z-index:900}',
      '@media(max-width:640px){.cat-fab-w{display:none!important}}',
      '.cat-fab{display:flex;align-items:center;gap:7px;padding:5px 10px 5px 5px;background:#fff;border:1px solid #e3e5ea;border-radius:10px;box-shadow:0 2px 10px rgba(20,24,35,.1);font:500 11px/1.2 Inter,system-ui,sans-serif;color:#2b303b;cursor:pointer;text-align:left}',
      '.cat-fab-x{position:absolute;top:-7px;left:-7px;width:18px;height:18px;padding:0;border-radius:50%;border:1px solid #e3e5ea;background:#fff;color:#646D7C;font-size:10px;line-height:1;cursor:pointer}',
      '.cat-fab img{width:22px;height:31px;object-fit:cover;border-radius:4px;border:1px solid #e3e5ea}',
      '.cat-fab b{display:block;font-weight:600;font-size:11.5px}',
      '.cat-fab span{color:#646D7C;font-size:10px}',
      '.cat-ov{position:fixed;inset:0;z-index:2000;background:rgba(20,24,35,.6);display:none;align-items:center;justify-content:center;padding:14px;box-sizing:border-box}',
      '.cat-ov.on{display:flex}',
      '.cat-box{position:relative;max-width:560px;width:100%;max-height:100%;display:flex;flex-direction:column;align-items:center;gap:10px}',
      '.cat-box img{max-width:100%;max-height:calc(100vh - 110px);max-height:calc(100dvh - 110px);background:#fff;border-radius:8px;box-shadow:0 8px 30px rgba(0,0,0,.3);touch-action:none;transform-origin:0 0;will-change:transform;user-select:none;-webkit-user-drag:none}',
      '.cat-vp{overflow:hidden;border-radius:8px;max-width:100%;touch-action:none}',
      '.cat-vp.z{cursor:grab}',
      '.cat-bar{display:flex;align-items:center;gap:14px;color:#fff;font:500 12px Inter,system-ui,sans-serif}',
      '.cat-bar button,.cat-x{width:34px;height:34px;border-radius:50%;border:0;background:#fff;color:#2b303b;font-size:16px;line-height:1;cursor:pointer}',
      '.cat-x{position:absolute;top:-4px;right:-4px;z-index:2}',
      '.cat-bar a{color:#fff;text-decoration:underline;font-size:11px}',
    ].join('');
    document.head.appendChild(s);
  }
  function maj() { img.src = '/catalogue-pages/p' + (i + 1) + '.webp'; img.alt = 'Catalogue Vespra Event, page ' + (i + 1); cpt.textContent = (i + 1) + ' / ' + N; }
  var zoomReset = function () {};
  function aller(d) { i = (i + d + N) % N; maj(); zoomReset(); }
  function ouvrir() { ouvert = true; ov.classList.add('on'); maj(); }
  function fermer() { ouvert = false; ov.classList.remove('on'); zoomReset(); }
  function monter() {
    if (document.querySelector('.cat-fab') || /\/studio\//.test(location.pathname)) return;
    css();
    btn = document.createElement('button'); btn.type = 'button'; btn.className = 'cat-fab';
    btn.setAttribute('aria-label', 'Ouvrir le catalogue');
    btn.innerHTML = '<img src="/catalogue-pages/p1.webp" alt="" loading="lazy"><div><b>Catalogue</b><span>Feuilleter →</span></div>';
    ov = document.createElement('div'); ov.className = 'cat-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    ov.innerHTML = '<div class="cat-box"><button type="button" class="cat-x" aria-label="Fermer">✕</button><div class="cat-vp"><img alt="" draggable="false"></div><div class="cat-bar"><button type="button" data-z="-1" aria-label="Zoom arrière">−</button><button type="button" data-z="1" aria-label="Zoom avant">+</button><button type="button" data-d="-1" aria-label="Page précédente">‹</button><span class="cat-c"></span><button type="button" data-d="1" aria-label="Page suivante">›</button><a href="/Vespra_Event_Catalogue.pdf" target="_blank" rel="noopener">PDF</a></div></div>';
    img = ov.querySelector('img'); cpt = ov.querySelector('.cat-c');
    var cacheFab = false; try { cacheFab = sessionStorage.getItem('vespra_cat_fab') === '0'; } catch (e) {}
    var wrap = document.createElement('div'); wrap.className = 'cat-fab-w'; wrap.hidden = cacheFab;
    var cx = document.createElement('button'); cx.type = 'button'; cx.className = 'cat-fab-x'; cx.setAttribute('aria-label', 'Masquer'); cx.textContent = '✕';
    cx.addEventListener('click', function (e) { e.stopPropagation(); wrap.hidden = true; try { sessionStorage.setItem('vespra_cat_fab', '0'); } catch (er) {} });
    wrap.appendChild(btn); wrap.appendChild(cx);
    document.body.appendChild(wrap); document.body.appendChild(ov);
    btn.addEventListener('click', ouvrir);
    ov.addEventListener('click', function (e) {
      if (e.target === ov || e.target.classList.contains('cat-x')) return fermer();
      var d = e.target.getAttribute && e.target.getAttribute('data-d'); if (d) aller(+d);
    });
    document.addEventListener('keydown', function (e) {
      if (!ouvert) return;
      if (e.key === 'Escape') fermer(); else if (e.key === 'ArrowRight') aller(1); else if (e.key === 'ArrowLeft') aller(-1);
    });
    /* zoom : pincer, double appui, molette ou boutons − / + ; déplacement au doigt une fois zoomé */
    var vp = ov.querySelector('.cat-vp'), Z = 1, tx = 0, ty = 0, pts = {}, d0 = 0, z0 = 1, drag = null, dernier = 0, x0 = null, bouge = false;
    function borne() {
      var w = img.clientWidth, h = img.clientHeight;
      tx = Math.min(0, Math.max(w - w * Z, tx)); ty = Math.min(0, Math.max(h - h * Z, ty));
      if (Z <= 1) { tx = 0; ty = 0; }
    }
    function appliquer() { borne(); img.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + Z + ')'; vp.classList.toggle('z', Z > 1); }
    function zoomer(nz, cx, cy) {
      nz = Math.min(3, Math.max(1, nz));
      var r = img.getBoundingClientRect(), ox = (cx === undefined ? r.left + r.width / 2 : cx), oy = (cy === undefined ? r.top + r.height / 2 : cy);
      var px = (ox - r.left) / Z, py = (oy - r.top) / Z;
      tx -= px * (nz - Z); ty -= py * (nz - Z); Z = nz; appliquer();
    }
    zoomReset = function () { Z = 1; tx = 0; ty = 0; appliquer(); };
    img.addEventListener('load', zoomReset);
    ov.addEventListener('click', function (e) { var z = e.target.getAttribute && e.target.getAttribute('data-z'); if (z) zoomer(Z + (+z) * 0.75); });
    vp.addEventListener('wheel', function (e) { e.preventDefault(); zoomer(Z * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY); }, { passive: false });
    vp.addEventListener('pointerdown', function (e) {
      try { vp.setPointerCapture(e.pointerId); } catch (er) {}
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var k = Object.keys(pts);
      if (k.length === 2) { d0 = Math.hypot(pts[k[0]].x - pts[k[1]].x, pts[k[0]].y - pts[k[1]].y); z0 = Z; drag = null; }
      else { drag = { x: e.clientX, y: e.clientY, tx: tx, ty: ty }; x0 = e.clientX; bouge = false; }
    });
    vp.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId]) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var k = Object.keys(pts);
      if (k.length === 2 && d0) {
        var a = pts[k[0]], b = pts[k[1]];
        zoomer(z0 * Math.hypot(a.x - b.x, a.y - b.y) / d0, (a.x + b.x) / 2, (a.y + b.y) / 2); bouge = true;
      } else if (drag && Z > 1) { tx = drag.tx + (e.clientX - drag.x); ty = drag.ty + (e.clientY - drag.y); appliquer(); bouge = true; }
    });
    function fin(e) {
      var etait = Object.keys(pts).length; delete pts[e.pointerId]; d0 = 0;
      if (etait === 1) {
        var dx = e.clientX - x0;
        if (Z <= 1.02 && Math.abs(dx) > 40) { aller(dx < 0 ? 1 : -1); }
        else if (!bouge) {
          var t = Date.now();
          if (t - dernier < 320) { Z > 1 ? zoomReset() : zoomer(2.5, e.clientX, e.clientY); dernier = 0; } else dernier = t;
        }
      }
      var k = Object.keys(pts); if (k.length === 1) drag = { x: pts[k[0]].x, y: pts[k[0]].y, tx: tx, ty: ty }; else drag = null;
    }
    vp.addEventListener('pointerup', fin); vp.addEventListener('pointercancel', function (e) { delete pts[e.pointerId]; d0 = 0; drag = null; });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', monter); else monter();
})();

/* Parcours en deux étapes : 1) la formule, 2) les options, puis « Ajouter au devis ».
   S'applique à toutes les fenêtres produit (catalogue, accueil, pages ville) et à
   toutes les fiches produit qui ont à la fois plusieurs formules et des options. */
(function () {
  var IMP = function (el, d) { if (el) el.style.setProperty('display', d, 'important'); };
  var RAZ = function (el) { if (el) el.style.removeProperty('display'); };
  var BTN_CSS = 'display:block;width:100%;';

  /* ---------- fenêtre produit ---------- */
  function popupReset(ov) {
    var ac = document.getElementById('vmActs');
    if (ac) { var b0 = ac.querySelector('button[onclick*="confirmVM"]'); if (b0) { ['flex', 'width', 'min-width', 'max-width', 'margin', 'padding', 'border-radius'].forEach(function (k) { b0.style.removeProperty(k); }); ac.parentNode.insertBefore(b0, ac); } ac.remove(); }
    var sv0 = document.getElementById('vmSuivant'); if (sv0) sv0.remove();
    ov.querySelectorAll('[data-etape]').forEach(function (e) { RAZ(e); e.removeAttribute('data-etape'); });
  }
  function popupPreparer(ov) {
    popupReset(ov);
    var vv = document.getElementById('vmVariants'), sel = document.getElementById('vmSelect');
    var op = document.getElementById('vmOptions'), ok = ov.querySelector('.vm > button[onclick*="confirmVM"]');
    if (!vv || !op || !ok) return;
    if (vv.hidden || !vv.children.length || (sel && sel.options.length < 2)) return;
    if (op.style.display === 'none' || !op.querySelector('input')) return;
    function cache(e) { e.setAttribute('data-etape', '1'); IMP(e, 'none'); }
    cache(op); cache(ok);
    var sv = document.createElement('button');
    sv.type = 'button'; sv.id = 'vmSuivant'; sv.className = ok.className; sv.style.cssText = ok.style.cssText; sv.style.removeProperty('display'); ['background:var(--navy)','color:#fff','border-color:var(--navy)','border-radius:8px','width:auto','min-width:0','padding:13px 30px'].forEach(function (d) { var k = d.split(':'); sv.style.setProperty(k[0], k[1], 'important'); }); sv.textContent = 'Suivant';
    ok.parentNode.insertBefore(sv, ok);
    sv.onclick = function () {
      sv.remove();
      cache(vv);
      op.removeAttribute('data-etape'); RAZ(op);
      ok.removeAttribute('data-etape'); RAZ(ok);
      var q = document.getElementById('vmQteV'); if (q && !q.hidden) { q.setAttribute('data-etape', '1'); IMP(q, 'none'); }
      var ac = document.createElement('div');
      ac.id = 'vmActs'; ac.style.cssText = 'display:flex;gap:10px;align-items:stretch;justify-content:center;margin:16px 22px 0;padding:0 0 40px';
      var r = document.createElement('button');
      r.type = 'button'; r.id = 'vmRetour'; r.setAttribute('aria-label', 'Revenir au choix de la formule');
      r.innerHTML = '<span aria-hidden="true">←</span> Retour';
      r.style.cssText = 'flex:0 0 auto;padding:0 24px;border:2px solid var(--g3);border-radius:8px;background:#fff;color:var(--navy);font:600 13px Inter,system-ui,sans-serif;letter-spacing:.04em;cursor:pointer';
      r.onclick = function () { popupPreparer(ov); };
      ok.parentNode.insertBefore(ac, ok);
      ac.appendChild(r); ac.appendChild(ok);
      [['flex', '0 1 auto'], ['width', 'auto'], ['min-width', '0'], ['max-width', 'none'], ['margin', '0'], ['padding', '15px 34px'], ['border-radius', '8px']].forEach(function (d) { ok.style.setProperty(d[0], d[1], 'important'); });
    };
  }
  function surveillerPopup() {
    var ov = document.getElementById('vmOv');
    if (!ov || ov._etapes) return;
    ov._etapes = true;
    var etat = ov.classList.contains('open');
    new MutationObserver(function () {
      var o = ov.classList.contains('open');
      if (o && !etat) popupPreparer(ov);
      if (!o && etat) popupReset(ov);
      etat = o;
    }).observe(ov, { attributes: true, attributeFilter: ['class'] });
    if (etat) popupPreparer(ov);
  }
  new MutationObserver(surveillerPopup).observe(document.documentElement, { childList: true, subtree: true });
  surveillerPopup();

  /* ---------- fiche produit ---------- */
  function fiche() {
    var ctas = document.querySelector('.prod-ctas');
    if (!ctas || document.getElementById('btnSuivantOpt')) return;
    var vb = [].filter.call(document.querySelectorAll('.prod-vbtn'), function (b) { return /selectVariant/.test(b.getAttribute('onclick') || ''); });
    if (vb.length < 2) return;
    var bloc = vb[0].parentElement;
    var racine = ctas.parentElement;
    /* remonter le bloc des formules jusqu'à un enfant direct de la colonne */
    while (bloc && bloc.parentElement !== racine) bloc = bloc.parentElement;
    if (!bloc) return;
    var opts = [];
    for (var e = bloc.nextElementSibling; e && e !== ctas && !e.contains(ctas); e = e.nextElementSibling) {
      if (e.querySelector('input[type=checkbox],input[type=radio]')) opts.push(e);
    }
    if (!opts.length) return;
    var sv = document.createElement('button');
    sv.type = 'button'; sv.id = 'btnSuivantOpt'; sv.className = 'btn-add-cart'; sv.textContent = 'Suivant'; sv.style.setProperty('border-radius', '8px', 'important');
    var retour = document.createElement('button');
    retour.type = 'button'; retour.innerHTML = '<span aria-hidden="true">←</span> Retour'; retour.setAttribute('aria-label', 'Revenir au choix de la formule');
    retour.style.cssText = 'flex:0 0 auto;padding:0 22px;border:2px solid var(--g3);border-radius:var(--r);background:#fff;color:var(--navy);font:600 13px Inter,system-ui,sans-serif;letter-spacing:.04em;cursor:pointer';
    function etape1() {
      RAZ(bloc); IMP(ctas, 'none'); sv.style.removeProperty('display');
      opts.forEach(function (o) { IMP(o, 'none'); });
      retour.remove(); ctas.style.removeProperty('flex-direction');
    }
    function etape2() {
      IMP(bloc, 'none'); RAZ(ctas); IMP(sv, 'none');
      opts.forEach(function (o) { RAZ(o); });
      ctas.style.setProperty('flex-direction', 'row'); ctas.insertBefore(retour, ctas.firstChild);
      [].forEach.call(ctas.children, function (c) { if (c !== retour) { c.style.flex = '1'; c.style.setProperty('border-radius', '8px', 'important'); } });
    }
    sv.onclick = etape2; retour.onclick = etape1;
    ctas.parentNode.insertBefore(sv, ctas);
    etape1();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fiche); else fiche();
})();

/* Produits à plusieurs couleurs choisies en même temps (mange-debout : 3 verts, 2 noirs, 5 blancs…).
   Le pop-up propose une ligne par couleur avec sa propre quantité ; le prix total se met à jour. */
(function () {
  var NUANCES = { sans: '#e9edf2', blanche: '#ffffff', noire: '#1b1f27', brune: '#7a4b2a', or: '#c9a227', bleu: '#1f2a52', bordeaux: '#6b1f2e', verte: '#3f7d4e', terracotta: '#c4663f' };
  function nuance(label) { var k = String(label || '').toLowerCase().split(/[\s(]/)[0]; return NUANCES[k] || '#d8dde5'; }
  function produit() { try { return _vmp; } catch (e) { return null; } }
  function dejaAuDevis(id) { try { return vmDejaAuDevis(id); } catch (e) { return 0; } }
  var q = [];
  function total() { return q.reduce(function (t, n) { return t + (n || 0); }, 0); }
  function prixTotal(p) { return q.reduce(function (t, n, i) { return t + (n || 0) * (+p.variants[i].price || 0); }, 0); }
  function reste(p) { return Infinity; }
  function maj(p) {
    var box = document.getElementById('vmMulti'); if (!box) return;
    var t = total(), r = reste(p);
    q.forEach(function (n, i) {
      var l = box.querySelector('[data-i="' + i + '"]'); if (!l) return;
      l.querySelector('output').textContent = n || 0;
      l.querySelector('.mm').disabled = !n;
      l.querySelector('.mp').disabled = t >= r;
    });
    var pr = document.getElementById('vmPrice');
    if (pr) pr.textContent = (t ? prixTotal(p) : p.price) + ' €';
  }
  function monter(ov) {
    var p = produit(); if (!p || !p.multi || !p.variants || !p.variants.length) return;
    var vz = document.getElementById('vmVariants'); if (!vz) return;
    var old = document.getElementById('vmMulti'); if (old) old.remove();
    var oq = document.getElementById('vmQteBox'); if (oq) oq.remove();
    vz.setAttribute('data-multi', '1'); vz.style.setProperty('display', 'none', 'important');
    q = p.variants.map(function () { return 0; });
    var bs = 'width:30px;height:30px;border:1px solid var(--g3);border-radius:8px;background:#fff;font-size:17px;line-height:1;cursor:pointer;color:var(--black);padding:0';
    var rows = p.variants.map(function (v, i) {
      var extra = /\+\s*\d+\s*€/.exec(v.label), nom = String(v.label).replace(/\s*\(\+\s*\d+\s*€\)/, '');
      return '<div data-i="' + i + '" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 14px' + (i ? ';border-top:1px solid var(--g4,#e8ebf0)' : '') + '">'
        + '<span style="display:inline-flex;align-items:center;gap:10px;font-size:14px;color:var(--black)"><i style="width:16px;height:16px;border-radius:50%;background:' + nuance(v.label) + ';border:1.5px solid #b9c0cb;flex:none"></i>'
        + '<span style="display:inline-flex;align-items:baseline;gap:8px">' + nom + (extra ? '<small style="color:var(--g2);font-weight:600;font-size:12px">' + extra[0].replace(/\s+/g, ' ') + '</small>' : '') + '</span></span>'
        + '<span style="display:inline-flex;align-items:center;gap:10px;flex:none"><button type="button" class="mm" aria-label="Un de moins" style="' + bs + '">−</button>'
        + '<output style="min-width:20px;text-align:center;font-size:15px;font-weight:700">0</output>'
        + '<button type="button" class="mp" aria-label="Un de plus" style="' + bs + '">+</button></span></div>';
    }).join('');
    vz.insertAdjacentHTML('afterend', '<div id="vmMulti" style="margin:4px auto 16px">'
      + '<div style="font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--g2);margin-bottom:8px">' + (p.varTitre || 'Couleur') + '</div>'
      + '<div style="border:1px solid var(--g3);border-radius:8px;background:#fff;overflow:hidden">' + rows + '</div>'
      + '<div class="mc-note" style="font-size:12px;color:var(--g2);margin-top:6px">' + (p.dispo || '') + '</div></div>');
    var box = document.getElementById('vmMulti');
    box.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var i = +b.closest('[data-i]').getAttribute('data-i');
      if (b.classList.contains('mp')) { q[i]++; var im = p.variants[i].img, vi = document.getElementById('vmImg'); if (im && vi) vi.src = im; }
      if (b.classList.contains('mm') && q[i] > 0) q[i]--;
      maj(p);
    });
    maj(p);
  }
  function demonter() {
    var m = document.getElementById('vmMulti'); if (m) m.remove();
    var vz = document.getElementById('vmVariants');
    if (vz && vz.getAttribute('data-multi')) { vz.removeAttribute('data-multi'); vz.style.removeProperty('display'); }
  }
  function surveiller() {
    var ov = document.getElementById('vmOv');
    if (!ov || ov._multi) return;
    ov._multi = true;
    var etat = ov.classList.contains('open');
    new MutationObserver(function () {
      var o = ov.classList.contains('open');
      if (o && !etat) { demonter(); monter(ov); }
      if (!o && etat) demonter();
      etat = o;
    }).observe(ov, { attributes: true, attributeFilter: ['class'] });
    if (etat) monter(ov);
  }
  new MutationObserver(surveiller).observe(document.documentElement, { childList: true, subtree: true });
  surveiller();
  /* « Ajouter au devis » : une ligne de devis par couleur choisie */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#vmOv button[onclick*="confirmVM"]');
    var p = produit();
    if (!b || !p || !p.multi || !document.getElementById('vmMulti')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!total()) { try { showToast('Choisissez au moins un article'); } catch (x) {} return; }
    var items = [], t = Date.now();
    q.forEach(function (n, i) {
      if (n > 0) items.push({ id: p.id + '_' + t + '_' + i, name: p.variants[i].nom || (p.name + ' — ' + p.variants[i].label), price: +p.variants[i].price, img: p.img, qty: n > 1 ? n : undefined });
    });
    items.forEach(function (it) { window.addToCart(it); });
    try { closeVM(); } catch (x) {}
  }, true);
})();

/* Maïs à éclater : une quantité (1 paquet ≈ 40 personnes) — pop-up produit et fiche pop-corn */
(function () {
  var BS = 'width:26px;height:26px;border:1px solid #cfd6e0;border-radius:7px;background:#fff;font-size:15px;line-height:1;cursor:pointer;padding:0;color:#0C0F14';
  function stepper() {
    var s = document.createElement('span'); s.className = 'oq'; s.style.cssText = 'display:none;align-items:center;gap:8px;margin-top:8px';
    s.innerHTML = '<button type="button" class="om" aria-label="Un paquet de moins" style="' + BS + '">−</button><b style="min-width:16px;text-align:center;font-size:14px">1</b><button type="button" class="op" aria-label="Un paquet de plus" style="' + BS + '">+</button><small style="color:#646D7C;font-size:12px">paquet(s) · 40 personnes chacun</small>';
    return s;
  }
  function monterPopup() {
    var cb = document.getElementById('vmOpt_mais'); if (!cb || cb.closest('label').querySelector('.oq')) return;
    var sp = cb.closest('label').querySelector('span > span'); var zone = sp || cb.closest('label');
    var st = stepper(); zone.appendChild(st);
    window._vmQte = window._vmQte || {}; window._vmQte.mais = 1;
    function maj() { st.style.display = cb.checked ? 'flex' : 'none'; st.querySelector('b').textContent = window._vmQte.mais || 1;
      var p = (window._vmQte.mais || 1) * 10, pr = cb.closest('label').querySelector('.vm-opt-price'); if (pr) pr.textContent = '+' + p + ' €';
      try { var vp = document.getElementById('vmPrice'); if (vp && _vmp) vp.textContent = (_vmp.price + (cb.checked ? p : 0)) + ' €'; } catch (x) {} }
    cb.addEventListener('change', maj);
    st.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); var b = e.target.closest('button'); if (!b) return;
      var n = window._vmQte.mais || 1; n = b.classList.contains('op') ? Math.min(20, n + 1) : Math.max(1, n - 1); window._vmQte.mais = n; maj(); });
    maj();
  }
  var o = document.getElementById('vmOptions');
  function surveiller() {
    var z = document.getElementById('vmOptions'); if (!z || z._oq) return; z._oq = true;
    new MutationObserver(function () { monterPopup(); }).observe(z, { childList: true });
    monterPopup();
  }
  new MutationObserver(surveiller).observe(document.documentElement, { childList: true, subtree: true });
  surveiller();
  /* fiche produit pop-corn */
  document.addEventListener('DOMContentLoaded', function () {
    var cb = document.getElementById('optionMais'); if (!cb || !window.updateInstallOption) return;
    var st = stepper(); cb.closest('label').querySelector('span').appendChild(st); window._maisQte = 1;
    var base = window.updateInstallOption;
    function maj() { st.style.display = cb.checked ? 'flex' : 'none'; st.querySelector('b').textContent = window._maisQte; }
    st.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); var b = e.target.closest('button'); if (!b) return;
      window._maisQte = b.classList.contains('op') ? Math.min(20, window._maisQte + 1) : Math.max(1, window._maisQte - 1); maj(); base(); });
    cb.addEventListener('change', maj); maj();
  });
})();

/* ── Cartes produits et fenêtre « ajouter au devis » : présentation premium, commune à toutes les pages ──
   • carte : le nom du produit ressort (majuscules, bleu), la catégorie devient une petite mention discrète ;
   • fenêtre : petite croix, nom lisible en entier, photo et nom cliquables vers la fiche (plus de lien « Voir la fiche »),
     formules présentées en choix élégants au lieu d'une liste déroulante. */
(function () {
  var css = document.createElement('style');
  css.textContent =
    '.prod-name{font-family:"Archivo","Archivo Narrow","Helvetica Neue",Arial,sans-serif!important;font-size:16px!important;font-weight:800!important;letter-spacing:.04em!important;text-transform:uppercase!important;color:var(--navy,#1F3B5A)!important;line-height:1.25!important;margin-bottom:6px!important}' +
    '.prod-cat{font-size:11px!important;font-weight:500!important;letter-spacing:0!important;text-transform:none!important;color:#5b6170!important;opacity:1!important;margin-bottom:4px!important}' +
    '@media(max-width:600px){.prod-name{font-size:13.5px!important}.prod-cat{font-size:10.5px!important}}' +
    '.vm{border-radius:20px!important;padding:28px 28px 24px!important}' +
    '.vm-head{gap:16px!important;margin-bottom:20px!important;align-items:center!important;position:relative;padding-right:34px}' +
    '.vm-img{width:76px!important;height:76px!important;border-radius:14px!important;border:0!important;box-shadow:0 6px 18px rgba(20,30,50,.12)}' +
    '.vm-info h3,#vmName{font-family:"Archivo","Archivo Narrow","Helvetica Neue",Arial,sans-serif!important;font-size:21px!important;font-weight:800!important;letter-spacing:.04em!important;text-transform:uppercase!important;line-height:1.2!important;color:var(--navy,#1F3B5A)!important;margin:0 0 8px!important;white-space:normal!important;overflow-wrap:anywhere}' +
    '.vm-lien{color:inherit;text-decoration:none}.vm-lien:hover h3,.vm-lien:hover #vmName{text-decoration:underline;text-underline-offset:3px}' +
    '.vm-cls{position:absolute!important;top:-6px;right:-6px;width:28px!important;height:28px!important;background:transparent!important;border:0!important;opacity:.55}.vm-cls:hover{opacity:1}' +
    '.vm-cls::before,.vm-cls::after{width:14px!important}' +
    '#vmLink{display:none!important}' +
    '#vmVariants label{font-size:11px!important;letter-spacing:.08em!important;color:#5b6170!important}' +
    '.vm-choix{display:grid;gap:8px}' +
    '.vm-choix button{display:flex;justify-content:space-between;align-items:center;gap:12px;width:100%;padding:13px 16px;border:1.5px solid #e3e5ea;border-radius:12px;background:#fff;font:500 14px Inter,system-ui,sans-serif;color:#1b1f27;cursor:pointer;text-align:left;transition:border-color .15s,background .15s}' +
    '.vm-choix button b{font-weight:700;color:var(--navy,#1F3B5A);white-space:nowrap}' +
    '.vm-choix button:hover{border-color:#b9c2d0}' +
    '.vm-choix button.on{border-color:var(--navy,#1F3B5A);background:rgba(31,59,90,.05);box-shadow:inset 0 0 0 1px var(--navy,#1F3B5A)}';
  document.head.appendChild(css);

  function preparer(ov) {
    if (ov.dataset.premium) return; ov.dataset.premium = '1';
    var img = ov.querySelector('#vmImg'), nom = ov.querySelector('#vmName'), lien = ov.querySelector('#vmLink');
    /* photo et nom cliquables vers la fiche produit */
    [img, nom && nom.parentNode === ov.querySelector('.vm-info') ? nom : nom].forEach(function (el) {
      if (!el || el.parentNode.classList.contains('vm-lien')) return;
      var a = document.createElement('a'); a.className = 'vm-lien'; el.parentNode.insertBefore(a, el); a.appendChild(el);
    });
    /* une seule liste de formules : la liste déroulante (les cartes en double sont supprimées) */
    var sel = ov.querySelector('#vmSelect');
    if (sel && false) {
      var z = document.createElement('div'); z.className = 'vm-choix'; sel.parentNode.insertBefore(z, sel); sel.style.display = 'none';
      var dessiner = function () {
        z.innerHTML = '';
        Array.prototype.forEach.call(sel.options, function (o, i) {
          var b = document.createElement('button'); b.type = 'button'; b.className = i === sel.selectedIndex ? 'on' : '';
          var prix = o.dataset && o.dataset.price ? o.dataset.price + ' €' : '';
          b.innerHTML = '<span></span><b></b>'; b.firstChild.textContent = (o.dataset && o.dataset.label) || o.textContent.replace(/\s*[—-]\s*\d+[\s\d,.]*€.*$/, ''); b.lastChild.textContent = prix;
          b.addEventListener('click', function () { sel.selectedIndex = i; sel.dispatchEvent(new Event('change', { bubbles: true })); if (typeof window.updateVMPrice === 'function') { try { window.updateVMPrice(); } catch (e) {} } dessiner(); });
          z.appendChild(b);
        });
      };
      new MutationObserver(dessiner).observe(sel, { childList: true });
      sel.addEventListener('change', dessiner);
      dessiner();
    }
    /* à chaque ouverture : liens vers la fiche du produit affiché */
    new MutationObserver(function () {
      if (!ov.classList.contains('open')) return;
      var href = lien && lien.getAttribute('href'), ok = href && href !== '#' && !lien.hidden;
      ov.querySelectorAll('.vm-lien').forEach(function (a) { if (ok) a.setAttribute('href', href); else a.removeAttribute('href'); });
    }).observe(ov, { attributes: true, attributeFilter: ['class'] });
  }
  function chercher() { var ov = document.getElementById('vmOv'); if (ov) preparer(ov); }
  chercher();
  new MutationObserver(chercher).observe(document.documentElement, { childList: true, subtree: true });
})();

/* Fiches produits : volets Description / Tarifs / Livraison et retrait */
(function () {
  function go() {
    if (!document.querySelector('.prod-info-col') || document.getElementById('fa-js')) return;
    var s = document.createElement('script'); s.id = 'fa-js'; s.src = '/fiche-accordeons.js?v=2'; s.defer = true;
    document.head.appendChild(s);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();

/* ─────────────────────────────────────────────────────────────
   En-tête — étape 1 du multilingue
   1. Panier intelligent sur téléphone (≤ 960 px) :
        panier vide  → « Réserver » dans l'en-tête, pas d'icône Devis, pas de « Réserver » dans le menu burger ;
        panier rempli → icône Devis (avec le nombre de produits) dans l'en-tête, « Réserver » dans le menu burger.
      L'état se lit dans le panier existant (localStorage « vespra_cart », même total que la pastille) et
      se met à jour sans rechargement : ajout, retrait, autre onglet, retour arrière du navigateur.
      Le fonctionnement du panier lui-même n'est pas modifié. Sur ordinateur, rien ne change :
      Devis et Réserver restent côte à côte.
   2. Sélecteur de langue : globe discret sur ordinateur (menu déroulant), rubrique « Langue » dépliable
      dans le menu burger sur téléphone (aucune icône de plus dans la barre du haut).
      LANGUES_PRETES : seules les langues listées ici sont proposées ; les autres s'affichent grisées
      (« bientôt ») tant que leurs pages n'existent pas.
   ───────────────────────────────────────────────────────────── */
(function () {
  var LANGUES = [
    { code: 'fr', nom: 'Français', court: 'FR', prefixe: '' },
    { code: 'en', nom: 'English', court: 'EN', prefixe: '/en' },
    { code: 'es', nom: 'Español', court: 'ES', prefixe: '/es' },
    { code: 'ar', nom: 'العربية', court: 'AR', prefixe: '/ar', rtl: true }
  ];
  /* Langues proposées : le français seul tant que /i18n-carte.json (généré avec les pages traduites) n'existe pas.
     La carte donne, par langue, les pages réellement traduites : une page sans traduction renvoie vers l'accueil de la
     langue (s'il existe), jamais vers une adresse inexistante. */
  var LANGUES_PRETES = ['fr'];
  var CARTE = null;
  var CLE_LANGUE = 'vespra_lang';

  var racine = document.documentElement;
  function nbProduits() {
    try { var c = JSON.parse(localStorage.getItem('vespra_cart') || '[]'); return Array.isArray(c) ? c.reduce(function (s, i) { return s + ((i && i.qty) || 1); }, 0) : 0; }
    catch (e) { return 0; }
  }
  function majPanier() { racine.classList.toggle('vp-plein', nbProduits() > 0); racine.classList.add('vp-pret'); }

  function langueCourante() {
    var m = /^\/(en|es|ar)(\/|$)/.exec(location.pathname);
    return m ? m[1] : 'fr';
  }
  function slugCourant() { var b = location.pathname.replace(/^\/(en|es|ar)(?=\/|$)/, '').replace(/^\/+|\/+$/g, '').replace(/\.html$/i, ''); return b || 'index'; }
  function pagesDe(code) { return (CARTE && CARTE.langues && CARTE.langues[code]) || []; }
  function cibleLangue(code) {      /* adresse à ouvrir pour cette langue, ou '' si indisponible */
    if (code === 'fr') return urlPour('fr');
    var p = pagesDe(code);
    if (p.indexOf(slugCourant()) >= 0) return urlPour(code);
    return p.indexOf('index') >= 0 ? '/' + code + '/' : '';
  }
  function appliquerCarte(c) {
    CARTE = c;
    LANGUES_PRETES = ['fr'].concat(['en', 'es', 'ar'].filter(function (x) { return cibleLangue(x); }));
  }
  function urlPour(code) {
    var base = location.pathname.replace(/^\/(en|es|ar)(?=\/|$)/, '') || '/';
    var l = LANGUES.filter(function (x) { return x.code === code; })[0];
    return (l.prefixe + base).replace(/\/{2,}/g, '/') + location.search + location.hash;
  }
  function choisir(code) {
    try { localStorage.setItem(CLE_LANGUE, code); } catch (e) {}
    if (code === langueCourante()) return;
    var u = cibleLangue(code);
    if (u) location.href = u;
  }
  function lireCarte(fin) {
    if (CARTE) { fin(); return; }
    try {
      fetch('/i18n-carte.json', { credentials: 'omit', cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; })
        .then(function (c) { if (c && c.langues) appliquerCarte(c); fin(); }).catch(function () { fin(); });
    } catch (e) { fin(); }
  }
  var GLOBE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.6"/><path d="M3.4 12h17.2M12 3.4c2.4 2.4 3.6 5.3 3.6 8.6s-1.2 6.2-3.6 8.6c-2.4-2.4-3.6-5.3-3.6-8.6S9.6 5.8 12 3.4z"/></svg>';

  function lignes(cls) {
    var cur = langueCourante();
    return LANGUES.map(function (l) {
      var pret = LANGUES_PRETES.indexOf(l.code) >= 0;
      return '<button type="button" class="' + cls + (l.code === cur ? ' sel' : '') + '" data-lang="' + l.code + '" lang="' + l.code + '"' + (l.rtl ? ' dir="rtl"' : '') + (pret ? '' : ' disabled aria-disabled="true"') + (l.code === cur ? ' aria-current="true"' : '') + '>' +
        '<span' + (l.rtl ? ' dir="rtl"' : '') + '>' + l.nom + '</span>' + (pret ? (l.code === cur ? '<i class="hs-lg-ok" aria-hidden="true"></i>' : '') : '<small>bientôt</small>') + '</button>';
    }).join('');
  }

  function monter() {
    var nav = document.querySelector('.nav');
    var droite = nav && nav.querySelector('.nav-right');
    var liens = document.getElementById('navLinks');
    if (!nav || !droite || nav.querySelector('.hs-lang')) return;

    var css = document.createElement('style');
    css.textContent = [
      /* panier intelligent (téléphone) */
      '@media(max-width:960px){',
      '  html body .nav .nav-right>button.cart-btn{display:none!important}',
      '  html body .nav .nav-right>.reserver-btn{display:inline-flex!important;height:34px;padding:0 15px;white-space:nowrap}',
      '  html.vp-plein body .nav .nav-right>button.cart-btn{display:flex!important}',
      '  html.vp-plein body .nav .nav-right>.reserver-btn{display:none!important}',
      '  html:not(.vp-plein) body #navLinks .nav-reserver-mobile{display:none!important}',
      '}',
      /* petit ordinateur / tablette large : Devis et Réserver côte à côte, comme sur grand écran */
      '@media(min-width:961px) and (max-width:1010px){html body .nav .nav-right>.reserver-btn{display:inline-flex!important;padding:0 14px}}',
      /* sélecteur de langue : ordinateur */
      '.nav .hs-lang{position:relative;display:inline-flex}',
      '.hs-lg-menu{position:absolute;right:-6px;top:calc(100% + 10px);min-width:172px;padding:6px;background:#fff;border:1px solid #e3e5ea;border-radius:14px;box-shadow:0 10px 26px rgba(20,24,35,.10);display:none;z-index:1100}',
      '.hs-lang.on .hs-lg-menu{display:block}',
      '.hs-lg-it{display:flex;align-items:center;justify-content:space-between;gap:14px;width:100%;padding:10px 12px;border:0;background:transparent;border-radius:9px;font:500 14px/1.2 Inter,system-ui,-apple-system,Roboto,Arial,sans-serif;color:#2b303b;cursor:pointer;text-align:start}',
      '.hs-lg-it:hover:not([disabled]){background:#f4f5f7}',
      '.hs-lg-it.sel{color:#2B4A6B;font-weight:700}',
      '.hs-lg-it[disabled]{color:#9aa1ad;cursor:default}',
      '.hs-lg-it small{font-size:11px;color:#9aa1ad;font-weight:500}',
      '.hs-lg-ok{width:6px;height:11px;border-right:2px solid #2B4A6B;border-bottom:2px solid #2B4A6B;transform:rotate(45deg) translate(-2px,-2px);flex:none}',
      /* menu burger : rubrique « Langue » dépliable */
      '.hs-lm{display:none}',
      '@media(max-width:960px){',
      '  .nav .hs-lang{display:none}',
      '  #navLinks .hs-lm{display:block;border-bottom:1px solid var(--g4,#E6E9F0)}',
      '  .hs-lm-b{display:flex;align-items:center;justify-content:space-between;width:100%;padding:17px 20px;border:0;background:transparent;font:600 16px/1.2 inherit;font-family:inherit;color:var(--black,#0C0F14);cursor:pointer;text-align:start}',
      '  .hs-lm-b:active{background:var(--g4,#E6E9F0)}',
      '  .hs-lm-g{display:inline-flex;align-items:center;gap:12px}',
      '  .hs-lm-g svg{width:17px;height:17px;flex:none}',
      '  .hs-lm-v{display:inline-flex;align-items:center;gap:12px;color:var(--g3,#646D7C);font-weight:500;font-size:14px}',
      '  .hs-lm-v::after{content:"";width:8px;height:8px;border-right:2px solid var(--g3,#646D7C);border-bottom:2px solid var(--g3,#646D7C);transform:rotate(45deg) translateY(-2px);transition:transform .25s ease}',
      '  .hs-lm.on .hs-lm-v::after{transform:rotate(-135deg) translate(-2px,0)}',
      '  .hs-lm-l{display:grid;grid-template-rows:0fr;transition:grid-template-rows .28s ease}',
      '  .hs-lm.on .hs-lm-l{grid-template-rows:1fr}',
      '  .hs-lm-l>div{overflow:hidden}',
      '  .hs-lm .hs-lg-it{padding:14px 20px 14px 52px;border-radius:0;font-size:15px}',
      '}',
      '@media(prefers-reduced-motion:reduce){.hs-lm-l,.hs-lm-v::after{transition:none}}'
    ].join('\n');
    document.head.appendChild(css);

    /* ordinateur : le globe, juste avant le panier */
    var g = document.createElement('div'); g.className = 'hs-lang';
    g.innerHTML = '<button type="button" class="hs-ico hs-lg-btn" aria-label="Langue" aria-haspopup="true" aria-expanded="false">' + GLOBE + '</button>' +
      '<div class="hs-lg-menu" role="menu">' + lignes('hs-lg-it') + '</div>';
    var cart = droite.querySelector('.cart-btn');
    droite.insertBefore(g, cart || droite.firstChild);
    var bg = g.querySelector('.hs-lg-btn');
    function ferme() { g.classList.remove('on'); bg.setAttribute('aria-expanded', 'false'); }
    bg.addEventListener('click', function (e) { e.stopPropagation(); var o = !g.classList.contains('on'); g.classList.toggle('on', o); bg.setAttribute('aria-expanded', String(o)); });
    document.addEventListener('click', function (e) { if (!g.contains(e.target)) ferme(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') ferme(); });
    g.addEventListener('click', function (e) { var b = e.target.closest('[data-lang]'); if (b && !b.disabled) choisir(b.getAttribute('data-lang')); });

    function rafraichirListes() {
      var l1 = g.querySelector('.hs-lg-menu'); if (l1) l1.innerHTML = lignes('hs-lg-it');
      var l2 = document.querySelector('.hs-lm-l>div'); if (l2) l2.innerHTML = lignes('hs-lg-it');
    }
    /* la carte se charge à la première ouverture du sélecteur (une requête, seulement si le visiteur s'y intéresse) */
    bg.addEventListener('click', function () { lireCarte(rafraichirListes); });
    /* téléphone : rubrique « Langue » dans le menu burger (avant le bouton « Réserver ») */
    if (liens) {
      var cur = LANGUES.filter(function (x) { return x.code === langueCourante(); })[0];
      var m = document.createElement('div'); m.className = 'hs-lm';
      m.innerHTML = '<button type="button" class="hs-lm-b" aria-expanded="false"><span class="hs-lm-g">' + GLOBE + 'Langue</span><span class="hs-lm-v">' + cur.nom + '</span></button>' +
        '<div class="hs-lm-l"><div role="group" aria-label="Langue">' + lignes('hs-lg-it') + '</div></div>';
      liens.insertBefore(m, liens.querySelector('.nav-reserver-mobile') || liens.querySelector('.nav-menu-foot'));
      var bm = m.querySelector('.hs-lm-b');
      bm.addEventListener('click', function () { var o = !m.classList.contains('on'); m.classList.toggle('on', o); bm.setAttribute('aria-expanded', String(o)); lireCarte(rafraichirListes); });
      m.addEventListener('click', function (e) { var b = e.target.closest('[data-lang]'); if (b && !b.disabled) choisir(b.getAttribute('data-lang')); });
    }
  }

  majPanier();
  window.addEventListener('storage', function (e) { if (!e.key || e.key === 'vespra_cart') majPanier(); });
  window.addEventListener('pageshow', majPanier);
  window.addEventListener('focus', majPanier);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) majPanier(); });
  function surveiller() {
    var p = document.getElementById('cartCount');
    if (p && window.MutationObserver) new MutationObserver(majPanier).observe(p, { childList: true, characterData: true, subtree: true });
    majPanier();
  }
  /* Choix mémorisé : à la visite suivante, une page française s'ouvre dans la langue choisie si elle existe.
     Une seule fois par session, jamais pour un robot, jamais si le visiteur est revenu volontairement au français. */
  function retrouverLangue() {
    try {
      var c = localStorage.getItem(CLE_LANGUE);
      if (!c || c === 'fr' || langueCourante() !== 'fr' || navigator.webdriver || /\/studio\//.test(location.pathname)) return;
      if (sessionStorage.getItem('vespra_lang_vu')) return;
      sessionStorage.setItem('vespra_lang_vu', '1');
      lireCarte(function () { var u = cibleLangue(c); if (u && u !== location.pathname) location.replace(u + location.search + location.hash); });
    } catch (e) {}
  }
  function demarrer() { monter(); surveiller(); retrouverLangue(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
})();
