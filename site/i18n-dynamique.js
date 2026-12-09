/* ─────────────────────────────────────────────────────────────────────────────
   Textes dynamiques des pages traduites (/en/ /es/ /ar/) — Vespra Event

   Les pages traduites sont produites à partir des pages françaises : les textes écrits dans
   la page sont traduits à la génération. Mais une partie de ce que voit le visiteur est
   fabriquée par JavaScript APRÈS le chargement : fiches et cartes produits, catégories,
   boutons des fenêtres produit, devis (panier), messages (« Ajouté au devis »).

   Ce script traduit ces textes À L'AFFICHAGE UNIQUEMENT :
   • il ne modifie JAMAIS les données : le devis (localStorage), les noms de produits, les
     prix, les références et les envois de formulaire restent en français, comme sur le site
     français. Un devis créé depuis /en/ est identique à un devis créé depuis la version
     française ;
   • il ne touche à aucun montant : un texte n'est remplacé que s'il figure tel quel dans
     le dictionnaire (ou correspond à un modèle à trous {0}, {1} qui recopie les nombres) ;
   • texte absent du dictionnaire = texte français conservé (retour automatique au français) ;
   • sur une page française, ce script n'est pas chargé : aucun effet.

   Chargé par les pages traduites uniquement, après /i18n-dyn.<langue>.js qui définit
   window.VESPRA_DYN = { lang, textes: {français → traduction}, modeles: {modèle → traduction} }.
   ───────────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  var D = window.VESPRA_DYN;
  if (!D || !D.textes) return;
  var LANG = D.lang || document.documentElement.getAttribute('lang') || '';
  var ATTRS = ['alt', 'title', 'placeholder', 'aria-label'];
  var SAUTE = /^(SCRIPT|STYLE|TEXTAREA|CODE|PRE|NOSCRIPT|SVG|TITLE)$/;

  var norm = function (s) { return String(s).replace(/\u2019/g, "'").replace(/[\s\u00a0\u202f]+/g, ' ').trim(); };
  var textes = Object.create(null);
  Object.keys(D.textes).forEach(function (k) { var v = D.textes[k]; if (typeof v === 'string' && v.trim()) textes[norm(k)] = v; });

  /* modèles : « {0} — location Vespra Event » → « {0} — Vespra Event rental » */
  var modeles = [];
  var echap = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
  Object.keys(D.modeles || {}).forEach(function (cle) {
    var v = D.modeles[cle]; if (typeof v !== 'string' || !v.trim()) return;
    var k = norm(cle), nb = 0;
    var re = '^' + k.split(/(\{\d+\})/).map(function (m) {
      return /^\{\d+\}$/.test(m) ? (nb++, '(.+?)') : echap(m);
    }).join('') + '$';
    modeles.push({ re: new RegExp(re), sortie: v, longueur: k.length });
  });
  modeles.sort(function (a, b) { return b.longueur - a.longueur; });

  function unite(n) {
    var t = textes[n];
    if (t !== undefined) return t;
    for (var i = 0; i < modeles.length; i++) {
      var m = modeles[i].re.exec(n);
      if (!m) continue;
      /* un trou n'est accepté que s'il est un nombre ou un texte connu du dictionnaire :
         jamais de phrase à moitié traduite (« Voir le produit » ne correspond pas à « Voir {0} ») */
      var ok = true, trous = [];
      for (var k = 1; k < m.length; k++) {
        var piece = m[k];
        if (/^[\d\s.,\u00a0]+$/.test(piece)) trous.push(piece);
        else if (textes[norm(piece)] !== undefined) trous.push(textes[norm(piece)]);
        else { ok = false; break; }
      }
      if (ok) return modeles[i].sortie.replace(/\{(\d+)\}/g, function (_, j) { return trous[+j] === undefined ? '' : trous[+j]; });
    }
    return null;
  }

  /* libellés composés fabriqués par le site (« Photobooth — 400 tirages papier + Clé USB », « 4 canons — Bleu, Jaune ») :
     traduits seulement si CHAQUE morceau est connu, sinon laissés en français */
  function traduire(s) {
    var n = norm(s);
    if (!n) return null;
    var r = unite(n);
    if (r !== null) return r;
    if (!/ \+ | — |, /.test(n)) return null;
    var morceaux = n.split(/( \+ | — |, )/), sortie = '';
    for (var i = 0; i < morceaux.length; i++) {
      if (i % 2) { sortie += morceaux[i]; continue; }
      if (/^[\d\s.,\u00a0€]*$/.test(morceaux[i])) { sortie += morceaux[i]; continue; }
      var u = unite(morceaux[i]);
      if (u === null) return null;
      sortie += u;
    }
    return sortie;
  }

  function exclu(el) {
    for (var e = el; e && e.nodeType === 1; e = e.parentNode) {
      if (SAUTE.test(e.nodeName)) return true;
      if (e.getAttribute && (e.getAttribute('translate') === 'no' || e.hasAttribute('data-i18n-skip'))) return true;
    }
    return false;
  }

  function texte(noeud) {
    var v = noeud.nodeValue;
    if (noeud.__vt === v) return;                 /* déjà traduit, inchangé depuis */
    var p = noeud.parentNode;
    if (!p || exclu(p)) return;
    var t = traduire(v);
    if (t === null || t === v) return;
    var avant = /^\s*/.exec(v)[0], apres = /\s*$/.exec(v)[0];
    var sortie = avant + t + apres;
    noeud.__vf = v; noeud.__vt = sortie;
    /* l'original reste lisible pour les scripts qui comparent le texte affiché au nom du produit */
    if (p.childNodes.length === 1 && p.setAttribute) p.setAttribute('data-fr', norm(v));
    noeud.nodeValue = sortie;
  }

  function attributs(el) {
    if (el.nodeType !== 1 || exclu(el)) return;
    ATTRS.forEach(function (a) {
      var v = el.getAttribute(a);
      if (!v) return;
      var cle = '__va_' + a;
      if (el[cle] === v) return;
      var t = traduire(v);
      if (t === null || t === v) return;
      el[cle] = t; el.setAttribute(a, t);
    });
    if (el.nodeName === 'INPUT' && /^(submit|button)$/i.test(el.type || '') && !el.name) {   /* jamais un bouton dont la valeur est envoyée */
      var v = el.value, t = v && traduire(v);
      if (t && t !== v && el.__vv !== v) { el.__vv = t; el.value = t; }
    }
  }

  function parcourir(racine) {
    if (!racine) return;
    if (racine.nodeType === 3) { texte(racine); return; }
    if (racine.nodeType !== 1) return;
    if (exclu(racine)) return;
    attributs(racine);
    var w = document.createTreeWalker(racine, 5 /* éléments + textes */, null);
    var n;
    while ((n = w.nextNode())) { if (n.nodeType === 3) texte(n); else attributs(n); }
  }

  var obs = new MutationObserver(function (lot) {
    for (var i = 0; i < lot.length; i++) {
      var m = lot[i];
      if (m.type === 'childList') { for (var j = 0; j < m.addedNodes.length; j++) parcourir(m.addedNodes[j]); }
      else if (m.type === 'characterData') texte(m.target);
      else if (m.type === 'attributes') attributs(m.target);
    }
  });
  function demarrer() {
    obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    parcourir(document.documentElement);
  }
  demarrer();
  document.addEventListener('DOMContentLoaded', function () { parcourir(document.documentElement); });

  /* messages ouverts par le navigateur (alert, confirm, prompt) */
  ['alert', 'confirm', 'prompt'].forEach(function (nom) {
    var f = window[nom]; if (typeof f !== 'function') return;
    window[nom] = function (msg) { var t = typeof msg === 'string' ? traduire(msg) : null; var a = [].slice.call(arguments); if (t !== null) a[0] = t; return f.apply(window, a); };
  });

  window.VESPRA_I18N = { lang: LANG, traduire: function (s) { var t = traduire(s); return t === null ? String(s) : t; } };
})();
