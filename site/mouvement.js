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
    var css = '@media (hover:hover) and (pointer:fine){' +
      '.featured-card,.hero-cta{transition:transform .25s ease,box-shadow .25s ease}' +
      '.featured-card:hover{transform:translateY(-3px);box-shadow:0 10px 28px rgba(0,0,0,.12)}' +
      '.hero-cta:hover{transform:translateY(-1px)}}' +
      '@media (prefers-reduced-motion:no-preference){' +
      '.mv-pre{opacity:0;transform:translateY(14px)}' +
      '.mv-go{opacity:1;transform:none;transition:opacity .55s ease,transform .55s ease}}';
    var st = document.createElement('style');
    st.id = 'mouvement-css';
    st.textContent = css;
    document.head.appendChild(st);

    var reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduit || !('IntersectionObserver' in window)) return;

    /* Sections concernées : contenu statique, jamais le catalogue filtrable, les onglets ni les carrousels. */
    var SEL = '.related,.prod-reviews,.prod-article,.art-cta,.voir-aussi,.art-card,.reviews,.faq,.trust,.evs,' +
      '.cta-engage,.contact-section,.fin-rdv,.newsletter,.rf,.cat-presta,.blog-main';
    var attente = [];
    var obs = null;

    function reveler(el) {
      if (!el || el.__mvOk) return;
      el.__mvOk = true;
      if (obs) { try { obs.unobserve(el); } catch (e) {} }
      var i = attente.indexOf(el);
      if (i > -1) attente.splice(i, 1);
      el.classList.add('mv-go');
      var fin = function () {
        el.classList.remove('mv-pre', 'mv-go');
        el.removeEventListener('transitionend', fin);
      };
      el.addEventListener('transitionend', fin);
      setTimeout(fin, 900); /* au cas où la transition ne se termine pas */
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
        el.classList.add('mv-pre');
        attente.push(el);
        obs.observe(el);
      }
    }

    obs = new IntersectionObserver(function (items) {
      items.forEach(function (it) { if (it.isIntersecting || it.boundingClientRect.top < 0) reveler(it.target); });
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
