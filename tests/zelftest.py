#!/usr/bin/env python3
"""Zet expres fouten in een kopie van de site en kijkt of run.py ze vindt. Draai dit als je de proeven aanpast.
    python3 tests/zelftest.py [deel van een naam]"""
import json, shutil, subprocess, sys, tempfile
from pathlib import Path
HIER = Path(__file__).resolve().parent
# naam, bestand, oude tekst ('' = achteraan toevoegen), nieuwe tekst, proef die het moet vinden, stuk van de melding
FOUTEN = [
    ('hondenbak telt als prullenbak', 'js/app.js', "(f === 'hond' || !b.dog) && !b.restricted", '!b.restricted', 'dichtstbijzijnde_per_soort', 'verkeerde dichtstbijzijnde'),
    ('oud zoekantwoord wint', 'js/app.js', 'if (no !== searchNo) return;', '', 'zoeken_antwoorden_door_elkaar', 'oud antwoord'),
    ('kompas de verkeerde kant op', 'js/app.js', 'dir - heading.deg', 'dir + heading.deg', 'kompas', 'pijl staat op'),
    ('gedeelde link doet niets', 'js/app.js', '/^#bak=', '/^#bin=', 'gedeelde_links', 'gedeelde link'),
    ('volle opslag niet opgevangen', 'js/app.js', 'const save = () => { try {', 'const save = () => { localStorage.setItem(KEY, JSON.stringify(store)); try {', 'opslag_uit', 'uit'),
    ('bestand ontbreekt in sw.js', 'sw.js', "'js/afval.js'", "'js/afvall.js'", 'zonder_internet', 'niet bewaard'),
    ('knoppen te laag', 'style.css', '', '.vier .knop{min-height:30px;height:30px;overflow:hidden}', 'rondgang_klein', 'te klein'),
    ('knoptekst afgekapt', 'style.css', '', '.vier .knop{white-space:nowrap;overflow:hidden}', 'rondgang_klein', 'afgekapt'),
    ('donkere tekst in donker', 'style.css', '', '.item b{color:#14261f}', 'rondgang_laag_donker', 'slecht leesbaar'),
    ('geheime volger', 'js/app.js', '', "\nnew Image().src = 'https://volger.example/x.png';", 'afvalhulp', 'volger.example'),
    ('uitbreiding met te brede pagina', 'js/app.js', '', "\nPBApp.addMore(20, () => [PBApp.el('ul', { className: 'lijst' }, PBApp.action('check', 'Nieuw ding', 'Test', () => PBApp.openPage('Nieuwe pagina', v => { const d = PBApp.el('div', { textContent: 'Aantal: ' + undefined }); d.style.width = '500px'; v.append(d); })))]);", 'paginas_meer_klein', 'Nieuw ding'),
]
mis = 0
for naam, bestand, oud, nieuw, proef, melding in FOUTEN:
    if len(sys.argv) > 1 and sys.argv[1] not in naam: continue
    with tempfile.TemporaryDirectory(prefix='pb-zelf-') as tmp:
        k = Path(tmp) / 'site'; shutil.copytree(HIER.parent, k, ignore=shutil.ignore_patterns('.git', 'uitvoer', '__pycache__', 'tests')); f = k / bestand; s = f.read_text(); uit = Path(tmp) / 'uit.json'
        if oud and oud not in s: print(f'KAN NIET {naam}: tekst niet meer in {bestand}, pas zelftest.py aan'); mis += 1; continue
        f.write_text(s.replace(oud, nieuw, 1) if oud else s + nieuw)
        subprocess.run([sys.executable, str(HIER / 'run.py'), proef, '--site', str(k), '--json', str(uit)], capture_output=True, text=True, timeout=300)
        r = json.loads(uit.read_text())[proef] if uit.exists() else {'staat': 'NIET GEDRAAID', 'fouten': []}; goed = r['staat'] == 'FOUT' and any(melding in x for x in r['fouten']); mis += not goed
        print(f"{'GEVONDEN' if goed else 'GEMIST  '} {naam} (door {proef}: {next((x for x in r['fouten'] if melding in x), r['staat'])[:150]})", flush=True)
print('\nAlles gevonden' if not mis else f'\n{mis} niet in orde'); sys.exit(1 if mis else 0)
