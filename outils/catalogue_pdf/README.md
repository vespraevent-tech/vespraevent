# Catalogue PDF — Vespra Event

Régénère `site/Vespra_Event_Catalogue.pdf` à partir du catalogue EN LIGNE (prix du back-office compris).

```bash
cd outils/catalogue_pdf
NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g) node dump_live.js      # 1. relève le site en ligne (donnees/)
python3 build_html.py                                                # 2. fabrique les pages (sortie/*.html)
NODE_PATH=$(npm root -g) node render.js ../../site/Vespra_Event_Catalogue.pdf   # 3. imprime et assemble (pdfunite)
```

- Prix, noms, descriptions, catégories : relevés sur `catalogue.html` en ligne (variantes et options comprises) + prix du back-office (`/api/site`).
- Seules les notes de fin de catégorie, l'introduction « Animations » et la page « Nos prestataires » sont écrites dans `build_html.py`.
- Le fichier est publié avec le site (déploiement) : le back-office et le site utilisent le même PDF.
