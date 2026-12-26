#!/usr/bin/env python3
"""Rebuilds src/utils/books/googleFonts.json (LYR-482), the list the font search reads, so the app needs no API key.
Data: the google-font-metadata package (MIT). Run: npm pack google-font-metadata, unpack it, then
python3 scripts/google-fonts-list.py <unpacked>/package/data/google-fonts-v2.json"""
import json, sys, os

CATEGORIES = ['sans-serif', 'serif', 'display', 'handwriting', 'monospace']
SKIP = {'math', 'symbols', 'symbols2', 'menu'}

rows = []
for font in json.load(open(sys.argv[1])).values():
    name = font['family']
    # Icon and barcode families are not for reading
    if name.startswith(('Material ', 'Libre Barcode')):
        continue
    weights, styles = font['weights'], font['styles']
    base = 400 if 400 in weights else weights[0]
    normal = 'normal' in styles
    bold = 700 in weights and base != 700
    italic = normal and 'italic' in styles
    flags = (1 if bold else 0) | (2 if italic else 0) | (4 if bold and italic else 0) | (0 if normal else 8)
    category = CATEGORIES.index(font['category']) if font['category'] in CATEGORIES else 0
    rows.append([name, category, ' '.join(s for s in font['subsets'] if s not in SKIP), base, flags])
rows.sort()
out = os.path.join(os.path.dirname(__file__), '../src/utils/books/googleFonts.json')
with open(out, 'w') as f:
    f.write('[\n' + ',\n'.join(json.dumps(r, separators=(',', ':')) for r in rows) + '\n]\n')
print(len(rows), 'fonts')
