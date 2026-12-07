/* ─────────────────────────────────────────────────────────────
   Application des prix modifiés depuis le back-office (/studio).

   Les prix restent écrits en dur dans les pages : c'est ce que voit
   un visiteur si ce script ne s'exécute pas, et c'est ce que lisent
   les moteurs de recherche. Ce script ne fait que remplacer ceux que
   vous avez modifiés depuis l'admin, sur la fiche produit comme dans
   le catalogue, pour que le prix affiché et le prix ajouté au devis
   soient toujours les mêmes.

   Nécessite prix-registre.js chargé avant lui.
   ───────────────────────────────────────────────────────────── */
(function () {
  var REGISTRE = window.VESPRA_PRIX_REGISTRE;
  if (!REGISTRE || !REGISTRE.length) return;

  /* nom de fichier de la page courante, y compris en URL « propre »
     (/produit-sonorisation → produit-sonorisation.html) */
  var page = (location.pathname.split('/').pop() || 'index.html');
  if (page.indexOf('.') === -1) page += '.html';

  /* une entrée du registre vaut pour sa page, et pour les autres pages de la
     même famille quand elle en liste (« pgs ») : les trois tailles de
     barnum ou de tente étoile partagent les mêmes prix */
  function surPage(e) {
    return e.pg === page || (e.pgs && e.pgs.indexOf(page) !== -1);
  }

  var nombre = function (v) {
    var n = parseFloat(String(v).replace(',', '.').replace(/[^\d.]/g, ''));
    return isFinite(n) && n > 0 ? n : null;
  };

  /* le back-office charge ce fichier pour ses fonctions utilitaires, sans
     le chargeur de données : il n'y a alors rien à appliquer */
  if (typeof window.VESPRA_DONNEES !== 'function') return;

  window.VESPRA_DONNEES('produits')
    .then(function (items) {
      if (!Array.isArray(items)) return;
      var prix = {}, fiches = {}, nouveaux = [];
      /* une fiche contient-elle une photo envoyée depuis le back-office ?
         Dans ce cas elle n'est jamais écartée : c'est un choix du client. */
      function envoiClient(it) {
        return (String(it && it.image || '') + ' ' + String(it && it.photos || '') + ' '
              + String(it && it.imgcarte || '') + ' ' + String(it && it.varimg || '')).indexOf('/api/media/') >= 0;
      }
      items.forEach(function (it) {
        if (!it || !it.id) return;
        if (it.type === 'prix') {
          var v = nombre(it.prix);
          if (v) prix[it.id] = v;
        } else if (it.type === 'produit') {
          /* photos remaniées dans cette version : une ancienne photo ou galerie enregistrée avant
             (sans la marque vimg) ne doit pas écraser les nouvelles ; un nouvel enregistrement du back-office la porte */
          if ({p3:1,p8:1,p13:1,p15:1,p38:1,p39:1,p44:1,p56:1,p58:1}[it.id] && String(it.vimg) !== '2' && (it.image || it.photos)
              && !envoiClient(it)) {   /* une photo envoyée depuis le back-office est toujours respectée */
            it = Object.assign({}, it); delete it.image; delete it.photos;
          }
          /* fiche obsolète : elle cite des fichiers que le code ne sert plus (ancien produit remplacé) → ignorée partout (fiche, catalogue, accueil) */
          if (it.id === 'p61' && (String(it.image||'') + ' ' + String(it.photos||'') + ' ' + String(it.imgcarte||'')).indexOf('par-led-rgbwa-uv') >= 0) { it = Object.assign({}, it); delete it.image; delete it.photos; delete it.imgcarte; }
          fiches[it.id] = it;
          /* publiées pour les fiches à variantes : chaque variante a ses photos
             dans la page, mais le choix du back-office doit rester prioritaire */
          if (it.photos) { try { window.VESPRA_PHOTOS_BO = window.VESPRA_PHOTOS_BO || {}; window.VESPRA_PHOTOS_BO[it.id] = JSON.parse(it.photos); } catch (e) {} }
        } else {
          nouveaux.push(it);
        }
      });
      window.VESPRA_PRIX_BO = prix;
      try { appliquerCartesLiees(prix); } catch (eC) { if (window.console) console.error('cartes liées', eC); }
      /* les cartes peuvent être reconstruites plus tard par complementaires.js : on réapplique ensuite */
      [600, 1800].forEach(function (d) { setTimeout(function () { try { appliquerCartesLiees(prix); } catch (eC) {} }, d); });
      window.VESPRA_APPLIQUER_CATALOGUE = function () { if (window.PRODUCTS && Array.isArray(window.PRODUCTS)) appliquerCatalogue(prix, fiches, nouveaux); };   /* la page de réservation charge le catalogue après coup et le réapplique */
      if (window.PRODUCTS && Array.isArray(window.PRODUCTS)) appliquerCatalogue(prix, fiches, nouveaux);
      else { appliquerFiche(prix); appliquerFicheInfos(fiches); }
      appliquerMentions(prix);
      try { document.dispatchEvent(new CustomEvent('vespra-prix', { detail: prix })); } catch (e0) {}
    })
    .catch(function () { /* silencieux : les prix d'origine restent affichés */ });

  /* ── fiche produit : boutons de variante + prix principal ── */
  /* ── Options d'une fiche produit ──────────────────────────────────
     Les options (sacs de lestage, caisson de basse, maïs…) ont leur prix
     écrit à trois endroits : l'étiquette « + 45 € » à côté de la case,
     le calcul du prix affiché, et le montant ajouté au devis. Le tarif
     modifié depuis le back-office est publié ici, dans un point unique
     que la page consulte à chaque calcul.
     ─────────────────────────────────────────────────────────────────── */
  var PRIX_OPTIONS = {};
  window.VESPRA_OPT = function (champ, defaut) {
    var v = PRIX_OPTIONS[champ];
    return (v === undefined || v === null) ? defaut : v;
  };

  function appliquerOptions(prix) {
    var options = REGISTRE.filter(function (e) { return surPage(e) && e.opt; });
    if (!options.length) return;
    var change = false;

    options.forEach(function (e) {
      var np = prix[e.i];
      if (!np || !e.champ) return;
      PRIX_OPTIONS[e.champ] = np;
      change = true;

      /* l'étiquette de prix est le dernier élément de l'intitulé */
      var case_ = document.getElementById(e.champ);
      var label = case_ && case_.closest('label');
      var etiquette = label && label.lastElementChild;
      if (etiquette && /€|Inclus/.test(etiquette.textContent)) {
        etiquette.textContent = '+\u00a0' + np + '\u00a0€';
      }
    });

    /* on redemande à la page de recalculer, pour que le prix affiché et le
       montant du devis tiennent compte du nouveau tarif */
    if (change) {
      ['majPrixSono', 'updateInstallOption', 'updatePhotoboothOptions', 'majPrix', 'majOptions'].forEach(function (f) {
        if (typeof window[f] === 'function') { try { window[f](); } catch (err) {} }
      });
    }
  }

  function appliquerFiche(prix) {
    appliquerOptions(prix);
    var entrees = REGISTRE.filter(function (e) { return surPage(e) && !e.opt; });
    if (!entrees.length) return;
    var btns = document.querySelectorAll('.prod-vbtn');
    var touche = false;

    entrees.forEach(function (e) {
      var np = prix[e.i];
      if (!np) return;

      if (e.vi >= 0) {
        var b = btns[e.vi];
        if (!b) return;
        var el = b.querySelector('.prod-vbtn-price');
        if (el) el.textContent = np + ' €';
        if (b.hasAttribute('data-price')) b.setAttribute('data-price', np);
        var oc = b.getAttribute('onclick');
        if (oc) {
          /* remplace le prix passé à selectVariant(this,'…',PRIX…) pour que
             le montant ajouté au devis suive le montant affiché */
          b.setAttribute('onclick', oc.replace(/(selectVariant\(this,\s*'(?:[^']*)'\s*,\s*)\d+(?:\.\d+)?/, '$1' + np));
        }
        touche = true;
      } else {
        majPrixPrincipal(np);
        touche = true;
      }
    });

    /* prix d'origine du bouton actif : la fiche l'ajoute au devis, et corrigerDevis y ajoute l'écart du back-office */
    var actifOrigine = (function () { var x = document.querySelector('.prod-vbtn.active .prod-vbtn-price'); return x ? nombre(x.textContent) : null; })();
    /* boutons « Choisissez votre château » : chacun renvoie vers sa propre fiche, son prix suit le back-office */
    btns.forEach(function (b) {
      var oc = b.getAttribute('onclick') || '', m = /location\.href='([^']+\.html)'/.exec(oc);
      if (!m && !(b.classList.contains('active') && !oc && b.querySelector('.prod-vbtn-price') && entrees.length === 1 && entrees[0].vi === -1)) return;
      var e = m ? REGISTRE.filter(function (x) { return x.pg === m[1] && !x.opt && x.vi === -1; })[0] : entrees[0];
      var el = e && prix[e.i] && b.querySelector('.prod-vbtn-price');
      if (el) { el.textContent = prix[e.i] + ' €'; touche = true; }
    });
    /* le prix principal reflète la variante sélectionnée à l'ouverture */
    if (touche && btns.length) {
      var actif = document.querySelector('.prod-vbtn.active') || btns[0];
      var t = actif && actif.querySelector('.prod-vbtn-price');
      var v = t && nombre(t.textContent);
      /* la variante retenue en mémoire par la fiche repart du prix corrigé */
      try { if (v && typeof _selectedVariant !== 'undefined' && _selectedVariant && typeof _selectedVariant.price === 'number') _selectedVariant.price = (actifOrigine && entrees.some(function (x) { return x.vi === -1; })) ? actifOrigine : v; } catch (e9) {}
      if (v) majPrixPrincipal(v);
      /* fiche qui garde sa variante dans une portée privée (étincelles froides…) : on rejoue le choix de la variante active avec le prix corrigé */
      try {
        var aff = document.getElementById('prodPriceDisplay'), oc2 = actif && actif.getAttribute('onclick');
        if (v && aff && oc2 && /selectVariant/.test(oc2) && nombre(aff.textContent) !== v) actif.click();
      } catch (e10) {}
    }
  }

  /* image, description et libellés de variante modifiés depuis l'admin */
  function appliquerFicheInfos(fiches) {
    var entree = REGISTRE.filter(function (e) { return surPage(e) && !e.opt; })[0];
    if (!entree) return;
    /* le produit de cette page : plusieurs produits peuvent partager un prix */
    var idFiche = entree.ci;
    (window.VESPRA_PRODUITS || []).forEach(function (pr) { if (pr.page === page) idFiche = pr.id; });
    var f = fiches[idFiche];
    if (!f) return;

    /* titre modifié depuis l'admin */
    if (f.titre) {
      var h1 = document.querySelector('h1.prod-title');
      if (h1) h1.textContent = String(f.titre).replace(/\\(['"])/g, '$1');
    }

    if (f.image) {
      var img = document.getElementById('prodMainImg');
      if (img) { img.src = (window.VESPRA_IMG ? window.VESPRA_IMG(f.image, 1400) : f.image); img.removeAttribute('srcset'); }
    }

    /* galerie : la liste de photos choisie dans le back-office remplace celle de la page */
    if (f.photos) {
      try {
        var ph = JSON.parse(f.photos);
        /* photos renommées : une galerie enregistrée avec l'ancien nom de fichier pointe vers la nouvelle photo */
        var RENOMMEES = {'etincelles-froides.webp':'evo-spark-600-machine.webp','etincelles-froides-lot.webp':'evo-spark-600-lot.webp','etincelles-froides-t.webp':'evo-spark-600-machine-t.webp','etincelles-froides-lot-t.webp':'evo-spark-600-lot-t.webp'};
        if (Array.isArray(ph)) ph = ph.map(function (x) { if (x && RENOMMEES[x.s]) { x = Object.assign({}, x, {s: RENOMMEES[x.s]}); if (/machine à étincelles froides professionnelle/i.test(x.a || '')) x.a = 'Machines à étincelles froides Evo Spark 600 et leur flight case'; if (/lot de deux machines/i.test(x.a || '')) x.a = 'Deux machines Evo Spark 600 dans leur flight case ouvert'; } return x; });
        if (Array.isArray(ph) && ph.length && typeof PG_IMGS !== 'undefined' && Array.isArray(PG_IMGS)) {
          /* les boutons de variante de la page (taille, formule…) affichent leur
             photo d'origine : avec une galerie modifiée dans le back-office, ils
             montraient l'ancienne photo. On retient la liste d'origine pour que
             chaque bouton montre la photo de même rang dans la nouvelle liste. */
          var origine = PG_IMGS.map(function (x) { return x && x.s; });
          if (typeof window.selectVariant === 'function' && !window.__vespraVarGalerie) {
            window.__vespraVarGalerie = true;
            var selOrig = window.selectVariant;
            window.selectVariant = function (btn, label, price, imgV) {
              var r = selOrig.apply(this, arguments);
              try {
                var k = -1;
                if (imgV) origine.forEach(function (s, i) { if (k < 0 && s && String(imgV).slice(-s.length) === s) k = i; });
                if (k >= 0 && PG_IMGS[k]) {
                  if (typeof pgShow === 'function') pgShow(k);
                  if (typeof _selectedVariant !== 'undefined' && _selectedVariant) _selectedVariant.img = PG_IMGS[k].s;
                }
              } catch (e3) {}
              return r;
            };
          }
          PG_IMGS.splice.apply(PG_IMGS, [0, PG_IMGS.length].concat(ph.filter(function (x) { return x && x.s; }).map(function (x) { return { s: x.s, a: x.a || 'Photo du produit' }; })));
          var vign = document.getElementById('prodThumbs');
          if (vign) vign.innerHTML = '';
          if (typeof window.pgThumbs === 'function' || typeof pgThumbs === 'function') { try { pgThumbs(); } catch (e1) {} }
          var princ = document.getElementById('prodMainImg');
          if (princ) { princ.removeAttribute('srcset'); princ.src = PG_IMGS[0].s; princ.alt = PG_IMGS[0].a + ' — Location Vespra Event'; }
          if (typeof pgShow === 'function') { try { pgShow(0); } catch (e2) {} }
          try { if (typeof _selectedVariant !== 'undefined' && _selectedVariant && origine[0] && _selectedVariant.img === origine[0]) _selectedVariant.img = PG_IMGS[0].s; } catch (e4) {}
        }
      } catch (e) { /* liste illisible : les photos d'origine restent */ }
    }

    /* petits textes sous les variantes */
    if (f.varsub) {
      var sousTextes = String(f.varsub).replace(/\\(['"])/g, '$1').split('|');
      var bv = document.querySelectorAll('.prod-vbtn');
      sousTextes.forEach(function (t, i) {
        t = t.trim();
        var sp = bv[i] && bv[i].querySelector('.prod-vbtn-sub');
        if (t && sp) sp.textContent = t;
      });
    }

    /* nom et texte des options */
    if (f.optlib) {
      try {
        var lib = JSON.parse(f.optlib);
        Object.keys(lib).forEach(function (champ) {
          var cb = document.getElementById(champ);
          var lab = cb && cb.closest('label');
          if (!lab) return;
          var fort = lab.querySelector('strong');
          if (lib[champ].nom && fort) fort.textContent = lib[champ].nom;
          if (lib[champ].desc != null) {
            var sp = fort && fort.parentNode && fort.parentNode.querySelector('br + span');
            if (sp) sp.textContent = lib[champ].desc;
          }
        });
      } catch (e) {}
    }
    /* photo propre à chaque variante, choisie dans le back-office */
    if (f.varimg) {
      try {
        var vimgs = JSON.parse(f.varimg);
        var vb = document.querySelectorAll('.prod-vbtn');
        (Array.isArray(vimgs) ? vimgs : []).forEach(function (src, i) {
          var b = vb[i];
          if (!src || !b) return;
          var oc = b.getAttribute('onclick');
          var srcL = window.VESPRA_IMG ? window.VESPRA_IMG(src, 1400) : src;
          if (oc) b.setAttribute('onclick', oc.replace(/(selectVariant\(this,\s*'[^']*',\s*[\d.]+)(?:,\s*'[^']*')?\)/, "$1,'" + String(srcL).replace(/'/g, '') + "')"));
          if (b.classList.contains('active')) {
            var mi = document.getElementById('prodMainImg');
            if (mi) { mi.removeAttribute('srcset'); mi.src = srcL; }
            try { if (typeof _selectedVariant !== 'undefined' && _selectedVariant) _selectedVariant.img = src; } catch (e5) {}
          }
        });
      } catch (e6) { /* liste illisible : les photos d'origine restent */ }
    }
    if (f.variantes) {
      var labels = String(f.variantes).replace(/\\(['"])/g, '$1').split('|');
      var btns = document.querySelectorAll('.prod-vbtn');
      labels.forEach(function (lab, i) {
        lab = lab.trim();
        var b = btns[i];
        if (!lab || !b) return;
        var n = b.querySelector('.prod-vbtn-name');
        if (n) n.textContent = lab;
        var oc = b.getAttribute('onclick');
        if (oc) b.setAttribute('onclick', oc.replace(/(selectVariant\(this,\s*')(?:[^']*)(')/, '$1' + lab.replace(/'/g, '') + '$2'));
      });
    }
  }

  /* cartes « À compléter avec » et « À partir de » : le prix suit celui de la fiche vers laquelle elles renvoient */
  function appliquerCartesLiees(prix) {
    [].slice.call(document.querySelectorAll('a.rel-card, a.sp-plus')).forEach(function (a) {
      var m = /(?:^|\/)([a-z0-9-]+\.html)(?:[?#]|$)/i.exec(a.getAttribute('href') || '');
      var zone = a.querySelector('.rel-price');
      if (!m || !zone) return;
      var entrees = REGISTRE.filter(function (e) { return e.pg === m[1] && !e.opt && e.ci; });
      if (!entrees.length) return;
      var v = Math.min.apply(null, entrees.map(function (e) { return prix[e.i] || e.p; }));
      var w = document.createTreeWalker(zone, NodeFilter.SHOW_TEXT), n, dernier = null;
      while ((n = w.nextNode())) if (/\d/.test(n.textContent)) dernier = n;
      if (dernier && v > 0) dernier.textContent = dernier.textContent.replace(/\d+(?=\s*(€|&nbsp;€|\u00a0€))/, String(v));
    });
  }

  function majPrixPrincipal(v) {
    var disp = document.getElementById('prodPriceDisplay');
    if (!disp) return;
    /* publié pour les fiches qui recalculent leur total avec des options :
       elles doivent repartir du prix corrigé, pas de celui écrit en dur */
    window.VESPRA_PRIX_BASE = v;
    var small = disp.querySelector('small');
    disp.innerHTML = v + ' €' + (small ? ' ' + small.outerHTML : '');
    corrigerDevis(v);
    /* si des options sont cochées, la fiche réaffiche son total */
    if (typeof window.majOptions === 'function') { try { window.majOptions(); } catch (err) {} }
  }

  /* Les fiches à prix unique écrivent le montant en dur dans leur
     fonction d'ajout au devis. Plutôt que de modifier chaque fiche, on
     intercepte l'ajout : si la ligne vient de cette fiche, elle repart
     avec le prix affiché. Les options cochées, elles, sont déjà
     comptées par la page et on ne touche qu'à l'écart. */
  var prixAffiche = null, dansAjout = false;
  function corrigerDevis(v) {
    var ancien = null;
    var e = REGISTRE.filter(function (x) { return surPage(x) && x.vi === -1 && !x.opt; })[0];
    if (!e) return;
    ancien = e.p;
    prixAffiche = v;
    if (window.__vespraPrixIntercepte) return;
    /* la fonction d'ajout au devis peut être (re)définie avant ou après ce script, dans un ordre qui varie :
       on se place sur la propriété elle-même, pour que toute définition soit enveloppée */
    window.__vespraPrixIntercepte = true;
    var enveloppe = function (vrai) {
      if (typeof vrai !== 'function' || vrai.__vespraEnveloppe) return vrai;
      var w = function (item) {
        /* une page peut envelopper elle-même la fonction : l'écart n'est ajouté qu'une fois par ajout */
        if (dansAjout) return vrai.apply(this, arguments);
        if (item && prixAffiche && typeof item.price === 'number' && ancien) {
          /* on décale du même montant : un supplément d'option reste compté */
          item.price = item.price - ancien + prixAffiche;
        }
        dansAjout = true;
        try { return vrai.apply(this, arguments); } finally { dansAjout = false; }
      };
      w.__vespraEnveloppe = true;
      return w;
    };
    var courante = enveloppe(window.addToCart);
    try {
      Object.defineProperty(window, 'addToCart', {
        configurable: true, enumerable: true,
        get: function () { return courante; },
        set: function (f) { courante = enveloppe(f); }
      });
    } catch (eP) { window.addToCart = courante; }
  }

  /* ── prix cités dans le texte des pages ──────────────────────────────
     Articles, pages de villes, FAQ, paragraphes des fiches : « le Pack
     Vespra va de 70 € à 150 € ». Chaque mention a été repérée à l'avance
     avec le texte qui la précède, ce qui permet de ne remplacer que le bon
     montant. Un montant dont le contexte ne correspond plus exactement
     n'est pas touché : mieux vaut un prix non mis à jour qu'un prix faux
     au mauvais endroit. */
  function normTexte(t) {
    /* même normalisation que celle qui a servi à établir le registre :
       accents décomposés puis tout caractère non ASCII retiré (tirets
       cadratins, symbole €…), minuscules, espaces réduits */
    return String(t).normalize('NFD').replace(/[^\x00-\x7F]/g, '')
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function appliquerMentions(prix) {
    var toutes = window.VESPRA_MENTIONS;
    if (!toutes) return;
    var entree = null;
    for (var i = 0; i < toutes.length; i++) if (toutes[i].pg === page) { entree = toutes[i]; break; }
    if (!entree) return;

    var aFaire = entree.m.filter(function (m) { return prix[m.id] && prix[m.id] !== m.v; });
    if (!aFaire.length) return;

    /* noeuds texte de la page, hors zones déjà gérées plus haut */
    var IGNORE = '.prod-vbtn, #prodPriceDisplay, .prod-price, .vm-info, #vmSelect, script, style';
    var noeuds = [];
    var it = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    var n;
    while ((n = it.nextNode())) {
      if (!n.nodeValue || n.nodeValue.indexOf('\u20AC') === -1) continue;
      if (n.parentElement && n.parentElement.closest && n.parentElement.closest(IGNORE)) continue;
      noeuds.push(n);
    }

    /* Deux passes : on repère d'abord TOUS les emplacements, puis on
       remplace. Sinon un montant déjà remplacé modifierait le texte qui
       sert à reconnaître le suivant. */
    var cibles = [];
    aFaire.forEach(function (m) {
      var motif = new RegExp('(^|[^\\d])' + m.v + '(\\s|\u00a0)*\u20AC');
      var trouves = [];
      noeuds.forEach(function (nd) {
        var t = nd.nodeValue;
        var res = motif.exec(t);
        if (!res) return;
        var pos = res.index + res[1].length;
        var avant = normTexte(t.slice(Math.max(0, pos - 34), pos)).slice(-24);
        if (avant !== m.s) return;
        trouves.push({ noeud: nd, pos: pos, longueur: res[0].length - res[1].length, prix: prix[m.id] });
      });
      /* un seul emplacement possible, sinon on s'abstient */
      if (trouves.length === 1) cibles.push(trouves[0]);
    });

    /* de la fin vers le début dans chaque nœud, pour que les positions
       déjà calculées restent valables */
    cibles.sort(function (a, b) { return b.pos - a.pos; });
    cibles.forEach(function (c) {
      var val = c.noeud.nodeValue;
      var morceau = val.slice(c.pos, c.pos + c.longueur).replace(/^\d+/, String(c.prix));
      c.noeud.nodeValue = val.slice(0, c.pos) + morceau + val.slice(c.pos + c.longueur);
    });
  }

  /* ── catalogue : tableau PRODUCTS (cartes, fenêtre produit, devis) ── */
  function appliquerCatalogue(prix, fiches, nouveaux) {
    var P = window.PRODUCTS;
    if (!P) return;
    var modifies = {};

    /* fiches modifiées : image, description, libellés de variante */
    Object.keys(fiches).forEach(function (id) {
      var f = fiches[id], prod = null;
      for (var k = 0; k < P.length; k++) if (P[k].id === id) { prod = P[k]; break; }
      if (!prod) return;
      var all = function (u, w) { return window.VESPRA_IMG ? window.VESPRA_IMG(u, w || 900) : u; };
      if (f.image) prod.img = all(f.image);
      if (f.imgcarte) prod.img = all(f.imgcarte);
      if (f.varimg && prod.variants) {
        try {
          (JSON.parse(f.varimg) || []).forEach(function (src, i) {
            if (src && prod.variants[i]) prod.variants[i].img = all(src);
          });
        } catch (e7) {}
      }
      if (f.description) prod.desc = f.description;
      if (f.titre) prod.name = String(f.titre).replace(/\\(['"])/g, '$1');
      if (f.variantes && prod.variants) {
        String(f.variantes).replace(/\\(['"])/g, '$1').split('|').forEach(function (lab, i) {
          lab = lab.trim();
          if (lab && prod.variants[i]) prod.variants[i].label = lab;
        });
      }
    });

    REGISTRE.forEach(function (e) {
      var np = prix[e.i];
      if (!np) return;
      /* la même taille peut figurer dans plusieurs produits (« cx ») */
      [[e.ci, e.cvi]].concat(e.cx || []).forEach(function (cible) {
        var prod = null;
        for (var k = 0; k < P.length; k++) if (P[k].id === cible[0]) { prod = P[k]; break; }
        if (!prod) return;
        if (cible[1] >= 0 && prod.variants && prod.variants[cible[1]]) {
          prod.variants[cible[1]].price = np;
          modifies[prod.id] = true;
        } else if (!(cible[1] >= 0)) {
          prod.price = np;
        }
        /* une taille sans variante dans le catalogue (ex. 6 canons) ne doit pas remplacer le « à partir de » du produit */
      });
    });

    /* « à partir de » sur la carte = variante la moins chère, recalculé
       uniquement pour les produits dont un prix a été modifié */
    P.forEach(function (prod) {
      if (!modifies[prod.id] || !prod.variants || !prod.variants.length) return;
      /* un produit qui a sa propre taille (« vdef ») affiche le prix de cette taille */
      prod.price = (typeof prod.vdef === 'number' && prod.variants[prod.vdef])
        ? prod.variants[prod.vdef].price
        : Math.min.apply(null, prod.variants.map(function (v) { return v.price; }));
    });

    /* produits entièrement nouveaux, créés depuis l'admin */
    var connus = {};
    P.forEach(function (p) { connus[p.id] = true; });
    nouveaux.forEach(function (it) {
      if (!it.nom || connus['admin-' + it.id]) return;
      P.push({
        id: 'admin-' + it.id,
        cat: it.categorie || 'Autre',
        name: it.nom,
        price: nombre(it.prix) || 0,
        desc: it.description || '',
        img: (window.VESPRA_IMG ? window.VESPRA_IMG(it.image || '', 900) : (it.image || '')),
        page: null,
      });
    });

    if (typeof applyFilters === 'function') applyFilters();
    else if (typeof renderGrid === 'function') renderGrid(P);
    /* la page d'accueil écoute ce signal pour mettre ses cartes à jour */
    try { window.dispatchEvent(new CustomEvent('vespra-produits-ready')); } catch (e) { /* sans effet */ }
  }
})();
