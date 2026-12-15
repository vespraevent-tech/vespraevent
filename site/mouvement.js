/* Mouvement discret du site : apparition en douceur des sections au défilement + survol propre.
   Règles de sécurité (aucun contenu ne doit rester caché) :
   - rien ne change sans JavaScript, ni si le visiteur a réduit les animations ;
   - seules les sections situées SOUS la première vue, déjà affichées et assez hautes, sont concernées ;
   - un contrôle de secours (toutes les 700 ms) révèle tout élément qui est à l'écran ou au-dessus ;
   - tout est révélé à l'impression, au changement de lien d'ancre, et au bout de 12 s sans défilement ;
   - une fois révélée, la section retrouve exactement son état d'origine (classes et styles retirés). */
(function () {
  'use strict';
  try {
    if (window.__vespraMouvement) return;
    window.__vespraMouvement = true;

    /* Survol : léger relief sur les éléments qui n'en avaient pas (souris uniquement, jamais au toucher). */
    /* Boutons des en-têtes (bannières du haut de page) : plus fins et plus discrets, haut de gamme. */
    var cssBtn = 'html body #hero .hs-btn{height:32px!important;padding:0 16px!important}' +
      'html body .v-hero .v-btn{padding:10px 20px!important;font-size:12px!important;font-weight:600!important}' +
      'html body .ev-hero .ev-cta,html body .ev-hero .ev-cta2,html body .ev-hero .ev-cta3{padding:10px 22px!important;font-size:13px!important;font-weight:600!important;border-width:1.5px!important}' +
      'html body .ev-hero .ev-btns{gap:10px!important}';
    var css = '@media (hover:hover) and (pointer:fine){' +
      '.featured-card,.hero-cta{transition:transform .25s ease,box-shadow .25s ease}' +
      '.featured-card:hover{transform:translateY(-3px);box-shadow:0 10px 28px rgba(0,0,0,.12)}' +
      '.hero-cta:hover{transform:translateY(-1px)}}' +
      '@media (prefers-reduced-motion:no-preference){' +
      '.mv-pre{opacity:0;transform:translateY(30px)}' +
      '.mv-go{opacity:1;transform:none;transition:opacity .85s cubic-bezier(.2,.7,.2,1),transform .85s cubic-bezier(.2,.7,.2,1)}}';
    var st = document.createElement('style');
    st.id = 'mouvement-css';
    st.textContent = cssBtn + css;
    document.head.appendChild(st);

    var reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduit || !('IntersectionObserver' in window)) return;

    /* Sections concernées : contenu statique, jamais le catalogue filtrable, les onglets ni les carrousels. */
    var SEL = '.prod-reviews,.prod-article,.art-cta,.voir-aussi,.art-card,.reviews,.faq,.trust,.evs,' +
      '.cta-engage,.contact-section,.fin-rdv,.newsletter,.rf,.cat-presta,.blog-main,' +
      '.v-sec,.ev-sec,.pp-sec,.bests,.cta-section,.reco-section,.reco-partenaire,.zones-section,.tarifs-section,.rdv,.pr,.nf,.why,.prods-section';
    /* Éléments qui apparaissent un par un (cartes, questions, titres) quand une section en contient plusieurs. */
    var ITEM = '';  /* mode « éléments un par un » désactivé : il laissait des cartes invisibles sur mobile */
    var TITRES = '.sec-tag,.sec-h,.cta-tag,.evs-head,.prod-reviews-inner>h2';
    var attente = [];
    var obs = null;

    function reveler(el, delai) {
      if (!el || el.__mvOk) return;
      el.__mvOk = true;
      if (delai) el.style.transitionDelay = delai + 'ms';
      if (obs) { try { obs.unobserve(el); } catch (e) {} }
      var i = attente.indexOf(el);
      if (i > -1) attente.splice(i, 1);
      el.classList.add('mv-go');
      var fin = function () {
        el.classList.remove('mv-pre', 'mv-go');
        el.style.transitionDelay = '';
        el.removeEventListener('transitionend', fin);
      };
      el.addEventListener('transitionend', fin);
      setTimeout(fin, 2200); /* au cas où la transition ne se termine pas */
    }
    function toutReveler() {
      attente.slice().forEach(reveler);
    }

    function preparer() {
      var vh = window.innerHeight || document.documentElement.clientHeight;
      var cible = (location.hash && location.hash.length > 1) ? location.hash : '';
      var liste = document.querySelectorAll(SEL);
      for (var i = 0; i < liste.length; i++) {
        var el = liste[i];
        if (el.__mvOk || el.__mvVu) continue;
        el.__mvVu = true;
        if (el.hidden || el.offsetParent === null) continue;          /* masquée : on n'y touche pas */
        var r = el.getBoundingClientRect();
        if (r.height < 40 || r.width < 120) continue;                 /* trop petite : ignorée */
        if (r.top < vh + 80) continue;                                /* déjà à l'écran : jamais cachée */
        if (cible) {
          try { if (el.matches(cible) || el.querySelector(cible)) continue; } catch (e) {}
        }
        if (el.querySelector('input:focus,textarea:focus,select:focus')) continue;
        var items = ITEM ? el.querySelectorAll(ITEM) : [];
        var unites = [el];
        if (items.length >= 2) {
          unites = [];
          var tit = el.querySelectorAll(TITRES);
          for (var t = 0; t < tit.length; t++) unites.push(tit[t]);
          for (var q = 0; q < items.length; q++) unites.push(items[q]);
        }
        for (var u = 0; u < unites.length; u++) {
          var un = unites[u];
          if (un.__mvOk || un.classList.contains('mv-pre')) continue;
          var ru = un.getBoundingClientRect();
          if (ru.top < vh + 80 || ru.height < 8) continue;
          un.classList.add('mv-pre');
          attente.push(un);
          obs.observe(un);
        }
      }
    }

    obs = new IntersectionObserver(function (items) {
      var n = 0;
      items.forEach(function (it) {
        if (it.isIntersecting || it.boundingClientRect.top < 0) { reveler(it.target, Math.min(n, 5) * 110); n++; }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.01 });

    /* Contrôle de secours : tout élément à l'écran ou déjà dépassé est révélé. */
    function secours() {
      var vh = window.innerHeight || document.documentElement.clientHeight;
      attente.slice().forEach(function (el) {
        var r = el.getBoundingClientRect();
        if (r.top < vh * 0.98 || r.bottom < 0 || (r.height === 0 && r.width === 0)) reveler(el);
      });
    }
    var tic = setInterval(secours, 700);

    function demarrer() {
      preparer();
      /* le contenu dynamique (avis, listes) peut arriver plus tard : on réessaie */
      setTimeout(preparer, 1500);
      setTimeout(preparer, 4000);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
    else demarrer();

    window.addEventListener('hashchange', toutReveler);
    window.addEventListener('beforeprint', toutReveler);
    window.addEventListener('pagehide', toutReveler);
    document.addEventListener('visibilitychange', function () { if (document.hidden) toutReveler(); });
    /* pas de défilement ni d'interaction pendant 12 s : on montre tout (lecteurs d'écran, captures, robots) */
    setTimeout(function () { if (!window.__mvScroll) toutReveler(); }, 12000);
    window.addEventListener('scroll', function () { window.__mvScroll = true; }, { passive: true, once: true });
    window.addEventListener('keydown', function () { window.__mvScroll = true; }, { once: true });
    window.addEventListener('beforeunload', function () { clearInterval(tic); });
  } catch (e) {
    /* en cas de souci, on ne cache jamais rien */
    try {
      var c = document.querySelectorAll('.mv-pre');
      for (var k = 0; k < c.length; k++) { c[k].classList.remove('mv-pre'); }
    } catch (e2) {}
  }
})();
