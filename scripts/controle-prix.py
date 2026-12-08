#!/usr/bin/env python3
"""Contrôle de cohérence des prix de location.

Référence : site/prix-registre.js (catalogue, fiches, devis).
Le script lit toutes les pages du site (HTML, llms.txt, JS de contenu) et signale
tout prix cité juste après le nom d'un produit qui ne figure pas dans le registre
pour CE produit (« dès X € », « NOM — X € », « NOM (X €) », « de A à B € »,
cartes « Matériel associé », données Google JSON-LD).

À lancer avant chaque publication :  python3 scripts/controle-prix.py
Code de sortie 1 s'il reste des écarts (utilisable comme garde-fou).
Ajouter un produit : il est repris automatiquement du registre ; pour un nom
d'usage différent, compléter ALIAS ci-dessous.
"""
import glob, html, json, os, re, subprocess, sys, unicodedata

RACINE = os.environ.get('VESPRA_RACINE') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'site')

# nom d'usage dans les textes -> nom du produit dans le registre
ALIAS = {
    'pack vespra': 'Pack Vespra',
    'pack ambiance': 'Pack Ambiance',
    'sono pack': 'Sonorisation',
    'pack sono': 'Sonorisation',
    'sonorisation': 'Sonorisation',
    'machines? à étincelles froides': 'Machine à étincelles froides',
    'étincelles froides': 'Machine à étincelles froides',
    'fumée lourde': 'Machine à fumée lourde effet nuage',
    'feux? d.artifice de jour': "Feux d'artifice de jour",
    'canons? à poudre': "Feux d'artifice de jour",
    'barnum': 'Barnums',
    'tente étoile': 'Tente étoile',
    'châteaux? gonflables?': 'Château gonflable',
    'photobooth': 'Photobooth',
    'vidéobooth': 'Vidéobooth',
    'premium': 'Vidéobooth',
    'standard': 'Vidéobooth',
    'livre d.or audio': "Livre d'or audio",
    'cabine téléphonique': 'Cabine téléphonique',
    'boîte de nuit gonflable': 'Boîte de nuit gonflable',
    'boule à facettes': 'Boule à facettes',
    'spots? led': 'Spot LED sur batterie',
    'mange-debout': 'Mange-debout sans housse',
    'brasero': 'Brasero',
    'buvette': 'Buvette 4 comptoirs',
    'baby-foot': 'Baby-foot',
    'caisson de basse': 'Caisson de basse',
    'guirlandes? lumineuses?': 'Guirlande lumineuse',
    'karaoké': 'Pack karaoké',
    'pop-?corn': 'Machine à Pop Corn',
    'vidéoprojecteur': 'Vidéoprojecteur',
    'fontaine à cocktail': 'Fontaine à cocktail',
    'panneau de bienvenue': 'Panneau de bienvenue',
    'chauffage pyramide': 'Chauffage pyramide à gaz',
    'chauffage parasol': 'Chauffage parasol à gaz',
}
# prix qu'on tolère toujours (options, suppléments, livraison, lestage…) : à compléter au besoin
TOUJOURS_OK = {5, 20, 25, 45, 40}  # couleur premium, cadre, déguisements, lestage…


def norm(s):
    return unicodedata.normalize('NFC', s).lower()


def charger_registre():
    js = os.path.join(RACINE, 'prix-registre.js')
    code = "global.window={};require(%s);console.log(JSON.stringify(window.VESPRA_PRIX_REGISTRE))" % json.dumps(js)
    sortie = subprocess.run(['node', '-e', code], capture_output=True, text=True, check=True).stdout
    return json.loads(sortie)


def prix_par_produit(reg):
    d = {}
    for x in reg:
        if x.get('p') is None:
            continue
        d.setdefault(x['n'], set()).add(float(x['p']))
    # nom du registre -> aussi les noms qui commencent pareil (ex. « Château gonflable … »)
    return d


def prix_autorises(nom_registre, par_produit):
    ok = set(par_produit.get(nom_registre, set()))
    for n, p in par_produit.items():
        if n.startswith(nom_registre):
            ok |= p
    return ok


META = re.compile(r'<meta[^>]+(?:name|property)="(?:description|og:title|og:description|twitter:title|twitter:description)"[^>]*content="([^"]*)"', re.I)
TITRE = re.compile(r'<title>(.*?)</title>', re.S | re.I)


def balises_head(chemin):
    """<title> et méta-descriptions (ce que Google affiche sous le titre)."""
    t = open(chemin, encoding='utf-8', errors='ignore').read()
    r = [m.group(1) for m in TITRE.finditer(t)] + [m.group(1) for m in META.finditer(t)]
    return [html.unescape(x).replace('\u00a0', ' ') for x in r]


def texte_page(chemin):
    t = open(chemin, encoding='utf-8', errors='ignore').read()
    if chemin.endswith('.html'):
        t = ' '.join(balises_head(chemin)) + ' ' + t
        t = re.sub(r'<(script|style)(?![^>]*ld\+json)[^>]*>.*?</\1>', ' ', t, flags=re.S)
        t = re.sub(r'<[^>]+>', ' ', t)
    t = html.unescape(t).replace(' ', ' ')
    return re.sub(r'\s+', ' ', t)


NB = r'(\d{1,4}(?:[.,]\d{1,2})?)\s?(?:€|euros?)'


def main():
    reg = charger_registre()
    par = prix_par_produit(reg)
    par_base = prix_par_produit([x for x in reg if not x.get('opt')])
    regles = []
    for alias, nom in ALIAS.items():
        regles.append((re.compile(r'(?<![\wé])(' + alias + r')', re.I), nom, alias))
    fichiers = sorted(glob.glob(os.path.join(RACINE, '*.html')) +
                      [os.path.join(RACINE, f) for f in ('llms.txt', 'blog-registre.js', 'accueil-sections.js')
                       if os.path.exists(os.path.join(RACINE, f))])
    problemes = []
    for f in fichiers:
        if os.path.basename(f) in ('modele-produit.html',):
            continue
        t = texte_page(f).replace('Photobooth et Vidéobooth','Catégorie').replace('Photobooth et vidéobooth','Catégorie')
        for rx, nom, alias in regles:
            ok = prix_autorises(nom, par)
            if not ok:
                continue
            for m in rx.finditer(t):
                suite = t[m.end(): m.end() + 40]
                # le prix doit suivre immédiatement le nom : « NOM 60 € », « NOM — 60 € », « NOM (dès 60 €) »,
                # « NOM seul : 60 € », « NOM à partir de 60 € »
                p = re.match(r"\s{0,2}((?:\d+\s*[×x]\s*\d+\s*m\s*)?)(?:seul[es]?\s*)?(?:[(:—–-]\s*)?(?:((?:dès|à partir de|de))\s+)?" + NB, suite, re.I)
                if not p:
                    continue
                avant = t[max(0, m.start() - 14): m.start()].lower()
                if re.search(r'(coin|sous le|sous un|sous une|avec|près du|près de|pour le|pour la|\+|\d) $', avant):
                    continue
                v = float(p.group(3).replace(',', '.'))
                mot = (p.group(2) or '').lower()
                if p.group(1):
                    mot = ''  # prix d'une taille précise : doit simplement exister au registre
                if mot in ('dès', 'à partir de'):
                    base = prix_autorises(nom, par_base)
                    if base and v != min(base):
                        problemes.append((os.path.basename(f), nom + ' (« ' + mot + ' » ≠ prix minimal)', v, [min(base)], t[max(0, m.start() - 30): m.end() + 55]))
                    continue
                if v in ok or v in TOUJOURS_OK:
                    continue
                problemes.append((os.path.basename(f), nom, v, sorted(ok), t[max(0, m.start() - 30): m.end() + 55]))
    # listes de produits intégrées aux pages (catalogue, accueil, villes, popup) : {id:'p35', … price:50}
    mini = {}
    for x in reg:
        if x.get('ci') and x.get('p') is not None and not x.get('opt'):
            mini.setdefault(x['ci'], []).append(float(x['p']))
    vus_listes = set()
    for f in sorted(glob.glob(os.path.join(RACINE, '*.html')) + glob.glob(os.path.join(RACINE, '*.js'))):
        for ligne in open(f, encoding='utf-8', errors='ignore').read().split('\n'):
            for m in re.finditer(r'\{\s*"?id"?\s*:\s*["\'](p\d+[a-z]?)["\'][^\n]*?\bprice"?\s*:\s*(\d+(?:\.\d+)?)', ligne):
                pid, v = m.group(1), float(m.group(2))
                if pid in mini and v not in mini[pid] and 'options' not in m.group(0):
                    cle = (os.path.basename(f), pid, v)
                    if cle not in vus_listes:
                        vus_listes.add(cle)
                        problemes.append((os.path.basename(f), 'liste de produits intégrée (%s)' % pid, v, sorted(set(mini[pid])), m.group(0)[:60]))
    # prix sans symbole € dans les titres et méta-descriptions (ex. « dès 190 | Vespra Event »)
    for f in sorted(glob.glob(os.path.join(RACINE, '*.html'))):
        for x in balises_head(f):
            for m in re.finditer(r'(?:dès|à partir de)\s+(\d{1,4})(?!\s?(?:€|euros?|\d|h\b|km|m\b|pers|personnes|invités|produits?))', x, re.I):
                problemes.append((os.path.basename(f), 'titre/méta : signe € manquant', float(m.group(1)), [], x[max(0, m.start() - 30): m.end() + 30]))
    # cartes « Matériel associé » (rel-title / rel-price)
    for f in sorted(glob.glob(os.path.join(RACINE, '*.html'))):
        if os.path.basename(f) == 'modele-produit.html':
            continue
        h = open(f, encoding='utf-8', errors='ignore').read()
        for m in re.finditer(r'class="rel-title">([^<]+)</div>.*?class="rel-price">(?:<span class="rel-from">([^<]*)</span>)?\s*([^<]*)</div>', h, re.S):
            titre = html.unescape(m.group(1)).strip()
            pm = re.search(r'(\d+(?:[.,]\d+)?)', m.group(3) or '')
            if not pm:
                continue
            v = float(pm.group(1).replace(',', '.'))
            cible = None
            for n in par:
                if norm(n) == norm(titre):
                    cible = n
                    break
            if not cible:
                for alias, nom in ALIAS.items():
                    if re.fullmatch(alias, titre.strip(), re.I):
                        cible = nom
                        break
            if not cible:
                for alias, nom in ALIAS.items():
                    if re.match(alias, titre.strip(), re.I):
                        cible = nom
                        break
            if not cible:
                continue
            ok = prix_autorises(cible, par)
            # « À partir de » : doit être le prix minimal
            if m.group(2) and 'partir' in m.group(2).lower():
                base = prix_autorises(cible, par_base)
                attendu = min(base) if base else None
                if attendu is not None and v != attendu:
                    problemes.append((os.path.basename(f), titre + ' (carte « à partir de »)', v, [attendu], titre))
            elif v not in ok:
                problemes.append((os.path.basename(f), titre + ' (carte)', v, sorted(ok), titre))
    # cartes d'articles : <span>NOM<small>…</small></span><b>dès X €</b>
    for f in sorted(glob.glob(os.path.join(RACINE, 'article-*.html'))):
        h = open(f, encoding='utf-8', errors='ignore').read()
        for m in re.finditer(r'<span>([^<]{3,60})<small>[^<]*</small></span><b>([^<]*)</b>', h):
            titre = html.unescape(m.group(1)).strip()
            pm = re.search(r'(\d+(?:[.,]\d+)?)', m.group(2))
            if not pm:
                continue
            v = float(pm.group(1).replace(',', '.'))
            cible = next((n for n in par if norm(n) == norm(titre)), None) or \
                next((nom for alias, nom in ALIAS.items() if re.match(alias, titre, re.I)), None)
            if not cible:
                continue
            base = prix_autorises(cible, par_base)
            if 'dès' in m.group(2).lower() or 'partir' in m.group(2).lower():
                if base and v != min(base):
                    problemes.append((os.path.basename(f), titre + ' (carte article « dès »)', v, [min(base)], titre))
            elif v not in prix_autorises(cible, par):
                problemes.append((os.path.basename(f), titre + ' (carte article)', v, sorted(prix_autorises(cible, par)), titre))
    # données Google : price / lowPrice dans les fiches produit
    for f in sorted(glob.glob(os.path.join(RACINE, 'produit-*.html'))):
        h = open(f, encoding='utf-8', errors='ignore').read()
        base = os.path.basename(f)
        items = [x for x in reg if x.get('pg') == base and x.get('p') is not None and not x.get('opt')]
        if not items:
            continue
        ok = {float(x['p']) for x in items}
        for m in re.finditer(r'"(?:price|lowPrice|highPrice)"\s*:\s*"?(\d+(?:\.\d+)?)"?', h):
            if float(m.group(1)) not in ok:
                problemes.append((base, 'JSON-LD Google', float(m.group(1)), sorted(ok), m.group(0)))
    if not problemes:
        print('Prix cohérents avec le registre (%d produits, %d pages).' % (len(par), len(fichiers)))
        return 0
    print('%d écart(s) entre les pages et prix-registre.js :\n' % len(problemes))
    vus = set()
    for page, nom, v, ok, ctx in problemes:
        cle = (page, nom, v, ctx)
        if cle in vus:
            continue
        vus.add(cle)
        print('- %s — %s : %g € cité, registre : %s\n    « …%s… »' % (page, nom, v, ', '.join('%g' % x for x in ok), ctx))
    return 1


if __name__ == '__main__':
    sys.exit(main())
