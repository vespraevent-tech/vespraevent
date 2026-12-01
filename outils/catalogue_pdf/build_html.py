#!/usr/bin/env python3
"""Étape 2 : fabrique catalogue.html (mise en page A4) à partir des données relevées par dump_live.js.
Source de vérité : le catalogue EN LIGNE (prix du back-office compris). Rien n'est écrit à la main, sauf les notes de fin de catégorie
et la page « Nos prestataires ». Usage : python3 build_html.py"""
import json, html, re, os
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'donnees')
L = lambda n: json.load(open(os.path.join(D, n), encoding='utf-8'))
prod, site, reg, meta = L('live-products.json'), L('site.json'), L('registre.json'), L('meta.json')
# titres affichés avec la puissance (affichage seul : les noms internes ne changent pas)
TITRES = {'p21': 'Machine à fumée 400 W', 'p58': 'Machine à fumée puissante M-Fog 1500 W',
          'p40': 'Machine à fumée lourde effet brouillard 2000 W', 'p41': 'Machine à fumée lourde effet nuage 2500 W'}
for _p in prod:
    if _p.get('id') in TITRES: _p['name'] = TITRES[_p['id']]
ANC, DESC, LIB = meta['CAT_ANCIENNES'], meta['DESC'], meta['LIB_CAT']
norm = lambda c: ANC.get(c, c)
esc = lambda s: html.escape(str(s), quote=False)
NB = ' '
def eur(n):
    n = float(n); s = str(int(n)) if n == int(n) else str(n).replace('.', ',')
    return f'{s}{NB}€'
# prix du back-office par identifiant du registre
ov = {x['id']: float(x['prix']) for x in site.get('produits', []) if x.get('type') == 'prix'}
final = lambda e: ov.get(e['i'], e['p'])
P = {p['id']: p for p in prod}

# ── catégories : ordre et noms du back-office, noms normalisés comme sur le site ──
cfg = sorted(site.get('categoriesCatalogue', []), key=lambda c: c.get('ordre', 0))
ordre_cats, listes = [], {}
for c in cfg:
    n = norm(c['nom'])
    if n not in ordre_cats: ordre_cats.append(n)
    listes.setdefault(n, [])
    for i in c.get('produits', []):
        if str(i) not in listes[n]: listes[n].append(str(i))
for n in DESC:
    if n not in ordre_cats: ordre_cats.append(n)
# une fiche ne figure qu'une fois : dans sa catégorie d'origine si le back-office l'y laisse, sinon la première autre que « Animations »
BASE_HOME = {}
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../tools/products.json'), encoding='utf-8').read()
for p in json.loads(src): BASE_HOME[p['id']] = norm((p.get('cats') or [p.get('cat')])[0])
def home(p):
    cats = [norm(c) for c in (p.get('cats') or [])]
    if not cats: return BASE_HOME.get(p['id'])
    h = BASE_HOME.get(p['id'])
    if h in cats: return h
    autres = [c for c in cats if c != 'Animations']
    return autres[0] if autres else cats[0]
par_cat = {n: [] for n in ordre_cats}
for p in prod:
    h = home(p)
    if h in par_cat: par_cat[h].append(p)
for n in ordre_cats:     # ordre choisi dans le back-office
    pos = {i: k for k, i in enumerate(listes.get(n, []))}
    par_cat[n].sort(key=lambda p: pos.get(str(p['id']), 999))

# ── cartes ──
FAM = {'p4': 'Barnum', 'p44': 'Barnum', 'p36': 'Barnum', 'p37': 'Barnum', 'p38': 'Tente étoile', 'p39': 'Tente étoile', 'p6': 'Tente étoile'}
UNITE = {'p43': "l'unité, le week-end", 'p45': "l'unité, le week-end", 'p49': "l'événement", 'p50': 'les 5 heures', 'p51': 'les 5 heures'}
clean = lambda s: re.sub(r'\s*\(\+\s*\d+\s*€\)\s*', '', s or '').strip()
def pills_options(p):
    out = []
    for o in (p.get('options') or []):
        lab = clean(o.get('label') or '')
        if not lab: continue
        pr = o.get('price')
        if pr is None: out.append(f'Option : {lab} (sur devis)')
        elif float(pr) > 0: out.append(f'Option : {lab} {eur(pr)}')
        else: out.append(f'Option : {lab} (offert)')
    return out
def pill_max(p):
    if p.get('qteMax') and int(p['qteMax']) <= 20: return f"{p['qteMax']} {p.get('qteNom') or 'exemplaires'} maximum"
    return None
def variantes(p):
    """liste (libellé, prix) en tenant compte des prix du back-office ; p22 n'a pas de variantes dans le catalogue : on les lit dans le registre"""
    v = [(x.get('label') or '', x.get('price')) for x in (p.get('variants') or []) if x.get('price') is not None]
    if p['id'] == 'p22':
        v = [(e['v'], final(e)) for e in reg if e.get('ci') == 'p22' and not e.get('opt')]
    if len(v) == 1 and float(v[0][1]) == float(p['price']): return []
    return v
cartes = []   # (catégorie)->liste de dicts
def fusion(labs):
    labs = list(dict.fromkeys(labs))
    if len(labs) < 2: return labs[0] if labs else ''
    parts = [l.split(' · ') for l in labs]
    if all(len(x) == 2 for x in parts) and len({x[0] for x in parts}) == 1:
        return parts[0][0] + ' · ' + ' ou '.join(x[1] for x in parts)
    return ' / '.join(labs)
def groupes(v):
    g = {}
    for lab, pr in v: g.setdefault(float(pr), []).append(clean(lab))
    return g
def cartes_produit(p, deja):
    out = []
    pills = pills_options(p); pm = pill_max(p)
    base_unit = UNITE.get(p['id'], 'le week-end')
    desc = p.get('desc') or ''
    if p.get('devis') or float(p.get('price') or 0) == 0 and p.get('devis'):
        out.append(dict(nom=p['name'], desc=desc, prix='Sur devis', unite='', pills=[pm] if pm else []))
        return out
    v = variantes(p)
    if p['id'] in FAM:
        fam = FAM[p['id']]
        if fam in deja: return []
        deja.add(fam)
        for lab, pr in v:
            a, _, b = clean(lab).partition(' — ')
            out.append(dict(nom=f'{fam} {a}', desc=b[:1].upper() + b[1:] if b else '', prix=eur(pr), unite=base_unit, pills=[]))
        out[0]['pills'] = pills[:0]
        return out
    if not v:
        out.append(dict(nom=p['name'], desc=desc, prix=eur(p['price']), unite=base_unit, pills=([pm] if pm else []) + pills))
        return out
    g = groupes(v)
    if p['id'] == 'p31':
        g = {pr: labs for pr, labs in g.items() if any(l.lower().startswith('décor seul') for l in labs)}
    prem = True
    for pr, labs in g.items():
        lab = fusion(labs)
        extra = []
        if p['id'] == 'p31':
            nom = p['name']; extra = ['Blanche ou rouge', 'Avec livre d\'or audio : 115 €', 'Avec vidéobooth : 290 €']
        else:
            nom = lab if lab.lower().startswith(p['name'].lower()[:12]) else f"{p['name']} — {lab[:1].lower() + lab[1:] if lab[:1].isupper() and not lab[:2].isupper() else lab}"
        c = dict(nom=nom, desc=desc if prem else '', prix=eur(pr), unite=base_unit, pills=[])
        if prem: c['pills'] = extra + ([pm] if pm else []) + pills
        out.append(c); prem = False
    return out

# ── notes de fin de catégorie ──
LIV = "Livraison : possible partout, quelle que soit la distance — livraison et installation payantes, sur devis."
LIV_VITRE = "Livraison et installation offertes à Vitré, sauf barnums, tentes étoile, structures gonflables et cabine téléphonique (sur devis)."
COMMUN = ["Le retour du matériel est à la charge du client.", "Caution : demandée, non encaissée.", "Paiement : carte bancaire, espèces ou virement."]
NOTES = {
 'Photobooth et Vidéobooth': ["<b>Accessoires fournis :</b> borne tactile, imprimante professionnelle, structure de la borne, accessoires de pose selon formule. Vidéobooth : écran tactile, caméra et micro ; vidéos envoyées à l'invité par e-mail ou QR code, et téléchargeables ; cabine comprise en Premium.",
   "<b>Panneau de bienvenue :</b> socle, pompe, circuit d'eau, deux jardinières fleuries, texte appliqué sur la vitre. À prévoir : une prise 220 V, un sol plat, trois semaines entre la commande et la date.", "<b>Cabine :</b> livraison et montage obligatoires, sur devis selon la distance."],
 'Voitures de collection': ["<b>Inclus :</b> chauffeur, 5 heures, 150 km, carburant et assurance.", "<b>Kilomètre supplémentaire :</b> selon la voiture, voir la fiche."],
 'Son, lumière et vidéo': ["<b>Pack Vespra :</b> sonorisation + jeux de lumières + machine à fumée, câblage complet et pieds/supports.", "<b>Accessoires fournis :</b> câblage, pieds/supports, micro et trépied selon pack."],
 'Effets spéciaux et artifices': ["<b>Feux d'artifice de jour :</b> couleurs au choix (rose, bleu, blanc, rouge) sans supplément ; jaune, orange, vert et violet en option. Poudre biodégradable qui ne tache pas, sans flamme ni détonation.", "<b>Étincelles froides :</b> machines professionnelles autorisées en intérieur comme en extérieur, sous réserve du règlement du lieu."],
 'Mobilier, réception et barnums': ["<b>Options barnums et tentes :</b> installation et démontage (sur devis), sacs de lestage, éclairage néon, guirlandes lumineuses.", "<b>Accessoires fournis :</b> structure complète (hors éclairage, sol et mobilier intérieur)."],
 'Restauration': ["<b>Accessoires fournis :</b> grille de cuisson, plateau bois périphérique (brasero). <b>Non fourni :</b> bois de chauffe (à la charge du locataire).", "<b>Fontaine à cocktail :</b> 3 exemplaires maximum par événement."],
 'Chauffage et ventilation': ["<b>À savoir :</b> le chauffage à gaz (pyramide, parasol) s'utilise en extérieur uniquement, jamais sous une tente ou un barnum. Pour chauffer une tente : chauffage fioul avec gaine, installé à l'extérieur."],
 'Châteaux gonflables': ["<b>Fournie :</b> soufflerie."],
 'Jeux en bois': ["Règles du jeu fournies, accessoires inclus. Convient à tous les âges dès 6 ans."],
}
INTRO = dict(DESC)
INTRO['Animations'] = "Karaoké, pop-corn et boîte de nuit gonflable : de quoi faire monter l'ambiance. Retrouvez aussi les châteaux gonflables, les jeux en bois, le photobooth et le Vidéobooth dans leurs rubriques."
INTRO['Châteaux gonflables'] = "Des structures gonflables pour que les enfants aient leur espace : du mini château pour un jardin au grand château pour la fête d'anniversaire."
PRESTA = [
 dict(nom='Serveuse privée : Candice', desc="Service du vin d'honneur, du cocktail et du repas ; mise en place et rangement du bar et du buffet ; accueil et service des invités. Environ vingt ans d'expérience, rendez-vous possible avant l'événement pour préparer le déroulé.", prix='Sur devis', unite='', pills=['Sur devis', 'Selon les heures et le nombre de personnes']),
 dict(nom='Chef pâtissier : Emmanuel', desc="Création sur mesure : gâteaux à étages, pièces montées, entremets, mignardises et buffets de douceurs, avec choix des saveurs et du décor. Allergies et régimes pris en compte, dégustation possible avant de choisir. À commander plusieurs semaines à l'avance.", prix='Sur devis', unite='', pills=['Sur devis', 'Selon le nombre de parts'])]
PRESTA_NOTE = ["Les prestations se demandent avec votre devis : précisez les horaires, le nombre d'invités et vos envies. Le prix vous est communiqué sur devis, sans engagement.", "Elles se combinent avec la location de matériel : fontaine à cocktail, mange-debout, buvette, machine à glaçons."]

def carte_html(c):
    pills = ''.join(f'<span class="pill">{esc(x)}</span>' for x in c['pills'] if x)
    unite = f'<div class="unite">{esc(c["unite"])}</div>' if c['unite'] else ''
    d = f'<p class="desc">{esc(c["desc"])}</p>' if c['desc'] else ''
    return f'<div class="carte"><div class="tete"><h3>{esc(c["nom"])}</h3><div class="prix"><b>{esc(c["prix"])}</b>{unite}</div></div>{d}{"<div class=pills>"+pills+"</div>" if pills else ""}</div>'
def note_html(lignes, vitre):
    l = list(lignes) + ([LIV, LIV_VITRE] if vitre else [LIV]) + COMMUN
    return '<div class="note">' + ''.join(f'<p>{x if "<b>" in x else esc(x)}</p>' for x in l) + '</div>'

sections = []
for k, n in enumerate(ordre_cats, 1):
    deja, cs = set(), []
    for p in par_cat[n]: cs += cartes_produit(p, deja)
    if n == 'Animations' and not cs: pass
    if not cs: continue
    titre = LIB.get(n, n)
    sections.append(dict(n=n, num=k, titre=titre, intro=INTRO.get(n, ''), cartes=cs, vitre=n not in ('Voitures de collection',), notes=NOTES.get(n, [])))
sections.append(dict(n='Nos prestataires', num=len(sections) + 1, titre='Nos prestataires', intro="En complément du matériel, des professionnels pour votre événement. Chaque prestation est chiffrée sur devis, selon vos besoins.", cartes=PRESTA, vitre=False, notes=PRESTA_NOTE, presta=True))

CSS = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'style.css'), encoding='utf-8').read()
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sortie'); os.makedirs(OUT, exist_ok=True)
for f in os.listdir(OUT): os.remove(os.path.join(OUT, f))
def page(corps): return f'<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Vespra Event — Catalogue</title><style>{CSS}</style></head><body>{corps}</body></html>'
couv = '<section class="couv"><div class="c-in"><div class="c-k">LOCATION ÉVÉNEMENTIELLE — VITRÉ &amp; ENVIRONS</div><h1>Vespra Event</h1><p class="c-s">sonorisation, chapiteaux, brasero et animations<br>pour vos événements.</p><a class="c-b" href="https://vespraevent.fr/catalogue">Composer mon devis en ligne →</a><p class="c-p">Choisissez vos produits, vos options, et recevez votre devis.</p></div><div class="c-f"><span>vespraevent.fr</span><span>Vitré, Ille-et-Vilaine</span></div></section>'
open(os.path.join(OUT, '00-couverture.html'), 'w', encoding='utf-8').write(page('<style>@page{size:A4;margin:0}</style>' + couv))
for s in sections:
    corps = ''.join(carte_html(c) for c in s['cartes'])
    note = '<div class="note">' + ''.join(f'<p>{esc(x)}</p>' for x in s['notes']) + '</div>' if s.get('presta') else note_html(s['notes'], s['vitre'])
    html_s = f'<meta name="pied" content="{esc(s["titre"])}"><section class="cat"><header><h2>{esc(s["titre"])}</h2><span class="num">{s["num"]:02d} — CATÉGORIE</span></header><p class="intro">{esc(s["intro"])}</p>{corps}{note}</section>'
    open(os.path.join(OUT, f'{s["num"]:02d}-{re.sub("[^a-z0-9]+","-",s["titre"].lower())[:30]}.html'), 'w', encoding='utf-8').write(page(html_s))
print(len(sections), 'catégories,', sum(len(s['cartes']) for s in sections), 'cartes')
for s in sections: print(f"  {s['num']:02d} {s['titre']} — {len(s['cartes'])} cartes")
