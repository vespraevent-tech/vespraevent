#!/usr/bin/env python3
"""Compare les prix saisis dans le back-office (enregistrements « prix » de la collection produits)
avec site/prix-registre.js.  Usage :  python3 scripts/controle-bo.py produits.json
(produits.json = réponse de /api/admin/data?collection=produits, lecture seule).
Code de sortie 1 s'il reste des écarts."""
import json, os, subprocess, sys
RACINE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'site')
code = "global.window={};require(%s);console.log(JSON.stringify({r:window.VESPRA_PRIX_REGISTRE,p:window.VESPRA_PRODUITS}))" % json.dumps(os.path.join(RACINE, 'prix-registre.js'))
d = json.loads(subprocess.run(['node', '-e', code], capture_output=True, text=True, check=True).stdout)
reg = {x['i']: float(x['p']) for x in d['r'] if x.get('p') is not None}
opts = {o['id']: float(o['prix']) for p in d['p'] for o in (p.get('options') or []) if o.get('id') and o.get('prix') is not None}
bo = json.load(open(sys.argv[1], encoding='utf-8'))
bad = 0
for x in bo:
    if x.get('type') != 'prix':
        continue
    v = float(str(x['prix']).replace(',', '.'))
    ref = reg.get(x['id'], opts.get(x['id']))
    if ref is None:
        print('? %s (%s) : %g € au BO, absent du registre' % (x['id'], x.get('nom'), v)); bad += 1
    elif ref != v:
        print('!! %s (%s) : BO %g € ≠ registre %g €' % (x['id'], x.get('nom'), v, ref)); bad += 1
print('Prix du back-office cohérents avec le registre.' if not bad else '%d écart(s).' % bad)
sys.exit(1 if bad else 0)
